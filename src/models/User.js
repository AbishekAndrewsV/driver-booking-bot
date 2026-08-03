/**
 * Common User model used across all platforms.
 *
 * Every platform adapter must construct a User before calling any service
 * or command handler. The booking engine never sees platform-specific identity
 * objects — only this.
 *
 * id          — stable platform identity (Google email, Teams AAD object ID, phone number)
 * email       — email address if known (null for WhatsApp-only users)
 * phone       — phone number if known (null for Chat-only users)
 * displayName — human-readable name shown in booking confirmations
 * platform    — 'google-chat' | 'teams' | 'whatsapp' | 'rest'
 * role        — 'customer' | 'driver' | 'admin'
 */

/**
 * @typedef {Object} User
 * @property {string}      id
 * @property {string|null} email
 * @property {string|null} phone
 * @property {string}      displayName
 * @property {string}      platform
 * @property {string}      role
 */

/**
 * @param {{ id: string, email?: string|null, phone?: string|null, displayName?: string, platform: string, role?: string }} params
 * @returns {User}
 */
export const createUser = ({
  id,
  email       = null,
  phone       = null,
  displayName = 'User',
  platform,
  role        = 'customer',
}) => Object.freeze({ id, email, phone, displayName, platform, role });
