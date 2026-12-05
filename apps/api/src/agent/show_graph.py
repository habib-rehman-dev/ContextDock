import asyncio
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

from api.src.agent.graph import build_graph
from api.src.agent.mcp_client import load_tools


async def main() -> None:
    tools = await load_tools()           # the MCP server must be running (--http)
    graph = build_graph(tools)
    drawable = graph.get_graph()

    # 1) Mermaid text: always works, no internet needed
    mermaid = drawable.draw_mermaid()
    Path("graph.mmd").write_text(mermaid)
    print(mermaid)
    print("\nSaved graph.mmd. Paste it into https://mermaid.live to see the picture.")

    # 2) PNG: rendered by the mermaid.ink web service, so it needs internet
    try:
        Path("graph.png").write_bytes(drawable.draw_mermaid_png())
        print("Saved graph.png")
    except Exception as e:
        print("PNG skipped:", e)


asyncio.run(main())