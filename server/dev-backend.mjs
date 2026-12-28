/**
 * Local development backend for the Base44 SDK.
 *
 * The hosted Base44 backend for this app is not deployed, and the CLI's
 * `base44 dev` server keeps entity data in memory only (a restart wipes it).
 * This small server speaks the same HTTP API the SDK expects, so the app code
 * stays unchanged, and persists everything to a JSON file on a Docker volume.
 *
 * It is a development tool only: never run it as a production backend.
 */
import { createServer } from 'node:http';
import {
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const PORT = Number(process.env.PORT || 3100);
const APP_ID = process.env.VITE_BASE44_APP_ID || '';
const DATA_FILE = join(process.env.DATA_DIR || '/data', 'base44.json');
const TOKEN_TTL = 1000 * 60 * 60 * 24 * 30;
const OTP_TTL = 1000 * 60 * 10;

const ENTITIES = new Set(['stages', 'reflections', 'users']);
const SEED_STAGES = [
  'Stage 1: Internal Assessment & Reflection',
  'Stage 2: Mediated Indirect Outreach',
  'Stage 3: Controlled Direct Communication',
];
const DEMO_EMAIL = 'demo@rebridge.app';
const DEMO_PASSWORD = 'rebridge-demo';

const now = () => new Date().toISOString();
const createOtp = () => String(Math.floor(100000 + Math.random() * 900000));

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, passwordHash: scryptSync(password, salt, 32).toString('hex') };
}

function passwordMatches(user, password) {
  if (!user?.passwordHash || !user?.salt) return false;
  const candidate = scryptSync(password, user.salt, 32);
  const expected = Buffer.from(user.passwordHash, 'hex');
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function publicUser(user) {
  const { passwordHash, salt, ...rest } = user;
  return rest;
}

function publicRecord(entity, record) {
  return entity === 'users' ? publicUser(record) : record;
}

function createDb() {
  const created = now();
  return {
    secret: randomBytes(32).toString('hex'),
    users: [
      {
        id: randomUUID(),
        email: DEMO_EMAIL,
        full_name: 'Preview User',
        role: 'user',
        is_verified: true,
        created_date: created,
        updated_date: created,
        ...hashPassword(DEMO_PASSWORD),
      },
    ],
    stages: SEED_STAGES.map((title, index) => ({
      id: randomUUID(),
      title,
      order: index + 1,
      created_date: created,
      updated_date: created,
    })),
    reflections: [],
    pending: [],
    resets: [],
  };
}

function loadDb() {
  mkdirSync(dirname(DATA_FILE), { recursive: true });
  try {
    const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8'));
    parsed.users ||= [];
    parsed.stages ||= [];
    parsed.reflections ||= [];
    parsed.pending ||= [];
    parsed.resets ||= [];
    if (!parsed.secret) parsed.secret = randomBytes(32).toString('hex');
    return parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') {
      const backup = `${DATA_FILE}.corrupt-${Date.now()}`;
      try {
        renameSync(DATA_FILE, backup);
        console.error(`[backend] Unreadable data file moved to ${backup}`);
      } catch {
        /* keep going with a fresh store */
      }
    }
    return createDb();
  }
}

const db = loadDb();

