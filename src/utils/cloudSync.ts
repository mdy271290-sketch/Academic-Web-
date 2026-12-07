import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isFirebaseBootstrappedAdmin, OperationType } from '../firebase';
import {
  getPendingCloudDeletes,
  recordPendingCloudDelete,
  removePendingCloudDeletes,
  PendingCloudDeleteRef,
} from './localVault';

function safeId(raw: unknown, fallbackPrefix = 'item'): string {
  const s = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  return (s || `${fallbackPrefix}-${Date.now()}`).slice(0, 128);
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function clampStrArray(val: unknown, maxItems: number, maxItemLen = 100): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((x) => clampStr(String(x || '').trim(), maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function clampMedia(val: unknown, maxLen = 700_000): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  return trimmed;
}

function toTimestamp(isoOrTs: unknown): Timestamp {
  if (isoOrTs instanceof Timestamp) return isoOrTs;
  if (typeof isoOrTs === 'string') {
    const ms = Date.parse(isoOrTs);
    if (!Number.isNaN(ms)) return Timestamp.fromMillis(ms);
  }
  return Timestamp.now();
}

function fromTimestamp(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

const DEFAULT_HERO_COVER = '/assets/aistudio/________________e6daf52f.png';
const LEGACY_HERO_COVER = '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png';

function normalizeHeroCover(val: unknown): string {
  const cleaned = clampMedia(val);
  if (!cleaned || cleaned === LEGACY_HERO_COVER) return DEFAULT_HERO_COVER;
  return cleaned;
}

function buildPublicProfilePayload(
  u: any,
  ownerUid: string,
  prevCreated?: Timestamp
): Record<string, unknown> {
  const showAvatar = u.privacy?.showAvatarPublicly !== false && u.guardianConsent !== false;
  const showInst = u.privacy?.showInstitution !== false;
  const showAch = u.privacy?.showAchievements !== false;
  const showProf = u.privacy ? u.privacy.showProfilePublicly !== false : u.showProfilePublicly !== false;

  return {
    id: safeId(u.id, 'u'),
    ownerUid: safeId(ownerUid, 'u'),
    name: clampStr(u.name || 'User', 160),
    role: u.role === 'Teacher' ? 'Teacher' : 'Student',
    avatar: showAvatar ? clampMedia(u.avatar) : '',
    coverPhoto: showAvatar ? clampMedia(u.coverPhoto) : '',
    institution: showInst ? clampStr(u.institution || '', 200) : '',
    classLevel: clampStr(u.classLevel || (u.role === 'Teacher' ? 'Instructor' : 'HSC'), 80),
    department: clampStr(u.department || 'Science', 60),
    board: clampStr(u.board || 'Dhaka', 80),
    session: clampStr(u.session || '2026', 40),
    bio: clampStr(u.bio || '', 2000),
    dreams: clampStr(u.dreams || '', 400),
    bestSubjects: clampStrArray(u.bestSubjects, 30, 80),
    skills: clampStrArray(u.skills, 40, 80),
    achievements: showAch ? clampStrArray(u.achievements, 40, 160) : [],
    designation: clampStr(u.designation || (u.role === 'Teacher' ? 'শিক্ষক (Faculty Instructor)' : ''), 160),
    experience: clampStr(u.experience || '', 200),
    qualifications: clampStr(u.qualifications || '', 300),
    subjects: clampStrArray(u.subjects, 30, 80),
    teacherApproved: Boolean(u.teacherApproved ?? u.role === 'Teacher'),
    showProfilePublicly: Boolean(showProf),
    showAvatarPublicly: Boolean(u.privacy ? u.privacy.showAvatarPublicly !== false : u.showAvatarPublicly !== false),
    showInstitution: Boolean(showInst),
    showAchievements: Boolean(showAch),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildUserProfilePayload(
  u: any,
  ownerUid: string,
  prevCreated?: Timestamp
): Record<string, unknown> {
  const role = ['Student', 'Teacher', 'Admin'].includes(u.role) ? u.role : 'Student';
  return {
    id: safeId(u.id, 'u'),
    ownerUid: safeId(ownerUid, 'u'),
    name: clampStr(u.name || 'User', 160),
    email: clampStr(u.email || '', 200),
    mobile: clampStr(u.mobile || '', 40),
    role,
    fatherName: clampStr(u.fatherName || '', 160),
    motherName: clampStr(u.motherName || '', 160),
    institution: clampStr(u.institution || '', 200),
    classLevel: clampStr(u.classLevel || '', 80),
    department: clampStr(u.department || 'Science', 60),
    board: clampStr(u.board || 'Dhaka', 80),
    session: clampStr(u.session || '2026', 40),
    address: clampStr(u.address || '', 400),
    avatar: clampMedia(u.avatar),
    coverPhoto: clampMedia(u.coverPhoto),
    bio: clampStr(u.bio || '', 2000),
    dreams: clampStr(u.dreams || '', 400),
    bestSubjects: clampStrArray(u.bestSubjects, 30, 80),
    skills: clampStrArray(u.skills, 40, 80),
    achievements: clampStrArray(u.achievements, 40, 160),
    designation: clampStr(u.designation || '', 160),
    experience: clampStr(u.experience || '', 200),
    qualifications: clampStr(u.qualifications || '', 300),
    subjects: clampStrArray(u.subjects, 30, 80),
    teacherApproved: Boolean(u.teacherApproved ?? role === 'Teacher'),
    enrolledCourses: clampStrArray(u.enrolledCourses, 200, 128),
    purchasedBooks: clampStrArray(u.purchasedBooks, 200, 128),
    enrolledBatches: clampStrArray(u.enrolledBatches, 100, 128),
    guardianConsent: Boolean(u.guardianConsent ?? true),
    showProfilePublicly: Boolean(u.privacy ? u.privacy.showProfilePublicly !== false : u.showProfilePublicly !== false),
    showAvatarPublicly: Boolean(u.privacy ? u.privacy.showAvatarPublicly !== false : u.showAvatarPublicly !== false),
    showInstitution: Boolean(u.privacy ? u.privacy.showInstitution !== false : u.showInstitution !== false),
    showAchievements: Boolean(u.privacy ? u.privacy.showAchievements !== false : u.showAchievements !== false),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function flushPendingCloudDeletes(): Promise<void> {
  if (!isFirebaseBootstrappedAdmin()) return;
  const pending = await getPendingCloudDeletes();
  if (pending.length === 0) return;
  const cleared: PendingCloudDeleteRef[] = [];
  for (const item of pending) {
    try {
      await deleteDoc(doc(db, item.collection, safeId(item.id)));
      cleared.push(item);
    } catch {
      // keep pending if temporarily failed
    }
  }
  if (cleared.length > 0) {
    await removePendingCloudDeletes(cleared);
  }
}

export async function deleteCloudItem(collectionName: string, id: string): Promise<void> {
  if (!id) return;
  const docId = safeId(id);
  if (!isFirebaseBootstrappedAdmin()) {
    await recordPendingCloudDelete(collectionName, docId);
    return;
  }
  const path = `${collectionName}/${docId}`;
  try {
    await deleteDoc(doc(db, collectionName, docId));
    if (collectionName === 'users') {
      await deleteDoc(doc(db, 'public_profiles', docId)).catch(() => undefined);
    }
  } catch (err) {
    await recordPendingCloudDelete(collectionName, docId);
    console.warn(`Cloud delete deferred for ${path}:`, err);
  }
}

export async function syncSingleReaderBookToCloud(b: any): Promise<void> {
  if (!isFirebaseBootstrappedAdmin() || !b || !b.id) return;
  const docId = safeId(b.id, 'rb');
  try {
    const existingSnap = await getDoc(doc(db, 'reader_books', docId));
    const prevCreated =
      existingSnap.exists() && existingSnap.data()?.createdAt instanceof Timestamp
        ? existingSnap.data().createdAt
        : undefined;
    await setDoc(doc(db, 'reader_books', docId), {
      id: docId,
      title: clampStr(b.title || 'Book', 240),
      author: clampStr(b.author || 'Author', 160),
      publisher: clampStr(b.publisher || '', 160),
      category: clampStr(b.category || 'Self-Development', 80),
      type: clampStr(b.type || 'ই-বুক বই', 80),
      cover: clampMedia(b.cover),
      description: clampStr(b.description || '', 4000),
      content: clampStr(b.content || '', 150000),
      externalUrl: clampStr(b.externalUrl || '', 1000),
      downloads: Math.max(0, Number(b.downloads) || 0),
      addedBy: clampStr(b.addedBy || 'Admin', 160),
      status: b.status === 'Hidden' ? 'Hidden' : 'Published',
      createdAt: prevCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn(`Reader book cloud sync warning at reader_books/${docId}:`, err);
  }
}

export async function syncPostDirectToCloud(p: any): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || !p || !p.id) return false;
  const docId = safeId(p.id, 'post');
  const isAdmin = isFirebaseBootstrappedAdmin();
  try {
    const existingSnap = await getDoc(doc(db, 'posts', docId));
    const prevData = existingSnap.exists() ? existingSnap.data() : null;
    const prevCreated = prevData?.createdAt instanceof Timestamp ? prevData.createdAt : undefined;
    const ownerUid = prevData?.ownerUid ? safeId(prevData.ownerUid) : safeId(fbUser.uid);

    if (existingSnap.exists() && !isAdmin && ownerUid !== fbUser.uid) return false;

    await setDoc(doc(db, 'posts', docId), {
      id: docId,
      title: clampStr(p.title || 'Article', 240),
      type: p.type === 'Blog' ? 'Blog' : 'Article',
      category: clampStr(p.category || 'সাধারণ', 100),
      content: clampStr(p.content || ' ', 60000),
      summary: clampStr(p.summary || '', 1500),
      thumbnail: clampMedia(p.thumbnail),
      tags: clampStrArray(p.tags, 12, 60),
      author: clampStr(p.author || fbUser.displayName || 'Author', 160),
      authorId: clampStr(p.authorId || '', 128),
      ownerUid,
      authorRole: clampStr(p.authorRole || (isAdmin ? 'Admin' : 'Student'), 40),
      authorAvatar: clampMedia(p.authorAvatar, 100_000),
      date: clampStr(p.date || new Date().toISOString().split('T')[0], 40),
      status: isAdmin && p.status === 'Hidden' ? 'Hidden' : 'Published',
      reads: Math.max(0, Number(p.reads) || 0),
      createdAt: prevCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn(`Post cloud sync warning at posts/${docId}:`, err);
    return false;
  }
}

export async function syncSkillSubmissionDirectToCloud(sub: any): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || !sub || !sub.id) return false;
  const docId = safeId(sub.id, 'sk');
  const isAdmin = isFirebaseBootstrappedAdmin();
  try {
    const existingSnap = await getDoc(doc(db, 'skill_submissions', docId));
    const prevData = existingSnap.exists() ? existingSnap.data() : null;
    const prevCreated = prevData?.createdAt instanceof Timestamp ? prevData.createdAt : undefined;
    const ownerUid = prevData?.ownerUid ? safeId(prevData.ownerUid) : safeId(fbUser.uid);

    if (existingSnap.exists() && !isAdmin && ownerUid !== fbUser.uid) return false;

    const status = isAdmin
      ? (['Pending', 'Approved', 'Rejected', 'Draft', 'Archived'].includes(sub.moderationStatus) ? sub.moderationStatus : 'Approved')
      : (sub.moderationStatus === 'Draft' || sub.moderationStatus === 'Archived' ? sub.moderationStatus : 'Pending');

    await setDoc(doc(db, 'skill_submissions', docId), {
      id: docId,
      ownerUid,
      ownerId: safeId(sub.ownerId || 'user'),
      ownerName: clampStr(sub.ownerName || fbUser.displayName || 'Student', 160),
      ownerAvatar: clampMedia(sub.ownerAvatar, 100_000),
      ownerClass: clampStr(sub.ownerClass || '', 80),
      ownerInstitution: clampStr(sub.ownerInstitution || '', 180),
      title: clampStr(sub.title || 'Skill Work', 240),
      workType: clampStr(sub.workType || 'প্রজেক্ট', 80),
      categoryGroupId: clampStr(sub.categoryGroupId || '', 80),
      categoryName: clampStr(sub.categoryName || '', 140),
      specificSkill: clampStr(sub.specificSkill || '', 160),
      description: clampStr(sub.description || '', 10000),
      coverImage: clampMedia(sub.coverImage),
      moderationStatus: status,
      moderationNote: isAdmin ? clampStr(sub.moderationNote || '', 500) : clampStr(prevData?.moderationNote || '', 500),
      featured: isAdmin ? Boolean(sub.featured) : Boolean(prevData?.featured),
      views: Math.max(0, Number(sub.views) || 0),
      createdAt: prevCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn(`Skill submission cloud sync warning at skill_submissions/${docId}:`, err);
    return false;
  }
}

export async function syncUserProfileDirectToCloud(user: any): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || !user || !user.id) return false;
  const docId = safeId(user.id, 'u');
  const isAdmin = isFirebaseBootstrappedAdmin();
  const targetOwnerUid = isAdmin ? safeId(user.ownerUid || fbUser.uid) : safeId(fbUser.uid);

  let ok = false;
  try {
    const existingSnap = await getDoc(doc(db, 'users', docId));
    const prevData = existingSnap.exists() ? existingSnap.data() : null;
    const prevCreated = prevData?.createdAt instanceof Timestamp ? prevData.createdAt : undefined;
    const effectiveOwnerUid = !isAdmin && prevData?.ownerUid ? safeId(prevData.ownerUid) : targetOwnerUid;

    if (!existingSnap.exists() || isAdmin || effectiveOwnerUid === fbUser.uid) {
      const payload = buildUserProfilePayload(user, effectiveOwnerUid, prevCreated);
      // Preserve privileged fields if updating own non-admin doc
      if (!isAdmin && prevData) {
        payload.role = prevData.role || payload.role;
        payload.teacherApproved = Boolean(prevData.teacherApproved ?? (payload.role === 'Teacher'));
        payload.enrolledCourses = Array.isArray(prevData.enrolledCourses) ? prevData.enrolledCourses : [];
        payload.purchasedBooks = Array.isArray(prevData.purchasedBooks) ? prevData.purchasedBooks : [];
        payload.enrolledBatches = Array.isArray(prevData.enrolledBatches) ? prevData.enrolledBatches : [];
      }
      await setDoc(doc(db, 'users', docId), payload);
      ok = true;
    }
  } catch (err) {
    console.warn('Direct user profile sync skipped/failed:', err);
  }

  if (user.role === 'Student' || user.role === 'Teacher') {
    try {
      const existingPub = await getDoc(doc(db, 'public_profiles', docId));
      const prevPubData = existingPub.exists() ? existingPub.data() : null;
      const prevCreated = prevPubData?.createdAt instanceof Timestamp ? prevPubData.createdAt : undefined;
      const effectiveOwnerUid = !isAdmin && prevPubData?.ownerUid ? safeId(prevPubData.ownerUid) : targetOwnerUid;
      if (!existingPub.exists() || isAdmin || effectiveOwnerUid === fbUser.uid) {
        const pubPayload = buildPublicProfilePayload(user, effectiveOwnerUid, prevCreated);
        if (!isAdmin && prevPubData?.role) pubPayload.role = prevPubData.role;
        await setDoc(doc(db, 'public_profiles', docId), pubPayload);
        ok = true;
      }
    } catch (err) {
      console.warn('Direct public profile sync skipped/failed:', err);
    }
  }

  return ok;
}

export async function fetchMyUserProfileFromCloud(firebaseUid: string): Promise<Record<string, any> | null> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || fbUser.uid !== firebaseUid) return null;
  try {
    const q = query(collection(db, 'users'), where('ownerUid', '==', safeId(firebaseUid)));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const raw = snap.docs[0].data();
    return {
      ...raw,
      id: raw.id || snap.docs[0].id,
      privacy: {
        showProfilePublicly: raw.showProfilePublicly !== false,
        showAvatarPublicly: raw.showAvatarPublicly !== false,
        showInstitution: raw.showInstitution !== false,
        showAchievements: raw.showAchievements !== false,
      },
      createdAt: raw.createdAt ? fromTimestamp(raw.createdAt) : undefined,
      updatedAt: raw.updatedAt ? fromTimestamp(raw.updatedAt) : undefined,
    };
  } catch {
    return null;
  }
}

export async function syncOrderDirectToCloud(payment: any): Promise<boolean> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified || !payment || !payment.id) return false;
  const docId = safeId(payment.id, 'pay');
  try {
    const existingSnap = await getDoc(doc(db, 'customer_orders', docId));
    if (existingSnap.exists() && !isFirebaseBootstrappedAdmin()) return true;
    const prevCreated = existingSnap.exists() && existingSnap.data()?.createdAt instanceof Timestamp
      ? existingSnap.data().createdAt
      : undefined;
    const orderAmount = Math.max(0, Number(payment.amount) || 0);
    const orderItemType = ['course', 'book', 'batch', 'cloth'].includes(payment.itemType) ? payment.itemType : 'course';
    const orderStatus = isFirebaseBootstrappedAdmin() && ['Pending Verification', 'Verified', 'Rejected'].includes(payment.status)
      ? payment.status
      : orderAmount === 0 && ['course', 'book', 'batch'].includes(orderItemType) && payment.status === 'Verified'
      ? 'Verified'
      : 'Pending Verification';

    await setDoc(doc(db, 'customer_orders', docId), {
      id: docId,
      ownerUid: safeId(fbUser.uid),
      userId: clampStr(payment.userId || '', 128),
      userName: clampStr(payment.userName || fbUser.displayName || 'Customer', 160),
      userPhone: clampStr(payment.userPhone || payment.phone || '', 40),
      itemId: clampStr(payment.itemId || 'item', 128),
      itemType: orderItemType,
      itemTitle: clampStr(payment.itemTitle || 'Order', 240),
      amount: orderAmount,
      method: clampStr(payment.method || 'bKash', 40),
      trxId: clampStr(payment.trxId || '', 100),
      size: clampStr(payment.size || '', 40),
      deliveryAddress: clampStr(payment.deliveryAddress || '', 500),
      date: clampStr(payment.date || new Date().toISOString().split('T')[0], 40),
      status: orderStatus,
      createdAt: prevCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncAdminOverviewToCloud(
  overview: any
): Promise<{ syncedCount: number; failedCount: number }> {
  if (!isFirebaseBootstrappedAdmin() || !overview) {
    return { syncedCount: 0, failedCount: 0 };
  }

  let syncedCount = 0;
  let failedCount = 0;

  // Helper to sync a collection cleanly (isolates per-doc failures so one bad item never halts remaining collections)
  const syncCollection = async <T extends { id: string }>(
    colName: string,
    items: T[],
    mapper: (item: T, existingCreatedAt?: Timestamp) => Record<string, unknown>
  ) => {
    const currentIds = new Set<string>();
    const existingMap = new Map<string, any>();

    try {
      const snap = await getDocs(collection(db, colName));
      snap.forEach((d) => {
        existingMap.set(d.id, d.data());
      });
    } catch (err) {
      console.warn(`Could not list ${colName} before sync:`, err);
    }

    for (const item of items) {
      if (!item || !item.id) continue;
      const docId = safeId(item.id);
      currentIds.add(docId);
      const prev = existingMap.get(docId);
      const payload = mapper(item, prev?.createdAt instanceof Timestamp ? prev.createdAt : undefined);
      try {
        await setDoc(doc(db, colName, docId), payload);
        syncedCount++;
      } catch (err) {
        failedCount++;
        console.error(`Firestore sync warning at ${colName}/${docId}:`, err);
      }
    }

    // Deletions are strictly explicit via deleteCloudItem() so no restart or refresh can ever wipe data.
  };

  // 1. Academy Settings + Entertainment Featured Config
  if (overview.academySettings) {
    const s = overview.academySettings;
    const feat = overview.entertainmentFeaturedContent || {};
    const heroMode = ['default', 'video', 'series'].includes(feat.heroMode) ? feat.heroMode : 'default';
    try {
      await setDoc(doc(db, 'academy_settings', 'main'), {
        name: clampStr(s.name || 'Excellence Teaching Home', 160),
        tagline: clampStr(s.tagline || '', 240),
        logo: clampMedia(s.logo),
        heroCover: normalizeHeroCover(s.heroCover),
        hotline: clampStr(s.hotline || '', 60),
        supportEmail: clampStr(s.supportEmail || '', 160),
        mainAddress: clampStr(s.mainAddress || '', 400),
        aboutText: clampStr(s.aboutText || '', 2000),
        paymentBkash: clampStr(s.paymentBkash || '', 80),
        paymentNagad: clampStr(s.paymentNagad || '', 80),
        paymentRocket: clampStr(s.paymentRocket || '', 80),
        paymentBank: clampStr(s.paymentBank || '', 300),
        bookAppUrl: clampStr(s.bookAppUrl || '', 1000),
        maleTeacherAvatar: clampMedia(s.maleTeacherAvatar),
        femaleTeacherAvatar: clampMedia(s.femaleTeacherAvatar),
        featuredHeroMode: heroMode,
        featuredHeroVideoId: clampStr(feat.heroVideoId || '', 128),
        featuredHeroSeriesId: clampStr(feat.heroSeriesId || '', 128),
        featuredHeadline: clampStr(feat.customHeadline || '', 240),
        featuredSubtitle: clampStr(feat.customSubtitle || '', 500),
        featuredBackdropUrl: clampMedia(feat.customBackdropUrl || ''),
        updatedAt: serverTimestamp(),
      });
      syncedCount++;
    } catch (err) {
      failedCount++;
      console.error('Firestore sync warning at academy_settings/main:', err);
    }
  }

  // 2. Courses
  await syncCollection('courses', overview.courses || [], (c: any, prevCreated) => ({
    id: safeId(c.id, 'c'),
    title: clampStr(c.title || 'Untitled Course', 240),
    category: clampStr(c.category || 'HSC', 80),
    instructor: clampStr(c.instructor || '', 160),
    instructorId: clampStr(c.instructorId || '', 128),
    thumbnail: clampMedia(c.thumbnail),
    price: Math.max(0, Number(c.price) || 0),
    originalPrice: Math.max(0, Number(c.originalPrice) || 0),
    lessonsCount: Math.max(0, Number(c.lessonsCount) || 0),
    duration: clampStr(c.duration || '', 80),
    description: clampStr(c.description || '', 5000),
    status: ['Published', 'Pending Approval', 'Rejected'].includes(c.status) ? c.status : 'Published',
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 3. Academic Books
  await syncCollection('academic_books', overview.academicBooks || [], (b: any, prevCreated) => ({
    id: safeId(b.id, 'ab'),
    title: clampStr(b.title || 'Book', 240),
    author: clampStr(b.author || 'Author', 160),
    publisher: clampStr(b.publisher || '', 160),
    subject: clampStr(b.subject || '', 120),
    class: clampStr(b.class || 'HSC', 80),
    sector: clampStr(b.sector || 'একাডেমিক বই', 80),
    price: Math.max(0, Number(b.price) || 0),
    isFree: Boolean(b.isFree || Number(b.price || 0) === 0),
    cover: clampMedia(b.cover),
    pdfData: clampMedia(b.pdfData),
    description: clampStr(b.description || '', 5000),
    status: ['Published', 'Pending Approval', 'Rejected'].includes(b.status) ? b.status : 'Published',
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 4. Reader Books
  await syncCollection('reader_books', overview.readerBooks || [], (b: any, prevCreated) => ({
    id: safeId(b.id, 'rb'),
    title: clampStr(b.title || 'Book', 240),
    author: clampStr(b.author || 'Author', 160),
    publisher: clampStr(b.publisher || '', 160),
    category: clampStr(b.category || 'Self-Development', 80),
    type: clampStr(b.type || 'ই-বুক বই', 80),
    cover: clampMedia(b.cover),
    description: clampStr(b.description || '', 4000),
    content: clampStr(b.content || '', 150000),
    externalUrl: clampStr(b.externalUrl || '', 1000),
    downloads: Math.max(0, Number(b.downloads) || 0),
    addedBy: clampStr(b.addedBy || 'Admin', 160),
    status: b.status === 'Hidden' ? 'Hidden' : 'Published',
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 5. Video Classes
  await syncCollection('video_classes', overview.videoClasses || [], (v: any, prevCreated) => ({
    id: safeId(v.id, 'vc'),
    title: clampStr(v.title || 'Video Class', 240),
    youtubeUrl: clampStr(v.youtubeUrl || 'https://youtube.com', 500),
    videoId: clampStr(v.videoId || 'video', 40),
    thumbnail: clampMedia(v.thumbnail),
    subject: clampStr(v.subject || 'General', 120),
    instructor: clampStr(v.instructor || '', 160),
    description: clampStr(v.description || '', 3000),
    duration: clampStr(v.duration || '', 40),
    playlistId: clampStr(v.playlistId || '', 128),
    playlistTitle: clampStr(v.playlistTitle || '', 240),
    playlistOrder: Math.max(0, Number(v.playlistOrder) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await syncCollection('youtube_playlists', overview.youtubePlaylists || [], (pl: any, prevCreated) => ({
    id: safeId(pl.id, 'ytpl'),
    playlistId: clampStr(pl.playlistId || '', 128),
    title: clampStr(pl.title || 'YouTube Playlist', 240),
    channelTitle: clampStr(pl.channelTitle || '', 160),
    thumbnail: clampMedia(pl.thumbnail),
    youtubeUrl: clampStr(pl.youtubeUrl || 'https://www.youtube.com', 500),
    targetSection: pl.targetSection === 'entertainment' ? 'entertainment' : 'video-classes',
    categoryId: clampStr(pl.categoryId || '', 128),
    subject: clampStr(pl.subject || '', 120),
    instructor: clampStr(pl.instructor || '', 160),
    totalCount: Math.max(0, Number(pl.totalCount) || 0),
    importedCount: Math.max(0, Number(pl.importedCount) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 6. Cloth Products
  await syncCollection('cloth_products', overview.clothProducts || [], (p: any, prevCreated) => ({
    id: safeId(p.id, 'cloth'),
    name: clampStr(p.name || 'Apparel', 200),
    category: clampStr(p.category || 'T-Shirt', 80),
    price: Math.max(0, Number(p.price) || 0),
    originalPrice: Math.max(0, Number(p.originalPrice) || Number(p.price) || 0),
    sizes: clampStrArray(p.sizes, 15, 20),
    color: clampStr(p.color || 'Black', 80),
    image: clampMedia(p.image),
    description: clampStr(p.description || '', 3000),
    inStock: p.inStock !== false,
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 7. Resources
  await syncCollection('resources', overview.resources || [], (r: any, prevCreated) => ({
    id: safeId(r.id, 'res'),
    title: clampStr(r.title || 'Resource', 240),
    category: clampStr(r.category || 'Class Notes', 80),
    class: clampStr(r.class || 'HSC', 80),
    size: clampStr(r.size || 'PDF', 40),
    content: clampStr(r.content || '', 40000),
    fileData: clampMedia(r.fileData),
    downloads: Math.max(0, Number(r.downloads) || 0),
    date: clampStr(r.date || new Date().toISOString().split('T')[0], 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 8. Offline Branches & Batches
  await syncCollection('offline_branches', overview.offlineBranches || [], (b: any, prevCreated) => ({
    id: safeId(b.id, 'ob'),
    name: clampStr(b.name || 'Campus', 160),
    address: clampStr(b.address || 'Dhaka', 400),
    phone: clampStr(b.phone || '', 60),
    rooms: clampStr(b.rooms || '', 240),
    notice: clampStr(b.notice || '', 500),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await syncCollection('offline_batches', overview.offlineBatches || [], (b: any, prevCreated) => ({
    id: safeId(b.id, 'batch'),
    name: clampStr(b.name || 'Batch', 160),
    branch: clampStr(b.branch || '', 160),
    room: clampStr(b.room || '', 80),
    instructor: clampStr(b.instructor || '', 160),
    schedule: clampStr(b.schedule || '', 160),
    capacity: Math.max(0, Number(b.capacity) || 40),
    enrolled: Math.max(0, Number(b.enrolled) || 0),
    monthlyFee: Math.max(0, Number(b.monthlyFee) || 0),
    status: clampStr(b.status || 'Active', 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 9. Exams (split public questions & private answer keys)
  await syncCollection('exams', overview.exams || [], (ex: any, prevCreated) => {
    const publicQuestions = Array.isArray(ex.questions)
      ? ex.questions.slice(0, 100).map((q: any) => ({
          id: clampStr(q.id || '', 80),
          question: clampStr(q.question || '', 500),
          options: Array.isArray(q.options) ? q.options.map((o: any) => clampStr(String(o), 300)).slice(0, 6) : [],
        }))
      : [];
    return {
      id: safeId(ex.id, 'ex'),
      title: clampStr(ex.title || 'Exam', 240),
      subject: clampStr(ex.subject || 'General', 120),
      totalMarks: Math.max(0, Number(ex.totalMarks) || 10),
      durationMinutes: Math.max(1, Number(ex.durationMinutes) || 20),
      questions: publicQuestions,
      createdBy: clampStr(ex.createdBy || 'Admin', 160),
      status: clampStr(ex.status || 'Active', 40),
      createdAt: prevCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  });

  for (const ex of overview.exams || []) {
    const exId = safeId(ex.id, 'ex');
    const answerList = Array.isArray(ex.questions)
      ? ex.questions.slice(0, 100).map((q: any) => ({
          id: clampStr(q.id || '', 80),
          correctIndex: Number(q.correctIndex) || 0,
        }))
      : [];
    try {
      await setDoc(doc(db, 'exam_answer_keys', exId), {
        examId: exId,
        answers: answerList,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      failedCount++;
      console.error(`Firestore sync warning at exam_answer_keys/${exId}:`, err);
    }
  }

  // 10. Posts & Notifications
  const adminUid = safeId(auth.currentUser?.uid || 'admin-root');
  await syncCollection('posts', overview.posts || [], (p: any, prevCreated) => ({
    id: safeId(p.id, 'post'),
    title: clampStr(p.title || 'Article', 240),
    type: p.type === 'Blog' ? 'Blog' : 'Article',
    category: clampStr(p.category || 'সাধারণ', 100),
    content: clampStr(p.content || ' ', 60000),
    summary: clampStr(p.summary || '', 1500),
    thumbnail: clampMedia(p.thumbnail),
    tags: clampStrArray(p.tags, 12, 60),
    author: clampStr(p.author || 'Admin', 160),
    authorId: clampStr(p.authorId || '', 128),
    ownerUid: safeId(p.ownerUid || adminUid),
    authorRole: clampStr(p.authorRole || 'Admin', 40),
    authorAvatar: clampMedia(p.authorAvatar, 100_000),
    date: clampStr(p.date || new Date().toISOString().split('T')[0], 40),
    status: p.status === 'Hidden' ? 'Hidden' : 'Published',
    reads: Math.max(0, Number(p.reads) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await syncCollection('notifications', overview.notifications || [], (n: any, prevCreated) => ({
    id: safeId(n.id, 'notif'),
    title: clampStr(n.title || 'Notice', 240),
    message: clampStr(n.message || '...', 3000),
    audience: clampStr(n.audience || 'All', 60),
    date: clampStr(n.date || new Date().toISOString().split('T')[0], 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 11. Knowledge & Entertainment
  await syncCollection('entertainment_videos', overview.entertainmentVideos || [], (v: any, prevCreated) => ({
    id: safeId(v.id, 'ev'),
    title: clampStr(v.title || 'Video', 240),
    description: clampStr(v.description || '', 6000),
    thumbnailUrl: clampMedia(v.thumbnailUrl),
    videoSource: v.videoSource === 'upload' ? 'upload' : 'youtube',
    youtubeVideoId: clampStr(v.youtubeVideoId || '', 40),
    youtubeUrl: clampStr(v.youtubeUrl || '', 500),
    storageUrl: clampStr(v.storageUrl || '', 500),
    categoryId: clampStr(v.categoryId || '', 128),
    categoryName: clampStr(v.categoryName || '', 120),
    subTopic: clampStr(v.subTopic || '', 160),
    duration: clampStr(v.duration || '10:00', 40),
    language: clampStr(v.language || 'বাংলা', 60),
    releaseDate: clampStr(v.releaseDate || '', 40),
    publishStatus: v.publishStatus === 'Draft' ? 'Draft' : 'Published',
    featuredStatus: Boolean(v.featuredStatus),
    trendingStatus: Boolean(v.trendingStatus),
    recommendedStatus: Boolean(v.recommendedStatus),
    playlistId: clampStr(v.playlistId || '', 128),
    playlistTitle: clampStr(v.playlistTitle || '', 240),
    playlistOrder: Math.max(0, Number(v.playlistOrder) || 0),
    views: Math.max(0, Number(v.views) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await syncCollection('entertainment_series', overview.entertainmentSeries || [], (s: any, prevCreated) => ({
    id: safeId(s.id, 'es'),
    title: clampStr(s.title || 'Series', 240),
    description: clampStr(s.description || '', 6000),
    coverImage: clampMedia(s.coverImage),
    categoryId: clampStr(s.categoryId || '', 128),
    categoryName: clampStr(s.categoryName || '', 120),
    subTopic: clampStr(s.subTopic || '', 160),
    language: clampStr(s.language || 'বাংলা', 60),
    publishStatus: s.publishStatus === 'Draft' ? 'Draft' : 'Published',
    featuredStatus: Boolean(s.featuredStatus),
    trendingStatus: Boolean(s.trendingStatus),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await syncCollection('entertainment_episodes', overview.entertainmentEpisodes || [], (ep: any, prevCreated) => ({
    id: safeId(ep.id, 'ep'),
    seriesId: safeId(ep.seriesId, 'es'),
    episodeNumber: Math.max(1, Number(ep.episodeNumber) || 1),
    title: clampStr(ep.title || 'Episode', 240),
    description: clampStr(ep.description || '', 4000),
    thumbnailUrl: clampMedia(ep.thumbnailUrl),
    videoSource: ep.videoSource === 'upload' ? 'upload' : 'youtube',
    youtubeVideoId: clampStr(ep.youtubeVideoId || '', 40),
    youtubeUrl: clampStr(ep.youtubeUrl || '', 500),
    storageUrl: clampStr(ep.storageUrl || '', 500),
    duration: clampStr(ep.duration || '10:00', 40),
    publishStatus: ep.publishStatus === 'Draft' ? 'Draft' : 'Published',
    views: Math.max(0, Number(ep.views) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 12. Skill Categories & Submissions
  await syncCollection('skill_categories', overview.skillCategories || [], (cat: any) => ({
    id: safeId(cat.id, 'cat'),
    code: clampStr(cat.code || 'Z', 16),
    nameBn: clampStr(cat.nameBn || 'দক্ষতা', 160),
    nameEn: clampStr(cat.nameEn || 'Skill', 160),
    skills: clampStrArray(cat.skills, 100, 100),
    updatedAt: serverTimestamp(),
  }));

  await syncCollection('skill_submissions', overview.skillSubmissions || [], (sub: any, prevCreated) => ({
    id: safeId(sub.id, 'sk'),
    ownerUid: safeId(sub.ownerUid || sub.ownerId || adminUid),
    ownerId: safeId(sub.ownerId || 'user'),
    ownerName: clampStr(sub.ownerName || 'Student', 160),
    ownerAvatar: clampMedia(sub.ownerAvatar, 100_000),
    ownerClass: clampStr(sub.ownerClass || '', 80),
    ownerInstitution: clampStr(sub.ownerInstitution || '', 180),
    title: clampStr(sub.title || 'Skill Work', 240),
    workType: clampStr(sub.workType || 'প্রজেক্ট', 80),
    categoryGroupId: clampStr(sub.categoryGroupId || '', 80),
    categoryName: clampStr(sub.categoryName || '', 140),
    specificSkill: clampStr(sub.specificSkill || '', 160),
    description: clampStr(sub.description || '', 10000),
    coverImage: clampMedia(sub.coverImage),
    moderationStatus: ['Pending', 'Approved', 'Rejected', 'Draft', 'Archived'].includes(sub.moderationStatus)
      ? sub.moderationStatus
      : 'Pending',
    moderationNote: clampStr(sub.moderationNote || '', 500),
    featured: Boolean(sub.featured),
    views: Math.max(0, Number(sub.views) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // 13. Users (Full Private Profiles), Public Profiles (Non-PII Directory), Customer Orders & Customer Inquiries
  await syncCollection('users', overview.users || [], (u: any, prevCreated) =>
    buildUserProfilePayload(u, u.ownerUid || u.id || adminUid, prevCreated)
  );

  const publicUsers = (overview.users || []).filter(
    (u: any) => u.role === 'Student' || u.role === 'Teacher'
  );
  await syncCollection('public_profiles', publicUsers, (u: any, prevCreated) =>
    buildPublicProfilePayload(u, u.ownerUid || u.id || adminUid, prevCreated)
  );

  await syncCollection('customer_orders', overview.payments || [], (p: any, prevCreated) => ({
    id: safeId(p.id, 'pay'),
    ownerUid: safeId(p.ownerUid || p.userId || adminUid),
    userId: clampStr(p.userId || '', 128),
    userName: clampStr(p.userName || 'Customer', 160),
    userPhone: clampStr(p.userPhone || p.phone || '', 40),
    itemId: clampStr(p.itemId || 'item', 128),
    itemType: ['course', 'book', 'batch', 'cloth'].includes(p.itemType) ? p.itemType : 'course',
    itemTitle: clampStr(p.itemTitle || 'Order', 240),
    amount: Math.max(0, Number(p.amount) || 0),
    method: clampStr(p.method || 'bKash', 40),
    trxId: clampStr(p.trxId || '', 100),
    size: clampStr(p.size || '', 40),
    deliveryAddress: clampStr(p.deliveryAddress || '', 500),
    date: clampStr(p.date || new Date().toISOString().split('T')[0], 40),
    status: ['Pending Verification', 'Verified', 'Rejected'].includes(p.status)
      ? p.status
      : 'Pending Verification',
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await syncCollection('customer_inquiries', overview.customerInquiries || [], (inq: any, prevCreated) => ({
    id: safeId(inq.id, 'inq'),
    ownerUid: safeId(inq.ownerUid || adminUid),
    name: clampStr(inq.name || 'Customer', 160),
    phone: clampStr(inq.phone || '01000000000', 40),
    email: clampStr(inq.email || '', 200),
    inquiryType: clampStr(inq.inquiryType || 'General', 80),
    subject: clampStr(inq.subject || '', 200),
    message: clampStr(inq.message || '...', 4000),
    status: ['New', 'Contacted', 'Resolved'].includes(inq.status) ? inq.status : 'New',
    adminNote: clampStr(inq.adminNote || '', 1000),
    date: clampStr(inq.date || new Date().toISOString().split('T')[0], 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  return { syncedCount, failedCount };
}

export async function syncInquiryDirectToCloud(inq: {
  id: string;
  name: string;
  phone: string;
  email?: string;
  inquiryType: string;
  subject?: string;
  message: string;
  date?: string;
}): Promise<boolean> {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) return false;
  const docId = safeId(inq.id, 'inq');
  try {
    await setDoc(doc(db, 'customer_inquiries', docId), {
      id: docId,
      ownerUid: safeId(u.uid),
      name: clampStr(inq.name, 160),
      phone: clampStr(inq.phone, 40),
      email: clampStr(inq.email || '', 200),
      inquiryType: clampStr(inq.inquiryType, 80),
      subject: clampStr(inq.subject || '', 200),
      message: clampStr(inq.message, 4000),
      status: 'New',
      adminNote: '',
      date: clampStr(inq.date || new Date().toISOString().split('T')[0], 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function fetchPublicCatalogFromCloud(): Promise<Record<string, any> | null> {
  try {
    const safeReadList = async (
      colName: string,
      filterField?: string,
      filterVal?: string | boolean
    ): Promise<any[]> => {
      try {
        const ref = collection(db, colName);
        const q =
          filterField !== undefined && filterVal !== undefined
            ? query(ref, where(filterField, '==', filterVal))
            : ref;
        const snap = await getDocs(q);
        return snap.docs.map((d) => {
          const raw = d.data();
          return {
            ...raw,
            id: raw.id || d.id,
            createdAt: raw.createdAt ? fromTimestamp(raw.createdAt) : undefined,
            updatedAt: raw.updatedAt ? fromTimestamp(raw.updatedAt) : undefined,
          };
        });
      } catch {
        return [];
      }
    };

    let settingsData: any = null;
    try {
      const sSnap = await getDoc(doc(db, 'academy_settings', 'main'));
      if (sSnap.exists()) {
        settingsData = sSnap.data();
        if (settingsData && (!settingsData.heroCover || settingsData.heroCover === LEGACY_HERO_COVER)) {
          settingsData.heroCover = DEFAULT_HERO_COVER;
        }
      }
    } catch {
      settingsData = null;
    }

    const [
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
      safeReadList('courses', 'status', 'Published'),
      safeReadList('academic_books', 'status', 'Published'),
      safeReadList('reader_books', 'status', 'Published'),
      safeReadList('video_classes'),
      safeReadList('youtube_playlists'),
      safeReadList('cloth_products'),
      safeReadList('resources'),
      safeReadList('offline_branches'),
      safeReadList('offline_batches'),
      safeReadList('exams'),
      safeReadList('posts', 'status', 'Published'),
      safeReadList('notifications', 'audience', 'All'),
      safeReadList('entertainment_videos', 'publishStatus', 'Published'),
      safeReadList('entertainment_series', 'publishStatus', 'Published'),
      safeReadList('entertainment_episodes', 'publishStatus', 'Published'),
      safeReadList('skill_categories'),
      safeReadList('skill_submissions', 'moderationStatus', 'Approved'),
      safeReadList('public_profiles', 'showProfilePublicly', true),
    ]);

    const teachers = publicProfiles
      .filter((p) => p.role === 'Teacher')
      .map((t) => ({
        id: t.id,
        name: t.name,
        avatar: t.avatar || '',
        institution: t.institution || '',
        designation: t.designation || 'Faculty Instructor',
        experience: t.experience || '',
        qualifications: t.qualifications || '',
        subjects: Array.isArray(t.subjects) ? t.subjects : [],
        bio: t.bio || '',
        achievements: Array.isArray(t.achievements) ? t.achievements : [],
      }));

    const students = publicProfiles
      .filter((p) => p.role === 'Student')
      .map((s) => ({
        id: s.id,
        name: s.name,
        avatar: s.showAvatarPublicly !== false ? (s.avatar || '') : '',
        coverPhoto: s.showAvatarPublicly !== false ? (s.coverPhoto || '') : '',
        institution: s.showInstitution !== false ? (s.institution || '') : '',
        classLevel: s.classLevel || 'HSC',
        department: s.department || 'Science',
        board: s.board || 'Dhaka',
        session: s.session || '2026',
        bio: s.bio || '',
        dreams: s.dreams || '',
        bestSubjects: Array.isArray(s.bestSubjects) ? s.bestSubjects : [],
        skills: Array.isArray(s.skills) ? s.skills : [],
        achievements: s.showAchievements !== false ? (Array.isArray(s.achievements) ? s.achievements : []) : [],
      }));

    return {
      academySettings: settingsData,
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
      teachers,
      students,
    };
  } catch {
    return null;
  }
}

export async function pullFullAdminSnapshotFromCloud(): Promise<Record<string, any> | null> {
  if (!isFirebaseBootstrappedAdmin()) return null;

  // Flush any permanent deletions made before Google Admin connected so they never resurrect
  await flushPendingCloudDeletes();

  const readAll = async (colName: string): Promise<any[]> => {
    try {
      const snap = await getDocs(collection(db, colName));
      return snap.docs.map((d) => {
        const raw = d.data();
        return {
          ...raw,
          id: raw.id || d.id,
          createdAt: raw.createdAt ? fromTimestamp(raw.createdAt) : undefined,
          updatedAt: raw.updatedAt ? fromTimestamp(raw.updatedAt) : undefined,
        };
      });
    } catch (err) {
      console.warn(`Cloud readAll skipped/failed for ${colName}:`, err);
      return [];
    }
  };

  let settingsDoc: any = null;
  try {
    const sSnap = await getDoc(doc(db, 'academy_settings', 'main'));
    if (sSnap.exists()) settingsDoc = sSnap.data();
  } catch (err) {
    console.warn('Cloud read failed for academy_settings/main:', err);
  }

  const [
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
    examKeys,
    posts,
    notifications,
    entertainmentVideos,
    entertainmentSeries,
    entertainmentEpisodes,
    skillCategories,
    skillSubmissions,
    users,
    publicProfiles,
    payments,
    customerInquiries,
  ] = await Promise.all([
    readAll('courses'),
    readAll('academic_books'),
    readAll('reader_books'),
    readAll('video_classes'),
    readAll('youtube_playlists'),
    readAll('cloth_products'),
    readAll('resources'),
    readAll('offline_branches'),
    readAll('offline_batches'),
    readAll('exams'),
    readAll('exam_answer_keys'),
    readAll('posts'),
    readAll('notifications'),
    readAll('entertainment_videos'),
    readAll('entertainment_series'),
    readAll('entertainment_episodes'),
    readAll('skill_categories'),
    readAll('skill_submissions'),
    readAll('users'),
    readAll('public_profiles'),
    readAll('customer_orders'),
    readAll('customer_inquiries'),
  ]);

  // Re-attach answer keys to exams for server restoration
  const keyMap = new Map<string, Map<string, number>>();
  for (const k of examKeys) {
    const qMap = new Map<string, number>();
    if (Array.isArray(k.answers)) {
      for (const ans of k.answers) {
        if (ans && ans.id) qMap.set(ans.id, Number(ans.correctIndex) || 0);
      }
    }
    keyMap.set(k.examId || k.id, qMap);
  }
  const mergedExams = exams.map((ex: any) => {
    const qMap = keyMap.get(ex.id);
    if (!qMap || !Array.isArray(ex.questions)) return ex;
    return {
      ...ex,
      questions: ex.questions.map((q: any) => ({
        ...q,
        correctIndex: qMap.has(q.id) ? qMap.get(q.id) : 0,
      })),
    };
  });

  const academySettings = settingsDoc
    ? {
        name: settingsDoc.name || 'Excellence Teaching Home',
        tagline: settingsDoc.tagline || '',
        logo: settingsDoc.logo || '',
        heroCover: normalizeHeroCover(settingsDoc.heroCover),
        hotline: settingsDoc.hotline || '',
        supportEmail: settingsDoc.supportEmail || '',
        mainAddress: settingsDoc.mainAddress || '',
        aboutText: settingsDoc.aboutText || '',
        paymentBkash: settingsDoc.paymentBkash || '',
        paymentNagad: settingsDoc.paymentNagad || '',
        paymentRocket: settingsDoc.paymentRocket || '',
        paymentBank: settingsDoc.paymentBank || '',
        bookAppUrl: settingsDoc.bookAppUrl || '',
        maleTeacherAvatar: settingsDoc.maleTeacherAvatar || '',
        femaleTeacherAvatar: settingsDoc.femaleTeacherAvatar || '',
      }
    : undefined;

  const entertainmentFeaturedContent = settingsDoc?.featuredHeroMode
    ? {
        heroMode: settingsDoc.featuredHeroMode,
        heroVideoId: settingsDoc.featuredHeroVideoId || '',
        heroSeriesId: settingsDoc.featuredHeroSeriesId || '',
        customHeadline: settingsDoc.featuredHeadline || '',
        customSubtitle: settingsDoc.featuredSubtitle || '',
        customBackdropUrl: settingsDoc.featuredBackdropUrl || '',
      }
    : undefined;

  return {
    academySettings,
    entertainmentFeaturedContent,
    courses,
    academicBooks,
    readerBooks,
    videoClasses,
    youtubePlaylists,
    clothProducts,
    resources,
    offlineBranches,
    offlineBatches,
    exams: mergedExams,
    posts,
    notifications,
    entertainmentVideos,
    entertainmentSeries,
    entertainmentEpisodes,
    skillCategories,
    skillSubmissions,
    users,
    publicProfiles,
    payments,
    customerInquiries,
  };
}

export interface CloudSyncItemResult {
  ok: boolean;
  synced: boolean;
  error?: string;
}

async function upsertCloudDoc(
  colName: string,
  docId: string,
  buildPayload: (prevCreated?: Timestamp) => Record<string, unknown>,
  preserveCreatedAt = true
): Promise<CloudSyncItemResult> {
  if (!isFirebaseBootstrappedAdmin()) {
    return { ok: true, synced: false };
  }
  const path = `${colName}/${docId}`;
  try {
    let prevCreated: Timestamp | undefined;
    if (preserveCreatedAt) {
      const existingSnap = await getDoc(doc(db, colName, docId));
      if (existingSnap.exists() && existingSnap.data()?.createdAt instanceof Timestamp) {
        prevCreated = existingSnap.data().createdAt;
      }
    }
    await setDoc(doc(db, colName, docId), buildPayload(prevCreated));
    return { ok: true, synced: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`Cloud sync failed at ${path}:`, msg);
    return { ok: false, synced: false, error: msg };
  }
}

export async function syncEntertainmentVideoToCloud(v: any): Promise<CloudSyncItemResult> {
  if (!v || !v.id) return { ok: false, synced: false, error: 'Invalid video item' };
  const docId = safeId(v.id, 'ev');
  return upsertCloudDoc('entertainment_videos', docId, (prevCreated) => ({
    id: docId,
    title: clampStr(v.title || 'Video', 240),
    description: clampStr(v.description || '', 6000),
    thumbnailUrl: clampMedia(v.thumbnailUrl),
    videoSource: v.videoSource === 'upload' ? 'upload' : 'youtube',
    youtubeVideoId: clampStr(v.youtubeVideoId || '', 40),
    youtubeUrl: clampStr(v.youtubeUrl || '', 500),
    storageUrl: clampStr(v.storageUrl || '', 500),
    categoryId: clampStr(v.categoryId || '', 128),
    categoryName: clampStr(v.categoryName || '', 120),
    subTopic: clampStr(v.subTopic || '', 160),
    duration: clampStr(v.duration || '10:00', 40),
    language: clampStr(v.language || 'বাংলা', 60),
    releaseDate: clampStr(v.releaseDate || '', 40),
    publishStatus: v.publishStatus === 'Draft' ? 'Draft' : 'Published',
    featuredStatus: Boolean(v.featuredStatus),
    trendingStatus: Boolean(v.trendingStatus),
    recommendedStatus: Boolean(v.recommendedStatus),
    playlistId: clampStr(v.playlistId || '', 128),
    playlistTitle: clampStr(v.playlistTitle || '', 240),
    playlistOrder: Math.max(0, Number(v.playlistOrder) || 0),
    views: Math.max(0, Number(v.views) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncEntertainmentSeriesToCloud(s: any): Promise<CloudSyncItemResult> {
  if (!s || !s.id) return { ok: false, synced: false, error: 'Invalid series item' };
  const docId = safeId(s.id, 'es');
  return upsertCloudDoc('entertainment_series', docId, (prevCreated) => ({
    id: docId,
    title: clampStr(s.title || 'Series', 240),
    description: clampStr(s.description || '', 6000),
    coverImage: clampMedia(s.coverImage),
    categoryId: clampStr(s.categoryId || '', 128),
    categoryName: clampStr(s.categoryName || '', 120),
    subTopic: clampStr(s.subTopic || '', 160),
    language: clampStr(s.language || 'বাংলা', 60),
    publishStatus: s.publishStatus === 'Draft' ? 'Draft' : 'Published',
    featuredStatus: Boolean(s.featuredStatus),
    trendingStatus: Boolean(s.trendingStatus),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncEntertainmentEpisodeToCloud(ep: any, parentSeries?: any): Promise<CloudSyncItemResult> {
  if (!ep || !ep.id || !ep.seriesId) return { ok: false, synced: false, error: 'Invalid episode item' };
  if (parentSeries && isFirebaseBootstrappedAdmin()) {
    await syncEntertainmentSeriesToCloud(parentSeries);
  }
  const docId = safeId(ep.id, 'ep');
  return upsertCloudDoc('entertainment_episodes', docId, (prevCreated) => ({
    id: docId,
    seriesId: safeId(ep.seriesId, 'es'),
    episodeNumber: Math.max(1, Number(ep.episodeNumber) || 1),
    title: clampStr(ep.title || 'Episode', 240),
    description: clampStr(ep.description || '', 4000),
    thumbnailUrl: clampMedia(ep.thumbnailUrl),
    videoSource: ep.videoSource === 'upload' ? 'upload' : 'youtube',
    youtubeVideoId: clampStr(ep.youtubeVideoId || '', 40),
    youtubeUrl: clampStr(ep.youtubeUrl || '', 500),
    storageUrl: clampStr(ep.storageUrl || '', 500),
    duration: clampStr(ep.duration || '10:00', 40),
    publishStatus: ep.publishStatus === 'Draft' ? 'Draft' : 'Published',
    views: Math.max(0, Number(ep.views) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncVideoClassToCloud(v: any): Promise<CloudSyncItemResult> {
  if (!v || !v.id) return { ok: false, synced: false, error: 'Invalid video class item' };
  const docId = safeId(v.id, 'vc');
  return upsertCloudDoc('video_classes', docId, (prevCreated) => ({
    id: docId,
    title: clampStr(v.title || 'Video Class', 240),
    youtubeUrl: clampStr(v.youtubeUrl || 'https://youtube.com', 500),
    videoId: clampStr(v.videoId || 'video', 40),
    thumbnail: clampMedia(v.thumbnail),
    subject: clampStr(v.subject || 'General', 120),
    instructor: clampStr(v.instructor || '', 160),
    description: clampStr(v.description || '', 3000),
    duration: clampStr(v.duration || '', 40),
    playlistId: clampStr(v.playlistId || '', 128),
    playlistTitle: clampStr(v.playlistTitle || '', 240),
    playlistOrder: Math.max(0, Number(v.playlistOrder) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncYoutubePlaylistRecordToCloud(pl: any): Promise<CloudSyncItemResult> {
  if (!pl || !pl.id) return { ok: false, synced: false, error: 'Invalid playlist record' };
  const docId = safeId(pl.id, 'ytpl');
  return upsertCloudDoc('youtube_playlists', docId, (prevCreated) => ({
    id: docId,
    playlistId: clampStr(pl.playlistId || '', 128),
    title: clampStr(pl.title || 'YouTube Playlist', 240),
    channelTitle: clampStr(pl.channelTitle || '', 160),
    thumbnail: clampMedia(pl.thumbnail),
    youtubeUrl: clampStr(pl.youtubeUrl || 'https://www.youtube.com', 500),
    targetSection: pl.targetSection === 'entertainment' ? 'entertainment' : 'video-classes',
    categoryId: clampStr(pl.categoryId || '', 128),
    subject: clampStr(pl.subject || '', 120),
    instructor: clampStr(pl.instructor || '', 160),
    totalCount: Math.max(0, Number(pl.totalCount) || 0),
    importedCount: Math.max(0, Number(pl.importedCount) || 0),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncYoutubePlaylistBatchToCloud(
  targetSection: 'video-classes' | 'entertainment',
  addedVideos: any[],
  playlistRecord?: any
): Promise<{ syncedCount: number; failedCount: number; synced: boolean }> {
  if (!isFirebaseBootstrappedAdmin()) {
    return { syncedCount: 0, failedCount: 0, synced: false };
  }
  let syncedCount = 0;
  let failedCount = 0;

  if (playlistRecord) {
    const plRes = await syncYoutubePlaylistRecordToCloud(playlistRecord);
    if (plRes.ok && plRes.synced) syncedCount++;
    else if (!plRes.ok) failedCount++;
  }

  for (const item of addedVideos || []) {
    const res =
      targetSection === 'entertainment'
        ? await syncEntertainmentVideoToCloud(item)
        : await syncVideoClassToCloud(item);
    if (res.ok && res.synced) syncedCount++;
    else if (!res.ok) failedCount++;
  }
  return { syncedCount, failedCount, synced: true };
}

export async function syncCourseToCloud(c: any): Promise<CloudSyncItemResult> {
  if (!c || !c.id) return { ok: false, synced: false, error: 'Invalid course' };
  const docId = safeId(c.id, 'c');
  return upsertCloudDoc('courses', docId, (prevCreated) => ({
    id: docId,
    title: clampStr(c.title || 'Untitled Course', 240),
    category: clampStr(c.category || 'HSC', 80),
    instructor: clampStr(c.instructor || '', 160),
    instructorId: clampStr(c.instructorId || '', 128),
    thumbnail: clampMedia(c.thumbnail),
    price: Math.max(0, Number(c.price) || 0),
    originalPrice: Math.max(0, Number(c.originalPrice) || 0),
    lessonsCount: Math.max(0, Number(c.lessonsCount) || 0),
    duration: clampStr(c.duration || '', 80),
    description: clampStr(c.description || '', 5000),
    status: ['Published', 'Pending Approval', 'Rejected'].includes(c.status) ? c.status : 'Published',
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncAcademicBookToCloud(b: any): Promise<CloudSyncItemResult> {
  if (!b || !b.id) return { ok: false, synced: false, error: 'Invalid academic book' };
  const docId = safeId(b.id, 'ab');
  return upsertCloudDoc('academic_books', docId, (prevCreated) => ({
    id: docId,
    title: clampStr(b.title || 'Book', 240),
    author: clampStr(b.author || 'Author', 160),
    publisher: clampStr(b.publisher || '', 160),
    subject: clampStr(b.subject || '', 120),
    class: clampStr(b.class || 'HSC', 80),
    sector: clampStr(b.sector || 'একাডেমিক বই', 80),
    price: Math.max(0, Number(b.price) || 0),
    isFree: Boolean(b.isFree || Number(b.price || 0) === 0),
    cover: clampMedia(b.cover),
    pdfData: clampMedia(b.pdfData),
    description: clampStr(b.description || '', 5000),
    status: ['Published', 'Pending Approval', 'Rejected'].includes(b.status) ? b.status : 'Published',
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncClothProductToCloud(p: any): Promise<CloudSyncItemResult> {
  if (!p || !p.id) return { ok: false, synced: false, error: 'Invalid cloth product' };
  const docId = safeId(p.id, 'cloth');
  return upsertCloudDoc('cloth_products', docId, (prevCreated) => ({
    id: docId,
    name: clampStr(p.name || 'Apparel', 200),
    category: clampStr(p.category || 'T-Shirt', 80),
    price: Math.max(0, Number(p.price) || 0),
    originalPrice: Math.max(0, Number(p.originalPrice) || Number(p.price) || 0),
    sizes: clampStrArray(p.sizes, 15, 20),
    color: clampStr(p.color || 'Black', 80),
    image: clampMedia(p.image),
    description: clampStr(p.description || '', 3000),
    inStock: p.inStock !== false,
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncResourceToCloud(r: any): Promise<CloudSyncItemResult> {
  if (!r || !r.id) return { ok: false, synced: false, error: 'Invalid resource' };
  const docId = safeId(r.id, 'res');
  return upsertCloudDoc('resources', docId, (prevCreated) => ({
    id: docId,
    title: clampStr(r.title || 'Resource', 240),
    category: clampStr(r.category || 'Class Notes', 80),
    class: clampStr(r.class || 'HSC', 80),
    size: clampStr(r.size || 'PDF', 40),
    content: clampStr(r.content || '', 40000),
    fileData: clampMedia(r.fileData),
    downloads: Math.max(0, Number(r.downloads) || 0),
    date: clampStr(r.date || new Date().toISOString().split('T')[0], 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncOfflineBranchToCloud(b: any): Promise<CloudSyncItemResult> {
  if (!b || !b.id) return { ok: false, synced: false, error: 'Invalid branch' };
  const docId = safeId(b.id, 'ob');
  return upsertCloudDoc('offline_branches', docId, (prevCreated) => ({
    id: docId,
    name: clampStr(b.name || 'Campus', 160),
    address: clampStr(b.address || 'Dhaka', 400),
    phone: clampStr(b.phone || '', 60),
    rooms: clampStr(b.rooms || '', 240),
    notice: clampStr(b.notice || '', 500),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncOfflineBatchToCloud(b: any): Promise<CloudSyncItemResult> {
  if (!b || !b.id) return { ok: false, synced: false, error: 'Invalid batch' };
  const docId = safeId(b.id, 'batch');
  return upsertCloudDoc('offline_batches', docId, (prevCreated) => ({
    id: docId,
    name: clampStr(b.name || 'Batch', 160),
    branch: clampStr(b.branch || '', 160),
    room: clampStr(b.room || '', 80),
    instructor: clampStr(b.instructor || '', 160),
    schedule: clampStr(b.schedule || '', 160),
    capacity: Math.max(0, Number(b.capacity) || 40),
    enrolled: Math.max(0, Number(b.enrolled) || 0),
    monthlyFee: Math.max(0, Number(b.monthlyFee) || 0),
    status: clampStr(b.status || 'Active', 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncExamToCloud(ex: any): Promise<CloudSyncItemResult> {
  if (!ex || !ex.id) return { ok: false, synced: false, error: 'Invalid exam' };
  if (!isFirebaseBootstrappedAdmin()) return { ok: true, synced: false };
  const exId = safeId(ex.id, 'ex');
  const publicQuestions = Array.isArray(ex.questions)
    ? ex.questions.slice(0, 100).map((q: any) => ({
        id: clampStr(q.id || '', 80),
        question: clampStr(q.question || '', 500),
        options: Array.isArray(q.options) ? q.options.map((o: any) => clampStr(String(o), 300)).slice(0, 6) : [],
      }))
    : [];
  const answerList = Array.isArray(ex.questions)
    ? ex.questions.slice(0, 100).map((q: any) => ({
        id: clampStr(q.id || '', 80),
        correctIndex: Number(q.correctIndex) || 0,
      }))
    : [];

  const mainRes = await upsertCloudDoc('exams', exId, (prevCreated) => ({
    id: exId,
    title: clampStr(ex.title || 'Exam', 240),
    subject: clampStr(ex.subject || 'General', 120),
    totalMarks: Math.max(0, Number(ex.totalMarks) || 10),
    durationMinutes: Math.max(1, Number(ex.durationMinutes) || 20),
    questions: publicQuestions,
    createdBy: clampStr(ex.createdBy || 'Admin', 160),
    status: clampStr(ex.status || 'Active', 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  try {
    await setDoc(doc(db, 'exam_answer_keys', exId), {
      examId: exId,
      answers: answerList,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn(`Answer key cloud sync warning at exam_answer_keys/${exId}:`, err);
  }
  return mainRes;
}

export async function syncNotificationToCloud(n: any): Promise<CloudSyncItemResult> {
  if (!n || !n.id) return { ok: false, synced: false, error: 'Invalid notification' };
  const docId = safeId(n.id, 'notif');
  return upsertCloudDoc('notifications', docId, (prevCreated) => ({
    id: docId,
    title: clampStr(n.title || 'Notice', 240),
    message: clampStr(n.message || '...', 3000),
    audience: clampStr(n.audience || 'All', 60),
    date: clampStr(n.date || new Date().toISOString().split('T')[0], 40),
    createdAt: prevCreated || serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
}

export async function syncAcademySettingsToCloud(s: any, feat?: any): Promise<CloudSyncItemResult> {
  if (!s || !s.name) return { ok: false, synced: false, error: 'Invalid academy settings' };
  const heroMode = ['default', 'video', 'series'].includes(feat?.heroMode) ? feat.heroMode : 'default';
  return upsertCloudDoc(
    'academy_settings',
    'main',
    () => ({
      name: clampStr(s.name || 'Excellence Teaching Home', 160),
      tagline: clampStr(s.tagline || '', 240),
      logo: clampMedia(s.logo),
      heroCover: normalizeHeroCover(s.heroCover),
      hotline: clampStr(s.hotline || '', 60),
      supportEmail: clampStr(s.supportEmail || '', 160),
      mainAddress: clampStr(s.mainAddress || '', 400),
      aboutText: clampStr(s.aboutText || '', 2000),
      paymentBkash: clampStr(s.paymentBkash || '', 80),
      paymentNagad: clampStr(s.paymentNagad || '', 80),
      paymentRocket: clampStr(s.paymentRocket || '', 80),
      paymentBank: clampStr(s.paymentBank || '', 300),
      bookAppUrl: clampStr(s.bookAppUrl || '', 1000),
      maleTeacherAvatar: clampMedia(s.maleTeacherAvatar),
      femaleTeacherAvatar: clampMedia(s.femaleTeacherAvatar),
      featuredHeroMode: heroMode,
      featuredHeroVideoId: clampStr(feat?.heroVideoId || '', 128),
      featuredHeroSeriesId: clampStr(feat?.heroSeriesId || '', 128),
      featuredHeadline: clampStr(feat?.customHeadline || '', 240),
      featuredSubtitle: clampStr(feat?.customSubtitle || '', 500),
      featuredBackdropUrl: clampMedia(feat?.customBackdropUrl || ''),
      updatedAt: serverTimestamp(),
    }),
    false
  );
}

export async function syncSkillCategoryToCloud(cat: any): Promise<CloudSyncItemResult> {
  if (!cat || !cat.id) return { ok: false, synced: false, error: 'Invalid category' };
  const docId = safeId(cat.id, 'cat');
  return upsertCloudDoc(
    'skill_categories',
    docId,
    () => ({
      id: docId,
      code: clampStr(cat.code || 'Z', 16),
      nameBn: clampStr(cat.nameBn || 'দক্ষতা', 160),
      nameEn: clampStr(cat.nameEn || 'Skill', 160),
      skills: clampStrArray(cat.skills, 100, 100),
      updatedAt: serverTimestamp(),
    }),
    false
  );
}

export function subscribeToPublicCloudUpdates(onUpdate: (scope: string) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const startedAt = Date.now();

  const triggerUpdate = (scope: string) => {
    // Ignore initial snapshot hydration burst on initial mount
    if (Date.now() - startedAt < 1200) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      onUpdate(scope);
    }, 350);
  };

  const unsubscribers: Array<() => void> = [];

  try {
    unsubscribers.push(
      onSnapshot(
        doc(db, 'academy_settings', 'main'),
        (snap) => {
          if (!snap.metadata.hasPendingWrites) triggerUpdate('academy_settings');
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, 'academy_settings/main');
          } catch {
            // logged cleanly
          }
        }
      )
    );

    const queries: Array<{ scope: string; q: any }> = [
      {
        scope: 'entertainment_videos',
        q: query(collection(db, 'entertainment_videos'), where('publishStatus', '==', 'Published'), limit(100)),
      },
      {
        scope: 'entertainment_series',
        q: query(collection(db, 'entertainment_series'), where('publishStatus', '==', 'Published'), limit(100)),
      },
      {
        scope: 'entertainment_episodes',
        q: query(collection(db, 'entertainment_episodes'), where('publishStatus', '==', 'Published'), limit(100)),
      },
      {
        scope: 'video_classes',
        q: query(collection(db, 'video_classes'), limit(100)),
      },
      {
        scope: 'youtube_playlists',
        q: query(collection(db, 'youtube_playlists'), limit(50)),
      },
      {
        scope: 'courses',
        q: query(collection(db, 'courses'), where('status', '==', 'Published'), limit(100)),
      },
      {
        scope: 'academic_books',
        q: query(collection(db, 'academic_books'), where('status', '==', 'Published'), limit(100)),
      },
      {
        scope: 'reader_books',
        q: query(collection(db, 'reader_books'), where('status', '==', 'Published'), limit(100)),
      },
      {
        scope: 'posts',
        q: query(collection(db, 'posts'), where('status', '==', 'Published'), limit(100)),
      },
      {
        scope: 'notifications',
        q: query(collection(db, 'notifications'), where('audience', '==', 'All'), limit(50)),
      },
      {
        scope: 'resources',
        q: query(collection(db, 'resources'), limit(100)),
      },
      {
        scope: 'cloth_products',
        q: query(collection(db, 'cloth_products'), limit(100)),
      },
    ];

    for (const entry of queries) {
      const unsub = onSnapshot(
        entry.q,
        (snap: any) => {
          if (!snap.metadata?.hasPendingWrites && snap.docChanges().length > 0) {
            triggerUpdate(entry.scope);
          }
        },
        (err) => {
          console.warn(`Live listener notice for ${entry.scope}:`, err?.message || err);
        }
      );
      unsubscribers.push(unsub);
    }
  } catch (err) {
    console.warn('Could not attach live Firestore listeners:', err);
  }

  return () => {
    if (timer) clearTimeout(timer);
    for (const unsub of unsubscribers) {
      try {
        unsub();
      } catch {
        // ignore unsubscribe error
      }
    }
  };
}
