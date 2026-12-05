from langchain.mcp import MCPAdapter

MCP_URL = "http://127.0.0.1:8765/mcp"


async def load_tools() -> list:
    """Connect to the running MCP server and return its tools as LangChain tools."""
    async with MCPAdapter(MCP_URL) as adapter:
        return await adapter.list_tools()