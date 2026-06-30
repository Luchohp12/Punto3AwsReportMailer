const test = require('node:test');
const assert = require('node:assert/strict');
const { buildHandler } = require('../src/handler');

function eventWith(records) {
  return {
    Records: records.map((body, index) => ({
      messageId: `msg-${index + 1}`,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })),
  };
}

test('returns no batch failures when all messages are processed', async () => {
  const handler = buildHandler(() => ({
    process: async () => ({ status: 'CONFIRMATION_SENT' }),
  }));

  const result = await handler(eventWith([
    { destinationEmail: 'one@example.com', reportType: 'daily' },
    { destinationEmail: 'two@example.com', reportType: 'weekly' },
  ]));

  assert.deepEqual(result, { batchItemFailures: [] });
});

test('marks only failed messages for SQS retry', async () => {
  const handler = buildHandler(() => ({
    process: async (payload) => {
      if (payload.destinationEmail === 'bad@example.com') {
        throw new Error('simulated failure');
      }
    },
  }));

  const result = await handler(eventWith([
    { destinationEmail: 'ok@example.com', reportType: 'daily' },
    { destinationEmail: 'bad@example.com', reportType: 'daily' },
  ]));

  assert.deepEqual(result, {
    batchItemFailures: [{ itemIdentifier: 'msg-2' }],
  });
});

test('marks malformed JSON as failed', async () => {
  const handler = buildHandler(() => ({
    process: async () => undefined,
  }));

  const result = await handler(eventWith(['{invalid-json']));

  assert.deepEqual(result, {
    batchItemFailures: [{ itemIdentifier: 'msg-1' }],
  });
});
