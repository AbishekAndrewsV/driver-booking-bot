# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Backend
```bash
node server.js          # production start (port from .env, default 3000)
node --watch server.js  # dev with auto-reload
eslint . --ext .js      # lint
```

### Frontend (in `frontend/`)
```bash
npm run dev     # Vite dev server
npm run build   # production build
npm run preview # serve the build
```

### Database migrations
Run SQL files manually against the `DriverBooking` SQL Server database (in order):
```
migrations/001_create_driver_sessions.sql
migrations/002_create_user_phones.sql
```

---

## Architecture

### The core rule
Platform adapters translate. Services decide. This separation is absolute.

```
User message (Google Chat / Teams / WhatsApp)
  ↓
Platform Adapter     ← extracts User, parses message, formats reply
  ↓
Command Dispatcher   ← routes intent to handler (src/commands/dispatcher.js)
  ↓
Command Handler      ← calls services, returns typed data object
  ↓
BookingService       ← all booking business logic lives here
  ↓
services/calendarService.js  ← only file that touches Google Calendar API
```

### Adding a new command — full checklist
1. Add `INTENT_NAME` to `INTENTS` in `utils/messageParser.js`
2. Add the regex pattern to `parseMessage()` in `utils/messageParser.js`
3. Implement `export const yourCommand = async (args, user) => {...}` in `src/commands/handlers.js` — return a typed result object `{ type: 'YOUR_TYPE', ...data }`
4. Add `case INTENTS.YOUR_INTENT: return handlers.yourCommand(args, user);` in `src/commands/dispatcher.js`
5. Add `case 'YOUR_TYPE': return '...formatted string...';` in each active platform formatter

That's it. Works on all platforms immediately.

### Adding a new platform
1. Create `src/platforms/<platform>/adapter.js` — implement `extractUser()` and the route handler
2. Create `src/platforms/<platform>/formatter.js` — implement `format(result)` switching on `result.type`
3. Add the route to `routes/platforms.routes.js`
4. Add env vars to `config/env.js` (optional keys, platform `null` when unconfigured)

No changes needed to BookingService, handlers, or dispatcher.

### Directory map

```
src/
  models/
    User.js                    ← common user object (id, email, phone, platform, role)
  services/
    BookingService.js          ← booking CRUD, availability — all business logic
    DriverService.js           ← driver session management and schedule
    UserService.js             ← phone number registration
  commands/
    handlers.js                ← one export per command, platform-agnostic, return data objects
    dispatcher.js              ← maps INTENTS → handlers
  platforms/
    google-chat/
      adapter.js               ← webhook handler, extracts User, calls dispatcher+formatter
      formatter.js             ← converts result objects → Google Chat plain text
      auth.js                  ← verifyToken() for Google JWT
    teams/
      adapter.js               ← Bot Framework skeleton (see setup instructions inside)
      formatter.js             ← Teams markdown formatter
    whatsapp/
      adapter.js               ← Meta Cloud API skeleton (see setup instructions inside)
      formatter.js             ← WhatsApp markdown formatter

services/
  calendarService.js           ← Google Calendar API — the ONLY file that calls Google APIs
  googleChatService.js         ← outbound Chat API (push messages, not webhook replies)

controllers/
  chatController.js            ← 3-line shim: re-exports from src/platforms/google-chat/adapter.js
  bookingController.js         ← admin REST API (frontend ↔ backend)
  logsController.js

routes/
  chat.routes.js               ← POST /api/v1/chat  (Google Chat webhook — do not rename)
  booking.routes.js            ← /api/v1/bookings   (admin + frontend)
  platforms.routes.js          ← /api/v1/platforms/teams/messages + /whatsapp/messages
  logs.routes.js

models/                        ← SQL models (DriverSessions, UserPhones)
utils/
  messageParser.js             ← intent parsing — INTENTS constants + parseMessage()
  dateParser.js                ← date/time parsing for booking commands
config/
  env.js                       ← Zod validation, exports config.drivers[], config.teams, config.whatsapp
```

### Entry point & routing
`server.js` mounts:
- `POST /api/v1/chat` → Google Chat webhook (do not rename — registered in Google Cloud Console)
- `/api/v1/bookings` → admin REST API (frontend)
- `/api/v1/logs` → log viewer
- `/api/v1/platforms/teams/messages` → Teams Bot Framework endpoint
- `/api/v1/platforms/whatsapp/messages` → Meta WhatsApp Cloud API endpoint
- `GET /health`

### Multi-driver calendar pattern
`config/env.js` exports `config.drivers[]` — array of `{ id, name, calendarId }`. Driver 2 is optional (omit `DRIVER2_CALENDAR_ID`). All multi-driver FreeBusy queries use **one** API call with all calendar IDs as `items` — never N separate calls.

### Booking metadata & backward compat
Bookings are stored as Google Calendar events with `extendedProperties.private`:
- New bookings: `customerEmail` (identity) + `customerPhone` (registered via `/phnum`)
- Old bookings: email stored in `customerPhone` — detected by `@` presence, promoted in `extractBookingMeta()`

### SQL pattern
All `models/` functions use `getPool()` from `config/db.js`, catch silently, never throw:
```js
try { const pool = await getPool(); /* query */ } catch { /* silent */ }
```

### Platform optional config
`config.teams` and `config.whatsapp` are `null` when their env vars are absent. Platform adapters check this before processing and log a warning when unconfigured. Server starts fine with neither set.

### Config files — do not touch
- `config/Googlecalender.js` (note spelling) — real Google auth, read-only
- `config/googleCalendar.js` — re-exports only, read-only

### ES Modules
Entire backend: `"type": "module"` — always `import`/`export`, never `require`.

### Timezone
All date/time uses `dayjs` with `Asia/Kolkata`. Plugins: `utc`, `timezone`, `customParseFormat`.

### Google Chat formatting
Google Chat does not render markdown. Use triple-backtick code blocks for grids. Use `✓`/`✗` (single-width) not `✅`/`❌` (double-width emoji) inside code blocks.

### Frontend
Standalone React + Vite + Tailwind in `frontend/`. Talks to `/api/v1/bookings` (admin REST API). Separate from all platform chat adapters.
