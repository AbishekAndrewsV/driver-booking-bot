import { z } from 'zod';
import {
  getAvailableSlots,
  getMultiDriverHourlyGrid,
  createBooking,
  updateBooking,
  cancelBooking,
  adminCancelBooking,
  getBookingByRef,
  getBookingsByPhone,
  getAllBookings,
  getAvailableDrivers,
} from '../services/calendarService.js';
import config from '../config/env.js';
import { parseDate } from '../utils/dateParser.js';
import dayjs from 'dayjs';

const bookingRefSchema = z
  .string()
  .regex(/^BK-[0-9a-f]{8}$/i, 'Invalid booking reference format. Expected: BK-xxxxxxxx');

const listQuerySchema = z.object({
  phone:       z.string().min(7).optional(),
  includePast: z.string().optional().transform((v) => v === 'true'),
});

const availabilityBodySchema = z.object({
  date: z.string().min(1, 'date is required'),
});

const createBookingBodySchema = z.object({
  startISO:      z.string().datetime({ message: 'startISO must be a valid ISO 8601 datetime' }),
  endISO:        z.string().datetime({ message: 'endISO must be a valid ISO 8601 datetime' }),
  customerEmail: z.string().email().optional(),
  customerPhone: z
    .string()
    .regex(/^\+?[\d\s\-()]+$/, 'customerPhone must be a valid phone number')
    .optional(),
  customerName:  z.string().min(1, 'customerName is required').max(100),
  driverId:      z.number().int().min(1).optional().nullable(),
  fromAddress:   z.string().max(300).optional().nullable(),
  toAddress:     z.string().max(300).optional().nullable(),
}).refine(
  (d) => d.customerEmail || d.customerPhone,
  { message: 'Either customerEmail or customerPhone is required' }
);

const adminCancelSchema = z.object({
  customerPhone: z.string().min(7).optional(),
});

const ok   = (res, data, status = 200) => res.status(status).json({ success: true,  data });
const fail = (res, error, status = 400) => res.status(status).json({ success: false, error });
const formatZodErrors = (zodError) =>
  zodError.issues.map((i) => `${i.path.join('.')}: ${i.message}`);

const listAllBookings = async (req, res) => {
  const includePast = req.query.includePast === 'true';
  const emailFilter = req.query.email?.toLowerCase() ?? null;
  const nameFilter  = req.query.name?.toLowerCase()  ?? null;

  const timeMin = includePast
    ? dayjs().subtract(180, 'day').toISOString()
    : dayjs().subtract(7, 'day').toISOString();
  const timeMax = dayjs().add(90, 'day').toISOString();

  const result = await getAllBookings(timeMin, timeMax);
  if (!result.success) return fail(res, result.error, 502);

  let bookings = result.bookings;
  if (emailFilter) bookings = bookings.filter(b => b.customerEmail?.toLowerCase() === emailFilter);
  if (nameFilter)  bookings = bookings.filter(b => b.customerName?.toLowerCase()  === nameFilter);

  return ok(res, { count: bookings.length, bookings });
};

const listBookings = async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) return fail(res, formatZodErrors(parsed.error));

  const { phone, includePast } = parsed.data;

  if (phone) {
    const result = await getBookingsByPhone(phone, includePast);
    if (!result.success) return fail(res, result.error, 502);
    return ok(res, { phone, includePast, count: result.bookings.length, bookings: result.bookings });
  }

  const timeMin = includePast
    ? dayjs().subtract(30, 'day').toISOString()
    : dayjs().subtract(7, 'day').toISOString();
  const timeMax = dayjs().add(90, 'day').toISOString();

  const result = await getAllBookings(timeMin, timeMax);
  if (!result.success) return fail(res, result.error, 502);
  return ok(res, { count: result.bookings.length, bookings: result.bookings });
};

const getBooking = async (req, res) => {
  const parsed = bookingRefSchema.safeParse(req.params.ref);
  if (!parsed.success) return fail(res, parsed.error.issues[0].message);

  const bookingRef = parsed.data.toUpperCase();
  const { booking, error } = await getBookingByRef(bookingRef);

  if (error)    return fail(res, error, 502);
  if (!booking) return fail(res, `No booking found with reference ${bookingRef}`, 404);
  return ok(res, { booking });
};

const deleteBooking = async (req, res) => {
  const refParsed = bookingRefSchema.safeParse(req.params.ref);
  if (!refParsed.success) return fail(res, refParsed.error.issues[0].message);

  const bookingRef = refParsed.data.toUpperCase();

  const result = await adminCancelBooking(bookingRef);

  if (!result.success) return fail(res, result.error, result.error.includes('No booking') ? 404 : 502);
  return ok(res, { message: `Booking ${bookingRef} has been cancelled`, booking: result.booking });
};

