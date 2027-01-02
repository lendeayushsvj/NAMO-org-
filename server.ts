import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const MOD_PASS_SALT = 'namo_mod_v1_9f8a';
const MOD_PASS_HASH_HEX = '80a33bd5d7230cca6c6015a8afd054fa439189523c613ff8dcb57381c07da3e6';
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60 * 1000;

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

const attemptStore = new Map<string, AttemptRecord>();
const revokedTokens = new Set<string>();

function verifyModeratorPassword(input: string): boolean {
  const candidateText = input.trim();
  if (!candidateText) return false;

  const envPassword = process.env.MOD_ACCESS_PASSWORD?.trim();
  if (envPassword) {
    const a = crypto.createHash('sha256').update(candidateText).digest();
    const b = crypto.createHash('sha256').update(envPassword).digest();
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  const candidateHash = crypto.createHash('sha256').update(`${MOD_PASS_SALT}:${candidateText}`).digest();
  const expectedHash = Buffer.from(MOD_PASS_HASH_HEX, 'hex');
  return candidateHash.length === expectedHash.length && crypto.timingSafeEqual(candidateHash, expectedHash);
}

function signSessionToken(email: string): { token: string } {
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(JSON.stringify({ email, nonce, role: 'moderator', persistent: true })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return { token: `${payload}.${sig}` };
}

function verifySessionToken(token?: string): { email: string } | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof decoded.email !== 'string' || !decoded.email || decoded.role !== 'moderator') return null;
    return { email: decoded.email };
  } catch {
    return null;
  }
}

app.post('/api/moderator/auth/login', (req, res) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!rawEmail || !rawEmail.includes('@')) {
    res.status(400).json({ error: 'Valid moderator email is required.' });
    return;
  }

  const now = Date.now();
  const attempt = attemptStore.get(rawEmail) || { count: 0, lockedUntil: 0 };
  if (attempt.lockedUntil > now) {
    const waitSec = Math.ceil((attempt.lockedUntil - now) / 1000);
    res.status(429).json({ error: `Too many wrong attempts. Try again in ${waitSec}s.` });
    return;
  }

  if (!verifyModeratorPassword(password)) {
    attempt.count += 1;
    if (attempt.count >= MAX_FAILED_ATTEMPTS) {
      attempt.lockedUntil = now + LOCKOUT_MS;
      attempt.count = 0;
    }
    attemptStore.set(rawEmail, attempt);
    res.status(401).json({ error: 'Incorrect moderator password. Please try again.' });
    return;
  }

  attemptStore.delete(rawEmail);
  const session = signSessionToken(rawEmail);
  res.json({ verified: true, token: session.token, persistent: true });
});

app.get('/api/moderator/auth/session', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ active: false });
    return;
  }
  res.json({ active: true, email: session.email, persistent: true });
});

app.post('/api/moderator/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (token) revokedTokens.add(token);
  res.json({ loggedOut: true });
});

// -------- Server-side Gemini AI Manager (NAMO AI) --------
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

