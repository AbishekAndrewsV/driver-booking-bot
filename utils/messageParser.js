/**
 * utils/messageParser.js
 * Google Chat command parser — slash command edition.
 *
 * Supported commands:
 *   /help
 *   /available
 *   /available today|tomorrow|DD/MM/YYYY|DD-MM-YYYY
 *   /available this week
 *   /available next week
 *   /book DD/MM/YYYY 8am 3          ← NEW: start time + num hours
 *   /book DD/MM/YYYY 8am-11am       ← legacy: time range still works
 *   /cancel BK-xxxxxxxx
 *   /cancel all
 *   /mybookings
 *   /status BK-xxxxxxxx
 *   /today
 *   /upcoming
 *   /driverlogin 1|2
 *   /driverlogout
 *   /myslots
 */

export const INTENTS = Object.freeze({
  AVAILABILITY:      'AVAILABILITY',
  AVAILABILITY_WEEK: 'AVAILABILITY_WEEK',
  AVAILABILITY_NEXT: 'AVAILABILITY_NEXT',
  BOOK:              'BOOK',
  CANCEL:            'CANCEL',
  CANCEL_ALL:        'CANCEL_ALL',
  STATUS:            'STATUS',
  MY_BOOKINGS:       'MY_BOOKINGS',
  UPCOMING:          'UPCOMING',
  HELP:              'HELP',
  DRIVER_LOGIN:      'DRIVER_LOGIN',
  DRIVER_LOGOUT:     'DRIVER_LOGOUT',
  MY_SLOTS:          'MY_SLOTS',
  PHONE_NUMBER:      'PHONE_NUMBER',
  LOGIN:             'LOGIN',
  LOGOUT:            'LOGOUT',
  UNKNOWN:           'UNKNOWN',
});

// ── Tokens ────────────────────────────────────────────────────────────────────

const BOOKING_REF_PATTERN = /BK-[0-9a-f]{8}/i;

// Matches: tdy, today, tmrw, tomorrow, DD/MM/YYYY, DD-MM-YYYY, DD-MMM-YYYY, YYYY-MM-DD
const DATE_TOKEN = /tdy|today|tmrw|tomorrow|(?:\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})|(?:\d{1,2}[\/\-]\w+[\/\-]\d{2,4})|(?:\d{4}-\d{2}-\d{2})/i;

// Matches: 8am-11am, 8:30am-11pm, 08:00-17:00, 2 pm - 5 pm
const TIME_RANGE_TOKEN = /\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*[-–]\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?/i;

// Matches a single start time: 8am, 14:00, 2:30pm
const START_TIME_TOKEN = /\d{1,2}(?::\d{2})?\s*(?:am|pm)?/i;

// ── Pattern table ─────────────────────────────────────────────────────────────

