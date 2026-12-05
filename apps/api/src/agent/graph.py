import json
import os
import time as time_module
from datetime import datetime
from typing import Literal

from api.src.agent.prompts import build_system_prompt
from api.src.agent.state import ClinicState
from langchain.chat_models import init_chat_model
from langchain_core.messages import AIMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.messages.tool import ToolCall
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.prebuilt import ToolNode
from langgraph.types import Command, interrupt

# ======================================================================
# POLICY: simple sets that control the safety rules
# ======================================================================

# These tools change real data, so the patient must confirm them first.
SENSITIVE_TOOLS = {"book_appointment", "reschedule_appointment", "cancel_appointment"}

# These tools take a patient_id; we force it to the verified patient.
PATIENT_SCOPED_TOOLS = {
    "update_patient_profile",
    "book_appointment",
    "list_patient_appointments",
    "get_appointment_details",
    "reschedule_appointment",
    "cancel_appointment",
}

# These tools take a phone; we force it to the phone of the chat channel.
PHONE_LOCKED_TOOLS = {"find_patient_by_phone", "register_patient"}

# Only these EXACT replies count as "yes". Strict on purpose: a wrong booking is worse
# than asking again. Add the words your patients use.
YES_WORDS = {
    "yes",
    "y",
    "yeah",
    "yep",
    "ok",
    "okay",
    "confirm",
    "sure",
    "haan",
    "han",
    "ji",
}


# ======================================================================
# HELPERS
# ======================================================================


def last_ai_message(state: ClinicState) -> AIMessage:
    """The newest message, narrowed to AIMessage.
    Only AIMessage has .tool_calls. The isinstance check makes the type checker happy,
    and raises a clear error at runtime if an edge is ever wired to the wrong place."""
    last = state["messages"][-1]
    if not isinstance(last, AIMessage):
        raise TypeError(
            f"Expected an AIMessage as the last message, got {type(last).__name__}"
        )
    return last


def parse_tool_result(raw) -> dict:
    """MCP tools return text/JSON. Depending on the adapter version it arrives as a
    str, a list of content blocks, or a dict. Normalise all of them to a dict."""
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, list):
        raw = "".join(b.get("text", "") if isinstance(b, dict) else str(b) for b in raw)
    try:
        return json.loads(raw)
    except (TypeError, ValueError):
        return {"ok": False, "error": f"Unreadable tool result: {raw!r}"}


def is_yes(answer) -> bool:
    return str(answer).strip().lower().strip(".!, ") in YES_WORDS


def pretty_time(iso: str) -> str:
    """'2026-12-07T09:00:00+05:00' -> 'Monday 07 December 2026, 09:00 AM'"""
    try:
        return datetime.fromisoformat(iso).strftime("%A %d %B %Y, %I:%M %p")
    except (TypeError, ValueError):
        return str(iso)


# ======================================================================
# GRAPH FACTORY: the nodes are defined inside so they can use `tools` and the LLM
# ======================================================================


