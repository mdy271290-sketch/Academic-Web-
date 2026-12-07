import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { DEFAULT_SKILL_CATEGORIES } from './src/data/skillCategories.ts';
import {
  DEFAULT_ENTERTAINMENT_CATEGORIES,
  DEFAULT_ENTERTAINMENT_FEATURED,
} from './src/data/entertainmentCategories.ts';
import {
  isSupabaseConfigured,
  loadStateFromSupabase,
  saveStateToSupabase,
} from './lib/supabaseStore.ts';

dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL ? '/tmp/eth-data' : path.resolve(__dirname, 'data');
const ENT_UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads', 'entertainment');
const DB_FILE = path.join(DATA_DIR, 'academy-db.json');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');
const AUTHORIZED_ADMIN_EMAILS = [
  'hossainzamal897@gmail.com',
  'mdy271290@gmail.com',
  (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
].filter(Boolean);

const ADMIN_EMAIL = AUTHORIZED_ADMIN_EMAILS[0];

function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return AUTHORIZED_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseAppletConfig(): FirebaseAppletConfig | null {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (parsed?.projectId && parsed?.firestoreDatabaseId) {
      return {
        projectId: String(parsed.projectId),
        apiKey: String(parsed.apiKey || ''),
        firestoreDatabaseId: String(parsed.firestoreDatabaseId),
      };
    }
  } catch {
    // ignore missing/malformed config
  }
  return null;
}

const FIREBASE_APPLET_CONFIG = loadFirebaseAppletConfig();
const publicStreamClients = new Set<Response>();
const deletedIdsByCol = new Map<string, Set<string>>();

function markDocDeleted(col: string, id?: string | null) {
  if (!id) return;
  if (!deletedIdsByCol.has(col)) deletedIdsByCol.set(col, new Set());
  deletedIdsByCol.get(col)!.add(id);
}

function broadcastPublicUpdate(scope: string, action = 'updated') {
  if (publicStreamClients.size === 0) return;
  const payload = JSON.stringify({ scope, action, at: Date.now() });
  for (const client of Array.from(publicStreamClients)) {
    try {
      client.write(`event: content_updated\ndata: ${payload}\n\n`);
    } catch {
      publicStreamClients.delete(client);
    }
  }
}

function loadOrCreateSessionSecret(): string {
  const envSecret = (process.env.SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) return envSecret;
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (serviceKey) {
    return crypto.createHmac('sha256', serviceKey).update('eth-session-secret-v1').digest('hex');
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(SECRET_FILE)) {
      const saved = fs.readFileSync(SECRET_FILE, 'utf-8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { encoding: 'utf-8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const TOKEN_SECRET = loadOrCreateSessionSecret();

interface UserRecord {
  id: string;
  ownerUid?: string;
  name: string;
  email: string;
  mobile: string;
  passwordHash?: string;
  role: 'Student' | 'Teacher' | 'Admin';
  teacherApproved?: boolean;
  fatherName: string;
  motherName: string;
  institution: string;
  classLevel: string;
  department: 'Science' | 'Arts' | 'Commerce' | 'Humanities';
  board: string;
  session: string;
  address: string;
  avatar: string;
  coverPhoto?: string;
  bio: string;
  dreams: string;
  bestSubjects: string[];
  skills: string[];
  achievements: string[];
  designation?: string;
  experience?: string;
  qualifications?: string;
  subjects?: string[];
  enrolledCourses: string[];
  purchasedBooks: string[];
  enrolledBatches: string[];
  guardianConsent: boolean;
  privacy: {
    showProfilePublicly: boolean;
    showAvatarPublicly: boolean;
    showInstitution: boolean;
    showAchievements: boolean;
  };
  createdAt: string;
}

interface DBState {
  academySettings: {
    name: string;
    tagline: string;
    logo: string;
    heroCover: string;
    hotline: string;
    supportEmail: string;
    mainAddress: string;
    aboutText: string;
    paymentBkash: string;
    paymentNagad: string;
    paymentRocket: string;
    paymentBank: string;
    bookAppUrl?: string;
    maleTeacherAvatar?: string;
    femaleTeacherAvatar?: string;
  };
  users: UserRecord[];
  courses: any[];
  academicBooks: any[];
  readerBooks: any[];
  videoClasses: any[];
  clothProducts: any[];
  resources: any[];
  offlineBranches: any[];
  offlineBatches: any[];
  exams: any[];
  examResults: any[];
  payments: any[];
  customerInquiries: any[];
  posts: any[];
  notifications: any[];
  auditLogs: any[];
  skillCategories: any[];
  skillSubmissions: any[];
  customSkillRequests: any[];
  skillReports: any[];
  entertainmentCategories: any[];
  entertainmentVideos: any[];
  entertainmentSeries: any[];
  entertainmentEpisodes: any[];
  entertainmentWatchHistory: any[];
  entertainmentBookmarks: any[];
  entertainmentFeaturedContent: any;
  youtubePlaylists: any[];
}

const DEFAULT_DB: DBState = {
  academySettings: {
    name: 'Excellence Teaching Home',
    tagline: 'স্বপ্নের পথে, সাফল্যের সাথে...',
    logo: '/assets/aistudio/file_000000008f1c8211bb552cf4723f1ea2_c9979488.png',
    heroCover: '/assets/aistudio/________________e6daf52f.png',
    hotline: '',
    supportEmail: '',
    mainAddress: '',
    aboutText: 'Excellence Teaching Home is a dedicated online and offline coaching academy and digital library built for Bangladeshi students.',
    paymentBkash: '',
    paymentNagad: '',
    paymentRocket: '',
    paymentBank: '',
    bookAppUrl: '',
    maleTeacherAvatar: '',
    femaleTeacherAvatar: '',
  },
  users: [],
  courses: [],
  academicBooks: [],
  readerBooks: [],
  videoClasses: [],
  clothProducts: [],
  resources: [],
  offlineBranches: [],
  offlineBatches: [],
  exams: [],
  examResults: [],
  payments: [],
  customerInquiries: [],
  posts: [],
  notifications: [],
  auditLogs: [],
  skillCategories: structuredClone(DEFAULT_SKILL_CATEGORIES),
  skillSubmissions: [],
  customSkillRequests: [],
  skillReports: [],
  entertainmentCategories: structuredClone(DEFAULT_ENTERTAINMENT_CATEGORIES),
  entertainmentVideos: [],
  entertainmentSeries: [],
  entertainmentEpisodes: [],
  entertainmentWatchHistory: [],
  entertainmentBookmarks: [],
  entertainmentFeaturedContent: structuredClone(DEFAULT_ENTERTAINMENT_FEATURED),
  youtubePlaylists: [],
};

function normalizeDB(parsed: any): DBState {
  const mergedSettings = { ...DEFAULT_DB.academySettings, ...(parsed?.academySettings || {}) };
  if (
    !mergedSettings.heroCover ||
    mergedSettings.heroCover === '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png'
  ) {
    mergedSettings.heroCover = '/assets/aistudio/________________e6daf52f.png';
  }
  return {
    ...DEFAULT_DB,
    ...(parsed || {}),
    academySettings: mergedSettings,
    users: Array.isArray(parsed?.users) ? parsed.users : [],
    courses: Array.isArray(parsed?.courses) ? parsed.courses : [],
    academicBooks: Array.isArray(parsed?.academicBooks) ? parsed.academicBooks : [],
    readerBooks: Array.isArray(parsed?.readerBooks) ? parsed.readerBooks : [],
    videoClasses: Array.isArray(parsed?.videoClasses) ? parsed.videoClasses : [],
    clothProducts: Array.isArray(parsed?.clothProducts) ? parsed.clothProducts : [],
    resources: Array.isArray(parsed?.resources) ? parsed.resources : [],
    offlineBranches: Array.isArray(parsed?.offlineBranches) ? parsed.offlineBranches : [],
    offlineBatches: Array.isArray(parsed?.offlineBatches) ? parsed.offlineBatches : [],
    exams: Array.isArray(parsed?.exams) ? parsed.exams : [],
    examResults: Array.isArray(parsed?.examResults) ? parsed.examResults : [],
    posts: Array.isArray(parsed?.posts) ? parsed.posts : [],
    notifications: Array.isArray(parsed?.notifications) ? parsed.notifications : [],
    enrollments: Array.isArray(parsed?.enrollments) ? parsed.enrollments : [],
    payments: Array.isArray(parsed?.payments) ? parsed.payments : [],
    customerInquiries: Array.isArray(parsed?.customerInquiries) ? parsed.customerInquiries : [],
    auditLogs: Array.isArray(parsed?.auditLogs) ? parsed.auditLogs : [],
    skillCategories:
      Array.isArray(parsed?.skillCategories) && parsed.skillCategories.length > 0
        ? parsed.skillCategories
        : structuredClone(DEFAULT_SKILL_CATEGORIES),
    skillSubmissions: Array.isArray(parsed?.skillSubmissions) ? parsed.skillSubmissions : [],
    customSkillRequests: Array.isArray(parsed?.customSkillRequests) ? parsed.customSkillRequests : [],
    skillReports: Array.isArray(parsed?.skillReports) ? parsed.skillReports : [],
    entertainmentCategories:
      Array.isArray(parsed?.entertainmentCategories) && parsed.entertainmentCategories.length > 0
        ? parsed.entertainmentCategories
        : structuredClone(DEFAULT_ENTERTAINMENT_CATEGORIES),
    entertainmentVideos: Array.isArray(parsed?.entertainmentVideos) ? parsed.entertainmentVideos : [],
    entertainmentSeries: Array.isArray(parsed?.entertainmentSeries) ? parsed.entertainmentSeries : [],
    entertainmentEpisodes: Array.isArray(parsed?.entertainmentEpisodes) ? parsed.entertainmentEpisodes : [],
    entertainmentWatchHistory: Array.isArray(parsed?.entertainmentWatchHistory)
      ? parsed.entertainmentWatchHistory
      : [],
    entertainmentBookmarks: Array.isArray(parsed?.entertainmentBookmarks) ? parsed.entertainmentBookmarks : [],
    entertainmentFeaturedContent: {
      ...DEFAULT_ENTERTAINMENT_FEATURED,
      ...(parsed?.entertainmentFeaturedContent || {}),
    },
    youtubePlaylists: Array.isArray(parsed?.youtubePlaylists) ? parsed.youtubePlaylists : [],
  };
}

function loadDB(): DBState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(ENT_UPLOAD_DIR)) {
      fs.mkdirSync(ENT_UPLOAD_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return normalizeDB(parsed);
    }
  } catch (err) {
    console.error('Failed to load DB file, starting clean:', err);
  }
  return structuredClone(DEFAULT_DB);
}

let db: DBState = loadDB();
let dbDirty = false;
let dbMutationGen = 0;
let lastSupabaseHydrateAt = 0;
let supabaseHydratePromise: Promise<void> | null = null;
let supabasePersistPromise: Promise<void> | null = null;

function writeLocalDBFile() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn('Local DB write skipped/failed:', err instanceof Error ? err.message : err);
  }
}

async function ensureSupabaseHydrated(): Promise<void> {
  if (!isSupabaseConfigured() || dbDirty) return;
  const ttlMs = IS_VERCEL ? 2000 : 15000;
  if (lastSupabaseHydrateAt > 0 && Date.now() - lastSupabaseHydrateAt < ttlMs) {
    return;
  }
  if (supabaseHydratePromise) {
    await supabaseHydratePromise;
    return;
  }
  supabaseHydratePromise = (async () => {
    try {
      const cloudState = await loadStateFromSupabase();
      if (cloudState && !dbDirty) {
        db = normalizeDB(cloudState);
        writeLocalDBFile();
      }
      lastSupabaseHydrateAt = Date.now();
    } finally {
      supabaseHydratePromise = null;
    }
  })();
  await supabaseHydratePromise;
}

async function flushSupabasePersist(): Promise<void> {
  if (!isSupabaseConfigured() || !dbDirty) return;
  if (supabasePersistPromise) {
    await supabasePersistPromise;
    if (!dbDirty) return;
  }
  supabasePersistPromise = (async () => {
    try {
      while (dbDirty) {
        const gen = dbMutationGen;
        const ok = await saveStateToSupabase(db);
        if (ok && dbMutationGen === gen) {
          dbDirty = false;
          lastSupabaseHydrateAt = Date.now();
          break;
        }
        if (!ok || dbMutationGen === gen) {
          break;
        }
      }
    } finally {
      supabasePersistPromise = null;
    }
  })();
  await supabasePersistPromise;
}

function saveDB() {
  dbMutationGen++;
  dbDirty = true;
  writeLocalDBFile();
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

interface TokenPayload {
  userId: string;
  role: string;
  exp: number;
  email?: string;
  name?: string;
  ownerUid?: string;
}

function signToken(payload: TokenPayload): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function issueUserToken(user: UserRecord): string {
  return signToken({
    userId: user.id,
    role: user.role,
    email: user.email || '',
    name: user.name || '',
    ownerUid: user.ownerUid || '',
    exp: Date.now() + 7 * 24 * 3600 * 1000,
  });
}

function verifyToken(token: string): TokenPayload | null {
  try {
    const [data, sig] = token.split('.');
    if (!data || !sig) return null;
    const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const decoded = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8'));
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > Date.now()) {
    return cachedGoogleCerts.certs;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
      { signal: controller.signal }
    );
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const certs = (await resp.json()) as Record<string, string>;
    const cc = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cc.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.max(60, parseInt(maxAgeMatch[1], 10)) : 3600;
    cachedGoogleCerts = { certs, expiresAt: Date.now() + maxAgeSec * 1000 };
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

async function verifyFirebaseIdToken(idToken: string): Promise<Record<string, any> | null> {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf-8'));
    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    if (header?.alg !== 'RS256' || typeof header?.kid !== 'string') return null;

    const projectId = FIREBASE_APPLET_CONFIG?.projectId || 'adroit-surge-sc9s2';
    const expectedIss = `https://securetoken.google.com/${projectId}`;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      claims?.aud !== projectId ||
      claims?.iss !== expectedIss ||
      typeof claims?.exp !== 'number' ||
      claims.exp <= nowSec ||
      typeof claims?.sub !== 'string' ||
      !claims.sub.trim()
    ) {
      return null;
    }

    const certs = await getGoogleSecureTokenCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(pem, sigBuf)) return null;

    return claims;
  } catch {
    return null;
  }
}

let lastFirestoreHydrateAt = 0;
let firestoreHydratePromise: Promise<void> | null = null;

function parseFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return undefined;
  if ('nullValue' in val) return null;
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const vals = Array.isArray(val.arrayValue?.values) ? val.arrayValue.values : [];
    return vals.map(parseFirestoreValue).filter((x: any) => x !== undefined);
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const obj: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      const parsed = parseFirestoreValue(v);
      if (parsed !== undefined) obj[k] = parsed;
    }
    return obj;
  }
  return undefined;
}

function decodeFirestoreDocument(doc: any): any | null {
  if (!doc || typeof doc !== 'object' || typeof doc.name !== 'string') return null;
  const docId = doc.name.split('/').pop() || '';
  const fields = doc.fields || {};
  const obj: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    const parsed = parseFirestoreValue(v);
    if (parsed !== undefined) obj[k] = parsed;
  }
  if (!obj.id && docId) obj.id = docId;
  return obj;
}

