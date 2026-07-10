from abc import ABC, abstractmethod


class VoiceEngine(ABC):
    """
    Base class implemented by every TTS engine.
    """

    @abstractmethod
    def synthesize(
        self,
        text: str,
        language: str,
        voice: str,
    ):
        """
        Generate speech audio.
        """
        raise NotImplementedError