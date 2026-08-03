/**
 * Command handlers — platform-agnostic.
 *
 * Each handler receives (args, user?) and returns a typed result object.
 * Result objects are NOT platform-specific text — the platform formatter
 * (src/platforms/<platform>/formatter.js) converts them into the correct
 * message format for each channel.
 *
 * This means the exact same handler runs whether the command came from
 * Google Chat, Microsoft Teams, WhatsApp, or a REST call.
 *
 * Return shapes (type → data keys):
 *   AVAILABILITY_HOURLY  → dateDisplay, grid, drivers
 *   AVAILABILITY_MONTH   → monthLabel, monthStart, days
 *   AVAILABILITY_WEEK    → days, weekLabel, week
 *   NEXT_AVAILABLE       → dateDisplay, slot, cmdDate
 *   NO_AVAILABILITY      → days
 *   BOOKING_CONFIRMED    → booking, driver
 *   BOOKING_CANCELLED    → booking
 *   ALL_CANCELLED        → count
 *   BOOKING_STATUS       → booking
 *   MY_BOOKINGS          → bookings[]
 *   UPCOMING_BOOKING     → booking
 *   NO_UPCOMING_BOOKING  → (no data)
 *   PHONE_REGISTERED     → phoneNumber
 *   DRIVER_LOGGED_IN     → driver
 *   DRIVER_LOGGED_OUT    → (no data)
 *   NOT_DRIVER           → (no data)
 *   DRIVER_SLOTS         → driver, todayBookings[], tomorrowBookings[], labels
 *   HELP                 → text
 *   HINT                 → text
 *   ERROR                → message
 */

import BookingService from '../services/BookingService.js';
import DriverService  from '../services/DriverService.js';
import UserService    from '../services/UserService.js';
import { upsertOTP, verifyOTP, getVerifiedSession, clearSession, getEmployeeByEmail } from '../../models/userLogin.model.js';
import { sendOTPEmail } from '../../services/emailService.js';
import {
  parseDate,
  parseTimeRange,
  parseStartAndDuration,
  buildDateTimeRange,
  nowInTz,
} from '../../utils/dateParser.js';
import { buildHelpMenu, getCommandHint } from '../../utils/messageParser.js';

// ── Availability ──────────────────────────────────────────────────────────────

export const availability = async (args) => {
  const { dateStr, noDate, monthRef, monthYear } = args;

  if (noDate) return BookingService.getMonthAvailability(monthRef ?? null, monthYear ?? null);

  const parsedDate = parseDate(dateStr);
  if (!parsedDate.isValid) return { type: 'ERROR', message: parsedDate.error };

  return BookingService.getHourlyAvailability(parsedDate.date);
};

export const availabilityWeek = async (args) => {
  const { week } = args;

  const now      = nowInTz();
  const dow      = now.day(); // 0 = Sunday
  const toMonday = dow === 0 ? -6 : 1 - dow;
  const monday   = now.add(toMonday, 'day').startOf('day');
  const target   = week === 'next' ? monday.add(7, 'day') : monday;

  const result = await BookingService.getWeekAvailability(target);
  if (result.type === 'AVAILABILITY_WEEK') result.week = week;
  return result;
};

export const availabilityNext = async () => {
  return BookingService.getNextAvailableSlot();
};

// ── Booking ───────────────────────────────────────────────────────────────────

/**
 * @param {object} args
 * @param {import('../models/User.js').User} user
 */
export const book = async (args, user) => {
  const session = await getVerifiedSession(user.id);
  if (!session) return { type: 'LOGIN_REQUIRED' };

  const { dateStr, timeRange, startTime, numHours, driverId } = args;

  const parsedDate = parseDate(dateStr);
  if (!parsedDate.isValid) return { type: 'ERROR', message: parsedDate.error };

  const parsedTime = (startTime !== undefined && numHours !== undefined)
    ? parseStartAndDuration(startTime, numHours)
    : parseTimeRange(timeRange);

  if (!parsedTime.isValid) return { type: 'ERROR', message: parsedTime.error };

  const range = buildDateTimeRange(parsedDate.date, parsedTime);
  if (!range.isValid) return { type: 'ERROR', message: range.error };

  const authedUser = {
    ...user,
    email:       session.email   ?? null,
    phone:       session.phone   ?? user.phone,
    displayName: session.name    ?? user.displayName,
  };
  return BookingService.createBooking(authedUser, { startISO: range.startISO, endISO: range.endISO, driverId: driverId ?? null });
};

export const cancel = async (args, user) => {
  return BookingService.cancelBooking(user, args.bookingRef);
};

export const cancelAll = async (_args, user) => {
  return BookingService.cancelAllBookings(user);
};

export const status = async (args) => {
  return BookingService.getBookingStatus(args.bookingRef);
};

export const myBookings = async (_args, user) => {
  return BookingService.getMyBookings(user);
};

export const upcoming = async (_args, user) => {
  return BookingService.getUpcomingBooking(user);
};

// ── User / Phone ──────────────────────────────────────────────────────────────

export const phoneNumber = async (args, user) => {
  return UserService.registerPhone(user.id, args.phoneNumber);
};

// ── Driver commands ───────────────────────────────────────────────────────────

export const driverLogin = async (args, user) => {
  return DriverService.login(user.id, args.driverId);
};

export const driverLogout = async (_args, user) => {
  return DriverService.logout(user.id);
};

export const mySlots = async (_args, user) => {
  return DriverService.getMySlots(user.id);
};

// ── Login / Logout ────────────────────────────────────────────────────────────

export const login = async (args, user) => {
  const { email, otp } = args;

  if (otp) {
    const result = await verifyOTP(user.id, email, otp);
    if (result.success) return { type: 'LOGIN_SUCCESS', email: result.email };
    return { type: 'LOGIN_FAILED', reason: result.reason };
  }

  // Check already logged in
  const existing = await getVerifiedSession(user.id);
  if (existing) return { type: 'ALREADY_LOGGED_IN', email: existing.email ?? existing.phone };

  const code    = String(Math.floor(100000 + Math.random() * 900000));
  const expires = new Date(Date.now() + 5 * 60 * 1000); // 5 min

  const stored = await upsertOTP(user.id, email, code, expires);
  if (!stored) return { type: 'LOGIN_FAILED', reason: 'db_error' };

  const sent = await sendOTPEmail(email, code);
  if (!sent)   return { type: 'LOGIN_FAILED', reason: 'email_error' };

  return { type: 'LOGIN_OTP_SENT', email };
};

export const logout = async (_args, user) => {
  const wasLoggedIn = await clearSession(user.id);
  return { type: 'LOGOUT_SUCCESS', wasLoggedIn };
};

// ── Help / Unknown ────────────────────────────────────────────────────────────

export const help = async () => {
  const text = await buildHelpMenu();
  return { type: 'HELP', text };
};

export const unknown = async (args) => {
  const hint = getCommandHint(args?.partialIntent);
  if (hint) return { type: 'HINT', text: hint };
  const text = await buildHelpMenu();
  return { type: 'HELP', text };
};
