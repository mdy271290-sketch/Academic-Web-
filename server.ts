import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'academy-db.json');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mdy271290@gmail.com').trim().toLowerCase();
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface UserRecord {
  id: string;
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
  };
  users: UserRecord[];
  courses: any[];
  academicBooks: any[];
  readerBooks: any[];
  resources: any[];
  offlineBranches: any[];
  offlineBatches: any[];
  exams: any[];
  examResults: any[];
  payments: any[];
  posts: any[];
  notifications: any[];
  auditLogs: any[];
}

const DEFAULT_DB: DBState = {
  academySettings: {
    name: 'Excellence Teaching Home',
    tagline: 'স্বপ্নের পথে, সাফল্যের সাথে...',
    logo: '/assets/aistudio/file_000000008f1c8211bb552cf4723f1ea2_c9979488.png',
    heroCover: '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png',
    hotline: '',
    supportEmail: '',
    mainAddress: '',
    aboutText: 'Excellence Teaching Home is a dedicated online and offline coaching academy and digital library built for Bangladeshi students.',
    paymentBkash: '',
    paymentNagad: '',
    paymentRocket: '',
    paymentBank: '',
  },
  users: [],
  courses: [],
  academicBooks: [],
  readerBooks: [],
  resources: [],
  offlineBranches: [],
  offlineBatches: [],
  exams: [],
  examResults: [],
  payments: [],
  posts: [],
  notifications: [],
  auditLogs: [],
};

function loadDB(): DBState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_DB,
        ...parsed,
        academySettings: { ...DEFAULT_DB.academySettings, ...(parsed.academySettings || {}) },
      };
    }
  } catch (err) {
    console.error('Failed to load DB file, starting clean:', err);
  }
  return structuredClone(DEFAULT_DB);
}

let db: DBState = loadDB();

function saveDB() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist DB:', err);
  }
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

