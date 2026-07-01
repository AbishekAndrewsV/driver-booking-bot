import { google } from 'googleapis';
import { JWT } from 'google-auth-library';
import config from './env.js';

const key = config.google.privateKey ?? '';

const auth = new JWT({
  email:   config.google.serviceAccountEmail,
  key,
  scopes:  ['https://www.googleapis.com/auth/calendar'],
});

const calendar = google.calendar({
  version: 'v3',
  auth,
  timeout: 10000,
});

const verifyCalendarConnection = async () => {
  try {
    const res = await calendar.calendars.get({ calendarId: config.google.calendarId });
    console.log(`[googleCalendar] ✅ Connected to calendar: "${res.data.summary}"`);
    return true;
  } catch (err) {
    const status = err?.response?.status;
    const reason = err?.response?.data?.error?.message || err.message;
    if (status === 401) throw new Error('[googleCalendar] ❌ Authentication failed (401). Check GOOGLE_PRIVATE_KEY.');
    if (status === 403) throw new Error('[googleCalendar] ❌ Permission denied (403). Share calendar with service account.');
    if (status === 404) throw new Error(`[googleCalendar] ❌ Calendar not found (404). Check GOOGLE_CALENDAR_ID.`);
    throw new Error(`[googleCalendar] ❌ Calendar connection failed: ${reason}`);
  }
};

export {
  calendar,
  auth,
  verifyCalendarConnection,
};

export const calendarId = config.google.calendarId;