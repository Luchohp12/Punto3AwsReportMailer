const { ReportRequestProcessor } = require('./report-request-processor');

class ConsoleEmailClient {
  async sendConfirmation(message) {
    console.log('SES email payload preview:', {
      to: message.to,
      subject: message.subject,
      configurationSetName: message.configurationSetName,
    });
  }
}

async function main() {
  const processor = new ReportRequestProcessor({
    emailClient: new ConsoleEmailClient(),
    fromEmail: 'no-reply@example.com',
    configurationSetName: 'report-mailer-events',
    workDelayMs: 100,
  });

  const result = await processor.process({
    requestId: 'demo-001',
    destinationEmail: 'student@example.com',
    reportType: 'academic-summary',
    requestedBy: 'qa.local',
  });

  console.log(result);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
