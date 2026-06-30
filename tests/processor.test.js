const test = require('node:test');
const assert = require('node:assert/strict');
const { ReportRequestProcessor } = require('../src/report-request-processor');

class FakeEmailClient {
  constructor({ fail = false } = {}) {
    this.fail = fail;
    this.messages = [];
  }

  async sendConfirmation(message) {
    if (this.fail) {
      throw new Error('SES rejected the message');
    }

    this.messages.push(message);
  }
}

test('processes a valid report request and sends confirmation email', async () => {
  const emailClient = new FakeEmailClient();
  const processor = new ReportRequestProcessor({
    emailClient,
    fromEmail: 'no-reply@example.com',
    configurationSetName: 'report-mailer-events',
    workDelayMs: 0,
  });

  const result = await processor.process({
    requestId: 'req-1001',
    destinationEmail: 'Student@Example.com',
    reportType: 'academic-summary',
    requestedBy: 'qa',
  });

  assert.equal(result.status, 'CONFIRMATION_SENT');
  assert.equal(result.destinationEmail, 'student@example.com');
  assert.equal(emailClient.messages.length, 1);
  assert.equal(emailClient.messages[0].configurationSetName, 'report-mailer-events');
});

test('rejects invalid destination email before calling SES', async () => {
  const emailClient = new FakeEmailClient();
  const processor = new ReportRequestProcessor({
    emailClient,
    fromEmail: 'no-reply@example.com',
    workDelayMs: 0,
  });

  await assert.rejects(
    () => processor.process({ destinationEmail: 'wrong-email', reportType: 'daily' }),
    /destinationEmail/,
  );

  assert.equal(emailClient.messages.length, 0);
});

test('propagates SES failures so SQS can retry the message', async () => {
  const processor = new ReportRequestProcessor({
    emailClient: new FakeEmailClient({ fail: true }),
    fromEmail: 'no-reply@example.com',
    workDelayMs: 0,
  });

  await assert.rejects(
    () => processor.process({ destinationEmail: 'ops@example.com', reportType: 'daily' }),
    /SES rejected/,
  );
});
