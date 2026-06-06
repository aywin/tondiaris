from dataclasses import dataclass, field


@dataclass
class ModelInfo:
    id: str
    name: str
    tier: str  # "fast" | "advanced"
    context_tokens: int
    description: str


@dataclass
class LLMProvider:
    id: str
    name: str
    description: str
    active: bool
    models: list[ModelInfo] = field(default_factory=list)


LLM_REGISTRY: list[LLMProvider] = [
    LLMProvider(
        id="gemini",
        name="Gemini",
        description="Contexte très long et multimodal",
        active=True,
        models=[
            ModelInfo(
                id="gemini-2.5-flash",
                name="Gemini 2.5 Flash",
                tier="fast",
                context_tokens=1_000_000,
                description="Rapide et économique",
            ),
            ModelInfo(
                id="gemini-2.5-pro",
                name="Gemini 2.5 Pro",
                tier="advanced",
                context_tokens=2_000_000,
                description="Raisonnement avancé, contexte 2M tokens",
            ),
        ],
    ),
    LLMProvider(
        id="claude",
        name="Claude",
        description="Rédaction et analyse en français",
        active=False,
        models=[
            ModelInfo(
                id="claude-haiku-4-5",
                name="Claude Haiku 4.5",
                tier="fast",
                context_tokens=200_000,
                description="Rapide, excellent en français",
            ),
            ModelInfo(
                id="claude-sonnet-4-6",
                name="Claude Sonnet 4.6",
                tier="advanced",
                context_tokens=1_000_000,
                description="Meilleur rapport qualité/prix",
            ),
        ],
    ),
    LLMProvider(
        id="openai",
        name="ChatGPT",
        description="Polyvalent et le plus connu",
        active=False,
        models=[
            ModelInfo(
                id="gpt-5.5-instant",
                name="GPT-5.5 Instant",
                tier="fast",
                context_tokens=400_000,
                description="Modèle par défaut, rapide",
            ),
            ModelInfo(
                id="gpt-5.5-pro",
                name="GPT-5.5 Pro",
                tier="advanced",
                context_tokens=1_000_000,
                description="Niveau recherche",
            ),
        ],
    ),
    LLMProvider(
        id="deepseek",
        name="DeepSeek",
        description="Le plus économique",
        active=False,
        models=[
            ModelInfo(
                id="deepseek-v4-flash",
                name="DeepSeek V4 Flash",
                tier="fast",
                context_tokens=1_000_000,
                description="Le moins cher du marché",
            ),
            ModelInfo(
                id="deepseek-v4-pro",
                name="DeepSeek V4 Pro",
                tier="advanced",
                context_tokens=1_000_000,
                description="Raisonnement complexe",
            ),
        ],
    ),
]


def get_provider(provider_id: str) -> LLMProvider | None:
    return next((p for p in LLM_REGISTRY if p.id == provider_id), None)


def get_active_providers() -> list[LLMProvider]:
    return [p for p in LLM_REGISTRY if p.active]


def get_model(provider_id: str, model_id: str) -> ModelInfo | None:
    provider = get_provider(provider_id)
    if not provider:
        return None
    return next((m for m in provider.models if m.id == model_id), None)


def get_default_model(provider_id: str) -> ModelInfo | None:
    provider = get_provider(provider_id)
    if not provider or not provider.models:
        return None
    return provider.models[0]
