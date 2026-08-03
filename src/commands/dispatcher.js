/**
 * Command dispatcher — maps parsed intents to platform-agnostic handlers.
 *
 * This is the single routing table for the entire command system.
 * Every platform calls dispatch(parsed, user) and gets back a typed result
 * object that the platform formatter then converts to a message.
 *
 * Adding a new command:
 *   1. Add the INTENT constant to utils/messageParser.js
 *   2. Add the pattern to parseMessage() in utils/messageParser.js
 *   3. Implement the handler in src/commands/handlers.js
 *   4. Add the case here
 *   — Done. Works on all platforms immediately.
 */

import { INTENTS } from '../../utils/messageParser.js';
import * as handlers from './handlers.js';

/**
 * @param {{ intent: string, args: object }} parsed  — output of parseMessage()
 * @param {import('../models/User.js').User} user
 * @returns {Promise<{ type: string, [key: string]: any }>}
 */
export const dispatch = async (parsed, user) => {
  const { intent, args } = parsed;

  switch (intent) {
    case INTENTS.AVAILABILITY:      return handlers.availability(args);
    case INTENTS.AVAILABILITY_WEEK: return handlers.availabilityWeek(args);
    case INTENTS.AVAILABILITY_NEXT: return handlers.availabilityNext();
    case INTENTS.BOOK:              return handlers.book(args, user);
    case INTENTS.CANCEL:            return handlers.cancel(args, user);
    case INTENTS.CANCEL_ALL:        return handlers.cancelAll(args, user);
    case INTENTS.STATUS:            return handlers.status(args);
    case INTENTS.MY_BOOKINGS:       return handlers.myBookings(args, user);
    case INTENTS.UPCOMING:          return handlers.upcoming(args, user);
    case INTENTS.PHONE_NUMBER:      return handlers.phoneNumber(args, user);
    case INTENTS.LOGIN:             return handlers.login(args, user);
    case INTENTS.LOGOUT:            return handlers.logout(args, user);
    case INTENTS.DRIVER_LOGIN:      return handlers.driverLogin(args, user);
    case INTENTS.DRIVER_LOGOUT:     return handlers.driverLogout(args, user);
    case INTENTS.MY_SLOTS:          return handlers.mySlots(args, user);
    case INTENTS.HELP:              return handlers.help();
    default:                         return handlers.unknown(args);
  }
};
