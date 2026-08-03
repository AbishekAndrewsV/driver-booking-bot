/**
 * services/calendarService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Core Google Calendar service — multi-driver edition.
 *
 * Single-driver functions use the legacy GOOGLE_CALENDAR_ID (Driver 1) so that
 * existing admin routes in bookingController.js continue to work unchanged.
 *
 * Multi-driver functions iterate over config.drivers and merge results.
 *
 * Booking metadata stored in every Google Calendar event:
 *   event.summary                                → human-readable title
 *   event.extendedProperties.private.bookingRef  → fast lookups
 *   event.extendedProperties.private.customerPhone
 *   event.extendedProperties.private.customerName
 *   event.extendedProperties.private.driverId    → which driver owns this slot
 *   event.extendedProperties.private.driverName
 *   event.extendedProperties.private.calendarId  → which calendar it lives in
 * ─────────────────────────────────────────────────────────────────────────────
 */

import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import isSameOrBefore from 'dayjs/plugin/isSameOrBefore.js';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter.js';
import { v4 as uuidv4 } from 'uuid';

import { calendar, calendarId as defaultCalendarId } from '../config/googleCalendar.js';
import config from '../config/env.js';
import { formatSlot, formatDate, nowInTz } from '../utils/dateParser.js';
import { getDriverProfile } from '../models/driverProfile.model.js';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isSameOrBefore);
dayjs.extend(isSameOrAfter);

const TZ = config.driver.timezone;

// ─────────────────────────────────────────────────────────────────────────────
// Internal helpers
// ─────────────────────────────────────────────────────────────────────────────

const generateBookingRef = () => `BK-${uuidv4().split('-')[0]}`;

const extractBookingMeta = (event) => {
  try {
    const props = event?.extendedProperties?.private ?? {};
    if (!props.bookingRef) return null;

    // Backward compat: old events stored the sender email in customerPhone.
    // Detect by checking for '@' and promote it to customerEmail.
    let customerEmail = props.customerEmail ?? null;
    let customerPhone = props.customerPhone ?? null;
    if (!customerEmail && customerPhone?.includes('@')) {
      customerEmail = customerPhone;
      customerPhone = null;
    }

    // Also try reading platform from description JSON (written since platform support was added)
    let descPlatform = null;
    try {
      const desc = event?.description ? JSON.parse(event.description) : {};
      descPlatform = desc.platform ?? null;
    } catch { /* description may not be valid JSON */ }

    return {
      bookingRef:    props.bookingRef,
      customerEmail: customerEmail ?? null,
      customerPhone: customerPhone ?? null,
      customerName:  props.customerName ?? 'Customer',
      driverId:      props.driverId ? parseInt(props.driverId, 10) : null,
      driverName:    props.driverName ?? null,
      fromAddress:   props.fromAddress ?? null,
      toAddress:     props.toAddress   ?? null,
      calendarId:    props.calendarId ?? null,
      platform:      props.platform ?? descPlatform ?? 'google-chat',
      seatNumber:    props.seatNumber ? parseInt(props.seatNumber, 10) : null,
      totalSeats:    props.totalSeats ? parseInt(props.totalSeats,  10) : null,
    };
  } catch {
    return null;
  }
};

// calId param lets the caller inject which calendar the event came from (for
// old events that pre-date the calendarId extended property).
const eventToBooking = (event, calId = null) => {
  const meta = extractBookingMeta(event);
  if (!meta) return null;

  const startISO = event.start?.dateTime ?? event.start?.date;
  const endISO   = event.end?.dateTime   ?? event.end?.date;
  if (!startISO || !endISO) return null;

  return {
    bookingRef:    meta.bookingRef,
    customerEmail: meta.customerEmail,
    customerPhone: meta.customerPhone,
    customerName:  meta.customerName,
    driverId:      meta.driverId,
    driverName:    meta.driverName,
    fromAddress:   meta.fromAddress ?? null,
    toAddress:     meta.toAddress   ?? null,
    calendarId:    calId ?? meta.calendarId ?? defaultCalendarId,
    platform:      meta.platform,
    startISO,
    endISO,
    displaySlot:   formatSlot(startISO, endISO),
    calEventId:    event.id,
    status:        'confirmed',
  };
};

// Returns all unique, non-empty calendar IDs from config.drivers.
// Falls back to the legacy GOOGLE_CALENDAR_ID if drivers list is somehow empty.
const allCalendarIds = () => {
  const ids = config.drivers.map((d) => d.calendarId).filter(Boolean);
  if (!ids.includes(defaultCalendarId) && defaultCalendarId) ids.push(defaultCalendarId);
  return [...new Set(ids)];
};

// ─────────────────────────────────────────────────────────────────────────────
// Internal: search one calendar for a booking reference
// ─────────────────────────────────────────────────────────────────────────────

