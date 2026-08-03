/**
 * DriverService — driver session management and schedule lookups.
 *
 * Platform-agnostic: callers supply a platform-independent user ID
 * (Google Chat email, Teams AAD object ID, WhatsApp phone number — all work
 * as the session key because they uniquely identify the human).
 */

import { upsertDriverSession, getDriverSession, deleteDriverSession } from '../../models/driverSession.model.js';
import { getDriverBookings } from '../../services/calendarService.js';
import { nowInTz } from '../../utils/dateParser.js';
import config from '../../config/env.js';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(timezone);

const TZ = config.driver.timezone;

/**
 * Logs a user in as a specific driver.
 * @param {string} userId    — platform-independent user ID
 * @param {number} driverId
 */
const login = async (userId, driverId) => {
  const driver = config.drivers.find((d) => d.id === driverId);
  if (!driver) {
    const validIds = config.drivers.map((d) => d.id).join(' or ');
    return { type: 'ERROR', message: `Driver ${driverId} not found. Use /driverlogin ${validIds}` };
  }

  const ok = await upsertDriverSession(userId, driverId);
  if (!ok) return { type: 'ERROR', message: 'Could not save session. Please try again.' };

  return { type: 'DRIVER_LOGGED_IN', driver };
};

/**
 * Clears the driver session for a user.
 * @param {string} userId
 */
const logout = async (userId) => {
  await deleteDriverSession(userId);
  return { type: 'DRIVER_LOGGED_OUT' };
};

/**
 * Returns the raw session record or null if not logged in.
 * @param {string} userId
 * @returns {Promise<{ driverId: number } | null>}
 */
const getSession = async (userId) => {
  return getDriverSession(userId);
};

/**
 * Returns today + tomorrow's bookings for the driver the user is logged in as.
 * @param {string} userId
 */
const getMySlots = async (userId) => {
  const session = await getDriverSession(userId);
  if (!session) return { type: 'NOT_DRIVER' };

  const driver = config.drivers.find((d) => d.id === session.driverId);
  if (!driver) {
    return { type: 'ERROR', message: `Driver ${session.driverId} is not configured. Contact admin.` };
  }

  const now         = nowInTz();
  const todayStr    = now.format('YYYY-MM-DD');
  const tomorrowStr = now.add(1, 'day').format('YYYY-MM-DD');

  const windowStart = dayjs.tz(todayStr, TZ).startOf('day').toISOString();
  const windowEnd   = dayjs.tz(tomorrowStr, TZ).endOf('day').toISOString();

  const bookings = await getDriverBookings(driver.calendarId, windowStart, windowEnd);

  return {
    type:             'DRIVER_SLOTS',
    driver,
    now,
    todayLabel:       now.format('ddd D MMM'),
    tomorrowLabel:    now.add(1, 'day').format('ddd D MMM'),
    todayBookings:    bookings.filter((b) => dayjs(b.startISO).tz(TZ).format('YYYY-MM-DD') === todayStr),
    tomorrowBookings: bookings.filter((b) => dayjs(b.startISO).tz(TZ).format('YYYY-MM-DD') === tomorrowStr),
  };
};

const DriverService = { login, logout, getSession, getMySlots };
export default DriverService;
