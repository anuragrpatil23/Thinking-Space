// What the scheduler's runner tells the person: Telegram and ntfy. A notice is
// tried again only when it certainly did not arrive, so none comes twice.
// Rules: docs/reference/blocks/schedules.md

import { join } from 'node:path';
import { HOME, USERDATA, logEvent, readJsonOr } from './schedulerStateBlock.mjs';

export const SECRETS_PATH = join(HOME, '.thinking-space', 'secrets.json');
const SEND_ATTEMPTS = 4;
// After 5, 10 and 15 seconds: a Mac that just woke is often not online yet.
const SEND_RETRY_MS = 5000;
const SEND_TIMEOUT_MS = 15_000;
// The connection was never made.
const NOT_REACHED = new Set([
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'ENETDOWN', 'EHOSTUNREACH',
  'EHOSTDOWN', 'EADDRNOTAVAIL', 'UND_ERR_CONNECT_TIMEOUT',
]);

export function readSecrets() {
  const s = readJsonOr(SECRETS_PATH, null);
  if (!s?.telegram?.bot_token || !s?.telegram?.chat_id) {
    throw new Error(`Telegram creds missing at ${SECRETS_PATH}`);
  }
  return s.telegram;
}

async function post(url, init, { retry }) {
  for (let attempt = 1; ; attempt++) {
    let failure;
    try {
      const res = await fetch(url, { method: 'POST', ...init, signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
      if (res.ok) return { sent: true };
      const body = await res.text().catch(() => '');
      failure = { sent: false, status: res.status, reason: `http_${res.status}`, body: body.slice(0, 200) };
      if (res.status !== 429 && res.status < 500) return failure;
    } catch (err) {
      failure = { sent: false, reason: err.cause?.code ?? err.message };
      if (!NOT_REACHED.has(err.cause?.code)) return failure;
    }
    if (!retry || attempt === SEND_ATTEMPTS) return failure;
    await new Promise((r) => setTimeout(r, SEND_RETRY_MS * attempt));
  }
}

export async function sendTelegram(text, { parseMode = 'Markdown', retry = true } = {}) {
  let tg;
  try { tg = readSecrets(); }
  catch (err) { logEvent({ kind: 'telegram_skip', reason: err.message }); return { sent: false, reason: err.message }; }

  const send = (extra) => post(`https://api.telegram.org/bot${tg.bot_token}/sendMessage`, {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: tg.chat_id, text, ...extra }),
  }, { retry });

  let result = await send({ parse_mode: parseMode });
  if (result.status === 400) {
    // One "_" in a title or an error is enough for Telegram to refuse the
    // text as Markdown. The words matter, not the bold.
    logEvent({ kind: 'telegram_markdown_refused', body: result.body });
    result = await send({});
  }
  if (!result.sent) logEvent({ kind: 'telegram_fail', reason: result.reason, body: result.body });
  return result;
}

/** A push through ntfy, when a topic is set and this outcome is asked for. */
export async function sendNtfy({ title, message, failed }, { retry = true } = {}) {
  const ntfy = readJsonOr(join(USERDATA, 'state', 'notifications.json'), null)?.ntfy;
  const topic = typeof ntfy?.topic === 'string' ? ntfy.topic.trim() : '';
  if (!topic) return { sent: false, reason: 'no_topic_configured' };
  if (failed ? ntfy.onFailure === false : ntfy.onSuccess !== true) return { sent: false, reason: 'not_wanted' };
  const server = (ntfy.server?.trim() || 'ntfy.sh').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const result = await post(`https://${server}/${encodeURIComponent(topic)}`, {
    headers: {
      // A header holds Latin letters only; ntfy reads this form of anything else.
      Title: `=?UTF-8?B?${Buffer.from(title, 'utf-8').toString('base64')}?=`,
      'Content-Type': 'text/plain; charset=utf-8',
      Priority: failed ? 'high' : 'low',
      Tags: failed ? 'rotating_light' : 'white_check_mark',
    },
    body: message,
  }, { retry });
  if (!result.sent) logEvent({ kind: 'ntfy_fail', reason: result.reason });
  return result;
}

// "Typing…" bubble in the user's chat. Auto-expires after ~5s on Telegram's
// side, so callers that want sustained typing must call this on an interval.
// Best-effort: failures are logged but never propagate (purely cosmetic).
async function sendTelegramTyping() {
  let tg;
  try { tg = readSecrets(); } catch { return; }
  try {
    await fetch(`https://api.telegram.org/bot${tg.bot_token}/sendChatAction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: tg.chat_id, action: 'typing' }),
    });
  } catch (err) {
    logEvent({ kind: 'telegram_typing_error', message: err.message });
  }
}

// Start refreshing the typing bubble every 4s (Telegram's ~5s TTL minus
// jitter). Returns a stop function that clears the interval. Fires one
// immediately so the bubble appears without waiting for the first tick.
export function startTelegramTyping() {
  sendTelegramTyping();
  const handle = setInterval(sendTelegramTyping, 4000);
  return () => clearInterval(handle);
}
