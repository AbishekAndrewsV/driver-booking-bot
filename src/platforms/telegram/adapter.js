/**
 * Telegram platform adapter.
 *
 * Login flow (new users):
 *   Bot asks Name → Phone → Address one at a time.
 *   After all three, a customer code (CXxxxxxx) is generated and sent.
 *   Session is saved to DB — same device won't be asked again.
 *
 * Returning users on a new device:
 *   /login CXxxxxxx  → instantly logged in using their code.
 */

import { createUser }        from '../../models/User.js';
import { dispatch }           from '../../commands/dispatcher.js';
import { parseMessage }       from '../../../utils/messageParser.js';
import { getVerifiedSession, createCustomer, loginByCode, upsertOTP, verifyOTPDirect, isRegisteredEmail } from '../../../models/userLogin.model.js';
import { sendOTPEmail }       from '../../../services/emailService.js';
import {
  format,
  formatWelcome,
  formatLoginRequired,
  formatUnsupportedType,
} from './formatter.js';
import logger from '../../../utils/logger.js';
import config from '../../../config/env.js';

// persistent session welcome cache (avoids repeat welcome on reconnect)
const _welcomed = new Set();

// in-progress registration flows: chatId → { step, name?, phone? }
const _regFlow  = new Map();

// ── Main handler ──────────────────────────────────────────────────────────────

