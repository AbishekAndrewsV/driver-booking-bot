/**
 * WhatsApp formatter — converts typed result objects into WhatsApp messages.
 *
 * WhatsApp Cloud API markdown (works in personal & business chats):
 *   *bold*   _italic_   ~strikethrough~   ```monospace block```
 *   Emoji render natively — use freely
 *   Max message length: 4096 characters
 */

import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import config from '../../../config/env.js';

dayjs.extend(timezone);

const TZ = config.driver.timezone;

/**
 * @param {{ type: string, [key: string]: any }} result — from dispatcher
 * @returns {string}
 */
export const format = (result) => {
  switch (result.type) {

    case 'AVAILABILITY_HOURLY':
      return formatHourlyGrid(result);

    case 'AVAILABILITY_MONTH':
      return formatMonthGrid(result);

    case 'AVAILABILITY_WEEK':
      return formatWeekGrid(result);

    case 'NEXT_AVAILABLE': {
      const { dateDisplay, slot, cmdDate } = result;
      const startHint = slot.display.split('–')[0].trim().replace(' ', '').toLowerCase();
      return (
        `⚡ *Next Available Slot*\n\n` +
        `📅 ${dateDisplay}\n` +
        `🕐 ${slot.display}\n\n` +
        `To book:\n` +
        `/book ${cmdDate} ${startHint} 1`
      );
    }

    case 'NO_AVAILABILITY':
      return `⚡ No available slots found in the next ${result.days} days.`;

    case 'BOOKING_CONFIRMED': {
      const { booking: b, driver } = result;
      return (
        `✅ *Booking Confirmed!*\n\n` +
        `🚗 *Driver:* ${driver.name}\n` +
        `📅 *Slot:* ${b.displaySlot}\n` +
        `🔖 *Ref:* ${b.bookingRef}\n\n` +
        `To cancel: /cancel ${b.bookingRef}`
      );
    }

    case 'DRIVER_UNAVAILABLE': {
      const { requestedDriver, otherDrivers, startISO, endISO } = result;
      const start    = dayjs(startISO).tz(TZ);
      const end      = dayjs(endISO).tz(TZ);
      const dateStr  = start.format('DD/MM/YYYY');
      const startStr = start.format('h:mma');
      const hours    = end.diff(start, 'hour');
      if (otherDrivers.length > 0) {
        const alt = otherDrivers[0];
        return (
          `❌ *${requestedDriver.name}* is busy for that slot.\n\n` +
          `✅ *${alt.name}* is available!\n\n` +
          `To book with ${alt.name}:\n` +
          `/book ${dateStr} ${startStr} ${hours} ${alt.id}`
        );
      }
      return (
        `❌ *${requestedDriver.name}* is busy for that slot.\n` +
        `No other drivers are available either.\n\n` +
        `Try /available to see free times.`
      );
    }

    case 'BOOKING_CANCELLED': {
      const { booking: b } = result;
      return (
        `🗑️ *Booking Cancelled*\n\n` +
        `🔖 Ref: ${b.bookingRef}\n` +
        `📅 Slot: ${b.displaySlot}`
      );
    }

    case 'ALL_CANCELLED':
      return result.count === 0
        ? `📋 You have no upcoming bookings to cancel.`
        : `🗑️ Cancelled *${result.count}* booking(s) successfully.`;

    case 'BOOKING_STATUS': {
      const { booking: b } = result;
      return (
        `ℹ️ *Booking Status*\n\n` +
        `🔖 *Ref:* ${b.bookingRef}\n` +
        `👤 *Customer:* ${b.customerName}\n` +
        `📅 *Slot:* ${b.displaySlot}\n` +
        (b.driverName ? `🚗 *Driver:* ${b.driverName}\n` : '') +
        `📌 *Status:* ${b.status.toUpperCase()}`
      );
    }

    case 'MY_BOOKINGS': {
      const { bookings } = result;
      if (!bookings?.length) {
        return `📋 You have no upcoming bookings.\n\nCheck availability: /available`;
      }
      let text = `📋 *Your Upcoming Bookings* (${bookings.length})\n`;
      bookings.forEach((b, i) => {
        text += `\n*${i + 1}. ${b.bookingRef}*\n`;
        text += `   📅 ${b.displaySlot}\n`;
        if (b.driverName) text += `   🚗 ${b.driverName}\n`;
        text += `   Cancel: /cancel ${b.bookingRef}\n`;
      });
      return text.trim();
    }

    case 'UPCOMING_BOOKING': {
      const { booking: b } = result;
      return (
        `⏭️ *Your Next Booking*\n\n` +
        `🔖 *Ref:* ${b.bookingRef}\n` +
        `📅 ${b.displaySlot}\n` +
        (b.driverName ? `🚗 ${b.driverName}\n` : '') +
        `\nTo cancel: /cancel ${b.bookingRef}`
      );
    }

    case 'NO_UPCOMING_BOOKING':
      return `📋 You have no upcoming bookings.\n\nCheck availability: /available`;

    case 'LOGIN_OTP_SENT':
      return (
        `📧 *Code sent to ${result.email}*\n\n` +
        `Check your email, then reply:\n` +
        `/login ${result.email} 123456\n\n` +
        `_(Code expires in 5 minutes)_`
      );

    case 'LOGIN_SUCCESS':
      return (
        `✅ *Logged in as ${result.email}*\n\n` +
        `Your bookings will be linked to this email.\n` +
        `Type /logout when done.`
      );

    case 'LOGIN_FAILED': {
      const reasons = {
        invalid_otp:    'Incorrect code. Please try again.',
        expired:        'Code has expired. Request a new one:\n/login your@email.com',
        not_found:      'No pending login found. Start with:\n/login your@email.com',
        email_mismatch: 'Email does not match the pending request.',
        email_error:    'Failed to send the code. Check the address and try again.',
        db_error:       'A server error occurred. Please try again.',
      };
      return `❌ Login failed — ${reasons[result.reason] ?? 'Unknown error.'}`;
    }

    case 'LOGIN_REQUIRED':
      return (
        `🔐 *You need to log in first.*\n\n` +
        `Step 1: /login your@email.com\n` +
        `Step 2: /login your@email.com 123456\n\n` +
        `A 6-digit code will be sent to your email.`
      );

    case 'ALREADY_LOGGED_IN':
      return (
        `✅ Already logged in as *${result.email}*\n\n` +
        `Type /logout to switch accounts.`
      );

    case 'LOGOUT_SUCCESS':
      return result.wasLoggedIn
        ? `👋 *Logged out.*\n\nType /login your@email.com to log in again.`
        : `ℹ️ You were not logged in.`;

    case 'PHONE_REGISTERED':
      return (
        `✅ *Phone number registered!*\n\n` +
        `📱 ${result.phoneNumber}\n\n` +
        `It will be attached to all your future bookings.\n` +
        `Run /phnum again to update it.`
      );

    case 'DRIVER_LOGGED_IN':
      return (
        `🔑 *Logged in as ${result.driver.name}*\n\n` +
        `/myslots — see your schedule\n` +
        `/driverlogout — sign out`
      );

    case 'DRIVER_LOGGED_OUT': {
      const validIds = config.drivers.map((d) => `/driverlogin ${d.id}`).join(' or ');
      return `👋 *Logged out.*\n\nType ${validIds} to log in again.`;
    }

    case 'NOT_DRIVER': {
      const validIds = config.drivers.map((d) => `/driverlogin ${d.id}`).join(' or ');
      return (
        `🔑 You are not logged in as a driver.\n\n` +
        `Use ${validIds} first.`
      );
    }

    case 'DRIVER_SLOTS':
      return formatDriverSlots(result);

    case 'HELP':
    case 'HINT':
      return result.text;

    case 'ERROR':
      return `❌ ${result.message}`;

    default:
      return `❌ Something went wrong. Please try again.\n\nType /help to see all commands.`;
  }
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatHourlyGrid({ dateDisplay, grid, drivers }) {
  const hasAnyAvail = grid.some((row) => row.availability.some(Boolean));
  if (!hasAnyAvail) {
    return `📅 *${dateDisplay}*\n\nNo slots available.\n\nTry: /available tomorrow`;
  }

  const twoDrivers = drivers.length >= 2;
  const header  = twoDrivers ? `Time  | D1 | D2` : `Time  | D1`;
  const divider = twoDrivers ? `------|----|----` : `------|----`;

  const rows = grid.map((row) => {
    const time = row.label.slice(0, 5);
    const c1   = row.availability[0] ? ' ✓  ' : ' ✗  ';
    if (!twoDrivers) return `${time} |${c1}`;
    const c2 = row.availability[1] ? ' ✓  ' : ' ✗  ';
    return `${time} |${c1}|${c2}`;
  }).join('\n');

  return (
    `📅 *${dateDisplay}*\n` +
    `\`\`\`\n${header}\n${divider}\n${rows}\`\`\`\n` +
    `✓ free  ✗ booked\n\n` +
    `Book a slot:\n/book DD/MM/YYYY 8am 3`
  );
}

function formatMonthGrid({ monthLabel, monthStart, days }) {
  const startDow = (monthStart.day() + 6) % 7;
  const cells    = Array(startDow).fill('    ');
  for (const d of days) {
    const num = String(d.dayNum).padStart(2, ' ');
    const sym = d.isPast ? ' ' : d.hasSlot ? '✓' : '✗';
    cells.push(`${num}${sym} `);
  }
  while (cells.length % 7 !== 0) cells.push('    ');

  const header = `Mo  Tu  We  Th  Fr  Sa  Su`;
  const weeks  = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7).join(''));

  return (
    `📅 *${monthLabel}*\n` +
    `\`\`\`\n${header}\n${weeks.join('\n')}\`\`\`\n` +
    `✓ free  ✗ fully booked\n\n` +
    `Check a day: /available DD/MM/YYYY`
  );
}

