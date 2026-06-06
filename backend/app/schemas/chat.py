from pydantic import BaseModel, Field
from datetime import datetime


class DocSectionContext(BaseModel):
    key: str
    title: str
    content: str = ""   # Résumé (200 chars max) ou vide
    filled: bool = False


class DocumentContext(BaseModel):
    tool: str
    sections: list[DocSectionContext] = []


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=32000)
    conversation_id: str | None = None
    llm_id: str = "gemini"
    model_id: str = "gemini-2.5-flash"
    document_context: DocumentContext | None = None


class MessageOut(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    model_id: str | None
    created_at: datetime


class ConversationOut(BaseModel):
    id: str
    title: str
    llm_id: str
    model_id: str
    created_at: datetime
    updated_at: datetime


class ConversationWithMessages(ConversationOut):
    messages: list[MessageOut] = []
