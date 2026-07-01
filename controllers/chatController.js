/**
 * controllers/chatController.js
 * Google Chat event controller — multi-driver edition.
 */

import { OAuth2Client } from 'google-auth-library';
import config from '../config/env.js';
import { parseMessage, INTENTS, getCommandHint, buildHelpMenu } from '../utils/messageParser.js';
import { parseDate, parseTimeRange, parseStartAndDuration, buildDateTimeRange, formatSlot, nowInTz } from '../utils/dateParser.js';
import {
  getMonthAvailabilityGrid,
  getWeekAvailabilityGrid,
  getMultiDriverHourlyGrid,
  getAvailableSlots,
  findAvailableDriver,
  createBooking,
  cancelBooking,
  cancelAllBookings,
  getBookingByRef,
  getBookingsByPhone,
  getDriverBookings,
} from '../services/calendarService.js';
import { upsertDriverSession, getDriverSession, deleteDriverSession } from '../models/driverSession.model.js';
import { upsertUserPhone, getUserPhone } from '../models/userPhone.model.js';
import logger from '../utils/logger.js';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';
import utc from 'dayjs/plugin/utc.js';

dayjs.extend(utc);
dayjs.extend(timezone);

const TZ = config.driver.timezone;

// ── Token verifier ────────────────────────────────────────────────────────────

const authClient = new OAuth2Client();

const verifyGoogleToken = async (token) => {
  try {
    const ticket  = await authClient.verifyIdToken({ idToken: token });
    const payload = ticket.getPayload();
    const issuer  = payload?.iss;
    return (
      issuer === 'chat@system.gserviceaccount.com' ||
      issuer === 'https://accounts.google.com'
    );
  } catch (err) {
    logger.warn(`Token verify error: ${err.message}`, 'webhook');
    return false;
  }
};

// ── Helper: build Chat response ───────────────────────────────────────────────

const chatResponse = (text) => ({
  hostAppDataAction: {
    chatDataAction: {
      createMessageAction: {
        message: { text }
      }
    }
  }
});

// ── Main handler ──────────────────────────────────────────────────────────────

const handleChatEvent = async (req, res) => {
  // TODO: re-enable token verification in production
  // const authHeader = req.headers.authorization ?? '';
  // const token      = authHeader.replace('Bearer ', '').trim();
  // const valid = await verifyGoogleToken(token);
  // if (!valid) return res.status(401).json(chatResponse('Unauthorized'));

  try {
    const event = req.body;

    const senderEmail       = event?.chat?.user?.email ?? 'unknown';
    const senderName        = event?.chat?.user?.displayName ?? 'User';
    const appCommandPayload = event?.chat?.appCommandPayload;
    const messagePayload    = event?.chat?.messagePayload;
    const eventType         = event?.type ?? 'MESSAGE';

    const messageText = appCommandPayload?.message?.text
      ?? messagePayload?.message?.text
      ?? event?.message?.text
      ?? '';

    logger.info(`Google Chat event: ${eventType} "${messageText}"`, 'webhook', { senderEmail });

    if (eventType === 'ADDED_TO_SPACE') {
      const helpText = await buildHelpMenu();
      return res.status(200).json(chatResponse(`👋 Hi! I'm BookBot.\n\n${helpText}`));
    }

    if (eventType === 'REMOVED_FROM_SPACE') {
      return res.status(200).json({});
    }

    if (event?.authorizationEventObject && !appCommandPayload && !messagePayload) {
      const helpText = await buildHelpMenu();
      return res.status(200).json(chatResponse(`👋 Hi! I'm BookBot.\n\n${helpText}`));
    }

    if (!messageText) {
      return res.status(200).json(chatResponse('👋 Hi! Type /help to see available commands.'));
    }

    const parsed    = parseMessage(messageText.trim());
    const replyText = await dispatchIntent(parsed, senderEmail, senderName);

    console.log('RESPONSE:', replyText);

    return res.status(200).json(chatResponse(replyText ?? '✅ Done.'));

  } catch (err) {
    logger.error('Unhandled error in handleChatEvent', 'webhook', {}, err);
    return res.status(200).json(chatResponse('❌ Something went wrong. Please try again.'));
  }
};

