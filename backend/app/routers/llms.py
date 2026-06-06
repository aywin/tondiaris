from fastapi import APIRouter
from app.manager.registry import LLM_REGISTRY

router = APIRouter(prefix="/api/llms", tags=["llms"])


@router.get("")
def list_llms():
    """Retourne tous les LLM avec leurs modèles — actifs et inactifs."""
    return [
        {
            "id": p.id,
            "name": p.name,
            "description": p.description,
            "active": p.active,
            "models": [
                {
                    "id": m.id,
                    "name": m.name,
                    "tier": m.tier,
                    "context_tokens": m.context_tokens,
                    "description": m.description,
                }
                for m in p.models
            ],
        }
        for p in LLM_REGISTRY
    ]
