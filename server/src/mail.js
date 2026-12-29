// Sends emails through Brevo. It is called over HTTPS, because free hosts block the normal ports for email.
// On your own computer nothing is sent: the email appears in the server's window instead.
import { HttpError } from './errors.js';

const { BREVO_API_KEY, MAIL_FROM, NODE_ENV } = process.env;
const isSetUp = Boolean(BREVO_API_KEY && MAIL_FROM);
export const showsMailInLog = !isSetUp && NODE_ENV !== 'production';
export const canSendMail = isSetUp || showsMailInLog;

// Brevo's free plan sends 300 a day. Stopping earlier keeps a stranger from using all of them.
const MOST_A_DAY = 250;
let sent = { day: '', count: 0 };

export async function sendMail({ to, subject, text }) {
  if (!canSendMail) throw new HttpError(503, 'This server cannot send emails yet. Please ask the school office.');
  const day = new Date().toISOString().slice(0, 10);
  if (sent.day !== day) sent = { day, count: 0 };
  if (sent.count >= MOST_A_DAY) throw new HttpError(503, 'Too many emails were sent today. Please try again tomorrow.');
  sent.count += 1;

  if (!isSetUp) return console.log(`\n--- Email to ${to} ---\n${subject}\n\n${text}\n---\n`);
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': BREVO_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender: { email: MAIL_FROM, name: 'Education Management System' }, to: [{ email: to }], subject, textContent: text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    console.error('Brevo did not take an email:', response.status, await response.text());
    throw new HttpError(503, 'The email could not be sent. Please try again later.');
  }
}
