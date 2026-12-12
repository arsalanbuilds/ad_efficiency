import test from 'node:test';
import assert from 'node:assert/strict';
import { JourneySession } from '../static/js/session.mjs';
const observation = { step_number: 0, current_budget: 100 };

test('concurrent submit, back and replay cannot duplicate a server decision', async () => {
  const calls = []; let release;
  const session = new JourneySession(async (url, payload) => {
    calls.push([url, payload]);
    if (url === '/reset') return { observation };
    return new Promise(resolve => { release = resolve; });
  }, () => 'unique');
  await session.start();
  const a = session.commit('tech_ad', 10), b = session.commit('tech_ad', 10);
  assert.equal(a, b);
  release({ observation: { step_number: 1, current_budget: 90 }, done: false });
  await a;
  await session.commit('shopping_ad', 50);
  assert.equal(calls.filter(([url]) => url === '/step').length, 1);
  assert.equal(session.observation.current_budget, 90);
});

test('retry after a lost response keeps exact request identity and inputs', async () => {
  const calls = []; let attempt = 0, id = 0;
  const session = new JourneySession(async (url, payload) => {
    if (url === '/reset') return { observation };
    calls.push(structuredClone(payload));
    if (!attempt++) throw new Error('Connection lost');
    return { observation: { step_number: 1, current_budget: 90 }, done: false };
  }, () => `id-${++id}`);
  await session.start();
  await assert.rejects(session.commit('tech_ad', 10));
  await session.commit('general_ad', 30);
  assert.deepEqual(calls[0], calls[1]);
  session.nextDecision();
  await session.commit('shopping_ad', 5);
  assert.notEqual(calls[2].request_id, calls[1].request_id);
  assert.equal(calls[2].expected_step_number, 1);
});

test('completed episodes require a new reset and get a new session', async () => {
  let id = 0;
  const session = new JourneySession(async url => url === '/reset' ? { observation } : { observation: { step_number: 1, current_budget: 0 }, done: true }, () => `id-${++id}`);
  await session.start(); const first = session.sessionId;
  await session.commit('tech_ad', 100);
  assert.throws(() => session.nextDecision());
  await session.start('hard');
  assert.notEqual(first, session.sessionId);
  assert.equal(session.result, null);
  assert.equal(session.task, 'hard');
});

test('default IDs work on local HTTP without crypto.randomUUID', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  const getRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  const requests = [];
  try {
    Object.defineProperty(globalThis, 'crypto', { value: { getRandomValues }, configurable: true });
    const session = new JourneySession(async (path, body) => {
      requests.push(body);
      return { observation: { step_number: path === '/reset' ? 0 : 1 } };
    });
    await session.start();
    await session.commit('tech_ad', 10);
    assert.match(requests[0].session_id, /^[0-9a-f]{32}$/);
    assert.equal(requests[1].session_id, requests[0].session_id);
    assert.match(requests[1].request_id, /^[0-9a-f]{32}$/);
    assert.notEqual(requests[1].request_id, requests[1].session_id);
  } finally {
    Object.defineProperty(globalThis, 'crypto', original);
  }
});
