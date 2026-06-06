from typing import AsyncGenerator
from google import genai
from google.genai import types
from app.manager.providers.base import BaseLLMProvider
from app.config import get_settings
from app.core.exceptions import LLMException


class GeminiProvider(BaseLLMProvider):

    def __init__(self):
        settings = get_settings()
        self._client = genai.Client(api_key=settings.gemini_api_key)

    def _build_contents(
        self, messages: list[dict], system_prompt: str | None
    ) -> tuple[list, str | None]:
        contents = []
        for msg in messages:
            role = "user" if msg["role"] == "user" else "model"
            contents.append(types.Content(role=role, parts=[types.Part(text=msg["content"])]))
        return contents, system_prompt

    def _build_config(
        self,
        system_prompt: str | None,
        tools: list[dict] | None,
    ) -> types.GenerateContentConfig | None:
        kwargs: dict = {}
        if system_prompt:
            kwargs["system_instruction"] = system_prompt
        if tools:
            fn_declarations = [
                types.FunctionDeclaration(
                    name=t["name"],
                    description=t.get("description", ""),
                    parameters=t.get("parameters"),
                )
                for t in tools
            ]
            kwargs["tools"] = [types.Tool(function_declarations=fn_declarations)]
        return types.GenerateContentConfig(**kwargs) if kwargs else None

    async def stream(
        self,
        messages: list[dict],
        model_id: str,
        system_prompt: str | None = None,
        tools: list[dict] | None = None,
    ) -> AsyncGenerator[str, None]:
        import json as _json
        contents, sys_prompt = self._build_contents(messages, system_prompt)
        config = self._build_config(sys_prompt, tools)

        try:
            async for chunk in await self._client.aio.models.generate_content_stream(
                model=model_id,
                contents=contents,
                config=config,
            ):
                # Detect function calls
                try:
                    for candidate in (chunk.candidates or []):
                        for part in (candidate.content.parts or []):
                            fc = getattr(part, "function_call", None)
                            if fc and getattr(fc, "name", None) == "open_document":
                                args = dict(fc.args)
                                yield f"data: {_json.dumps({'artifact': args.get('doc_type', ''), 'action': args.get('action', 'open')})}\n\n"
                except (AttributeError, IndexError, TypeError):
                    pass
                # Regular text
                try:
                    if chunk.text:
                        yield chunk.text
                except (ValueError, AttributeError):
                    pass
        except Exception as e:
            raise LLMException(502, f"Erreur Gemini : {str(e)}")

    async def complete(
        self,
        messages: list[dict],
        model_id: str,
        system_prompt: str | None = None,
        tools: list[dict] | None = None,
    ) -> str:
        contents, sys_prompt = self._build_contents(messages, system_prompt)
        config = self._build_config(sys_prompt, tools)

        try:
            response = await self._client.aio.models.generate_content(
                model=model_id,
                contents=contents,
                config=config,
            )
            return response.text or ""
        except Exception as e:
            raise LLMException(502, f"Erreur Gemini : {str(e)}")
