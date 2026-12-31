import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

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

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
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
