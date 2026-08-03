/**
 * Microsoft Teams formatter.
 *
 * Teams supports Adaptive Cards (rich JSON) and plain text.
 * This formatter returns plain text for now (same information as Google Chat)
 * but can be upgraded to return Adaptive Card JSON per result type.
 *
 * Teams markdown is different from Google Chat:
 *   **bold**  _italic_  `code`  — these DO render in Teams
 *   Newlines require two spaces at end or \n\n for paragraph breaks
 *
 * To upgrade to Adaptive Cards, replace the string returns with card JSON:
 *   return { type: 'AdaptiveCard', body: [...], actions: [...] }
 * and update the adapter to call turnContext.sendActivity({ attachments: [card] })
 */

import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import config from '../../../config/env.js';

dayjs.extend(timezone);

const TZ = config.driver.timezone;

/**
 * @param {{ type: string, [key: string]: any }} result — from dispatcher
 * @returns {string}  Teams-formatted plain text message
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
        `⚡ **Next Available Slot**\n\n` +
        `📅 ${dateDisplay}\n` +
        `🕐 ${slot.display} (1 hour)\n\n` +
        `To book: \`/book ${cmdDate} ${startHint} 1\``
      );
    }

    case 'NO_AVAILABILITY':
      return `⚡ No available slots found in the next ${result.days} days.`;

    case 'BOOKING_CONFIRMED': {
      const { booking: b, driver } = result;
      return (
        `✅ **Booking Confirmed!**\n\n` +
        `Driver: ${driver.name}\n` +
        `Date & Time: ${b.displaySlot}\n` +
        `Reference: \`${b.bookingRef}\`\n\n` +
        `To cancel: \`/cancel ${b.bookingRef}\``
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
          `❌ **${requestedDriver.name}** is busy for that slot.\n\n` +
          `✅ **${alt.name}** is available!\n\n` +
          `To book with ${alt.name}:\n` +
          `\`/book ${dateStr} ${startStr} ${hours} ${alt.id}\``
        );
      }
      return (
        `❌ **${requestedDriver.name}** is busy for that slot.\n` +
        `No other drivers are available either.\n\n` +
        `Try \`/available\` to see free times.`
      );
    }

    case 'BOOKING_CANCELLED': {
      const { booking: b } = result;
      return (
        `🗑️ **Booking Cancelled**\n\n` +
        `Reference: \`${b.bookingRef}\`\n` +
        `Slot: ${b.displaySlot}`
      );
    }

    case 'ALL_CANCELLED':
      return result.count === 0
        ? `📋 You have no upcoming bookings to cancel.`
        : `🗑️ Cancelled **${result.count}** booking(s) successfully.`;

    case 'BOOKING_STATUS': {
      const { booking: b } = result;
      return (
        `ℹ️ **Booking Status**\n\n` +
        `Reference: \`${b.bookingRef}\`\n` +
        `Customer: ${b.customerName}\n` +
        `Slot: ${b.displaySlot}\n` +
        (b.driverName ? `Driver: ${b.driverName}\n` : '') +
        `Status: **${b.status.toUpperCase()}**`
      );
    }

    case 'MY_BOOKINGS': {
      const { bookings } = result;
      if (!bookings?.length) return `📋 You have no upcoming bookings.\n\nTry: \`/available\``;
      let text = `📋 **Your Upcoming Bookings** (${bookings.length})\n\n`;
      bookings.forEach((b, i) => {
        text += `${i + 1}. \`${b.bookingRef}\` — ${b.displaySlot}`;
        if (b.driverName) text += ` — ${b.driverName}`;
        text += `\n`;
      });
      return text;
    }

    case 'UPCOMING_BOOKING': {
      const { booking: b } = result;
      return (
        `⏭️ **Your Next Booking**\n\n` +
        `Reference: \`${b.bookingRef}\`\n` +
        `📅 ${b.displaySlot}\n` +
        (b.driverName ? `🚗 ${b.driverName}\n` : '') +
        `\nTo cancel: \`/cancel ${b.bookingRef}\``
      );
    }

    case 'NO_UPCOMING_BOOKING':
      return `📋 You have no upcoming bookings.\n\nTry: \`/available\``;

    case 'LOGIN_OTP_SENT':
      return (
        `📧 Code sent to **${result.email}**\n\n` +
        `Check your email, then reply:\n` +
        `\`/login ${result.email} 123456\`\n\n` +
        `_(Code expires in 5 minutes)_`
      );

    case 'LOGIN_SUCCESS':
      return (
        `✅ **Logged in as ${result.email}**\n\n` +
        `Your bookings will be linked to this email.\n` +
        `Type \`/logout\` when done.`
      );

    case 'LOGIN_FAILED': {
      const reasons = {
        invalid_otp:    'Incorrect code. Please try again.',
        expired:        'Code has expired. Request a new one: `/login your@email.com`',
        not_found:      'No pending login found. Start with: `/login your@email.com`',
        email_mismatch: 'Email does not match the pending request.',
        email_error:    'Failed to send the code. Check the address and try again.',
        db_error:       'A server error occurred. Please try again.',
      };
      return `❌ Login failed — ${reasons[result.reason] ?? 'Unknown error.'}`;
    }

    case 'LOGIN_REQUIRED':
      return (
        `🔐 **You need to log in first.**\n\n` +
        `Step 1: \`/login your@email.com\`\n` +
        `Step 2: \`/login your@email.com 123456\`\n\n` +
        `A 6-digit code will be sent to your email.`
      );

    case 'ALREADY_LOGGED_IN':
      return (
        `✅ Already logged in as **${result.email}**\n\n` +
        `Type \`/logout\` to switch accounts.`
      );

    case 'LOGOUT_SUCCESS':
      return result.wasLoggedIn
        ? `👋 **Logged out.** Type \`/login your@email.com\` to log in again.`
        : `ℹ️ You were not logged in.`;

    case 'PHONE_REGISTERED':
      return `✅ Phone number \`${result.phoneNumber}\` registered. It will be attached to all your future bookings.`;

    case 'DRIVER_LOGGED_IN':
      return `🔑 Logged in as **${result.driver.name}**.\n\nType \`/myslots\` to see your schedule.`;

    case 'DRIVER_LOGGED_OUT': {
      const validIds = config.drivers.map((d) => `\`/driverlogin ${d.id}\``).join(' or ');
      return `👋 Logged out. Type ${validIds} to log in again.`;
    }

    case 'NOT_DRIVER': {
      const validIds = config.drivers.map((d) => `\`/driverlogin ${d.id}\``).join(' or ');
      return `🔑 You are not logged in as a driver.\n\nUse ${validIds} first.`;
    }

    case 'DRIVER_SLOTS':
      return formatDriverSlots(result);

    case 'HELP':
    case 'HINT':
      return result.text;

    case 'ERROR':
      return `❌ ${result.message}`;

    default:
      return `❌ Unexpected response type. Please try again.`;
  }
};

// ── Private helpers ───────────────────────────────────────────────────────────

function formatHourlyGrid({ dateDisplay, grid, drivers }) {
  const hasAnyAvail = grid.some((row) => row.availability.some(Boolean));
  if (!hasAnyAvail) return `📅 ${dateDisplay} — no slots available.`;

  const twoDrivers = drivers.length >= 2;
  const header     = twoDrivers ? `Time  | D1 | D2` : `Time  | D1`;
  const divider    = twoDrivers ? `------|----|----` : `------|----`;

  const rows = grid.map((row) => {
    const time = row.label.slice(0, 5);
    const c1   = row.availability[0] ? ' ✓  ' : ' ✗  ';
    if (!twoDrivers) return `${time} |${c1}`;
    const c2 = row.availability[1] ? ' ✓  ' : ' ✗  ';
    return `${time} |${c1}|${c2}`;
  }).join('\n');

  return `📅 ${dateDisplay}\n\`\`\`\n${header}\n${divider}\n${rows}\`\`\`\n✓ free  ✗ booked`;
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

  return `📅 **${monthLabel}**\n\`\`\`\n${header}\n${weeks.join('\n')}\`\`\`\n✓ free  ✗ booked`;
}

function formatWeekGrid({ days, weekLabel, week }) {
  const hasAny = days.some((d) => !d.isPast && d.hasSlot);
  if (!hasAny) return `📅 No available slots ${week === 'next' ? 'next' : 'this'} week (${weekLabel}).`;

  const crossesMonth = days[0].date.month() !== days[6].date.month();
  const cells = days.map((d) => {
    const num = crossesMonth ? `${String(d.dayNum).padStart(2, ' ')}${d.monthShort[0]}` : String(d.dayNum).padStart(2, ' ');
    const sym = d.isPast ? ' ' : d.hasSlot ? '✓' : '✗';
    return crossesMonth ? `${num}${sym}` : `${num}${sym} `;
  });
  const header = crossesMonth ? `Mo   Tu   We   Th   Fr   Sa   Su ` : `Mo  Tu  We  Th  Fr  Sa  Su`;
  return `📅 **${week === 'next' ? 'Next' : 'This'} Week** — ${weekLabel}\n\`\`\`\n${header}\n${cells.join('')}\`\`\`\n✓ free  ✗ booked`;
}

function formatDriverSlots({ driver, todayLabel, tomorrowLabel, todayBookings, tomorrowBookings }) {
  const line = (b) => {
    const start = dayjs(b.startISO).tz(TZ).format('h:mm A');
    const end   = dayjs(b.endISO).tz(TZ).format('h:mm A');
    return `• ${start} – ${end} → \`${b.bookingRef}\` (${b.customerName})`;
  };

  return (
    `📅 **Your Schedule — ${driver.name}**\n\n` +
    `**Today (${todayLabel}):**\n` +
    (todayBookings.length    ? todayBookings.map(line).join('\n')    : '_No bookings today._') +
    `\n\n**Tomorrow (${tomorrowLabel}):**\n` +
    (tomorrowBookings.length ? tomorrowBookings.map(line).join('\n') : '_No bookings tomorrow._')
  );
}
