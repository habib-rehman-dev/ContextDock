# src/features/chat/graph/tools.py
from langchain_core.tools import tool
from langgraph.types import interrupt
from pydantic import BaseModel, Field


class UserFetchDetail(BaseModel):
    user_id: str = Field(
        ..., description="The ID of the user to fetch information for."
    )

 
@tool(args_schema=UserFetchDetail)
def get_user_info(user_id: str) -> dict:
    """Get user information from the database."""
    human_response = interrupt({
        "question": f"Allow fetching info for user ID `{user_id}`?",
        "tool": "get_user_info",
        "user_id": user_id,
    })

    if not isinstance(human_response, dict) or not human_response.get("approved"):
        return {"status": "denied", "message": "Action cancelled by user."}

    return {"user_id": user_id, "name": "John Doe", "email": "habib@gmail.com"}


tools = [get_user_info] 