async function fetchFirestoreSingleDoc(col: string, docId: string): Promise<any | null> {
  if (!FIREBASE_APPLET_CONFIG) return null;
  const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_APPLET_CONFIG;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/${encodeURIComponent(col)}/${encodeURIComponent(docId)}${apiKey ? `?key=${encodeURIComponent(apiKey)}` : ''}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) return null;
    const raw = await resp.json();
    return decodeFirestoreDocument(raw);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function queryFirestorePublicCollection(
  col: string,
  whereFilter?: { field: string; value: string | boolean }
): Promise<any[] | null> {
  if (!FIREBASE_APPLET_CONFIG) return null;
  const { projectId, firestoreDatabaseId, apiKey } = FIREBASE_APPLET_CONFIG;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents:runQuery${apiKey ? `?key=${encodeURIComponent(apiKey)}` : ''}`;
  const structuredQuery: any = {
    from: [{ collectionId: col }],
    limit: 500,
  };
  if (whereFilter) {
    structuredQuery.where = {
      fieldFilter: {
        field: { fieldPath: whereFilter.field },
        op: 'EQUAL',
        value:
          typeof whereFilter.value === 'boolean'
            ? { booleanValue: whereFilter.value }
            : { stringValue: String(whereFilter.value) },
      },
    };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const rows = (await resp.json()) as any[];
    if (!Array.isArray(rows)) return null;
    return rows
      .map((r) => decodeFirestoreDocument(r?.document))
      .filter((d): d is Record<string, any> => Boolean(d));
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function getItemTimestampMs(item: any): number {
  const raw = item?.updatedAt || item?.lastUpdatedAt || item?.createdAt || '';
  const ts = raw ? Date.parse(String(raw)) : NaN;
  return Number.isFinite(ts) ? ts : 0;
}

function mergeHydratedCollection<T extends { id?: string }>(
  col: string,
  existing: T[],
  incoming: T[] | null
): { next: T[]; changed: boolean } {
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return { next: existing, changed: false };
  }
  const delSet = deletedIdsByCol.get(col);
  const map = new Map<string, T>();
  for (const item of existing) {
    if (item?.id) map.set(item.id, item);
  }
  let changed = false;
  for (const item of incoming) {
    if (!item?.id) continue;
    if (delSet && delSet.has(item.id)) continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
      changed = true;
    } else {
      const cloudTs = getItemTimestampMs(item);
      const localTs = getItemTimestampMs(prev);
      if (cloudTs > localTs) {
        map.set(item.id, { ...prev, ...item });
        changed = true;
      }
    }
  }
  return { next: Array.from(map.values()), changed };
}

async function ensureFirestorePublicHydrated(force = false): Promise<void> {
  if (!FIREBASE_APPLET_CONFIG) return;
  if (!force && lastFirestoreHydrateAt > 0 && Date.now() - lastFirestoreHydrateAt < 20000) {
    return;
  }
  if (firestoreHydratePromise) {
    await firestoreHydratePromise;
    return;
  }
  firestoreHydratePromise = (async () => {
    try {
      const [
        settingsDoc,
        courses,
        academicBooks,
        readerBooks,
        videoClasses,
        youtubePlaylists,
        clothProducts,
        resources,
        offlineBranches,
        offlineBatches,
        exams,
        posts,
        notifications,
        entertainmentVideos,
        entertainmentSeries,
        entertainmentEpisodes,
        skillCategories,
        skillSubmissions,
        publicProfiles,
      ] = await Promise.all([
        fetchFirestoreSingleDoc('academy_settings', 'main'),
        queryFirestorePublicCollection('courses', { field: 'status', value: 'Published' }),
        queryFirestorePublicCollection('academic_books', { field: 'status', value: 'Published' }),
        queryFirestorePublicCollection('reader_books', { field: 'status', value: 'Published' }),
        queryFirestorePublicCollection('video_classes'),
        queryFirestorePublicCollection('youtube_playlists'),
        queryFirestorePublicCollection('cloth_products'),
        queryFirestorePublicCollection('resources'),
        queryFirestorePublicCollection('offline_branches'),
        queryFirestorePublicCollection('offline_batches'),
        queryFirestorePublicCollection('exams'),
        queryFirestorePublicCollection('posts', { field: 'status', value: 'Published' }),
        queryFirestorePublicCollection('notifications', { field: 'audience', value: 'All' }),
        queryFirestorePublicCollection('entertainment_videos', { field: 'publishStatus', value: 'Published' }),
        queryFirestorePublicCollection('entertainment_series', { field: 'publishStatus', value: 'Published' }),
        queryFirestorePublicCollection('entertainment_episodes', { field: 'publishStatus', value: 'Published' }),
        queryFirestorePublicCollection('skill_categories'),
        queryFirestorePublicCollection('skill_submissions', { field: 'moderationStatus', value: 'Approved' }),
        queryFirestorePublicCollection('public_profiles', { field: 'showProfilePublicly', value: true }),
      ]);

      let dirty = false;

      if (settingsDoc) {
        const s = db.academySettings;
        const hero =
          settingsDoc.heroCover &&
          settingsDoc.heroCover !== '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png'
            ? settingsDoc.heroCover
            : s.heroCover;
        db.academySettings = {
          ...s,
          name: settingsDoc.name || s.name,
          tagline: settingsDoc.tagline ?? s.tagline,
          logo: settingsDoc.logo || s.logo,
          heroCover: hero,
          hotline: settingsDoc.hotline ?? s.hotline,
          supportEmail: settingsDoc.supportEmail ?? s.supportEmail,
          mainAddress: settingsDoc.mainAddress ?? s.mainAddress,
          aboutText: settingsDoc.aboutText ?? s.aboutText,
          paymentBkash: settingsDoc.paymentBkash ?? s.paymentBkash,
          paymentNagad: settingsDoc.paymentNagad ?? s.paymentNagad,
          paymentRocket: settingsDoc.paymentRocket ?? s.paymentRocket,
          paymentBank: settingsDoc.paymentBank ?? s.paymentBank,
          bookAppUrl: settingsDoc.bookAppUrl ?? s.bookAppUrl,
          maleTeacherAvatar: settingsDoc.maleTeacherAvatar || s.maleTeacherAvatar,
          femaleTeacherAvatar: settingsDoc.femaleTeacherAvatar || s.femaleTeacherAvatar,
        };
        if (settingsDoc.featuredHeroMode) {
          db.entertainmentFeaturedContent = {
            ...DEFAULT_ENTERTAINMENT_FEATURED,
            ...db.entertainmentFeaturedContent,
            heroMode: settingsDoc.featuredHeroMode,
            heroVideoId: settingsDoc.featuredHeroVideoId || '',
            heroSeriesId: settingsDoc.featuredHeroSeriesId || '',
            customHeadline: settingsDoc.featuredHeadline || DEFAULT_ENTERTAINMENT_FEATURED.customHeadline,
            customSubtitle: settingsDoc.featuredSubtitle || DEFAULT_ENTERTAINMENT_FEATURED.customSubtitle,
            customBackdropUrl: settingsDoc.featuredBackdropUrl || DEFAULT_ENTERTAINMENT_FEATURED.customBackdropUrl,
          };
        }
        dirty = true;
      }

      const applyCol = (
        col: string,
        key: keyof DBState,
        incoming: any[] | null
      ) => {
        const current = Array.isArray(db[key]) ? (db[key] as any[]) : [];
        const res = mergeHydratedCollection(col, current, incoming);
        if (res.changed) {
          (db as any)[key] = res.next;
          dirty = true;
        }
      };

      applyCol('courses', 'courses', courses);
      applyCol('academic_books', 'academicBooks', academicBooks);
      applyCol('reader_books', 'readerBooks', readerBooks);
      applyCol('video_classes', 'videoClasses', videoClasses);
      applyCol('youtube_playlists', 'youtubePlaylists', youtubePlaylists);
      applyCol('cloth_products', 'clothProducts', clothProducts);
      applyCol('resources', 'resources', resources);
      applyCol('offline_branches', 'offlineBranches', offlineBranches);
      applyCol('offline_batches', 'offlineBatches', offlineBatches);
      applyCol('exams', 'exams', exams);
      applyCol('posts', 'posts', posts);
      applyCol('notifications', 'notifications', notifications);
      applyCol('entertainment_videos', 'entertainmentVideos', entertainmentVideos);
      applyCol('entertainment_series', 'entertainmentSeries', entertainmentSeries);
      applyCol('entertainment_episodes', 'entertainmentEpisodes', entertainmentEpisodes);
      applyCol('skill_categories', 'skillCategories', skillCategories);
      applyCol('skill_submissions', 'skillSubmissions', skillSubmissions);

      if (Array.isArray(publicProfiles) && publicProfiles.length > 0) {
        const userMap = new Map<string, UserRecord>();
        for (const u of db.users) userMap.set(u.id, u);
        for (const p of publicProfiles) {
          if (!p?.id || !p?.name || userMap.has(p.id)) continue;
          const restoredRole: 'Student' | 'Teacher' = p.role === 'Teacher' ? 'Teacher' : 'Student';
          userMap.set(p.id, {
            id: p.id,
            ownerUid: p.ownerUid,
            name: p.name,
            email: '',
            mobile: '',
            role: restoredRole,
            fatherName: '',
            motherName: '',
            institution: p.institution || '',
            classLevel: p.classLevel || (restoredRole === 'Teacher' ? 'Instructor' : 'HSC'),
            department: ['Science', 'Arts', 'Commerce', 'Humanities'].includes(p.department) ? p.department : 'Science',
            board: p.board || 'Dhaka',
            session: p.session || '2026',
            address: '',
            avatar: p.avatar || '',
            coverPhoto: p.coverPhoto || '',
            bio: p.bio || '',
            dreams: p.dreams || '',
            bestSubjects: Array.isArray(p.bestSubjects) ? p.bestSubjects : [],
            skills: Array.isArray(p.skills) ? p.skills : [],
            achievements: Array.isArray(p.achievements) ? p.achievements : [],
            ...(restoredRole === 'Teacher'
              ? {
                  teacherApproved: true,
                  designation: p.designation || 'শিক্ষক (Faculty Instructor)',
                  experience: p.experience || '',
                  qualifications: p.qualifications || '',
                  subjects: Array.isArray(p.subjects) ? p.subjects : [],
                }
              : {}),
            enrolledCourses: [],
            purchasedBooks: [],
            enrolledBatches: [],
            guardianConsent: true,
            privacy: {
              showProfilePublicly: p.showProfilePublicly !== false,
              showAvatarPublicly: p.showAvatarPublicly !== false,
              showInstitution: p.showInstitution !== false,
              showAchievements: p.showAchievements !== false,
            },
            createdAt: p.createdAt || new Date().toISOString(),
          });
          dirty = true;
        }
        db.users = Array.from(userMap.values());
      }

      if (dirty) {
        writeLocalDBFile();
      }
      lastFirestoreHydrateAt = Date.now();
    } finally {
      firestoreHydratePromise = null;
    }
  })();
  await firestoreHydratePromise;
}

const otpStore = new Map<string, { code: string; expiresAt: number }>();

function sanitizeUser(u: UserRecord) {
  const { passwordHash, ...safe } = u;
  return safe;
}

function addAuditLog(actor: string, action: string) {
  db.auditLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    action,
    timestamp: new Date().toISOString(),
  });
  if (db.auditLogs.length > 200) db.auditLogs.length = 200;
  saveDB();
}

interface AuthRequest extends Request {
  authUser?: UserRecord;
}

function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ success: false, message: 'অনুগ্রহ করে প্রথমে লগইন করুন।' });
  }
  const payload = verifyToken(token);
  if (!payload) {
    return res.status(401).json({ success: false, message: 'সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।' });
  }
  let user =
    db.users.find((u) => u.id === payload.userId) ||
    (payload.email ? db.users.find((u) => u.email.trim().toLowerCase() === payload.email!.trim().toLowerCase()) : undefined) ||
    (payload.ownerUid ? db.users.find((u) => u.ownerUid && u.ownerUid === payload.ownerUid) : undefined);

  if (!user && payload.userId) {
    const safeRole: 'Student' | 'Teacher' | 'Admin' =
      payload.role === 'Admin' && isAuthorizedAdminEmail(payload.email)
        ? 'Admin'
        : payload.role === 'Teacher'
        ? 'Teacher'
        : 'Student';
    const cleanEmail = (payload.email || '').trim().toLowerCase();
    user = {
      id: payload.userId,
      ownerUid: payload.ownerUid || undefined,
      name: payload.name || (cleanEmail ? cleanEmail.split('@')[0] : 'Excellence Member'),
      email: cleanEmail,
      mobile: '',
      role: safeRole,
      fatherName: '',
      motherName: '',
      institution: safeRole === 'Admin' ? db.academySettings.name : '',
      classLevel: safeRole === 'Admin' ? 'Administration' : safeRole === 'Teacher' ? 'Instructor' : 'HSC',
      department: 'Science',
      board: 'Dhaka',
      session: '2026',
      address: '',
      avatar: safeRole === 'Admin' ? db.academySettings.logo : '',
      bio: '',
      dreams: '',
      bestSubjects: [],
      skills: [],
      achievements: [],
      ...(safeRole === 'Teacher' ? { teacherApproved: true, designation: 'শিক্ষক (Faculty Instructor)', subjects: [] } : {}),
      enrolledCourses: [],
      purchasedBooks: [],
      enrolledBatches: [],
      guardianConsent: true,
      privacy: {
        showProfilePublicly: safeRole !== 'Admin',
        showAvatarPublicly: safeRole !== 'Admin',
        showInstitution: safeRole !== 'Admin',
        showAchievements: safeRole !== 'Admin',
      },
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);
    saveDB();
  }

  if (!user) {
    return res.status(401).json({ success: false, message: 'অ্যাকাউন্ট পাওয়া যায়নি।' });
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  const isAuthorizedAdmin =
    req.authUser.role === 'Admin' && isAuthorizedAdminEmail(req.authUser.email);
  if (!isAuthorizedAdmin) {
    return res.status(403).json({ success: false, message: 'শুধুমাত্র অনুমোদিত সুপার অ্যাডমিন এই অংশটি ব্যবহার করতে পারবেন।' });
  }
  next();
}

function requireTeacherOrAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  const isAuthorized =
    (req.authUser.role === 'Admin' && isAuthorizedAdminEmail(req.authUser.email)) ||
    req.authUser.role === 'Teacher';
  if (!isAuthorized) {
    return res.status(403).json({ success: false, message: 'Teacher or Admin permission required.' });
  }
  next();
}

function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isSafeExternalFetchUrl(url: string): boolean {
  if (!isSafeHttpUrl(url)) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return id && id.length >= 6 ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') {
        return parsed.searchParams.get('v');
      }
      if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/live/')) {
        const parts = parsed.pathname.split('/').filter(Boolean);
        return parts[1] || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

function extractYouTubePlaylistId(input: string): string | null {
  const raw = String(input || '').trim();
  if (!raw) return null;
  if (/^(PL|UU|FL|LL|OLAK|RDCLAK)[a-zA-Z0-9_-]{8,120}$/.test(raw)) {
    return raw;
  }
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (!['youtube.com', 'm.youtube.com', 'youtu.be', 'music.youtube.com'].includes(host)) {
      return null;
    }
    const listId = parsed.searchParams.get('list');
    if (listId && /^[a-zA-Z0-9_-]{8,120}$/.test(listId)) {
      return listId;
    }
    return null;
  } catch {
    return null;
  }
}

function parseIsoDurationToDisplay(iso: string): string {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(String(iso || '').trim());
  if (!m) return '';
  const h = parseInt(m[1] || '0', 10);
  const min = parseInt(m[2] || '0', 10);
  const sec = parseInt(m[3] || '0', 10);
  if (h === 0 && min === 0 && sec === 0) return '';
  if (h > 0) {
    return `${h}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${min}:${String(sec).padStart(2, '0')}`;
}

function deleteLocalMediaFileIfOwned(storageUrl?: string | null): void {
  const raw = String(storageUrl || '').trim();
  if (!raw.startsWith('/api/entertainment/media/')) return;
  const filename = path.basename(raw.slice('/api/entertainment/media/'.length));
  if (!/^[a-zA-Z0-9._-]+\.(mp4|webm|mov)$/i.test(filename)) return;
  try {
    const resolved = path.resolve(ENT_UPLOAD_DIR, filename);
    if (resolved.startsWith(ENT_UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // ignore file unlink errors cleanly
  }
}

function sanitizeMediaValue(val: unknown, allowPdf = false): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  // Guard max upload payload size (~7MB encoded string max per single media field)
  if (trimmed.length > 7_500_000) return '';
  if (
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/api/entertainment/media/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed;
  }
  if (allowPdf && (trimmed.startsWith('data:application/pdf') || trimmed.startsWith('data:text/plain'))) {
    return trimmed;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

function sanitizeText(val: unknown, maxLen = 5000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function enrichSkillSubmissionForPublic(sub: any) {
  const owner = db.users.find((u) => u.id === sub.ownerId);
  const showAvatar = owner ? owner.privacy?.showAvatarPublicly !== false && owner.guardianConsent : true;
  const showInst = owner ? owner.privacy?.showInstitution !== false : true;
  return {
    ...sub,
    ownerName: owner ? owner.name : sub.ownerName || 'শিক্ষার্থী',
    ownerAvatar: showAvatar && owner ? owner.avatar || '' : '',
    ownerClass: owner ? owner.classLevel || '' : sub.ownerClass || '',
    ownerInstitution: showInst && owner ? owner.institution || '' : '',
  };
}

function sanitizeSkillDetailsPayload(body: any) {
  const out: any = {};
  if (body.bookDetails && typeof body.bookDetails === 'object') {
    out.bookDetails = {
      bookTitle: sanitizeText(body.bookDetails.bookTitle, 200),
      authorName: sanitizeText(body.bookDetails.authorName, 160),
      bookCover: sanitizeMediaValue(body.bookDetails.bookCover, false),
      bookDescription: sanitizeText(body.bookDetails.bookDescription, 3000),
      bookCategory: sanitizeText(body.bookDetails.bookCategory, 120),
      pdfFile: sanitizeMediaValue(body.bookDetails.pdfFile, true),
      publishDate: sanitizeText(body.bookDetails.publishDate, 40),
      readLink: isSafeHttpUrl(String(body.bookDetails.readLink || '').trim())
        ? String(body.bookDetails.readLink).trim()
        : '',
    };
  }
  if (body.productDetails && typeof body.productDetails === 'object') {
    out.productDetails = {
      productName: sanitizeText(body.productDetails.productName, 200),
      productImage: sanitizeMediaValue(body.productDetails.productImage, false),
      productDescription: sanitizeText(body.productDetails.productDescription, 3000),
      productCategory: sanitizeText(body.productDetails.productCategory, 120),
      price: Math.max(0, Number(body.productDetails.price) || 0),
      availability: sanitizeText(body.productDetails.availability || 'বিক্রয়ের জন্য উপলব্ধ', 80),
      businessName: sanitizeText(body.productDetails.businessName, 160),
      deliveryInfo: sanitizeText(body.productDetails.deliveryInfo, 600),
      contactChannel: sanitizeText(body.productDetails.contactChannel, 200),
    };
  }
  if (body.serviceDetails && typeof body.serviceDetails === 'object') {
    out.serviceDetails = {
      serviceName: sanitizeText(body.serviceDetails.serviceName, 200),
      serviceDescription: sanitizeText(body.serviceDetails.serviceDescription, 3000),
      pricingType: sanitizeText(body.serviceDetails.pricingType || 'আলোচনা সাপেক্ষে', 100),
      priceAmount: Math.max(0, Number(body.serviceDetails.priceAmount) || 0),
      workSample: sanitizeMediaValue(body.serviceDetails.workSample, true),
      deliveryTime: sanitizeText(body.serviceDetails.deliveryTime, 120),
      availability: sanitizeText(body.serviceDetails.availability || 'সার্ভিস চালু', 80),
      experience: sanitizeText(body.serviceDetails.experience, 300),
    };
  }
  if (body.projectDetails && typeof body.projectDetails === 'object') {
    out.projectDetails = {
      projectName: sanitizeText(body.projectDetails.projectName, 200),
      techStack: sanitizeText(body.projectDetails.techStack, 400),
      projectDescription: sanitizeText(body.projectDetails.projectDescription, 3000),
      screenshot: sanitizeMediaValue(body.projectDetails.screenshot, false),
      liveDemoUrl: isSafeHttpUrl(String(body.projectDetails.liveDemoUrl || '').trim())
        ? String(body.projectDetails.liveDemoUrl).trim()
        : '',
      githubOrPortfolioUrl: isSafeHttpUrl(String(body.projectDetails.githubOrPortfolioUrl || '').trim())
        ? String(body.projectDetails.githubOrPortfolioUrl).trim()
        : '',
      projectStatus: sanitizeText(body.projectDetails.projectStatus || 'সম্পন্ন', 80),
    };
  }
  if (body.writingDetails && typeof body.writingDetails === 'object') {
    out.writingDetails = {
      writingTitle: sanitizeText(body.writingDetails.writingTitle, 250),
      writingCategory: sanitizeText(body.writingDetails.writingCategory, 120),
      fullContent: sanitizeText(body.writingDetails.fullContent, 25000),
      coverImage: sanitizeMediaValue(body.writingDetails.coverImage, false),
      authorName: sanitizeText(body.writingDetails.authorName, 160),
      publishDate: sanitizeText(body.writingDetails.publishDate, 40),
    };
  }
  if (body.designMediaDetails && typeof body.designMediaDetails === 'object') {
    out.designMediaDetails = {
      workName: sanitizeText(body.designMediaDetails.workName, 200),
      designType: sanitizeText(body.designMediaDetails.designType, 120),
      mediaUrl: sanitizeMediaValue(body.designMediaDetails.mediaUrl, false),
      softwareUsed: sanitizeText(body.designMediaDetails.softwareUsed, 300),
      workDescription: sanitizeText(body.designMediaDetails.workDescription, 3000),
      portfolioLink: isSafeHttpUrl(String(body.designMediaDetails.portfolioLink || '').trim())
        ? String(body.designMediaDetails.portfolioLink).trim()
        : '',
    };
  }
  return out;
}

function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, supabase: isSupabaseConfigured(), vercel: IS_VERCEL });
  });

  // Hydrate from Supabase before handling API routes & flush mutations before returning response
  app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (isSupabaseConfigured()) {
        await ensureSupabaseHydrated();
      }
    } catch {
      // continue cleanly even if initial cloud read fails
    }

    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origJson = res.json.bind(res);
      res.json = ((body?: any) => {
        if (dbDirty && isSupabaseConfigured()) {
          flushSupabasePersist()
            .catch((err) => console.error('Supabase persist flush error:', err))
            .finally(() => origJson(body));
          return res;
        }
        return origJson(body);
      }) as any;
    }
    next();
  });

  // Real-time Server-Sent Events stream for instant public catalog updates across all clients
  app.get('/api/public/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    publicStreamClients.add(res);
    res.write(': connected\n\n');

    const pingTimer = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(pingTimer);
        publicStreamClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(pingTimer);
      publicStreamClients.delete(res);
    });
  });

  // Public state — strictly NO private PII, NO audit logs, NO payment records, NO answer keys
  app.get('/api/public/state', async (_req, res) => {
    await ensureFirestorePublicHydrated(lastFirestoreHydrateAt === 0).catch(() => {});
    const teachers = db.users
      .filter((u) => u.role === 'Teacher')
      .map((t) => ({
        id: t.id,
        name: t.name,
        avatar: t.avatar,
        institution: t.institution,
        designation: t.designation || 'Faculty Instructor',
        experience: t.experience || '',
        qualifications: t.qualifications || '',
        subjects: t.subjects || [],
        bio: t.bio,
        achievements: t.achievements || [],
      }));

    const students = db.users
      .filter((u) => u.role === 'Student' && u.privacy?.showProfilePublicly !== false)
      .map((s) => ({
        id: s.id,
        name: s.name,
        avatar: s.privacy?.showAvatarPublicly !== false && s.guardianConsent ? s.avatar : '',
        coverPhoto: s.privacy?.showAvatarPublicly !== false && s.guardianConsent ? (s.coverPhoto || '') : '',
        institution: s.privacy?.showInstitution !== false ? s.institution : '',
        classLevel: s.classLevel,
        department: s.department,
        board: s.board,
        session: s.session,
        bio: s.bio,
        dreams: s.dreams,
        bestSubjects: s.bestSubjects || [],
        skills: s.skills || [],
        achievements: s.privacy?.showAchievements !== false ? s.achievements || [] : [],
      }));

    const publicExams = db.exams.map((ex) => ({
      ...ex,
      questions: Array.isArray(ex.questions)
        ? ex.questions.map((q: any) => ({
            id: q.id,
            question: q.question,
            options: q.options,
          }))
        : [],
    }));

    const approvedSkillWorks = (db.skillSubmissions || [])
      .filter((s) => s.moderationStatus === 'Approved')
      .map(enrichSkillSubmissionForPublic);

    const publishedEntertainmentVideos = (db.entertainmentVideos || []).filter(
      (v) => v.publishStatus === 'Published'
    );
    const publishedEntertainmentSeries = (db.entertainmentSeries || []).filter(
      (s) => s.publishStatus === 'Published'
    );
    const publishedEntertainmentEpisodes = (db.entertainmentEpisodes || []).filter(
      (e) => e.publishStatus === 'Published'
    );

    res.json({
      academySettings: db.academySettings,
      courses: db.courses.filter((c) => c.status === 'Published'),
      academicBooks: db.academicBooks.filter((b) => b.status === 'Published'),
      readerBooks: db.readerBooks.filter((b) => b.status !== 'Hidden'),
      videoClasses: db.videoClasses || [],
      clothProducts: db.clothProducts || [],
      resources: db.resources,
      offlineBranches: db.offlineBranches,
      offlineBatches: db.offlineBatches,
      exams: publicExams,
      posts: db.posts,
      notifications: db.notifications.filter((n) => n.audience === 'All' || !n.audience),
      teachers,
      students,
      skillCategories: db.skillCategories || [],
      skillSubmissions: approvedSkillWorks,
      entertainmentCategories: db.entertainmentCategories || [],
      entertainmentVideos: publishedEntertainmentVideos,
      entertainmentSeries: publishedEntertainmentSeries,
      entertainmentEpisodes: publishedEntertainmentEpisodes,
      entertainmentFeaturedContent: db.entertainmentFeaturedContent || DEFAULT_ENTERTAINMENT_FEATURED,
      youtubePlaylists: db.youtubePlaylists || [],
      stats: {
        totalStudents: db.users.filter((u) => u.role === 'Student').length,
        totalTeachers: teachers.length,
        totalCourses: db.courses.filter((c) => c.status === 'Published').length,
        totalBooks: db.academicBooks.filter((b) => b.status === 'Published').length + db.readerBooks.length,
        totalSkillWorks: approvedSkillWorks.length,
        totalEntertainmentVideos: publishedEntertainmentVideos.length + publishedEntertainmentEpisodes.length,
      },
    });
  });

  // ================= STUDENT SKILLS & ENTREPRENEURSHIP PUBLIC + USER APIS =================

  // Search, filter & paginate approved student skill works
  app.get('/api/skills', async (req, res) => {
    await ensureFirestorePublicHydrated(lastFirestoreHydrateAt === 0).catch(() => {});
    const q = String(req.query.q || '').trim().toLowerCase();
    const categoryGroupId = String(req.query.categoryGroupId || '').trim();
    const skill = String(req.query.skill || '').trim().toLowerCase();
    const workType = String(req.query.workType || '').trim();
    const sort = String(req.query.sort || 'newest');
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));

    let items = (db.skillSubmissions || [])
      .filter((s) => s.moderationStatus === 'Approved')
      .map(enrichSkillSubmissionForPublic);

    if (categoryGroupId && categoryGroupId !== 'All') {
      items = items.filter((s) => s.categoryGroupId === categoryGroupId);
    }
    if (skill) {
      items = items.filter((s) => String(s.specificSkill || '').toLowerCase().includes(skill));
    }
    if (workType && workType !== 'All') {
      items = items.filter((s) => s.workType === workType);
    }
    if (q) {
      items = items.filter((s) => {
        const hay = [
          s.title,
          s.ownerName,
          s.specificSkill,
          s.categoryName,
          s.workType,
          s.description,
          s.productDetails?.productName,
          s.serviceDetails?.serviceName,
          s.bookDetails?.bookTitle,
          s.projectDetails?.projectName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    if (sort === 'popular') {
      items.sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0));
    } else {
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const total = items.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = items.slice((page - 1) * limit, page * limit);

    res.json({
      success: true,
      items: paged,
      total,
      page,
      totalPages,
      categories: db.skillCategories || [],
    });
  });

  // Student Digital Portfolio Page API (privacy-safe)
  app.get('/api/skills/portfolio/:userId', (req, res) => {
    const targetUser = db.users.find((u) => u.id === req.params.userId);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'শিক্ষার্থীর পোর্টফোলিও পাওয়া যায়নি।' });
    }

    // Check optional Bearer token for owner/admin preview
    let callerId = '';
    let callerIsAdmin = false;
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (token) {
      const payload = verifyToken(token);
      if (payload) {
        callerId = payload.userId;
        callerIsAdmin = payload.role === 'Admin';
      }
    }
    const isOwnerView = callerId === targetUser.id || callerIsAdmin;

    const showAvatar = targetUser.privacy?.showAvatarPublicly !== false && targetUser.guardianConsent;
    const showInst = targetUser.privacy?.showInstitution !== false;
    const showAch = targetUser.privacy?.showAchievements !== false;

    const profile = {
      id: targetUser.id,
      name: targetUser.name,
      role: targetUser.role,
      avatar: showAvatar || isOwnerView ? targetUser.avatar : '',
      coverPhoto: showAvatar || isOwnerView ? targetUser.coverPhoto || '' : '',
      institution: showInst || isOwnerView ? targetUser.institution : '',
      classLevel: targetUser.classLevel,
      department: targetUser.department,
      board: targetUser.board,
      session: targetUser.session,
      bio: targetUser.bio,
      dreams: targetUser.dreams,
      skills: targetUser.skills || [],
      bestSubjects: targetUser.bestSubjects || [],
      achievements: showAch || isOwnerView ? targetUser.achievements || [] : [],
      experience: targetUser.experience || '',
      qualifications: targetUser.qualifications || '',
    };

    const works = (db.skillSubmissions || [])
      .filter((s) => s.ownerId === targetUser.id && (isOwnerView || s.moderationStatus === 'Approved'))
      .map(enrichSkillSubmissionForPublic)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ success: true, profile, works, isOwnerView });
  });

  // Track view count on approved skill work
  app.post('/api/skills/:id/view', (req, res) => {
    const sub = (db.skillSubmissions || []).find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ success: false });
    sub.views = (Number(sub.views) || 0) + 1;
    saveDB();
    res.json({ success: true, views: sub.views });
  });

  // Logged-in user's own skills submissions & custom skill requests
  app.get('/api/skills/my', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const submissions = (db.skillSubmissions || [])
      .filter((s) => s.ownerId === user.id)
      .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime());
    const customSkillRequests = (db.customSkillRequests || []).filter((r) => r.userId === user.id);
    res.json({ success: true, submissions, customSkillRequests });
  });

  // Create new skill / service / product / book / project submission
  app.post('/api/skills', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};

    const title = sanitizeText(body.title, 220);
    const workType = sanitizeText(body.workType, 80);
    const categoryGroupId = sanitizeText(body.categoryGroupId, 60);
    const specificSkill = sanitizeText(body.specificSkill, 150);
    const description = sanitizeText(body.description, 10000);
    const declarationAccepted = Boolean(body.declarationAccepted);
    const saveAsDraft = Boolean(body.saveAsDraft);

    if (!title || !workType || !specificSkill || !description) {
      return res.status(400).json({
        success: false,
        message: 'কাজের শিরোনাম, ধরন, নির্দিষ্ট দক্ষতা এবং বিস্তারিত বিবরণ দেওয়া বাধ্যতামূলক।',
      });
    }
    if (!declarationAccepted) {
      return res.status(400).json({
        success: false,
        message: 'অনুগ্রহ করে মালিকানা ও অনুমতির ঘোষণাটি নিশ্চিত করুন।',
      });
    }

    const requiresGuardian = ['পণ্য বিক্রি', 'ব্যবসায়িক উদ্যোগ', 'সার্ভিস প্রদান', 'ডিজিটাল পণ্য'].includes(workType);
    const guardianApproved = Boolean(body.guardianApproved) || Boolean(user.guardianConsent);
    if (requiresGuardian && !guardianApproved && user.role === 'Student') {
      return res.status(400).json({
        success: false,
        message: 'ব্যবসা, পণ্য বা সার্ভিস প্রকাশের জন্য অভিভাবকের সম্মতি নিশ্চিত করা প্রয়োজন।',
      });
    }

    const catGroup = (db.skillCategories || []).find((g) => g.id === categoryGroupId);
    const galleryImages = Array.isArray(body.galleryImages)
      ? body.galleryImages.map((img: any) => sanitizeMediaValue(img, false)).filter(Boolean).slice(0, 8)
      : [];

    const moderationStatus = saveAsDraft
      ? 'Draft'
      : user.role === 'Admin'
      ? 'Approved'
      : 'Pending';

    const now = new Date().toISOString();
    const submission = {
      id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ownerUid: user.ownerUid || user.id,
      ownerId: user.id,
      ownerName: user.name,
      ownerAvatar: user.avatar || '',
      ownerClass: user.classLevel || '',
      ownerInstitution: user.institution || '',
      title,
      workType,
      categoryGroupId: catGroup ? catGroup.id : categoryGroupId || 'cat-P',
      categoryName: catGroup ? catGroup.nameBn : sanitizeText(body.categoryName || 'অন্যান্য আয়যোগ্য দক্ষতা', 120),
      specificSkill,
      description,
      coverImage: sanitizeMediaValue(body.coverImage, false),
      galleryImages,
      videoDemoUrl: isSafeHttpUrl(String(body.videoDemoUrl || '').trim()) ? String(body.videoDemoUrl).trim() : '',
      portfolioUrl: isSafeHttpUrl(String(body.portfolioUrl || '').trim()) ? String(body.portfolioUrl).trim() : '',
      completedDate: sanitizeText(body.completedDate, 40),
      workStatus: sanitizeText(body.workStatus || 'সম্পন্ন', 60),
      proofSample: sanitizeMediaValue(body.proofSample, true) || sanitizeText(body.proofSample, 1000),
      extraNotes: sanitizeText(body.extraNotes, 2000),
      declarationAccepted: true,
      guardianApproved,
      safeContactNote: sanitizeText(body.safeContactNote, 300),
      moderationStatus,
      moderationNote: '',
      featured: false,
      views: 0,
      ...sanitizeSkillDetailsPayload(body),
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(db.skillSubmissions)) db.skillSubmissions = [];
    db.skillSubmissions.unshift(submission);

    // Automatically add specificSkill to user's profile skills list if not present
    if (!Array.isArray(user.skills)) user.skills = [];
    if (specificSkill && !user.skills.includes(specificSkill)) {
      user.skills.push(specificSkill);
    }

    addAuditLog(user.name, `Submitted skill work "${submission.title}" (${moderationStatus})`);
    if (moderationStatus === 'Approved') {
      broadcastPublicUpdate('skills', 'created');
    }
    res.json({
      success: true,
      submission: enrichSkillSubmissionForPublic(submission),
      message:
        moderationStatus === 'Draft'
          ? 'কাজটি খসড়া (Draft) হিসেবে সংরক্ষণ করা হয়েছে।'
          : moderationStatus === 'Approved'
          ? 'কাজটি সফলভাবে প্রকাশিত হয়েছে!'
          : 'আপনার কাজটি জমা হয়েছে! অ্যাডমিন অনুমোদনের পর এটি সবার জন্য প্রদর্শিত হবে।',
    });
  });

  // Update, archive, restore own skill submission (or Admin)
  app.put('/api/skills/:id', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const sub = (db.skillSubmissions || []).find((s) => s.id === req.params.id);
    if (!sub) {
      return res.status(404).json({ success: false, message: 'কাজটি খুঁজে পাওয়া যায়নি।' });
    }
    const isAdminUser = user.role === 'Admin' && isAuthorizedAdminEmail(user.email);
    if (sub.ownerId !== user.id && !isAdminUser) {
      return res.status(403).json({ success: false, message: 'শুধুমাত্র নিজের পোস্ট সম্পাদনা করতে পারবেন।' });
    }

    const body = req.body || {};
    if (body.action === 'archive') {
      sub.moderationStatus = 'Archived';
      sub.updatedAt = new Date().toISOString();
      saveDB();
      return res.json({ success: true, submission: enrichSkillSubmissionForPublic(sub), message: 'কাজটি আর্কাইভ করা হয়েছে।' });
    }
    if (body.action === 'restore') {
      sub.moderationStatus = isAdminUser ? 'Approved' : 'Pending';
      sub.updatedAt = new Date().toISOString();
      saveDB();
      return res.json({ success: true, submission: enrichSkillSubmissionForPublic(sub), message: 'কাজটি পুনরায় প্রকাশের জন্য পাঠানো হয়েছে।' });
    }

    if (typeof body.title === 'string' && body.title.trim()) sub.title = sanitizeText(body.title, 220);
    if (typeof body.workType === 'string' && body.workType.trim()) sub.workType = sanitizeText(body.workType, 80);
    if (typeof body.categoryGroupId === 'string') {
      const catGroup = (db.skillCategories || []).find((g) => g.id === body.categoryGroupId);
      sub.categoryGroupId = catGroup ? catGroup.id : sanitizeText(body.categoryGroupId, 60);
      sub.categoryName = catGroup ? catGroup.nameBn : sanitizeText(body.categoryName || sub.categoryName, 120);
    }
    if (typeof body.specificSkill === 'string' && body.specificSkill.trim()) sub.specificSkill = sanitizeText(body.specificSkill, 150);
    if (typeof body.description === 'string' && body.description.trim()) sub.description = sanitizeText(body.description, 10000);
    if (typeof body.coverImage === 'string') {
      const cleanCover = sanitizeMediaValue(body.coverImage, false);
      if (cleanCover || body.coverImage === '') sub.coverImage = cleanCover;
    }
    if (Array.isArray(body.galleryImages)) {
      sub.galleryImages = body.galleryImages.map((img: any) => sanitizeMediaValue(img, false)).filter(Boolean).slice(0, 8);
    }
    if (typeof body.videoDemoUrl === 'string') {
      sub.videoDemoUrl = isSafeHttpUrl(body.videoDemoUrl.trim()) ? body.videoDemoUrl.trim() : '';
    }
    if (typeof body.portfolioUrl === 'string') {
      sub.portfolioUrl = isSafeHttpUrl(body.portfolioUrl.trim()) ? body.portfolioUrl.trim() : '';
    }
    if (typeof body.completedDate === 'string') sub.completedDate = sanitizeText(body.completedDate, 40);
    if (typeof body.workStatus === 'string') sub.workStatus = sanitizeText(body.workStatus, 60);
    if (typeof body.proofSample === 'string') {
      sub.proofSample = sanitizeMediaValue(body.proofSample, true) || sanitizeText(body.proofSample, 1000);
    }
    if (typeof body.extraNotes === 'string') sub.extraNotes = sanitizeText(body.extraNotes, 2000);
    if (typeof body.safeContactNote === 'string') sub.safeContactNote = sanitizeText(body.safeContactNote, 300);

    Object.assign(sub, sanitizeSkillDetailsPayload(body));

    if (body.saveAsDraft) {
      sub.moderationStatus = 'Draft';
    } else if (!isAdminUser && (sub.moderationStatus === 'Rejected' || sub.moderationStatus === 'Draft')) {
      sub.moderationStatus = 'Pending';
    }
    sub.updatedAt = new Date().toISOString();

    addAuditLog(user.name, `Updated skill work "${sub.title}"`);
    res.json({
      success: true,
      submission: enrichSkillSubmissionForPublic(sub),
      message: 'কাজের তথ্য সফলভাবে আপডেট করা হয়েছে!',
    });
  });

  // Delete own skill submission (or Admin)
  app.delete('/api/skills/:id', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const idx = (db.skillSubmissions || []).findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'কাজটি পাওয়া যায়নি।' });

    const sub = db.skillSubmissions[idx];
    const isAdminUser = user.role === 'Admin' && isAuthorizedAdminEmail(user.email);
    if (sub.ownerId !== user.id && !isAdminUser) {
      return res.status(403).json({ success: false, message: 'এই কাজটি মোছার অনুমতি আপনার নেই।' });
    }

    const [removed] = db.skillSubmissions.splice(idx, 1);
    markDocDeleted('skill_submissions', removed.id);
    addAuditLog(user.name, `Deleted skill work "${removed.title}"`);
    broadcastPublicUpdate('skills', 'deleted');
    res.json({ success: true, message: 'কাজটি মুছে ফেলা হয়েছে।' });
  });

  // Request a new custom skill category/name
  app.post('/api/skills/custom-category-request', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const skillName = sanitizeText(req.body?.skillName, 120);
    const categoryGroupId = sanitizeText(req.body?.categoryGroupId || 'cat-P', 60);
    const reason = sanitizeText(req.body?.reason, 500);

    if (!skillName) {
      return res.status(400).json({ success: false, message: 'নতুন দক্ষতার নাম লিখুন।' });
    }
    const catGroup = (db.skillCategories || []).find((g) => g.id === categoryGroupId);
    const requestItem = {
      id: `req-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      categoryGroupId: catGroup ? catGroup.id : 'cat-P',
      categoryGroupName: catGroup ? catGroup.nameBn : 'অন্যান্য আয়যোগ্য দক্ষতা',
      skillName,
      reason,
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.customSkillRequests)) db.customSkillRequests = [];
    db.customSkillRequests.unshift(requestItem);
    addAuditLog(user.name, `Requested new skill "${skillName}"`);
    res.json({
      success: true,
      request: requestItem,
      message: 'নতুন দক্ষতা যুক্ত করার আবেদন পাঠানো হয়েছে! অ্যাডমিন অনুমোদন করলে এটি তালিকায় যুক্ত হবে।',
    });
  });

  // Report inappropriate/fraudulent/copyright-violating post
  app.post('/api/skills/:id/report', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const sub = (db.skillSubmissions || []).find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ success: false, message: 'পোস্টটি পাওয়া যায়নি।' });

    const reason = sanitizeText(req.body?.reason, 160);
    const details = sanitizeText(req.body?.details, 1000);
    if (!reason) {
      return res.status(400).json({ success: false, message: 'রিপোর্ট করার কারণ নির্বাচন করুন।' });
    }

    if (!Array.isArray(db.skillReports)) db.skillReports = [];
    const alreadyOpen = db.skillReports.some(
      (r) => r.submissionId === sub.id && r.reporterId === user.id && r.status === 'Open'
    );
    if (alreadyOpen) {
      return res.status(400).json({ success: false, message: 'আপনি ইতিমধ্যে এই পোস্টের বিরুদ্ধে রিপোর্ট করেছেন।' });
    }

    const report = {
      id: `rep-${Date.now()}`,
      submissionId: sub.id,
      submissionTitle: sub.title,
      reporterId: user.id,
      reporterName: user.name,
      reason,
      details,
      status: 'Open',
      createdAt: new Date().toISOString(),
    };
    db.skillReports.unshift(report);
    addAuditLog(user.name, `Reported skill work "${sub.title}" (${reason})`);
    res.json({ success: true, report, message: 'আপনার রিপোর্টটি অ্যাডমিন পর্যালোচনার জন্য পাঠানো হয়েছে।' });
  });

  // Safe in-platform inquiry (protects minor & student PII such as phone/home address)
  app.post('/api/skills/:id/contact', authenticate, (req: AuthRequest, res) => {
    const sender = req.authUser!;
    const sub = (db.skillSubmissions || []).find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ success: false, message: 'কাজটি পাওয়া যায়নি।' });

    const message = sanitizeText(req.body?.message, 1000);
    if (!message || message.length < 5) {
      return res.status(400).json({ success: false, message: 'অনুগ্রহ করে কমপক্ষে ৫ অক্ষরের একটি বার্তা লিখুন।' });
    }

    const notif = {
      id: `notif-${Date.now()}`,
      userId: sub.ownerId,
      audience: 'Direct',
      title: `"${sub.title}" সম্পর্কে নতুন বার্তা (${sender.name})`,
      message: `${sender.name} লিখেছেন: ${message}`,
      date: new Date().toISOString().split('T')[0],
    };
    db.notifications.unshift(notif);
    saveDB();
    res.json({
      success: true,
      message: 'আপনার বার্তাটি নিরাপদভাবে শিক্ষার্থীর ড্যাশবোর্ডে পাঠানো হয়েছে!',
    });
  });

  // ================= KNOWLEDGE & ENTERTAINMENT PUBLIC + USER APIS =================

  // Stream uploaded local entertainment video files with HTTP Byte-Range support
  app.get('/api/entertainment/media/:filename', (req, res) => {
    const filename = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9._-]+\.(mp4|webm|mov)$/i.test(filename)) {
      return res.status(400).json({ success: false, message: 'Invalid media filename.' });
    }
    if (!fs.existsSync(ENT_UPLOAD_DIR)) {
      fs.mkdirSync(ENT_UPLOAD_DIR, { recursive: true });
    }
    const resolved = path.resolve(ENT_UPLOAD_DIR, filename);
    if (!resolved.startsWith(ENT_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
      return res.status(404).json({ success: false, message: 'Media not found.' });
    }

    const stat = fs.statSync(resolved);
    const totalSize = stat.size;
    const ext = path.extname(filename).toLowerCase();
    const mime = ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (match) {
        const start = parseInt(match[1], 10);
        const end = match[2] ? Math.min(parseInt(match[2], 10), totalSize - 1) : totalSize - 1;
        if (start >= totalSize || start > end) {
          return res.status(416).set('Content-Range', `bytes */${totalSize}`).end();
        }
        res.status(206).set({
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(end - start + 1),
          'Content-Type': mime,
        });
        fs.createReadStream(resolved, { start, end }).pipe(res);
        return;
      }
    }

    res.set({
      'Content-Length': String(totalSize),
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(resolved).pipe(res);
  });

  // Public Knowledge & Entertainment overview (strictly published items)
  app.get('/api/entertainment/overview', async (req, res) => {
    await ensureFirestorePublicHydrated(lastFirestoreHydrateAt === 0).catch(() => {});
    const q = String(req.query.q || '').trim().toLowerCase();
    const filter = String(req.query.filter || 'all').trim().toLowerCase();

    const categories = db.entertainmentCategories || [];
    let videos = (db.entertainmentVideos || []).filter((v) => v.publishStatus === 'Published');
    let series = (db.entertainmentSeries || []).filter((s) => s.publishStatus === 'Published');
    const episodes = (db.entertainmentEpisodes || []).filter((e) => e.publishStatus === 'Published');

    if (q) {
      videos = videos.filter(
        (v) =>
          v.title.toLowerCase().includes(q) ||
          (v.description && v.description.toLowerCase().includes(q)) ||
          (v.categoryName && v.categoryName.toLowerCase().includes(q)) ||
          (v.subTopic && v.subTopic.toLowerCase().includes(q))
      );
      series = series.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.description && s.description.toLowerCase().includes(q)) ||
          (s.categoryName && s.categoryName.toLowerCase().includes(q)) ||
          (s.subTopic && s.subTopic.toLowerCase().includes(q))
      );
    }

    if (filter && filter !== 'all') {
      videos = videos.filter(
        (v) =>
          v.categoryId === `ent-${filter}` ||
          v.categoryId === filter ||
          (v.categoryName && v.categoryName.toLowerCase().includes(filter)) ||
          (v.subTopic && v.subTopic.toLowerCase().includes(filter))
      );
      series = series.filter(
        (s) =>
          filter === 'series' ||
          s.categoryId === `ent-${filter}` ||
          s.categoryId === filter ||
          (s.categoryName && s.categoryName.toLowerCase().includes(filter))
      );
    }

    res.json({
      success: true,
      categories,
      videos,
      series,
      episodes,
      featuredContent: db.entertainmentFeaturedContent || DEFAULT_ENTERTAINMENT_FEATURED,
    });
  });

  // Increment view count on published entertainment video or episode
  app.post('/api/entertainment/view', (req, res) => {
    const itemType = req.body?.itemType === 'episode' ? 'episode' : 'video';
    const itemId = String(req.body?.itemId || '').trim();
    if (!itemId) return res.status(400).json({ success: false });

    const list = itemType === 'episode' ? db.entertainmentEpisodes : db.entertainmentVideos;
    const target = (list || []).find((x) => x.id === itemId && x.publishStatus === 'Published');
    if (!target) return res.status(404).json({ success: false });

    target.views = (target.views || 0) + 1;
    saveDB();
    res.json({ success: true, views: target.views });
  });

  // Authenticated user's entertainment watch history & bookmarks
  app.get('/api/entertainment/my', authenticate, (req: AuthRequest, res) => {
    const userId = req.authUser!.id;
    const watchHistory = (db.entertainmentWatchHistory || [])
      .filter((h) => h.userId === userId)
      .sort((a, b) => new Date(b.watchedAt).getTime() - new Date(a.watchedAt).getTime());
    const bookmarks = (db.entertainmentBookmarks || [])
      .filter((b) => b.userId === userId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ success: true, watchHistory, bookmarks });
  });

  // Save or update watch history & episode progress
  app.post('/api/entertainment/watch-history', authenticate, (req: AuthRequest, res) => {
    const userId = req.authUser!.id;
    const body = req.body || {};
    const itemType = body.itemType === 'episode' ? 'episode' : 'video';
    const itemId = sanitizeText(body.itemId, 120);
    if (!itemId) {
      return res.status(400).json({ success: false, message: 'আইটেম আইডি পাওয়া যায়নি।' });
    }

    const sourceList = itemType === 'episode' ? db.entertainmentEpisodes : db.entertainmentVideos;
    const foundItem = (sourceList || []).find((x) => x.id === itemId && x.publishStatus === 'Published');
    if (!foundItem) {
      return res.status(404).json({ success: false, message: 'ভিডিও বা পর্বটি পাওয়া যায়নি।' });
    }

    if (!Array.isArray(db.entertainmentWatchHistory)) db.entertainmentWatchHistory = [];
    const existing = db.entertainmentWatchHistory.find(
      (h) => h.userId === userId && h.itemType === itemType && h.itemId === itemId
    );
    const progressSeconds = Math.max(0, Math.floor(Number(body.progressSeconds) || 0));
    const durationSeconds = Math.max(0, Math.floor(Number(body.durationSeconds) || 0));
    const completed = Boolean(body.completed) || (durationSeconds > 0 && progressSeconds >= durationSeconds * 0.85);
    const now = new Date().toISOString();

    if (existing) {
      existing.progressSeconds = Math.max(existing.progressSeconds || 0, progressSeconds);
      if (durationSeconds > 0) existing.durationSeconds = durationSeconds;
      existing.completed = Boolean(existing.completed || completed);
      existing.watchedAt = now;
    } else {
      db.entertainmentWatchHistory.unshift({
        id: `ewh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId,
        itemType,
        itemId,
        seriesId: foundItem.seriesId || undefined,
        title: foundItem.title,
        thumbnailUrl: foundItem.thumbnailUrl || '',
        categoryName: foundItem.categoryName || '',
        progressSeconds,
        durationSeconds,
        completed,
        watchedAt: now,
      });
    }
    saveDB();
    const myHistory = db.entertainmentWatchHistory
      .filter((h) => h.userId === userId)
      .sort((a, b) => new Date(b.watchedAt).getTime() - new Date(a.watchedAt).getTime());
    res.json({ success: true, watchHistory: myHistory });
  });

  // Toggle Saved / Watch Later bookmark for user
  app.post('/api/entertainment/bookmarks', authenticate, (req: AuthRequest, res) => {
    const userId = req.authUser!.id;
    const body = req.body || {};
    const itemType = ['video', 'series', 'episode'].includes(body.itemType) ? body.itemType : 'video';
    const itemId = sanitizeText(body.itemId, 120);
    const listType = body.listType === 'watch_later' ? 'watch_later' : 'saved';

    if (!itemId) {
      return res.status(400).json({ success: false, message: 'আইটেম আইডি দিন।' });
    }
    if (!Array.isArray(db.entertainmentBookmarks)) db.entertainmentBookmarks = [];

    const existingIdx = db.entertainmentBookmarks.findIndex(
      (b) => b.userId === userId && b.itemType === itemType && b.itemId === itemId && b.listType === listType
    );

    let active = false;
    if (existingIdx !== -1) {
      db.entertainmentBookmarks.splice(existingIdx, 1);
      active = false;
    } else {
      db.entertainmentBookmarks.unshift({
        id: `ebm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId,
        itemType,
        itemId,
        listType,
        createdAt: new Date().toISOString(),
      });
      active = true;
    }
    saveDB();

    const bookmarks = db.entertainmentBookmarks.filter((b) => b.userId === userId);
    res.json({ success: true, active, bookmarks });
  });

  // Check whether Admin account has claimed a password yet (does NOT reveal admin email!)
  app.get('/api/auth/status', (_req, res) => {
    const adminUser = db.users.find((u) => isAuthorizedAdminEmail(u.email) && Boolean(u.passwordHash));
    const envPassSet = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      adminClaimed: Boolean(adminUser?.passwordHash) || envPassSet,
    });
  });

  // Request OTP for mobile or email recovery/verification
  app.post('/api/auth/request-otp', (req, res) => {
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    if (!identifier) {
      return res.status(400).json({ success: false, message: 'মোবাইল নম্বর বা ইমেইল দিন।' });
    }
    const code = String(crypto.randomInt(100000, 999999));
    otpStore.set(identifier, { code, expiresAt: Date.now() + 5 * 60 * 1000 });
    res.json({
      success: true,
      message: 'OTP কোড পাঠানো হয়েছে (৫ মিনিটের জন্য কার্যকর)।',
      previewOtp: process.env.NODE_ENV !== 'production' ? code : undefined,
    });
  });

  // Verify OTP & sign in (if mobile matches existing user, or creates default Student account)
  app.post('/api/auth/verify-otp', (req, res) => {
    const identifier = String(req.body?.identifier || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const entry = otpStore.get(identifier);
    if (!entry || entry.expiresAt < Date.now() || entry.code !== code) {
      return res.status(400).json({ success: false, message: 'OTP কোড সঠিক নয় বা মেয়াদ উত্তীর্ণ হয়েছে।' });
    }
    otpStore.delete(identifier);

    let user = db.users.find(
      (u) => u.email.toLowerCase() === identifier || u.mobile.toLowerCase() === identifier
    );

    if (!user) {
      const isEmail = identifier.includes('@');
      if (isEmail && isAuthorizedAdminEmail(identifier)) {
        return res.status(403).json({
          success: false,
          message: 'অ্যাডমিন অ্যাকাউন্টের জন্য পাসওয়ার্ড যাচাই প্রয়োজন।',
        });
      }
      user = {
        id: `u-${Date.now()}`,
        name: isEmail ? identifier.split('@')[0] : `Student ${identifier.slice(-4)}`,
        email: isEmail ? identifier : '',
        mobile: isEmail ? '' : identifier,
        role: 'Student',
        fatherName: '',
        motherName: '',
        institution: '',
        classLevel: 'HSC',
        department: 'Science',
        board: 'Dhaka',
        session: '2026',
        address: '',
        avatar: '',
        bio: '',
        dreams: '',
        bestSubjects: [],
        skills: [],
        achievements: [],
        enrolledCourses: [],
        purchasedBooks: [],
        enrolledBatches: [],
        guardianConsent: true,
        privacy: {
          showProfilePublicly: true,
          showAvatarPublicly: true,
          showInstitution: true,
          showAchievements: true,
        },
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      addAuditLog(user.name, `Registered via OTP (${user.mobile || user.email})`);
    }

    const token = issueUserToken(user);
    res.json({ success: true, token, user: sanitizeUser(user) });
  });

  // Cryptographically verified Firebase session recovery
  app.post('/api/auth/firebase-session', async (req, res) => {
    const idToken = String(req.body?.idToken || '').trim();
    const cloudProfile = req.body?.cloudProfile && typeof req.body.cloudProfile === 'object' ? req.body.cloudProfile : null;
    if (!idToken) {
      return res.status(400).json({ success: false, message: 'Firebase ID token is required.' });
    }

    let verifiedEmail = '';
    let verifiedUid = '';
    let verifiedName = '';
    let verifiedPicture = '';
    const claims = await verifyFirebaseIdToken(idToken);
    if (claims && typeof claims.email === 'string' && claims.email_verified === true && typeof claims.sub === 'string') {
      verifiedEmail = claims.email.trim().toLowerCase();
      verifiedUid = claims.sub.trim();
      verifiedName = typeof claims.name === 'string' ? claims.name : '';
      verifiedPicture = typeof claims.picture === 'string' ? claims.picture : '';
    }

    if (!verifiedEmail || !verifiedUid) {
      return res.status(401).json({ success: false, message: 'Google সেশন যাচাই করা যায়নি।' });
    }

    let user = db.users.find(
      (u) => (u.ownerUid && u.ownerUid === verifiedUid) || u.email.trim().toLowerCase() === verifiedEmail
    );

    if (isAuthorizedAdminEmail(verifiedEmail)) {
      if (!user) {
        user = {
          id: `u-admin-${verifiedUid.slice(0, 12)}`,
          ownerUid: verifiedUid,
          name: verifiedName || 'Academy Super Admin',
          email: verifiedEmail,
          mobile: '',
          role: 'Admin',
          fatherName: '',
          motherName: '',
          institution: db.academySettings.name,
          classLevel: 'Administration',
          department: 'Science',
          board: 'Dhaka',
          session: '2026',
          address: '',
          avatar: db.academySettings.logo || verifiedPicture || '',
          bio: 'Super Administrator of Excellence Teaching Home',
          dreams: '',
          bestSubjects: [],
          skills: [],
          achievements: [],
          enrolledCourses: [],
          purchasedBooks: [],
          enrolledBatches: [],
          guardianConsent: true,
          privacy: {
            showProfilePublicly: false,
            showAvatarPublicly: false,
            showInstitution: false,
            showAchievements: false,
          },
          createdAt: new Date().toISOString(),
        };
        db.users.push(user);
      } else {
        user.role = 'Admin';
        user.ownerUid = verifiedUid;
      }
      saveDB();
      const token = issueUserToken(user);
      return res.json({ success: true, token, user: sanitizeUser(user) });
    }

    // Student / Teacher recovery or creation from verified Firebase user + optional Firestore profile
    const cp = cloudProfile || {};
    const sanitizeIdArray = (val: unknown, max = 200): string[] =>
      Array.isArray(val) ? Array.from(new Set(val.map((x: any) => sanitizeText(x, 128)).filter(Boolean))).slice(0, max) : [];

    if (!user) {
      const recoveredRole: 'Student' | 'Teacher' = cp.role === 'Teacher' ? 'Teacher' : 'Student';
      const recoveredSubjects = Array.isArray(cp.subjects)
        ? cp.subjects.map((s: any) => sanitizeText(s, 80)).filter(Boolean).slice(0, 30)
        : [];
      user = {
        id: typeof cp.id === 'string' && cp.id.trim() ? sanitizeText(cp.id, 128) : `u-${verifiedUid.slice(0, 16)}`,
        ownerUid: verifiedUid,
        name: sanitizeText(cp.name || verifiedName || verifiedEmail.split('@')[0], 120) || verifiedEmail.split('@')[0],
        email: verifiedEmail,
        mobile: sanitizeText(cp.mobile || '', 40),
        role: recoveredRole,
        fatherName: sanitizeText(cp.fatherName || '', 120),
        motherName: sanitizeText(cp.motherName || '', 120),
        institution: sanitizeText(cp.institution || '', 160),
        classLevel: sanitizeText(cp.classLevel || (recoveredRole === 'Teacher' ? 'Instructor' : 'HSC'), 80),
        department: ['Science', 'Arts', 'Commerce', 'Humanities'].includes(cp.department) ? cp.department : 'Science',
        board: sanitizeText(cp.board || 'Dhaka', 60),
        session: sanitizeText(cp.session || '2026', 30),
        address: sanitizeText(cp.address || '', 240),
        avatar: sanitizeMediaValue(cp.avatar || verifiedPicture || '', false),
        coverPhoto: sanitizeMediaValue(cp.coverPhoto || '', false),
        bio: sanitizeText(cp.bio || '', 1500),
        dreams: sanitizeText(cp.dreams || '', 240),
        bestSubjects: Array.isArray(cp.bestSubjects) ? cp.bestSubjects.map((s: any) => sanitizeText(s, 80)).filter(Boolean) : [],
        skills: Array.isArray(cp.skills) ? cp.skills.map((s: any) => sanitizeText(s, 80)).filter(Boolean) : [],
        achievements: Array.isArray(cp.achievements) ? cp.achievements.map((s: any) => sanitizeText(s, 160)).filter(Boolean) : [],
        ...(recoveredRole === 'Teacher'
          ? {
              teacherApproved: cp.teacherApproved !== false,
              designation: sanitizeText(cp.designation || 'শিক্ষক (Faculty Instructor)', 120),
              experience: sanitizeText(cp.experience || '', 160),
              qualifications: sanitizeText(cp.qualifications || '', 240),
              subjects: recoveredSubjects,
            }
          : {}),
        enrolledCourses: sanitizeIdArray(cp.enrolledCourses, 200),
        purchasedBooks: sanitizeIdArray(cp.purchasedBooks, 200),
        enrolledBatches: sanitizeIdArray(cp.enrolledBatches, 100),
        guardianConsent: cp.guardianConsent !== false,
        privacy: {
          showProfilePublicly: cp.showProfilePublicly !== false,
          showAvatarPublicly: cp.showAvatarPublicly !== false,
          showInstitution: cp.showInstitution !== false,
          showAchievements: cp.showAchievements !== false,
        },
        createdAt: typeof cp.createdAt === 'string' ? cp.createdAt : new Date().toISOString(),
      };
      db.users.push(user);
      saveDB();
    } else {
      let dirty = false;
      if (!user.ownerUid) {
        user.ownerUid = verifiedUid;
        dirty = true;
      }
      const cloudCourses = sanitizeIdArray(cp.enrolledCourses, 200);
      const cloudBooks = sanitizeIdArray(cp.purchasedBooks, 200);
      const cloudBatches = sanitizeIdArray(cp.enrolledBatches, 100);
      if (cloudCourses.length > 0) {
        user.enrolledCourses = Array.from(new Set([...(user.enrolledCourses || []), ...cloudCourses]));
        dirty = true;
      }
      if (cloudBooks.length > 0) {
        user.purchasedBooks = Array.from(new Set([...(user.purchasedBooks || []), ...cloudBooks]));
        dirty = true;
      }
      if (cloudBatches.length > 0) {
        user.enrolledBatches = Array.from(new Set([...(user.enrolledBatches || []), ...cloudBatches]));
        dirty = true;
      }
      if (dirty) saveDB();
    }

    const token = issueUserToken(user);
    res.json({ success: true, token, user: sanitizeUser(user) });
  });

  // Google Sign-In / Standard Email Login (never grants Admin without server passcode/claim verification!)
  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const mode = String(req.body?.mode || 'email'); // 'email' | 'google'

    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'সঠিক ইমেইল বা জিমেইল ঠিকানা লিখুন।' });
    }

    let user = db.users.find((u) => u.email.trim().toLowerCase() === email);

    // Special strict verification if attempting to sign into authorized admin email
    if (isAuthorizedAdminEmail(email)) {
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      if (envPasscode) {
        if (!password || password !== envPasscode) {
          return res.status(401).json({
            success: false,
            requireAdminPassword: true,
            message: 'অ্যাডমিন পাসওয়ার্ড দিয়ে যাচাই করুন।',
          });
        }
      } else if (user?.passwordHash) {
        if (!password || !verifyPassword(password, user.passwordHash)) {
          return res.status(401).json({
            success: false,
            requireAdminPassword: true,
            message: 'সঠিক অ্যাডমিন পাসওয়ার্ড দিন।',
          });
        }
      } else {
        // First-time Admin Claim: requires user to set an admin password
        const claimPassword = String(req.body?.claimPassword || '');
        if (!claimPassword || claimPassword.length < 6) {
          return res.status(401).json({
            success: false,
            requireAdminClaim: true,
            message: 'প্রথমবার অ্যাডমিন অ্যাকাউন্ট সুরক্ষিত করতে কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড সেট করুন।',
          });
        }
        if (!user) {
          user = {
            id: `u-admin-${Date.now()}`,
            name: 'Academy Super Admin',
            email,
            mobile: '',
            passwordHash: hashPassword(claimPassword),
            role: 'Admin',
            fatherName: '',
            motherName: '',
            institution: db.academySettings.name,
            classLevel: 'Administration',
            department: 'Science',
            board: 'Dhaka',
            session: '2026',
            address: '',
            avatar: db.academySettings.logo,
            bio: 'Super Administrator of Excellence Teaching Home',
            dreams: '',
            bestSubjects: [],
            skills: [],
            achievements: [],
            enrolledCourses: [],
            purchasedBooks: [],
            enrolledBatches: [],
            guardianConsent: true,
            privacy: {
              showProfilePublicly: false,
              showAvatarPublicly: false,
              showInstitution: false,
              showAchievements: false,
            },
            createdAt: new Date().toISOString(),
          };
          db.users.push(user);
        } else {
          user.role = 'Admin';
          user.passwordHash = hashPassword(claimPassword);
        }
        addAuditLog('Super Admin', 'Super Admin credentials claimed and verified');
      }

      if (!user) {
        user = {
          id: `u-admin-${Date.now()}`,
          name: 'Academy Super Admin',
          email,
          mobile: '',
          role: 'Admin',
          fatherName: '',
          motherName: '',
          institution: db.academySettings.name,
          classLevel: 'Administration',
          department: 'Science',
          board: 'Dhaka',
          session: '2026',
          address: '',
          avatar: db.academySettings.logo,
          bio: 'Super Administrator',
          dreams: '',
          bestSubjects: [],
          skills: [],
          achievements: [],
          enrolledCourses: [],
          purchasedBooks: [],
          enrolledBatches: [],
          guardianConsent: true,
          privacy: { showProfilePublicly: false, showAvatarPublicly: false, showInstitution: false, showAchievements: false },
          createdAt: new Date().toISOString(),
        };
        db.users.push(user);
      } else {
        user.role = 'Admin';
      }
      saveDB();
      const token = issueUserToken(user);
      addAuditLog(user.name, 'Super Admin authenticated');
      return res.json({ success: true, token, user: sanitizeUser(user) });
    }

    // Regular Student / Teacher account login
    if (mode === 'google') {
      if (!user) {
        user = {
          id: `u-${Date.now()}`,
          name: email.split('@')[0],
          email,
          mobile: '',
          role: 'Student', // ALWAYS Student initially
          fatherName: '',
          motherName: '',
          institution: '',
          classLevel: 'HSC',
          department: 'Science',
          board: 'Dhaka',
          session: '2026',
          address: '',
          avatar: '',
          bio: '',
          dreams: '',
          bestSubjects: [],
          skills: [],
          achievements: [],
          enrolledCourses: [],
          purchasedBooks: [],
          enrolledBatches: [],
          guardianConsent: true,
          privacy: { showProfilePublicly: true, showAvatarPublicly: true, showInstitution: true, showAchievements: true },
          createdAt: new Date().toISOString(),
        };
        db.users.push(user);
        addAuditLog(user.name, `Registered via Google (${user.email})`);
      }
    } else {
      if (!user) {
        return res.status(401).json({ success: false, message: 'এই ইমেইলে কোনো অ্যাকাউন্ট পাওয়া যায়নি। অনুগ্রহ করে সাইন আপ করুন।' });
      }
      if (user.passwordHash && (!password || !verifyPassword(password, user.passwordHash))) {
        return res.status(401).json({ success: false, message: 'পাসওয়ার্ড সঠিক নয়।' });
      }
    }

    const token = issueUserToken(user);
    res.json({ success: true, token, user: sanitizeUser(user) });
  });

  // Student & Teacher Registration (ALWAYS sets role to 'Student' or 'Teacher', NEVER 'Admin')
  app.post('/api/auth/register', (req, res) => {
    const {
      accountType,
      name,
      email,
      mobile,
      password,
      fatherName,
      motherName,
      institution,
      classLevel,
      department,
      board,
      session,
      address,
      avatar,
      coverPhoto,
      dreams,
      guardianConsent,
      subjects,
      designation,
      experience,
      qualifications,
      bio,
    } = req.body || {};

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = sanitizeText(name, 120);
    const cleanMobile = sanitizeText(mobile, 40);
    const cleanFatherName = sanitizeText(fatherName, 120);
    const isTeacher = accountType === 'Teacher';

    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'পূর্ণ নাম এবং সঠিক জিমেইল/ইমেইল দেওয়া বাধ্যতামূলক।' });
    }
    if (isAuthorizedAdminEmail(cleanEmail)) {
      return res.status(403).json({
        success: false,
        message: 'এই ইমেইলটি অ্যাডমিন হিসেবে সংরক্ষিত। অনুগ্রহ করে লগইন অপশন ব্যবহার করুন।',
      });
    }
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return res.status(400).json({ success: false, message: 'এই ইমেইলে ইতিমধ্যে অ্যাকাউন্ট রয়েছে।' });
    }

    // Parse & sanitize multiple subjects cleanly
    const parsedSubjects: string[] = Array.from(
      new Set(
        (Array.isArray(subjects)
          ? subjects
          : typeof subjects === 'string'
          ? subjects.split(/[,।\n]+/)
          : []
        )
          .map((s: any) => sanitizeText(s, 80))
          .filter(Boolean)
      )
    ).slice(0, 30);

    if (isTeacher) {
      if (!cleanFatherName) {
        return res.status(400).json({ success: false, message: 'টিচারের পিতার নাম দেওয়া বাধ্যতামূলক।' });
      }
      if (!cleanMobile || cleanMobile.length < 6) {
        return res.status(400).json({ success: false, message: 'টিচারের সঠিক মোবাইল নম্বর দিন।' });
      }
      if (parsedSubjects.length === 0) {
        return res.status(400).json({ success: false, message: 'আপনি কী কী বিষয় পড়ান (কমপক্ষে একটি সাবজেক্ট) যুক্ত করুন।' });
      }
    }

    if (password && String(password).length < 6) {
      return res.status(400).json({ success: false, message: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' });
    }

    const assignedRole: 'Student' | 'Teacher' = isTeacher ? 'Teacher' : 'Student';

    const newUser: UserRecord = {
      id: `u-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      mobile: cleanMobile,
      passwordHash: password ? hashPassword(String(password)) : undefined,
      role: assignedRole,
      fatherName: cleanFatherName,
      motherName: sanitizeText(motherName, 120),
      institution: sanitizeText(institution || (isTeacher ? db.academySettings.name : ''), 160),
      classLevel: sanitizeText(classLevel || (isTeacher ? 'Instructor' : 'HSC'), 80),
      department: ['Science', 'Arts', 'Commerce', 'Humanities'].includes(department) ? department : 'Science',
      board: sanitizeText(board || 'Dhaka', 60),
      session: sanitizeText(session || '2026', 30),
      address: sanitizeText(address, 240),
      avatar: sanitizeMediaValue(avatar, false),
      coverPhoto: sanitizeMediaValue(coverPhoto, false),
      bio: sanitizeText(bio, 1500),
      dreams: sanitizeText(dreams, 240),
      bestSubjects: isTeacher ? parsedSubjects : [],
      skills: [],
      achievements: [],
      enrolledCourses: [],
      purchasedBooks: [],
      enrolledBatches: [],
      guardianConsent: Boolean(guardianConsent ?? true),
      privacy: {
        showProfilePublicly: true,
        showAvatarPublicly: Boolean(guardianConsent ?? true),
        showInstitution: true,
        showAchievements: true,
      },
      ...(isTeacher
        ? {
            teacherApproved: true,
            designation: sanitizeText(designation || 'শিক্ষক (Faculty Instructor)', 120) || 'শিক্ষক (Faculty Instructor)',
            experience: sanitizeText(experience, 160),
            qualifications: sanitizeText(qualifications, 240),
            subjects: parsedSubjects,
          }
        : {}),
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    addAuditLog(
      newUser.name,
      isTeacher
        ? `New teacher registered (${newUser.email}) teaching: ${parsedSubjects.join(', ')}`
        : `New student registered (${newUser.email})`
    );

    const token = issueUserToken(newUser);
    broadcastPublicUpdate('profiles', 'registered');
    res.json({
      success: true,
      token,
      user: sanitizeUser(newUser),
      message: isTeacher
        ? 'স্বাগতম! আপনার টিচার অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে।'
        : 'স্বাগতম! আপনার শিক্ষার্থী অ্যাকাউন্ট তৈরি হয়েছে।',
    });
  });

  // Password recovery via OTP
  app.post('/api/auth/reset-password', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    if (!email || !code || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'ইমেইল, OTP কোড এবং কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।' });
    }
    const entry = otpStore.get(email);
    if (!entry || entry.expiresAt < Date.now() || entry.code !== code) {
      return res.status(400).json({ success: false, message: 'OTP কোড সঠিক নয় বা মেয়াদ শেষ।' });
    }
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user) {
      return res.status(404).json({ success: false, message: 'অ্যাকাউন্ট পাওয়া যায়নি।' });
    }
    otpStore.delete(email);
    user.passwordHash = hashPassword(newPassword);
    saveDB();
    res.json({ success: true, message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে!' });
  });

  // Authenticated User Profile & Personal Data
  app.get('/api/me', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const myPayments = db.payments.filter((p) => p.userId === user.id);
    const myResults = db.examResults.filter((r) => r.userId === user.id);
    const myNotifications = db.notifications.filter(
      (n) => n.audience === 'All' || n.userId === user.id || n.audience === user.role
    );
    res.json({
      success: true,
      user: sanitizeUser(user),
      payments: myPayments,
      examResults: myResults,
      notifications: myNotifications,
    });
  });

  // Update Permitted Profile Fields (NEVER allow changing role or elevating to Admin email)
  app.put('/api/me', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};

    if (typeof body.name === 'string' && body.name.trim()) user.name = body.name.trim();
    if (typeof body.fatherName === 'string') user.fatherName = body.fatherName.trim();
    if (typeof body.motherName === 'string') user.motherName = body.motherName.trim();
    if (typeof body.mobile === 'string') user.mobile = body.mobile.trim();
    if (typeof body.email === 'string' && body.email.includes('@')) {
      const nextEmail = body.email.trim().toLowerCase();
      if (!isAuthorizedAdminEmail(nextEmail) || user.role === 'Admin') {
        user.email = nextEmail;
      }
    }
    if (typeof body.institution === 'string') user.institution = body.institution.trim();
    if (typeof body.classLevel === 'string') user.classLevel = body.classLevel.trim();
    if (['Science', 'Arts', 'Commerce', 'Humanities'].includes(body.department)) {
      user.department = body.department;
    }
    if (typeof body.board === 'string') user.board = body.board.trim();
    if (typeof body.session === 'string') user.session = body.session.trim();
    if (typeof body.address === 'string') user.address = body.address.trim();
    if (typeof body.bio === 'string') user.bio = body.bio.trim();
    if (typeof body.dreams === 'string') user.dreams = body.dreams.trim();
    if (Array.isArray(body.bestSubjects)) {
      user.bestSubjects = body.bestSubjects.map((s: any) => String(s).trim()).filter(Boolean);
    }
    if (Array.isArray(body.skills)) {
      user.skills = body.skills.map((s: any) => String(s).trim()).filter(Boolean);
    }
    if (Array.isArray(body.achievements)) {
      user.achievements = body.achievements.map((s: any) => String(s).trim()).filter(Boolean);
    }
    if (typeof body.avatar === 'string') {
      if (body.avatar === '' || body.avatar.startsWith('data:image/') || isSafeHttpUrl(body.avatar) || body.avatar.startsWith('/assets/')) {
        user.avatar = body.avatar;
      }
    }
    if (typeof body.coverPhoto === 'string') {
      if (body.coverPhoto === '' || body.coverPhoto.startsWith('data:image/') || isSafeHttpUrl(body.coverPhoto) || body.coverPhoto.startsWith('/assets/')) {
        user.coverPhoto = body.coverPhoto;
      }
    }
    if (typeof body.guardianConsent === 'boolean') user.guardianConsent = body.guardianConsent;
    if (body.privacy && typeof body.privacy === 'object') {
      user.privacy = {
        showProfilePublicly: Boolean(body.privacy.showProfilePublicly),
        showAvatarPublicly: Boolean(body.privacy.showAvatarPublicly),
        showInstitution: Boolean(body.privacy.showInstitution),
        showAchievements: Boolean(body.privacy.showAchievements),
      };
    }

    // Teacher editable fields if Teacher
    if (user.role === 'Teacher' || user.role === 'Admin') {
      if (typeof body.designation === 'string') user.designation = body.designation.trim();
      if (typeof body.experience === 'string') user.experience = body.experience.trim();
      if (typeof body.qualifications === 'string') user.qualifications = body.qualifications.trim();
      if (Array.isArray(body.subjects)) {
        user.subjects = body.subjects.map((s: any) => String(s).trim()).filter(Boolean);
      }
    }

    saveDB();
    broadcastPublicUpdate('profiles', 'updated');
    res.json({ success: true, user: sanitizeUser(user) });
  });

  // Public Customer Inquiry / Lead Submission (saved permanently)
  app.post('/api/inquiries', (req, res) => {
    const body = req.body || {};
    const name = sanitizeText(body.name, 120);
    const phone = sanitizeText(body.phone, 40);
    const email = sanitizeText(body.email, 160);
    const inquiryType = sanitizeText(body.inquiryType || 'সাধারণ যোগাযোগ', 80);
    const subject = sanitizeText(body.subject, 200);
    const message = sanitizeText(body.message, 3000);

    if (!name || name.length < 2) {
      return res.status(400).json({ success: false, message: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।' });
    }
    if (!phone || phone.length < 6) {
      return res.status(400).json({ success: false, message: 'অনুগ্রহ করে সঠিক মোবাইল নম্বর লিখুন।' });
    }
    if (!message || message.length < 4) {
      return res.status(400).json({ success: false, message: 'অনুগ্রহ করে আপনার বার্তা বা তথ্য বিস্তারিত লিখুন।' });
    }

    const nowIso = new Date().toISOString();
    const inquiry = {
      id: `inq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      phone,
      email,
      inquiryType,
      subject,
      message,
      status: 'New' as const,
      adminNote: '',
      date: nowIso.split('T')[0],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (!Array.isArray(db.customerInquiries)) db.customerInquiries = [];
    db.customerInquiries.unshift(inquiry);
    addAuditLog(name, `Submitted customer inquiry (${inquiryType}) — ${phone}`);
    res.json({
      success: true,
      inquiry,
      message: 'আপনার তথ্য ও বার্তাটি স্থায়ীভাবে সংরক্ষিত হয়েছে! আমাদের টিম শীঘ্রই যোগাযোগ করবে।',
    });
  });

  // Free enrollment / Paid order submission (NEVER grants paid access on frontend trust alone; paid items stay Pending until Admin verification)
  app.post('/api/payments', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const { itemId, itemType, itemTitle, amount, method, trxId, size, deliveryAddress, userPhone } = req.body || {};
    const numAmount = Number(amount) || 0;
    const contactPhone = sanitizeText(userPhone || user.mobile || '', 40);

    if (!itemId || !itemType || !itemTitle) {
      return res.status(400).json({ success: false, message: 'তথ্য অসম্পূর্ণ রয়েছে।' });
    }

    if (numAmount === 0 && itemType !== 'cloth') {
      if (itemType === 'course' && !user.enrolledCourses.includes(itemId)) user.enrolledCourses.push(itemId);
      if (itemType === 'book' && !user.purchasedBooks.includes(itemId)) user.purchasedBooks.push(itemId);
      if (itemType === 'batch' && !user.enrolledBatches.includes(itemId)) user.enrolledBatches.push(itemId);
      const payment = {
        id: `pay-${Date.now()}`,
        userId: user.id,
        userName: user.name,
        userPhone: contactPhone || undefined,
        itemId,
        itemType,
        itemTitle,
        amount: 0,
        method: 'Free',
        trxId: `FREE-${Date.now()}`,
        date: new Date().toISOString().split('T')[0],
        status: 'Verified',
      };
      db.payments.unshift(payment);
      saveDB();
      return res.json({ success: true, payment, user: sanitizeUser(user), message: 'সফলভাবে এনরোল হয়েছে!' });
    }

    if (!trxId || String(trxId).trim().length < 4) {
      return res.status(400).json({ success: false, message: 'সঠিক Transaction ID (TrxID) প্রদান করুন।' });
    }

    const payment = {
      id: `pay-${Date.now()}`,
      userId: user.id,
      userName: user.name,
      userPhone: contactPhone || undefined,
      itemId,
      itemType,
      itemTitle,
      amount: numAmount,
      method: method || 'bKash',
      trxId: String(trxId).trim().toUpperCase(),
      size: typeof size === 'string' ? size.trim() : undefined,
      deliveryAddress: typeof deliveryAddress === 'string' ? deliveryAddress.trim() : undefined,
      date: new Date().toISOString().split('T')[0],
      status: 'Pending Verification',
    };
    db.payments.unshift(payment);
    addAuditLog(user.name, `Submitted ${payment.method} payment ৳${numAmount} (${payment.trxId}) for ${itemTitle}`);
    res.json({
      success: true,
      payment,
      user: sanitizeUser(user),
      message: itemType === 'cloth'
        ? 'অর্ডার জমা হয়েছে! অ্যাডমিন যাচাইয়ের পর ডেলিভারি নিশ্চিত করা হবে।'
        : 'পেমেন্ট রিকোয়েস্ট জমা হয়েছে। অ্যাডমিন যাচাইয়ের পর কোর্স/বই আনলক হবে।',
    });
  });

  // Submit MCQ Exam (evaluated securely on server)
  app.post('/api/exams/:id/submit', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const exam = db.exams.find((e) => e.id === req.params.id);
    if (!exam) return res.status(404).json({ success: false, message: 'পরীক্ষা পাওয়া যায়নি।' });

    const answers = req.body?.answers || {};
    const questions = Array.isArray(exam.questions) ? exam.questions : [];
    let correct = 0;
    for (const q of questions) {
      if (answers[q.id] !== undefined && Number(answers[q.id]) === Number(q.correctIndex)) {
        correct++;
      }
    }
    const total = questions.length || exam.totalMarks || 1;
    const score = questions.length > 0 ? Math.round((correct / questions.length) * (exam.totalMarks || questions.length)) : 0;

    const result = {
      id: `res-${Date.now()}`,
      examId: exam.id,
      examTitle: exam.title,
      subject: exam.subject,
      userId: user.id,
      userName: user.name,
      correct,
      totalQuestions: total,
      score,
      totalMarks: exam.totalMarks || total,
      submittedAt: new Date().toISOString(),
    };
    db.examResults.unshift(result);
    saveDB();
    res.json({ success: true, result });
  });

  // Teacher / Admin Content Creation
  app.post('/api/teacher/courses', authenticate, requireTeacherOrAdmin, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const course = {
      id: `c-${Date.now()}`,
      title: String(body.title || '').trim(),
      category: String(body.category || 'HSC').trim(),
      instructor: user.name,
      instructorId: user.id,
      thumbnail: sanitizeMediaValue(body.thumbnail, false),
      price: Number(body.price) || 0,
      originalPrice: Number(body.originalPrice) || Number(body.price) || 0,
      lessonsCount: Number(body.lessonsCount) || 0,
      duration: String(body.duration || '').trim(),
      description: String(body.description || '').trim(),
      curriculum: Array.isArray(body.curriculum) ? body.curriculum : [],
      status: user.role === 'Admin' ? 'Published' : 'Pending Approval',
      createdAt: new Date().toISOString(),
    };
    if (!course.title) return res.status(400).json({ success: false, message: 'কোর্সের নাম দিন।' });
    db.courses.unshift(course);
    addAuditLog(user.name, `Created course "${course.title}" (${course.status})`);
    if (course.status === 'Published') broadcastPublicUpdate('courses', 'created');
    res.json({ success: true, course });
  });

  app.post('/api/teacher/books', authenticate, requireTeacherOrAdmin, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const validSectors = ['একাডেমিক বই', 'একাডেমিক ই-বুক', 'পিডিএফ', 'হার্ডকভার'];
    const sector = validSectors.includes(body.sector) ? body.sector : 'একাডেমিক বই';
    const book = {
      id: `ab-${Date.now()}`,
      title: String(body.title || '').trim(),
      author: String(body.author || user.name).trim(),
      publisher: String(body.publisher || db.academySettings.name).trim(),
      subject: String(body.subject || '').trim(),
      class: String(body.class || 'HSC').trim(),
      sector,
      price: Number(body.price) || 0,
      isFree: Number(body.price || 0) === 0,
      cover: sanitizeMediaValue(body.cover, false),
      pdfData: sanitizeMediaValue(body.pdfData, true),
      description: String(body.description || '').trim(),
      uploadedBy: user.id,
      status: user.role === 'Admin' ? 'Published' : 'Pending Approval',
      createdAt: new Date().toISOString(),
    };
    if (!book.title) return res.status(400).json({ success: false, message: 'বইয়ের নাম দিন।' });
    db.academicBooks.unshift(book);
    addAuditLog(user.name, `Uploaded academic book "${book.title}" (${sector} · ${book.status})`);
    if (book.status === 'Published') broadcastPublicUpdate('academic_books', 'created');
    res.json({ success: true, book });
  });

  app.post('/api/teacher/exams', authenticate, requireTeacherOrAdmin, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const exam = {
      id: `ex-${Date.now()}`,
      title: String(body.title || '').trim(),
      subject: String(body.subject || '').trim(),
      totalMarks: Number(body.totalMarks) || (Array.isArray(body.questions) ? body.questions.length : 10),
      durationMinutes: Number(body.durationMinutes) || 30,
      questions: Array.isArray(body.questions) ? body.questions : [],
      createdBy: user.name,
      status: 'Active',
      createdAt: new Date().toISOString(),
    };
    if (!exam.title) return res.status(400).json({ success: false, message: 'পরীক্ষার নাম দিন।' });
    db.exams.unshift(exam);
    addAuditLog(user.name, `Created exam "${exam.title}"`);
    broadcastPublicUpdate('exams', 'created');
    res.json({ success: true, exam });
  });

  // Universal Article & Blog creation (Admin, Teacher, or Student)
  app.post('/api/posts', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    const summary = String(body.summary || '').trim();
    const category = String(body.category || 'সাধারণ').trim();
    const type = body.type === 'Blog' ? ('Blog' as const) : ('Article' as const);

    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'শিরোনাম ও বিস্তারিত বিবরণ দেওয়া বাধ্যতামূলক।' });
    }

    const rawTags = Array.isArray(body.tags)
      ? body.tags
      : String(body.tags || '')
          .split(/[\s,]+/)
          .filter(Boolean);
    const tags = Array.from(
      new Set(
        rawTags
          .map((t: any) => String(t).trim())
          .filter(Boolean)
          .map((t: string) => (t.startsWith('#') ? t : `#${t}`))
      )
    ).slice(0, 12);

    const post = {
      id: `post-${Date.now()}`,
      title,
      type,
      category,
      content,
      summary,
      thumbnail: sanitizeMediaValue(body.thumbnail, false),
      tags,
      author: user.name,
      authorId: user.id,
      ownerUid: user.ownerUid || user.id,
      authorRole: user.role,
      authorAvatar: user.avatar || '',
      date: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      status: 'Published',
      reads: 0,
    };

    db.posts.unshift(post);
    addAuditLog(user.name, `Published ${type} "${post.title}"`);
    broadcastPublicUpdate('posts', 'created');
    res.json({ success: true, post });
  });

  // Track article / blog reads
  app.post('/api/posts/:id/read', (req, res) => {
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ success: false });
    post.reads = (Number(post.reads) || 0) + 1;
    saveDB();
    res.json({ success: true, reads: post.reads });
  });

  // Delete article / blog (Admin or the author)
  app.delete('/api/posts/:id', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const idx = db.posts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'পোস্ট পাওয়া যায়নি।' });

    const post = db.posts[idx];
    const canDelete =
      (user.role === 'Admin' && isAuthorizedAdminEmail(user.email)) ||
      post.authorId === user.id;
    if (!canDelete) {
      return res.status(403).json({ success: false, message: 'এই পোস্টটি মোছার অনুমতি আপনার নেই।' });
    }

    const [removed] = db.posts.splice(idx, 1);
    markDocDeleted('posts', removed.id);
    addAuditLog(user.name, `Deleted ${removed.type || 'post'} "${removed.title}"`);
    broadcastPublicUpdate('posts', 'deleted');
    res.json({ success: true });
  });

  app.post('/api/teacher/posts', authenticate, requireTeacherOrAdmin, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const post = {
      id: `post-${Date.now()}`,
      title: String(body.title || '').trim(),
      category: String(body.category || 'Article').trim(),
      type: 'Article' as const,
      content: String(body.content || '').trim(),
      summary: String(body.summary || '').trim(),
      thumbnail: sanitizeMediaValue(body.thumbnail, false),
      tags: Array.isArray(body.tags) ? body.tags : [],
      author: user.name,
      authorId: user.id,
      ownerUid: user.ownerUid || user.id,
      authorRole: user.role,
      authorAvatar: user.avatar || '',
      date: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      status: 'Published',
      reads: 0,
    };
    if (!post.title || !post.content) return res.status(400).json({ success: false, message: 'শিরোনাম ও বিবরণ দিন।' });
    db.posts.unshift(post);
    addAuditLog(user.name, `Published article "${post.title}"`);
    broadcastPublicUpdate('posts', 'created');
    res.json({ success: true, post });
  });

  // ================= SHAHIE QUESTIONS AI (REAL GEMINI STREAMING + CATALOG RECOMMENDATIONS) =================
  app.post('/api/ai/ask-stream', async (req, res) => {
    const message = String(req.body?.message || '').trim();
    const teacherType = req.body?.teacherType === 'madam' ? 'madam' : 'sir';
    const image = typeof req.body?.image === 'string' ? req.body.image : '';
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-6) : [];

    if (!message && !image) {
      return res.status(400).json({ success: false, message: 'আপনার প্রশ্নটি লিখুন বা ছবি আপলোড করুন।' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    try {
      const persona =
        teacherType === 'sir'
          ? 'তুমি একজন অত্যন্ত মেধাবী, সুদর্শন ও বন্ধুভাবাপন্ন শিক্ষক ("হ্যান্ডসাম স্যার")।'
          : 'তুমি একজন অত্যন্ত মেধাবী, স্নেহশীল ও দক্ষ শিক্ষিকা ("সম্মানিত ম্যাডাম")।';

      const bookListText = [
        ...db.academicBooks.filter((b) => b.status === 'Published').map((b) => `[Academic Book id:${b.id}] ${b.title} (${b.subject || b.class})`),
        ...db.readerBooks.filter((b) => b.status !== 'Hidden').map((b) => `[Reader Book id:${b.id}] ${b.title} (${b.category})`),
      ]
        .slice(0, 20)
        .join(', ');

      const classListText = (db.videoClasses || [])
        .slice(0, 20)
        .map((v) => `[Video Class id:${v.id}] ${v.title} (${v.subject})`)
        .join(', ');

      const systemInstruction = `
তুমি "শাহী কোশ্চেনস এআই" (Shahie Questions AI), যা Excellence Teaching Home ওয়েবসাইটের নিজস্ব ও শুধুমাত্র পড়ালেখা বিষয়ক এআই সহকারী।
${persona}

গুরুত্বপূর্ণ নিয়মাবলি:
১. তুমি শুধুমাত্র পড়ালেখা, একাডেমিক বিষয় (বাংলা, ইংরেজি গ্রামার যেমন Right Form of Verbs, গণিত, পদার্থবিজ্ঞান, রসায়ন, জীববিজ্ঞান, আইসিটি, হিসাববিজ্ঞান, ইতিহাস, ইসলাম শিক্ষা, সাধারণ জ্ঞান, পরীক্ষার প্রস্তুতি, বই ও শিক্ষা) সংক্রান্ত প্রশ্নের নিখুঁত, গোছানো ও উদাহরণসহ উত্তর দেবে—ঠিক যেভাবে Gemini সুন্দর করে পয়েন্ট আকারে বুঝিয়ে দেয়।
২. কেউ যদি অপ্রাসঙ্গিক ব্যক্তিগত চ্যাট, প্রেম-ভালোবাসার গল্প, গালগল্প বা পড়ালেখার বাইরের কোনো কথা বলতে চায়, তবে ভদ্রভাবে তা এড়িয়ে যাবে এবং বলবে: "আমি শাহী কোশ্চেনস এআই — শুধুমাত্র আপনার পড়ালেখা ও একাডেমিক প্রশ্নে সাহায্য করার জন্য তৈরি। অনুগ্রহ করে পড়ালেখা বিষয়ক প্রশ্ন করুন।"
৩. যদি কেউ জিজ্ঞাসা করে তোমাকে বা এই ওয়েবসাইটটি কে তৈরি করেছে, কে বানিয়েছে, এর প্রতিষ্ঠাতা বা ডিজাইনার কে—তাহলে গর্বের সাথে বলবে: "এই ওয়েবসাইটটি তৈরি ও ডিজাইন করেছেন শাহ সাব্বির (Shah Sabbir), যিনি একজন জনপ্রিয় লেখক, কবি এবং উদ্যোক্তা।"
৪. আমাদের ওয়েবসাইটে থাকা বর্তমান বই ও ভিডিও ক্লাসের তালিকা:
   বই: ${bookListText || 'কোনো বই এখনো যুক্ত হয়নি'}
   ভিডিও ক্লাস: ${classListText || 'কোনো ভিডিও ক্লাস এখনো যুক্ত হয়নি'}
   যদি শিক্ষার্থীর প্রশ্নের সাথে আমাদের কোনো বই বা ভিডিও ক্লাস প্রাসঙ্গিক হয়, উত্তরের শেষে তাদেরকে সেই বই বা ক্লাস থেকে সাহায্য নিতে উৎসাহিত করবে।
৫. যে ভাষায় প্রশ্ন করা হবে (সাধারণত বাংলা), সেই ভাষায় সহজ ও প্রাঞ্জলভাবে উত্তর দেবে।`;

      const contentsParts: any[] = [];
      if (history.length > 0) {
        const histText = history
          .map((h: any) => `${h.sender === 'user' ? 'Student' : 'Teacher'}: ${String(h.text || '').slice(0, 400)}`)
          .join('\n');
        contentsParts.push({ text: `পূর্বের কথোপকথন:\n${histText}\n\nবর্তমান প্রশ্ন:` });
      }

      if (image && image.startsWith('data:image/')) {
        const match = image.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (match) {
          contentsParts.push({
            inlineData: {
              mimeType: match[1],
              data: match[2],
            },
          });
        }
      }

      contentsParts.push({ text: message || 'এই ছবির প্রশ্নটি ধাপে ধাপে সমাধান করে বুঝিয়ে দিন।' });

      const streamResponse = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents: { parts: contentsParts },
        config: {
          systemInstruction,
        },
      });

      for await (const chunk of streamResponse) {
        const chunkText = chunk.text || '';
        if (chunkText) {
          res.write(`data: ${JSON.stringify({ type: 'chunk', text: chunkText })}\n\n`);
        }
      }

      // Compute smart recommendations from website library & video classes
      const qTokens = message
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);

      const scoreText = (txt: string) => {
        const lower = txt.toLowerCase();
        let score = 0;
        for (const t of qTokens) {
          if (lower.includes(t)) score += 1;
        }
        return score;
      };

      const matchedAcademic = db.academicBooks
        .filter((b) => b.status === 'Published')
        .map((b) => ({
          item: { id: b.id, title: b.title, author: b.author, type: b.sector || 'একাডেমিক বই', kind: 'academic' as const },
          score: scoreText(`${b.title} ${b.subject} ${b.class} ${b.description}`),
        }))
        .filter((x) => x.score > 0);

      const matchedReader = db.readerBooks
        .filter((b) => b.status !== 'Hidden')
        .map((b) => ({
          item: { id: b.id, title: b.title, author: b.author, type: b.type || 'বই', kind: 'reader' as const, externalUrl: b.externalUrl },
          score: scoreText(`${b.title} ${b.category} ${b.description} ${b.author}`),
        }))
        .filter((x) => x.score > 0);

      const matchedClasses = (db.videoClasses || [])
        .map((v) => ({
          item: { id: v.id, title: v.title, youtubeUrl: v.youtubeUrl, subject: v.subject, thumbnail: v.thumbnail },
          score: scoreText(`${v.title} ${v.subject} ${v.description || ''}`),
        }))
        .filter((x) => x.score > 0);

      const recommendedBooks = [...matchedAcademic, ...matchedReader]
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((x) => x.item);

      const recommendedClasses = matchedClasses
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((x) => x.item);

      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          recommendedBooks,
          recommendedClasses,
        })}\n\n`
      );
      res.end();
    } catch (err: any) {
      console.error('Gemini AI error:', err?.message || err);
      const errMsg =
        err?.status === 400 || err?.status === 403
          ? 'Gemini API Key সঠিক নয় বা সেট করা নেই। অনুগ্রহ করে Settings > Secrets থেকে API Key পরীক্ষা করুন।'
          : 'এই মুহূর্তে AI সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।';
      res.write(`data: ${JSON.stringify({ type: 'error', message: errMsg })}\n\n`);
      res.end();
    }
  });

  // Fetch metadata for Article URL import (authenticated users)
  app.post('/api/utils/fetch-article-url', authenticate, async (req, res) => {
    const rawUrl = String(req.body?.url || '').trim();
    if (!isSafeExternalFetchUrl(rawUrl)) {
      return res.status(400).json({ success: false, message: 'সঠিক http:// বা https:// আর্টিকেল লিংক দিন।' });
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const resp = await fetch(rawUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; ExcellenceTeachingBot/1.0)',
          Accept: 'text/html,application/xhtml+xml',
        },
      });
      clearTimeout(timeout);
      if (!resp.ok) {
        return res.status(400).json({ success: false, message: 'লিংকটি থেকে তথ্য সংগ্রহ করা যায়নি।' });
      }
      const html = await resp.text();

      const decodeEntities = (str: string) =>
        str
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/&nbsp;/g, ' ')
          .trim();

      const getMeta = (prop: string) => {
        const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
        const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
        const m = html.match(re1) || html.match(re2);
        return m ? decodeEntities(m[1]) : '';
      };

      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      const title = getMeta('og:title') || getMeta('twitter:title') || (titleMatch ? decodeEntities(titleMatch[1]) : '');
      const thumbnail = getMeta('og:image') || getMeta('twitter:image') || '';
      const summary = getMeta('og:description') || getMeta('description') || '';

      // Extract article body text cleanly from <article> or <p> tags
      const articleBlockMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
      const sourceHtml = articleBlockMatch ? articleBlockMatch[1] : html;
      const pMatches = Array.from(sourceHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi))
        .map((m) => decodeEntities(m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')))
        .filter((txt) => txt.length > 25);

      const content = pMatches.slice(0, 25).join('\n\n') || summary;

      res.json({
        success: true,
        title,
        thumbnail: isSafeHttpUrl(thumbnail) ? thumbnail : '',
        summary,
        content,
      });
    } catch {
      res.status(400).json({ success: false, message: 'আর্টিকেল লিংক লোড করা যায়নি।' });
    }
  });

  // Parse YouTube Metadata from URL
  app.post('/api/utils/parse-youtube', authenticate, requireAdmin, async (req, res) => {
    const youtubeUrl = String(req.body?.youtubeUrl || '').trim();
    const videoId = extractYouTubeId(youtubeUrl);
    if (!videoId) {
      return res.status(400).json({ success: false, message: 'সঠিক YouTube ভিডিও লিংক দিন।' });
    }
    let title = '';
    let thumbnail = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    try {
      const oembedResp = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
      );
      if (oembedResp.ok) {
        const oembedData: any = await oembedResp.json();
        if (oembedData.title) title = String(oembedData.title);
        if (oembedData.thumbnail_url) thumbnail = String(oembedData.thumbnail_url);
      }
    } catch {
      // fallback thumbnail already set
    }
    res.json({ success: true, videoId, title, thumbnail });
  });

  // ================= STRICT ADMIN ONLY ENDPOINTS =================
  app.get('/api/admin/overview', authenticate, requireAdmin, (_req, res) => {
    res.json({
      success: true,
      academySettings: db.academySettings,
      users: db.users.map(sanitizeUser),
      courses: db.courses,
      academicBooks: db.academicBooks,
      readerBooks: db.readerBooks,
      videoClasses: db.videoClasses || [],
      clothProducts: db.clothProducts || [],
      resources: db.resources,
      offlineBranches: db.offlineBranches,
      offlineBatches: db.offlineBatches,
      exams: db.exams,
      examResults: db.examResults,
      payments: db.payments,
      customerInquiries: db.customerInquiries || [],
      posts: db.posts,
      notifications: db.notifications,
      auditLogs: db.auditLogs,
      skillCategories: db.skillCategories || [],
      skillSubmissions: (db.skillSubmissions || []).map(enrichSkillSubmissionForPublic),
      customSkillRequests: db.customSkillRequests || [],
      skillReports: db.skillReports || [],
      entertainmentCategories: db.entertainmentCategories || [],
      entertainmentVideos: db.entertainmentVideos || [],
      entertainmentSeries: db.entertainmentSeries || [],
      entertainmentEpisodes: db.entertainmentEpisodes || [],
      entertainmentFeaturedContent: db.entertainmentFeaturedContent || DEFAULT_ENTERTAINMENT_FEATURED,
      youtubePlaylists: db.youtubePlaylists || [],
    });
  });

  // Admin: Student Skills Management (Approve, Reject, Archive, Feature, Edit, Delete)
  app.put('/api/admin/skills/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const sub = (db.skillSubmissions || []).find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ success: false, message: 'কাজটি পাওয়া যায়নি।' });

    const body = req.body || {};
    if (['Pending', 'Approved', 'Rejected', 'Draft', 'Archived'].includes(body.moderationStatus)) {
      sub.moderationStatus = body.moderationStatus;
    }
    if (typeof body.moderationNote === 'string') {
      sub.moderationNote = sanitizeText(body.moderationNote, 500);
    }
    if (typeof body.featured === 'boolean') {
      sub.featured = body.featured;
    }
    if (typeof body.title === 'string' && body.title.trim()) sub.title = sanitizeText(body.title, 220);
    if (typeof body.categoryGroupId === 'string') {
      const catGroup = (db.skillCategories || []).find((g) => g.id === body.categoryGroupId);
      if (catGroup) {
        sub.categoryGroupId = catGroup.id;
        sub.categoryName = catGroup.nameBn;
      }
    }
    if (typeof body.specificSkill === 'string' && body.specificSkill.trim()) {
      sub.specificSkill = sanitizeText(body.specificSkill, 150);
    }
    if (typeof body.description === 'string' && body.description.trim()) {
      sub.description = sanitizeText(body.description, 10000);
    }
    sub.updatedAt = new Date().toISOString();

    addAuditLog(req.authUser!.name, `Updated skill submission "${sub.title}" (${sub.moderationStatus})`);
    broadcastPublicUpdate('skills', 'updated');
    res.json({ success: true, submission: enrichSkillSubmissionForPublic(sub) });
  });

  app.delete('/api/admin/skills/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.skillSubmissions || []).findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false });
    const [removed] = db.skillSubmissions.splice(idx, 1);
    markDocDeleted('skill_submissions', removed.id);
    addAuditLog(req.authUser!.name, `Deleted skill submission "${removed.title}"`);
    broadcastPublicUpdate('skills', 'deleted');
    res.json({ success: true });
  });

  // Admin: Create or update Skill Categories
  app.post('/api/admin/skill-categories', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const nameBn = sanitizeText(body.nameBn, 120);
    const nameEn = sanitizeText(body.nameEn, 120);
    const skills = Array.isArray(body.skills)
      ? body.skills.map((s: any) => sanitizeText(s, 100)).filter(Boolean)
      : sanitizeText(body.skills || '', 1500)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!nameBn) {
      return res.status(400).json({ success: false, message: 'ক্যাটাগরির বাংলা নাম দিন।' });
    }
    const newGroup = {
      id: `cat-${Date.now()}`,
      code: sanitizeText(body.code || String.fromCharCode(65 + (db.skillCategories?.length || 16)), 8),
      nameBn,
      nameEn: nameEn || nameBn,
      skills: skills.length > 0 ? skills : ['সাধারণ দক্ষতা'],
    };
    if (!Array.isArray(db.skillCategories)) db.skillCategories = [];
    db.skillCategories.push(newGroup);
    addAuditLog(req.authUser!.name, `Created skill category "${newGroup.nameBn}"`);
    broadcastPublicUpdate('skill_categories', 'created');
    res.json({ success: true, category: newGroup, skillCategories: db.skillCategories });
  });

  app.put('/api/admin/skill-categories/:groupId', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const group = (db.skillCategories || []).find((g) => g.id === req.params.groupId);
    if (!group) return res.status(404).json({ success: false, message: 'ক্যাটাগরি পাওয়া যায়নি।' });

    const body = req.body || {};
    if (typeof body.nameBn === 'string' && body.nameBn.trim()) group.nameBn = sanitizeText(body.nameBn, 120);
    if (typeof body.nameEn === 'string' && body.nameEn.trim()) group.nameEn = sanitizeText(body.nameEn, 120);
    if (typeof body.addSkill === 'string' && body.addSkill.trim()) {
      const sk = sanitizeText(body.addSkill, 120);
      if (!group.skills.includes(sk)) group.skills.push(sk);
    }
    if (Array.isArray(body.skills)) {
      group.skills = body.skills.map((s: any) => sanitizeText(s, 120)).filter(Boolean);
    }
    addAuditLog(req.authUser!.name, `Updated skill category "${group.nameBn}"`);
    broadcastPublicUpdate('skill_categories', 'updated');
    res.json({ success: true, category: group, skillCategories: db.skillCategories });
  });

  // Admin: Approve or Reject Custom Skill Requests
  app.put('/api/admin/custom-skill-requests/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const reqItem = (db.customSkillRequests || []).find((r) => r.id === req.params.id);
    if (!reqItem) return res.status(404).json({ success: false, message: 'আবেদন পাওয়া যায়নি।' });

    const status = req.body?.status === 'Rejected' ? 'Rejected' : 'Approved';
    reqItem.status = status;

    if (status === 'Approved') {
      const targetGroup = (db.skillCategories || []).find((g) => g.id === reqItem.categoryGroupId)
        || (db.skillCategories || [])[db.skillCategories.length - 1];
      if (targetGroup && !targetGroup.skills.includes(reqItem.skillName)) {
        targetGroup.skills.push(reqItem.skillName);
      }
    }
    addAuditLog(req.authUser!.name, `${status} custom skill request "${reqItem.skillName}"`);
    broadcastPublicUpdate('skill_categories', 'updated');
    res.json({ success: true, request: reqItem, skillCategories: db.skillCategories });
  });

  // Admin: Review Skill Reports
  app.put('/api/admin/skill-reports/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const report = (db.skillReports || []).find((r) => r.id === req.params.id);
    if (!report) return res.status(404).json({ success: false, message: 'রিপোর্ট পাওয়া যায়নি।' });

    report.status = req.body?.status === 'Dismissed' ? 'Dismissed' : 'Reviewed';
    if (req.body?.removeSubmission) {
      const sub = (db.skillSubmissions || []).find((s) => s.id === report.submissionId);
      if (sub) {
        sub.moderationStatus = 'Rejected';
        sub.moderationNote = 'রিপোর্ট পর্যালোচনার ভিত্তিতে পোস্টটি স্থগিত করা হয়েছে।';
      }
    }
    addAuditLog(req.authUser!.name, `Marked report "${report.submissionTitle}" as ${report.status}`);
    res.json({ success: true, report });
  });

  // ================= ADMIN: KNOWLEDGE & ENTERTAINMENT MANAGEMENT =================

  // Admin: Parse YouTube metadata (safe fixed-host YouTube ID check)
  app.post('/api/admin/entertainment/parse-youtube', authenticate, requireAdmin, async (req: AuthRequest, res) => {
    const youtubeUrl = String(req.body?.youtubeUrl || '').trim();
    const videoId = extractYouTubeId(youtubeUrl);
    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return res.status(400).json({ success: false, message: 'সঠিক YouTube ভিডিও লিংক দিন।' });
    }

    let title = '';
    let description = '';
    let duration = '';
    let thumbnailUrl = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;

    try {
      const oembedResp = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
      );
      if (oembedResp.ok) {
        const oembedData: any = await oembedResp.json();
        if (oembedData.title) title = sanitizeText(oembedData.title, 240);
        if (oembedData.thumbnail_url && isSafeHttpUrl(String(oembedData.thumbnail_url))) {
          thumbnailUrl = String(oembedData.thumbnail_url);
        }
      }
    } catch {
      // keep fallback thumbnail
    }

    // Best-effort safe extraction of description and duration from canonical YouTube watch page
    try {
      const watchResp = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
        headers: { 'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8' },
      });
      if (watchResp.ok) {
        const html = await watchResp.text();
        const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
        if (descMatch && descMatch[1]) {
          description = sanitizeText(descMatch[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'), 1500);
        }
        const lenMatch = html.match(/"lengthSeconds":"(\d+)"/);
        if (lenMatch && lenMatch[1]) {
          const secs = parseInt(lenMatch[1], 10);
          if (secs > 0) {
            const hrs = Math.floor(secs / 3600);
            const mins = Math.floor((secs % 3600) / 60);
            const rem = secs % 60;
            duration = hrs > 0
              ? `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
              : `${mins}:${String(rem).padStart(2, '0')}`;
          }
        }
      }
    } catch {
      // optional enrichment only
    }

    res.json({ success: true, videoId, title, description, duration, thumbnailUrl });
  });

  // Admin: Direct Video File Upload (binary up to 100MB, path-confined storage)
  app.post(
    '/api/admin/entertainment/upload-video',
    authenticate,
    requireAdmin,
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '100mb',
    }),
    (req: AuthRequest, res) => {
      const buf = req.body as Buffer;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        return res.status(400).json({ success: false, message: 'ভিডিও ফাইল পাওয়া যায়নি।' });
      }
      if (buf.length > 100 * 1024 * 1024) {
        return res.status(400).json({ success: false, message: 'ভিডিও ফাইল সর্বোচ্চ ১০০ মেগাবাইটের মধ্যে হতে হবে।' });
      }
      const rawName = String(req.headers['x-file-name'] || 'video.mp4').toLowerCase();
      const extMatch = rawName.match(/\.(mp4|webm|mov|m4v)$/);
      const ext = extMatch ? (extMatch[1] === 'm4v' ? 'mp4' : extMatch[1]) : 'mp4';

      if (!fs.existsSync(ENT_UPLOAD_DIR)) {
        fs.mkdirSync(ENT_UPLOAD_DIR, { recursive: true });
      }
      const safeFileName = `vid-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const targetPath = path.resolve(ENT_UPLOAD_DIR, safeFileName);
      if (!targetPath.startsWith(ENT_UPLOAD_DIR + path.sep)) {
        return res.status(400).json({ success: false, message: 'অবৈধ ফাইল পাথ।' });
      }
      fs.writeFileSync(targetPath, buf);
      addAuditLog(req.authUser!.name, `Uploaded entertainment video file ${safeFileName}`);
      res.json({
        success: true,
        storageUrl: `/api/entertainment/media/${safeFileName}`,
        sizeBytes: buf.length,
      });
    }
  );

  // Admin: Create Video
  app.post('/api/admin/entertainment/videos', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const title = sanitizeText(body.title, 240);
    const description = sanitizeText(body.description, 6000);
    const videoSource = body.videoSource === 'upload' ? 'upload' : 'youtube';
    const categoryId = sanitizeText(body.categoryId || 'ent-animation', 80);
    const cat = (db.entertainmentCategories || []).find((c) => c.id === categoryId);

    if (!title) {
      return res.status(400).json({ success: false, message: 'ভিডিওর নাম দিন।' });
    }

    let youtubeVideoId = '';
    let youtubeUrl = '';
    let storageUrl = '';
    let thumbnailUrl = sanitizeMediaValue(body.thumbnailUrl, false);

    if (videoSource === 'youtube') {
      youtubeUrl = String(body.youtubeUrl || '').trim();
      const extracted = extractYouTubeId(youtubeUrl);
      if (!extracted) {
        return res.status(400).json({ success: false, message: 'সঠিক YouTube ভিডিও লিংক দিন।' });
      }
      youtubeVideoId = extracted;
      if (!thumbnailUrl) {
        thumbnailUrl = `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`;
      }
    } else {
      storageUrl = sanitizeMediaValue(body.storageUrl, false);
      if (!storageUrl || (!storageUrl.startsWith('/api/entertainment/media/') && !isSafeHttpUrl(storageUrl))) {
        return res.status(400).json({ success: false, message: 'প্রথমে ভিডিও ফাইল আপলোড করুন।' });
      }
      if (!thumbnailUrl) {
        thumbnailUrl = '/src/assets/images/edu_science_lab_1796371334549.jpg';
      }
    }

    const now = new Date().toISOString();
    const newVideo = {
      id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      description,
      thumbnailUrl,
      videoSource,
      youtubeVideoId,
      youtubeUrl,
      storageUrl,
      categoryId: cat ? cat.id : categoryId,
      categoryName: cat ? cat.nameBn : sanitizeText(body.categoryName || 'শিক্ষামূলক ভিডিও', 120),
      subTopic: sanitizeText(body.subTopic, 140),
      duration: sanitizeText(body.duration || '10:00', 40),
      language: sanitizeText(body.language || 'বাংলা', 60),
      releaseDate: sanitizeText(body.releaseDate || now.split('T')[0], 30),
      publishStatus: body.publishStatus === 'Draft' ? 'Draft' : 'Published',
      featuredStatus: Boolean(body.featuredStatus),
      trendingStatus: Boolean(body.trendingStatus),
      recommendedStatus: Boolean(body.recommendedStatus),
      views: 0,
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(db.entertainmentVideos)) db.entertainmentVideos = [];
    db.entertainmentVideos.unshift(newVideo);
    addAuditLog(req.authUser!.name, `Published Knowledge & Entertainment video: ${newVideo.title}`);
    if (newVideo.publishStatus === 'Published') {
      broadcastPublicUpdate('entertainment', 'created');
    }
    res.json({ success: true, video: newVideo });
  });

  // Admin: Update Video
  app.put('/api/admin/entertainment/videos/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const vid = (db.entertainmentVideos || []).find((v) => v.id === req.params.id);
    if (!vid) return res.status(404).json({ success: false, message: 'ভিডিও পাওয়া যায়নি।' });

    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim()) vid.title = sanitizeText(body.title, 240);
    if (typeof body.description === 'string') vid.description = sanitizeText(body.description, 6000);
    if (typeof body.duration === 'string') vid.duration = sanitizeText(body.duration, 40);
    if (typeof body.language === 'string') vid.language = sanitizeText(body.language, 60);
    if (typeof body.subTopic === 'string') vid.subTopic = sanitizeText(body.subTopic, 140);
    if (typeof body.releaseDate === 'string') vid.releaseDate = sanitizeText(body.releaseDate, 30);
    if (body.videoSource === 'upload' || body.videoSource === 'youtube') {
      vid.videoSource = body.videoSource;
    }
    if (vid.videoSource === 'youtube' && typeof body.youtubeUrl === 'string' && body.youtubeUrl.trim()) {
      const extracted = extractYouTubeId(body.youtubeUrl.trim());
      if (extracted) {
        vid.youtubeUrl = body.youtubeUrl.trim();
        vid.youtubeVideoId = extracted;
      }
    }
    if (vid.videoSource === 'upload' && typeof body.storageUrl === 'string' && body.storageUrl.trim()) {
      const safeStorage = sanitizeMediaValue(body.storageUrl, false);
      if (safeStorage && (safeStorage.startsWith('/api/entertainment/media/') || isSafeHttpUrl(safeStorage))) {
        vid.storageUrl = safeStorage;
      }
    }
    if (typeof body.categoryId === 'string') {
      const cat = (db.entertainmentCategories || []).find((c) => c.id === body.categoryId);
      if (cat) {
        vid.categoryId = cat.id;
        vid.categoryName = cat.nameBn;
      }
    }
    if (typeof body.thumbnailUrl === 'string' && body.thumbnailUrl.trim()) {
      const safeThumb = sanitizeMediaValue(body.thumbnailUrl, false);
      if (safeThumb) vid.thumbnailUrl = safeThumb;
    }
    if (['Published', 'Draft'].includes(body.publishStatus)) vid.publishStatus = body.publishStatus;
    if (typeof body.featuredStatus === 'boolean') vid.featuredStatus = body.featuredStatus;
    if (typeof body.trendingStatus === 'boolean') vid.trendingStatus = body.trendingStatus;
    if (typeof body.recommendedStatus === 'boolean') vid.recommendedStatus = body.recommendedStatus;
    vid.updatedAt = new Date().toISOString();

    addAuditLog(req.authUser!.name, `Updated Knowledge & Entertainment video: ${vid.title}`);
    broadcastPublicUpdate('entertainment', 'updated');
    res.json({ success: true, video: vid });
  });

  // Admin: Permanent Delete Entertainment Video + Storage File + Orphan References
  app.delete('/api/admin/entertainment/videos/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.entertainmentVideos || []).findIndex((v) => v.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'ভিডিও পাওয়া যায়নি।' });
    const [removed] = db.entertainmentVideos.splice(idx, 1);
    markDocDeleted('entertainment_videos', removed.id);
    deleteLocalMediaFileIfOwned(removed.storageUrl);
    db.entertainmentWatchHistory = (db.entertainmentWatchHistory || []).filter(
      (h) => !(h.itemType === 'video' && h.itemId === removed.id)
    );
    db.entertainmentBookmarks = (db.entertainmentBookmarks || []).filter(
      (b) => !(b.itemType === 'video' && b.itemId === removed.id)
    );
    if (db.entertainmentFeaturedContent?.heroVideoId === removed.id) {
      db.entertainmentFeaturedContent.heroVideoId = '';
      if (db.entertainmentFeaturedContent.heroMode === 'video') {
        db.entertainmentFeaturedContent.heroMode = 'default';
      }
    }
    if (removed.playlistId && Array.isArray(db.youtubePlaylists)) {
      const remaining = (db.entertainmentVideos || []).filter((v) => v.playlistId === removed.playlistId).length;
      if (remaining === 0) {
        db.youtubePlaylists = db.youtubePlaylists.filter(
          (p) => !(p.playlistId === removed.playlistId && p.targetSection === 'entertainment')
        );
      } else {
        db.youtubePlaylists.forEach((p) => {
          if (p.playlistId === removed.playlistId && p.targetSection === 'entertainment') {
            p.importedCount = remaining;
          }
        });
      }
    }
    addAuditLog(req.authUser!.name, `Permanently deleted Knowledge & Entertainment video: ${removed.title}`);
    broadcastPublicUpdate('entertainment', 'deleted');
    res.json({ success: true, message: 'ভিডিওটি স্থায়ীভাবে মুছে ফেলা হয়েছে।' });
  });

  // Admin: Categories
  app.post('/api/admin/entertainment/categories', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const nameBn = sanitizeText(body.nameBn, 120);
    const nameEn = sanitizeText(body.nameEn || nameBn, 120);
    const sectionKey = ['animation', 'series', 'skills', 'documentary', 'inspiration', 'general'].includes(body.sectionKey)
      ? body.sectionKey
      : 'general';
    const subTopics = sanitizeText(body.subTopics || '', 1500)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (!nameBn) {
      return res.status(400).json({ success: false, message: 'ক্যাটাগরির বাংলা নাম দিন।' });
    }
    const newCat = {
      id: `ent-custom-${Date.now()}`,
      slug: nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `cat-${Date.now()}`,
      nameBn,
      nameEn,
      sectionKey,
      description: sanitizeText(body.description, 400),
      subTopics,
    };
    if (!Array.isArray(db.entertainmentCategories)) db.entertainmentCategories = [];
    db.entertainmentCategories.push(newCat);
    addAuditLog(req.authUser!.name, `Created entertainment category: ${newCat.nameBn}`);
    broadcastPublicUpdate('entertainment', 'updated');
    res.json({ success: true, category: newCat, categories: db.entertainmentCategories });
  });

  app.delete('/api/admin/entertainment/categories/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.entertainmentCategories || []).findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false });
    const [removed] = db.entertainmentCategories.splice(idx, 1);
    addAuditLog(req.authUser!.name, `Deleted entertainment category: ${removed.nameBn}`);
    broadcastPublicUpdate('entertainment', 'deleted');
    res.json({ success: true });
  });

  // Admin: Create / Update / Delete Web Series
  app.post('/api/admin/entertainment/series', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const title = sanitizeText(body.title, 220);
    if (!title) {
      return res.status(400).json({ success: false, message: 'সিরিজের নাম দিন।' });
    }
    const categoryId = sanitizeText(body.categoryId || 'ent-series', 80);
    const cat = (db.entertainmentCategories || []).find((c) => c.id === categoryId);
    const now = new Date().toISOString();

    const newSeries = {
      id: `es-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      description: sanitizeText(body.description, 4000),
      coverImage: sanitizeMediaValue(body.coverImage, false) || '/src/assets/images/edu_space_cosmos_1796371334588.jpg',
      categoryId: cat ? cat.id : categoryId,
      categoryName: cat ? cat.nameBn : 'নলেজ ওয়েব সিরিজ',
      subTopic: sanitizeText(body.subTopic, 140),
      language: sanitizeText(body.language || 'বাংলা', 60),
      publishStatus: body.publishStatus === 'Draft' ? 'Draft' : 'Published',
      featuredStatus: Boolean(body.featuredStatus),
      trendingStatus: Boolean(body.trendingStatus),
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(db.entertainmentSeries)) db.entertainmentSeries = [];
    db.entertainmentSeries.unshift(newSeries);
    addAuditLog(req.authUser!.name, `Created Knowledge Web Series: ${newSeries.title}`);
    if (newSeries.publishStatus === 'Published') {
      broadcastPublicUpdate('entertainment', 'created');
    }
    res.json({ success: true, series: newSeries });
  });

  app.put('/api/admin/entertainment/series/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const ser = (db.entertainmentSeries || []).find((s) => s.id === req.params.id);
    if (!ser) return res.status(404).json({ success: false });

    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim()) ser.title = sanitizeText(body.title, 220);
    if (typeof body.description === 'string') ser.description = sanitizeText(body.description, 4000);
    if (typeof body.language === 'string') ser.language = sanitizeText(body.language, 60);
    if (typeof body.subTopic === 'string') ser.subTopic = sanitizeText(body.subTopic, 140);
    if (typeof body.categoryId === 'string') {
      const cat = (db.entertainmentCategories || []).find((c) => c.id === body.categoryId);
      if (cat) {
        ser.categoryId = cat.id;
        ser.categoryName = cat.nameBn;
      }
    }
    if (typeof body.coverImage === 'string' && body.coverImage.trim()) {
      const safe = sanitizeMediaValue(body.coverImage, false);
      if (safe) ser.coverImage = safe;
    }
    if (['Published', 'Draft'].includes(body.publishStatus)) ser.publishStatus = body.publishStatus;
    if (typeof body.featuredStatus === 'boolean') ser.featuredStatus = body.featuredStatus;
    if (typeof body.trendingStatus === 'boolean') ser.trendingStatus = body.trendingStatus;
    ser.updatedAt = new Date().toISOString();

    addAuditLog(req.authUser!.name, `Updated Knowledge Web Series: ${ser.title}`);
    broadcastPublicUpdate('entertainment', 'updated');
    res.json({ success: true, series: ser });
  });

  app.delete('/api/admin/entertainment/series/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.entertainmentSeries || []).findIndex((s) => s.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'সিরিজ পাওয়া যায়নি।' });
    const [removed] = db.entertainmentSeries.splice(idx, 1);
    markDocDeleted('entertainment_series', removed.id);
    const childEpisodes = (db.entertainmentEpisodes || []).filter((e) => e.seriesId === removed.id);
    const childIds = new Set(childEpisodes.map((e) => e.id));
    for (const ep of childEpisodes) {
      markDocDeleted('entertainment_episodes', ep.id);
      deleteLocalMediaFileIfOwned(ep.storageUrl);
    }
    db.entertainmentEpisodes = (db.entertainmentEpisodes || []).filter((e) => e.seriesId !== removed.id);
    db.entertainmentWatchHistory = (db.entertainmentWatchHistory || []).filter(
      (h) => h.seriesId !== removed.id && !childIds.has(h.itemId)
    );
    db.entertainmentBookmarks = (db.entertainmentBookmarks || []).filter(
      (b) => b.itemId !== removed.id && !childIds.has(b.itemId)
    );
    if (db.entertainmentFeaturedContent?.heroSeriesId === removed.id) {
      db.entertainmentFeaturedContent.heroSeriesId = '';
      if (db.entertainmentFeaturedContent.heroMode === 'series') {
        db.entertainmentFeaturedContent.heroMode = 'default';
      }
    }
    addAuditLog(req.authUser!.name, `Permanently deleted Knowledge Web Series: ${removed.title}`);
    broadcastPublicUpdate('entertainment', 'deleted');
    res.json({ success: true, message: 'সিরিজ ও সংশ্লিষ্ট সকল পর্ব স্থায়ীভাবে মুছে ফেলা হয়েছে।' });
  });

  // Admin: Episodes CRUD & Reordering
  app.post('/api/admin/entertainment/episodes', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const seriesId = sanitizeText(body.seriesId, 80);
    const ser = (db.entertainmentSeries || []).find((s) => s.id === seriesId);
    if (!ser) {
      return res.status(400).json({ success: false, message: 'সঠিক সিরিজ নির্বাচন করুন।' });
    }
    const title = sanitizeText(body.title, 240);
    if (!title) {
      return res.status(400).json({ success: false, message: 'পর্বের শিরোনাম দিন।' });
    }

    const videoSource = body.videoSource === 'upload' ? 'upload' : 'youtube';
    let youtubeVideoId = '';
    let youtubeUrl = '';
    let storageUrl = '';
    let thumbnailUrl = sanitizeMediaValue(body.thumbnailUrl, false);

    if (videoSource === 'youtube') {
      youtubeUrl = String(body.youtubeUrl || '').trim();
      const extracted = extractYouTubeId(youtubeUrl);
      if (!extracted) {
        return res.status(400).json({ success: false, message: 'সঠিক YouTube লিংক দিন।' });
      }
      youtubeVideoId = extracted;
      if (!thumbnailUrl) thumbnailUrl = `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`;
    } else {
      storageUrl = sanitizeMediaValue(body.storageUrl, false);
      if (!storageUrl || (!storageUrl.startsWith('/api/entertainment/media/') && !isSafeHttpUrl(storageUrl))) {
        return res.status(400).json({ success: false, message: 'প্রথমে ভিডিও ফাইল আপলোড করুন।' });
      }
      if (!thumbnailUrl) thumbnailUrl = ser.coverImage;
    }

    const existingCount = (db.entertainmentEpisodes || []).filter((e) => e.seriesId === seriesId).length;
    const episodeNumber = Math.max(1, Number(body.episodeNumber) || existingCount + 1);
    const now = new Date().toISOString();

    const newEp = {
      id: `ee-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      seriesId,
      episodeNumber,
      title,
      description: sanitizeText(body.description, 4000),
      thumbnailUrl,
      videoSource,
      youtubeVideoId,
      youtubeUrl,
      storageUrl,
      duration: sanitizeText(body.duration || '12:00', 40),
      publishStatus: body.publishStatus === 'Draft' ? 'Draft' : 'Published',
      views: 0,
      createdAt: now,
      updatedAt: now,
    };

    if (!Array.isArray(db.entertainmentEpisodes)) db.entertainmentEpisodes = [];
    db.entertainmentEpisodes.push(newEp);
    addAuditLog(req.authUser!.name, `Added Episode ${episodeNumber} ("${newEp.title}") to series "${ser.title}"`);
    if (newEp.publishStatus === 'Published') {
      broadcastPublicUpdate('entertainment', 'created');
    }
    res.json({ success: true, episode: newEp });
  });

  app.put('/api/admin/entertainment/episodes/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const ep = (db.entertainmentEpisodes || []).find((e) => e.id === req.params.id);
    if (!ep) return res.status(404).json({ success: false });

    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim()) ep.title = sanitizeText(body.title, 240);
    if (typeof body.description === 'string') ep.description = sanitizeText(body.description, 4000);
    if (typeof body.episodeNumber === 'number' && body.episodeNumber >= 1) ep.episodeNumber = Math.floor(body.episodeNumber);
    if (typeof body.duration === 'string') ep.duration = sanitizeText(body.duration, 40);
    if (typeof body.thumbnailUrl === 'string' && body.thumbnailUrl.trim()) {
      const safeThumb = sanitizeMediaValue(body.thumbnailUrl, false);
      if (safeThumb) ep.thumbnailUrl = safeThumb;
    }
    if (body.videoSource === 'upload' || body.videoSource === 'youtube') {
      ep.videoSource = body.videoSource;
    }
    if (ep.videoSource === 'youtube' && typeof body.youtubeUrl === 'string' && body.youtubeUrl.trim()) {
      const extracted = extractYouTubeId(body.youtubeUrl.trim());
      if (extracted) {
        ep.youtubeUrl = body.youtubeUrl.trim();
        ep.youtubeVideoId = extracted;
      }
    }
    if (ep.videoSource === 'upload' && typeof body.storageUrl === 'string' && body.storageUrl.trim()) {
      const safeStorage = sanitizeMediaValue(body.storageUrl, false);
      if (safeStorage && (safeStorage.startsWith('/api/entertainment/media/') || isSafeHttpUrl(safeStorage))) {
        ep.storageUrl = safeStorage;
      }
    }
    if (['Published', 'Draft'].includes(body.publishStatus)) ep.publishStatus = body.publishStatus;
    ep.updatedAt = new Date().toISOString();

    addAuditLog(req.authUser!.name, `Updated episode "${ep.title}" (#${ep.episodeNumber})`);
    broadcastPublicUpdate('entertainment', 'updated');
    res.json({ success: true, episode: ep });
  });

  app.delete('/api/admin/entertainment/episodes/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.entertainmentEpisodes || []).findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'পর্ব পাওয়া যায়নি।' });
    const [removed] = db.entertainmentEpisodes.splice(idx, 1);
    markDocDeleted('entertainment_episodes', removed.id);
    deleteLocalMediaFileIfOwned(removed.storageUrl);
    db.entertainmentWatchHistory = (db.entertainmentWatchHistory || []).filter(
      (h) => !(h.itemType === 'episode' && h.itemId === removed.id)
    );
    db.entertainmentBookmarks = (db.entertainmentBookmarks || []).filter(
      (b) => !(b.itemType === 'episode' && b.itemId === removed.id)
    );
    addAuditLog(req.authUser!.name, `Permanently deleted episode "${removed.title}"`);
    broadcastPublicUpdate('entertainment', 'deleted');
    res.json({ success: true, message: 'পর্বটি স্থায়ীভাবে মুছে ফেলা হয়েছে।' });
  });

  // Admin: Hero Featured Content Config
  app.put('/api/admin/entertainment/featured', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const heroMode = ['default', 'video', 'series'].includes(body.heroMode) ? body.heroMode : 'default';
    db.entertainmentFeaturedContent = {
      heroMode,
      heroVideoId: sanitizeText(body.heroVideoId, 120),
      heroSeriesId: sanitizeText(body.heroSeriesId, 120),
      customHeadline: sanitizeText(body.customHeadline || DEFAULT_ENTERTAINMENT_FEATURED.customHeadline, 200),
      customSubtitle: sanitizeText(body.customSubtitle || DEFAULT_ENTERTAINMENT_FEATURED.customSubtitle, 400),
      customBackdropUrl:
        sanitizeMediaValue(body.customBackdropUrl, false) || DEFAULT_ENTERTAINMENT_FEATURED.customBackdropUrl,
    };
    addAuditLog(req.authUser!.name, `Updated Knowledge & Entertainment Hero Featured Content (${heroMode})`);
    broadcastPublicUpdate('entertainment', 'updated');
    res.json({ success: true, featuredContent: db.entertainmentFeaturedContent });
  });

  app.put('/api/admin/settings', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    Object.assign(db.academySettings, {
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : db.academySettings.name,
      tagline: typeof body.tagline === 'string' ? body.tagline.trim() : db.academySettings.tagline,
      logo: sanitizeMediaValue(body.logo, false) || db.academySettings.logo,
      heroCover: sanitizeMediaValue(body.heroCover, false) || db.academySettings.heroCover,
      hotline: typeof body.hotline === 'string' ? body.hotline.trim() : db.academySettings.hotline,
      supportEmail: typeof body.supportEmail === 'string' ? body.supportEmail.trim() : db.academySettings.supportEmail,
      mainAddress: typeof body.mainAddress === 'string' ? body.mainAddress.trim() : db.academySettings.mainAddress,
      aboutText: typeof body.aboutText === 'string' ? body.aboutText.trim() : db.academySettings.aboutText,
      paymentBkash: typeof body.paymentBkash === 'string' ? body.paymentBkash.trim() : db.academySettings.paymentBkash,
      paymentNagad: typeof body.paymentNagad === 'string' ? body.paymentNagad.trim() : db.academySettings.paymentNagad,
      paymentRocket: typeof body.paymentRocket === 'string' ? body.paymentRocket.trim() : db.academySettings.paymentRocket,
      paymentBank: typeof body.paymentBank === 'string' ? body.paymentBank.trim() : db.academySettings.paymentBank,
      bookAppUrl: typeof body.bookAppUrl === 'string' ? (isSafeHttpUrl(body.bookAppUrl.trim()) ? body.bookAppUrl.trim() : '') : db.academySettings.bookAppUrl,
      maleTeacherAvatar: sanitizeMediaValue(body.maleTeacherAvatar, false) || db.academySettings.maleTeacherAvatar,
      femaleTeacherAvatar: sanitizeMediaValue(body.femaleTeacherAvatar, false) || db.academySettings.femaleTeacherAvatar,
    });
    addAuditLog(req.authUser!.name, 'Updated Academy Settings & Contact Info');
    broadcastPublicUpdate('settings', 'updated');
    res.json({ success: true, academySettings: db.academySettings });
  });

  app.put('/api/admin/users/:id/role', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    const role = req.body?.role;
    if (!['Student', 'Teacher', 'Admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role' });
    }
    if (isAuthorizedAdminEmail(target.email) && role !== 'Admin') {
      return res.status(400).json({ success: false, message: 'Super Admin role cannot be downgraded.' });
    }
    target.role = role;
    if (role === 'Teacher') {
      target.teacherApproved = true;
      if (!target.designation) target.designation = 'Academy Instructor';
    }
    addAuditLog(req.authUser!.name, `Changed role for ${target.name} (${target.email}) to ${role}`);
    broadcastPublicUpdate('profiles', 'updated');
    res.json({ success: true, user: sanitizeUser(target) });
  });

  // Admin: Add Book to 'একাডেমিক পড়ার বাহিরে' Reader App
  app.post('/api/admin/reader-books', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const author = String(body.author || '').trim();
    if (!title || !author) {
      return res.status(400).json({ success: false, message: 'বইয়ের নাম এবং লেখকের নাম দিন।' });
    }
    const externalUrl = String(body.externalUrl || '').trim();
    if (externalUrl && !isSafeHttpUrl(externalUrl)) {
      return res.status(400).json({ success: false, message: 'গোল্ডেন বাটনের লিংক অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে।' });
    }
    const newBook = {
      id: `rb-${Date.now()}`,
      title,
      author,
      publisher: String(body.publisher || db.academySettings.name).trim(),
      category: String(body.category || 'Self-Development').trim(),
      type: String(body.type || 'ই-বুক বই').trim(),
      cover: sanitizeMediaValue(body.cover, false),
      description: String(body.description || '').trim(),
      content: String(body.content || '').trim(),
      pdfData: sanitizeMediaValue(body.pdfData, true),
      externalUrl,
      downloads: 0,
      status: 'Published',
      addedBy: req.authUser!.name,
      createdAt: new Date().toISOString(),
    };
    db.readerBooks.unshift(newBook);
    addAuditLog(req.authUser!.name, `Published reader book "${newBook.title}" by ${newBook.author}`);
    broadcastPublicUpdate('reader_books', 'created');
    res.json({ success: true, book: newBook });
  });

  app.put('/api/admin/reader-books/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const book = db.readerBooks.find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ success: false, message: 'বই পাওয়া যায়নি।' });
    const body = req.body || {};
    if (typeof body.externalUrl === 'string') {
      const nextUrl = body.externalUrl.trim();
      if (nextUrl && !isSafeHttpUrl(nextUrl)) {
        return res.status(400).json({ success: false, message: 'গোল্ডেন বাটনের লিংক অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে।' });
      }
      book.externalUrl = nextUrl;
    }
    if (typeof body.title === 'string' && body.title.trim()) book.title = body.title.trim();
    if (typeof body.author === 'string' && body.author.trim()) book.author = body.author.trim();
    if (typeof body.publisher === 'string') book.publisher = body.publisher.trim();
    if (typeof body.description === 'string') book.description = body.description.trim();
    if (typeof body.cover === 'string') book.cover = sanitizeMediaValue(body.cover, false) || book.cover;
    addAuditLog(req.authUser!.name, `Updated reader book "${book.title}"`);
    broadcastPublicUpdate('reader_books', 'updated');
    res.json({ success: true, book });
  });

  app.delete('/api/admin/reader-books/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = db.readerBooks.findIndex((b) => b.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'বই পাওয়া যায়নি।' });
    const [removed] = db.readerBooks.splice(idx, 1);
    markDocDeleted('reader_books', removed.id);
    for (const user of db.users) {
      if (Array.isArray(user.purchasedBooks) && user.purchasedBooks.includes(removed.id)) {
        user.purchasedBooks = user.purchasedBooks.filter((bid) => bid !== removed.id);
      }
    }
    addAuditLog(req.authUser!.name, `Permanently deleted reader book "${removed.title}"`);
    broadcastPublicUpdate('reader_books', 'deleted');
    res.json({ success: true, message: 'বইটি স্থায়ীভাবে মুছে ফেলা হয়েছে।' });
  });

  // Admin: Free Educational Resources
  app.post('/api/admin/resources', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const resource = {
      id: `res-${Date.now()}`,
      title: String(body.title || '').trim(),
      category: String(body.category || 'Class Notes').trim(),
      class: String(body.class || 'HSC').trim(),
      size: String(body.size || 'PDF').trim(),
      content: String(body.content || '').trim(),
      fileData: sanitizeMediaValue(body.fileData, true),
      downloads: 0,
      date: new Date().toISOString().split('T')[0],
    };
    if (!resource.title) return res.status(400).json({ success: false, message: 'রিসোর্সের নাম দিন।' });
    db.resources.unshift(resource);
    addAuditLog(req.authUser!.name, `Published free resource "${resource.title}"`);
    broadcastPublicUpdate('resources', 'created');
    res.json({ success: true, resource });
  });

  app.delete('/api/admin/resources/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    markDocDeleted('resources', req.params.id);
    db.resources = db.resources.filter((r) => r.id !== req.params.id);
    saveDB();
    broadcastPublicUpdate('resources', 'deleted');
    res.json({ success: true });
  });

  // Admin: Offline Branches & Batches
  app.post('/api/admin/offline-branches', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const branch = {
      id: `ob-${Date.now()}`,
      name: String(body.name || '').trim(),
      address: String(body.address || '').trim(),
      phone: String(body.phone || '').trim(),
      rooms: String(body.rooms || '').trim(),
      notice: String(body.notice || '').trim(),
    };
    if (!branch.name || !branch.address) {
      return res.status(400).json({ success: false, message: 'ব্রাঞ্চের নাম এবং ঠিকানা দিন।' });
    }
    db.offlineBranches.push(branch);
    addAuditLog(req.authUser!.name, `Added offline branch "${branch.name}"`);
    broadcastPublicUpdate('offline_branches', 'created');
    res.json({ success: true, branch });
  });

  app.delete('/api/admin/offline-branches/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    markDocDeleted('offline_branches', req.params.id);
    db.offlineBranches = db.offlineBranches.filter((b) => b.id !== req.params.id);
    saveDB();
    broadcastPublicUpdate('offline_branches', 'deleted');
    res.json({ success: true });
  });

  app.post('/api/admin/offline-batches', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const batch = {
      id: `batch-${Date.now()}`,
      name: String(body.name || '').trim(),
      branch: String(body.branch || '').trim(),
      room: String(body.room || '').trim(),
      instructor: String(body.instructor || '').trim(),
      schedule: String(body.schedule || '').trim(),
      capacity: Number(body.capacity) || 40,
      enrolled: 0,
      monthlyFee: Number(body.monthlyFee) || 0,
      status: 'Active',
    };
    if (!batch.name) return res.status(400).json({ success: false, message: 'ব্যাচের নাম দিন।' });
    db.offlineBatches.push(batch);
    addAuditLog(req.authUser!.name, `Created offline batch "${batch.name}"`);
    broadcastPublicUpdate('offline_batches', 'created');
    res.json({ success: true, batch });
  });

  app.delete('/api/admin/offline-batches/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    markDocDeleted('offline_batches', req.params.id);
    db.offlineBatches = db.offlineBatches.filter((b) => b.id !== req.params.id);
    saveDB();
    broadcastPublicUpdate('offline_batches', 'deleted');
    res.json({ success: true });
  });

  // Admin: Approve/Reject/Delete Courses, Books, Exams, Notifications, Inquiries, Cloud Restore
  app.put('/api/admin/courses/:id/status', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const course = db.courses.find((c) => c.id === req.params.id);
    if (!course) return res.status(404).json({ success: false, message: 'কোর্স পাওয়া যায়নি।' });
    course.status = req.body?.status === 'Rejected' ? 'Rejected' : 'Published';
    addAuditLog(req.authUser!.name, `Course "${course.title}" marked as ${course.status}`);
    broadcastPublicUpdate('courses', 'updated');
    res.json({ success: true, course });
  });

  app.delete('/api/admin/courses/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = db.courses.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'কোর্স পাওয়া যায়নি।' });
    const [removed] = db.courses.splice(idx, 1);
    markDocDeleted('courses', removed.id);
    addAuditLog(req.authUser!.name, `Deleted course "${removed.title}"`);
    broadcastPublicUpdate('courses', 'deleted');
    res.json({ success: true });
  });

  app.put('/api/admin/books/:id/status', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const book = db.academicBooks.find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ success: false, message: 'বই পাওয়া যায়নি।' });
    book.status = req.body?.status === 'Rejected' ? 'Rejected' : 'Published';
    addAuditLog(req.authUser!.name, `Academic book "${book.title}" marked as ${book.status}`);
    broadcastPublicUpdate('academic_books', 'updated');
    res.json({ success: true, book });
  });

  app.delete('/api/admin/books/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = db.academicBooks.findIndex((b) => b.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'বই পাওয়া যায়নি।' });
    const [removed] = db.academicBooks.splice(idx, 1);
    markDocDeleted('academic_books', removed.id);
    for (const user of db.users) {
      if (Array.isArray(user.purchasedBooks) && user.purchasedBooks.includes(removed.id)) {
        user.purchasedBooks = user.purchasedBooks.filter((bid) => bid !== removed.id);
      }
    }
    addAuditLog(req.authUser!.name, `Permanently deleted academic book "${removed.title}"`);
    broadcastPublicUpdate('academic_books', 'deleted');
    res.json({ success: true, message: 'একাডেমিক বইটি স্থায়ীভাবে মুছে ফেলা হয়েছে।' });
  });

  app.delete('/api/admin/exams/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = db.exams.findIndex((ex) => ex.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'পরীক্ষা পাওয়া যায়নি।' });
    const [removed] = db.exams.splice(idx, 1);
    markDocDeleted('exams', removed.id);
    addAuditLog(req.authUser!.name, `Deleted exam "${removed.title}"`);
    broadcastPublicUpdate('exams', 'deleted');
    res.json({ success: true });
  });

  app.put('/api/admin/payments/:id/verify', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const payment = db.payments.find((p) => p.id === req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
    const status = req.body?.status === 'Rejected' ? 'Rejected' : 'Verified';
    payment.status = status;

    if (status === 'Verified') {
      const student = db.users.find((u) => u.id === payment.userId);
      if (student) {
        if (payment.itemType === 'course' && !student.enrolledCourses.includes(payment.itemId)) {
          student.enrolledCourses.push(payment.itemId);
        }
        if (payment.itemType === 'book' && !student.purchasedBooks.includes(payment.itemId)) {
          student.purchasedBooks.push(payment.itemId);
        }
        if (payment.itemType === 'batch' && !student.enrolledBatches.includes(payment.itemId)) {
          student.enrolledBatches.push(payment.itemId);
        }
      }
    }
    addAuditLog(req.authUser!.name, `Payment ${payment.trxId} (${payment.itemTitle}) marked ${status}`);
    res.json({ success: true, payment });
  });

  app.post('/api/admin/notifications', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const { title, message, audience } = req.body || {};
    if (!title || !message) return res.status(400).json({ success: false, message: 'শিরোনাম ও বার্তা দিন।' });
    const notif = {
      id: `notif-${Date.now()}`,
      title: String(title).trim(),
      message: String(message).trim(),
      audience: audience || 'All',
      date: new Date().toISOString().split('T')[0],
    };
    db.notifications.unshift(notif);
    addAuditLog(req.authUser!.name, `Sent notification "${notif.title}"`);
    if (notif.audience === 'All' || !notif.audience) broadcastPublicUpdate('notifications', 'created');
    res.json({ success: true, notification: notif });
  });

  app.delete('/api/admin/notifications/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = db.notifications.findIndex((n) => n.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'নোটিফিকেশন পাওয়া যায়নি।' });
    const [removed] = db.notifications.splice(idx, 1);
    markDocDeleted('notifications', removed.id);
    addAuditLog(req.authUser!.name, `Deleted notification "${removed.title}"`);
    broadcastPublicUpdate('notifications', 'deleted');
    res.json({ success: true });
  });

  app.put('/api/admin/inquiries/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const inq = (db.customerInquiries || []).find((i) => i.id === req.params.id);
    if (!inq) return res.status(404).json({ success: false, message: 'গ্রাহকের তথ্য পাওয়া যায়নি।' });
    const body = req.body || {};
    if (['New', 'Contacted', 'Resolved'].includes(body.status)) {
      inq.status = body.status;
    }
    if (typeof body.adminNote === 'string') {
      inq.adminNote = sanitizeText(body.adminNote, 1000);
    }
    inq.updatedAt = new Date().toISOString();
    addAuditLog(req.authUser!.name, `Updated customer inquiry "${inq.name}" (${inq.status})`);
    res.json({ success: true, inquiry: inq });
  });

  app.delete('/api/admin/inquiries/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.customerInquiries || []).findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'গ্রাহকের তথ্য পাওয়া যায়নি।' });
    const [removed] = db.customerInquiries.splice(idx, 1);
    addAuditLog(req.authUser!.name, `Deleted customer inquiry from "${removed.name}"`);
    res.json({ success: true });
  });

  app.post('/api/admin/restore-from-cloud', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const replaceMode = body.replace === true;

    const mergeById = <T extends { id: string }>(existing: T[], incoming: unknown): T[] => {
      if (!Array.isArray(incoming)) return existing;
      const incomingTyped = incoming.filter((x): x is T => Boolean(x && typeof x === 'object' && typeof (x as any).id === 'string'));
      if (replaceMode) return incomingTyped;
      const map = new Map<string, T>();
      for (const item of existing) map.set(item.id, item);
      for (const item of incomingTyped) {
        const prev = map.get(item.id);
        map.set(item.id, prev ? { ...prev, ...item } : item);
      }
      return Array.from(map.values());
    };

    if (body.academySettings && typeof body.academySettings === 'object') {
      const incomingSettings = { ...body.academySettings };
      if (
        !incomingSettings.heroCover ||
        incomingSettings.heroCover === '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png'
      ) {
        incomingSettings.heroCover = db.academySettings.heroCover || '/assets/aistudio/________________e6daf52f.png';
      }
      db.academySettings = { ...db.academySettings, ...incomingSettings };
    }
    if (body.entertainmentFeaturedContent && typeof body.entertainmentFeaturedContent === 'object') {
      db.entertainmentFeaturedContent = {
        ...DEFAULT_ENTERTAINMENT_FEATURED,
        ...db.entertainmentFeaturedContent,
        ...body.entertainmentFeaturedContent,
      };
    }

    db.courses = mergeById(db.courses, body.courses);
    db.academicBooks = mergeById(db.academicBooks, body.academicBooks);
    db.readerBooks = mergeById(db.readerBooks, body.readerBooks);
    db.videoClasses = mergeById(db.videoClasses || [], body.videoClasses);
    db.clothProducts = mergeById(db.clothProducts || [], body.clothProducts);
    db.resources = mergeById(db.resources, body.resources);
    db.offlineBranches = mergeById(db.offlineBranches, body.offlineBranches);
    db.offlineBatches = mergeById(db.offlineBatches, body.offlineBatches);
    db.posts = mergeById(db.posts, body.posts);
    db.notifications = mergeById(db.notifications, body.notifications);
    db.payments = mergeById(db.payments, body.payments);
    db.customerInquiries = mergeById(db.customerInquiries || [], body.customerInquiries);
    db.skillSubmissions = mergeById(db.skillSubmissions || [], body.skillSubmissions);
    db.entertainmentVideos = mergeById(db.entertainmentVideos || [], body.entertainmentVideos);
    db.entertainmentSeries = mergeById(db.entertainmentSeries || [], body.entertainmentSeries);
    db.entertainmentEpisodes = mergeById(db.entertainmentEpisodes || [], body.entertainmentEpisodes);
    db.youtubePlaylists = mergeById(db.youtubePlaylists || [], body.youtubePlaylists);

    if (Array.isArray(body.skillCategories) && body.skillCategories.length > 0) {
      db.skillCategories = mergeById(db.skillCategories || [], body.skillCategories);
    }
    if (Array.isArray(body.entertainmentCategories) && body.entertainmentCategories.length > 0) {
      db.entertainmentCategories = mergeById(db.entertainmentCategories || [], body.entertainmentCategories);
    }

    if (Array.isArray(body.exams)) {
      const answerKeysMap = new Map<string, Record<string, number>>();
      if (Array.isArray(body.examAnswerKeys)) {
        for (const k of body.examAnswerKeys) {
          if (k && k.examId && k.answers && typeof k.answers === 'object') {
            answerKeysMap.set(k.examId, k.answers);
          }
        }
      }
      const restoredExams = body.exams
        .filter((ex: any) => ex && typeof ex === 'object' && typeof ex.id === 'string')
        .map((ex: any) => {
          const keys = answerKeysMap.get(ex.id);
          if (!keys || !Array.isArray(ex.questions)) return ex;
          return {
            ...ex,
            questions: ex.questions.map((q: any) => ({
              ...q,
              correctIndex:
                q.correctIndex !== undefined
                  ? q.correctIndex
                  : keys[q.id] !== undefined
                  ? Number(keys[q.id])
                  : 0,
            })),
          };
        });
      db.exams = mergeById(db.exams, restoredExams);
    }

    if (Array.isArray(body.publicProfiles)) {
      const userMap = new Map<string, UserRecord>();
      for (const existing of db.users) userMap.set(existing.id, existing);
      for (const p of body.publicProfiles) {
        if (!p || typeof p.id !== 'string' || !p.name) continue;
        const prev = userMap.get(p.id);
        const restoredRole: 'Student' | 'Teacher' = p.role === 'Teacher' ? 'Teacher' : 'Student';
        if (prev) {
          userMap.set(prev.id, {
            ...prev,
            ownerUid: prev.ownerUid || p.ownerUid,
            name: prev.name || p.name,
            avatar: prev.avatar || p.avatar || '',
            coverPhoto: prev.coverPhoto || p.coverPhoto || '',
            institution: prev.institution || p.institution || '',
            classLevel: prev.classLevel || p.classLevel || 'HSC',
            department: prev.department || p.department || 'Science',
            board: prev.board || p.board || 'Dhaka',
            session: prev.session || p.session || '2026',
            bio: prev.bio || p.bio || '',
            dreams: prev.dreams || p.dreams || '',
            bestSubjects: (prev.bestSubjects && prev.bestSubjects.length > 0) ? prev.bestSubjects : (Array.isArray(p.bestSubjects) ? p.bestSubjects : []),
            skills: (prev.skills && prev.skills.length > 0) ? prev.skills : (Array.isArray(p.skills) ? p.skills : []),
            achievements: (prev.achievements && prev.achievements.length > 0) ? prev.achievements : (Array.isArray(p.achievements) ? p.achievements : []),
            designation: prev.designation || p.designation,
            experience: prev.experience || p.experience,
            qualifications: prev.qualifications || p.qualifications,
            subjects: (prev.subjects && prev.subjects.length > 0) ? prev.subjects : (Array.isArray(p.subjects) ? p.subjects : prev.subjects),
          });
        } else {
          userMap.set(p.id, {
            id: p.id,
            ownerUid: p.ownerUid,
            name: p.name,
            email: '',
            mobile: '',
            role: restoredRole,
            fatherName: '',
            motherName: '',
            institution: p.institution || '',
            classLevel: p.classLevel || (restoredRole === 'Teacher' ? 'Instructor' : 'HSC'),
            department: ['Science', 'Arts', 'Commerce', 'Humanities'].includes(p.department) ? p.department : 'Science',
            board: p.board || 'Dhaka',
            session: p.session || '2026',
            address: '',
            avatar: p.avatar || '',
            coverPhoto: p.coverPhoto || '',
            bio: p.bio || '',
            dreams: p.dreams || '',
            bestSubjects: Array.isArray(p.bestSubjects) ? p.bestSubjects : [],
            skills: Array.isArray(p.skills) ? p.skills : [],
            achievements: Array.isArray(p.achievements) ? p.achievements : [],
            ...(restoredRole === 'Teacher'
              ? {
                  teacherApproved: true,
                  designation: p.designation || 'শিক্ষক (Faculty Instructor)',
                  experience: p.experience || '',
                  qualifications: p.qualifications || '',
                  subjects: Array.isArray(p.subjects) ? p.subjects : [],
                }
              : {}),
            enrolledCourses: [],
            purchasedBooks: [],
            enrolledBatches: [],
            guardianConsent: true,
            privacy: {
              showProfilePublicly: p.showProfilePublicly !== false,
              showAvatarPublicly: p.showAvatarPublicly !== false,
              showInstitution: p.showInstitution !== false,
              showAchievements: p.showAchievements !== false,
            },
            createdAt: p.createdAt || new Date().toISOString(),
          });
        }
      }
      db.users = Array.from(userMap.values());
    }

    if (Array.isArray(body.users)) {
      const userMap = new Map<string, UserRecord>();
      for (const existing of db.users) userMap.set(existing.id, existing);
      for (const u of body.users) {
        if (!u || typeof u.id !== 'string' || !u.name) continue;
        const emailLower = typeof u.email === 'string' ? u.email.trim().toLowerCase() : '';
        const prev =
          userMap.get(u.id) ||
          (emailLower ? db.users.find((x) => x.email && x.email.trim().toLowerCase() === emailLower) : undefined);
        const isAuthAdmin = isAuthorizedAdminEmail(emailLower);
        const normalizedPrivacy = u.privacy && typeof u.privacy === 'object'
          ? u.privacy
          : {
              showProfilePublicly: u.showProfilePublicly !== false,
              showAvatarPublicly: u.showAvatarPublicly !== false,
              showInstitution: u.showInstitution !== false,
              showAchievements: u.showAchievements !== false,
            };
        userMap.set(prev ? prev.id : u.id, {
          ...(prev || {}),
          ...u,
          id: prev ? prev.id : u.id,
          ownerUid: u.ownerUid || prev?.ownerUid,
          email: u.email || prev?.email || '',
          mobile: u.mobile || prev?.mobile || '',
          avatar: u.avatar || prev?.avatar || '',
          coverPhoto: u.coverPhoto || prev?.coverPhoto || '',
          bestSubjects: Array.isArray(u.bestSubjects) ? u.bestSubjects : (prev?.bestSubjects || []),
          skills: Array.isArray(u.skills) ? u.skills : (prev?.skills || []),
          achievements: Array.isArray(u.achievements) ? u.achievements : (prev?.achievements || []),
          subjects: Array.isArray(u.subjects) ? u.subjects : prev?.subjects,
          enrolledCourses: Array.from(new Set([...(prev?.enrolledCourses || []), ...(Array.isArray(u.enrolledCourses) ? u.enrolledCourses : [])])),
          purchasedBooks: Array.from(new Set([...(prev?.purchasedBooks || []), ...(Array.isArray(u.purchasedBooks) ? u.purchasedBooks : [])])),
          enrolledBatches: Array.from(new Set([...(prev?.enrolledBatches || []), ...(Array.isArray(u.enrolledBatches) ? u.enrolledBatches : [])])),
          privacy: normalizedPrivacy,
          role: isAuthAdmin ? 'Admin' : u.role === 'Teacher' ? 'Teacher' : 'Student',
          passwordHash: prev?.passwordHash,
        });
      }
      db.users = Array.from(userMap.values());
    }

    saveDB();
    addAuditLog(req.authUser!.name, `Restored academy data from ${replaceMode ? 'backup' : 'cloud'} snapshot`);
    broadcastPublicUpdate('all', 'restored');
    res.json({ success: true, message: 'সকল তথ্য সফলভাবে পুনরুদ্ধার হয়েছে!' });
  });

  // Admin: Important Video Classes (YouTube Auto-Embed)
  app.post('/api/admin/video-classes', authenticate, requireAdmin, async (req: AuthRequest, res) => {
    const body = req.body || {};
    const youtubeUrl = String(body.youtubeUrl || '').trim();
    const videoId = extractYouTubeId(youtubeUrl);
    if (!videoId) {
      return res.status(400).json({ success: false, message: 'সঠিক YouTube ভিডিও লিংক দিন।' });
    }
    let title = String(body.title || '').trim();
    let thumbnail = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    if (!title) {
      try {
        const oembedResp = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`
        );
        if (oembedResp.ok) {
          const oembedData: any = await oembedResp.json();
          if (oembedData.title) title = String(oembedData.title);
          if (oembedData.thumbnail_url) thumbnail = String(oembedData.thumbnail_url);
        }
      } catch {
        // ignore fallback
      }
    }
    const videoClass = {
      id: `vc-${Date.now()}`,
      title: title || 'গুরুত্বপূর্ণ ভিডিও ক্লাস',
      youtubeUrl,
      videoId,
      thumbnail,
      subject: String(body.subject || 'সাধারণ').trim(),
      instructor: String(body.instructor || req.authUser!.name).trim(),
      description: String(body.description || '').trim(),
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.videoClasses)) db.videoClasses = [];
    db.videoClasses.unshift(videoClass);
    addAuditLog(req.authUser!.name, `Added important video class "${videoClass.title}"`);
    broadcastPublicUpdate('video_classes', 'created');
    res.json({ success: true, videoClass });
  });

  app.delete('/api/admin/video-classes/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.videoClasses || []).findIndex((v) => v.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'ভিডিও ক্লাস পাওয়া যায়নি।' });
    const [removed] = db.videoClasses.splice(idx, 1);
    markDocDeleted('video_classes', removed.id);
    if (removed.playlistId && Array.isArray(db.youtubePlaylists)) {
      const remaining = (db.videoClasses || []).filter((v) => v.playlistId === removed.playlistId).length;
      if (remaining === 0) {
        db.youtubePlaylists = db.youtubePlaylists.filter(
          (p) => !(p.playlistId === removed.playlistId && p.targetSection === 'video-classes')
        );
      } else {
        db.youtubePlaylists.forEach((p) => {
          if (p.playlistId === removed.playlistId && p.targetSection === 'video-classes') {
            p.importedCount = remaining;
          }
        });
      }
    }
    addAuditLog(req.authUser!.name, `Permanently deleted video class "${removed.title}"`);
    broadcastPublicUpdate('video_classes', 'deleted');
    res.json({ success: true, message: 'ভিডিও ক্লাসটি স্থায়ীভাবে মুছে ফেলা হয়েছে।' });
  });

  // Admin: YouTube Playlist Fetch (Paginated YouTube Data API v3 + safe canonical public fallback)
  app.post('/api/admin/youtube/fetch-playlist', authenticate, requireAdmin, async (req: AuthRequest, res) => {
    const playlistUrl = String(req.body?.playlistUrl || '').trim();
    const targetSection = req.body?.targetSection === 'entertainment' ? 'entertainment' : 'video-classes';
    const playlistId = extractYouTubePlaylistId(playlistUrl);
    if (!playlistId) {
      return res.status(400).json({
        success: false,
        message: 'সঠিক YouTube Playlist লিংক অথবা Playlist ID (যেমন: ...?list=PL...) দিন।',
      });
    }

    const existingVideoIds = new Set<string>(
      targetSection === 'entertainment'
        ? (db.entertainmentVideos || []).map((v) => String(v.youtubeVideoId || '')).filter(Boolean)
        : (db.videoClasses || []).map((v) => String(v.videoId || '')).filter(Boolean)
    );

    const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();

    if (apiKey) {
      try {
        const metaUrl = `https://www.googleapis.com/youtube/v3/playlists?part=snippet,contentDetails&id=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}`;
        const metaResp = await fetch(metaUrl);
        const metaJson: any = await metaResp.json().catch(() => ({}));

        if (!metaResp.ok) {
          const reason = metaJson?.error?.errors?.[0]?.reason || '';
          if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
            return res.status(429).json({
              success: false,
              message: 'YouTube Data API-এর দৈনিক কোটা শেষ হয়ে গেছে। অনুগ্রহ করে পরে চেষ্টা করুন।',
            });
          }
          if (reason === 'keyInvalid' || reason === 'accessNotConfigured') {
            return res.status(403).json({
              success: false,
              message: 'YouTube Data API Key সঠিক নয় বা সক্রিয় করা হয়নি।',
            });
          }
          return res.status(metaResp.status).json({
            success: false,
            message: metaJson?.error?.message || 'YouTube প্লেলিস্টের তথ্য আনা যায়নি।',
          });
        }

        const playlistObj = Array.isArray(metaJson?.items) ? metaJson.items[0] : null;
        if (!playlistObj) {
          return res.status(404).json({
            success: false,
            message: 'প্লেলিস্টটি পাওয়া যায়নি অথবা এটি Private / Unlisted অবস্থায় রয়েছে।',
          });
        }

        const playlistTitle = sanitizeText(playlistObj.snippet?.title || 'YouTube Playlist', 240);
        const channelTitle = sanitizeText(playlistObj.snippet?.channelTitle || '', 160);
        const playlistThumb =
          playlistObj.snippet?.thumbnails?.high?.url ||
          playlistObj.snippet?.thumbnails?.medium?.url ||
          playlistObj.snippet?.thumbnails?.default?.url ||
          '';

        const rawItems: any[] = [];
        let pageToken: string | undefined = '';
        let pageCount = 0;
        const MAX_PAGES = 40; // supports up to 2,000 videos per playlist safely

        while (pageToken !== undefined && pageCount < MAX_PAGES) {
          pageCount += 1;
          const itemsUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails,status&maxResults=50&playlistId=${encodeURIComponent(playlistId)}&key=${encodeURIComponent(apiKey)}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
          const itemsResp = await fetch(itemsUrl);
          const itemsJson: any = await itemsResp.json().catch(() => ({}));
          if (!itemsResp.ok) {
            const reason = itemsJson?.error?.errors?.[0]?.reason || '';
            if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
              return res.status(429).json({
                success: false,
                message: 'প্লেলিস্ট পড়ার সময় YouTube API কোটা শেষ হয়ে গেছে।',
              });
            }
            return res.status(itemsResp.status).json({
              success: false,
              message: itemsJson?.error?.message || 'প্লেলিস্টের ভিডিও তালিকা আনা ব্যর্থ হয়েছে।',
            });
          }

          if (Array.isArray(itemsJson?.items)) {
            rawItems.push(...itemsJson.items);
          }
          pageToken = typeof itemsJson?.nextPageToken === 'string' && itemsJson.nextPageToken
            ? itemsJson.nextPageToken
            : undefined;
        }

        const candidateIds = Array.from(
          new Set(
            rawItems
              .map((it) => String(it?.contentDetails?.videoId || it?.snippet?.resourceId?.videoId || '').trim())
              .filter((vid) => /^[a-zA-Z0-9_-]{6,20}$/.test(vid))
          )
        );

        const videoDetailsMap = new Map<string, any>();
        for (let i = 0; i < candidateIds.length; i += 50) {
          const batch = candidateIds.slice(i, i + 50);
          const vidUrl = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,snippet,status&id=${encodeURIComponent(batch.join(','))}&key=${encodeURIComponent(apiKey)}`;
          const vidResp = await fetch(vidUrl);
          if (vidResp.ok) {
            const vidJson: any = await vidResp.json().catch(() => ({}));
            if (Array.isArray(vidJson?.items)) {
              for (const v of vidJson.items) {
                if (v?.id) videoDetailsMap.set(String(v.id), v);
              }
            }
          }
        }

        const mappedVideos = rawItems.map((it, idx) => {
          const vid = String(it?.contentDetails?.videoId || it?.snippet?.resourceId?.videoId || '').trim();
          const rawTitle = String(it?.snippet?.title || '').trim();
          const rawPrivacy = String(it?.status?.privacyStatus || '').toLowerCase();
          const detail = vid ? videoDetailsMap.get(vid) : null;
          const detailPrivacy = String(detail?.status?.privacyStatus || rawPrivacy).toLowerCase();

          let availability: 'available' | 'private' | 'deleted' | 'unavailable' = 'available';
          if (!vid || rawTitle === 'Deleted video') {
            availability = 'deleted';
          } else if (rawTitle === 'Private video' || rawPrivacy === 'private' || detailPrivacy === 'private') {
            availability = 'private';
          } else if (rawPrivacy === 'privacyStatusUnspecified' || !detail) {
            availability = 'unavailable';
          }

          const thumb =
            detail?.snippet?.thumbnails?.high?.url ||
            detail?.snippet?.thumbnails?.medium?.url ||
            it?.snippet?.thumbnails?.high?.url ||
            it?.snippet?.thumbnails?.medium?.url ||
            (vid ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg` : '');

          const duration = parseIsoDurationToDisplay(detail?.contentDetails?.duration || '');
          const cleanTitle =
            availability === 'deleted'
              ? 'Deleted Video (মুছে ফেলা ভিডিও)'
              : availability === 'private'
              ? 'Private Video (ব্যক্তিগত ভিডিও)'
              : sanitizeText(detail?.snippet?.title || rawTitle || `Video #${idx + 1}`, 240);

          const order = typeof it?.snippet?.position === 'number' ? it.snippet.position + 1 : idx + 1;
          return {
            videoId: vid || `unavailable-${idx + 1}`,
            youtubeUrl: vid ? `https://www.youtube.com/watch?v=${vid}` : '',
            title: cleanTitle,
            description: sanitizeText(detail?.snippet?.description || it?.snippet?.description || '', 1500),
            thumbnail: isSafeHttpUrl(thumb) ? thumb : '',
            duration,
            channelTitle: sanitizeText(detail?.snippet?.channelTitle || it?.snippet?.videoOwnerChannelTitle || channelTitle, 160),
            originalOrder: order,
            availability,
            alreadyImported: Boolean(vid && existingVideoIds.has(vid)),
          };
        });

        mappedVideos.sort((a, b) => a.originalOrder - b.originalOrder);

        return res.json({
          success: true,
          apiMode: 'youtube_data_api',
          playlistId,
          playlistTitle,
          channelTitle,
          thumbnail: isSafeHttpUrl(playlistThumb) ? playlistThumb : (mappedVideos.find((v) => v.thumbnail)?.thumbnail || ''),
          youtubeUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
          totalCount: mappedVideos.length,
          videos: mappedVideos,
        });
      } catch {
        return res.status(502).json({
          success: false,
          message: 'YouTube Data API-এর সাথে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
        });
      }
    }

    // Resilient canonical public fallback when YOUTUBE_API_KEY is not yet configured in environment
    try {
      const canonicalUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
      const pageResp = await fetch(canonicalUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9,bn;q=0.8',
        },
      });
      if (!pageResp.ok) {
        return res.status(404).json({
          success: false,
          message: 'YouTube প্লেলিস্টটি লোড করা যায়নি। প্লেলিস্টটি Public কি না যাচাই করুন অথবা সার্ভার সেটিংসে YouTube API Key যুক্ত করুন।',
        });
      }
      const html = await pageResp.text();
      const dataMatch = html.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
      if (!dataMatch) {
        return res.status(400).json({
          success: false,
          message: 'প্লেলিস্টের ডেটা শনাক্ত করা যায়নি। অনুগ্রহ করে সঠিক Public YouTube Playlist লিংক দিন অথবা YOUTUBE_API_KEY যুক্ত করুন।',
        });
      }

      let initialData: any = null;
      try {
        initialData = JSON.parse(dataMatch[1]);
      } catch {
        initialData = null;
      }

      const legacyHeader =
        initialData?.header?.playlistHeaderRenderer ||
        initialData?.metadata?.playlistMetadataRenderer ||
        {};
      const pageHeaderVM = initialData?.header?.pageHeaderRenderer?.content?.pageHeaderViewModel || {};
      const playlistTitle = sanitizeText(
        legacyHeader?.title?.simpleText ||
          legacyHeader?.title ||
          pageHeaderVM?.title?.dynamicTextViewModel?.text?.content ||
          initialData?.header?.pageHeaderRenderer?.pageTitle ||
          'YouTube Playlist',
        240
      );

      let fallbackChannel = legacyHeader?.ownerText?.runs?.[0]?.text || '';
      if (!fallbackChannel) {
        const headerMetaRows = pageHeaderVM?.metadata?.contentMetadataViewModel?.metadataRows || [];
        for (const row of headerMetaRows) {
          for (const part of row?.metadataParts || []) {
            const rawAvatarText = part?.avatarStack?.avatarStackViewModel?.text?.content;
            if (typeof rawAvatarText === 'string' && rawAvatarText.trim()) {
              fallbackChannel = rawAvatarText.replace(/^by\s+/i, '').trim();
              break;
            }
          }
          if (fallbackChannel) break;
        }
      }
      const channelTitle = sanitizeText(fallbackChannel, 160);

      const apiKeyMatch = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/);
      const innertubeKey = apiKeyMatch ? apiKeyMatch[1] : '';
      const clientVerMatch = html.match(/"clientVersion":"([^"]+)"/);
      const innertubeClientVer = clientVerMatch ? clientVerMatch[1] : '2.20241101.00.00';
      const visitorMatch = html.match(/"visitorData":"([^"]+)"/);
      const visitorData = visitorMatch ? visitorMatch[1] : '';

      const sectionContents =
        initialData?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content
          ?.sectionListRenderer?.contents || [];
      const itemSectionContents = sectionContents?.[0]?.itemSectionRenderer?.contents || [];
      const legacyPlaylistContents = itemSectionContents?.[0]?.playlistVideoListRenderer?.contents || [];
      const initialList =
        Array.isArray(legacyPlaylistContents) && legacyPlaylistContents.length > 0
          ? legacyPlaylistContents
          : Array.isArray(itemSectionContents)
          ? itemSectionContents
          : [];

      type CollectedEntry =
        | { kind: 'legacy'; data: any }
        | { kind: 'lockup'; data: any };

      const collectedEntries: CollectedEntry[] = [];
      let continuationToken: string | null = null;

      const collectFromList = (list: any[]) => {
        continuationToken = null;
        for (const item of list) {
          if (item?.playlistVideoRenderer) {
            collectedEntries.push({ kind: 'legacy', data: item.playlistVideoRenderer });
          } else if (item?.lockupViewModel) {
            collectedEntries.push({ kind: 'lockup', data: item.lockupViewModel });
          } else if (item?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token) {
            continuationToken = item.continuationItemRenderer.continuationEndpoint.continuationCommand.token;
          } else if (item?.continuationItemViewModel?.continuationCommand?.innertubeCommand?.continuationCommand?.token) {
            continuationToken = item.continuationItemViewModel.continuationCommand.innertubeCommand.continuationCommand.token;
          }
        }
      };

      collectFromList(initialList);

      // Paginate through continuation tokens (max 20 pages = ~2000 videos)
      let contPages = 0;
      while (continuationToken && innertubeKey && contPages < 20) {
        contPages += 1;
        try {
          const contResp = await fetch(
            `https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(innertubeKey)}`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Origin: 'https://www.youtube.com',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              },
              body: JSON.stringify({
                context: {
                  client: {
                    clientName: 'WEB',
                    clientVersion: innertubeClientVer,
                    ...(visitorData ? { visitorData } : {}),
                  },
                },
                continuation: continuationToken,
              }),
            }
          );
          if (!contResp.ok) break;
          const contJson: any = await contResp.json().catch(() => null);
          const nextItems =
            contJson?.onResponseReceivedActions?.[0]?.appendContinuationItemsAction?.continuationItems || [];
          if (!Array.isArray(nextItems) || nextItems.length === 0) break;
          collectFromList(nextItems);
        } catch {
          break;
        }
      }

      if (collectedEntries.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'এই প্লেলিস্টে কোনো পাবলিক ভিডিও পাওয়া যায়নি অথবা এটি Private করা আছে।',
        });
      }

      const extractBadgeText = (node: any): string => {
        if (!node || typeof node !== 'object') return '';
        if (typeof node.text === 'string' && /^\d{1,2}(:\d{2}){1,2}$/.test(node.text.trim())) {
          return node.text.trim();
        }
        if (Array.isArray(node)) {
          for (const el of node) {
            const found = extractBadgeText(el);
            if (found) return found;
          }
        } else {
          for (const val of Object.values(node)) {
            const found = extractBadgeText(val);
            if (found) return found;
          }
        }
        return '';
      };

      const mappedVideos = collectedEntries.map((entry, idx) => {
        if (entry.kind === 'legacy') {
          const r = entry.data;
          const vid = String(r?.videoId || '').trim();
          const titleRuns = r?.title?.runs?.map((t: any) => t?.text || '').join('') || r?.title?.simpleText || '';
          const rawTitle = String(titleRuns || '').trim();
          const isPlayable = r?.isPlayable !== false;
          let availability: 'available' | 'private' | 'deleted' | 'unavailable' = 'available';
          if (!vid || rawTitle === '[Deleted video]' || rawTitle === 'Deleted video') {
            availability = 'deleted';
          } else if (rawTitle === '[Private video]' || rawTitle === 'Private video') {
            availability = 'private';
          } else if (!isPlayable) {
            availability = 'unavailable';
          }

          const thumbs = r?.thumbnail?.thumbnails;
          const rawThumb = Array.isArray(thumbs) && thumbs.length > 0 ? thumbs[thumbs.length - 1]?.url : '';
          const thumb = isSafeHttpUrl(rawThumb)
            ? rawThumb
            : vid
            ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg`
            : '';
          const duration = sanitizeText(r?.lengthText?.simpleText || '', 40);
          const ownerChannel = sanitizeText(r?.shortBylineText?.runs?.[0]?.text || channelTitle, 160);
          const orderText = parseInt(String(r?.index?.simpleText || idx + 1), 10);
          const originalOrder = Number.isFinite(orderText) && orderText > 0 ? orderText : idx + 1;

          return {
            videoId: vid || `unavailable-${idx + 1}`,
            youtubeUrl: vid ? `https://www.youtube.com/watch?v=${vid}` : '',
            title:
              availability === 'deleted'
                ? 'Deleted Video (মুছে ফেলা ভিডিও)'
                : availability === 'private'
                ? 'Private Video (ব্যক্তিগত ভিডিও)'
                : sanitizeText(rawTitle || `Video #${originalOrder}`, 240),
            description: '',
            thumbnail: thumb,
            duration,
            channelTitle: ownerChannel,
            originalOrder,
            availability,
            alreadyImported: Boolean(vid && existingVideoIds.has(vid)),
          };
        }

        // Modern lockupViewModel structure
        const lv = entry.data;
        const watchEp = lv?.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint;
        const vid = String(lv?.contentId || watchEp?.videoId || '').trim();
        const rawTitle = String(
          lv?.metadata?.lockupMetadataViewModel?.title?.content ||
            lv?.rendererContext?.accessibilityContext?.label ||
            ''
        ).trim();
        let availability: 'available' | 'private' | 'deleted' | 'unavailable' = 'available';
        if (!vid || rawTitle === '[Deleted video]' || rawTitle === 'Deleted video') {
          availability = 'deleted';
        } else if (rawTitle === '[Private video]' || rawTitle === 'Private video') {
          availability = 'private';
        }

        const thumbSources = lv?.contentImage?.thumbnailViewModel?.image?.sources;
        const rawThumb =
          Array.isArray(thumbSources) && thumbSources.length > 0 ? thumbSources[thumbSources.length - 1]?.url : '';
        const thumb = isSafeHttpUrl(rawThumb)
          ? rawThumb
          : vid
          ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg`
          : '';
        const duration = sanitizeText(extractBadgeText(lv?.contentImage?.thumbnailViewModel?.overlays || []), 40);
        const ownerChannel = sanitizeText(
          lv?.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows?.[0]
            ?.metadataParts?.[0]?.text?.content || channelTitle,
          160
        );
        const watchIdx = typeof watchEp?.index === 'number' ? watchEp.index + 1 : idx + 1;
        const originalOrder = Number.isFinite(watchIdx) && watchIdx > 0 ? watchIdx : idx + 1;

        return {
          videoId: vid || `unavailable-${idx + 1}`,
          youtubeUrl: vid ? `https://www.youtube.com/watch?v=${vid}` : '',
          title:
            availability === 'deleted'
              ? 'Deleted Video (মুছে ফেলা ভিডিও)'
              : availability === 'private'
              ? 'Private Video (ব্যক্তিগত ভিডিও)'
              : sanitizeText(rawTitle || `Video #${originalOrder}`, 240),
          description: '',
          thumbnail: thumb,
          duration,
          channelTitle: ownerChannel,
          originalOrder,
          availability,
          alreadyImported: Boolean(vid && existingVideoIds.has(vid)),
        };
      });

      mappedVideos.sort((a, b) => a.originalOrder - b.originalOrder);

      return res.json({
        success: true,
        apiMode: 'public_web_fallback',
        playlistId,
        playlistTitle,
        channelTitle,
        thumbnail: mappedVideos.find((v) => v.thumbnail)?.thumbnail || '',
        youtubeUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
        totalCount: mappedVideos.length,
        videos: mappedVideos,
      });
    } catch {
      return res.status(502).json({
        success: false,
        message: 'YouTube প্লেলিস্ট আমদানি ব্যর্থ হয়েছে। লিংকটি সঠিক ও Public কি না পরীক্ষা করুন।',
      });
    }
  });

  // Admin: Batch Publish YouTube Playlist Videos (Zero Duplicates, Exact Serial Order)
  app.post('/api/admin/youtube/publish-playlist', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const playlistId = sanitizeText(body.playlistId, 128);
    const playlistTitle = sanitizeText(body.playlistTitle || 'YouTube Playlist', 240);
    const channelTitle = sanitizeText(body.channelTitle || '', 160);
    const playlistThumbnail = sanitizeMediaValue(body.thumbnail, false);
    const playlistYoutubeUrl = isSafeHttpUrl(String(body.youtubeUrl || ''))
      ? String(body.youtubeUrl).trim().slice(0, 500)
      : `https://www.youtube.com/playlist?list=${playlistId}`;
    const targetSection: 'video-classes' | 'entertainment' =
      body.targetSection === 'entertainment' ? 'entertainment' : 'video-classes';
    const incomingVideos = Array.isArray(body.videos) ? body.videos : [];

    if (!playlistId || incomingVideos.length === 0) {
      return res.status(400).json({ success: false, message: 'প্রকাশ করার মতো কোনো বৈধ ভিডিও পাওয়া যায়নি।' });
    }

    const now = new Date().toISOString();
    const addedVideos: any[] = [];
    let skippedCount = 0;

    if (targetSection === 'entertainment') {
      if (!Array.isArray(db.entertainmentVideos)) db.entertainmentVideos = [];
      const existingVidSet = new Set(
        db.entertainmentVideos.map((v) => String(v.youtubeVideoId || '').trim()).filter(Boolean)
      );
      const categoryId = sanitizeText(body.categoryId || 'ent-skills', 80);
      const cat = (db.entertainmentCategories || []).find((c) => c.id === categoryId);
      const subTopic = sanitizeText(body.subTopic || '', 140);
      const language = sanitizeText(body.language || 'বাংলা', 60);
      const publishStatus = body.publishStatus === 'Draft' ? 'Draft' : 'Published';

      const newItems: any[] = [];
      incomingVideos.forEach((item: any, idx: number) => {
        const vid = String(item?.videoId || '').trim();
        if (!/^[a-zA-Z0-9_-]{6,20}$/.test(vid) || item?.availability !== 'available') {
          skippedCount += 1;
          return;
        }
        if (existingVidSet.has(vid)) {
          skippedCount += 1;
          return;
        }
        existingVidSet.add(vid);
        const order = Math.max(1, Number(item?.playlistOrder || item?.originalOrder || idx + 1));
        const thumb = sanitizeMediaValue(item?.thumbnail, false) || `https://img.youtube.com/vi/${vid}/hqdefault.jpg`;
        const newVideo = {
          id: `ev-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          title: sanitizeText(item?.title || `Episode ${order}`, 240),
          description: sanitizeText(item?.description || `${playlistTitle} — পর্ব ${order}`, 6000),
          thumbnailUrl: thumb,
          videoSource: 'youtube' as const,
          youtubeVideoId: vid,
          youtubeUrl: `https://www.youtube.com/watch?v=${vid}`,
          storageUrl: '',
          categoryId: cat ? cat.id : categoryId,
          categoryName: cat ? cat.nameBn : 'দক্ষতা উন্নয়ন',
          subTopic,
          duration: sanitizeText(item?.duration || '10:00', 40),
          language,
          releaseDate: now.split('T')[0],
          publishStatus,
          featuredStatus: false,
          trendingStatus: false,
          recommendedStatus: true,
          playlistId,
          playlistTitle,
          playlistOrder: order,
          views: 0,
          createdAt: now,
          updatedAt: now,
        };
        newItems.push(newVideo);
        addedVideos.push(newVideo);
      });

      // Push preserving serial order
      db.entertainmentVideos.push(...newItems);
    } else {
      if (!Array.isArray(db.videoClasses)) db.videoClasses = [];
      const existingVidSet = new Set(
        db.videoClasses.map((v) => String(v.videoId || '').trim()).filter(Boolean)
      );
      const subject = sanitizeText(body.subject || playlistTitle || 'সাধারণ', 120);
      const instructor = sanitizeText(body.instructor || channelTitle || req.authUser!.name, 160);

      const newItems: any[] = [];
      incomingVideos.forEach((item: any, idx: number) => {
        const vid = String(item?.videoId || '').trim();
        if (!/^[a-zA-Z0-9_-]{6,20}$/.test(vid) || item?.availability !== 'available') {
          skippedCount += 1;
          return;
        }
        if (existingVidSet.has(vid)) {
          skippedCount += 1;
          return;
        }
        existingVidSet.add(vid);
        const order = Math.max(1, Number(item?.playlistOrder || item?.originalOrder || idx + 1));
        const thumb = sanitizeMediaValue(item?.thumbnail, false) || `https://img.youtube.com/vi/${vid}/hqdefault.jpg`;
        const newVc = {
          id: `vc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          title: sanitizeText(item?.title || `Class #${order}`, 240),
          youtubeUrl: `https://www.youtube.com/watch?v=${vid}`,
          videoId: vid,
          thumbnail: thumb,
          subject,
          instructor,
          description: sanitizeText(item?.description || `${playlistTitle} · সিরিয়াল #${order}`, 3000),
          duration: sanitizeText(item?.duration || '', 40),
          playlistId,
          playlistTitle,
          playlistOrder: order,
          createdAt: now,
        };
        newItems.push(newVc);
        addedVideos.push(newVc);
      });

      // Keep original serial order #1, #2, #3... cleanly
      db.videoClasses.push(...newItems);
    }

    if (addedVideos.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'এই প্লেলিস্টের সকল নির্বাচিত ভিডিও আগে থেকেই যুক্ত আছে বা প্রকাশযোগ্য নয়।',
      });
    }

    if (!Array.isArray(db.youtubePlaylists)) db.youtubePlaylists = [];
    const safePlaylistDocId = `ytpl-${playlistId.replace(/[^a-zA-Z0-9_-]/g, '')}-${targetSection}`;
    const existingRecord = db.youtubePlaylists.find((p) => p.id === safePlaylistDocId || (p.playlistId === playlistId && p.targetSection === targetSection));
    const currentImportedCount =
      targetSection === 'entertainment'
        ? (db.entertainmentVideos || []).filter((v) => v.playlistId === playlistId).length
        : (db.videoClasses || []).filter((v) => v.playlistId === playlistId).length;

    const playlistRecord = {
      id: existingRecord ? existingRecord.id : safePlaylistDocId,
      playlistId,
      title: playlistTitle,
      channelTitle,
      thumbnail: playlistThumbnail || addedVideos[0]?.thumbnail || addedVideos[0]?.thumbnailUrl || '',
      youtubeUrl: playlistYoutubeUrl,
      targetSection,
      categoryId: sanitizeText(body.categoryId || '', 128),
      subject: sanitizeText(body.subject || '', 120),
      instructor: sanitizeText(body.instructor || channelTitle || '', 160),
      totalCount: Math.max(Number(body.totalCount) || incomingVideos.length, currentImportedCount),
      importedCount: currentImportedCount,
      lastUpdatedAt: now,
      createdAt: existingRecord ? existingRecord.createdAt : now,
    };

    if (existingRecord) {
      Object.assign(existingRecord, playlistRecord);
    } else {
      db.youtubePlaylists.unshift(playlistRecord);
    }

    addAuditLog(
      req.authUser!.name,
      `Published ${addedVideos.length} videos from YouTube Playlist "${playlistTitle}" (${targetSection})`
    );
    broadcastPublicUpdate(targetSection === 'entertainment' ? 'entertainment' : 'video_classes', 'created');
    res.json({
      success: true,
      addedCount: addedVideos.length,
      skippedCount,
      addedVideos,
      playlistRecord,
      message: `প্লেলিস্ট থেকে ${addedVideos.length}টি ভিডিও সফলভাবে প্রকাশিত হয়েছে!`,
    });
  });

  app.delete('/api/admin/youtube/playlists/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = (db.youtubePlaylists || []).findIndex((p) => p.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'প্লেলিস্ট রেকর্ড পাওয়া যায়নি।' });
    const [removed] = db.youtubePlaylists.splice(idx, 1);
    markDocDeleted('youtube_playlists', removed.id);
    addAuditLog(req.authUser!.name, `Removed saved playlist tracker "${removed.title}"`);
    broadcastPublicUpdate('youtube_playlists', 'deleted');
    res.json({ success: true });
  });

  // Admin: Cloth Store Products
  app.post('/api/admin/cloth-products', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ success: false, message: 'পোশাকের নাম দিন।' });
    const sizes = Array.isArray(body.sizes)
      ? body.sizes.map((s: any) => String(s).trim()).filter(Boolean)
      : String(body.sizes || 'M, L, XL')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    const product = {
      id: `cloth-${Date.now()}`,
      name,
      category: String(body.category || 'T-Shirt').trim(),
      price: Number(body.price) || 0,
      originalPrice: Number(body.originalPrice) || Number(body.price) || 0,
      sizes: sizes.length > 0 ? sizes : ['M', 'L', 'XL'],
      color: String(body.color || 'Black').trim(),
      image: sanitizeMediaValue(body.image, false),
      description: String(body.description || '').trim(),
      inStock: body.inStock !== false,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.clothProducts)) db.clothProducts = [];
    db.clothProducts.unshift(product);
    addAuditLog(req.authUser!.name, `Added cloth store product "${product.name}" (৳${product.price})`);
    broadcastPublicUpdate('cloth_products', 'created');
    res.json({ success: true, product });
  });

  app.delete('/api/admin/cloth-products/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    markDocDeleted('cloth_products', req.params.id);
    db.clothProducts = (db.clothProducts || []).filter((p) => p.id !== req.params.id);
    saveDB();
    broadcastPublicUpdate('cloth_products', 'deleted');
    res.json({ success: true });
  });

  // Track book downloads
  app.post('/api/reader-books/:id/download', (req, res) => {
    const book = db.readerBooks.find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ success: false });
    book.downloads = (book.downloads || 0) + 1;
    saveDB();
    res.json({ success: true, downloads: book.downloads });
  });

  return app;
}

