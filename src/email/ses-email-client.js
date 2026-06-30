class SesEmailClient {
  constructor({ region }) {
    this.region = region || process.env.AWS_REGION || 'us-east-1';
    this.clientPromise = undefined;
  }

  async sendConfirmation(message) {
    const { SendEmailCommand } = await import('@aws-sdk/client-sesv2');
    const client = await this.getClient();

    await client.send(new SendEmailCommand({
      FromEmailAddress: message.fromEmail,
      Destination: {
        ToAddresses: [message.to],
      },
      Content: {
        Simple: {
          Subject: { Data: message.subject, Charset: 'UTF-8' },
          Body: {
            Text: { Data: message.bodyText, Charset: 'UTF-8' },
          },
        },
      },
      ConfigurationSetName: message.configurationSetName || undefined,
    }));
  }

  async getClient() {
    if (!this.clientPromise) {
      this.clientPromise = import('@aws-sdk/client-sesv2')
        .then(({ SESv2Client }) => new SESv2Client({ region: this.region }));
    }

    return this.clientPromise;
  }
}

module.exports = {
  SesEmailClient,
};
