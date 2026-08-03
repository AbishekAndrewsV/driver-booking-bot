/**
 * Google Chat platform adapter.
 *
 * Responsibilities (and ONLY these):
 *   1. Verify the incoming request is genuinely from Google Chat
 *   2. Extract a platform-agnostic User from the Google Chat event payload
 *   3. Parse the message text into an intent
 *   4. Call the command dispatcher (which calls BookingService)
 *   5. Format the result object into Google Chat-specific reply text
 *   6. Return the correct JSON shape that Google Chat expects
 *
 * Nothing else. No business logic. No calendar API calls.
 */

import { verifyToken }    from './auth.js';
import { format }         from './formatter.js';
import { dispatch }       from '../../commands/dispatcher.js';
import { createUser }     from '../../models/User.js';
import { parseMessage }   from '../../../utils/messageParser.js';
import { buildHelpMenu }  from '../../../utils/messageParser.js';
import logger             from '../../../utils/logger.js';

// ── Google Chat response envelope ─────────────────────────────────────────────

const chatResponse = (text) => ({
  hostAppDataAction: {
    chatDataAction: {
      createMessageAction: {
        message: { text },
      },
    },
  },
});

// ── Extract a User from the Google Chat event payload ─────────────────────────

const extractUser = (event) => createUser({
  id:          event?.chat?.user?.email ?? 'unknown',
  email:       event?.chat?.user?.email ?? null,
  displayName: event?.chat?.user?.displayName ?? 'User',
  platform:    'google-chat',
});

// ── Main Express route handler ────────────────────────────────────────────────

/**
 * handleGoogleChatEvent — drop-in replacement for the old handleChatEvent.
 * Mount via: router.post('/', handleGoogleChatEvent)
 */
export const handleGoogleChatEvent = async (req, res) => {
  // ── Token verification (enable in production) ──
  // const token = (req.headers.authorization ?? '').replace('Bearer ', '').trim();
  // if (!(await verifyToken(token))) return res.status(401).json(chatResponse('Unauthorized'));

  try {
    const event = req.body;

    const eventType         = event?.type ?? 'MESSAGE';
    const appCommandPayload = event?.chat?.appCommandPayload;
    const messagePayload    = event?.chat?.messagePayload;
    const messageText       = appCommandPayload?.message?.text
      ?? messagePayload?.message?.text
      ?? event?.message?.text
      ?? '';

    const user = extractUser(event);

    logger.info(`Google Chat event: ${eventType} "${messageText}"`, 'google-chat', { userId: user.id });

    // ── Lifecycle events ──────────────────────────────────────────────────────

    if (eventType === 'ADDED_TO_SPACE') {
      const helpText = await buildHelpMenu();
      return res.status(200).json(chatResponse(`👋 Hi! I'm BookBot.\n\n${helpText}`));
    }

    if (eventType === 'REMOVED_FROM_SPACE') {
      return res.status(200).json({});
    }

    if (event?.authorizationEventObject && !appCommandPayload && !messagePayload) {
      const helpText = await buildHelpMenu();
      return res.status(200).json(chatResponse(`👋 Hi! I'm BookBot.\n\n${helpText}`));
    }

    if (!messageText) {
      return res.status(200).json(chatResponse('👋 Hi! Type /help to see available commands.'));
    }

    // ── Dispatch to command system ────────────────────────────────────────────

    const parsed = parseMessage(messageText.trim());
    const result = await dispatch(parsed, user);
    const reply  = format(result);

    return res.status(200).json(chatResponse(reply ?? '✅ Done.'));

  } catch (err) {
    logger.error('Unhandled error in Google Chat adapter', 'google-chat', {}, err);
    return res.status(200).json(chatResponse('❌ Something went wrong. Please try again.'));
  }
};