// ── Dispatcher ────────────────────────────────────────────────────────────────

const dispatchIntent = async (parsed, senderEmail, senderName) => {
  switch (parsed.intent) {
    case INTENTS.AVAILABILITY:
      return handleAvailability(parsed.args);
    case INTENTS.AVAILABILITY_WEEK:
      return handleAvailabilityWeek(parsed.args);
    case INTENTS.AVAILABILITY_NEXT:
      return handleAvailabilityNext();
    case INTENTS.BOOK:
      return handleBook(parsed.args, senderEmail, senderName);
    case INTENTS.CANCEL:
      return handleCancel(parsed.args, senderEmail);
    case INTENTS.CANCEL_ALL:
      return handleCancelAll(senderEmail);
    case INTENTS.STATUS:
      return handleStatus(parsed.args);
    case INTENTS.MY_BOOKINGS:
      return handleMyBookings(senderEmail);
    case INTENTS.UPCOMING:
      return handleUpcoming(senderEmail);
    case INTENTS.DRIVER_LOGIN:
      return handleDriverLogin(parsed.args, senderEmail);
    case INTENTS.DRIVER_LOGOUT:
      return handleDriverLogout(senderEmail);
    case INTENTS.MY_SLOTS:
      return handleMySlots(senderEmail);
    case INTENTS.PHONE_NUMBER:
      return handlePhoneNumber(parsed.args, senderEmail);
    case INTENTS.HELP:
      return buildHelpMenu();
    default:
      return handleUnknown(parsed.args);
  }
};

// ── Handlers ──────────────────────────────────────────────────────────────────

const MONTH_NAMES = ['january','february','march','april','may','june','july','august','september','october','november','december'];

const handleAvailability = async ({ dateStr, noDate, monthRef, monthYear }) => {
  // /available, /available next month, /available july, /available august 2026
  if (noDate) return handleAvailabilityMonth(monthRef ?? null, monthYear ?? null);

  // /available <date> → hourly timing table
  const parsedDate = parseDate(dateStr);
  if (!parsedDate.isValid) return `❌ ${parsedDate.error}`;

  const result = await getMultiDriverHourlyGrid(parsedDate.date);
  if (!result.success) return `❌ ${result.error}`;

  const { dateDisplay, grid, drivers } = result;

  const hasAnyAvail = grid.some((row) => row.availability.some(Boolean));
  if (!hasAnyAvail) {
    return `📅 ${dateDisplay} — no slots available.\nTry: /available tomorrow`;
  }

  const twoDrivers = drivers.length >= 2;
  const header     = twoDrivers ? `Time  | D1 | D2` : `Time  | D1`;
  const divider    = twoDrivers ? `------|----|----` : `------|----`;
  const rows       = grid.map((row) => {
    const time = row.label.slice(0, 5); // "06:00"
    const c1   = row.availability[0] ? ' ✓  ' : ' ✗  ';
    if (!twoDrivers) return `${time} |${c1}`;
    const c2   = row.availability[1] ? ' ✓  ' : ' ✗  ';
    return `${time} |${c1}|${c2}`;
  }).join('\n');

  const cmdDate = parsedDate.date.format('DD/MM/YYYY');
  return (
    `📅 ${dateDisplay}\n` +
    `\`\`\`\n${header}\n${divider}\n${rows}\`\`\`` +
    `\n✓ free  ✗ booked\n` +
    `/book ${cmdDate} 8am 3`
  );
};

