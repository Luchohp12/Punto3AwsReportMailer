const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeReportRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Request body must be a JSON object.');
  }

  const destinationEmail = String(input.destinationEmail || '').trim().toLowerCase();
  if (!EMAIL_PATTERN.test(destinationEmail)) {
    throw new Error('destinationEmail is required and must be a valid email.');
  }

  const reportType = String(input.reportType || 'generic-report').trim();
  if (reportType.length < 3 || reportType.length > 80) {
    throw new Error('reportType must have between 3 and 80 characters.');
  }

  return {
    requestId: String(input.requestId || cryptoSafeId()).trim(),
    destinationEmail,
    reportType,
    requestedBy: input.requestedBy ? String(input.requestedBy).trim() : 'system',
    metadata: input.metadata && typeof input.metadata === 'object' ? input.metadata : {},
  };
}

function cryptoSafeId() {
  return `req-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

module.exports = {
  normalizeReportRequest,
};
