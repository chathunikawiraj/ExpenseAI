import nodemailer from 'nodemailer';
import { env } from '../config/env';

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

const sendEmail = async (to: string, subject: string, message: string, url: string): Promise<void> => {
  if (env.NODE_ENV === 'test') {
    console.info(`[ExpenseAI Email - test] ${subject} for ${to}: ${url}`);
    return;
  }

  if (env.RESEND_API_KEY) {
    await sendWithResend(to, subject, message, url);
    return;
  }

  if (!env.SMTP_HOST) {
    if (env.NODE_ENV === 'production') {
      throw new Error('Email delivery is not configured.');
    }
    console.info(`[ExpenseAI Email - development only] ${subject} for ${to}: ${url}`);
    return;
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

export const sendVerificationEmail = (to: string, url: string): Promise<void> =>
  sendEmail(to, 'Verify your ExpenseAI email', 'Verify your email address to activate your account.', url);

export const sendPasswordResetEmail = (to: string, url: string): Promise<void> =>
  sendEmail(to, 'Reset your ExpenseAI password', 'This one-time password reset link expires in 30 minutes.', url);