const checkAvailability = async (req, res) => {
  const bodyParsed = availabilityBodySchema.safeParse(req.body);
  if (!bodyParsed.success) return fail(res, formatZodErrors(bodyParsed.error));

  const parsedDate = parseDate(bodyParsed.data.date);
  if (!parsedDate.isValid) return fail(res, parsedDate.error);

  const availability = await getAvailableSlots(parsedDate.date);
  if (!availability.success) return fail(res, availability.error, 502);

  return ok(res, {
    date:        parsedDate.dateStr,
    dateDisplay: availability.dateDisplay,
    hasSlots:    availability.hasSlots,
    slotCount:   availability.hourSlots.length,
    slots:       availability.slots,
    hourSlots:   availability.hourSlots,
  });
};

const updateBookingAdmin = async (req, res) => {
  const refParsed = bookingRefSchema.safeParse(req.params.ref);
  if (!refParsed.success) return fail(res, refParsed.error.issues[0].message);

  const bodySchema = z.object({
    customerName:  z.string().min(1).max(100).optional(),
    customerEmail: z.string().email().optional().nullable(),
    customerPhone: z.string().regex(/^\+?[\d\s\-()]+$/).optional().nullable(),
    platform:      z.enum(['google-chat', 'teams', 'whatsapp', 'telegram', 'rest']).optional(),
  }).refine(d => Object.keys(d).length > 0, { message: 'At least one field required' });

  const bodyParsed = bodySchema.safeParse(req.body);
  if (!bodyParsed.success) return fail(res, formatZodErrors(bodyParsed.error));

  const result = await updateBooking(refParsed.data.toUpperCase(), bodyParsed.data);
  if (!result.success) return fail(res, result.error);
  return ok(res, { booking: result.booking });
};

const createBookingAdmin = async (req, res) => {
  const bodyParsed = createBookingBodySchema.safeParse(req.body);
  if (!bodyParsed.success) return fail(res, formatZodErrors(bodyParsed.error));

  const { startISO, endISO, customerEmail, customerPhone, customerName, driverId, fromAddress, toAddress } = bodyParsed.data;

  if (new Date(endISO) <= new Date(startISO)) return fail(res, 'endISO must be after startISO');
  if (new Date(startISO) <= new Date())        return fail(res, 'startISO must be in the future');

  const available = await getAvailableDrivers(startISO, endISO);

  let driver;
  if (driverId) {
    const requested = config.drivers.find(d => d.id === driverId);
    if (!requested) return fail(res, `Driver ${driverId} is not configured.`);
    const isFree = available.some(d => d.id === driverId);
    if (!isFree) {
      const others = available.filter(d => d.id !== driverId).map(d => d.name).join(', ');
      return fail(res, `${requested.name} is busy for that slot.${others ? ` Available: ${others}.` : ' No drivers available.'}`);
    }
    driver = requested;
  } else {
    driver = available[0];
    if (!driver) return fail(res, 'No driver available for that slot.');
  }

  const result = await createBooking({
    startISO, endISO, customerEmail, customerPhone, customerName,
    calendarId: driver.calendarId, driverId: driver.id, driverName: driver.name,
    platform: 'rest', fromAddress: fromAddress ?? null, toAddress: toAddress ?? null,
  });
  if (!result.success) return fail(res, result.error);
  return ok(res, { booking: result.booking }, 201);
};

const driverAvailability = async (req, res) => {
  const date = req.query.date ?? dayjs().format('YYYY-MM-DD');
  const result = await getMultiDriverHourlyGrid(date);
  if (!result.success) return fail(res, result.error, 502);
  return ok(res, { dateDisplay: result.dateDisplay, grid: result.grid, drivers: result.drivers });
};

const weeklyDriverAvailability = async (req, res) => {
  const weekStart = req.query.weekStart ?? dayjs().startOf('isoWeek').format('YYYY-MM-DD');
  const days = Array.from({ length: 7 }, (_, i) =>
    dayjs(weekStart).add(i, 'day').format('YYYY-MM-DD')
  );
  const results = await Promise.all(days.map(d => getMultiDriverHourlyGrid(d)));
  const failed  = results.find(r => !r.success);
  if (failed) return fail(res, failed.error, 502);
  return ok(res, {
    drivers: results[0].drivers,
    days: results.map((r, i) => ({ date: days[i], dateDisplay: r.dateDisplay, grid: r.grid })),
  });
};

export {
  listAllBookings,
  listBookings,
  getBooking,
  deleteBooking,
  checkAvailability,
  driverAvailability,
  weeklyDriverAvailability,
  createBookingAdmin,
  updateBookingAdmin,
};