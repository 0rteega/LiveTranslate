"""CPU regression tests; no weights, downloads, or GPU required."""
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import torch
import config
from translator import Translator, TranslationInputError, normalize_language


class Inputs(dict):
    def to(self, device):
        return self


class BatchTests(unittest.TestCase):
    def setUp(self):
        self.engine = Translator()
        self.engine.torch = SimpleNamespace(cuda=Mock(), inference_mode=torch.inference_mode)
        self.engine.memory = lambda: {}
        self.engine.tokenizer = Mock()
        self.engine.tokenizer.apply_chat_template.return_value = Inputs(
            input_ids=torch.tensor([[0, 5, 6], [7, 8, 9]]),
            attention_mask=torch.tensor([[0, 1, 1], [1, 1, 1]]))
        self.engine.tokenizer.decode.side_effect = lambda ids, **kw: {10: 'Hello.', 20: 'Bonjour.'}[int(ids[0])]
        self.engine.model = Mock(device='cpu')
        self.engine.model.generation_config = SimpleNamespace(eos_token_id=[1, 2])
        self.engine.model.generate.return_value = torch.tensor([[0, 5, 6, 10, 1, 0], [7, 8, 9, 20, 21, 2]])

    def test_batch_mapping_and_padding(self):
        result = self.engine.translate('Olá.', 'pt', ['en', 'fr', 'en', 'pt-BR'])
        self.assertEqual(result['translations'], {'pt-BR': 'Olá.', 'en': 'Hello.', 'fr': 'Bonjour.'})
        self.assertEqual(result['generated_tokens'], {'pt-BR': 0, 'en': 2, 'fr': 3})
        self.assertEqual(result['batch_size'], 2)
        self.engine.model.generate.assert_called_once()
        args, kwargs = self.engine.tokenizer.apply_chat_template.call_args
        self.assertIn('English', args[0][0][0]['content'])
        self.assertIn('French', args[0][1][0]['content'])
        self.assertTrue(kwargs['padding'])
        self.assertFalse(kwargs['truncation'])

    def test_passthrough_does_not_generate(self):
        self.assertEqual(self.engine.translate('Olá.', 'pt-PT', ['pt', 'pt-BR'])['batch_size'], 0)
        self.engine.model.generate.assert_not_called()

    def test_unsupported_language_rejected_before_inference(self):
        for language in ['auto', 'sw', 'unknown']:
            with self.assertRaises(TranslationInputError):
                self.engine.translate('Olá.', language, ['en'])
        self.engine.model.generate.assert_not_called()

    def test_limit_and_context(self):
        with patch.object(config, 'MAX_BATCH_SIZE', 1):
            with self.assertRaises(TranslationInputError):
                self.engine.translate('Olá.', 'pt', ['en', 'fr'])
        with patch.object(config, 'CONTEXT_TOKENS', config.MAX_NEW_TOKENS + 2):
            with self.assertRaises(TranslationInputError):
                self.engine.translate('Olá.', 'pt', ['en', 'fr'])
        self.engine.model.generate.assert_not_called()

    def test_truncation_fails_and_releases_lock(self):
        self.engine.model.generate.return_value = torch.tensor([[0, 5, 6, 10, 1], [7, 8, 9, 20, 21]])
        with self.assertRaisesRegex(RuntimeError, 'token limit'):
            self.engine.translate('Olá.', 'pt', ['en', 'fr'])
        self.assertFalse(self.engine.lock.locked())

    def test_empty_output_fails(self):
        self.engine.tokenizer.decode.side_effect = lambda *args, **kw: ' '
        with self.assertRaisesRegex(RuntimeError, 'Empty'):
            self.engine.translate('Olá.', 'pt', ['en'])

    def test_inference_failure_releases_lock(self):
        self.engine.model.generate.side_effect = RuntimeError('CUDA out of memory')
        with self.assertRaisesRegex(RuntimeError, 'out of memory'):
            self.engine.translate('Olá.', 'pt', ['en'])
        self.assertFalse(self.engine.lock.locked())

    def test_queue_timeout(self):
        self.engine.lock.acquire()
        try:
            with patch.object(config, 'QUEUE_TIMEOUT', 0.001):
                with self.assertRaisesRegex(RuntimeError, 'queue is full'):
                    self.engine.translate('Olá.', 'pt', ['en'])
        finally:
            self.engine.lock.release()
        self.engine.model.generate.assert_not_called()

    def test_missing_snapshot_does_not_download(self):
        with patch.object(config, 'MODEL_PATH', Path('/tmp/missing-hymt-snapshot')):
            with self.assertRaisesRegex(RuntimeError, 'download_model.py once'):
                Translator().load()

    def test_offline_loading_flags(self):
        import tempfile
        import json
        from transformers import AutoTokenizer, AutoModelForCausalLM
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / 'provisioned.json').write_text(json.dumps({'revision': 'test'}))
            cuda = Mock()
            cuda.is_available.return_value = False
            tokenizer = Mock(pad_token_id=0)
            with patch.object(config, 'MODEL_PATH', path), patch.object(torch, 'cuda', cuda), \
                 patch.object(AutoTokenizer, 'from_pretrained', return_value=tokenizer) as tok, \
                 patch.object(AutoModelForCausalLM, 'from_pretrained') as model:
                engine = Translator()
                engine.load()
                for call in [tok.call_args, model.call_args]:
                    self.assertEqual(call.args[0], path)
                    self.assertTrue(call.kwargs['local_files_only'])
                    self.assertFalse(call.kwargs['trust_remote_code'])
                self.assertEqual(tokenizer.padding_side, 'left')
                self.assertEqual(model.call_args.kwargs['device_map'], {'': 'cpu'})
                self.assertEqual(model.call_args.kwargs['dtype'], torch.bfloat16)
                self.assertEqual((engine.device, engine.precision, engine.memory()), ('cpu', 'bf16', {}))


if __name__ == '__main__':
    unittest.main()
