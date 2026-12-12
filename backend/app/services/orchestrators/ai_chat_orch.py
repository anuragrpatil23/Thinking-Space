"""
AI chat orchestrator — routes to correct provider block and checks availability.
"""

from app.services.lego_blocks.ai_chat_block import (
    chat_opensource_ai_block,
    chat_azure_block,
    chat_codex_cli_block,
    chat_claude_block,
    chat_codex_block,
    get_opensource_ai_model_identifier_block,
    is_opensource_ai_available_block,
    is_codex_cli_available_block,
)
from app.services.lego_blocks.ai_credential_block import (
    read_azure_token_block,
    read_codex_credentials_block,
    read_claude_credentials_block,
)


def send_chat_orch(
    provider: str,
    messages: list[dict],
    thread_id: str | None = None,
    model: str | None = None,
    opensource_ai: dict | None = None,
) -> dict:
    """Route a chat request to the appropriate provider block."""
    if provider == "opensource-ai":
        return chat_opensource_ai_block(messages, model=model, config=opensource_ai)
    elif provider == "claude":
        return chat_claude_block(messages, model=model)
    elif provider == "openai-codex":
        return chat_codex_block(messages, model=model)
    elif provider == "codex-cli":
        return chat_codex_cli_block(messages, thread_id=thread_id, model=model)
    elif provider == "azure-gpt":
        return chat_azure_block(messages, model=model)
    else:
        raise ValueError(f"Unknown provider: {provider}")


def list_providers_orch() -> list[dict]:
    """Check which AI providers have valid credentials available."""
    providers = []

    # Open Source AI (OpenAI-compatible local endpoints such as LM Studio)
    try:
        opensource_available = is_opensource_ai_available_block()
    except Exception:
        opensource_available = False
    try:
        opensource_model = get_opensource_ai_model_identifier_block() or "local-model"
    except Exception:
        opensource_model = "local-model"
    providers.append({
        "provider": "opensource-ai",
        "available": opensource_available,
        "label": "Open Source AI",
        "model": opensource_model,
    })

    # Claude
    try:
        claude_available = read_claude_credentials_block() is not None
    except Exception:
        claude_available = False
    providers.append({
        "provider": "claude",
        "available": claude_available,
        "label": "Claude",
        "model": "claude-sonnet-4-5-20250929",
    })

    # OpenAI Codex
    try:
        codex_available = read_codex_credentials_block() is not None
    except Exception:
        codex_available = False
    providers.append({
        "provider": "openai-codex",
        "available": codex_available,
        "label": "Codex",
        "model": "gpt-5.3-codex",
    })

    # Codex CLI (TypeScript runner)
    try:
        codex_cli_available = is_codex_cli_available_block()
    except Exception:
        codex_cli_available = False
    providers.append({
        "provider": "codex-cli",
        "available": codex_cli_available,
        "label": "Codex CLI",
        "model": "gpt-5.3-codex",
    })

    # Azure GPT
    try:
        azure_available = read_azure_token_block() is not None
    except Exception:
        azure_available = False
    providers.append({
        "provider": "azure-gpt",
        "available": azure_available,
        "label": "Azure GPT",
        "model": "gpt-5",
    })

    return providers
