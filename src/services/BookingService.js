/**
 * BookingService — the single source of booking business logic.
 *
 * Every platform (Google Chat, Teams, WhatsApp, REST) calls this service.
 * No platform-specific code lives here.
 *
 * All methods take a User object and return a typed result object:
 *   { type: 'BOOKING_CONFIRMED', booking, driver }
 *   { type: 'ERROR', message }
 *   etc.
 *
 * The platform formatter (not this service) converts result objects into
 * platform-specific reply text.
 */

import {
  getMonthAvailabilityGrid,
  getWeekAvailabilityGrid,
  getMultiDriverHourlyGrid,
  getAvailableSlots,
  findAvailableDriver,
  getAvailableDrivers,
  createBooking      as calCreateBooking,
  cancelBooking      as calCancelBooking,
  cancelAllBookings  as calCancelAllBookings,
  getBookingByRef,
  getBookingsByPhone,
} from '../../services/calendarService.js';
import UserService from './UserService.js';
import { nowInTz } from '../../utils/dateParser.js';
import config from '../../config/env.js';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(timezone);

const TZ = config.driver.timezone;

const MONTH_NAMES = [
  'january', 'february', 'march',     'april',   'may',      'june',
  'july',    'august',   'september', 'october', 'november', 'december',
];

// ── Availability ──────────────────────────────────────────────────────────────

/**
 * Hourly grid for a specific date — used by /available DD/MM/YYYY.
 * @param {import('dayjs').Dayjs} date
 */
const getHourlyAvailability = async (date) => {
  const result = await getMultiDriverHourlyGrid(date);
  if (!result.success) return { type: 'ERROR', message: result.error };
  return { type: 'AVAILABILITY_HOURLY', ...result };
};

/**
 * Month calendar grid — used by /available, /available next month, /available july.
 * @param {string|null} monthRef   — 'next' | month name | null (= this month)
 * @param {number|null} monthYear  — explicit year e.g. 2027
 */
const getMonthAvailability = async (monthRef = null, monthYear = null) => {
  let referenceDate = nowInTz();

  if (monthRef === 'next') {
    referenceDate = referenceDate.add(1, 'month');
  } else if (monthRef) {
    const idx = MONTH_NAMES.indexOf(monthRef);
    if (idx === -1) return { type: 'ERROR', message: `Unknown month "${monthRef}".` };
    const year    = monthYear ?? referenceDate.year();
    referenceDate = dayjs.tz(`${year}-${String(idx + 1).padStart(2, '0')}-01`, TZ);
  }

  const result = await getMonthAvailabilityGrid(referenceDate);
  if (!result.success) return { type: 'ERROR', message: result.error };
  return { type: 'AVAILABILITY_MONTH', ...result };
};

/**
 * Week grid — used by /available this week, /available next week.
 * @param {import('dayjs').Dayjs} monday  — start of the week (Monday)
 */
const getWeekAvailability = async (monday) => {
  const result = await getWeekAvailabilityGrid(monday);
  if (!result.success) return { type: 'ERROR', message: result.error };
  return { type: 'AVAILABILITY_WEEK', ...result };
};

/**
 * Scans the next 7 days and returns the first available 1-hour slot.
 */
const getNextAvailableSlot = async () => {
  for (let i = 0; i < 8; i++) {
    const day          = nowInTz().add(i, 'day');
    const availability = await getAvailableSlots(day);
    if (availability.success && availability.hasSlots) {
      return {
        type:        'NEXT_AVAILABLE',
        dateDisplay: availability.dateDisplay,
        slot:        availability.hourSlots[0],
        cmdDate:     day.format('DD/MM/YYYY'),
      };
    }
  }
  return { type: 'NO_AVAILABILITY', days: 7 };
};

// ── Booking operations ────────────────────────────────────────────────────────

/**
 * Creates a booking for a user.
 * Auto-assigns the first available driver.
 *
 * @param {import('../models/User.js').User} user
 * @param {{ startISO: string, endISO: string }} params
 */
