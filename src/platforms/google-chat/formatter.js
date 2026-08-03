/**
 * Google Chat formatter — converts typed result objects into Google Chat messages.
 *
 * Google Chat rendering constraints (enforced here, nowhere else):
 *   • No markdown — *bold* and `code` are literal characters
 *   • Triple-backtick code blocks render in monospace — use for grids/tables
 *   • Use ✓/✗ (single-width) not ✅/❌ (double-width emoji) inside code blocks
 *   • Slash-command hints use the exact /command format users type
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

    // ── Availability ────────────────────────────────────────────────────────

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
        `⚡ Next Available Slot\n\n` +
        `📅 ${dateDisplay}\n` +
        `🕐 ${slot.display} (1 hour)\n\n` +
        `To book:\n/book ${cmdDate} ${startHint} 1`
      );
    }

    case 'NO_AVAILABILITY':
      return `⚡ No available slots found in the next ${result.days} days.`;

    // ── Booking operations ──────────────────────────────────────────────────

    case 'BOOKING_CONFIRMED': {
      const { booking: b, driver } = result;
      return (
        `✅ Booking Confirmed!\n\n` +
        `Driver: ${driver.name}\n` +
        `Date & Time: ${b.displaySlot}\n` +
        `Reference: ${b.bookingRef}\n\n` +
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
          `❌ ${requestedDriver.name} is busy for that slot.\n\n` +
          `✅ ${alt.name} is available!\n\n` +
          `To book with ${alt.name}:\n` +
          `/book ${dateStr} ${startStr} ${hours} ${alt.id}`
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
        `🗑️ Booking Cancelled\n\n` +
        `Reference: ${b.bookingRef}\n` +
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
        `ℹ️ Booking Status\n\n` +
        `Reference: ${b.bookingRef}\n` +
        `Customer: ${b.customerName}\n` +
        `Slot: ${b.displaySlot}\n` +
        (b.driverName ? `Driver: ${b.driverName}\n` : '') +
        `Status: ${b.status.toUpperCase()}`
      );
    }

    case 'MY_BOOKINGS': {
      const { bookings } = result;
      if (!bookings?.length) return `📋 You have no upcoming bookings.\n\nTry: /available`;
      let text = `📋 Your Upcoming Bookings (${bookings.length})\n`;
      bookings.forEach((b, i) => {
        text += `\n${i + 1}. ${b.bookingRef}\n`;
        text += `   📅 ${b.displaySlot}\n`;
        if (b.driverName) text += `   🚗 ${b.driverName}\n`;
        text += `   /cancel ${b.bookingRef}\n`;
      });
      return text;
    }

    case 'UPCOMING_BOOKING': {
      const { booking: b } = result;
      return (
        `⏭️ Your Next Booking\n\n` +
        `Reference: ${b.bookingRef}\n` +
        `📅 ${b.displaySlot}\n` +
        (b.driverName ? `🚗 ${b.driverName}\n` : '') +
        `\nTo cancel: /cancel ${b.bookingRef}`
      );
    }

    case 'NO_UPCOMING_BOOKING':
      return `📋 You have no upcoming bookings.\n\nTry: /available`;

    // ── Login / Logout ──────────────────────────────────────────────────────

    case 'LOGIN_OTP_SENT':
      return (
        `📧 Code sent to ${result.email}\n\n` +
        `Check your email, then reply:\n` +
        `/login ${result.email} 123456\n\n` +
        `(Code expires in 5 minutes)`
      );

    case 'LOGIN_SUCCESS':
      return (
        `✅ Logged in as ${result.email}\n\n` +
        `Your bookings will now be linked to this email.\n` +
        `Type /logout when done.`
      );

    case 'LOGIN_FAILED': {
      const reasons = {
        invalid_otp:      'Incorrect code. Please try again.',
        expired:          'Code has expired. Request a new one:\n/login your@email.com',
        not_found:        'No pending login found. Start with:\n/login your@email.com',
        email_mismatch:   'Email does not match the pending request.',
        email_error:      'Failed to send the code. Check the email address and try again.',
        db_error:         'A server error occurred. Please try again.',
        not_registered:   'This email is not registered in the system. Contact your admin.',
      };
      return `❌ Login failed — ${reasons[result.reason] ?? 'Unknown error.'}`;
    }

    case 'LOGIN_REQUIRED':
      return (
        `🔐 You need to log in first.\n\n` +
        `Step 1: /login your@email.com\n` +
        `Step 2: /login your@email.com 123456\n\n` +
        `A 6-digit code will be sent to your email.`
      );

    case 'ALREADY_LOGGED_IN':
      return (
        `✅ Already logged in as ${result.email}\n\n` +
        `Type /logout to switch accounts.`
      );

    case 'LOGOUT_SUCCESS':
      return result.wasLoggedIn
        ? `👋 Logged out successfully.\n\nType /login your@email.com to log in again.`
        : `ℹ️ You were not logged in.`;

    // ── User / Phone ────────────────────────────────────────────────────────

    case 'PHONE_REGISTERED':
      return (
        `✅ Phone number ${result.phoneNumber} registered.\n\n` +
        `It will be attached to all your future bookings.\n` +
        `Run /phnum again to update it.`
      );

    // ── Driver commands ─────────────────────────────────────────────────────

    case 'DRIVER_LOGGED_IN':
      return (
        `🔑 Logged in as ${result.driver.name}.\n\n` +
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

    // ── Help ────────────────────────────────────────────────────────────────

    case 'HELP':
    case 'HINT':
      return result.text;

    // ── Error ────────────────────────────────────────────────────────────────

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
    const time = row.label.slice(0, 5); // "06:00"
    const c1   = row.availability[0] ? ' ✓  ' : ' ✗  ';
    if (!twoDrivers) return `${time} |${c1}`;
    const c2 = row.availability[1] ? ' ✓  ' : ' ✗  ';
    return `${time} |${c1}|${c2}`;
  }).join('\n');

  return (
    `📅 ${dateDisplay}\n` +
    `\`\`\`\n${header}\n${divider}\n${rows}\`\`\`` +
    `\n✓ free  ✗ booked\n` +
    `/book DD/MM/YYYY 8am 3`
  );
}

function formatMonthGrid({ monthLabel, monthStart, days }) {
  // Day-of-week offset so the grid starts on Monday (0 = Mon … 6 = Sun)
  const startDow = (monthStart.day() + 6) % 7;

  // 4-char cells: " 1✓ "  "10✗ "  " 5  " (past)  "    " (padding)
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
    `\`\`\`\n${header}\n${weeks.join('\n')}\`\`\`` +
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
      ? `${String(d.dayNum).padStart(2, ' ')}${d.monthShort[0]}` // "30J" — 3 chars
      : String(d.dayNum).padStart(2, ' ');                        // "30"  — 2 chars
    const sym = d.isPast ? ' ' : d.hasSlot ? '✓' : '✗';
    return crossesMonth ? `${num}${sym}` : `${num}${sym} `;       // 4-char cells
  });

  const header = crossesMonth
    ? `Mo   Tu   We   Th   Fr   Sa   Su `
    : `Mo  Tu  We  Th  Fr  Sa  Su`;

  const label = week === 'next' ? 'Next' : 'This';

  return (
    `📅 ${label} Week — ${weekLabel}\n` +
    `\`\`\`\n${header}\n${cells.join('')}\`\`\`` +
    `\n✓ free  ✗ fully booked\n` +
    `/available DD/MM for hourly timing`
  );
}

function formatDriverSlots({ driver, todayLabel, tomorrowLabel, todayBookings, tomorrowBookings }) {
  const line = (b) => {
    const start = dayjs(b.startISO).tz(TZ).format('h:mm A');
    const end   = dayjs(b.endISO).tz(TZ).format('h:mm A');
    return `  • ${start} – ${end}  → ${b.bookingRef} (${b.customerName})`;
  };

  return (
    `📅 Your Schedule — ${driver.name}\n` +
    `\nToday (${todayLabel}):\n` +
    (todayBookings.length    ? todayBookings.map(line).join('\n')    : '  No bookings today.') +
    `\n\nTomorrow (${tomorrowLabel}):\n` +
    (tomorrowBookings.length ? tomorrowBookings.map(line).join('\n') : '  No bookings tomorrow.') +
    `\n\nType /driverlogout to switch driver.`
  );
}
