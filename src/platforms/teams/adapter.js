/**
 * Microsoft Teams platform adapter.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * HOW TO WIRE THIS UP
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * 1. Install the Bot Framework SDK:
 *      npm install botbuilder
 *
 * 2. Register your bot in Azure Bot Service:
 *      https://dev.botframework.com/bots/new
 *      Note the App ID and App Password.
 *
 * 3. Add to .env:
 *      TEAMS_APP_ID=<your-azure-app-id>
 *      TEAMS_APP_PASSWORD=<your-azure-app-password>
 *
 * 4. Expose the messaging endpoint publicly (e.g. ngrok for dev):
 *      Endpoint URL: https://your-domain.com/api/v1/platforms/teams/messages
 *
 * 5. Uncomment the real Bot Framework code below and delete the placeholder.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * AUTHENTICATION
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Bot Framework validates the JWT on every inbound request automatically
 * when you use CloudAdapter. The user identity is:
 *   activity.from.aadObjectId  — Azure AD object ID (stable)
 *   activity.from.id           — internal Teams user ID (fallback)
 *   activity.from.name         — display name
 *
 * Teams does NOT send email in the activity by default.
 * To resolve the user's email: call Microsoft Graph API
 *   GET https://graph.microsoft.com/v1.0/users/{aadObjectId}
 * This requires the bot to have the User.Read.All Graph permission.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 */

import { createUser }   from '../../models/User.js';
import { dispatch }     from '../../commands/dispatcher.js';
import { format }       from './formatter.js';
import { parseMessage } from '../../../utils/messageParser.js';
import logger           from '../../../utils/logger.js';
import config           from '../../../config/env.js';

// ── Placeholder route handler ─────────────────────────────────────────────────

/**
 * Express route handler: POST /api/v1/platforms/teams/messages
 *
 * Replace the body with real Bot Framework CloudAdapter logic (see below).
 */
export const handleTeamsEvent = async (req, res) => {
  logger.info('Teams message received', 'teams', { body: req.body?.type });

  if (!config.teams?.appId) {
    logger.warn('Teams adapter not configured — set TEAMS_APP_ID in .env', 'teams');
    return res.status(200).json({ status: 'Teams not configured' });
  }

  // ══ Replace below with real Bot Framework code ══════════════════════════════
  //
  // import {
  //   CloudAdapter,
  //   ConfigurationBotFrameworkAuthentication,
  //   ActivityHandler,
  // } from 'botbuilder';
  //
  // const auth    = new ConfigurationBotFrameworkAuthentication({}, {
  //   MicrosoftAppId:       config.teams.appId,
  //   MicrosoftAppPassword: config.teams.appPassword,
  // });
  // const adapter = new CloudAdapter(auth);
  //
  // await adapter.process(req, res, async (turnContext) => {
  //   if (turnContext.activity.type !== 'message') return;
  //
  //   const user   = extractTeamsUser(turnContext.activity);
  //   const parsed = parseMessage(turnContext.activity.text ?? '');
  //   const result = await dispatch(parsed, user);
  //   const reply  = format(result);
  //
  //   await turnContext.sendActivity(reply);
  // });
  // ═══════════════════════════════════════════════════════════════════════════

  res.status(200).json({ status: 'Teams adapter placeholder — see src/platforms/teams/adapter.js' });
};

// ── User extraction ───────────────────────────────────────────────────────────

/**
 * Converts a Teams Bot Framework Activity into a platform-agnostic User.
 *
 * @param {object} activity  — Bot Framework Activity object from turnContext.activity
 * @returns {import('../../models/User.js').User}
 */
export const extractTeamsUser = (activity) => createUser({
  id:          activity.from?.aadObjectId ?? activity.from?.id ?? 'unknown',
  email:       activity.from?.email       ?? null,   // null unless Graph API is called
  displayName: activity.from?.name        ?? 'Teams User',
  platform:    'teams',
});
