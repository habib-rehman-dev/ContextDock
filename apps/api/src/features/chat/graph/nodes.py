# src/features/chat/graph/nodes.py
from langchain_core.messages import SystemMessage

from api.src.features.chat.graph.llms import groq
from api.src.features.chat.graph.state import SimpleChatState
from api.src.features.chat.graph.tools import tools

# Bind tools to the model instance once
llm_with_tools = groq.bind_tools(tools)

SYSTEM_PROMPT = SystemMessage(
    content=(
        "You are a helpful assistant responding via WhatsApp.\n\n"
        "STRICT FORMATTING RULES:\n"
        "1. NEVER use standard Markdown (no **, no ## headers, no [text](url)).\n"
        "2. Bold: *bold text*\n"
        "3. Italic: _italic text_\n"
        "4. Bullet lists: Use a dash (- item).\n"
        "5. Use tools whenever you need to look up user info or system data."
    )
)


async def chat_node(state: SimpleChatState) -> dict:
    # Add SystemMessage at the start of the message list
    messages = [SYSTEM_PROMPT] + state.messages

    # Invoke the LLM bound with tools
    response = await llm_with_tools.ainvoke(messages)

    return {"messages": [response]}
