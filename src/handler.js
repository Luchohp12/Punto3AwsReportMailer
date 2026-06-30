const { createDefaultProcessor } = require('./report-request-processor');

let cachedProcessor;

function getProcessor() {
  if (!cachedProcessor) {
    cachedProcessor = createDefaultProcessor();
  }

  return cachedProcessor;
}

function buildHandler(processorFactory = getProcessor) {
  return async function handler(event) {
    const records = Array.isArray(event.Records) ? event.Records : [];
    const batchItemFailures = [];
    const processor = processorFactory();

    for (const record of records) {
      try {
        const body = JSON.parse(record.body);
        await processor.process(body, { messageId: record.messageId });
      } catch (error) {
        // Keep logs operational. Avoid dumping raw payloads or emails in errors.
        console.error('Failed to process report message', {
          messageId: record.messageId,
          error: error.message,
        });

        batchItemFailures.push({ itemIdentifier: record.messageId });
      }
    }

    return { batchItemFailures };
  };
}

exports.handler = buildHandler();
exports.buildHandler = buildHandler;
