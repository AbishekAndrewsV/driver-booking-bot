/**
 * Google Chat controller — thin shim.
 *
 * All logic has moved to the clean architecture layer:
 *   src/platforms/google-chat/adapter.js  — request/response handling
 *   src/platforms/google-chat/formatter.js — Google Chat text rendering
 *   src/commands/dispatcher.js             — intent routing
 *   src/commands/handlers.js              — platform-agnostic command logic
 *   src/services/BookingService.js        — booking business logic
 *   src/services/DriverService.js         — driver session management
 *   src/services/UserService.js           — phone registration
 *
 * This file only exists to preserve the route mount point at /api/v1/chat
 * which is registered in Google Cloud Console and must not change.
 */

export { handleGoogleChatEvent as handleChatEvent } from '../src/platforms/google-chat/adapter.js';
