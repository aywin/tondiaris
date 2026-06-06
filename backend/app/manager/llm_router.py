from app.manager.providers.base import BaseLLMProvider
from app.manager.providers.gemini import GeminiProvider
from app.manager.registry import get_provider
from app.core.exceptions import LLMException


_providers: dict[str, BaseLLMProvider] = {}


def get_llm_provider(provider_id: str) -> BaseLLMProvider:
    """Retourne le provider instancié pour un LLM donné."""
    if provider_id not in _providers:
        provider_meta = get_provider(provider_id)
        if not provider_meta:
            raise LLMException(400, f"Fournisseur '{provider_id}' inconnu")
        if not provider_meta.active:
            raise LLMException(400, f"Fournisseur '{provider_id}' non disponible pour l'instant")

        if provider_id == "gemini":
            _providers[provider_id] = GeminiProvider()
        else:
            raise LLMException(501, f"Fournisseur '{provider_id}' pas encore implémenté")

    return _providers[provider_id]
