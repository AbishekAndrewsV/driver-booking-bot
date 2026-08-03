/**
 * Platform routes — Teams and WhatsApp messaging endpoints.
 *
 * Mounted at: /api/v1/platforms
 *
 * POST /api/v1/platforms/teams/messages     → Teams Bot Framework webhook
 * POST /api/v1/platforms/whatsapp/messages  → WhatsApp Cloud API webhook
 * GET  /api/v1/platforms/whatsapp/messages  → WhatsApp webhook verification
 *
 * Google Chat lives at /api/v1/chat (unchanged — existing Google Cloud config).
 * Do NOT move the Google Chat route without updating the webhook URL in
 * Google Cloud Console → APIs & Services → Google Chat API.
 */

import { Router } from 'express';
import { handleTeamsEvent }                          from '../src/platforms/teams/adapter.js';
import { handleWhatsAppEvent, verifyWebhook }        from '../src/platforms/whatsapp/adapter.js';
import { handleTelegramEvent }                       from '../src/platforms/telegram/adapter.js';

const router = Router();

// ── Teams ──────────────────────────────────────────────────────────────────────
router.post('/teams/messages', handleTeamsEvent);

// ── WhatsApp ──────────────────────────────────────────────────────────────────
router.get('/whatsapp/messages',  verifyWebhook);
router.post('/whatsapp/messages', handleWhatsAppEvent);

// ── Telegram ──────────────────────────────────────────────────────────────────
router.post('/telegram/messages', handleTelegramEvent);

export default router;
