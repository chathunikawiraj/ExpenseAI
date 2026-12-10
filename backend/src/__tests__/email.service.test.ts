import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { sendVerificationEmail } from '../services/email.service.js';

test('sends verification email through the Resend HTTPS API', async () => {
  const previousFetch = globalThis.fetch;
  const previousNodeEnv = env.NODE_ENV;
  const previousApiKey = env.RESEND_API_KEY;
  const previousEmailFrom = env.EMAIL_FROM;
  let requestUrl = '';
  let requestInit: RequestInit | undefined;

  env.NODE_ENV = 'production';
  env.RESEND_API_KEY = 'test-resend-key';
  env.EMAIL_FROM = 'ExpenseAI <no-reply@example.com>';
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(null, { status: 200 });
  };

  try {
    await sendVerificationEmail('user@example.com', 'https://example.com/verify?token=sample');

    assert.equal(requestUrl, 'https://api.resend.com/emails');
    assert.equal(requestInit?.method, 'POST');
    assert.equal(new Headers(requestInit?.headers).get('authorization'), 'Bearer test-resend-key');
    assert.deepEqual(JSON.parse(String(requestInit?.body)), {
      from: 'ExpenseAI <no-reply@example.com>',
      to: ['user@example.com'],
      subject: 'Verify your ExpenseAI email',
      text: 'Verify your email address to activate your account.\n\nhttps://example.com/verify?token=sample',
      html: '<p>Verify your email address to activate your account.</p><p><a href="https://example.com/verify?token=sample">https://example.com/verify?token=sample</a></p>',
    });
  } finally {
    globalThis.fetch = previousFetch;
    env.NODE_ENV = previousNodeEnv;
    env.RESEND_API_KEY = previousApiKey;
    env.EMAIL_FROM = previousEmailFrom;
  }
});

test('surfaces Resend API failures instead of reporting email success', async () => {
  const previousFetch = globalThis.fetch;
  const previousNodeEnv = env.NODE_ENV;
  const previousApiKey = env.RESEND_API_KEY;
  const previousEmailFrom = env.EMAIL_FROM;
  const previousSmtpHost = env.SMTP_HOST;
  const previousSmtpUser = env.SMTP_USER;
  const previousSmtpPass = env.SMTP_PASS;
  const previousSmtpFrom = env.SMTP_FROM;

  env.NODE_ENV = 'production';
  env.RESEND_API_KEY = 'test-resend-key';
  env.EMAIL_FROM = 'ExpenseAI <no-reply@example.com>';
  env.SMTP_HOST = undefined;
  env.SMTP_USER = undefined;
  env.SMTP_PASS = undefined;
  env.SMTP_FROM = undefined;
  globalThis.fetch = async () => new Response(null, { status: 403 });

  try {
    await assert.rejects(
      sendVerificationEmail('user@example.com', 'https://example.com/verify?token=sample'),
      /Resend email request failed with status 403/
    );
  } finally {
    globalThis.fetch = previousFetch;
    env.NODE_ENV = previousNodeEnv;
    env.RESEND_API_KEY = previousApiKey;
    env.EMAIL_FROM = previousEmailFrom;
    env.SMTP_HOST = previousSmtpHost;
    env.SMTP_USER = previousSmtpUser;
    env.SMTP_PASS = previousSmtpPass;
    env.SMTP_FROM = previousSmtpFrom;
  }
});

test('falls back to SMTP when Resend delivery fails', async () => {
  const previousFetch = globalThis.fetch;
  const previousNodeEnv = env.NODE_ENV;
  const previousApiKey = env.RESEND_API_KEY;
  const previousEmailFrom = env.EMAIL_FROM;
  const previousSmtpHost = env.SMTP_HOST;
  const previousSmtpUser = env.SMTP_USER;
  const previousSmtpPass = env.SMTP_PASS;
  const previousSmtpFrom = env.SMTP_FROM;
  let smtpSendAttempted = false;

  env.NODE_ENV = 'production';
  env.RESEND_API_KEY = 'test-resend-key';
  env.EMAIL_FROM = 'ExpenseAI <no-reply@example.com>';
  env.SMTP_HOST = 'smtp.example.com';
  env.SMTP_USER = 'smtp-user';
  env.SMTP_PASS = 'smtp-password';
  env.SMTP_FROM = 'ExpenseAI <smtp@example.com>';
  globalThis.fetch = async () => new Response(null, { status: 403 });
  mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async () => {
      smtpSendAttempted = true;
      return { messageId: 'smtp-test-message' };
    },
  }));

  try {
    await sendVerificationEmail('user@example.com', 'https://example.com/verify?token=sample');
    assert.equal(smtpSendAttempted, true);
  } finally {
    mock.restoreAll();
    globalThis.fetch = previousFetch;
    env.NODE_ENV = previousNodeEnv;
    env.RESEND_API_KEY = previousApiKey;
    env.EMAIL_FROM = previousEmailFrom;
    env.SMTP_HOST = previousSmtpHost;
    env.SMTP_USER = previousSmtpUser;
    env.SMTP_PASS = previousSmtpPass;
    env.SMTP_FROM = previousSmtpFrom;
  }
});

test('sends email through the configured Google Apps Script endpoint', async () => {
  const previousFetch = globalThis.fetch;
  const previousNodeEnv = env.NODE_ENV;
  const previousAppsScriptUrl = env.GOOGLE_APPS_SCRIPT_URL;
  const previousAppsScriptSecret = env.GOOGLE_APPS_SCRIPT_SECRET;
  let requestUrl = '';
  let requestInit: RequestInit | undefined;

  env.NODE_ENV = 'production';
  env.GOOGLE_APPS_SCRIPT_URL = 'https://script.google.com/macros/s/test-deployment/exec';
  env.GOOGLE_APPS_SCRIPT_SECRET = 'a'.repeat(64);
  globalThis.fetch = async (input, init) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await sendVerificationEmail('user@example.com', 'https://example.com/verify?token=sample');

    assert.equal(requestUrl, env.GOOGLE_APPS_SCRIPT_URL);
    assert.equal(requestInit?.method, 'POST');
    assert.deepEqual(JSON.parse(String(requestInit?.body)), {
      secret: 'a'.repeat(64),
      to: 'user@example.com',
      subject: 'Verify your ExpenseAI email',
      text: 'Verify your email address to activate your account.\n\nhttps://example.com/verify?token=sample',
      html: '<p>Verify your email address to activate your account.</p><p><a href="https://example.com/verify?token=sample">https://example.com/verify?token=sample</a></p>',
    });
  } finally {
    globalThis.fetch = previousFetch;
    env.NODE_ENV = previousNodeEnv;
    env.GOOGLE_APPS_SCRIPT_URL = previousAppsScriptUrl;
    env.GOOGLE_APPS_SCRIPT_SECRET = previousAppsScriptSecret;
  }
});
