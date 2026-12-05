import asyncio
import time

from dotenv import load_dotenv

load_dotenv()  # reads .env (LLM_MODEL, GROQ_API_KEY, DATABASE_URL) before anything else

from langchain_core.messages import HumanMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from langgraph.types import Command

from api.src.agent.graph import build_graph
from api.src.agent.mcp_client import load_tools
from api.src.agent.persistence import checkpoint_db_url
from api.src.agent.state import ClinicState


def as_text(content) -> str:
    """Some providers return message content as a list of blocks instead of a string."""
    if isinstance(content, str):
        return content
    return "".join(b.get("text", "") for b in content if isinstance(b, dict))


async def main() -> None:
    tools = await load_tools()
    print(f"Loaded {len(tools)} tools from the MCP server.")

    # In a real channel (WhatsApp/Telegram) the phone comes from the webhook
    phone = input("Your phone number: ").strip()
    thread_id = f"cli-{phone}"   # one conversation per phone; saved in Postgres

    # The saver is an async context manager: it opens the DB connection and closes it on exit.
    async with AsyncPostgresSaver.from_conn_string(checkpoint_db_url()) as checkpointer:
        await checkpointer.setup()   # creates the checkpoint tables if missing (safe to repeat)
        graph = build_graph(tools, checkpointer=checkpointer)

        print("Type /new to start a fresh conversation, 'exit' to quit.")
        while True:
            text = input("\nYou: ").strip()
            if text.lower() in {"exit", "quit"}:
                break
            if text.lower() == "/new":
                thread_id = f"cli-{phone}-{int(time.time())}"   # a new thread = empty history
                print("Started a fresh conversation.")
                continue

            # thread_id selects the saved conversation. recursion_limit: one tool round trip
            # costs ~4 graph steps and the default (25) is tight.
            config: RunnableConfig = {
                "configurable": {"thread_id": thread_id},
                "recursion_limit": 50,
            }

            # Is the graph paused at the confirmation gate? (This also works after a restart,
            # because the paused state lives in Postgres.)
            snapshot = await graph.aget_state(config)

            graph_input: ClinicState | Command
            if snapshot.next:
                graph_input = Command(resume=text)   # this message ANSWERS the confirmation
            else:
                graph_input = {"messages": [HumanMessage(content=text)], "phone": phone}

            # stream_mode="updates" yields {node_name: what_that_node_returned} after each
            # node, which lets us watch the message travel through the graph.
            async for chunk in graph.astream(graph_input, config, stream_mode="updates"):
                for node, update in chunk.items():
                    if node == "__interrupt__":
                        print("\nAssistant (needs your confirmation):")
                        print(update[0].value["summary"])
                        print("-> reply 'yes' to confirm, or tell me what to change.")
                        continue

                    print(f"   [node] {node}")
                    update = update or {}

                    if node == "identify_patient" and update:
                        print(f"          patient found: id={update['patient_id']} ({update['patient_name']})")
                    elif node == "agent":
                        msg = update["messages"][-1]
                        if msg.tool_calls:
                            print("          LLM wants tools:", [(c["name"], c["args"]) for c in msg.tool_calls])
                        else:
                            print(f"\nAssistant: {as_text(msg.content)}")
                    elif node == "tools":
                        for m in update["messages"]:
                            print(f"          {m.name} returned: {as_text(m.content)[:110]}...")


if __name__ == "__main__":
    asyncio.run(main())