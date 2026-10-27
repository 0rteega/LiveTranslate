"""CPU-only regression tests for batched generation, without loading weights."""
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import torch
import config
from translator import Translator, TranslationInputError


class BatchInputs(dict):
    def to(self, device):
        return self


class BatchInferenceTests(unittest.TestCase):
    def setUp(self):
        self.translator = Translator()
        self.translator.torch = SimpleNamespace(cuda=Mock(), inference_mode=torch.inference_mode)
        self.translator.memory = lambda: {}
        self.processor = self.translator.processor = Mock()
        self.processor.apply_chat_template.return_value = BatchInputs(
            input_ids=torch.tensor([[0, 5, 6], [7, 8, 9]]),
            attention_mask=torch.tensor([[0, 1, 1], [1, 1, 1]]),
        )
        self.processor.decode.side_effect = lambda tokens, **kwargs: {10: 'English.<end_of_turn>', 20: 'Français.'}[int(tokens[0])]
        self.model = self.translator.model = Mock()
        self.model.device = 'cpu'
        self.model.generation_config = SimpleNamespace(eos_token_id=[1, 2], pad_token_id=0)
        self.model.generate.return_value = torch.tensor([[0, 5, 6, 10, 1, 0], [7, 8, 9, 20, 21, 2]])

    def test_one_generation_for_multiple_languages(self):
        result = self.translator.translate('Olá.', 'pt', ['en', 'fr', 'en', 'pt'])
        self.model.generate.assert_called_once()
        self.assertEqual(result['translations'], {'pt': 'Olá.', 'en': 'English.', 'fr': 'Français.'})
        self.assertEqual(result['generated_tokens'], {'pt': 0, 'en': 2, 'fr': 3})
        self.assertEqual(result['batch_size'], 2)
        args, kwargs = self.processor.apply_chat_template.call_args
        self.assertEqual([row[0]['content'][0]['target_lang_code'] for row in args[0]], ['en', 'fr'])
        self.assertTrue(kwargs['padding'])

    def test_single_language(self):
        self.model.generate.return_value = torch.tensor([[0, 5, 6, 10, 1]])
        result = self.translator.translate('Olá.', 'pt', ['en'])
        self.assertEqual(result['translations'], {'en': 'English.'})
        self.assertEqual(result['batch_size'], 1)

    def test_source_only_skips_generation(self):
        result = self.translator.translate('Olá.', 'pt', ['pt'])
        self.model.generate.assert_not_called()
        self.assertEqual(result['translations'], {'pt': 'Olá.'})

    def test_truncated_row_fails_entire_batch(self):
        self.model.generate.return_value = torch.tensor([[0, 5, 6, 10, 1], [7, 8, 9, 20, 21]])
        with self.assertRaisesRegex(RuntimeError, 'token limit'):
            self.translator.translate('Olá.', 'pt', ['en', 'fr'])

    def test_context_checked_before_generation(self):
        with patch.object(config, 'MAX_INPUT_TOKENS', 2):
            with self.assertRaises(TranslationInputError):
                self.translator.translate('Olá.', 'pt', ['en', 'fr'])
        self.model.generate.assert_not_called()


if __name__ == '__main__':
    unittest.main()
