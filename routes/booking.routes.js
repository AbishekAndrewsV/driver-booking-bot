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
  createBookingAdmin,
} from '../controllers/bookingController.js';

const router = Router();

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.post('/availability', wrap(checkAvailability));
router.get('/all',           wrap(listAllBookings));
router.get('/',              wrap(listBookings));
router.post('/',             wrap(createBookingAdmin));
router.get('/:ref',          wrap(getBooking));
router.delete('/:ref',       wrap(deleteBooking));

export default router;