"""
Base contract for LiveTranslate translation providers.

Every translation provider must expose basic configuration
metadata and implement translation for one target language.

Batch orchestration, concurrency, metrics, and API responses
remain responsibilities of the Translation Service.
"""

from abc import ABC, abstractmethod


class TranslationProvider(ABC):
    """
    Common interface implemented by every translation provider.

    Providers are responsible only for communicating with their
    translation engine and returning the translated text.

    They must not manage:

    - HTTP routes
    - batch concurrency
    - service metrics
    - service logs
    - runtime listener state
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """
        Human-readable provider name.

        Examples:
        - Ollama
        - SGLang
        """

        raise NotImplementedError

    @property
    @abstractmethod
    def model(self) -> str:
        """
        Model currently used by the provider.
        """

        raise NotImplementedError

    @property
    @abstractmethod
    def endpoint(self) -> str:
        """
        Base endpoint used by the provider.
        """

        raise NotImplementedError

    @abstractmethod
    def translate(
        self,
        text: str,
        source_language: str,
        target_language: str,
    ) -> str:
        """
        Translate text into one target language.

        Args:
            text:
                Original text to translate.

            source_language:
                Source-language ISO code.

            target_language:
                Target-language ISO code.

        Returns:
            The translated text without labels, explanations,
            metadata, or the original source text.
        """

        raise NotImplementedError