// Month calendar — one FreeBusy call, green(✓)/red(✗) per day
const handleAvailabilityMonth = async (monthRef = null, monthYear = null) => {
  let referenceDate = nowInTz();

  if (monthRef === 'next') {
    referenceDate = referenceDate.add(1, 'month');
  } else if (monthRef) {
    const idx = MONTH_NAMES.indexOf(monthRef);
    if (idx === -1) return `❌ Unknown month "${monthRef}".`;
    const year = monthYear ?? referenceDate.year();
    referenceDate = dayjs.tz(`${year}-${String(idx + 1).padStart(2, '0')}-01`, TZ);
  }

  const result = await getMonthAvailabilityGrid(referenceDate);
  if (!result.success) return `❌ ${result.error}`;

  const { monthLabel, monthStart, days } = result;

  // Day-of-week offset so the grid starts on Monday (0=Mon … 6=Sun)
  const startDow = (monthStart.day() + 6) % 7;

  // Build 4-char cells: " 1✓ "  "10✗ "  " 5  " (past)  "    " (empty)
  const cells = Array(startDow).fill('    ');
  for (const d of days) {
    const num = String(d.dayNum).padStart(2, ' ');
    const sym = d.isPast ? ' ' : d.hasSlot ? '✓' : '✗';
    cells.push(`${num}${sym} `);
  }

  // Pad last row to a full week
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
};

