from contextlib import nullcontext
from pathlib import Path
import sys
import unittest
from unittest.mock import MagicMock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import config
from schemas import TranslateRequest
from translator import Translator, TranslationInputError, translation_messages
import routes


class TranslationTests(unittest.TestCase):
    def engine(self, tokens=None):
        engine = Translator()
        engine.processor = MagicMock()
        inputs = MagicMock()
        inputs.__getitem__.return_value.shape = (1, 12)
        inputs.to.return_value = {"input_ids": inputs.__getitem__.return_value}
        engine.processor.apply_chat_template.return_value = inputs
        engine.processor.decode.return_value = "Welcome to the conference."
        engine.model = MagicMock()
        engine.model.generation_config.eos_token_id = 1
        engine.model.generate.return_value.__getitem__.return_value = tokens or [42, 1]
        engine.torch = MagicMock()
        engine.torch.inference_mode.return_value = nullcontext()
        engine.memory = lambda: {}
        return engine

    def test_official_template_and_regional_codes(self):
        message = translation_messages("Olá", "pt_br", "en")[0]
        self.assertEqual(message["role"], "user")
        self.assertEqual(message["content"][0]["source_lang_code"], "pt-BR")
        self.assertEqual(message["content"][0]["target_lang_code"], "en")

    def test_response_decodes_only_generated_tokens(self):
        engine = self.engine()
        result = engine.translate("Bem-vindos.", "pt", ["en", "en"])
        self.assertEqual(result["translations"], {"en": "Welcome to the conference."})
        engine.processor.decode.assert_called_once_with([42, 1], skip_special_tokens=True)
        self.assertEqual(result["precision"], "nf4")
        engine.model.generate.assert_called_once()
        self.assertFalse(engine.model.generate.call_args.kwargs["do_sample"])

    def test_rejects_oversized_input_without_truncation(self):
        engine = self.engine()
        engine.processor.apply_chat_template.return_value.__getitem__.return_value.shape = (1, 2048)
        with self.assertRaises(TranslationInputError):
            engine.translate("Long input", "pt", ["en"])
        engine.model.generate.assert_not_called()

    def test_unsupported_template_language_is_client_error(self):
        engine = self.engine()
        engine.processor.apply_chat_template.side_effect = ValueError("Unsupported language")
        with patch.object(routes, "translator", engine):
            with self.assertRaises(routes.HTTPException) as failure:
                routes.translate(TranslateRequest(text="Olá", source_language="pt", target_languages=["xx"]))
            self.assertEqual(failure.exception.status_code, 422)

    def test_generation_limit_does_not_return_partial_translation(self):
        engine = self.engine([42, 43])
        with patch.object(config, "MAX_NEW_TOKENS", 2):
            with self.assertRaisesRegex(RuntimeError, "token limit"):
                engine.translate("Olá", "pt", ["en"])

    def test_cuda_out_of_memory_returns_service_unavailable(self):
        engine = self.engine()
        engine.model.generate.side_effect = RuntimeError("CUDA out of memory")
        with patch.object(routes, "translator", engine):
            with self.assertRaises(routes.HTTPException) as failure:
                routes.translate(TranslateRequest(text="Olá", source_language="pt", target_languages=["en"]))
            self.assertEqual(failure.exception.status_code, 503)
            self.assertIn("GPU memory", failure.exception.detail)

    def test_not_loaded_returns_service_unavailable(self):
        with patch.object(routes, "translator", Translator()):
            with self.assertRaises(routes.HTTPException) as failure:
                routes.translate(TranslateRequest(text="Olá", source_language="pt", target_languages=["en"]))
            self.assertEqual(failure.exception.status_code, 503)

    def test_whitespace_input_rejected(self):
        with self.assertRaises(ValueError):
            TranslateRequest(text="   ", source_language="pt", target_languages=["en"])

    def test_same_language_bypasses_inference(self):
        engine = self.engine()
        result = engine.translate("Olá", "pt", ["pt"])
        self.assertEqual(result["translations"], {"pt": "Olá"})
        engine.model.generate.assert_not_called()


if __name__ == "__main__":
    unittest.main()
