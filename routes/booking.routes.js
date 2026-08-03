/**
 * routes/booking.routes.js
 * Mounted at: /api/v1/bookings
 */

import { Router } from 'express';
import {
  listBookings,
  listAllBookings,
  getBooking,
  deleteBooking,
  checkAvailability,
  driverAvailability,
  weeklyDriverAvailability,
  createBookingAdmin,
  updateBookingAdmin,
} from '../controllers/bookingController.js';

const router = Router();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.post('/availability',               wrap(checkAvailability));
router.get('/drivers-availability',        wrap(driverAvailability));
router.get('/weekly-driver-availability',  wrap(weeklyDriverAvailability));
router.get('/all',           wrap(listAllBookings));
router.get('/',              wrap(listBookings));
router.post('/',             wrap(createBookingAdmin));
router.get('/:ref',          wrap(getBooking));
router.patch('/:ref',        wrap(updateBookingAdmin));
router.delete('/:ref',       wrap(deleteBooking));

export default router;