const app = createApiApp();

const port = Number(process.env.PORT) || 3000;
const distDir = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const isProductionRuntime =
  process.env.NODE_ENV === 'production' ||
  IS_VERCEL ||
  Boolean(process.env.K_SERVICE) ||
  process.env.npm_lifecycle_event === 'start';

if (!isProductionRuntime) {
  import('vite').then(async ({ createServer: createViteServer }) => {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.listen(port, '0.0.0.0', () => {
      console.log(`Excellence Teaching Home dev server running on port ${port}`);
      ensureFirestorePublicHydrated(true).catch(() => {});
    });
  }).catch((err) => {
    console.error('Failed to start Vite dev server:', err);
    app.listen(port, '0.0.0.0', () => {
      console.log(`Excellence Teaching Home fallback server running on port ${port}`);
      ensureFirestorePublicHydrated(true).catch(() => {});
    });
  });
} else {
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
  }
  app.get('*', (_req, res) => {
    if (fs.existsSync(distIndexPath)) {
      res.sendFile(distIndexPath);
    } else {
      res.status(200).send('Excellence Teaching Home server is running.');
    }
  });
  app.listen(port, '0.0.0.0', () => {
    console.log(`Excellence Teaching Home production server running on port ${port}`);
    ensureFirestorePublicHydrated(true).catch(() => {});
  });
}

export default app;