function formatWeekGrid({ days, weekLabel, week }) {
  const hasAny = days.some((d) => !d.isPast && d.hasSlot);
  if (!hasAny) {
    return `📅 No slots ${week === 'next' ? 'next' : 'this'} week (${weekLabel}).`;
  }

  const crossesMonth = days[0].date.month() !== days[6].date.month();
  const cells = days.map((d) => {
    const num = crossesMonth
      ? `${String(d.dayNum).padStart(2, ' ')}${d.monthShort[0]}`
      : String(d.dayNum).padStart(2, ' ');
    const sym = d.isPast ? ' ' : d.hasSlot ? '✓' : '✗';
    return crossesMonth ? `${num}${sym}` : `${num}${sym} `;
  });

  const header = crossesMonth
    ? `Mo   Tu   We   Th   Fr   Sa   Su `
    : `Mo  Tu  We  Th  Fr  Sa  Su`;

  const label = week === 'next' ? 'Next' : 'This';
  return (
    `📅 *${label} Week* — ${weekLabel}\n` +
    `\`\`\`\n${header}\n${cells.join('')}\`\`\`\n` +
    `✓ free  ✗ fully booked\n\n` +
    `Check a day: /available DD/MM/YYYY`
  );
}

function formatDriverSlots({ driver, todayLabel, tomorrowLabel, todayBookings, tomorrowBookings }) {
  const line = (b) => {
    const start = dayjs(b.startISO).tz(TZ).format('h:mm A');
    const end   = dayjs(b.endISO).tz(TZ).format('h:mm A');
    return `  • ${start}–${end} → ${b.bookingRef} (${b.customerName})`;
  };

  return (
    `📅 *Schedule — ${driver.name}*\n\n` +
    `*Today (${todayLabel}):*\n` +
    (todayBookings.length    ? todayBookings.map(line).join('\n')    : '  No bookings today.') +
    `\n\n*Tomorrow (${tomorrowLabel}):*\n` +
    (tomorrowBookings.length ? tomorrowBookings.map(line).join('\n') : '  No bookings tomorrow.') +
    `\n\nType /driverlogout to switch driver.`
  );
}

/**
 * Reply for non-text message types (image, audio, video, location, etc.)
 */
export const formatUnsupportedType = (messageType) =>
  `👋 Hi! I received your *${messageType}* but I only understand text commands.\n\nType /help to see what I can do.`;

/**
 * Welcome message for first contact
 */
export const formatWelcome = () =>
  `👋 *Welcome to BookBot!*\n\n` +
  `I can help you book a cab driver. Here's how to get started:\n\n` +
  `📅 Check availability:\n/available\n\n` +
  `📋 Book a slot:\n/book today 8am 3\n\n` +
  `❓ See all commands:\n/help`;
