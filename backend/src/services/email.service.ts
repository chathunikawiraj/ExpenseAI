import nodemailer from 'nodemailer';
import { env } from '../config/env';

const sendWithGoogleAppsScript = async (
  to: string,
  subject: string,
  message: string,
  url: string,
): Promise<void> => {
  if (!env.GOOGLE_APPS_SCRIPT_URL || !env.GOOGLE_APPS_SCRIPT_SECRET) {
    throw new Error('Google Apps Script email delivery requires GOOGLE_APPS_SCRIPT_URL and GOOGLE_APPS_SCRIPT_SECRET.');
  }

  const response = await fetch(env.GOOGLE_APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret: env.GOOGLE_APPS_SCRIPT_SECRET,
      to,
      subject,
      text: `${message}\n\n${url}`,
      html: `<p>${message}</p><p><a href="${url}">${url}</a></p>`,
    }),
    signal: AbortSignal.timeout(15_000),
  });

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    throw new Error(`Google Apps Script returned an unreadable response (HTTP ${response.status}).`);
  }

  const result = responseBody !== null && typeof responseBody === 'object'
    ? responseBody as Record<string, unknown>
    : {};
  if (!response.ok || result.success !== true) {
    const detail = typeof result.error === 'string' ? ` ${result.error}` : '';
    throw new Error(`Google Apps Script email delivery failed (HTTP ${response.status}).${detail}`);
  }
};

const sendWithResend = async (to: string, subject: string, message: string, url: string): Promise<void> => {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new Error('Resend email delivery requires RESEND_API_KEY and EMAIL_FROM.');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [to],
      subject,
      text: `${message}\n\n${url}`,
      html: `<p>${message}</p><p><a href="${url}">${url}</a></p>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Resend email request failed with status ${response.status}.`);
  }
};

const sendWithSmtp = async (to: string, subject: string, message: string, url: string): Promise<void> => {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.SMTP_FROM) {
    throw new Error('SMTP email delivery requires SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM.');
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text: `${message}\n\n${url}`,
    html: `<p>${message}</p><p><a href="${url}">${url}</a></p>`,
  });
};

const sendEmail = async (to: string, subject: string, message: string, url: string): Promise<void> => {
  if (env.NODE_ENV === 'test') {
    console.info(`[ExpenseAI Email - test] ${subject} for ${to}: ${url}`);
    return;
  }

  if (env.GOOGLE_APPS_SCRIPT_URL) {
    await sendWithGoogleAppsScript(to, subject, message, url);
    return;
  }

  if (env.RESEND_API_KEY) {
    try {
      await sendWithResend(to, subject, message, url);
    } catch (resendError) {
      if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS || !env.SMTP_FROM) {
        throw resendError;
      }

      console.warn('[ExpenseAI Email] Resend delivery failed; trying the configured SMTP fallback.', resendError);
      try {
        await sendWithSmtp(to, subject, message, url);
      } catch (smtpError) {
        console.error('[ExpenseAI Email] SMTP fallback also failed:', smtpError);
        throw new Error('Email delivery failed through both Resend and SMTP.');
      }
    }
    return;
  }

  if (!env.SMTP_HOST) {
    if (env.NODE_ENV === 'production') {
      throw new Error('Email delivery is not configured.');
    }
    console.info(`[ExpenseAI Email - development only] ${subject} for ${to}: ${url}`);
    return;
  }

  await sendWithSmtp(to, subject, message, url);
};

export const sendVerificationEmail = (to: string, url: string): Promise<void> =>
  sendEmail(to, 'Verify your ExpenseAI email', 'Verify your email address to activate your account.', url);

export const sendPasswordResetEmail = (to: string, url: string): Promise<void> =>
  sendEmail(to, 'Reset your ExpenseAI password', 'This one-time password reset link expires in 30 minutes.', url);