const createBooking = async (user, { startISO, endISO, driverId = null }) => {
  const allDrivers = config.drivers;
  const available  = await getAvailableDrivers(startISO, endISO);

  let driver;
  if (driverId) {
    const requested = allDrivers.find(d => d.id === driverId);
    if (!requested) return { type: 'ERROR', message: `Driver ${driverId} is not configured.` };

    const isFree = available.some(d => d.id === driverId);
    if (!isFree) {
      const others = available.filter(d => d.id !== driverId);
      return {
        type:            'DRIVER_UNAVAILABLE',
        requestedDriver: requested,
        otherDrivers:    others,
        startISO,
        endISO,
      };
    }
    driver = requested;
  } else {
    driver = available[0] ?? null;
    if (!driver) {
      return {
        type:    'ERROR',
        message: 'No driver available for that slot. Try /available to see free times.',
      };
    }
  }

  // Prefer the registered phone; fall back to whatever the platform knows
  const phoneRecord = await UserService.getPhone(user.id);

  const result = await calCreateBooking({
    startISO,
    endISO,
    customerEmail: user.email,
    customerPhone: phoneRecord?.phoneNumber ?? user.phone ?? null,
    customerName:  user.displayName,
    calendarId:    driver.calendarId,
    driverId:      driver.id,
    driverName:    driver.name,
    platform:      user.platform ?? 'google-chat',
  });

  if (!result.success) return { type: 'ERROR', message: result.error };
  return { type: 'BOOKING_CONFIRMED', booking: result.booking, driver };
};

/**
 * Cancels a single booking by reference.
 * Enforces ownership — only the booking owner may cancel.
 *
 * @param {import('../models/User.js').User} user
 * @param {string} bookingRef
 */
const cancelBooking = async (user, bookingRef) => {
  const identity = user.email ?? user.phone;
  const result   = await calCancelBooking({ bookingRef, customerPhone: identity });
  if (!result.success) return { type: 'ERROR', message: result.error };
  return { type: 'BOOKING_CANCELLED', booking: result.booking };
};

/**
 * Cancels all upcoming bookings for a user.
 *
 * @param {import('../models/User.js').User} user
 */
const cancelAllBookings = async (user) => {
  const identity = user.email ?? user.phone;
  const result   = await calCancelAllBookings(identity);
  if (!result.success) return { type: 'ERROR', message: result.error };
  return { type: 'ALL_CANCELLED', count: result.cancelled };
};

/**
 * Looks up a booking by reference (read-only, no auth check).
 * @param {string} bookingRef
 */
const getBookingStatus = async (bookingRef) => {
  const { booking, error } = await getBookingByRef(bookingRef);
  if (error)    return { type: 'ERROR', message: error };
  if (!booking) return { type: 'ERROR', message: `No booking found with reference ${bookingRef}.` };
  return { type: 'BOOKING_STATUS', booking };
};

/**
 * Returns all upcoming bookings for a user (newest first).
 *
 * @param {import('../models/User.js').User} user
 */
const getMyBookings = async (user) => {
  const identity = user.email ?? user.phone;
  const result   = await getBookingsByPhone(identity);
  if (!result.success) return { type: 'ERROR', message: result.error };
  return { type: 'MY_BOOKINGS', bookings: result.bookings };
};

/**
 * Returns only the next/soonest upcoming booking.
 *
 * @param {import('../models/User.js').User} user
 */
const getUpcomingBooking = async (user) => {
  const identity = user.email ?? user.phone;
  const result   = await getBookingsByPhone(identity);
  if (!result.success) return { type: 'ERROR', message: result.error };
  if (!result.bookings?.length) return { type: 'NO_UPCOMING_BOOKING' };
  return { type: 'UPCOMING_BOOKING', booking: result.bookings[0] };
};

// ── Export ────────────────────────────────────────────────────────────────────

const BookingService = {
  getHourlyAvailability,
  getMonthAvailability,
  getWeekAvailability,
  getNextAvailableSlot,
  createBooking,
  cancelBooking,
  cancelAllBookings,
  getBookingStatus,
  getMyBookings,
  getUpcomingBooking,
};

export default BookingService;