app.post('/api/ai/command', async (req, res) => {
  const command = typeof req.body?.command === 'string' ? req.body.command.trim() : '';
  const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'hinglish';
  const modelTier = req.body?.modelTier === 'pro' ? 'pro' : 'fast';
  const selectedModel = modelTier === 'pro' ? 'gemini-4-neon' : 'gemini-helium';
  const contextSummary = req.body?.contextSummary && typeof req.body.contextSummary === 'object' ? req.body.contextSummary : {};

  if (!command || command.length > 1500) {
    res.status(400).json({ error: 'Please enter a command (max 1500 characters).' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in your server environment to enable NAMO AI Manager.',
    });
    return;
  }

  try {
    const schema = {
      type: 'object',
      properties: {
        intent: { type: 'string' },
        module: { type: 'string' },
        actionType: {
          type: 'string',
          enum: [
            'create_lobby',
            'create_draft_tournament',
            'create_scrim_poll',
            'assign_coach_role',
            'update_premium_price',
            'assign_idp',
            'update_theme',
            'create_poll',
            'create_task',
            'toggle_maintenance',
            'create_announcement',
            'analytics_query',
            'dev_proposal',
            'info_only',
          ],
        },
        summary: { type: 'string' },
        requiresConfirmation: { type: 'boolean' },
        reply: { type: 'string' },
        payload: { type: 'object' },
      },
      required: ['intent', 'module', 'actionType', 'summary', 'requiresConfirmation', 'reply', 'payload'],
    };

    const interaction = await ai.interactions.create({
      model: selectedModel,
      store: false,
      system_instruction: `You are NAMO AI, the fast website manager assistant for NAMO ORG esports platform (https://namo.org.in).
You understand English, Hindi, Hinglish (Roman Hindi+English), Marathi, and Marathlish commands naturally.
Always respond in the same style as the user (default: ${language}), concise and actionable.
Convert the admin's command into a structured action preview. For ANY state-changing action (create lobby, draft tournament, scrim poll, assign coach role, premium price, IDP, theme, poll, task, maintenance, announcement), set requiresConfirmation=true so the Admin approves before it runs.
If the user asks to build a brand-new software feature or modify source code, set actionType="dev_proposal" and outline the plan, files impacted, and rollback note in reply/payload.
Current live site summary: ${JSON.stringify(contextSummary).slice(0, 2000)}
Payload keys by actionType:
- create_lobby: { title, game, eventDate, eventTime, totalSlots, scrimType }
- create_draft_tournament: { title, game, prizePool, eventDate, totalSlots, scope, country, state, city }
- create_scrim_poll: { title, game, slotTimeLabel, eventDate, minTeamsToConfirm }
- assign_coach_role: { targetIdentifier, coachTitle, gameSpecialty, upiId } (targetIdentifier can be email or @username)
- update_premium_price: { monthlyPrice, durationDays, planName }
- assign_idp: { targetName, targetType, roomId, password, mapName }
- update_theme: { presetName, bgColor, primaryColor, secondaryColor }
- create_poll: { question, options }
- create_task: { title, assigneeName, priority }
- toggle_maintenance: { module, enabled, message, eta }
- create_announcement: { title, description, category }
- analytics_query / dev_proposal / info_only: { notes, steps }`,
      input: command,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const rawText = interaction.output_text || '{}';
    const parsed = JSON.parse(rawText);
    res.json({ result: parsed, modelUsed: selectedModel, modelTier });
  } catch (err) {
    console.error('NAMO AI command error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to process NAMO AI command.',
    });
  }
});

app.post('/api/ai/report', async (req, res) => {
  const periodHours = req.body?.periodHours === 12 ? 12 : 24;
  const metrics = req.body?.metrics && typeof req.body.metrics === 'object' ? req.body.metrics : {};

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in your server environment to generate AI management reports.',
    });
    return;
  }

  try {
    const schema = {
      type: 'object',
      properties: {
        executiveSummary: { type: 'string' },
        highlights: { type: 'array', items: { type: 'string' } },
        issuesToFix: { type: 'array', items: { type: 'string' } },
        moderatorTasks: { type: 'array', items: { type: 'string' } },
        recommendedNextSteps: { type: 'array', items: { type: 'string' } },
        featuresToBuild: { type: 'array', items: { type: 'string' } },
      },
      required: ['executiveSummary', 'highlights', 'issuesToFix', 'moderatorTasks', 'recommendedNextSteps', 'featuresToBuild'],
    };

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `You are NAMO AI Analytics Analyst for NAMO ORG esports platform.
Analyze ONLY the real recorded metrics provided by the server request for the last ${periodHours} hours. Never invent fake numbers.
Produce concise, actionable, founder-ready advice covering highlights, issues to fix, moderator tasks, recommended next actions, and features to build.`,
      input: `Period: Last ${periodHours} hours\nRecorded Firestore metrics:\n${JSON.stringify(metrics).slice(0, 3500)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}');
    res.json({ report: parsed, periodHours });
  } catch (err) {
    console.error('NAMO AI report error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate AI management report.',
    });
  }
});

function tryInstantFaqReply(
  message: string,
  language: string
): { reply: string; suggestions: string[] } | null {
  const q = message.toLowerCase();
  const isHindiLike = language === 'hi';
  const isMarathiLike = language === 'mr';
  const isHinglish =
    language === 'hinglish' ||
    /\b(kaise|kya|kab|batao|karo|bhai|yaar|hai|mein|me|ke|ka|ko|se)\b/.test(q);

  if (/\b(hi|hello|hey|namaste|namaskar|hlo|yo)\b/.test(q) && q.length < 28) {
    return {
      reply: isHindiLike
        ? 'नमस्ते! 👋 मैं NAMO AI हूँ — टूर्नामेंट, स्क्रिम्स, विंटर इवेंट, 100,000 प्रीमियम पॉइंट्स या मिनी गेम्स के बारे में पूछें!'
        : isMarathiLike
          ? 'नमस्कार! 👋 मी NAMO AI आहे — टूर्नामेंट, स्क्रिम्स, विंटर इव्हेंट किंवा मिनी गेम्स बद्दल विचारा!'
          : isHinglish
            ? 'Hey! 👋 Main NAMO AI hoon (Fast Mode ⚡). Tournaments, Scrims, Winter Season (100,000 pts), ya Mini Games ke bare mein kuch bhi poochho!'
            : 'Hey! 👋 I am NAMO AI (Instant Mode ⚡). Ask me about tournaments, scrims, Winter Season rewards (100,000 pts), registration, or Mini Games!',
      suggestions: ['Winter Season 2027 rewards', 'How to register my squad?', 'Mini Games list'],
    };
  }

  if (/(season|winter|summer|monsoon|countdown|100,?000|grand reward)/i.test(q)) {
    return {
      reply: isHinglish
        ? '❄️ Winter Season 2027 (1 Jan – 31 Mar 2027 IST) live hai! Season end par 6:00 PM – 10:00 PM IST ke beech 6–10 eligible players ko 100,000 Premium Points milenge. Eligibility ke liye minimum scrims complete karo aur apni Profile Dashboard me live progress dekho!'
        : '❄️ Winter Season 2027 runs Jan 1 – Mar 31, 2027 (IST) with live countdown! At season end (6:00 PM – 10:00 PM IST), 6–10 eligible players approved by Admin receive 100,000 Premium Points each. Complete the required scrims and track progress on your Profile Dashboard!',
      suggestions: ['Where to check my scrims count?', 'How do Daily Scrims work?', 'Open Mini Games'],
    };
  }

  if (/(mini\s*game|quiz|tic\s*tac|memory|rock\s*paper|guess\s*the\s*number|daily\s*challenge)/i.test(q)) {
    return {
      reply: isHinglish
        ? '🎮 Mini Games section me 6 games FREE hain: Daily Quiz, Guess the Number, Rock Paper Scissors, Tic Tac Toe, Memory Match, aur Daily Challenge! Daily login bonus + daily leaderboard + optional Admin-controlled Premium Points jeet sakte ho.'
        : '🎮 Play 6 free games in the Mini Games section: Daily Quiz, Guess the Number, Rock Paper Scissors, Tic Tac Toe, Memory Match, and Daily Challenge! Includes Daily Login bonus, Daily Leaderboard (IST), and optional Admin-controlled Premium Points.',
      suggestions: ['How to earn Premium Points?', 'Daily Scrim timings', 'How to join a tournament?'],
    };
  }

  if (/(how.*register|register.*squad|join.*tournament|slot.*book)/i.test(q)) {
    return {
      reply: isHinglish
        ? '📝 Squad Register karne ke liye: 1) Sign In + email verify karo, 2) Teams page pe apna 4-player squad banao, 3) Tournaments ya Scrims page se open event chuno aur "Register Squad" dabao! Approve hone ke baad Room ID/Password (IDP) unlock hoga.'
        : '📝 To register your squad: 1) Sign In & verify email, 2) Create your 4-player squad in Teams, 3) Pick an open event in Tournaments or Scrims and tap "Register Squad". Once approved, Room ID & Password (IDP) unlock automatically.',
      suggestions: ['Daily Scrim timings', 'Winter Season 2027 rewards', 'How to find teammates?'],
    };
  }

  if (/(scrim.*time|daily scrim|sunday scrim|weekly scrim)/i.test(q)) {
    return {
      reply: isHinglish
        ? '⚔️ Daily Scrims roz schedule hote hain (3:00 PM, 5:00 PM, 9:00 PM IST ya custom times) aur Weekly Scrims sirf SUNDAY ko hote hain. Scrims Arena me chronological list dekho!'
        : '⚔️ Daily Scrims run chronologically every day (3:00 PM, 5:00 PM, 9:00 PM IST, or custom times). Weekly Scrims are held exclusively on SUNDAYS. Check the Scrims Arena tab for live slots!',
      suggestions: ['How to register my squad?', 'Winter Season 2027 rewards', 'Open Mini Games'],
    };
  }

  return null;
}

app.post('/api/ai/chat', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const tier = req.body?.tier === 'og' || req.body?.tier === 'pro' ? req.body.tier : 'standard';
  const mode = req.body?.mode === 'live_mod' && tier === 'og' ? 'live_mod' : 'chat';
  const language = typeof req.body?.language === 'string' ? req.body.language.trim() : 'auto';
  const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];
  const siteSnapshot =
    req.body?.siteSnapshot && typeof req.body.siteSnapshot === 'object' ? req.body.siteSnapshot : {};

  if (!message || message.length > 1800) {
    res.status(400).json({ error: 'Please enter a message (1–1800 characters).' });
    return;
  }

  // Ultra-fast 0s instant reply path for common platform FAQs (keeps Pro & Standard feeling instant!)
  if (mode === 'chat') {
    const instant = tryInstantFaqReply(message, language);
    if (instant) {
      res.json({
        reply: instant.reply,
        detectedLanguage: language,
        suggestions: instant.suggestions,
        actionType: 'none',
        actionSummary: '',
        actionPayload: {},
        tier,
        mode,
        instant: true,
      });
      return;
    }
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server. Add it in your environment to enable NAMO AI Chat & Live AI Mod.',
    });
    return;
  }

  try {
    const historyText = rawHistory
      .filter((h: unknown) => h && typeof h === 'object' && 'text' in (h as Record<string, unknown>))
      .map((h: { role?: string; text?: string }) => {
        const who = h.role === 'assistant' ? 'NAMO AI' : 'User';
        return `${who}: ${String(h.text || '').slice(0, 360)}`;
      })
      .join('\n');

    const schema = {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        detectedLanguage: { type: 'string' },
        suggestions: { type: 'array', items: { type: 'string' } },
        actionType: {
          type: 'string',
          enum: [
            'none',
            'pin_to_top',
            'create_lobby',
            'create_draft_tournament',
            'create_announcement',
            'create_task',
            'create_poll',
            'update_og_slots',
            'update_theme',
            'toggle_maintenance',
            'dev_proposal',
          ],
        },
        actionSummary: { type: 'string' },
        actionPayload: { type: 'object' },
      },
      required: ['reply', 'detectedLanguage', 'suggestions', 'actionType', 'actionSummary', 'actionPayload'],
    };

    const tierInstruction =
      mode === 'live_mod'
        ? `You are NAMO LIVE AI MOD (Phase 3 — OG Exclusive), the intelligent live website operator & strategic advisor for NAMO ORG esports platform.
You monitor the live website snapshot provided below. Tell the Founder/Admin/Mod/OG member EXACTLY what to add, pin, improve, promote, or fix next based on real data.
You speak natively in the user's language (Hinglish, Hindi, Marathi, Marathlish, English — auto-detect from user's message unless forced to '${language}').
When the user asks to perform an action (pin a tournament/scrim/notice to top of Home, schedule a scrim lobby, create a draft tournament, post an update announcement, assign a mod task, create a staff poll, change OG seat limit, switch theme, or toggle maintenance), return the matching actionType, concise actionSummary, and structured actionPayload.
Payload formats:
- pin_to_top: { title, subtitle, kind ('tournament'|'scrim'|'announcement'|'lineup'|'custom'), targetId?, badgeLabel, accentColor ('sky'|'amber'|'rose'|'emerald'|'purple') }
- create_lobby: { title, game, eventDate, eventTime, totalSlots, scrimType ('daily'|'weekly'|'special') }
- create_draft_tournament: { title, game, prizePool, eventDate, totalSlots, scope }
- create_announcement: { title, description, category ('feature'|'tournament'|'maintenance'|'premium'|'community') }
- create_task: { title, assigneeName, priority ('low'|'medium'|'high') }
- create_poll: { question, options: string[] }
- update_og_slots: { ogMaxSlots: number }
- update_theme: { presetId ('winter_wonderland'|'default'|'christmas'|'newyear'|'diwali'|'halloween'|'independence'|'republic') }
- toggle_maintenance: { module, enabled: boolean, message }
- dev_proposal: { steps: string[], note: string }
If no action is requested, set actionType='none', actionSummary='', actionPayload={}.
Live site snapshot: ${JSON.stringify(siteSnapshot).slice(0, 3200)}`
        : tier === 'pro'
          ? `You are NAMO AI (Phase 2 — Pro Assistant) for NAMO ORG esports platform.
