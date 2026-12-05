import asyncio

from fastmcp import Client

from api.src.mcp_server.server import mcp


async def main() -> None:
    # Client(mcp) talks to the server in memory, so there's no subprocess and errors show up directly
    async with Client(mcp) as client:
        tools = await client.list_tools()
        print(f"{len(tools)} tools:")
        for t in tools:
            print(" -", t.name, "|", (t.description or "").splitlines()[0])

        result = await client.call_tool("search_doctors", {"specialty": "cardio"})
        print(result.data)   # a plain dict; on older fastmcp versions try result.content[0].text


asyncio.run(main())