def build_graph(tools: list, checkpointer: BaseCheckpointSaver | None = None):
    tools_by_name = {t.name: t for t in tools}

    # The LLM, with the MCP tools attached. Tool schemas + descriptions are sent to the model.
    llm = init_chat_model(os.environ["LLM_MODEL"], temperature=0)
    llm_with_tools = llm.bind_tools(tools)

    async def call_tool(name: str, args: dict) -> dict:
        """Call an MCP tool ourselves (from our code, not the LLM) and return a dict."""
        return parse_tool_result(await tools_by_name[name].ainvoke(args))

    # ------------------------------------------------------------------
    # NODE 1: identify_patient
    # ------------------------------------------------------------------
    async def identify_patient(state: ClinicState) -> dict:
        """Who is this? Uses the phone number from the chat channel.
        Returns {} (no change) when the patient is already known, so it's cheap."""
        if state.get("patient_id") is not None:
            return {}

        result = await call_tool("find_patient_by_phone", {"phone": state["phone"]})
        patient = result.get("patient")
        if patient:
            return {"patient_id": patient["id"], "patient_name": patient["full_name"]}
        return {}  # not registered yet; the agent will be told to register them

    # ------------------------------------------------------------------
    # NODE 2: agent (the LLM)
    # ------------------------------------------------------------------
    async def agent(state: ClinicState) -> dict:
        """Send [system prompt + whole conversation] to the LLM.
        The reply is either text for the patient, or an AIMessage with tool_calls."""
        system = SystemMessage(
            build_system_prompt(
                state["phone"], state.get("patient_id"), state.get("patient_name")
            )
        )
        response = await llm_with_tools.ainvoke([system, *state["messages"]])
        return {"messages": [response]}

    def route_after_agent(state: ClinicState) -> Literal["guard_tool_calls", "__end__"]:
        """Conditional edge: did the LLM ask for tools?"""
        if last_ai_message(state).tool_calls:
            return "guard_tool_calls"
        return "__end__"

    # ------------------------------------------------------------------
    # NODE 3: guard_tool_calls (never trust the LLM with identity)
    # ------------------------------------------------------------------
    def guard_tool_calls(state: ClinicState) -> dict:
        """Rewrites the arguments of the LLM's tool calls:
        patient_id and phone are replaced with the verified values from state.
        Even if the user says 'book this for patient 5', the model can't make it happen."""
        last = last_ai_message(state)
        verified_id = state.get("patient_id")

        fixed_calls = []
        for call in last.tool_calls:
            args = dict(call["args"])
            if call["name"] in PATIENT_SCOPED_TOOLS:
                # id 0 never exists, so an unregistered patient gets the service's
                # "No patient with id 0. Register the patient first." message
                args["patient_id"] = verified_id if verified_id is not None else 0
            if call["name"] in PHONE_LOCKED_TOOLS:
                args["phone"] = state["phone"]
            fixed_calls.append({**call, "args": args})

        # Same message id -> add_messages REPLACES the old AIMessage instead of appending
        return {"messages": [last.model_copy(update={"tool_calls": fixed_calls})]}

    def route_after_guard(state: ClinicState) -> Literal["confirm_action", "tools"]:
        """Conditional edge: does any call need the patient's confirmation?"""
        if any(c["name"] in SENSITIVE_TOOLS for c in last_ai_message(state).tool_calls):
            return "confirm_action"
        return "tools"

    # ------------------------------------------------------------------
    # NODE 4: confirm_action (human in the loop)
    # ------------------------------------------------------------------
    async def describe_call(call: ToolCall) -> str:
        """Turn a raw tool call into a sentence the patient understands.
        Uses read-only tools to fetch names (ids mean nothing to a patient)."""
        name, args = call["name"], call["args"]

        if name == "book_appointment":
            doc = await call_tool(
                "get_doctor_weekly_schedule", {"doctor_id": args["doctor_id"]}
            )
            if doc.get("ok"):
                return (
                    f"Book an appointment with {doc['full_name']} ({doc['specialty']}) on "
                    f"{pretty_time(args['start'])}. Fee: {doc['consultation_fee']:.0f}."
                )

        if name in {"cancel_appointment", "reschedule_appointment"}:
            info = await call_tool(
                "get_appointment_details",
                {
                    "patient_id": args["patient_id"],
                    "appointment_id": args["appointment_id"],
                },
            )
            if info.get("ok"):
                appt = info["appointment"]
                current = f"your appointment with {appt['doctor_name']} on {pretty_time(appt['start'])}"
                if name == "cancel_appointment":
                    return f"Cancel {current}."
                return f"Move {current} to {pretty_time(args['new_start'])}."

        return f"Run {name} with {args}"  # fallback, should rarely show

    async def confirm_action(state: ClinicState) -> Command[Literal["tools", "agent"]]:
        """PAUSES the whole graph and asks the patient. Code decides, not the model.
        (interrupt() pauses on the 1st run; on resume this node re-runs from the top and
        interrupt() returns the resume value. Everything before it must be safe to repeat.)"""
        last = last_ai_message(state)
        sensitive = [c for c in last.tool_calls if c["name"] in SENSITIVE_TOOLS]
        summary = "\n".join([await describe_call(c) for c in sensitive])

        # asked_at is stored in the checkpoint, so the API layer can tell how old
        # this question is and expire it.
        answer = interrupt({"summary": summary, "asked_at": time_module.time()})

        # The API sends {"text": ..., "expired": ...}; the CLI sends a plain string.
        reply = (
            answer
            if isinstance(answer, dict)
            else {"text": str(answer), "expired": False}
        )
        reply_text = str(reply.get("text", ""))
        expired = bool(reply.get("expired", False))

        if is_yes(reply_text) and not expired:
            return Command(goto="tools")  # approved: run the tools

        # Not approved. Every tool call must get a ToolMessage, or the LLM API rejects the chat.
        note = (
            "NOT executed: the confirmation request expired. If the patient still wants it, ask again."
            if expired
            else "NOT executed: the patient did not confirm."
        )
        skipped = [
            ToolMessage(content=note, tool_call_id=c["id"] or "", name=c["name"])
            for c in last.tool_calls
        ]
        # Pass the patient's words to the agent too, so "no, make it 6pm" is not lost.
        return Command(
            goto="agent",
            update={"messages": [*skipped, HumanMessage(content=reply_text)]},
        )

    # ------------------------------------------------------------------
    # NODE 5: tools (prebuilt; runs the MCP tools the AIMessage asked for)
    # ------------------------------------------------------------------
    # handle_tool_errors=True: if a tool raises, the model gets the error text
    # as a ToolMessage instead of the whole graph crashing.
    tool_node = ToolNode(tools, handle_tool_errors=True)

    # ------------------------------------------------------------------
    # WIRING: nodes + edges
    # ------------------------------------------------------------------
    builder = StateGraph(ClinicState)

    builder.add_node("identify_patient", identify_patient)
    builder.add_node("agent", agent)
    builder.add_node("guard_tool_calls", guard_tool_calls)
    builder.add_node("confirm_action", confirm_action)
    builder.add_node("tools", tool_node)

    builder.add_edge(START, "identify_patient")
    builder.add_edge("identify_patient", "agent")
    builder.add_conditional_edges("agent", route_after_agent, ["guard_tool_calls", END])
    builder.add_conditional_edges(
        "guard_tool_calls", route_after_guard, ["confirm_action", "tools"]
    )
    # confirm_action has no edges here: it returns Command(goto=...) itself
    builder.add_edge(
        "tools", "identify_patient"
    )  # the loop: tools -> identify -> agent

    # interrupt() needs a checkpointer to save the paused state.
    # Default is RAM (lost on restart). cli.py passes the Postgres one.
    return builder.compile(checkpointer=checkpointer or MemorySaver())
