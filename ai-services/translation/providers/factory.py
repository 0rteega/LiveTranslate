"""
Translation provider factory.

This module is responsible for selecting and creating
the active translation provider based on configuration.

The rest of the Translation Service should not need
to know which provider is currently active.
"""

from config import TRANSLATION_PROVIDER
from providers.base import TranslationProvider

from providers.sglang import SGLangProvider


def create_provider() -> TranslationProvider:
    """
    Creates the configured translation provider.

    Supported providers:

    - sglang
    """

    provider_name = TRANSLATION_PROVIDER.strip().lower()


    if provider_name == "sglang":
        return SGLangProvider()

    raise RuntimeError(
        "Unsupported translation provider: "
        f"{TRANSLATION_PROVIDER!r}. "
        "Supported providers are:  sglang."
    )