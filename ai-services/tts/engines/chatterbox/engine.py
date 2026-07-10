from ..voice_engine import VoiceEngine


class ChatterboxEngine(VoiceEngine):

    def synthesize(
        self,
        text: str,
        language: str,
        voice: str,
    ):
        raise NotImplementedError(
            "Chatterbox engine has not been implemented yet."
        )