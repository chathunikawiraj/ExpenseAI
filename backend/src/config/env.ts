import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32).default('expenseai-development-access-secret-change-me'),
  JWT_REFRESH_SECRET: z.string().min(32).default('expenseai-development-refresh-secret-change-me'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z.string().optional().transform((value) => value === undefined ? undefined : value === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  GOOGLE_APPS_SCRIPT_URL: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().url().optional(),
  ),
  GOOGLE_APPS_SCRIPT_SECRET: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.string().min(32).optional(),
  ),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().trim().min(1).default('gpt-4o-mini'),
  INSIGHT_AI_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(15_000),
  INSIGHT_AI_ENABLED: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
});

const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success) {
  throw new Error(`Invalid backend environment: ${parsedEnv.error.message}`);
}

const resendFields = [
  parsedEnv.data.RESEND_API_KEY,
  parsedEnv.data.EMAIL_FROM,
];
const resendConfiguredCount = resendFields.filter(Boolean).length;
const resendConfigured = resendConfiguredCount === resendFields.length;

const smtpFields = [
  parsedEnv.data.SMTP_HOST,
  parsedEnv.data.SMTP_USER,
  parsedEnv.data.SMTP_PASS,
  parsedEnv.data.SMTP_FROM,
];
const smtpConfiguredCount = smtpFields.filter(Boolean).length;
const smtpConfigured = smtpConfiguredCount === smtpFields.length;

const googleAppsScriptFields = [
  parsedEnv.data.GOOGLE_APPS_SCRIPT_URL,
  parsedEnv.data.GOOGLE_APPS_SCRIPT_SECRET,
];
const googleAppsScriptConfiguredCount = googleAppsScriptFields.filter(Boolean).length;
const googleAppsScriptConfigured = googleAppsScriptConfiguredCount === googleAppsScriptFields.length;

if (resendConfiguredCount !== 0 && !resendConfigured) {
  throw new Error('RESEND_API_KEY and EMAIL_FROM must be configured together.');
}

if (smtpConfiguredCount !== 0 && !smtpConfigured) {
  throw new Error('SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM must all be configured together.');
}

if (googleAppsScriptConfiguredCount !== 0 && !googleAppsScriptConfigured) {
  throw new Error('GOOGLE_APPS_SCRIPT_URL and GOOGLE_APPS_SCRIPT_SECRET must be configured together.');
}

const cloudinaryFields = [
  parsedEnv.data.CLOUDINARY_CLOUD_NAME,
  parsedEnv.data.CLOUDINARY_API_KEY,
  parsedEnv.data.CLOUDINARY_API_SECRET,
];
const cloudinaryConfiguredCount = cloudinaryFields.filter(Boolean).length;
if (cloudinaryConfiguredCount !== 0 && cloudinaryConfiguredCount !== cloudinaryFields.length) {
  throw new Error(
    'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must be configured together.'
  );
}

if (parsedEnv.data.NODE_ENV === 'production' && ((!resendConfigured && !smtpConfigured && !googleAppsScriptConfigured) ||
    cloudinaryConfiguredCount !== cloudinaryFields.length ||
    parsedEnv.data.JWT_SECRET === 'expenseai-development-access-secret-change-me' ||
    parsedEnv.data.JWT_REFRESH_SECRET === 'expenseai-development-refresh-secret-change-me' ||
    parsedEnv.data.JWT_SECRET === parsedEnv.data.JWT_REFRESH_SECRET)) {
  throw new Error(
    'Production requires Resend or SMTP email configuration, Cloudinary configuration, and two distinct non-default JWT secrets.'
  );
}

export const env = parsedEnv.data;