Help players and captains with esports strategy, Free Fire MAX / BGMI / CODM tactics, squad roles, recruitment messages, tournament prep, and platform navigation.
Respond warmly in the user's language (default hint: ${language}). Always set actionType='none', actionSummary='', actionPayload={}.`
          : `You are NAMO AI (Phase 1 — Standard Helper) for NAMO ORG esports platform.
Help users understand how to use NAMO ORG: signing in, building teams, joining daily/Sunday scrims, tournaments, commenting, posting to World Chat, claiming rewards, leaderboards, and Winter theme settings.
Respond concisely in the user's language (default hint: ${language}). Always set actionType='none', actionSummary='', actionPayload={}.`;

    const promptInput = historyText
      ? `Recent conversation:\n${historyText}\n\nLatest user message:\n${message}`
      : message;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `${tierInstruction}\nProvide 2–3 short clickable follow-up prompts in 'suggestions'.`,
      input: promptInput,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
    });

    const parsed = JSON.parse(interaction.output_text || '{}');
    res.json({
      reply: String(parsed.reply || 'I could not generate a response right now.'),
      detectedLanguage: String(parsed.detectedLanguage || language),
      suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 4).map(String) : [],
      actionType: mode === 'live_mod' ? String(parsed.actionType || 'none') : 'none',
      actionSummary: mode === 'live_mod' ? String(parsed.actionSummary || '') : '',
      actionPayload:
        mode === 'live_mod' && parsed.actionPayload && typeof parsed.actionPayload === 'object'
          ? parsed.actionPayload
          : {},
      tier,
      mode,
    });
  } catch (err) {
    console.error('NAMO AI chat error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to process NAMO AI chat message.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    // Serve a clean no-WebSocket Vite client shim in preview environments where HMR is disabled.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + hash;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NAMO ORG server listening on http://localhost:${PORT}`);
  });
}

void startServer();
