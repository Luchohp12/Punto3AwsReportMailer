const { normalizeReportRequest } = require('./validation');
const { SesEmailClient } = require('./email/ses-email-client');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class ReportRequestProcessor {
  constructor({ emailClient, fromEmail, configurationSetName, workDelayMs = 2000 }) {
    this.emailClient = emailClient;
    this.fromEmail = fromEmail;
    this.configurationSetName = configurationSetName;
    this.workDelayMs = workDelayMs;
  }

  async process(rawRequest, context = {}) {
    // Validate at the boundary. Bad payloads must be visible and retryable.
    const request = normalizeReportRequest(rawRequest);

    // Simulates the heavy report job. In production this would call the report engine.
    if (this.workDelayMs > 0) {
      await sleep(this.workDelayMs);
    }

    await this.emailClient.sendConfirmation({
      to: request.destinationEmail,
      fromEmail: this.fromEmail,
      configurationSetName: this.configurationSetName,
      subject: `Report request received: ${request.reportType}`,
      bodyText: buildEmailBody(request, context),
    });

    return {
      requestId: request.requestId,
      destinationEmail: request.destinationEmail,
      status: 'CONFIRMATION_SENT',
    };
  }
}

function buildEmailBody(request, context) {
  return [
    'Hello,',
    '',
    `Your report request was received and queued successfully.`,
    `Request ID: ${request.requestId}`,
    `Report type: ${request.reportType}`,
    `Requested by: ${request.requestedBy}`,
    context.messageId ? `Queue message ID: ${context.messageId}` : undefined,
    '',
    'Regards,',
    'Report Automation Service',
  ].filter(Boolean).join('\n');
}

function createDefaultProcessor() {
  const fromEmail = process.env.SES_FROM_EMAIL;
  if (!fromEmail) {
    throw new Error('SES_FROM_EMAIL environment variable is required.');
  }

  return new ReportRequestProcessor({
    emailClient: new SesEmailClient({ region: process.env.AWS_REGION }),
    fromEmail,
    configurationSetName: process.env.SES_CONFIGURATION_SET,
    workDelayMs: Number(process.env.SIMULATED_WORK_MS || 2000),
  });
}

module.exports = {
  ReportRequestProcessor,
  createDefaultProcessor,
  buildEmailBody,
};
