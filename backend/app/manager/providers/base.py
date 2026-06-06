from abc import ABC, abstractmethod
from typing import AsyncGenerator


class BaseLLMProvider(ABC):
    """Interface commune pour tous les fournisseurs LLM."""

    @abstractmethod
    async def stream(
        self,
        messages: list[dict],
        model_id: str,
        system_prompt: str | None = None,
        tools: list[dict] | None = None,
    ) -> AsyncGenerator[str, None]:
        """Streame la réponse token par token."""
        ...

    @abstractmethod
    async def complete(
        self,
        messages: list[dict],
        model_id: str,
        system_prompt: str | None = None,
        tools: list[dict] | None = None,
    ) -> str:
        """Retourne la réponse complète en une fois."""
        ...