const handleAvailabilityWeek = async ({ week }) => {
  // Resolve Monday of this/next week
  const now        = nowInTz();
  const dow        = now.day(); // 0=Sun … 6=Sat
  const toMonday   = dow === 0 ? -6 : 1 - dow;
  const thisMonday = now.add(toMonday, 'day').startOf('day');
  const monday     = week === 'next' ? thisMonday.add(7, 'day') : thisMonday;

  const result = await getWeekAvailabilityGrid(monday);
  if (!result.success) return `❌ ${result.error}`;

  const { days, weekLabel } = result;

  const hasAny = days.some((d) => !d.isPast && d.hasSlot);
  if (!hasAny) {
    return `📅 No available slots ${week === 'next' ? 'next' : 'this'} week (${weekLabel}).`;
  }

  // Build 4-char cells: "30✓ "  " 1✗ "  "30  " (past)
  // Day number uses short month suffix when the week crosses a month boundary
  const crossesMonth = days[0].date.month() !== days[6].date.month();
  const cells = days.map((d) => {
    const num = crossesMonth
      ? `${String(d.dayNum).padStart(2, ' ')}${d.monthShort[0]}` // e.g. "30J" "1J"  — 3 chars
      : String(d.dayNum).padStart(2, ' ');                        // e.g. "30"  " 1"  — 2 chars
    const sym = d.isPast ? ' ' : d.hasSlot ? '✓' : '✗';
    return crossesMonth ? `${num}${sym}` : `${num}${sym} `;       // keep 4-char cells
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
};

const handleAvailabilityNext = async () => {
  for (let i = 0; i < 8; i++) {
    const day          = dayjs().tz(TZ).add(i, 'day');
    const availability = await getAvailableSlots(day);
    if (availability.success && availability.hasSlots) {
      const slot    = availability.hourSlots[0];
      const cmdDate = day.format('DD/MM/YYYY');
      return (
        `⚡ Next Available Slot\n\n` +
        `📅 ${availability.dateDisplay}\n` +
        `🕐 ${slot.display} (1 hour)\n\n` +
        `To book:\n/book ${cmdDate} ${slot.display.split('–')[0].trim().replace(' ', '')} 1`
      );
    }
  }
  return `⚡ No available slots found in the next 7 days.`;
};

const handleBook = async ({ dateStr, timeRange, startTime, numHours }, senderEmail, senderName) => {
  const parsedDate = parseDate(dateStr);
  if (!parsedDate.isValid) return `❌ ${parsedDate.error}`;

  // Determine which booking format was used
  let parsedTime;
  if (startTime !== undefined && numHours !== undefined) {
    // New format: /book date 8am 3
    parsedTime = parseStartAndDuration(startTime, numHours);
  } else {
    // Legacy format: /book date 8am-11am
    parsedTime = parseTimeRange(timeRange);
  }
  if (!parsedTime.isValid) return `❌ ${parsedTime.error}`;

  const dateTimeRange = buildDateTimeRange(parsedDate.date, parsedTime);
  if (!dateTimeRange.isValid) return `❌ ${dateTimeRange.error}`;

  // Auto-assign first available driver
  const driver = await findAvailableDriver(dateTimeRange.startISO, dateTimeRange.endISO);
  if (!driver) {
    return (
      `❌ No driver available for that slot.\n\n` +
      `Try /available to see free times.`
    );
  }

  const phoneRecord = await getUserPhone(senderEmail);

  const result = await createBooking({
    startISO:      dateTimeRange.startISO,
    endISO:        dateTimeRange.endISO,
    customerEmail: senderEmail,
    customerPhone: phoneRecord?.phoneNumber ?? null,
    customerName:  senderName,
    calendarId:    driver.calendarId,
    driverId:      driver.id,
    driverName:    driver.name,
  });

  if (!result.success) return `❌ ${result.error}`;
  const b = result.booking;
  return (
    `✅ Booking Confirmed!\n\n` +
    `Driver: ${driver.name}\n` +
    `Date & Time: ${b.displaySlot}\n` +
    `Reference: ${b.bookingRef}\n\n` +
    `To cancel: /cancel ${b.bookingRef}`
  );
};

const handleCancel = async ({ bookingRef }, senderEmail) => {
  const result = await cancelBooking({ bookingRef, customerPhone: senderEmail });
  if (!result.success) return `❌ ${result.error}`;
  return (
    `🗑️ Booking Cancelled\n\n` +
    `Reference: ${result.booking.bookingRef}\n` +
    `Slot: ${result.booking.displaySlot}`
  );
};

const handleCancelAll = async (senderEmail) => {
  const result = await cancelAllBookings(senderEmail);
  if (!result.success) return `❌ ${result.error}`;
  if (result.cancelled === 0) return `📋 You have no upcoming bookings to cancel.`;
  return `🗑️ Cancelled ${result.cancelled} booking(s) successfully.`;
};

const handleStatus = async ({ bookingRef }) => {
  const { booking, error } = await getBookingByRef(bookingRef);
  if (error)    return `❌ ${error}`;
  if (!booking) return `❌ No booking found with reference ${bookingRef}.`;
  return (
    `ℹ️ Booking Status\n\n` +
    `Reference: ${booking.bookingRef}\n` +
    `Customer: ${booking.customerName}\n` +
    `Slot: ${booking.displaySlot}\n` +
    (booking.driverName ? `Driver: ${booking.driverName}\n` : '') +
    `Status: ${booking.status.toUpperCase()}`
  );
};

const handleMyBookings = async (senderEmail) => {
  const result = await getBookingsByPhone(senderEmail);
  if (!result.success) return `❌ ${result.error}`;
  if (!result.bookings?.length) return `📋 You have no upcoming bookings.\n\nTry: /available`;

  let text = `📋 Your Upcoming Bookings (${result.bookings.length})\n`;
  result.bookings.forEach((b, i) => {
    text += `\n${i + 1}. ${b.bookingRef}\n`;
    text += `   📅 ${b.displaySlot}\n`;
    if (b.driverName) text += `   🚗 ${b.driverName}\n`;
    text += `   /cancel ${b.bookingRef}\n`;
  });
  return text;
};

const handleUpcoming = async (senderEmail) => {
  const result = await getBookingsByPhone(senderEmail);
  if (!result.success) return `❌ ${result.error}`;
  if (!result.bookings?.length) return `📋 You have no upcoming bookings.\n\nTry: /available`;

  const b = result.bookings[0];
  return (
    `⏭️ Your Next Booking\n\n` +
    `Reference: ${b.bookingRef}\n` +
    `📅 ${b.displaySlot}\n` +
    (b.driverName ? `🚗 ${b.driverName}\n` : '') +
    `\nTo cancel: /cancel ${b.bookingRef}`
  );
};

// ── Phone number registration ─────────────────────────────────────────────────

const handlePhoneNumber = async ({ phoneNumber }, senderEmail) => {
  const cleaned = phoneNumber.replace(/[\s\-]/g, '');
  if (!/^\+?\d{7,15}$/.test(cleaned)) {
    return (
      `❌ Invalid phone number format.\n\n` +
      `Use: /phnum +91 9876543210`
    );
  }

  const ok = await upsertUserPhone(senderEmail, cleaned);
  if (!ok) return `❌ Could not save your phone number. Please try again.`;

  return (
    `✅ Phone number *${cleaned}* registered.\n\n` +
    `It will be attached to all your future bookings.\n` +
    `Run /phnum again to update it.`
  );
};

// ── Driver commands ───────────────────────────────────────────────────────────

const handleDriverLogin = async ({ driverId }, senderEmail) => {
  const driver = config.drivers.find((d) => d.id === driverId);
  if (!driver) {
    const validIds = config.drivers.map((d) => d.id).join(' or ');
    return `❌ Driver ${driverId} not found.\nUse: /driverlogin ${validIds}`;
  }

  const ok = await upsertDriverSession(senderEmail, driverId);
  if (!ok) return `❌ Could not save session. Please try again.`;

  return (
    `🔑 Logged in as *${driver.name}*.\n\n` +
    `Type /myslots to see your schedule.\n` +
    `Type /driverlogout when done.`
  );
};

const handleDriverLogout = async (senderEmail) => {
  await deleteDriverSession(senderEmail);
  return `👋 Logged out. Type /driverlogin 1 or /driverlogin 2 to log in again.`;
};

const handleMySlots = async (senderEmail) => {
  const session = await getDriverSession(senderEmail);
  if (!session) {
    return (
      `🔑 You are not logged in as a driver.\n\n` +
      `Use /driverlogin 1 or /driverlogin 2 first.`
    );
  }

  const driver = config.drivers.find((d) => d.id === session.driverId);
  if (!driver) {
    return `❌ Driver ${session.driverId} is not configured. Contact admin.`;
  }

  const now      = nowInTz();
  const todayStr = now.format('YYYY-MM-DD');
  const tomorrowStr = now.add(1, 'day').format('YYYY-MM-DD');

  // Fetch today and tomorrow in one call: window = start of today → end of tomorrow
  const windowStart = dayjs.tz(todayStr, TZ).startOf('day').toISOString();
  const windowEnd   = dayjs.tz(tomorrowStr, TZ).endOf('day').toISOString();

  const bookings = await getDriverBookings(driver.calendarId, windowStart, windowEnd);

  const todayBookings    = bookings.filter((b) => dayjs(b.startISO).tz(TZ).format('YYYY-MM-DD') === todayStr);
  const tomorrowBookings = bookings.filter((b) => dayjs(b.startISO).tz(TZ).format('YYYY-MM-DD') === tomorrowStr);

  const formatBookingLine = (b) => {
    const start = dayjs(b.startISO).tz(TZ).format('h:mm A');
    const end   = dayjs(b.endISO).tz(TZ).format('h:mm A');
    return `  • ${start} – ${end}  → ${b.bookingRef} (${b.customerName})`;
  };

  let text = `📅 Your Schedule — ${driver.name}\n`;

  const todayLabel    = now.format('ddd D MMM');
  const tomorrowLabel = now.add(1, 'day').format('ddd D MMM');

  text += `\nToday (${todayLabel}):\n`;
  text += todayBookings.length
    ? todayBookings.map(formatBookingLine).join('\n')
    : '  No bookings today.';

  text += `\n\nTomorrow (${tomorrowLabel}):\n`;
  text += tomorrowBookings.length
    ? tomorrowBookings.map(formatBookingLine).join('\n')
    : '  No bookings tomorrow.';

  text += `\n\nType /driverlogout to switch driver.`;

  return text;
};

// ── Unknown ───────────────────────────────────────────────────────────────────

const handleUnknown = async ({ partialIntent }) => {
  const hint = getCommandHint(partialIntent);
  if (hint) return hint;
  return buildHelpMenu();
};

export { handleChatEvent };
