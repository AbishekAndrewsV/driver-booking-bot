/**
 * Telegram formatter — converts typed result objects into Telegram messages.
 *
 * Telegram supports basic markdown (parse_mode: Markdown):
 *   *bold*  _italic_  `code`  ```pre```
 */

import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import config from '../../../config/env.js';

dayjs.extend(timezone);

const TZ = config.driver.timezone;

export const formatWelcome = () =>
  `👋 *Welcome to the Driver Booking Bot!*\n\n` +
  `Type /login to get started — I'll ask for your name, number, and address.\n\n` +
  `Already registered? Use \`/login CXxxxxxx\` with your customer code.`;

export const formatLoginRequired = () =>
  `🔐 *Please log in first.*\n\n` +
  `Type /login to register, or \`/login CXxxxxxx\` if you already have a code.`;

export const formatUnsupportedType = (type) =>
  `❌ I can only handle text messages (got: ${type}).\nPlease type a command.`;

/**
 * @param {{ type: string, [key: string]: any }} result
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
        `🕐 ${slot.display} (1 hour)\n\n` +
        `To book:\n\`/book ${cmdDate} ${startHint} 1\``
      );
    }

    case 'NO_AVAILABILITY':
      return `⚡ No available slots found in the next ${result.days} days.`;

    case 'BOOKING_CONFIRMED': {
      const { booking: b, driver } = result;
      return (
        `✅ *Booking Confirmed!*\n\n` +
        `Driver: ${driver.name}\n` +
        `Date & Time: ${b.displaySlot}\n` +
        `Reference: \`${b.bookingRef}\`\n\n` +
        `To cancel: \`/cancel ${b.bookingRef}\``
      );
    }

    case 'DRIVER_UNAVAILABLE': {
      const { requestedDriver, otherDrivers, startISO, endISO } = result;
      const start   = dayjs(startISO).tz(TZ);
      const end     = dayjs(endISO).tz(TZ);
      const dateStr = start.format('DD/MM/YYYY');
      const startStr = start.format('h:mma');
      const hours   = end.diff(start, 'hour');
      if (otherDrivers.length > 0) {
        const alt = otherDrivers[0];
        return (
          `❌ ${requestedDriver.name} is busy for that slot.\n\n` +
          `✅ ${alt.name} is available!\n\n` +
          `To book with ${alt.name}:\n` +
          `\`/book ${dateStr} ${startStr} ${hours} ${alt.id}\``
        );
      }
      return (
        `❌ ${requestedDriver.name} is busy for that slot.\n` +
        `No other drivers are available either.\n\n` +
        `Try /available to see free times.`
      );
    }

    case 'BOOKING_CANCELLED': {
      const { booking: b } = result;
      return (
        `🗑️ *Booking Cancelled*\n\n` +
        `Reference: \`${b.bookingRef}\`\n` +
        `Slot: ${b.displaySlot}`
      );
    }

    case 'ALL_CANCELLED':
      return result.count === 0
        ? `📋 You have no upcoming bookings to cancel.`
        : `🗑️ Cancelled ${result.count} booking(s) successfully.`;

    case 'BOOKING_STATUS': {
      const { booking: b } = result;
      return (
        `ℹ️ *Booking Status*\n\n` +
        `Reference: \`${b.bookingRef}\`\n` +
        `Customer: ${b.customerName}\n` +
        `Slot: ${b.displaySlot}\n` +
        (b.driverName ? `Driver: ${b.driverName}\n` : '') +
        `Status: ${b.status.toUpperCase()}`
      );
    }

    case 'MY_BOOKINGS': {
      const { bookings } = result;
      if (!bookings?.length) return `📋 You have no upcoming bookings.\n\nTry: /available`;
      let text = `📋 *Your Upcoming Bookings (${bookings.length})*\n`;
      bookings.forEach((b, i) => {
        text += `\n${i + 1}. \`${b.bookingRef}\`\n`;
        text += `   📅 ${b.displaySlot}\n`;
        if (b.driverName) text += `   🚗 ${b.driverName}\n`;
        text += `   /cancel ${b.bookingRef}\n`;
      });
      return text;
    }

    case 'UPCOMING_BOOKING': {
      const { booking: b } = result;
      return (
        `⏭️ *Your Next Booking*\n\n` +
        `Reference: \`${b.bookingRef}\`\n` +
        `📅 ${b.displaySlot}\n` +
        (b.driverName ? `🚗 ${b.driverName}\n` : '') +
        `\nTo cancel: \`/cancel ${b.bookingRef}\``
      );
    }

    case 'NO_UPCOMING_BOOKING':
      return `📋 You have no upcoming bookings.\n\nTry: /available`;

    case 'LOGIN_OTP_SENT':
      return (
        `📧 Code sent.\n\n` +
        `Just reply with the *6-digit code* from your email.\n\n` +
        `_(Expires in 5 minutes)_`
      );

    case 'LOGIN_SUCCESS':
      return (
        `✅ *Logged in successfully!*\n\n` +
        `Welcome! Type /help to see what you can do.`
      );

    case 'LOGIN_FAILED': {
      const reasons = {
        invalid_otp:    '❌ Wrong code. Try again.',
        expired:        '⏱ Code expired. Type /login to start again.',
        not_found:      'No pending login. Type /login to get started.',
        email_mismatch: '❌ Something went wrong. Type /login to try again.',
        email_error:    '❌ Could not send the code. Please try again.',
        db_error:       '❌ Server error. Please try again.',
        not_registered: '❌ Not recognised. Contact your admin.',
      };
      return reasons[result.reason] ?? '❌ Login failed. Please try again.';
    }

    case 'LOGIN_REQUIRED':
      return formatLoginRequired();

    case 'ALREADY_LOGGED_IN':
      return `✅ You're already logged in.\n\nType /logout to sign out.`;

    case 'LOGOUT_SUCCESS':
      return result.wasLoggedIn
        ? `👋 Logged out.\n\nType \`/login\` to log in again.`
        : `ℹ️ You weren't logged in.`;

    case 'PHONE_REGISTERED':
      return (
        `✅ Phone number ${result.phoneNumber} registered.\n\n` +
        `It will be attached to all your future bookings.`
      );

    case 'DRIVER_LOGGED_IN':
      return (
        `🔑 Logged in as *${result.driver.name}*.\n\n` +
        `Type /myslots to see your schedule.\n` +
        `Type /driverlogout when done.`
      );

    case 'DRIVER_LOGGED_OUT': {
      const validIds = config.drivers.map((d) => `/driverlogin ${d.id}`).join(' or ');
      return `👋 Logged out. Type ${validIds} to log in again.`;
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
      return formatHelp();

    case 'HINT':
      return result.text;

    case 'ERROR':
      return `❌ ${result.message}`;

    default:
      return `❌ Unexpected response type "${result.type}". Please try again.`;
  }
};

// ── Private rendering helpers ─────────────────────────────────────────────────

function formatHourlyGrid({ dateDisplay, grid, drivers }) {
  const hasAnyAvail = grid.some((row) => row.availability.some(Boolean));
  if (!hasAnyAvail) {
    return `📅 ${dateDisplay} — no slots available.\nTry: /available tomorrow`;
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
    `📅 ${dateDisplay}\n` +
    `\`\`\`\n${header}\n${divider}\n${rows}\n\`\`\`` +
    `\n✓ free  ✗ booked\n` +
    `/book DD/MM/YYYY 8am 3`
  );
}

function formatMonthGrid({ monthLabel, monthStart, days }) {
  const startDow = (monthStart.day() + 6) % 7;
  const cells = Array(startDow).fill('    ');
  for (const d of days) {
    const num = String(d.dayNum).padStart(2, ' ');
    const sym = d.isPast ? ' ' : d.hasSlot ? '✓' : '✗';
    cells.push(`${num}${sym} `);
  }
  while (cells.length % 7 !== 0) cells.push('    ');

  const header = `Mo  Tu  We  Th  Fr  Sa  Su`;
  const weeks  = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7).join(''));
  }

  return (
    `📅 ${monthLabel}\n` +
    `\`\`\`\n${header}\n${weeks.join('\n')}\n\`\`\`` +
    `\n✓ free  ✗ fully booked\n` +
    `/available DD/MM for hourly timing`
  );
}

function formatWeekGrid({ days, weekLabel, week }) {
  const hasAny = days.some((d) => !d.isPast && d.hasSlot);
  if (!hasAny) {
    const label = week === 'next' ? 'next' : 'this';
    return `📅 No available slots ${label} week (${weekLabel}).`;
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
    `📅 ${label} Week — ${weekLabel}\n` +
    `\`\`\`\n${header}\n${cells.join('')}\n\`\`\`` +
    `\n✓ free  ✗ fully booked\n` +
    `/available DD/MM for hourly timing`
  );
}

function formatHelp() {
  return (
    `*Driver Booking Bot — Commands*\n\n` +

    `📅 *Check Availability*\n` +
    `\`/available\` — today\n` +
    `\`/available tomorrow\`\n` +
    `\`/available 10/07/2026\`\n` +
    `\`/available this week\`\n` +
    `\`/available next week\`\n\n` +

    `🚗 *Book a Ride*\n` +
    `\`/book today 8am 3\` — 3 hrs, any driver\n` +
    `\`/book tomorrow 2pm 2 1\` — Driver 1\n` +
    `\`/book 10/07 9am 4 2\` — Driver 2\n\n` +

    `❌ *Cancel*\n` +
    `\`/cancel BK-xxxxxxxx\`\n` +
    `\`/cancel all\`\n\n` +

    `📋 *My Bookings*\n` +
    `\`/mybookings\`\n` +
    `\`/next\`\n\n` +

    `🔐 *Login / Logout*\n` +
    `\`/login\` — customer: register with name & number\n` +
    `\`/login CXxxxxxx\` — customer: return with your code\n` +
    `\`/emplogin your@email.com\` — employee login\n` +
    `\`/logout\``
  );
}

function formatDriverSlots({ driver, todayLabel, tomorrowLabel, todayBookings, tomorrowBookings }) {
  const line = (b) => {
    const start = dayjs(b.startISO).tz(TZ).format('h:mm A');
    const end   = dayjs(b.endISO).tz(TZ).format('h:mm A');
    return `  • ${start} – ${end}  → ${b.bookingRef} (${b.customerName})`;
  };

  return (
    `📅 *Your Schedule — ${driver.name}*\n` +
    `\nToday (${todayLabel}):\n` +
    (todayBookings.length    ? todayBookings.map(line).join('\n')    : '  No bookings today.') +
    `\n\nTomorrow (${tomorrowLabel}):\n` +
    (tomorrowBookings.length ? tomorrowBookings.map(line).join('\n') : '  No bookings tomorrow.') +
    `\n\nType /driverlogout to switch driver.`
  );
}