const COMMAND_PATTERNS = [

  // /help
  {
    intent:  INTENTS.HELP,
    pattern: /^\/help$/i,
    extract: () => ({}),
  },

  // /today  — shortcut for /available today
  {
    intent:  INTENTS.AVAILABILITY,
    pattern: /^\/today$/i,
    extract: () => ({ dateStr: 'today' }),
  },

  // /upcoming  — user's next upcoming booking
  {
    intent:  INTENTS.UPCOMING,
    pattern: /^\/upcoming$/i,
    extract: () => ({}),
  },

  // /mybookings
  {
    intent:  INTENTS.MY_BOOKINGS,
    pattern: /^\/mybookings$/i,
    extract: () => ({}),
  },

  // /myslots  — driver's own schedule
  {
    intent:  INTENTS.MY_SLOTS,
    pattern: /^\/myslots$/i,
    extract: () => ({}),
  },

  // /driverlogin 1  or  /driverlogin 2
  {
    intent:  INTENTS.DRIVER_LOGIN,
    pattern: /^\/driverlogin\s+(\d+)$/i,
    extract: (match) => ({ driverId: parseInt(match[1], 10) }),
  },

  // /driverlogout
  {
    intent:  INTENTS.DRIVER_LOGOUT,
    pattern: /^\/driverlogout$/i,
    extract: () => ({}),
  },

  // /phnum +91 9876543210  — register phone number
  {
    intent:  INTENTS.PHONE_NUMBER,
    pattern: /^\/phnum\s+(\+?[\d\s\-]{7,20})$/i,
    extract: (match) => ({ phoneNumber: match[1].trim() }),
  },

  // /logout
  {
    intent:  INTENTS.LOGOUT,
    pattern: /^\/logout$/i,
    extract: () => ({}),
  },

  // /status BK-xxxxxxxx
  {
    intent:  INTENTS.STATUS,
    pattern: /^\/status\s+(BK-[0-9a-f]{8})$/i,
    extract: (match) => ({ bookingRef: match[1].toLowerCase() }),
  },

  // /cancel all
  {
    intent:  INTENTS.CANCEL_ALL,
    pattern: /^\/cancel\s+all$/i,
    extract: () => ({}),
  },

  // /cancel BK-xxxxxxxx
  {
    intent:  INTENTS.CANCEL,
    pattern: /^\/cancel\s+(BK-[0-9a-f]{8})$/i,
    extract: (match) => ({ bookingRef: match[1].toLowerCase() }),
  },

  // /available next month
  {
    intent:  INTENTS.AVAILABILITY,
    pattern: /^\/available\s+next\s+month$/i,
    extract: () => ({ noDate: true, monthRef: 'next' }),
  },

  // /available <month name>  or  /available <month name> <year>
  // e.g.  /available july   /available august 2026
  {
    intent:  INTENTS.AVAILABILITY,
    pattern: /^\/available\s+(january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+(\d{4}))?$/i,
    extract: (match) => ({
      noDate:     true,
      monthRef:   match[1].toLowerCase(),
      monthYear:  match[2] ? parseInt(match[2], 10) : null,
    }),
  },

  // /available this week
  {
    intent:  INTENTS.AVAILABILITY_WEEK,
    pattern: /^\/available\s+this\s+week$/i,
    extract: () => ({ week: 'this' }),
  },

  // /available next week
  {
    intent:  INTENTS.AVAILABILITY_WEEK,
    pattern: /^\/available\s+next\s+week$/i,
    extract: () => ({ week: 'next' }),
  },

  // /available tomorrow
  {
    intent:  INTENTS.AVAILABILITY,
    pattern: /^\/available\s+(tmrw|tomorrow)$/i,
    extract: () => ({ dateStr: 'tomorrow' }),
  },

  // /available DD/MM/YYYY or other date formats
  {
    intent:  INTENTS.AVAILABILITY,
    pattern: new RegExp(`^\\/available\\s+(${DATE_TOKEN.source})$`, 'i'),
    extract: (match) => ({ dateStr: match[1].trim() }),
  },

  // /available  (no date → month calendar view)
  {
    intent:  INTENTS.AVAILABILITY,
    pattern: /^\/available$/i,
    extract: () => ({ dateStr: 'today', noDate: true }),
  },

  // NEW: /book <date> <startTime> <numHours> [driverId]
  // e.g.  /book 30/06/2026 8am 3   /book today 2pm 2   /book tomorrow 14:00 4 1
  {
    intent:  INTENTS.BOOK,
    pattern: /^\/book\s+(tdy|today|tmrw|tomorrow|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s+(\d{1,2})(?:\s+(1|2))?$/i,
    extract: (match) => {
      const raw = match[1].toLowerCase();
      const dateStr = raw === 'tdy' ? 'today' : raw === 'tmrw' ? 'tomorrow' : match[1];
      return {
        dateStr,
        startTime: match[2].trim(),
        numHours:  parseInt(match[3], 10),
        driverId:  match[4] ? parseInt(match[4], 10) : null,
      };
    },
  },

  // LEGACY: /book DD/MM/YYYY 8am-11am
  {
    intent:  INTENTS.BOOK,
    pattern: new RegExp(`^\\/book\\s+(tdy|today|tmrw|tomorrow|${DATE_TOKEN.source})\\s+(${TIME_RANGE_TOKEN.source})$`, 'i'),
    extract: (match, raw) => {
      const withoutCmd  = raw.replace(/^\/book\s+/i, '').trim();
      const timeMatch   = withoutCmd.match(TIME_RANGE_TOKEN);
      const timeRange   = timeMatch ? timeMatch[0].trim() : null;
      const rawDate     = timeRange
        ? withoutCmd.slice(0, withoutCmd.lastIndexOf(timeRange)).trim()
        : null;
      const dateStr = rawDate?.toLowerCase() === 'tdy' ? 'today'
        : rawDate?.toLowerCase() === 'tmrw' ? 'tomorrow'
        : rawDate;
      return { dateStr, timeRange };
    },
  },
];

// ── Main parser ───────────────────────────────────────────────────────────────

const parseMessage = (rawText) => {
  const raw        = (rawText ?? '').trim();
  const normalised = raw.replace(/\s+/g, ' ').toLowerCase();

  if (!raw) {
    return { intent: INTENTS.UNKNOWN, raw: '', normalised: '', args: {}, recognised: false };
  }

  for (const { intent, pattern, extract } of COMMAND_PATTERNS) {
    const match = raw.match(pattern);
    if (match) {
      return { intent, raw, normalised, args: extract(match, raw), recognised: true };
    }
  }

  const partialIntent = detectPartialIntent(normalised);
  return { intent: INTENTS.UNKNOWN, raw, normalised, args: { partialIntent }, recognised: false };
};

// ── Partial intent detector ───────────────────────────────────────────────────

const detectPartialIntent = (n) => {
  if (/^\/emplogin/.test(n))     return 'EMPLOGIN_INCOMPLETE';
  if (/^\/login/.test(n))        return 'LOGIN_INCOMPLETE';
  if (/^\/available/.test(n))    return 'AVAILABILITY_INCOMPLETE';
  if (/^\/book/.test(n))         return 'BOOK_INCOMPLETE';
  if (/^\/cancel/.test(n))       return 'CANCEL_INCOMPLETE';
  if (/^\/status/.test(n))       return 'STATUS_INCOMPLETE';
  if (/^\/driverlogin/.test(n))  return 'DRIVER_LOGIN_INCOMPLETE';
  return null;
};

// ── Command hints ─────────────────────────────────────────────────────────────

const getCommandHint = (partialIntent) => {
  switch (partialIntent) {
    case 'EMPLOGIN_INCOMPLETE':
      return (
        '🔑 Employee login:\n\n' +
        '  /emplogin your@email.com\n\n' +
        '(A 6-digit code will be sent to your email)'
      );
    case 'LOGIN_INCOMPLETE':
      return (
        '👤 Customer login:\n\n' +
        '  /login — register with your name & number\n' +
        '  /login CXxxxxxx — return with your code'
      );
    case 'AVAILABILITY_INCOMPLETE':
      return (
        '📅 Check availability:\n\n' +
        '  /available\n' +
        '  /available tomorrow\n' +
        '  /available 10/07/2026\n' +
        '  /available this week\n' +
        '  /available next week'
      );
    case 'BOOK_INCOMPLETE':
      return (
        '📋 Book a slot:\n\n' +
        '  /book today 8am 3       ← auto-pick driver\n' +
        '  /book tomorrow 2pm 2 1  ← request Driver 1\n' +
        '  /book 10/07/2026 9am 4 2  ← request Driver 2'
      );
    case 'CANCEL_INCOMPLETE':
      return (
        '❌ Cancel a booking:\n\n' +
        '  /cancel BK-3f2504e0\n' +
        '  /cancel all\n\n' +
        'Use /mybookings to see your references.'
      );
    case 'STATUS_INCOMPLETE':
      return (
        'ℹ️ Check booking status:\n\n' +
        '  /status BK-3f2504e0'
      );
    case 'DRIVER_LOGIN_INCOMPLETE':
      return (
        '🔑 Driver login:\n\n' +
        '  /driverlogin 1\n' +
        '  /driverlogin 2'
      );
    default:
      return null;
  }
};

// ── Help menu ─────────────────────────────────────────────────────────────────

let _helpMenuCache = null;

const buildHelpMenu = async () => {
  if (_helpMenuCache) return _helpMenuCache;
  const { default: config } = await import('../config/env.js');

  _helpMenuCache =
    `👋 Driver Booking Bot\n\n` +
    `📅 CHECK AVAILABILITY\n` +
    `  /available\n` +
    `  /available tomorrow\n` +
    `  /available 10/07/2026\n` +
    `  /available this week\n` +
    `  /available next week\n` +
    `  /today  (quick check for today)\n\n` +
    `📋 BOOK A SLOT\n` +
    `  /book today 8am 3         ← auto-pick driver\n` +
    `  /book tomorrow 2pm 2 1    ← request Driver 1\n` +
    `  /book 10/07/2026 9am 4 2  ← request Driver 2\n\n` +
    `❌ CANCEL\n` +
    `  /cancel BK-3f2504e0\n` +
    `  /cancel all\n\n` +
    `📂 MY BOOKINGS\n` +
    `  /mybookings\n\n` +
    `⏭️ UPCOMING\n` +
    `  /upcoming  (your next booking)\n\n` +
    `ℹ️ STATUS\n` +
    `  /status BK-3f2504e0\n\n` +
    `📱 YOUR PHONE NUMBER\n` +
    `  /phnum +91 9876543210\n\n` +
    `🔐 LOGIN / LOGOUT\n` +
    `  /login          ← customer: register with name & number\n` +
    `  /login CXxxxxxx ← customer: return with your code\n` +
    `  /emplogin your@email.com  ← employee login\n` +
    `  /logout\n\n` +
    `🔑 DRIVER COMMANDS\n` +
    `  /driverlogin 1 or /driverlogin 2\n` +
    `  /myslots\n` +
    `  /driverlogout\n\n` +
    `❓ HELP\n` +
    `  /help\n\n` +
    `Working hours: ${config.driver.workStart} – ${config.driver.workEnd}\n` +
    `Min booking: ${config.driver.minSlotMinutes} minutes`;

  return _helpMenuCache;
};

export {
  parseMessage,
  getCommandHint,
  buildHelpMenu,
  BOOKING_REF_PATTERN,
  DATE_TOKEN,
  TIME_RANGE_TOKEN,
};