function save() {
  const tmp = `${DATA_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  renameSync(tmp, DATA_FILE);
}

save();

function sign(payload) {
  return createHmac('sha256', db.secret).update(payload).digest('base64url');
}

function issueToken(email) {
  const payload = Buffer.from(
    JSON.stringify({ email, exp: Date.now() + TOKEN_TTL }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function readToken(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (
    signature.length !== expected.length ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return null;
  }
  try {
    const { email, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return email && exp && Date.now() <= exp ? email : null;
  } catch {
    return null;
  }
}

function sortRecords(records, sort) {
  if (!sort) return records;
  const keys = sort.split(',').map((key) => key.trim()).filter(Boolean);
  return [...records].sort((a, b) => {
    for (const key of keys) {
      const descending = key.startsWith('-');
      const field = descending ? key.slice(1) : key;
      const left = a[field];
      const right = b[field];
      if (left === right) continue;
      if (left == null) return 1;
      if (right == null) return -1;
      const order = left < right ? -1 : 1;
      return descending ? -order : order;
    }
    return 0;
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) req.destroy();
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function handleAuth(segments, body, req, send) {
  const action = segments[0];
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (action === 'login') {
    const user = db.users.find((candidate) => candidate.email === email);
    if (!user || !passwordMatches(user, password)) {
      return send(401, { message: 'Invalid email or password' });
    }
    return send(200, {
      access_token: issueToken(user.email),
      success: true,
      user: publicUser(user),
    });
  }

  if (action === 'register') {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return send(400, { message: 'Enter a valid email address' });
    }
    if (password.length < 8) {
      return send(400, { message: 'Password must be at least 8 characters long' });
    }
    if (db.users.some((candidate) => candidate.email === email)) {
      return send(400, { message: 'A user with this email already exists' });
    }
    const otp = createOtp();
    db.pending = db.pending.filter((pending) => pending.email !== email);
    db.pending.push({
      email,
      otp,
      expires_at: Date.now() + OTP_TTL,
      ...hashPassword(password),
    });
    save();
    console.log(`[backend] Verification code for ${email}: ${otp}`);
    return send(200, {
      id: randomUUID(),
      message: 'Registration successful. Enter the verification code to continue.',
      otp_expires_in_minutes: 10,
      dev_otp: otp,
    });
  }

  if (action === 'verify-otp') {
    const pending = db.pending.find((candidate) => candidate.email === email);
    if (
      !pending ||
      pending.otp !== String(body.otp_code || '') ||
      Date.now() > pending.expires_at
    ) {
      return send(400, { message: 'Invalid or expired verification code' });
    }
    const created = now();
    const user = {
      id: randomUUID(),
      email,
      full_name: email.split('@')[0],
      role: 'user',
      is_verified: true,
      created_date: created,
      updated_date: created,
      passwordHash: pending.passwordHash,
      salt: pending.salt,
    };
    db.users.push(user);
    db.pending = db.pending.filter((candidate) => candidate.email !== email);
    save();
    return send(200, { access_token: issueToken(email), user: publicUser(user) });
  }

  if (action === 'resend-otp') {
    const pending = db.pending.find((candidate) => candidate.email === email);
    if (!pending) {
      return send(400, { message: 'No pending registration for this email' });
    }
    pending.otp = createOtp();
    pending.expires_at = Date.now() + OTP_TTL;
    save();
    console.log(`[backend] Verification code for ${email}: ${pending.otp}`);
    return send(200, {
      message: 'Verification code sent',
      otp_expires_in_minutes: 10,
      dev_otp: pending.otp,
    });
  }

  if (action === 'reset-password-request') {
    if (db.users.some((candidate) => candidate.email === email)) {
      db.resets = db.resets.filter((reset) => reset.email !== email);
      db.resets.push({ token: randomBytes(24).toString('hex'), email, expires_at: Date.now() + OTP_TTL });
      save();
      console.log(`[backend] Password reset requested for ${email}`);
    }
    return send(200, {
      message: 'If an account exists with that email, a reset link has been sent.',
    });
  }

  if (action === 'reset-password') {
    const reset = db.resets.find((candidate) => candidate.token === body.reset_token);
    if (!reset || Date.now() > reset.expires_at) {
      return send(400, { message: 'This reset link is invalid or has expired' });
    }
    const user = db.users.find((candidate) => candidate.email === reset.email);
    if (!user) return send(400, { message: 'This reset link is invalid or has expired' });
    Object.assign(user, hashPassword(String(body.new_password || '')), { updated_date: now() });
    db.resets = db.resets.filter((candidate) => candidate.token !== reset.token);
    save();
    return send(200, { message: 'Password updated' });
  }

  if (action === 'change-password') {
    const emailFromToken = readToken(req);
    const user = db.users.find((candidate) => candidate.email === emailFromToken);
    if (!user || !passwordMatches(user, String(body.current_password || ''))) {
      return send(401, { message: 'Current password is incorrect' });
    }
    Object.assign(user, hashPassword(String(body.new_password || '')), { updated_date: now() });
    save();
    return send(200, { message: 'Password updated' });
  }

  return send(404, { message: 'Not found' });
}

function handleEntities(segments, body, req, url, send) {
  const entity = segments[0];
  const id = segments[1];

  if (entity === 'User' && id === 'me') {
    const email = readToken(req);
    const user = email && db.users.find((candidate) => candidate.email === email);
    if (!user) return send(401, { message: 'Unauthorized' });
    if (req.method === 'PUT' || req.method === 'PATCH') {
      if (typeof body.full_name === 'string') user.full_name = body.full_name;
      user.updated_date = now();
      save();
    }
    return send(200, publicUser(user));
  }

  if (!ENTITIES.has(entity)) {
    return send(404, { message: `Entity "${entity}" not found` });
  }
  const collection = db[entity];

  if (!id) {
    if (req.method === 'GET') {
      let list = [...collection];
      const query = url.searchParams.get('q');
      if (query) {
        try {
          const filter = JSON.parse(query);
          list = list.filter((record) =>
            Object.entries(filter).every(([key, value]) => record[key] === value),
          );
        } catch {
          /* ignore a malformed filter */
        }
      }
      list = sortRecords(list, url.searchParams.get('sort'));
      const skip = Math.max(0, Number(url.searchParams.get('skip')) || 0);
      const limit = Math.max(
        1,
        Math.min(1000, Number(url.searchParams.get('limit')) || 100),
      );
      return send(200, list.slice(skip, skip + limit).map((record) => publicRecord(entity, record)));
    }

    if (req.method === 'POST') {
      const created = now();
      const { _id, ...values } = body;
      const record = {
        ...values,
        id: randomUUID(),
        created_date: created,
        updated_date: created,
      };
      collection.push(record);
      save();
      return send(200, publicRecord(entity, record));
    }

    return send(405, { message: 'Method not allowed' });
  }

  const index = collection.findIndex((record) => record.id === id);
  if (index === -1) {
    return send(404, { message: `Record with id "${id}" not found` });
  }

  if (req.method === 'GET') {
    return send(200, publicRecord(entity, collection[index]));
  }

  if (req.method === 'PUT' || req.method === 'PATCH') {
    const { _id, id: _ignored, created_date, ...changes } = body;
    Object.assign(collection[index], changes, { updated_date: now() });
    save();
    return send(200, publicRecord(entity, collection[index]));
  }

  if (req.method === 'DELETE') {
    collection.splice(index, 1);
    save();
    return send(200, { success: true });
  }

  return send(405, { message: 'Method not allowed' });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (status, payload) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(payload));
  };

  try {
    if (url.pathname === '/health') return send(200, { ok: true });

    // The SDK sends sign-out here; keep the user on the app's own origin.
    if (url.pathname === '/api/apps/auth/logout') {
      res.writeHead(302, { Location: url.searchParams.get('from_url') || '/' });
      return res.end();
    }

    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] !== 'api' || parts[1] !== 'apps' || parts[2] !== APP_ID) {
      return send(404, { message: 'Not found' });
    }

    const rest = parts.slice(3);
    const body = ['POST', 'PUT', 'PATCH'].includes(req.method)
      ? await readJson(req)
      : {};

    if (rest[0] === 'analytics') return send(200, { success: true });
    if (rest[0] === 'auth') return handleAuth(rest.slice(1), body, req, send);
    if (rest[0] === 'entities') {
      return handleEntities(rest.slice(1), body, req, url, send);
    }
    return send(404, { message: 'Not found' });
  } catch (error) {
    console.error('[backend]', error);
    if (!res.headersSent) send(500, { message: 'Internal server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[backend] Persistent local backend on http://localhost:${PORT} ` +
      `(data: ${DATA_FILE}, stages: ${db.stages.length}, ` +
      `reflections: ${db.reflections.length}, users: ${db.users.length})`,
  );
});