export const handleTelegramEvent = async (req, res) => {
  res.sendStatus(200);

  if (!config.telegram?.token) {
    logger.warn('Telegram event received but TELEGRAM_BOT_TOKEN is not set', 'telegram');
    return;
  }

  try {
    const update  = req.body;
    const message = update?.message ?? update?.edited_message;
    if (!message) return;

    const chatId = message.chat?.id;
    const from   = message.from;
    const text   = (message.text?.trim() ?? '').replace(/^(\/\w+)@\w+/, '$1');

    if (!chatId) return;

    logger.info(`Telegram message from ${chatId}: "${text}"`, 'telegram');

    // Non-text messages
    if (!text) {
      const type = Object.keys(message).find(k =>
        ['photo','video','audio','document','sticker','location','voice'].includes(k)
      ) ?? 'unknown';
      await sendTelegramMessage(chatId, formatUnsupportedType(type));
      return;
    }

    // ── Check existing DB session ──────────────────────────────────────────────
    const session   = await getVerifiedSession(String(chatId));
    const isLoggedIn = Boolean(session);

    // ── /emplogin email — employee email OTP flow ─────────────────────────────
    const empMatch = text.match(/^\/emplogin\s+(\S+@\S+\.\S+)\s*$/i);
    if (empMatch) {
      const email = empMatch[1].toLowerCase();
      const registered = await isRegisteredEmail(email);
      if (!registered) {
        await sendTelegramMessage(chatId,
          `❌ That email isn't registered. Contact your admin to be added as an employee.`
        );
        return;
      }
      const otp       = String(Math.floor(100000 + Math.random() * 900000));
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
      const stored    = await upsertOTP(String(chatId), email, otp, expiresAt);
      if (!stored) {
        await sendTelegramMessage(chatId, `❌ Server error. Please try again.`);
        return;
      }
      const sent = await sendOTPEmail(email, otp);
      if (!sent) {
        await sendTelegramMessage(chatId, `❌ Could not send the code to that email. Try again.`);
        return;
      }
      _regFlow.set(chatId, { step: 'emp_otp', email });
      await sendTelegramMessage(chatId,
        `📧 A 6-digit code has been sent to *${email}*.\n\nReply with the code to log in. _(Expires in 5 minutes)_`
      );
      return;
    }

    // ── /login <code> — code-based re-login on new device ─────────────────────
    const codeMatch = text.match(/^\/login\s+(CX[A-Z0-9]{6})\s*$/i);
    if (codeMatch) {
      const result = await loginByCode(String(chatId), codeMatch[1]);
      if (result.success) {
        _welcomed.add(chatId);
        _regFlow.delete(chatId);
        await sendTelegramMessage(chatId,
          `✅ *Welcome back, ${result.name}!*\n\nYou're logged in. Type /help to see what you can do.`
        );
      } else {
        await sendTelegramMessage(chatId,
          `❌ Code not found. Check the code and try again, or type /login to register fresh.`
        );
      }
      return;
    }

    // ── Already logged in — handle normally ───────────────────────────────────
    if (isLoggedIn) {
      _regFlow.delete(chatId); // clear any stale reg flow

      const user = createUser({
        id:          String(chatId),
        email:       session.email ?? null,
        phone:       session.phone ?? null,
        displayName: session.name ?? ([from?.first_name, from?.last_name].filter(Boolean).join(' ') || 'User'),
        platform:    'telegram',
      });

      if (/^\/(logout)\b/i.test(text)) {
        const parsed = parseMessage(text);
        const result = await dispatch(parsed, user);
        if (result.type === 'LOGOUT_SUCCESS' && result.wasLoggedIn) {
          _welcomed.delete(chatId);
        }
        await sendTelegramMessage(chatId, format(result));
        return;
      }

      const parsed = parseMessage(text);
      const result = await dispatch(parsed, user);
      await sendTelegramMessage(chatId, format(result));
      return;
    }

    // ── /start or /login (no code) — start registration flow ──────────────────
    if (/^\/(start|login)\b/i.test(text) && !codeMatch) {
      _regFlow.set(chatId, { step: 'name' });
      await sendTelegramMessage(chatId,
        `👋 *Welcome to the Driver Booking Bot!*\n\nLet's get you set up quickly.\n\n*What's your full name?*`
      );
      return;
    }

    // ── In-progress registration flow ─────────────────────────────────────────
    const flow = _regFlow.get(chatId);
    if (flow) {
      if (flow.step === 'emp_otp') {
        const otp = text.replace(/\s+/g, '');
        if (!/^\d{6}$/.test(otp)) {
          await sendTelegramMessage(chatId, `Please reply with the *6-digit code* from your email.`);
          return;
        }
        const result = await verifyOTPDirect(String(chatId), otp);
        if (!result.success) {
          const msgs = {
            invalid_otp: `❌ Wrong code. Check the email and try again.`,
            expired:     `⏱ Code expired. Run \`/emplogin ${flow.email}\` again to get a new one.`,
            not_found:   `No pending login. Run \`/emplogin your@email.com\` first.`,
            db_error:    `❌ Server error. Please try again.`,
          };
          await sendTelegramMessage(chatId, msgs[result.reason] ?? `❌ Verification failed. Please try again.`);
          return;
        }
        _regFlow.delete(chatId);
        _welcomed.add(chatId);
        await sendTelegramMessage(chatId,
          `✅ *Logged in!*\n\nWelcome. Type /help to see what you can do.`
        );
        return;
      }

      if (flow.step === 'name') {
        if (text.length < 2) {
          await sendTelegramMessage(chatId, `Please enter your full name.`);
          return;
        }
        _regFlow.set(chatId, { step: 'phone', name: text });
        await sendTelegramMessage(chatId, `Got it, *${text}*! 📞 What's your phone number?`);
        return;
      }

      if (flow.step === 'phone') {
        const phone = text.replace(/\s+/g, '');
        if (!/^\+?[\d\-]{7,15}$/.test(phone)) {
          await sendTelegramMessage(chatId, `That doesn't look like a valid phone number. Please try again.`);
          return;
        }
        _regFlow.set(chatId, { step: 'address', name: flow.name, phone });
        await sendTelegramMessage(chatId, `📍 And your address? _(home or office)_`);
        return;
      }

      if (flow.step === 'address') {
        if (text.length < 5) {
          await sendTelegramMessage(chatId, `Please enter a valid address.`);
          return;
        }
        _regFlow.delete(chatId);

        const result = await createCustomer(String(chatId), flow.name, flow.phone, text);
        if (!result.success) {
          await sendTelegramMessage(chatId, `❌ Something went wrong saving your details. Please try again with /login.`);
          return;
        }

        _welcomed.add(chatId);
        if (result.existing) {
          await sendTelegramMessage(chatId,
            `✅ *Welcome back, ${result.name}!*\n\n` +
            `Found your existing account. Your code is still:\n\n` +
            `\`${result.customerCode}\`\n\n` +
            `Type /help to see what you can do! 🚗`
          );
        } else {
          await sendTelegramMessage(chatId,
            `✅ *You're all set, ${flow.name}!*\n\n` +
            `Your customer code is:\n\n` +
            `\`${result.customerCode}\`\n\n` +
            `Save this code — use \`/login ${result.customerCode}\` to log in on any new device.\n\n` +
            `Type /help to see what you can do! 🚗`
          );
        }
        return;
      }
    }

    // ── Not logged in, not in flow ─────────────────────────────────────────────
    if (!_welcomed.has(chatId)) {
      _welcomed.add(chatId);
      await sendTelegramMessage(chatId, formatWelcome());
      return;
    }

    await sendTelegramMessage(chatId, formatLoginRequired());

  } catch (err) {
    logger.error('Error in Telegram adapter', 'telegram', {}, err);
  }
};

// ── Outbound message ──────────────────────────────────────────────────────────

export const sendTelegramMessage = async (chatId, text) => {
  const token = config.telegram?.token;
  if (!token) return;

  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  try {
    const res = await fetch(url, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'Markdown' }),
    });
    const data = await res.json();
    if (!res.ok) logger.error(`Telegram send failed to ${chatId}`, 'telegram', { status: res.status, error: data });
    else         logger.info(`Telegram reply sent to ${chatId}`, 'telegram');
  } catch (err) {
    logger.error(`Telegram send error to ${chatId}`, 'telegram', {}, err);
  }
};
