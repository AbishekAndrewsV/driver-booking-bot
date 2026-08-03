/**
 * UserService — user profile and phone number management.
 *
 * Platform-agnostic: caller supplies any platform-independent user ID.
 * WhatsApp users arrive with a phone number already; Google Chat users
 * register one explicitly via /phnum.
 */

import { upsertUserPhone, getUserPhone } from '../../models/userPhone.model.js';

/**
 * Validates and persists a phone number for a user.
 * @param {string} userId
 * @param {string} rawPhoneNumber  — may contain spaces/dashes (e.g. "+91 98765 43210")
 */
const registerPhone = async (userId, rawPhoneNumber) => {
  const cleaned = rawPhoneNumber.replace(/[\s\-]/g, '');

  if (!/^\+?\d{7,15}$/.test(cleaned)) {
    return { type: 'ERROR', message: 'Invalid phone number format. Use: /phnum +91 9876543210' };
  }

  const ok = await upsertUserPhone(userId, cleaned);
  if (!ok) return { type: 'ERROR', message: 'Could not save your phone number. Please try again.' };

  return { type: 'PHONE_REGISTERED', phoneNumber: cleaned };
};

/**
 * Retrieves the registered phone number for a user.
 * @param {string} userId
 * @returns {Promise<{ phoneNumber: string } | null>}
 */
const getPhone = async (userId) => {
  return getUserPhone(userId);
};

const UserService = { registerPhone, getPhone };
export default UserService;
