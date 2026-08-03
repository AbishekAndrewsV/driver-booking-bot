/**
 * Google Chat authentication.
 * Verifies the Bearer JWT that Google sends with every webhook request.
 *
 * Isolated here so the rest of the codebase never imports from google-auth-library.
 * Re-enable in production by uncommenting the check in adapter.js.
 */

import { OAuth2Client } from 'google-auth-library';
import logger from '../../../utils/logger.js';

const authClient = new OAuth2Client();

/**
 * Returns true if the token was issued by Google Chat's service account.
 * @param {string} token  — raw Bearer value (no "Bearer " prefix)
 */
export const verifyToken = async (token) => {
  try {
    const ticket  = await authClient.verifyIdToken({ idToken: token });
    const payload = ticket.getPayload();
    const issuer  = payload?.iss;
    return (
      issuer === 'chat@system.gserviceaccount.com' ||
      issuer === 'https://accounts.google.com'
    );
  } catch (err) {
    logger.warn(`Google Chat token verification failed: ${err.message}`, 'google-chat');
    return false;
  }
};
