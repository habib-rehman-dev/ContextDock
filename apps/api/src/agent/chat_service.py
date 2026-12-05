import time
from dataclasses import dataclass
from typing import Literal

from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command

from api.src.agent.state import ClinicState

# A confirmation question older than this counts as declined (see confirm_action)
CONFIRMATION_TTL_SECONDS = 15 * 60


@dataclass
class ChatReply:
    kind: Literal["message", "confirmation"]   # "confirmation" = graph is paused, waiting for yes/no
    text: str


def thread_id_for(phone: str) -> str:
    """One saved conversation per phone number (stored in Postgres by the checkpointer)."""
    return f"clinic-{phone}"


def as_text(content) -> str:
    """Some providers return message content as a list of blocks instead of a string."""
    if isinstance(content, str):
        return content
    return "".join(b.get("text", "") for b in content if isinstance(b, dict))


def _pending_asked_at(snapshot) -> float | None:
    """When was the pending confirmation question asked? (stored by confirm_action)"""
    for task in snapshot.tasks:
        for pending in task.interrupts:
            if isinstance(pending.value, dict) and "asked_at" in pending.value:
                return float(pending.value["asked_at"])
    return None


async def run_chat_turn(graph: CompiledStateGraph, phone: str, text: str) -> ChatReply:
    """Run ONE patient message through the graph and return what to send back."""
    config: RunnableConfig = {
        "configurable": {"thread_id": thread_id_for(phone)},
        "recursion_limit": 50,   # one tool round trip costs ~4 steps; default 25 is tight
    }

    # 1) Is this thread paused at the confirmation gate?
    snapshot = await graph.aget_state(config)

    graph_input: ClinicState | Command
    if snapshot.next:
        # Yes: this message is the ANSWER to the pending question.
        asked_at = _pending_asked_at(snapshot)
        expired = asked_at is not None and (time.time() - asked_at) > CONFIRMATION_TTL_SECONDS
        graph_input = Command(resume={"text": text, "expired": expired})
    else:
        # No: a normal message. `phone` is the trusted identity from the channel.
        graph_input = {"messages": [HumanMessage(content=text)], "phone": phone}

    # 2) Run the graph until it finishes or pauses again
    result = await graph.ainvoke(graph_input, config)

    # 3) Did it pause at a NEW confirmation question?
    after = await graph.aget_state(config)
    if after.next:
        payload = after.tasks[0].interrupts[0].value
        return ChatReply("confirmation", payload["summary"])

    # 4) Normal finish: the last message is the assistant's reply
    reply = as_text(result["messages"][-1].content).strip()
    return ChatReply("message", reply or "Sorry, I couldn't come up with a reply. Please try again.")


async def reset_conversation(graph: CompiledStateGraph, phone: str) -> None:
    """Delete the saved conversation: the recovery path if a thread ever gets stuck."""
    checkpointer = graph.checkpointer
    if not isinstance(checkpointer, BaseCheckpointSaver):
        raise RuntimeError("Graph has no checkpointer")
    await checkpointer.adelete_thread(thread_id_for(phone))