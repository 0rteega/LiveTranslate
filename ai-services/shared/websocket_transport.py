"""WebSocket transport for existing ASGI handlers, without loopback HTTP requests."""
import asyncio
import base64
import json
from urllib.parse import urlsplit

from fastapi import WebSocket, WebSocketDisconnect

MAX_BYTES = 24 * 1024 * 1024


def install_websocket(app):
    @app.websocket('/ws')
    async def websocket_endpoint(ws: WebSocket):
        # Services are private backends. Browsers must use the authenticated app gateway.
        if ws.headers.get('origin'):
            await ws.close(code=1008)
            return
        await ws.accept()
        tasks = set()
        send_lock = asyncio.Lock()

        async def execute(message):
            request_id = message.get('id')
            try:
                path = urlsplit(message['path'])
                method = message.get('method', 'GET')
                if (not isinstance(request_id, str) or path.scheme or path.netloc
                        or not path.path.startswith('/') or path.path == '/ws'
                        or method not in {'GET', 'POST', 'PUT', 'PATCH', 'DELETE'}):
                    raise ValueError('Invalid request')
                body = base64.b64decode(message.get('body', ''), validate=True)
                if len(body) > MAX_BYTES:
                    raise ValueError('Request too large')
                headers = [(str(k).lower().encode(), str(v).encode())
                           for k, v in message.get('headers', {}).items()
                           if str(k).lower() == 'content-type']
                headers.append((b'content-length', str(len(body)).encode()))
                scope = {'type': 'http', 'asgi': {'version': '3.0'}, 'http_version': '1.1',
                         'method': method, 'scheme': 'http', 'path': path.path,
                         'raw_path': path.path.encode(), 'query_string': path.query.encode(),
                         'root_path': '', 'headers': headers, 'client': ws.scope.get('client'),
                         'server': ws.scope.get('server'), 'app': app}
                delivered = False
                disconnected = asyncio.Event()
                status, response_headers, chunks = 500, {}, []

                async def receive():
                    nonlocal delivered
                    if not delivered:
                        delivered = True
                        return {'type': 'http.request', 'body': body, 'more_body': False}
                    await disconnected.wait()
                    return {'type': 'http.disconnect'}

                async def send(event):
                    nonlocal status, response_headers
                    if event['type'] == 'http.response.start':
                        status = event['status']
                        response_headers = {k.decode(): v.decode() for k, v in event.get('headers', [])}
                    elif event['type'] == 'http.response.body':
                        chunks.append(event.get('body', b''))
                        if sum(map(len, chunks)) > MAX_BYTES:
                            raise ValueError('Response too large')
                        if not event.get('more_body', False):
                            disconnected.set()

                await app(scope, receive, send)
                reply = {'id': request_id, 'status': status, 'headers': response_headers,
                         'body': base64.b64encode(b''.join(chunks)).decode()}
            except Exception as error:
                reply = {'id': request_id, 'error': str(error)}
            async with send_lock:
                await ws.send_json(reply)

        try:
            while True:
                raw = await ws.receive_text()
                if len(raw) > MAX_BYTES * 2:
                    await ws.close(code=1009)
                    break
                try:
                    message = json.loads(raw)
                    if not isinstance(message, dict):
                        raise ValueError('Expected object')
                except (ValueError, TypeError):
                    await ws.close(code=1008)
                    break
                if len(tasks) >= 16:
                    async with send_lock:
                        await ws.send_json({'id': message.get('id'), 'error': 'Too many pending requests'})
                    continue
                task = asyncio.create_task(execute(message))
                tasks.add(task)
                def finished(completed):
                    tasks.discard(completed)
                    if not completed.cancelled():
                        completed.exception()  # Retrieve send errors if the peer disconnects.
                task.add_done_callback(finished)
        except WebSocketDisconnect:
            pass
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
