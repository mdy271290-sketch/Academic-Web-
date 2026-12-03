import React, { useState, useEffect } from 'react';
import {
  BookOpen, GraduationCap, Users, Video, FileText, Award, ShieldCheck,
  Search, Sun, Moon, Menu, X, ChevronRight, Download, User as UserIcon,
  LogOut, Home, Phone, Mail, MapPin, Clock, BookOpenCheck, Building,
  ArrowRight, CheckCircle2, Layers, Sparkles, HelpCircle
} from 'lucide-react';
import {
  User, PublicState, Course, AcademicBook, PublicTeacher, PublicStudent, Exam
} from './types';
import { isSafeUrl } from './utils/coverGenerator';
import { AuthModal } from './components/AuthModal';
import { ReaderAppView } from './components/ReaderAppView';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';

type MainView =
  | 'home'
  | 'courses'
  | 'books'
  | 'reader-app'
  | 'teachers'
  | 'students'
  | 'resources'
  | 'offline'
  | 'exams'
  | 'dashboard'
  | 'admin';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [activeView, setActiveView] = useState<MainView>('home');
  const [publicData, setPublicData] = useState<PublicState | null>(null);
  const [loading, setLoading] = useState(true);

  // In-memory session auth (never persisted in localStorage)
  const [authToken, setAuthToken] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  // Navigation & Search
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Detail Modals
  const [detailCourse, setDetailCourse] = useState<Course | null>(null);
  const [detailTeacher, setDetailTeacher] = useState<PublicTeacher | null>(null);
  const [detailStudent, setDetailStudent] = useState<PublicStudent | null>(null);

  // Checkout Modal
  const [checkoutItem, setCheckoutItem] = useState<{
    id: string;
    title: string;
    price: number;
    type: 'course' | 'book' | 'batch';
  } | null>(null);
  const [payMethod, setPayMethod] = useState<'bKash' | 'Nagad' | 'Rocket' | 'Bank'>('bKash');
  const [trxId, setTrxId] = useState('');

  // Exam Runner Modal
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [examAnswers, setExamAnswers] = useState<Record<string, number>>({});
  const [examResult, setExamResult] = useState<any>(null);

  // Toast Notification
  const [toast, setToast] = useState('');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    fetchPublicState();
  }, []);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchPublicState = async () => {
    try {
      const res = await fetch('/api/public/state');
      const data = await res.json();
      setPublicData(data);
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  };

  const handleAuthSuccess = (token: string, user: User, message: string) => {
    setAuthToken(token);
    setCurrentUser(user);
    setAuthModalOpen(false);
    notify(message);
    fetchPublicState();
  };

  const handleLogout = () => {
    setAuthToken('');
    setCurrentUser(null);
    if (activeView === 'admin' || activeView === 'dashboard') {
      setActiveView('home');
    }
    notify('সফলভাবে লগআউট হয়েছে।');
  };

  const startCheckout = (item: { id: string; title: string; price: number; type: 'course' | 'book' | 'batch' }) => {
    if (!currentUser || !authToken) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      notify('এনরোল বা অর্ডার করতে প্রথমে লগইন করুন।');
      return;
    }
    setCheckoutItem(item);
    setTrxId('');
  };

  const submitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutItem || !authToken) return;
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          itemId: checkoutItem.id,
          itemType: checkoutItem.type,
          itemTitle: checkoutItem.title,
          amount: checkoutItem.price,
          method: payMethod,
          trxId,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        notify(data.message || 'পেমেন্ট জমা দেওয়া যায়নি।');
        return;
      }
      if (data.user) setCurrentUser(data.user);
      setCheckoutItem(null);
      notify(data.message || 'সফলভাবে জমা হয়েছে!');
      fetchPublicState();
    } catch {
      notify('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
    }
  };

  const submitExam = async () => {
    if (!activeExam || !authToken) return;
    const res = await fetch(`/api/exams/${activeExam.id}/submit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ answers: examAnswers }),
    });
    const data = await res.json();
    if (data.success) {
      setExamResult(data.result);
    }
  };

  if (loading || !publicData) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 border-4 border-sky-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-semibold text-slate-300">Excellence Teaching Home লোড হচ্ছে...</p>
      </div>
    );
  }

  const settings = publicData.academySettings;
  const isAdmin = currentUser?.role === 'Admin';

  // Full-screen transform when 'একাডেমিক পড়ার বাহিরে' is active
  if (activeView === 'reader-app') {
    return (
      <>
        <ReaderAppView
          books={publicData.readerBooks}
          currentUser={currentUser}
          authToken={authToken}
          onExitReaderApp={() => setActiveView('home')}
          onRefresh={fetchPublicState}
          onNotify={notify}
        />
        {toast && (
          <div className="fixed top-20 right-4 z-50 bg-slate-900 dark:bg-sky-600 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
        <OfflineIndicator />
      </>
    );
  }

  const filteredCourses = publicData.courses.filter((c) => {
    const matchCat = selectedCategory === 'All' || c.category.toLowerCase().includes(selectedCategory.toLowerCase());
    const q = searchQuery.trim().toLowerCase();
    const matchQ = !q || c.title.toLowerCase().includes(q) || c.instructor.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const filteredAcademicBooks = publicData.academicBooks.filter((b) => {
    const q = searchQuery.trim().toLowerCase();
    return !q || b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.subject.toLowerCase().includes(q);
  });

  const navigateProtected = (view: MainView) => {
    if (view === 'admin' && !isAdmin) {
      setActiveView('home');
      return;
    }
    if (view === 'dashboard' && !currentUser) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    setActiveView(view);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 lg:pb-0 transition-colors">
      {/* Clean 3-Zone Top Header */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand Logo & Title */}
          <button
            onClick={() => setActiveView('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <img
              src={isSafeUrl(settings.logo) ? settings.logo : '/assets/aistudio/file_000000008f1c8211bb552cf4723f1ea2_c9979488.png'}
              alt={settings.name}
              className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700"
            />
            <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white">
              {settings.name}
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <button onClick={() => setActiveView('home')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'home' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              হোম
            </button>
            <button onClick={() => setActiveView('courses')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'courses' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              কোর্সসমূহ
            </button>
            <button onClick={() => setActiveView('books')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'books' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              বই ও লাইব্রেরি
            </button>
            <button
              onClick={() => setActiveView('reader-app')}
              className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 hover:underline underline-offset-8 transition whitespace-nowrap shrink-0 font-bold"
            >
              <BookOpenCheck className="w-4 h-4" /> একাডেমিক পড়ার বাহিরে
            </button>
            <button onClick={() => setActiveView('offline')} className={`hover:text-sky-600 dark:hover:text-sky-400 transition whitespace-nowrap shrink-0 ${activeView === 'offline' ? 'text-sky-600 dark:text-sky-400 underline underline-offset-8' : ''}`}>
              অফলাইন ব্রাঞ্চ
            </button>
            {isAdmin && (
              <button onClick={() => navigateProtected('admin')} className={`text-rose-600 dark:text-rose-400 hover:underline underline-offset-8 transition whitespace-nowrap shrink-0 font-bold ${activeView === 'admin' ? 'underline' : ''}`}>
                অ্যাডমিন প্যানেল
              </button>
            )}
          </nav>

          {/* Zone 3: Primary Action & Utility */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setDarkMode(!darkMode)}
              aria-label="থিম পরিবর্তন করুন"
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigateProtected(isAdmin ? 'admin' : 'dashboard')}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-2 whitespace-nowrap"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span>{currentUser.name.split(' ')[0]}</span>
                </button>
                <button
                  onClick={handleLogout}
                  aria-label="লগআউট"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 flex items-center justify-center hover:bg-rose-500/10 transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => { setAuthModalMode('login'); setAuthModalOpen(true); }}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 hover:opacity-90 text-white text-xs font-bold whitespace-nowrap min-h-[40px]"
              >
                লগইন / সাইন আপ
              </button>
            )}

            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="মেনু খুলুন"
              className="lg:hidden min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Toast Message */}
      {toast && (
        <div className="fixed top-20 right-4 z-50 bg-slate-900 dark:bg-sky-600 text-white px-5 py-3 rounded-xl shadow-2xl flex items-center gap-2 text-xs font-bold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12" role="main">
        {/* ================= HOME VIEW ================= */}
        {activeView === 'home' && (
          <div className="space-y-14">
            {/* Hero Banner featuring Uploaded Cover */}
            <section className="rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center space-y-6">
                <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                  অনলাইন ও অফলাইন কোচিং প্ল্যাটফর্ম · {settings.tagline}
                </p>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15]">
                  {settings.name}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  এসএসসি, এইচএসসি, দাখিল, আলিম, একাডেমিক বই, মডেল টেস্ট এবং একাডেমিক পড়ার বাইরের ডিজিটাল ই-বুক লাইব্রেরি — সবকিছু এক প্ল্যাটফর্মে।
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    onClick={() => setActiveView('courses')}
                    className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold inline-flex items-center gap-2 transition"
                  >
                    <span>কোর্সসমূহ দেখুন</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setActiveView('reader-app')}
                    className="px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-extrabold inline-flex items-center gap-2 transition"
                  >
                    <BookOpenCheck className="w-4 h-4" />
                    <span>একাডেমিক পড়ার বাহিরে</span>
                  </button>
                  <PWAInstallButton compact />
                </div>
              </div>
              <div className="lg:col-span-6 min-h-[260px] lg:min-h-[420px] relative bg-slate-100 dark:bg-slate-950">
                <img
                  src={isSafeUrl(settings.heroCover) ? settings.heroCover : '/assets/aistudio/file_00000000e1fc8211bd15289d39549a91_e70c6c8b.png'}
                  alt={settings.name}
                  className="w-full h-full object-cover"
                />
              </div>
            </section>

            {/* Real Database Stats Strip */}
            <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'নিবন্ধিত শিক্ষার্থী', value: publicData.stats.totalStudents, icon: Users },
                { label: 'দক্ষ শিক্ষকমণ্ডলী', value: publicData.stats.totalTeachers, icon: GraduationCap },
                { label: 'প্রকাশিত কোর্স', value: publicData.stats.totalCourses, icon: Video },
                { label: 'মোট বই ও ই-বুক', value: publicData.stats.totalBooks, icon: BookOpen },
              ].map((stat, i) => (
                <div key={i} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <stat.icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold tabular-nums">{stat.value}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                  </div>
                </div>
              ))}
            </section>

            {/* Search & Quick Section Directory */}
            <section className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h2 className="text-2xl font-extrabold">কোর্স, বই ও বিষয় খুঁজুন</h2>
                <div className="relative w-full sm:w-80">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="কোর্স, বই বা বিষয়..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { label: 'কোর্স মার্কেটপ্লেস', view: 'courses', icon: Video },
                  { label: 'একাডেমিক বই', view: 'books', icon: BookOpen },
                  { label: 'একাডেমিক পড়ার বাহিরে', view: 'reader-app', icon: BookOpenCheck },
                  { label: 'ফ্রি রিসোর্স', view: 'resources', icon: Download },
                  { label: 'আমাদের শিক্ষকবৃন্দ', view: 'teachers', icon: GraduationCap },
                  { label: 'আমাদের শিক্ষার্থীরা', view: 'students', icon: Users },
                ].map((item) => (
                  <button
                    key={item.view}
                    onClick={() => setActiveView(item.view as MainView)}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 text-left space-y-2 transition"
                  >
                    <item.icon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                    <p className="font-bold text-xs sm:text-sm">{item.label}</p>
                  </button>
                ))}
              </div>
            </section>

            {/* Dedicated 'একাডেমিক পড়ার বাহিরে' Spotlight Banner */}
            <section className="rounded-3xl border border-amber-500/30 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/50 text-white p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-bold text-amber-400">স্বতন্ত্র ডিজিটাল রিডার অ্যাপ</p>
                <h2 className="text-2xl sm:text-3xl font-extrabold">একাডেমিক পড়ার বাহিরে</h2>
                <p className="text-sm text-slate-300">
                  হার্ডকভার বই, ই-বুক বই, পিডিএফ বই এবং মোবাইলে পড়ার মতো নন-ফিকশন, ফিকশন, ইসলামিক ও আত্মউন্নয়নমূলক সাহিত্য।
                </p>
              </div>
              <button
                onClick={() => setActiveView('reader-app')}
                className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 font-extrabold text-sm whitespace-nowrap shrink-0 hover:scale-[1.02] transition flex items-center gap-2"
              >
                <BookOpenCheck className="w-5 h-5" />
                <span>বইয়ের অ্যাপে প্রবেশ করুন</span>
              </button>
            </section>

            {/* Offline Branches & Contact Info Section */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold">অফলাইন কোচিং ও যোগাযোগ</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">অনলাইনের পাশাপাশি সরাসরি ক্লাসরুমের মাধ্যমে পাঠদান</p>
                </div>
                <button onClick={() => setActiveView('offline')} className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline">
                  সকল ব্রাঞ্চ ও ব্যাচ দেখুন →
                </button>
              </div>

              {publicData.offlineBranches.length === 0 && !settings.mainAddress && !settings.hotline ? (
                <div className="p-6 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                  <Building className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold">অফলাইন ব্রাঞ্চ ও যোগাযোগের তথ্য এখনো যুক্ত করা হয়নি</p>
                  <p className="text-xs text-slate-500">
                    {isAdmin
                      ? 'অ্যাডমিন প্যানেলের "অফলাইন ব্রাঞ্চ" বা "অ্যাকাডেমি সেটিংস" থেকে আপনার আসল ঠিকানা ও মোবাইল নম্বর যুক্ত করুন।'
                      : 'অ্যাডমিন শীঘ্রই অফলাইন শাখার ঠিকানা ও যোগাযোগের নম্বর প্রকাশ করবেন।'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {publicData.offlineBranches.map((branch) => (
                    <div key={branch.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <h3 className="font-bold text-base">{branch.name}</h3>
                      <p className="text-xs text-slate-500 flex items-start gap-1.5"><MapPin className="w-4 h-4 shrink-0 text-sky-500" /> {branch.address}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5"><Phone className="w-4 h-4 shrink-0 text-sky-500" /> {branch.phone}</p>
                      {branch.rooms && <p className="text-xs text-slate-500 flex items-center gap-1.5"><Layers className="w-4 h-4 shrink-0 text-sky-500" /> {branch.rooms}</p>}
                    </div>
                  ))}
                  {(settings.mainAddress || settings.hotline || settings.supportEmail) && publicData.offlineBranches.length === 0 && (
                    <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 md:col-span-3">
                      {settings.mainAddress && <p className="text-sm flex items-center gap-2"><MapPin className="w-4 h-4 text-sky-500" /> {settings.mainAddress}</p>}
                      {settings.hotline && <p className="text-sm flex items-center gap-2"><Phone className="w-4 h-4 text-sky-500" /> {settings.hotline}</p>}
                      {settings.supportEmail && <p className="text-sm flex items-center gap-2"><Mail className="w-4 h-4 text-sky-500" /> {settings.supportEmail}</p>}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Latest Articles & FAQ */}
            {publicData.posts.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-2xl font-extrabold">সাম্প্রতিক শিক্ষামূলক প্রবন্ধ ও গাইডলাইন</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {publicData.posts.map((post) => (
                    <article key={post.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                      <p className="text-xs text-slate-500">{post.category} · {post.author} · {post.date}</p>
                      <h3 className="font-bold text-base">{post.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">{post.content}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4">
              <h2 className="text-xl font-extrabold flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-sky-500" /> সাধারণ জিজ্ঞাসা (FAQ)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1">
                  <h4 className="font-bold text-sm">কিভাবে নতুন শিক্ষার্থী অ্যাকাউন্ট খুলব?</h4>
                  <p className="text-slate-600 dark:text-slate-400">উপরের "লগইন / সাইন আপ" বাটনে ক্লিক করে Google, মোবাইল OTP অথবা পূর্ণ তথ্য দিয়ে রেজিস্ট্রেশন করতে পারবেন।</p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 space-y-1">
                  <h4 className="font-bold text-sm">'একাডেমিক পড়ার বাহিরে' সেকশনে কী কী পাওয়া যাবে?</h4>
                  <p className="text-slate-600 dark:text-slate-400">একাডেমিক বইয়ের পাশাপাশি নন-ফিকশন, ফিকশন, ইসলামিক ও আত্মউন্নয়নমূলক ই-বুক ও পিডিএফ সরাসরি পড়া ও ডাউনলোড করা যাবে।</p>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= COURSES VIEW ================= */}
        {activeView === 'courses' && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold">অনলাইন ও একাডেমিক কোর্সসমূহ</h2>
                <p className="text-xs text-slate-500 mt-1">SSC, HSC, Dakhil, Alim ও স্কিল ডেভেলপমেন্ট প্রোগ্রাম</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {['All', 'SSC', 'HSC', 'Dakhil', 'Alim', 'Skill'].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold ${selectedCategory === cat ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'}`}
                  >
                    {cat === 'All' ? 'সবগুলো' : cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredCourses.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Video className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">এখনো কোনো কোর্স প্রকাশিত হয়নি</p>
                <p className="text-xs text-slate-500">অ্যাডমিন নতুন কোর্স প্রকাশ করলে এখানে দেখা যাবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredCourses.map((course) => (
                  <div key={course.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                        {course.thumbnail && isSafeUrl(course.thumbnail) ? (
                          <img src={course.thumbnail} alt={course.title} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Video className="w-10 h-10" />
                          </div>
                        )}
                      </div>
                      <div className="p-5 space-y-2">
                        <p className="text-xs text-slate-500">{course.category} · {course.lessonsCount} লেসন · {course.duration}</p>
                        <h3 className="font-bold text-base">{course.title}</h3>
                        <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">শিক্ষক: {course.instructor}</p>
                        <p className="text-xs text-slate-500 line-clamp-2">{course.description}</p>
                      </div>
                    </div>
                    <div className="p-5 pt-0 flex items-center justify-between gap-2">
                      <span className="font-extrabold text-lg tabular-nums">{course.price === 0 ? 'ফ্রি' : `৳${course.price}`}</span>
                      <div className="flex gap-2">
                        <button onClick={() => setDetailCourse(course)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">বিস্তারিত</button>
                        <button onClick={() => startCheckout({ id: course.id, title: course.title, price: course.price, type: 'course' })} className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold">এনরোল করুন</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= BOOKS & LIBRARY VIEW ================= */}
        {activeView === 'books' && (
          <div className="space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold">বই ও পিডিএফ লাইব্রেরি</h2>
                <p className="text-xs text-slate-500 mt-1">একাডেমিক বইয়ের পাশাপাশি আলাদা ই-বুক রিডার অ্যাপ ব্যবহার করুন</p>
              </div>
              <button
                onClick={() => setActiveView('reader-app')}
                className="px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 font-extrabold text-xs sm:text-sm inline-flex items-center gap-2 shadow-md self-start"
              >
                <BookOpenCheck className="w-4 h-4" />
                <span>একাডেমিক পড়ার বাহিরে (ই-বুক অ্যাপ)</span>
              </button>
            </div>

            {filteredAcademicBooks.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">এখনো কোনো একাডেমিক বই প্রকাশিত হয়নি</p>
                <p className="text-xs text-slate-500">গল্প, ইসলামিক ও আত্মউন্নয়নমূলক বই পড়তে উপরের 'একাডেমিক পড়ার বাহিরে' বাটনে ক্লিক করুন।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredAcademicBooks.map((book) => (
                  <div key={book.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex gap-4">
                    <div className="w-24 h-32 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-950 shrink-0">
                      {book.cover && isSafeUrl(book.cover) ? (
                        <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center"><BookOpen className="w-6 h-6 text-slate-400" /></div>
                      )}
                    </div>
                    <div className="flex flex-col justify-between flex-1">
                      <div>
                        <p className="text-[11px] text-slate-500">{book.class} · {book.subject}</p>
                        <h3 className="font-bold text-sm mt-1">{book.title}</h3>
                        <p className="text-xs text-sky-600 dark:text-sky-400 mt-0.5">{book.author}</p>
                      </div>
                      <div className="flex items-center justify-between pt-3 gap-2">
                        <span className="font-extrabold text-sm tabular-nums">{book.isFree ? 'ফ্রি' : `৳${book.price}`}</span>
                        {(book.isFree || currentUser?.purchasedBooks?.includes(book.id)) && book.pdfData && isSafeUrl(book.pdfData) ? (
                          <a
                            href={book.pdfData}
                            download={`${book.title}.pdf`}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Download className="w-3.5 h-3.5" /> PDF পড়ুন
                          </a>
                        ) : (
                          <button
                            onClick={() => startCheckout({ id: book.id, title: book.title, price: book.price, type: 'book' })}
                            className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold"
                          >
                            {book.isFree ? 'সংগ্রহ করুন' : 'অর্ডার করুন'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= OUR TEACHERS ================= */}
        {activeView === 'teachers' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">আমাদের শিক্ষকমণ্ডলী</h2>
              <p className="text-xs text-slate-500 mt-1">অ্যাডমিন কর্তৃক অনুমোদিত অভিজ্ঞ শিক্ষকবৃন্দ</p>
            </div>
            {publicData.teachers.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <GraduationCap className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো অনুমোদিত শিক্ষক এখনো যুক্ত হননি</p>
                <p className="text-xs text-slate-500">অ্যাডমিন যেকোনো অ্যাকাউন্টকে Teacher রোল দিলে তা স্বয়ংক্রিয়ভাবে এখানে প্রদর্শিত হবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {publicData.teachers.map((t) => (
                  <div key={t.id} onClick={() => setDetailTeacher(t)} className="cursor-pointer p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                        {t.avatar && isSafeUrl(t.avatar) ? <img src={t.avatar} alt={t.name} className="w-full h-full object-cover" /> : <GraduationCap className="w-7 h-7 text-slate-400" />}
                      </div>
                      <div>
                        <h3 className="font-bold text-base">{t.name}</h3>
                        <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">{t.designation}</p>
                        <p className="text-xs text-slate-500">{t.institution}</p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{t.bio || 'অভিজ্ঞ শিক্ষক, Excellence Teaching Home'}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= OUR STUDENTS COMMUNITY ================= */}
        {activeView === 'students' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">আমাদের শিক্ষার্থীরা</h2>
              <p className="text-xs text-slate-500 mt-1">শিক্ষার্থীদের পরিচিতি, প্রিয় দক্ষতা, অর্জন ও ভবিষ্যৎ স্বপ্ন</p>
            </div>
            {publicData.students.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Users className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো শিক্ষার্থী প্রোফাইল এখনো পাবলিক করা হয়নি</p>
                <p className="text-xs text-slate-500">শিক্ষার্থীরা রেজিস্ট্রেশন করে প্রোফাইল আপডেট করলে এখানে তাদের অর্জন ও স্বপ্ন দেখা যাবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {publicData.students.map((s) => (
                  <div key={s.id} onClick={() => setDetailStudent(s)} className="cursor-pointer p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 transition space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                        {s.avatar && isSafeUrl(s.avatar) ? <img src={s.avatar} alt={s.name} className="w-full h-full object-cover" /> : <UserIcon className="w-6 h-6 text-slate-400" />}
                      </div>
                      <div>
                        <h3 className="font-bold text-base">{s.name}</h3>
                        <p className="text-xs text-slate-500">{s.classLevel} · {s.department}</p>
                        {s.institution && <p className="text-xs text-sky-600 dark:text-sky-400">{s.institution}</p>}
                      </div>
                    </div>
                    {s.dreams && <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">স্বপ্ন: {s.dreams}</p>}
                    {s.bestSubjects.length > 0 && (
                      <p className="text-xs text-slate-500">পারদর্শী বিষয়: {s.bestSubjects.join(', ')}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= FREE EDUCATIONAL RESOURCES ================= */}
        {activeView === 'resources' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">ফ্রি শিক্ষামূলক রিসোর্স</h2>
              <p className="text-xs text-slate-500 mt-1">ক্লাস নোট, সাজেশন শিট ও মডেল প্রশ্ন</p>
            </div>
            {publicData.resources.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো ফ্রি রিসোর্স এখনো যুক্ত হয়নি</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {publicData.resources.map((r) => (
                  <div key={r.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">{r.category} · {r.class} · {r.date}</p>
                      <h3 className="font-bold text-base mt-1">{r.title}</h3>
                      {r.content && <p className="text-xs text-slate-500 mt-2 line-clamp-3">{r.content}</p>}
                    </div>
                    {r.fileData && isSafeUrl(r.fileData) ? (
                      <a href={r.fileData} download={`${r.title}.pdf`} className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-2">
                        <Download className="w-4 h-4" /> ডাউনলোড করুন
                      </a>
                    ) : (
                      <button onClick={() => notify('নোটটি সংরক্ষিত হয়েছে!')} className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">
                        বিস্তারিত দেখুন
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= OFFLINE BRANCHES & BATCHES ================= */}
        {activeView === 'offline' && (
          <div className="space-y-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">অফলাইন ব্রাঞ্চ ও ক্লাস ব্যাচ</h2>
              <p className="text-xs text-slate-500 mt-1">আমাদের ফিজিক্যাল কোচিং শাখা, ক্লাসরুম ও ব্যাচ রুটিন</p>
            </div>
            {publicData.offlineBranches.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Building className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">অফলাইন ব্রাঞ্চের ঠিকানা এখনো যুক্ত করা হয়নি</p>
                <p className="text-xs text-slate-500">অ্যাডমিন প্যানেল থেকে অফলাইন শাখার ঠিকানা ও যোগাযোগের নম্বর যোগ করলে এখানে দেখা যাবে।</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {publicData.offlineBranches.map((b) => (
                  <div key={b.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                    <Building className="w-6 h-6 text-sky-500" />
                    <h3 className="font-bold text-lg">{b.name}</h3>
                    <p className="text-xs text-slate-500 flex items-start gap-1.5"><MapPin className="w-4 h-4 shrink-0" /> {b.address}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1.5"><Phone className="w-4 h-4 shrink-0" /> {b.phone}</p>
                    {b.rooms && <p className="text-xs text-slate-500">{b.rooms}</p>}
                  </div>
                ))}
              </div>
            )}

            {publicData.offlineBatches.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-xl font-bold">ভর্তি চলমান অফলাইন ব্যাচসমূহ</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {publicData.offlineBatches.map((batch) => (
                    <div key={batch.id} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center gap-4">
                      <div>
                        <h4 className="font-bold">{batch.name}</h4>
                        <p className="text-xs text-slate-500">{batch.branch} · {batch.schedule}</p>
                      </div>
                      <button onClick={() => startCheckout({ id: batch.id, title: batch.name, price: batch.monthlyFee, type: 'batch' })} className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold whitespace-nowrap">
                        সিট বুক করুন (৳{batch.monthlyFee})
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= EXAMS VIEW ================= */}
        {activeView === 'exams' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold">অনলাইন পরীক্ষা ও মডেল টেস্ট</h2>
              <p className="text-xs text-slate-500 mt-1">তাৎক্ষণিক মূল্যায়নসহ MCQ মডেল টেস্ট</p>
            </div>
            {publicData.exams.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-2">
                <Award className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="font-bold">কোনো চলমান পরীক্ষা নেই</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {publicData.exams.map((ex) => (
                  <div key={ex.id} className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
                    <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">{ex.subject} · {ex.durationMinutes} মিনিট</p>
                    <h3 className="font-bold text-lg">{ex.title}</h3>
                    <button
                      onClick={() => {
                        if (!currentUser) {
                          setAuthModalMode('login');
                          setAuthModalOpen(true);
                          return;
                        }
                        setActiveExam(ex);
                        setExamAnswers({});
                        setExamResult(null);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
                    >
                      পরীক্ষা শুরু করুন
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= STUDENT / TEACHER DASHBOARD ================= */}
        {activeView === 'dashboard' && currentUser && (
          <StudentDashboard
            user={currentUser}
            authToken={authToken}
            courses={publicData.courses}
            academicBooks={publicData.academicBooks}
            offlineBatches={publicData.offlineBatches}
            academySettings={settings}
            onUserUpdated={setCurrentUser}
            onRefreshPublic={fetchPublicState}
            onNotify={notify}
          />
        )}

        {/* ================= STRICT ADMIN DASHBOARD ================= */}
        {activeView === 'admin' && isAdmin && (
          <AdminDashboard
            currentUser={currentUser}
            authToken={authToken}
            onRefreshPublic={fetchPublicState}
            onOpenReaderApp={() => setActiveView('reader-app')}
            onNotify={notify}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-16 py-10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8 text-xs text-slate-600 dark:text-slate-400">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <img
                src={isSafeUrl(settings.logo) ? settings.logo : '/assets/aistudio/file_000000008f1c8211bb552cf4723f1ea2_c9979488.png'}
                alt={settings.name}
                className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 border border-slate-200"
              />
              <span className="font-bold text-sm text-slate-900 dark:text-white">{settings.name}</span>
            </div>
            <p className="leading-relaxed">{settings.aboutText}</p>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-white text-sm">বিভাগসমূহ</h4>
            <ul className="space-y-1.5">
              <li><button onClick={() => setActiveView('courses')} className="hover:text-sky-500">কোর্সসমূহ</button></li>
              <li><button onClick={() => setActiveView('books')} className="hover:text-sky-500">একাডেমিক বই</button></li>
              <li><button onClick={() => setActiveView('reader-app')} className="hover:text-amber-500 font-bold">একাডেমিক পড়ার বাহিরে</button></li>
              <li><button onClick={() => setActiveView('resources')} className="hover:text-sky-500">ফ্রি রিসোর্স</button></li>
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-slate-900 dark:text-white text-sm">যোগাযোগ ও শাখা</h4>
            <ul className="space-y-1.5">
              <li>{settings.mainAddress || 'অফলাইন ঠিকানা অ্যাডমিন প্যানেল থেকে যুক্ত করুন'}</li>
              {settings.hotline && <li>হটলাইন: {settings.hotline}</li>}
              {settings.supportEmail && <li>ইমেইল: {settings.supportEmail}</li>}
            </ul>
          </div>
          <div className="space-y-3">
            <h4 className="font-bold text-slate-900 dark:text-white text-sm">মোবাইল অ্যাপ (PWA)</h4>
            <PWAInstallButton />
          </div>
        </div>
        <div className="max-w-7xl mx-auto border-t border-slate-100 dark:border-slate-800 mt-8 pt-6 text-center text-xs text-slate-500">
          © 2026 {settings.name}. All rights reserved.
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (15% cap compliant) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
        {[
          { id: 'home', label: 'হোম', icon: Home },
          { id: 'courses', label: 'কোর্স', icon: Video },
          { id: 'books', label: 'বই', icon: BookOpen },
          { id: 'reader-app', label: 'বই অ্যাপ', icon: BookOpenCheck },
          { id: isAdmin ? 'admin' : 'dashboard', label: isAdmin ? 'অ্যাডমিন' : 'প্রোফাইল', icon: UserIcon },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => navigateProtected(item.id as MainView)}
            className={`flex flex-col items-center justify-center h-full gap-0.5 text-[10px] font-bold ${
              activeView === item.id ? 'text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <item.icon className="w-5 h-5" />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex justify-end lg:hidden">
          <div className="w-72 bg-white dark:bg-slate-900 h-full p-6 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <span className="font-bold text-sm">মেনু</span>
                <button onClick={() => setMobileMenuOpen(false)} className="p-2 rounded-lg"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex flex-col gap-2 text-sm font-semibold">
                <button onClick={() => navigateProtected('teachers')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">আমাদের শিক্ষকবৃন্দ</button>
                <button onClick={() => navigateProtected('students')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">আমাদের শিক্ষার্থীরা</button>
                <button onClick={() => navigateProtected('resources')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">ফ্রি রিসোর্স</button>
                <button onClick={() => navigateProtected('exams')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">পরীক্ষা ও মডেল টেস্ট</button>
                <button onClick={() => navigateProtected('offline')} className="text-left py-2.5 px-3 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">অফলাইন কোচিং</button>
                {isAdmin && (
                  <button onClick={() => navigateProtected('admin')} className="text-left py-2.5 px-3 rounded-xl bg-rose-500/10 text-rose-500 font-bold">অ্যাডমিন প্যানেল</button>
                )}
              </div>
            </div>
            <PWAInstallButton />
          </div>
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        logoUrl={settings.logo}
        academyName={settings.name}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />

      {/* Checkout Modal */}
      {checkoutItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={submitCheckout} className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg">নিরাপদ পেমেন্ট ও এনরোলমেন্ট</h3>
              <button type="button" onClick={() => setCheckoutItem(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
              <span className="font-semibold truncate pr-2">{checkoutItem.title}</span>
              <span className="font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">{checkoutItem.price === 0 ? 'ফ্রি' : `৳${checkoutItem.price}`}</span>
            </div>
            {checkoutItem.price > 0 && (
              <>
                <div className="grid grid-cols-4 gap-2">
                  {(['bKash', 'Nagad', 'Rocket', 'Bank'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`py-2 rounded-xl text-xs font-bold border ${payMethod === m ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'border-slate-200 dark:border-slate-800'}`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500">
                  {payMethod === 'bKash' && settings.paymentBkash ? `bKash নম্বর: ${settings.paymentBkash}` : ''}
                  {payMethod === 'Nagad' && settings.paymentNagad ? `Nagad নম্বর: ${settings.paymentNagad}` : ''}
                  {payMethod === 'Rocket' && settings.paymentRocket ? `Rocket নম্বর: ${settings.paymentRocket}` : ''}
                  {payMethod === 'Bank' && settings.paymentBank ? `ব্যাংক তথ্য: ${settings.paymentBank}` : ''}
                  {(!settings.paymentBkash && !settings.paymentNagad && !settings.paymentRocket && !settings.paymentBank) && 'পেমেন্ট করে নিচে Transaction ID (TrxID) লিখুন।'}
                </p>
                <input
                  type="text"
                  required
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="Transaction ID (TrxID)"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono uppercase"
                />
              </>
            )}
            <button type="submit" className="w-full py-3 rounded-xl bg-sky-600 text-white font-bold text-sm">
              {checkoutItem.price === 0 ? 'ফ্রি এনরোল নিশ্চিত করুন' : 'পেমেন্ট তথ্য জমা দিন'}
            </button>
          </form>
        </div>
      )}

      {/* Course Details Modal */}
      {detailCourse && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs text-sky-500 font-semibold">{detailCourse.category} · {detailCourse.duration}</p>
                <h3 className="text-xl font-extrabold mt-1">{detailCourse.title}</h3>
                <p className="text-xs text-slate-500">শিক্ষক: {detailCourse.instructor}</p>
              </div>
              <button onClick={() => setDetailCourse(null)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{detailCourse.description}</p>
            <button
              onClick={() => { const c = detailCourse; setDetailCourse(null); startCheckout({ id: c.id, title: c.title, price: c.price, type: 'course' }); }}
              className="w-full py-3 rounded-xl bg-sky-600 text-white font-bold text-sm"
            >
              এনরোল করুন ({detailCourse.price === 0 ? 'ফ্রি' : `৳${detailCourse.price}`})
            </button>
          </div>
        </div>
      )}

      {/* Teacher Bio Modal */}
      {detailTeacher && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex justify-between items-start">
              <h3 className="text-xl font-extrabold">{detailTeacher.name}</h3>
              <button onClick={() => setDetailTeacher(null)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-sky-500 font-semibold">{detailTeacher.designation} · {detailTeacher.institution}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{detailTeacher.bio}</p>
            {detailTeacher.subjects.length > 0 && <p className="text-xs text-slate-500">বিষয়সমূহ: {detailTeacher.subjects.join(', ')}</p>}
          </div>
        </div>
      )}

      {/* Student Public Portfolio Modal */}
      {detailStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="text-xl font-extrabold">{detailStudent.name}</h3>
                <p className="text-xs text-slate-500">{detailStudent.classLevel} · {detailStudent.department} {detailStudent.institution ? `· ${detailStudent.institution}` : ''}</p>
              </div>
              <button onClick={() => setDetailStudent(null)}><X className="w-5 h-5" /></button>
            </div>
            {detailStudent.dreams && <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">স্বপ্ন ও লক্ষ্য: {detailStudent.dreams}</p>}
            {detailStudent.bio && <p className="text-sm text-slate-600 dark:text-slate-300">{detailStudent.bio}</p>}
            {detailStudent.bestSubjects.length > 0 && <p className="text-xs text-slate-500">পারদর্শী বিষয়: {detailStudent.bestSubjects.join(', ')}</p>}
            {detailStudent.skills.length > 0 && <p className="text-xs text-slate-500">দক্ষতা: {detailStudent.skills.join(', ')}</p>}
            {detailStudent.achievements.length > 0 && <p className="text-xs text-slate-500">অর্জন: {detailStudent.achievements.join(', ')}</p>}
          </div>
        </div>
      )}

      {/* Exam Runner Modal */}
      {activeExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-5 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-lg">{activeExam.title}</h3>
              <button onClick={() => setActiveExam(null)}><X className="w-5 h-5" /></button>
            </div>
            {examResult ? (
              <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-2">
                <Award className="w-10 h-10 text-emerald-500 mx-auto" />
                <p className="text-lg font-extrabold">আপনার ফলাফল: {examResult.score} / {examResult.totalMarks}</p>
                <p className="text-xs text-slate-500">সঠিক উত্তর: {examResult.correct} / {examResult.totalQuestions}</p>
              </div>
            ) : activeExam.questions.length === 0 ? (
              <p className="text-sm text-slate-500">এই পরীক্ষায় এখনো প্রশ্ন যুক্ত করা হয়নি।</p>
            ) : (
              <div className="space-y-4">
                {activeExam.questions.map((q, idx) => (
                  <div key={q.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="font-bold text-sm">{idx + 1}. {q.question}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => (
                        <button
                          key={oIdx}
                          onClick={() => setExamAnswers({ ...examAnswers, [q.id]: oIdx })}
                          className={`p-2.5 rounded-xl border text-left text-xs font-semibold ${
                            examAnswers[q.id] === oIdx ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400' : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button onClick={submitExam} className="w-full py-3 rounded-xl bg-sky-600 text-white font-bold text-sm">
                  উত্তর জমা দিন
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
