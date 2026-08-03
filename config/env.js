import { z } from 'zod';

const envSchema = z.object({

  PORT: z
    .string()
    .default('3000')
    .transform((val) => parseInt(val, 10))
    .refine((val) => !isNaN(val) && val > 0 && val < 65536, {
      message: 'PORT must be a valid port number (1–65535)',
    }),

  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),

  LOG_LEVEL: z
    .enum(['debug', 'info', 'warn', 'error'])
    .default('info'),

  LOG_RETENTION_DAYS: z
    .string()
    .default('90')
    .transform((v) => parseInt(v, 10))
    .refine((v) => !isNaN(v) && v >= 1 && v <= 365, {
      message: 'LOG_RETENTION_DAYS must be between 1 and 365',
    }),

  GOOGLE_CHAT_PROJECT_NUMBER: z
    .string()
    .min(1, 'GOOGLE_CHAT_PROJECT_NUMBER is required'),

  GOOGLE_SERVICE_ACCOUNT_EMAIL: z
    .string()
    .email('GOOGLE_SERVICE_ACCOUNT_EMAIL must be a valid email address'),

  GOOGLE_PRIVATE_KEY: z
    .string()
    .min(100, 'GOOGLE_PRIVATE_KEY appears too short — paste the full RSA key')
    .transform((key) => key.replace(/\\n/g, '\n')),

  // Legacy single-calendar field — kept for Googlecalender.js connection check
  GOOGLE_CALENDAR_ID: z
    .string()
    .min(1, 'GOOGLE_CALENDAR_ID is required'),

  // ── Multi-driver calendars ────────────────────────────────────────────────────
  DRIVER1_NAME: z.string().default('Driver 1'),
  DRIVER1_CALENDAR_ID: z.string().min(1, 'DRIVER1_CALENDAR_ID is required'),

  DRIVER2_NAME: z.string().default('Driver 2'),
  // Optional — leave blank to run with one driver only
  DRIVER2_CALENDAR_ID: z.string().default(''),

  DRIVER_TIMEZONE: z
    .string()
    .default('Asia/Kolkata')
    .refine(
      (tz) => {
        try { Intl.DateTimeFormat(undefined, { timeZone: tz }); return true; }
        catch { return false; }
      },
      { message: 'DRIVER_TIMEZONE must be a valid IANA timezone' }
    ),

  DRIVER_WORK_START: z
    .string()
    .default('06:00')
    .refine((t) => /^\d{2}:\d{2}$/.test(t), {
      message: 'DRIVER_WORK_START must be in HH:mm format',
    }),

  DRIVER_WORK_END: z
    .string()
    .default('20:00')
    .refine((t) => /^\d{2}:\d{2}$/.test(t), {
      message: 'DRIVER_WORK_END must be in HH:mm format',
    }),

  DRIVER_MIN_SLOT_MINUTES: z
    .string()
    .default('60')
    .transform((val) => parseInt(val, 10))
    .refine((val) => !isNaN(val) && val >= 15 && val <= 480, {
      message: 'DRIVER_MIN_SLOT_MINUTES must be between 15 and 480',
    }),

  DRIVER_MAX_SLOT_MINUTES: z
    .string()
    .default('840')
    .transform((val) => parseInt(val, 10))
    .refine((val) => !isNaN(val) && val >= 30 && val <= 840, {
      message: 'DRIVER_MAX_SLOT_MINUTES must be between 30 and 840',
    }),

  // ── Microsoft Teams (optional) ───────────────────────────────────────────────
  TEAMS_APP_ID:       z.string().default(''),
  TEAMS_APP_PASSWORD: z.string().default(''),

  // ── WhatsApp (optional) ──────────────────────────────────────────────────────
  // WHATSAPP_VERIFY_TOKEN is needed for webhook verification even before the
  // full integration is configured — so it is read independently.
  WHATSAPP_VERIFY_TOKEN:    z.string().default(''),
  WHATSAPP_ACCESS_TOKEN:    z.string().default(''),
  WHATSAPP_PHONE_NUMBER_ID: z.string().default(''),

  // ── Telegram (optional) ─────────────────────────────────────────────────────
  TELEGRAM_BOT_TOKEN:    z.string().default(''),
  TELEGRAM_BOT_USERNAME: z.string().default(''),

  // ── Google Maps Geocoding (zone detection) ──────────────────────────────────
  GOOGLE_MAPS_API_KEY: z.string().default(''),

  // ── SMTP / Email (for /login OTP) ───────────────────────────────────────────
  SMTP_HOST: z.string().default('smtp.office365.com'),
  SMTP_PORT: z.string().default('587').transform((v) => parseInt(v, 10)),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.string().default(''),

  // ── SQL Server ───────────────────────────────────────────────────────────────
  SQL_SERVER: z.string().min(1, 'SQL_SERVER is required'),
  SQL_DATABASE: z.string().min(1, 'SQL_DATABASE is required'),
  SQL_USER: z.string().min(1, 'SQL_USER is required'),
  SQL_PASSWORD: z.string().min(1, 'SQL_PASSWORD is required'),
  SQL_PORT: z.string().default('1433'),
  SQL_ENCRYPT: z.string().default('false'),
  SQL_TRUST_CERT: z.string().default('true'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map(
    (issue) => `  ❌  ${issue.path.join('.')} — ${issue.message}`
  );
  console.error('\n[config] Environment validation failed:\n');
  console.error(issues.join('\n'));
  console.error('\n  👉  Check your .env file against .env.example\n');
  process.exit(1);
}

const env = parsed.data;

// Build the active drivers list — Driver 2 is only included when its calendar ID is set
const drivers = [
  { id: 1, name: env.DRIVER1_NAME, calendarId: env.DRIVER1_CALENDAR_ID },
  ...(env.DRIVER2_CALENDAR_ID
    ? [{ id: 2, name: env.DRIVER2_NAME, calendarId: env.DRIVER2_CALENDAR_ID }]
    : []),
];

const config = {
  port:    env.PORT,
  nodeEnv: env.NODE_ENV,
  isDev:   env.NODE_ENV === 'development',
  isProd:  env.NODE_ENV === 'production',

  logging: {
    level:         env.LOG_LEVEL,
    retentionDays: env.LOG_RETENTION_DAYS,
  },

  googleChat: {
    projectNumber: env.GOOGLE_CHAT_PROJECT_NUMBER,
  },

  google: {
    serviceAccountEmail: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
    privateKey:          env.GOOGLE_PRIVATE_KEY,
    calendarId:          env.GOOGLE_CALENDAR_ID,
    mapsApiKey:          env.GOOGLE_MAPS_API_KEY || null,
  },

  driver: {
    timezone:       env.DRIVER_TIMEZONE,
    workStart:      env.DRIVER_WORK_START,
    workEnd:        env.DRIVER_WORK_END,
    minSlotMinutes: env.DRIVER_MIN_SLOT_MINUTES,
    maxSlotMinutes: env.DRIVER_MAX_SLOT_MINUTES,
  },

  // Array of active driver objects — calendarService uses this for multi-driver queries
  drivers,

  // Optional platform configs — null when env vars are not set
  teams: env.TEAMS_APP_ID ? {
    appId:       env.TEAMS_APP_ID,
    appPassword: env.TEAMS_APP_PASSWORD,
  } : null,

  // verifyToken is always exposed so webhook verification works even before
  // the full WhatsApp integration is configured (ACCESS_TOKEN may still be unset).
  whatsapp: {
    verifyToken:   env.WHATSAPP_VERIFY_TOKEN,
    accessToken:   env.WHATSAPP_ACCESS_TOKEN   || null,
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || null,
    configured:    Boolean(env.WHATSAPP_ACCESS_TOKEN),
  },

  telegram: env.TELEGRAM_BOT_TOKEN ? {
    token:      env.TELEGRAM_BOT_TOKEN,
    username:   env.TELEGRAM_BOT_USERNAME || null,
    configured: true,
  } : null,

  smtp: {
    host:       env.SMTP_HOST,
    port:       env.SMTP_PORT,
    user:       env.SMTP_USER   || null,
    pass:       env.SMTP_PASS   || null,
    from:       env.SMTP_FROM   || env.SMTP_USER || null,
    configured: Boolean(env.SMTP_USER),
  },

  sql: {
    server:   env.SQL_SERVER,
    database: env.SQL_DATABASE,
    user:     env.SQL_USER,
    password: env.SQL_PASSWORD,
    port:     parseInt(env.SQL_PORT, 10),
    encrypt:  env.SQL_ENCRYPT !== 'false',
    trustCert: env.SQL_TRUST_CERT === 'true',
  },
};

export default config;
