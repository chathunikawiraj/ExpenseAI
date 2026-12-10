const SECRET_PROPERTY = 'EXPENSEAI_MAILER_SECRET';
const ALLOWED_SUBJECTS = new Set([
  'Verify your ExpenseAI email',
  'Reset your ExpenseAI password',
]);

function doPost(event) {
  try {
    const payload = JSON.parse(event.postData.contents);
    const expectedSecret = PropertiesService.getScriptProperties().getProperty(SECRET_PROPERTY);

    if (!expectedSecret || payload.secret !== expectedSecret) {
      return jsonResponse({ success: false, error: 'Unauthorized.' });
    }

    if (
      typeof payload.to !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.to) ||
      !ALLOWED_SUBJECTS.has(payload.subject) ||
      typeof payload.text !== 'string' ||
      typeof payload.html !== 'string' ||
      payload.text.length > 12000 ||
      payload.html.length > 12000
    ) {
      return jsonResponse({ success: false, error: 'Invalid email request.' });
    }

    GmailApp.sendEmail(payload.to, payload.subject, payload.text, {
      htmlBody: payload.html,
      name: 'ExpenseAI',
    });

    return jsonResponse({ success: true });
  } catch (error) {
    console.error('ExpenseAI email send failed.');
    return jsonResponse({ success: false, error: 'Gmail could not send the message.' });
  }
}

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}
