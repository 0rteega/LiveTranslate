import asyncio
import base64
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi import FastAPI, UploadFile, File
from websocket_transport import install_websocket


class TransportTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.app = FastAPI()

        @self.app.get('/health')
        async def health():
            return {'ready': True}

        @self.app.post('/audio')
        async def audio(audio: UploadFile = File(...)):
            return {'size': len(await audio.read()), 'name': audio.filename}

        install_websocket(self.app)

    async def exchange(self, requests, headers=None):
        inbox = asyncio.Queue()
        await inbox.put({'type': 'websocket.connect'})
        replies = []
        accepted = asyncio.Event()

        async def send(event):
            if event['type'] == 'websocket.accept':
                accepted.set()
            if event['type'] == 'websocket.close':
                accepted.set()
            if event['type'] == 'websocket.send':
                replies.append(json.loads(event['text']))
                if len(replies) == len(requests):
                    await inbox.put({'type': 'websocket.disconnect', 'code': 1000})

        scope = {'type': 'websocket', 'asgi': {'version': '3.0'},
                 'scheme': 'ws', 'path': '/ws', 'raw_path': b'/ws',
                 'root_path': '', 'query_string': b'', 'headers': headers or [],
                 'client': ('127.0.0.1', 123), 'server': ('127.0.0.1', 8000),
                 'subprotocols': []}
        task = asyncio.create_task(self.app(scope, inbox.get, send))
        await asyncio.wait_for(accepted.wait(), 3)
        for request in requests:
            await inbox.put({'type': 'websocket.receive', 'text': json.dumps(request)})
        await asyncio.wait_for(task, 3)
        return replies

    async def test_requests_and_errors_share_connection(self):
        replies = await self.exchange([
            {'id': 'one', 'path': '/health'},
            {'id': 'bad', 'path': 'https://example.com/'},
            {'id': 'missing', 'path': '/missing'},
        ])
        replies = {reply['id']: reply for reply in replies}
        self.assertEqual(replies['one']['status'], 200)
        self.assertIn(b'true', base64.b64decode(replies['one']['body']))
        self.assertIn('error', replies['bad'])
        self.assertEqual(replies['missing']['status'], 404)

    async def test_multipart_audio(self):
        body = b'--boundary\r\nContent-Disposition: form-data; name="audio"; filename="test.webm"\r\nContent-Type: audio/webm\r\n\r\n1234\r\n--boundary--\r\n'
        replies = await self.exchange([{'id': 'audio', 'path': '/audio', 'method': 'POST',
                         'headers': {'content-type': 'multipart/form-data; boundary=boundary'},
                         'body': base64.b64encode(body).decode()}])
        self.assertEqual(replies[0]['status'], 200)
        self.assertIn(b'"size":4', base64.b64decode(replies[0]['body']))

    async def test_direct_browser_access_rejected(self):
        self.assertEqual(await self.exchange([], [(b'origin', b'https://example.com')]), [])


if __name__ == '__main__':
    unittest.main()
