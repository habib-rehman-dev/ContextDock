from typing import Annotated, NotRequired, TypedDict

from langchain_core.messages import AnyMessage
from langgraph.graph.message import add_messages


class ClinicState(TypedDict):
    """The graph's memory. Every node reads it and returns only the keys it changes."""

    # REQUIRED keys: every graph input must contain them.
    # `add_messages` is a reducer: returned messages are APPENDED; a message with the
    # same id REPLACES the old one (guard_tool_calls relies on this).
    messages: Annotated[list[AnyMessage], add_messages]
    phone: str                              # from the chat channel (trusted), not from the LLM

    # OPTIONAL keys: filled in later by identify_patient. Read them with state.get(...)
    patient_id: NotRequired[int | None]
    patient_name: NotRequired[str | None]