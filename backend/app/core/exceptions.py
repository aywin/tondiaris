from fastapi import Request
from fastapi.responses import JSONResponse


class TondiiarisException(Exception):
    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        self.message = message


class LLMException(TondiiarisException):
    pass


class ConversationNotFoundException(TondiiarisException):
    def __init__(self, conversation_id: str):
        super().__init__(404, f"Conversation {conversation_id} introuvable")


async def tondiaris_exception_handler(request: Request, exc: TondiiarisException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.message},
    )
