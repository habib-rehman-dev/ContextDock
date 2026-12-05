import re
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from langchain_core.runnables import RunnableConfig
from pydantic import BaseModel

from api.src.agent.chat_service import as_text, run_chat_turn, thread_id_for

router = APIRouter(prefix="/debug", tags=["debug"])


class ChatRequest(BaseModel):
    phone: str       # pretend to be this patient, e.g. "923001015768"
    message: str


class ChatResponse(BaseModel):
    kind: Literal["message", "confirmation"]
    reply: str


def clean_phone(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if not digits:
        raise HTTPException(status_code=422, detail="phone must contain digits")
    return digits


@router.post("/chat", response_model=ChatResponse)
async def chat(body: ChatRequest, request: Request) -> ChatResponse:
    """Same path as a WhatsApp message, but returns the reply in the HTTP response."""
    reply = await run_chat_turn(request.app.state.graph, clean_phone(body.phone), body.message)
    return ChatResponse(kind=reply.kind, reply=reply.text)


@router.get("/chat/{phone}/history")
async def history(phone: str, request: Request) -> dict:
    """The saved conversation for a phone number, read from Postgres."""
    config: RunnableConfig = {"configurable": {"thread_id": thread_id_for(clean_phone(phone))}}
    snapshot = await request.app.state.graph.aget_state(config)
    values = snapshot.values or {}

    return {
        "awaiting_confirmation": bool(snapshot.next),
        "patient_id": values.get("patient_id"),
        "messages": [
            {
                "role": m.type,   # "human", "ai" or "tool"
                "content": as_text(m.content),
                "tool_calls": [c["name"] for c in (getattr(m, "tool_calls", None) or [])],
            }
            for m in values.get("messages", [])
        ],
    }