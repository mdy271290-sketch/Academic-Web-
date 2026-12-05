import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, isFirebaseBootstrappedAdmin, OperationType } from '../firebase';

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
    createdAt: prevCreated || (u.createdAt ? toTimestamp(u.createdAt) : serverTimestamp()),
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
    createdAt: prevCreated || (u.createdAt ? toTimestamp(u.createdAt) : serverTimestamp()),
    updatedAt: serverTimestamp(),
  };
}

export async function deleteCloudItem(collectionName: string, id: string): Promise<void> {
  if (!isFirebaseBootstrappedAdmin() || !id) return;
  const docId = safeId(id);
  const path = `${collectionName}/${docId}`;
  try {
    await deleteDoc(doc(db, collectionName, docId));
    if (collectionName === 'users') {
      await deleteDoc(doc(db, 'public_profiles', docId)).catch(() => undefined);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncSingleReaderBookToCloud(b: any): Promise<void> {
  if (!isFirebaseBootstrappedAdmin() || !b || !b.id) return;
  const docId = safeId(b.id, 'rb');
  try {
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
      createdAt: b.createdAt ? toTimestamp(b.createdAt) : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `reader_books/${docId}`);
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
    await setDoc(doc(db, 'customer_orders', docId), {
      id: docId,
      ownerUid: safeId(fbUser.uid),
      userId: clampStr(payment.userId || '', 128),
      userName: clampStr(payment.userName || fbUser.displayName || 'Customer', 160),
      userPhone: clampStr(payment.userPhone || payment.phone || '', 40),
      itemId: clampStr(payment.itemId || 'item', 128),
      itemType: ['course', 'book', 'batch', 'cloth'].includes(payment.itemType) ? payment.itemType : 'course',
      itemTitle: clampStr(payment.itemTitle || 'Order', 240),
      amount: Math.max(0, Number(payment.amount) || 0),
      method: clampStr(payment.method || 'bKash', 40),
      trxId: clampStr(payment.trxId || '', 100),
      size: clampStr(payment.size || '', 40),
      deliveryAddress: clampStr(payment.deliveryAddress || '', 500),
      date: clampStr(payment.date || new Date().toISOString().split('T')[0], 40),
      status: isFirebaseBootstrappedAdmin() && ['Pending Verification', 'Verified', 'Rejected'].includes(payment.status)
        ? payment.status
        : 'Pending Verification',
      createdAt: prevCreated || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function syncAdminOverviewToCloud(
  overview: any,
  options?: { pruneOrphans?: boolean }
): Promise<{ syncedCount: number; failedCount: number }> {
  if (!isFirebaseBootstrappedAdmin() || !overview) {
    return { syncedCount: 0, failedCount: 0 };
  }

  let syncedCount = 0;
  let failedCount = 0;
  const pruneOrphans = options?.pruneOrphans === true;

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

    if (pruneOrphans) {
      for (const existingId of existingMap.keys()) {
        if (!currentIds.has(existingId)) {
          try {
            await deleteDoc(doc(db, colName, existingId));
          } catch (err) {
            console.warn(`Firestore prune warning at ${colName}/${existingId}:`, err);
          }
        }
      }
    }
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
        heroCover: clampMedia(s.heroCover),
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
      if (sSnap.exists()) settingsData = sSnap.data();
    } catch {
      settingsData = null;
    }

    const [
      courses,
      academicBooks,
      readerBooks,
      videoClasses,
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
        heroCover: settingsDoc.heroCover || '',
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
