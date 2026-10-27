import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient
import app
from translator import TranslationInputError


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app.app)

    def test_unloaded_is_503(self):
        response = self.client.post('/translate', json={'text': 'Olá', 'source_language': 'pt', 'target_languages': ['en']})
        self.assertEqual(response.status_code, 503)

    def test_validation(self):
        self.assertEqual(self.client.post('/translate', json={'text': ' ', 'source_language': 'pt', 'target_languages': ['en']}).status_code, 422)

    def test_translation_contract_and_input_error(self):
        with patch.object(type(app.translator), 'ready', property(lambda self: True)), \
             patch.object(app.translator, 'translate', return_value={'translations': {'en': 'Hello'}, 'processing_ms': 10, 'queue_ms': 0, 'batch_size': 1, 'memory': {}}):
            response = self.client.post('/translate', json={'text': 'Olá', 'source_language': 'pt', 'target_languages': ['en']})
            self.assertEqual(response.json()['translations']['en'], 'Hello')
        with patch.object(type(app.translator), 'ready', property(lambda self: True)), \
             patch.object(app.translator, 'translate', side_effect=TranslationInputError('unsupported')):
            self.assertEqual(self.client.post('/translate', json={'text': 'Olá', 'source_language': 'auto', 'target_languages': ['en']}).status_code, 422)

    def test_websocket_health(self):
        import base64
        with self.client.websocket_connect('/ws') as ws:
            ws.send_json({'id': 'health', 'path': '/health', 'method': 'GET', 'headers': {}, 'body': ''})
            reply = ws.receive_json()
            self.assertEqual(reply['id'], 'health')
            self.assertEqual(reply['status'], 200)
            self.assertIn(b'hymt', base64.b64decode(reply['body']))


if __name__ == '__main__':
    unittest.main()