const searchCalendarForRef = async (bookingRef, calId) => {
  const normRef = bookingRef.toLowerCase();
  const timeMin = dayjs().tz(TZ).subtract(1, 'year').toISOString();

  try {
    const response = await calendar.events.list({
      calendarId:   calId,
      q:            bookingRef,
      singleEvents: true,
      maxResults:   10,
      showDeleted:  false,
      timeMin,
    });

    const events = response.data?.items ?? [];
    let match = events.find(
      (e) => e.extendedProperties?.private?.bookingRef?.toLowerCase() === normRef
    );

    if (!match) {
      const fallback = await calendar.events.list({
        calendarId:   calId,
        singleEvents: true,
        maxResults:   250,
        showDeleted:  false,
        timeMin,
      });
      const allEvents = fallback.data?.items ?? [];
      match = allEvents.find(
        (e) => e.extendedProperties?.private?.bookingRef?.toLowerCase() === normRef
      );
    }

    return match ?? null;
  } catch {
    return null;
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 1. Availability — single driver (used by admin routes / week view)
// ─────────────────────────────────────────────────────────────────────────────

const getAvailableSlots = async (date) => {
  try {
    const [workStartH, workStartM] = config.driver.workStart.split(':').map(Number);
    const [workEndH,   workEndM]   = config.driver.workEnd.split(':').map(Number);

    const dateStr     = dayjs.isDayjs(date) ? date.format('YYYY-MM-DD') : String(date);
    const windowStart = dayjs.tz(dateStr, TZ).hour(workStartH).minute(workStartM).second(0).millisecond(0);
    const windowEnd   = dayjs.tz(dateStr, TZ).hour(workEndH).minute(workEndM).second(0).millisecond(0);

    const now = nowInTz();
    if (windowEnd.isSameOrBefore(now)) {
      return { success: true, dateDisplay: formatDate(date), slots: [], hasSlots: false };
    }

    let busyPeriods = [];
    try {
      const freeBusyResponse = await calendar.freebusy.query({
        requestBody: {
          timeMin:  windowStart.toISOString(),
          timeMax:  windowEnd.toISOString(),
          timeZone: TZ,
          items:    [{ id: defaultCalendarId }],
        },
      });

      const calBusy = freeBusyResponse.data?.calendars?.[defaultCalendarId]?.busy ?? [];
      busyPeriods   = calBusy
        .map((b) => ({ start: dayjs(b.start).tz(TZ), end: dayjs(b.end).tz(TZ) }))
        .sort((a, b) => a.start.valueOf() - b.start.valueOf());

    } catch (err) {
      console.error('[calendarService] FreeBusy query failed:', err.message);
      return { success: false, error: 'Could not fetch availability from Google Calendar. Please try again.' };
    }

    const freeWindows = [];
    let cursor = windowStart;

    if (now.isAfter(cursor)) {
      const minsOver = now.minute();
      cursor = minsOver === 0
        ? dayjs.tz(now.valueOf(), TZ).startOf('minute')
        : dayjs.tz(now.valueOf(), TZ).add(60 - minsOver, 'minute').startOf('minute');
    }

    for (const busy of busyPeriods) {
      if (busy.start.isAfter(cursor)) {
        const gapMinutes = busy.start.diff(cursor, 'minute');
        if (gapMinutes >= config.driver.minSlotMinutes) {
          freeWindows.push({ start: cursor, end: busy.start, durationMinutes: gapMinutes });
        }
      }
      if (busy.end.isAfter(cursor)) cursor = busy.end;
    }

    if (windowEnd.isAfter(cursor)) {
      const gapMinutes = windowEnd.diff(cursor, 'minute');
      if (gapMinutes >= config.driver.minSlotMinutes) {
        freeWindows.push({ start: cursor, end: windowEnd, durationMinutes: gapMinutes });
      }
    }

    const slotMinutes = config.driver.minSlotMinutes;
    const hourSlots   = [];

    for (const win of freeWindows) {
      let s = win.start;
      while (s.add(slotMinutes, 'minute').isSameOrBefore(win.end)) {
        const e = s.add(slotMinutes, 'minute');
        hourSlots.push({
          startISO:        s.toISOString(),
          endISO:          e.toISOString(),
          display:         `${s.format('h:mm A')} – ${e.format('h:mm A')}`,
          durationMinutes: slotMinutes,
        });
        s = e;
      }
    }

    const slots = freeWindows.map((win) => ({
      startISO:        win.start.toISOString(),
      endISO:          win.end.toISOString(),
      display:         `${win.start.format('h:mm A')} – ${win.end.format('h:mm A')}`,
      durationMinutes: win.durationMinutes,
    }));

    return {
      success:     true,
      dateDisplay: formatDate(dayjs.tz(typeof date.valueOf === 'function' ? date.valueOf() : date, TZ)),
      slots,
      hourSlots,
      hasSlots:    hourSlots.length > 0,
    };
  } catch (err) {
    console.error('[calendarService] getAvailableSlots error:', err);
    return { success: false, error: 'Could not calculate availability. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 2. Month-level availability grid (one FreeBusy call for the whole month)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * getMonthAvailabilityGrid()
 * ───────────────────────────────────────────────────────────────────────────
 * Returns per-day availability for every day in the month that contains
 * `referenceDate`. One FreeBusy API call covers all drivers and the full month.
 *
 * A day is "available" if at least one driver has at least one free 1-hour
 * slot within the working-hours window.
 *
 * @param {dayjs.Dayjs} [referenceDate]  - Any day in the target month (defaults to today)
 * @returns {Promise<{ success: boolean, monthLabel: string, monthStart: dayjs.Dayjs, days: DayInfo[], error?: string }>}
 *
 * @typedef {{ date: dayjs.Dayjs, dayNum: number, isPast: boolean, hasSlot: boolean }} DayInfo
 */
const getMonthAvailabilityGrid = async (referenceDate = null) => {
  try {
    const ref        = referenceDate ?? nowInTz();
    const monthStart = ref.startOf('month');
    const monthEnd   = ref.endOf('month');

    const drivers = config.drivers;
    if (!drivers.length) return { success: false, error: 'No drivers configured.' };

    const freeBusyResponse = await calendar.freebusy.query({
      requestBody: {
        timeMin:  monthStart.toISOString(),
        timeMax:  monthEnd.toISOString(),
        timeZone: TZ,
        items:    drivers.map((d) => ({ id: d.calendarId })),
      },
    });

    const [workStartH] = config.driver.workStart.split(':').map(Number);
    const [workEndH]   = config.driver.workEnd.split(':').map(Number);

    const driverBusy = drivers.map((d) => {
      const raw = freeBusyResponse.data?.calendars?.[d.calendarId]?.busy ?? [];
      return raw.map((b) => ({ start: dayjs(b.start).tz(TZ), end: dayjs(b.end).tz(TZ) }));
    });

    const now  = nowInTz();
    const days = [];
    let   cur  = monthStart;

    while (!cur.isAfter(monthEnd, 'day')) {
      const dayStr = cur.format('YYYY-MM-DD');
      const isPast = cur.isBefore(now, 'day');

      let hasSlot = false;
      if (!isPast) {
        for (const busyPeriods of driverBusy) {
          if (hasSlot) break;
          for (let h = workStartH; h < workEndH; h++) {
            const slotStart = dayjs.tz(dayStr, TZ).hour(h).minute(0).second(0).millisecond(0);
            const slotEnd   = slotStart.add(1, 'hour');
            const isBusy    = busyPeriods.some(
              (b) => b.start.isBefore(slotEnd) && b.end.isAfter(slotStart)
            );
            if (!isBusy) { hasSlot = true; break; }
          }
        }
      }

      days.push({ date: cur, dayNum: cur.date(), isPast, hasSlot });
      cur = cur.add(1, 'day');
    }

    return { success: true, monthLabel: monthStart.format('MMMM YYYY'), monthStart, days };

  } catch (err) {
    console.error('[calendarService] getMonthAvailabilityGrid error:', err.message);
    return { success: false, error: 'Could not fetch monthly availability. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. Week-level availability grid (one FreeBusy call for 7 days)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * getWeekAvailabilityGrid()
 * ───────────────────────────────────────────────────────────────────────────
 * Same per-day ✓/✗ logic as getMonthAvailabilityGrid but for exactly 7 days
 * starting from `monday` (a dayjs object).
 *
 * @param {dayjs.Dayjs} monday  - Start of the week (Monday, start of day)
 * @returns {Promise<{ success: boolean, days: DayInfo[], weekLabel: string, error?: string }>}
 */
const getWeekAvailabilityGrid = async (monday) => {
  try {
    const weekStart = monday.startOf('day');
    const weekEnd   = monday.add(6, 'day').endOf('day');

    const drivers = config.drivers;
    if (!drivers.length) return { success: false, error: 'No drivers configured.' };

    const freeBusyResponse = await calendar.freebusy.query({
      requestBody: {
        timeMin:  weekStart.toISOString(),
        timeMax:  weekEnd.toISOString(),
        timeZone: TZ,
        items:    drivers.map((d) => ({ id: d.calendarId })),
      },
    });

    const [workStartH] = config.driver.workStart.split(':').map(Number);
    const [workEndH]   = config.driver.workEnd.split(':').map(Number);

    const driverBusy = drivers.map((d) => {
      const raw = freeBusyResponse.data?.calendars?.[d.calendarId]?.busy ?? [];
      return raw.map((b) => ({ start: dayjs(b.start).tz(TZ), end: dayjs(b.end).tz(TZ) }));
    });

    const now  = nowInTz();
    const days = [];

    for (let i = 0; i < 7; i++) {
      const cur    = monday.add(i, 'day');
      const dayStr = cur.format('YYYY-MM-DD');
      const isPast = cur.isBefore(now, 'day');

      let hasSlot = false;
      if (!isPast) {
        for (const busyPeriods of driverBusy) {
          if (hasSlot) break;
          for (let h = workStartH; h < workEndH; h++) {
            const slotStart = dayjs.tz(dayStr, TZ).hour(h).minute(0).second(0).millisecond(0);
            const slotEnd   = slotStart.add(1, 'hour');
            const isBusy    = busyPeriods.some(
              (b) => b.start.isBefore(slotEnd) && b.end.isAfter(slotStart)
            );
            if (!isBusy) { hasSlot = true; break; }
          }
        }
      }

      days.push({ date: cur, dayNum: cur.date(), monthShort: cur.format('MMM'), isPast, hasSlot });
    }

    const startLabel = monday.format('D MMM');
    const endLabel   = monday.add(6, 'day').format('D MMM YYYY');

    return { success: true, days, weekLabel: `${startLabel} – ${endLabel}` };

  } catch (err) {
    console.error('[calendarService] getWeekAvailabilityGrid error:', err.message);
    return { success: false, error: 'Could not fetch weekly availability. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. Multi-driver hourly availability grid (for /available <date> table display)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * getMultiDriverHourlyGrid()
 * ───────────────────────────────────────────────────────────────────────────
 * Returns an hour-by-hour availability grid across all configured drivers.
 * One FreeBusy API call fetches data for all driver calendars simultaneously.
 *
 * @param {dayjs.Dayjs} date
 * @returns {Promise<{ success: boolean, dateDisplay: string, grid: GridRow[], drivers: Driver[], error?: string }>}
 *
 * @typedef {{ label: string, slotStartISO: string, slotEndISO: string, availability: boolean[] }} GridRow
 */
const getMultiDriverHourlyGrid = async (date) => {
  try {
    const [workStartH] = config.driver.workStart.split(':').map(Number);
    const [workEndH]   = config.driver.workEnd.split(':').map(Number);

    const dateStr     = dayjs.isDayjs(date) ? date.format('YYYY-MM-DD') : String(date);
    const windowStart = dayjs.tz(dateStr, TZ).hour(workStartH).minute(0).second(0).millisecond(0);
    const windowEnd   = dayjs.tz(dateStr, TZ).hour(workEndH).minute(0).second(0).millisecond(0);

    const drivers = config.drivers;
    if (!drivers.length) {
      return { success: false, error: 'No drivers are configured.' };
    }

    // Fetch seat capacity for all drivers
    const driverSeats = await Promise.all(drivers.map(d => getDriverSeats(d.id)));

    // Fetch ALL calendar events (not just bookingRef-tagged ones) so that manual
    // blocks and legacy events are counted — prevents false "available" display.
    const eventsByDriver = await Promise.all(
      drivers.map(async d => {
        try {
          const res = await calendar.events.list({
            calendarId:   d.calendarId,
            timeMin:      windowStart.toISOString(),
            timeMax:      windowEnd.toISOString(),
            singleEvents: true,
            showDeleted:  false,
            maxResults:   200,
          });
          return res.data?.items ?? [];
        } catch {
          return [];
        }
      })
    );

    const grid = [];
    for (let h = workStartH; h < workEndH; h++) {
      const slotStart = dayjs.tz(dateStr, TZ).hour(h).minute(0).second(0).millisecond(0);
      const slotEnd   = slotStart.add(1, 'hour');
      const hStr      = String(h).padStart(2, '0');
      const hEndStr   = String(h + 1).padStart(2, '0');
      const label     = `${hStr}:00–${hEndStr}:00`; // en-dash

      // availability[i] = true if driver i has at least one seat free
      const availability = drivers.map((_, i) => {
        const taken = eventsByDriver[i].filter(e => {
          const es = dayjs(e.start?.dateTime ?? e.start?.date);
          const ee = dayjs(e.end?.dateTime   ?? e.end?.date);
          return es.isBefore(slotEnd) && ee.isAfter(slotStart);
        }).length;
        return taken < driverSeats[i];
      });

      // seatsLeft[i] = remaining seats for driver i this hour
      const seatsLeft = drivers.map((_, i) => {
        const taken = eventsByDriver[i].filter(e => {
          const es = dayjs(e.start?.dateTime ?? e.start?.date);
          const ee = dayjs(e.end?.dateTime   ?? e.end?.date);
          return es.isBefore(slotEnd) && ee.isAfter(slotStart);
        }).length;
        return Math.max(0, driverSeats[i] - taken);
      });

      grid.push({
        label,
        slotStartISO: slotStart.toISOString(),
        slotEndISO:   slotEnd.toISOString(),
        availability,
        seatsLeft,
      });
    }

    return {
      success:     true,
      dateDisplay: formatDate(windowStart),
      grid,
      drivers:     drivers.map((d, i) => ({ ...d, totalSeats: driverSeats[i] })),
    };
  } catch (err) {
    console.error('[calendarService] getMultiDriverHourlyGrid error:', err.message);
    return { success: false, error: 'Could not fetch availability. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 3. Count bookings in a slot + seat assignment helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns all booking events that overlap with the given time window.
 * Used for seat-counting instead of FreeBusy.
 */
const getBookingsInSlot = async (calId, startISO, endISO) => {
  try {
    const response = await calendar.events.list({
      calendarId:   calId,
      timeMin:      startISO,
      timeMax:      endISO,
      singleEvents: true,
      showDeleted:  false,
      maxResults:   50,
    });
    return (response.data?.items ?? [])
      .filter(e => e.extendedProperties?.private?.bookingRef);
  } catch (err) {
    console.error('[calendarService] getBookingsInSlot failed:', err.message);
    return [];
  }
};

/**
 * Gets the total seat capacity for a driver (from DB profile, default 4).
 */
const getDriverSeats = async (driverId) => {
  if (!driverId) return 4;
  const profile = await getDriverProfile(driverId);
  return profile?.totalSeats ?? 4;
};

const isSlotAvailable = async (startISO, endISO, calId = defaultCalendarId, driverId = null) => {
  try {
    const [events, totalSeats] = await Promise.all([
      getBookingsInSlot(calId, startISO, endISO),
      getDriverSeats(driverId),
    ]);
    return { available: events.length < totalSeats, takenCount: events.length, totalSeats };
  } catch (err) {
    console.error('[calendarService] isSlotAvailable check failed:', err.message);
    return { available: false, error: 'Could not verify slot availability.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 4. Find first available driver for a given time block (multi-driver)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * findAvailableDriver()
 * ───────────────────────────────────────────────────────────────────────────
 * Checks all configured drivers with a single FreeBusy call and returns the
 * first driver whose calendar is fully free for the requested window.
 *
 * Driver 1 is always checked before Driver 2 (priority order).
 *
 * @param {string} startISO
 * @param {string} endISO
 * @returns {Promise<Driver|null>}  Driver object from config.drivers, or null if all busy.
 */
const findAvailableDriver = async (startISO, endISO) => {
  const drivers = await getAvailableDrivers(startISO, endISO);
  if (!drivers.length) return null;
  // pick randomly among available drivers so neither is always first
  return drivers[Math.floor(Math.random() * drivers.length)];
};

/**
 * Returns all drivers that are free for the given window, in priority order.
 * @returns {Promise<Driver[]>}
 */
const getAvailableDrivers = async (startISO, endISO) => {
  try {
    const drivers = config.drivers;
    if (!drivers.length) return [];

    const checks = await Promise.all(
      drivers.map(async (d) => {
        const { available } = await isSlotAvailable(startISO, endISO, d.calendarId, d.id);
        return available ? d : null;
      })
    );
    return checks.filter(Boolean);
  } catch (err) {
    console.error('[calendarService] getAvailableDrivers error:', err.message);
    return [];
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 5. Create a booking
// ─────────────────────────────────────────────────────────────────────────────

/**
 * createBooking()
 *
 * @param {object} params
 * @param {string} params.startISO
 * @param {string} params.endISO
 * @param {string} params.customerPhone
 * @param {string} [params.customerName]
 * @param {string} [params.calendarId]   - Specific calendar to create the event in (defaults to Driver 1)
 * @param {number} [params.driverId]     - Driver id to store in the event
 * @param {string} [params.driverName]   - Driver name to store in the event
 */
const createBooking = async ({
  startISO,
  endISO,
  customerEmail = null,
  customerPhone = null,
  customerName  = 'Customer',
  calendarId:   targetCalId = defaultCalendarId,
  driverId      = null,
  driverName    = null,
  platform      = 'google-chat',
  fromAddress   = null,
  toAddress     = null,
}) => {
  const now     = nowInTz();
  const startDt = dayjs(startISO).tz(TZ);
  if (startDt.isSameOrBefore(now)) {
    return { success: false, error: `⚠️ That time slot is in the past. Please choose a future date and time.` };
  }

  const { available, takenCount, totalSeats, error: availError } =
    await isSlotAvailable(startISO, endISO, targetCalId, driverId);
  if (availError) return { success: false, error: availError };
  if (!available) {
    return {
      success: false,
      error: `⚠️ All ${totalSeats} seats are taken for that slot. Please choose a different time.`,
    };
  }

  // Assign the next available seat number
  const takenSeats = await getBookingsInSlot(targetCalId, startISO, endISO);
  const usedSeats  = new Set(takenSeats.map(e => Number(e.extendedProperties?.private?.seatNumber)).filter(Boolean));
  let seatNumber   = 1;
  while (usedSeats.has(seatNumber)) seatNumber++;

  const bookingRef = generateBookingRef();

  const eventPayload = {
    summary: `🚗 Cab Booking ${bookingRef} — ${customerName} (Seat ${seatNumber})`,
    description: [
      `Booking Reference: ${bookingRef}`,
      `Customer: ${customerName}`,
      `Seat: ${seatNumber} of ${totalSeats}`,
      customerPhone ? `Phone: ${customerPhone}` : null,
      customerEmail ? `Email: ${customerEmail}` : null,
      driverName    ? `Driver: ${driverName}`   : null,
      fromAddress   ? `From: ${fromAddress}`    : null,
      toAddress     ? `To: ${toAddress}`        : null,
      ``,
      JSON.stringify({ bookingRef, customerEmail, customerPhone, customerName, driverId, driverName, platform, seatNumber, totalSeats, fromAddress, toAddress, bookedAt: new Date().toISOString() }, null, 2),
    ].filter(l => l !== null).join('\n'),
    start: { dateTime: startISO, timeZone: TZ },
    end:   { dateTime: endISO,   timeZone: TZ },
    extendedProperties: {
      private: {
        bookingRef,
        ...(customerEmail && { customerEmail }),
        ...(customerPhone && { customerPhone }),
        customerName,
        ...(driverId     !== null && { driverId:   String(driverId) }),
        ...(driverName   !== null && { driverName }),
        ...(fromAddress  !== null && { fromAddress }),
        ...(toAddress    !== null && { toAddress }),
        calendarId:  targetCalId,
        platform,
        seatNumber:  String(seatNumber),
        totalSeats:  String(totalSeats),
      },
    },
    reminders: {
      useDefault: false,
      overrides:  [{ method: 'popup', minutes: 60 }, { method: 'popup', minutes: 10 }],
    },
    colorId: '9',
  };

  try {
    const response = await calendar.events.insert({
      calendarId:  targetCalId,
      requestBody: eventPayload,
    });
    const createdEvent = response.data;
    const booking      = eventToBooking(createdEvent, targetCalId);

    if (!booking) {
      return { success: false, error: 'Booking was created but could not be read back. Check Google Calendar.' };
    }

    console.log(`[calendarService] ✅ Booking created: ${bookingRef} for ${customerPhone} (driver: ${driverName ?? 'unset'})`);
    return { success: true, booking };

  } catch (err) {
    console.error('[calendarService] Event creation failed:', err.message);
    const status = err?.response?.status;
    if (status === 403) return { success: false, error: 'Calendar permission error. Please contact support.' };
    if (status === 409) return { success: false, error: 'Booking conflict detected. Please choose another slot.' };
    return { success: false, error: 'Failed to create booking. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 6. Cancel a booking
// ─────────────────────────────────────────────────────────────────────────────

const cancelBooking = async ({ bookingRef, customerPhone }) => {
  const { booking, error: findError } = await getBookingByRef(bookingRef);
  if (findError) return { success: false, error: findError };
  if (!booking)  return { success: false, error: `No booking found with reference *${bookingRef}*.` };

  const norm = (p) => {
    if (!p) return '';
    if (p.includes('@')) return p.toLowerCase().trim();
    return p.replace(/\D/g, '');
  };
  const senderNorm  = norm(customerPhone); // param is the sender's email
  const emailMatch  = booking.customerEmail && norm(booking.customerEmail) === senderNorm;
  const phoneMatch  = booking.customerPhone && norm(booking.customerPhone) === senderNorm;
  if (!emailMatch && !phoneMatch) {
    return {
      success: false,
      error:   `❌ You can only cancel your own bookings.\n${bookingRef} belongs to a different customer.`,
    };
  }

  const now       = nowInTz();
  const slotStart = dayjs(booking.startISO).tz(TZ);
  if (slotStart.isSameOrBefore(now)) {
    return { success: false, error: `⚠️ You cannot cancel *${bookingRef}* because it has already started or passed.` };
  }

  const targetCalId = booking.calendarId ?? defaultCalendarId;

  try {
    await calendar.events.delete({ calendarId: targetCalId, eventId: booking.calEventId });
    console.log(`[calendarService] 🗑️  Booking cancelled: ${bookingRef} by ${customerPhone}`);
    return { success: true, booking };

  } catch (err) {
    if (err?.response?.status === 410) return { success: true, booking };
    console.error('[calendarService] Event deletion failed:', err.message);
    return { success: false, error: 'Failed to cancel booking. Please try again.' };
  }
};

// Admin cancel — no ownership check, no past-date guard
const adminCancelBooking = async (bookingRef) => {
  const { booking, error: findError } = await getBookingByRef(bookingRef);
  if (findError) return { success: false, error: findError };
  if (!booking)  return { success: false, error: `No booking found with reference ${bookingRef}.` };

  const targetCalId = booking.calendarId ?? defaultCalendarId;
  try {
    await calendar.events.delete({ calendarId: targetCalId, eventId: booking.calEventId });
    console.log(`[calendarService] 🗑️  Admin cancelled: ${bookingRef}`);
    return { success: true, booking };
  } catch (err) {
    if (err?.response?.status === 410) return { success: true, booking }; // already deleted
    console.error('[calendarService] adminCancelBooking failed:', err.message);
    return { success: false, error: 'Failed to cancel booking.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 7. Get a single booking by reference — searches all driver calendars
// ─────────────────────────────────────────────────────────────────────────────

const getBookingByRef = async (bookingRef) => {
  try {
    const calIds = allCalendarIds();

    for (const calId of calIds) {
      const match = await searchCalendarForRef(bookingRef, calId);
      if (match) {
        console.log(`[calendarService] getBookingByRef "${bookingRef}" found in calendar ${calId}`);
        return { booking: eventToBooking(match, calId) };
      }
    }

    return { booking: null };
  } catch (err) {
    console.error('[calendarService] getBookingByRef failed:', err.message);
    return { error: 'Could not retrieve booking details. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 8. List bookings for a customer phone — searches all driver calendars
// ─────────────────────────────────────────────────────────────────────────────

const getBookingsByPhone = async (customerPhone, includePast = false) => {
  try {
    const timeMin = includePast
      ? dayjs().tz(TZ).subtract(30, 'day').toISOString()
      : nowInTz().toISOString();

    const norm = (p) => {
      if (!p) return '';
      if (p.includes('@')) return p.toLowerCase().trim();
      return p.replace(/\D/g, '');
    };
    const normIdentity = norm(customerPhone); // param is sender email

    const allBookings = [];
    const calIds      = allCalendarIds();

    for (const calId of calIds) {
      try {
        const response = await calendar.events.list({
          calendarId:   calId,
          timeMin,
          singleEvents: true,
          orderBy:      'startTime',
          maxResults:   100,
          showDeleted:  false,
        });

        const events = response.data?.items ?? [];
        const filtered = events
          .filter((e) => {
            const p = e.extendedProperties?.private ?? {};
            // New bookings: match via customerEmail
            // Old bookings: email was stored in customerPhone
            return norm(p.customerEmail) === normIdentity ||
                   (p.customerPhone?.includes('@') && norm(p.customerPhone) === normIdentity);
          })
          .map((e) => eventToBooking(e, calId))
          .filter(Boolean);

        allBookings.push(...filtered);
      } catch (err) {
        console.error(`[calendarService] getBookingsByPhone failed for cal ${calId}:`, err.message);
      }
    }

    // Deduplicate and sort
    const seen   = new Set();
    const unique = allBookings
      .filter((b) => { if (seen.has(b.calEventId)) return false; seen.add(b.calEventId); return true; })
      .sort((a, b) => new Date(a.startISO) - new Date(b.startISO));

    return { success: true, bookings: unique };

  } catch (err) {
    console.error('[calendarService] getBookingsByPhone failed:', err.message);
    return { success: false, error: 'Could not retrieve your bookings. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 9. Get ALL bookings (admin) — all driver calendars
// ─────────────────────────────────────────────────────────────────────────────

const getAllBookings = async (timeMin, timeMax) => {
  try {
    const resolvedTimeMin = timeMin ?? nowInTz().toISOString();
    const resolvedTimeMax = timeMax ?? dayjs().tz(TZ).add(90, 'day').toISOString();

    const allBookings = [];
    const calIds      = allCalendarIds();

    for (const calId of calIds) {
      try {
        const response = await calendar.events.list({
          calendarId:   calId,
          timeMin:      resolvedTimeMin,
          timeMax:      resolvedTimeMax,
          singleEvents: true,
          orderBy:      'startTime',
          maxResults:   250,
          showDeleted:  false,
        });

        const events = response.data?.items ?? [];
        const bookings = events
          .filter((e) => e.extendedProperties?.private?.bookingRef)
          .map((e) => eventToBooking(e, calId))
          .filter(Boolean);

        allBookings.push(...bookings);
      } catch (err) {
        console.error(`[calendarService] getAllBookings failed for cal ${calId}:`, err.message);
      }
    }

    const seen   = new Set();
    const unique = allBookings
      .filter((b) => { if (seen.has(b.calEventId)) return false; seen.add(b.calEventId); return true; })
      .sort((a, b) => new Date(a.startISO) - new Date(b.startISO));

    return { success: true, bookings: unique };

  } catch (err) {
    console.error('[calendarService] getAllBookings failed:', err.message);
    return { success: false, error: 'Could not retrieve bookings. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 10. Cancel ALL upcoming bookings for a customer — all driver calendars
// ─────────────────────────────────────────────────────────────────────────────

const cancelAllBookings = async (customerPhone) => {
  try {
    const { success, bookings, error } = await getBookingsByPhone(customerPhone, false);
    if (!success) return { success: false, error };
    if (!bookings.length) return { success: true, cancelled: 0 };

    let cancelled = 0;
    for (const booking of bookings) {
      const targetCalId = booking.calendarId ?? defaultCalendarId;
      try {
        await calendar.events.delete({ calendarId: targetCalId, eventId: booking.calEventId });
        cancelled++;
      } catch (err) {
        if (err?.response?.status !== 410) {
          console.error(`[calendarService] Failed to delete ${booking.bookingRef}:`, err.message);
        } else {
          cancelled++;
        }
      }
    }

    console.log(`[calendarService] 🗑️  Cancelled ${cancelled} bookings for ${customerPhone}`);
    return { success: true, cancelled };

  } catch (err) {
    console.error('[calendarService] cancelAllBookings failed:', err.message);
    return { success: false, error: 'Failed to cancel all bookings. Please try again.' };
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// 11. Get driver's own bookings (for /myslots)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * getDriverBookings()
 * ───────────────────────────────────────────────────────────────────────────
 * Returns all bookings in a specific driver's calendar within a time window.
 * Used by the /myslots driver command.
 *
 * @param {string} calId      - The driver's Google Calendar ID
 * @param {string} startISO   - Window start (ISO 8601)
 * @param {string} endISO     - Window end (ISO 8601)
 * @returns {Promise<Booking[]>}
 */
const getDriverBookings = async (calId, startISO, endISO) => {
  try {
    const response = await calendar.events.list({
      calendarId:   calId,
      timeMin:      startISO,
      timeMax:      endISO,
      singleEvents: true,
      orderBy:      'startTime',
      maxResults:   50,
      showDeleted:  false,
    });

    const events = response.data?.items ?? [];
    return events
      .filter((e) => e.extendedProperties?.private?.bookingRef)
      .map((e) => eventToBooking(e, calId))
      .filter(Boolean);

  } catch (err) {
    console.error('[calendarService] getDriverBookings failed:', err.message);
    return [];
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Update booking metadata (name, phone, email, platform) in-place
// ─────────────────────────────────────────────────────────────────────────────
const updateBooking = async (bookingRef, updates) => {
  try {
    const calIds = allCalendarIds();
    let foundEvent = null;
    let foundCalId = null;

    for (const calId of calIds) {
      const match = await searchCalendarForRef(bookingRef, calId);
      if (match) { foundEvent = match; foundCalId = calId; break; }
    }

    if (!foundEvent) return { success: false, error: `No booking found with reference ${bookingRef}` };

    const existing = extractBookingMeta(foundEvent);
    if (!existing) return { success: false, error: 'Could not read existing booking metadata.' };

    const merged = {
      customerName:  updates.customerName  ?? existing.customerName,
      customerEmail: updates.customerEmail ?? existing.customerEmail,
      customerPhone: updates.customerPhone ?? existing.customerPhone,
      platform:      updates.platform      ?? existing.platform,
      driverId:      existing.driverId,
      driverName:    existing.driverName,
    };

    const patch = {
      summary: `🚗 Cab Booking ${bookingRef} — ${merged.customerName}`,
      description: [
        `Booking Reference: ${bookingRef}`,
        `Customer: ${merged.customerName}`,
        merged.customerPhone ? `Phone: ${merged.customerPhone}` : null,
        merged.customerEmail ? `Email: ${merged.customerEmail}` : null,
        merged.driverName    ? `Driver: ${merged.driverName}`   : null,
        ``,
        JSON.stringify({ bookingRef, ...merged, bookedAt: foundEvent.extendedProperties?.private?.bookedAt ?? new Date().toISOString() }, null, 2),
      ].filter(l => l !== null).join('\n'),
      extendedProperties: {
        private: {
          ...foundEvent.extendedProperties?.private,
          customerName:  merged.customerName,
          customerEmail: merged.customerEmail ?? undefined,
          customerPhone: merged.customerPhone ?? undefined,
          platform:      merged.platform,
        },
      },
    };

    const response = await calendar.events.patch({
      calendarId:  foundCalId,
      eventId:     foundEvent.id,
      requestBody: patch,
      sendUpdates: 'all',
    });

    const booking = eventToBooking(response.data, foundCalId);
    console.log(`[calendarService] ✅ Booking updated: ${bookingRef}`);
    return { success: true, booking };
  } catch (err) {
    console.error('[calendarService] updateBooking failed:', err.message);
    return { success: false, error: 'Failed to update booking. Please try again.' };
  }
};

export {
  getAvailableSlots,
  getMonthAvailabilityGrid,
  getWeekAvailabilityGrid,
  getMultiDriverHourlyGrid,
  findAvailableDriver,
  getAvailableDrivers,
  isSlotAvailable,
  createBooking,
  updateBooking,
  cancelBooking,
  adminCancelBooking,
  cancelAllBookings,
  getBookingByRef,
  getBookingsByPhone,
  getAllBookings,
  getDriverBookings,
};
