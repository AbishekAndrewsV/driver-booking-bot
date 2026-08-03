/**
 * WhatsApp platform adapter.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * PROVIDER OPTIONS
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * This adapter is provider-agnostic. Choose one and follow its setup:
 *
 * A) Meta WhatsApp Cloud API (recommended — free tier, official)
 *      npm install (no SDK needed — plain HTTPS webhook)
 *      Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 *      Webhook: POST /api/v1/platforms/whatsapp/messages
 *      Verify:  GET  /api/v1/platforms/whatsapp/messages
 *
 * B) Twilio WhatsApp
 *      npm install twilio
 *      Docs: https://www.twilio.com/docs/whatsapp
 *
 * C) 360dialog
 *      Similar to Meta Cloud API but through a BSP.
 *
 * D) Evolution API (self-hosted)
 *      npm install (plain HTTPS, no SDK)
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * AUTHENTICATION
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * For Meta Cloud API:
 *   - Inbound webhook: verify X-Hub-Signature-256 header
 *   - User identity: entry[0].changes[0].value.messages[0].from  (phone number)
 *
 * WhatsApp users are identified by phone number — no email available.
 * The User.id = normalized phone number (e.g. "919876543210")
 * The User.phone = same value
 * The booking engine handles phone-only identity correctly.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * .env keys to add:
 *   WHATSAPP_VERIFY_TOKEN=<your-webhook-verify-token>
 *   WHATSAPP_ACCESS_TOKEN=<your-cloud-api-access-token>
 *   WHATSAPP_PHONE_NUMBER_ID=<your-business-phone-number-id>
 * ══════════════════════════════════════════════════════════════════════════════
 */

import { createUser }                                    from '../../models/User.js';
import { dispatch }                                       from '../../commands/dispatcher.js';
import { format, formatUnsupportedType, formatWelcome }  from './formatter.js';
import { parseMessage }                                   from '../../../utils/messageParser.js';
import logger                                             from '../../../utils/logger.js';
import config                                             from '../../../config/env.js';

// Track phone numbers we've welcomed this session (resets on server restart)
const _welcomed = new Set();

// ── Webhook verification (GET) ────────────────────────────────────────────────

/**
 * Meta Cloud API requires a GET handler to verify the webhook endpoint.
 * Route: GET /api/v1/platforms/whatsapp/messages
 */
export const verifyWebhook = (req, res) => {
  const mode      = req.query['hub.mode'];
  const token     = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token && token === config.whatsapp.verifyToken) {
    logger.info('WhatsApp webhook verified', 'whatsapp');
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
};

// ── Inbound message handler (POST) ───────────────────────────────────────────

/**
 * Route: POST /api/v1/platforms/whatsapp/messages
 *
 * Replace the body with real Meta Cloud API parsing once configured.
 */
export const handleWhatsAppEvent = async (req, res) => {
  // Meta requires HTTP 200 immediately — processing happens after
  res.sendStatus(200);

  try {
    const entry   = req.body?.entry?.[0];
    const change  = entry?.changes?.[0];
    const value   = change?.value;

    // Ignore delivery status updates (read receipts, sent, delivered)
    if (value?.statuses?.length) return;

    const message = value?.messages?.[0];
    if (!message) return;

    const user = extractWhatsAppUser(message);
    logger.info(`WhatsApp ${message.type} from ${user.phone}`, 'whatsapp');

    // Send welcome message on first contact this session
    if (!_welcomed.has(user.id)) {
      _welcomed.add(user.id);
      if (message.type === 'text') {
        // Only welcome if they didn't already send a command
        const body = message.text?.body?.trim() ?? '';
        if (!body.startsWith('/')) {
          await sendWhatsAppReply(user.phone, formatWelcome());
          return;
        }
      }
    }

    // Non-text messages (image, audio, video, sticker, location, etc.)
    if (message.type !== 'text') {
      await sendWhatsAppReply(user.phone, formatUnsupportedType(message.type));
      return;
    }

    const parsed = parseMessage(message.text?.body ?? '');
    const result = await dispatch(parsed, user);
    const reply  = format(result);

    await sendWhatsAppReply(user.phone, reply);

  } catch (err) {
    logger.error('Error in WhatsApp adapter', 'whatsapp', {}, err);
  }
};

// ── User extraction ───────────────────────────────────────────────────────────

/**
 * Converts a Meta Cloud API message object into a platform-agnostic User.
 * Phone number is the only identity WhatsApp provides.
 *
 * @param {object} message  — entry.changes[0].value.messages[0]
 * @returns {import('../../models/User.js').User}
 */
export const extractWhatsAppUser = (message) => {
  const phone = message.from ?? 'unknown'; // e.g. "919876543210" (no +)
  return createUser({
    id:          phone,
    phone:       `+${phone}`,
    displayName: message.profile?.name ?? 'WhatsApp User',
    platform:    'whatsapp',
  });
};

// ── Outbound reply ────────────────────────────────────────────────────────────

/**
 * Sends a text reply via Meta Cloud API.
 * Uncomment and call from handleWhatsAppEvent once configured.
 *
 * @param {string} to      — recipient phone (e.g. "919876543210")
 * @param {string} text    — message body
 */
export const sendWhatsAppReply = async (to, text) => {
  const url = `https://graph.facebook.com/v21.0/${config.whatsapp.phoneNumberId}/messages`;

  try {
    const res = await fetch(url, {
      method:  'POST',
      headers: {
        'Authorization': `Bearer ${config.whatsapp.accessToken}`,
        'Content-Type':  'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { body: text },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      logger.error(`WhatsApp send failed to ${to}`, 'whatsapp', { status: res.status, error: data });
    } else {
      logger.info(`WhatsApp reply sent to ${to}`, 'whatsapp');
    }
  } catch (err) {
    logger.error(`WhatsApp send error to ${to}`, 'whatsapp', {}, err);
  }
};