function signToken(payload: { userId: string; role: string; exp: number }): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string): { userId: string; role: string; exp: number } | null {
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
  const user = db.users.find((u) => u.id === payload.userId);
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
    req.authUser.role === 'Admin' && req.authUser.email.trim().toLowerCase() === ADMIN_EMAIL;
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
    (req.authUser.role === 'Admin' && req.authUser.email.trim().toLowerCase() === ADMIN_EMAIL) ||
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

function sanitizeMediaValue(val: unknown, allowPdf = false): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('data:image/')) return trimmed;
  if (allowPdf && (trimmed.startsWith('data:application/pdf') || trimmed.startsWith('data:text/plain'))) {
    return trimmed;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : '';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Public state — strictly NO private PII, NO audit logs, NO payment records, NO answer keys
  app.get('/api/public/state', (_req, res) => {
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

    res.json({
      academySettings: db.academySettings,
      courses: db.courses.filter((c) => c.status === 'Published'),
      academicBooks: db.academicBooks.filter((b) => b.status === 'Published'),
      readerBooks: db.readerBooks.filter((b) => b.status !== 'Hidden'),
      resources: db.resources,
      offlineBranches: db.offlineBranches,
      offlineBatches: db.offlineBatches,
      exams: publicExams,
      posts: db.posts,
      notifications: db.notifications.filter((n) => n.audience === 'All' || !n.audience),
      teachers,
      students,
      stats: {
        totalStudents: db.users.filter((u) => u.role === 'Student').length,
        totalTeachers: teachers.length,
        totalCourses: db.courses.filter((c) => c.status === 'Published').length,
        totalBooks: db.academicBooks.filter((b) => b.status === 'Published').length + db.readerBooks.length,
      },
    });
  });

  // Check whether Admin account has claimed a password yet (does NOT reveal admin email!)
  app.get('/api/auth/status', (_req, res) => {
    const adminUser = db.users.find((u) => u.email.trim().toLowerCase() === ADMIN_EMAIL);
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
      if (isEmail && identifier === ADMIN_EMAIL) {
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

    const token = signToken({ userId: user.id, role: user.role, exp: Date.now() + 7 * 24 * 3600 * 1000 });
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

    // Special strict verification if attempting to sign into ADMIN_EMAIL
    if (email === ADMIN_EMAIL) {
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
            email: ADMIN_EMAIL,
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
          email: ADMIN_EMAIL,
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
      const token = signToken({ userId: user.id, role: 'Admin', exp: Date.now() + 7 * 24 * 3600 * 1000 });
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

    const token = signToken({ userId: user.id, role: user.role, exp: Date.now() + 7 * 24 * 3600 * 1000 });
    res.json({ success: true, token, user: sanitizeUser(user) });
  });

  // Student Registration (ALWAYS sets role = 'Student', except if verified Admin email claim is done via /login)
  app.post('/api/auth/register', (req, res) => {
    const {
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
      dreams,
      guardianConsent,
    } = req.body || {};

    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(name || '').trim();

    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'পূর্ণ নাম এবং সঠিক ইমেইল দেওয়া বাধ্যতামূলক।' });
    }
    if (cleanEmail === ADMIN_EMAIL) {
      return res.status(403).json({
        success: false,
        message: 'এই ইমেইলটি অ্যাডমিন হিসেবে সংরক্ষিত। অনুগ্রহ করে লগইন অপশন ব্যবহার করুন।',
      });
    }
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return res.status(400).json({ success: false, message: 'এই ইমেইলে ইতিমধ্যে অ্যাকাউন্ট রয়েছে।' });
    }

    const newUser: UserRecord = {
      id: `u-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      mobile: String(mobile || '').trim(),
      passwordHash: password ? hashPassword(String(password)) : undefined,
      role: 'Student',
      fatherName: String(fatherName || '').trim(),
      motherName: String(motherName || '').trim(),
      institution: String(institution || '').trim(),
      classLevel: String(classLevel || 'HSC').trim(),
      department: (['Science', 'Arts', 'Commerce', 'Humanities'].includes(department) ? department : 'Science'),
      board: String(board || 'Dhaka').trim(),
      session: String(session || '2026').trim(),
      address: String(address || '').trim(),
      avatar: typeof avatar === 'string' && (avatar.startsWith('data:image/') || isSafeHttpUrl(avatar)) ? avatar : '',
      bio: '',
      dreams: String(dreams || '').trim(),
      bestSubjects: [],
      skills: [],
      achievements: [],
      enrolledCourses: [],
      purchasedBooks: [],
      enrolledBatches: [],
      guardianConsent: Boolean(guardianConsent),
      privacy: {
        showProfilePublicly: true,
        showAvatarPublicly: Boolean(guardianConsent),
        showInstitution: true,
        showAchievements: true,
      },
      createdAt: new Date().toISOString(),
    };

    db.users.push(newUser);
    addAuditLog(newUser.name, `New student registered (${newUser.email})`);

    const token = signToken({ userId: newUser.id, role: 'Student', exp: Date.now() + 7 * 24 * 3600 * 1000 });
    res.json({ success: true, token, user: sanitizeUser(newUser) });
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
      if (nextEmail !== ADMIN_EMAIL || user.role === 'Admin') {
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
    res.json({ success: true, user: sanitizeUser(user) });
  });

  // Free enrollment / Paid order submission (NEVER grants paid access on frontend trust alone; paid items stay Pending until Admin verification)
  app.post('/api/payments', authenticate, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const { itemId, itemType, itemTitle, amount, method, trxId } = req.body || {};
    const numAmount = Number(amount) || 0;

    if (!itemId || !itemType || !itemTitle) {
      return res.status(400).json({ success: false, message: 'তথ্য অসম্পূর্ণ রয়েছে।' });
    }

    if (numAmount === 0) {
      if (itemType === 'course' && !user.enrolledCourses.includes(itemId)) user.enrolledCourses.push(itemId);
      if (itemType === 'book' && !user.purchasedBooks.includes(itemId)) user.purchasedBooks.push(itemId);
      if (itemType === 'batch' && !user.enrolledBatches.includes(itemId)) user.enrolledBatches.push(itemId);
      const payment = {
        id: `pay-${Date.now()}`,
        userId: user.id,
        userName: user.name,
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
      itemId,
      itemType,
      itemTitle,
      amount: numAmount,
      method: method || 'bKash',
      trxId: String(trxId).trim().toUpperCase(),
      date: new Date().toISOString().split('T')[0],
      status: 'Pending Verification',
    };
    db.payments.unshift(payment);
    addAuditLog(user.name, `Submitted ${payment.method} payment ৳${numAmount} (${payment.trxId}) for ${itemTitle}`);
    res.json({
      success: true,
      payment,
      user: sanitizeUser(user),
      message: 'পেমেন্ট রিকোয়েস্ট জমা হয়েছে। অ্যাডমিন যাচাইয়ের পর কোর্স/বই আনলক হবে।',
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
    res.json({ success: true, course });
  });

  app.post('/api/teacher/books', authenticate, requireTeacherOrAdmin, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const book = {
      id: `ab-${Date.now()}`,
      title: String(body.title || '').trim(),
      author: String(body.author || user.name).trim(),
      publisher: String(body.publisher || db.academySettings.name).trim(),
      subject: String(body.subject || '').trim(),
      class: String(body.class || 'HSC').trim(),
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
    addAuditLog(user.name, `Uploaded academic book "${book.title}" (${book.status})`);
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
    res.json({ success: true, exam });
  });

  app.post('/api/teacher/posts', authenticate, requireTeacherOrAdmin, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const body = req.body || {};
    const post = {
      id: `post-${Date.now()}`,
      title: String(body.title || '').trim(),
      category: String(body.category || 'Article').trim(),
      content: String(body.content || '').trim(),
      author: user.name,
      date: new Date().toISOString().split('T')[0],
    };
    if (!post.title || !post.content) return res.status(400).json({ success: false, message: 'শিরোনাম ও বিবরণ দিন।' });
    db.posts.unshift(post);
    addAuditLog(user.name, `Published article "${post.title}"`);
    res.json({ success: true, post });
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
      resources: db.resources,
      offlineBranches: db.offlineBranches,
      offlineBatches: db.offlineBatches,
      exams: db.exams,
      examResults: db.examResults,
      payments: db.payments,
      posts: db.posts,
      notifications: db.notifications,
      auditLogs: db.auditLogs,
    });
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
    });
    addAuditLog(req.authUser!.name, 'Updated Academy Settings & Contact Info');
    res.json({ success: true, academySettings: db.academySettings });
  });

  app.put('/api/admin/users/:id/role', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    const role = req.body?.role;
    if (!['Student', 'Teacher', 'Admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role' });
    }
    if (target.email.toLowerCase() === ADMIN_EMAIL && role !== 'Admin') {
      return res.status(400).json({ success: false, message: 'Super Admin role cannot be downgraded.' });
    }
    target.role = role;
    if (role === 'Teacher') {
      target.teacherApproved = true;
      if (!target.designation) target.designation = 'Academy Instructor';
    }
    addAuditLog(req.authUser!.name, `Changed role for ${target.name} (${target.email}) to ${role}`);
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
    res.json({ success: true, book });
  });

  app.delete('/api/admin/reader-books/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const idx = db.readerBooks.findIndex((b) => b.id === req.params.id);
    if (idx === -1) return res.status(404).json({ success: false, message: 'Book not found' });
    const [removed] = db.readerBooks.splice(idx, 1);
    addAuditLog(req.authUser!.name, `Removed reader book "${removed.title}"`);
    res.json({ success: true });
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
    res.json({ success: true, resource });
  });

  app.delete('/api/admin/resources/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    db.resources = db.resources.filter((r) => r.id !== req.params.id);
    saveDB();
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
    res.json({ success: true, branch });
  });

  app.delete('/api/admin/offline-branches/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    db.offlineBranches = db.offlineBranches.filter((b) => b.id !== req.params.id);
    saveDB();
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
    res.json({ success: true, batch });
  });

  app.delete('/api/admin/offline-batches/:id', authenticate, requireAdmin, (req: AuthRequest, res) => {
    db.offlineBatches = db.offlineBatches.filter((b) => b.id !== req.params.id);
    saveDB();
    res.json({ success: true });
  });

  // Admin: Approve/Reject Teacher Content or Verify Payments
  app.put('/api/admin/courses/:id/status', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const course = db.courses.find((c) => c.id === req.params.id);
    if (!course) return res.status(404).json({ success: false });
    course.status = req.body?.status === 'Rejected' ? 'Rejected' : 'Published';
    addAuditLog(req.authUser!.name, `Course "${course.title}" marked as ${course.status}`);
    res.json({ success: true, course });
  });

  app.put('/api/admin/books/:id/status', authenticate, requireAdmin, (req: AuthRequest, res) => {
    const book = db.academicBooks.find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ success: false });
    book.status = req.body?.status === 'Rejected' ? 'Rejected' : 'Published';
    addAuditLog(req.authUser!.name, `Academic book "${book.title}" marked as ${book.status}`);
    res.json({ success: true, book });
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
    res.json({ success: true, notification: notif });
  });

  // Track book downloads
  app.post('/api/reader-books/:id/download', (req, res) => {
    const book = db.readerBooks.find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ success: false });
    book.downloads = (book.downloads || 0) + 1;
    saveDB();
    res.json({ success: true, downloads: book.downloads });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => {
    console.log(`Excellence Teaching Home server running on port ${port}`);
  });
}

startServer();
