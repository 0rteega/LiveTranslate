const test = require('node:test');
const assert = require('node:assert/strict');
const WebSocket = require('ws');
const base = process.env.TEST_WS_URL || 'wss://127.0.0.1:3000';
const origin = base.replace(/^ws/, 'http');

function open(path, headers = { Origin: origin }) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(base + path, { rejectUnauthorized: false, headers });
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}
function receive(socket) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Response timed out')), 30000);
    socket.once('message', data => { clearTimeout(timeout); resolve(JSON.parse(data)); });
  });
}

test('gateway preserves route authentication and rejects external destinations', async () => {
  const socket = await open('/ws');
  try {
    const first = receive(socket);
    socket.send(JSON.stringify({ id: 'auth', path: '/api/sessions/transport-test/translate', method: 'POST', body: Buffer.from('{}').toString('base64'), headers: { 'content-type': 'application/json' } }));
    const reply = await first;
    assert.equal(reply.id, 'auth');
    assert.equal(reply.status, 401);
    const second = receive(socket);
    socket.send(JSON.stringify({ id: 'external', path: '//example.com/' }));
    assert.match((await second).error, /Invalid request/);
  } finally { socket.close(); }
});

test('listener receives connection metadata over WebSocket', async () => {
  const socket = await open('/ws/sessions/transport-test/listen?lang=en&voice=false');
  try {
    const reply = await receive(socket);
    assert.equal(reply.type, 'connected');
    assert.equal(reply.language, 'en');
    assert.equal(reply.voiceEnabled, false);
  } finally { socket.close(); }
});

test('cross-origin upgrade is rejected', async () => {
  await assert.rejects(open('/ws', { Origin: 'https://example.com' }));
});

test('application sockets work after Next handles an HTTP request', async () => {
  const https = require('node:https');
  await new Promise((resolve, reject) => {
    https.get(origin + '/favicon.svg', { rejectUnauthorized: false }, response => {
      response.resume(); response.once('end', resolve);
    }).once('error', reject);
  });
  const socket = await open('/ws');
  try {
    const reply = receive(socket);
    socket.send(JSON.stringify({ id: 'after-http', path: '//invalid' }));
    assert.match((await reply).error, /Invalid request/);
  } finally { socket.close(); }
});

if (process.env.TEST_HMR === 'true') test('Next development hot reload upgrades successfully', async () => {
  const socket = await open('/_next/webpack-hmr');
  socket.close();
});
