// ADAPTER PATTERN (DUET-8)
//
// The reminder service needs one thing from an email provider:
//     await mailer.send({ to, subject, text })
// Each provider has its own API, so each gets a small adapter that turns that
// one call into the provider's request. The reminder service never knows which
// provider is in use, and switching providers means writing one new adapter.
//
// createMailer() picks the adapter from environment variables (a simple
// factory). Without an API key it uses the console adapter, so the app and
// the tests run anywhere without sending real email.

// Logs the email instead of sending it. Used in development and tests.
function createConsoleMailer(log = console.log) {
  return {
    name: 'console',
    async send({ to, subject, text }) {
      log(`[email] to=${to} subject="${subject}"\n${text}`);
    },
  };
}

// Sends through Brevo's transactional email API (free tier: 300 emails a
// day). The sender address must be verified in the Brevo dashboard.
// https://developers.brevo.com/reference/sendtransacemail
function createBrevoMailer({ apiKey, from, fetchImpl = fetch }) {
  return {
    name: 'brevo',
    async send({ to, subject, text }) {
      const response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: 'DueTmr', email: from },
          to: [{ email: to }],
          subject,
          textContent: text,
        }),
      });
      if (!response.ok) {
        // Keep the provider's reason (for example an unverified sender) for
        // the logs, but never the API key.
        const detail = await response.text().catch(() => '');
        throw new Error(`Brevo rejected the email (HTTP ${response.status}): ${detail.slice(0, 200)}`);
      }
    },
  };
}

function createMailer(env = process.env) {
  if (env.BREVO_API_KEY) {
    if (!env.MAIL_FROM) throw new Error('MAIL_FROM is missing. Set it to the sender address verified in Brevo.');
    return createBrevoMailer({ apiKey: env.BREVO_API_KEY, from: env.MAIL_FROM });
  }
  return createConsoleMailer();
}

module.exports = { createMailer, createConsoleMailer, createBrevoMailer };
