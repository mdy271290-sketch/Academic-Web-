import React, { useState, useEffect } from 'react';
import {
  User as UserIcon, BookOpen, Video, Award, CreditCard, Bell, Upload,
  Building, CheckCircle2, Plus, FileText, Sparkles, Shield
} from 'lucide-react';
import {
  User, Course, AcademicBook, OfflineBatch, Payment, AcademySettings
} from '../types';
import { isSafeUrl, readFileAsDataUrl } from '../utils/coverGenerator';

interface StudentDashboardProps {
  user: User;
  authToken: string;
  courses: Course[];
  academicBooks: AcademicBook[];
  offlineBatches: OfflineBatch[];
  academySettings: AcademySettings;
  onUserUpdated: (user: User) => void;
  onRefreshPublic: () => void;
  onNotify: (msg: string) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  user,
  authToken,
  courses,
  academicBooks,
  offlineBatches,
  onUserUpdated,
  onRefreshPublic,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'profile' | 'courses' | 'books' | 'offline' | 'results' | 'payments' | 'teacher'>('profile');
  const [form, setForm] = useState<User>(user);
  const [bestSubjectsText, setBestSubjectsText] = useState((user.bestSubjects || []).join(', '));
  const [skillsText, setSkillsText] = useState((user.skills || []).join(', '));
  const [achievementsText, setAchievementsText] = useState((user.achievements || []).join(', '));
  const [myPayments, setMyPayments] = useState<Payment[]>([]);
  const [myResults, setMyResults] = useState<any[]>([]);
  const [myNotifications, setMyNotifications] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [showAvatarBuilder, setShowAvatarBuilder] = useState(false);
  const [avatarParams, setAvatarParams] = useState({
    gender: 'male' as 'male' | 'female',
    style: 'anime' as 'anime' | '3d' | 'classic' | 'chibi',
    hairColor: '#1e293b',
    expression: 'wink',
    accessory: 'glasses',
  });

  // Teacher forms (only when user.role === 'Teacher')
  const [tCourse, setTCourse] = useState({ title: '', category: 'HSC', price: 0, duration: '', lessonsCount: 10, description: '' });
  const [tBook, setTBook] = useState({ title: '', subject: '', class: 'HSC', price: 0, description: '', cover: '', pdfData: '' });
  const [tPost, setTPost] = useState({ title: '', category: 'Study Guide', content: '' });

  useEffect(() => {
    setForm(user);
    setBestSubjectsText((user.bestSubjects || []).join(', '));
    setSkillsText((user.skills || []).join(', '));
    setAchievementsText((user.achievements || []).join(', '));
  }, [user]);

  useEffect(() => {
    fetchMyData();
  }, [authToken]);

  const fetchMyData = async () => {
    try {
      const res = await fetch('/api/me', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (data.success) {
        setMyPayments(data.payments || []);
        setMyResults(data.examResults || []);
        setMyNotifications(data.notifications || []);
      }
    } catch {
      // ignore
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      onNotify('ছবির সাইজ ৩ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setForm((prev) => ({ ...prev, avatar: dataUrl }));
    onNotify('নতুন প্রোফাইল ছবি লোড হয়েছে! সংরক্ষণ করতে নিচের বাটনে ক্লিক করুন।');
  };

  const handleGenerateAndSetCartoonAvatar = () => {
    import('../utils/avatarGenerator').then(({ generateAvatarCartoonDataUrl }) => {
      const generated = generateAvatarCartoonDataUrl(avatarParams);
      setForm((prev) => ({ ...prev, avatar: generated }));
      setShowAvatarBuilder(false);
      onNotify('কার্টুন ক্যারেক্টার প্রোফাইল ছবি তৈরি হয়েছে! সংরক্ষণ করতে নিচের বাটনে ক্লিক করুন।');
    });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        bestSubjects: bestSubjectsText.split(',').map((s) => s.trim()).filter(Boolean),
        skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        achievements: achievementsText.split(',').map((s) => s.trim()).filter(Boolean),
      };
      const res = await fetch('/api/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        onUserUpdated(data.user);
        onRefreshPublic();
        onNotify('প্রোফাইল তথ্য সফলভাবে সংরক্ষণ করা হয়েছে!');
      } else {
        onNotify(data.message || 'প্রোফাইল আপডেট ব্যর্থ হয়েছে।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const createTeacherCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/teacher/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(tCourse),
    });
    const data = await res.json();
    if (data.success) {
      onNotify('কোর্সটি অ্যাডমিন অনুমোদনের জন্য পাঠানো হয়েছে!');
      setTCourse({ title: '', category: 'HSC', price: 0, duration: '', lessonsCount: 10, description: '' });
      onRefreshPublic();
    }
  };

  const createTeacherBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/teacher/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(tBook),
    });
    const data = await res.json();
    if (data.success) {
      onNotify('বই/PDF অ্যাডমিন অনুমোদনের জন্য জমা হয়েছে!');
      setTBook({ title: '', subject: '', class: 'HSC', price: 0, description: '', cover: '', pdfData: '' });
      onRefreshPublic();
    }
  };

  const createTeacherPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/teacher/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(tPost),
    });
    const data = await res.json();
    if (data.success) {
      onNotify('প্রবন্ধ প্রকাশিত হয়েছে!');
      setTPost({ title: '', category: 'Study Guide', content: '' });
      onRefreshPublic();
    }
  };

  const myEnrolledCourses = courses.filter((c) => user.enrolledCourses?.includes(c.id));
  const myPurchasedBooks = academicBooks.filter((b) => user.purchasedBooks?.includes(b.id) || b.isFree);
  const myBatches = offlineBatches.filter((b) => user.enrolledBatches?.includes(b.id));

  return (
    <div className="space-y-8">
      {/* Header Card */}
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
        <div className="w-24 h-24 rounded-3xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
          {form.avatar && isSafeUrl(form.avatar) ? (
            <img src={form.avatar} alt={form.name} className="w-full h-full object-cover" />
          ) : (
            <UserIcon className="w-10 h-10 text-slate-400" />
          )}
        </div>
        <div className="space-y-1.5 text-center sm:text-left flex-1">
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">{user.name}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {user.role === 'Teacher' ? 'অনুমোদিত শিক্ষক' : 'শিক্ষার্থী'} · {user.classLevel} · {user.department}
          </p>
          <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">
            {user.institution || 'শিক্ষাপ্রতিষ্ঠান যুক্ত করুন'} {user.email ? `· ${user.email}` : ''}
          </p>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'profile', label: 'আমার প্রোফাইল ও তথ্য', icon: UserIcon },
          { id: 'courses', label: `আমার কোর্স (${myEnrolledCourses.length})`, icon: Video },
          { id: 'books', label: `আমার বই (${myPurchasedBooks.length})`, icon: BookOpen },
          { id: 'offline', label: `অফলাইন ব্যাচ (${myBatches.length})`, icon: Building },
          { id: 'results', label: `পরীক্ষার ফলাফল (${myResults.length})`, icon: Award },
          { id: 'payments', label: `পেমেন্ট ও নোটিশ`, icon: CreditCard },
          ...(user.role === 'Teacher' ? [{ id: 'teacher', label: 'শিক্ষক ওয়ার্কস্পেস', icon: Sparkles }] : []),
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setSubTab(item.id as any)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap ${
              subTab === item.id
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            <item.icon className="w-4 h-4" />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* PROFILE & BIOGRAPHY EDITOR */}
      {subTab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">ব্যক্তিগত প্রোফাইল সংশোধন</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">নিজের ছবি আপলোড না করতে চাইলে চমৎকার অ্যানিমেশন ক্যারেক্টার তৈরি করুন</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowAvatarBuilder(true)}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>নিজের ক্যারেক্টার তৈরি করুন (কার্টুন অবতার)</span>
              </button>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-2 transition">
                <Upload className="w-4 h-4" />
                <span>নতুন ছবি আপলোড</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পূর্ণ নাম</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পিতার নাম</label>
              <input
                type="text"
                value={form.fatherName || ''}
                onChange={(e) => setForm({ ...form, fatherName: e.target.value })}
                placeholder="পিতার পূর্ণ নাম"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">মাতার নাম</label>
              <input
                type="text"
                value={form.motherName || ''}
                onChange={(e) => setForm({ ...form, motherName: e.target.value })}
                placeholder="মাতার পূর্ণ নাম"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">মোবাইল নম্বর</label>
              <input
                type="tel"
                value={form.mobile || ''}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="01XXXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">জিমেইল / ইমেইল</label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">শিক্ষাপ্রতিষ্ঠান</label>
              <input
                type="text"
                value={form.institution || ''}
                onChange={(e) => setForm({ ...form, institution: e.target.value })}
                placeholder="স্কুল / কলেজ / মাদ্রাসা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">বিভাগ (Department)</label>
              <select
                value={form.department || 'Science'}
                onChange={(e) => setForm({ ...form, department: e.target.value as any })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold"
              >
                <option value="Science">বিজ্ঞান (Science)</option>
                <option value="Arts">মানবিক (Arts)</option>
                <option value="Commerce">ব্যবসায় শিক্ষা (Business Studies)</option>
                <option value="Humanities">হিউম্যানিটিজ / মাদ্রাসা</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">কোন ক্লাসে পড়াশোনা করছেন</label>
              <input
                type="text"
                value={form.classLevel || ''}
                onChange={(e) => setForm({ ...form, classLevel: e.target.value })}
                placeholder="যেমন: SSC 2026 / HSC 2026 / Alim"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">শিক্ষা বোর্ড ও সেশন</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={form.board || ''}
                  onChange={(e) => setForm({ ...form, board: e.target.value })}
                  placeholder="Dhaka"
                  className="w-1/2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <input
                  type="text"
                  value={form.session || ''}
                  onChange={(e) => setForm({ ...form, session: e.target.value })}
                  placeholder="2026"
                  className="w-1/2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ভবিষ্যৎ স্বপ্ন ও লক্ষ্য</label>
              <input
                type="text"
                value={form.dreams || ''}
                onChange={(e) => setForm({ ...form, dreams: e.target.value })}
                placeholder="যেমন: ডাক্তার / ইঞ্জিনিয়ার / শিক্ষক / প্রোগ্রামার"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ঠিকানা (ঐচ্ছিক)</label>
              <input
                type="text"
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="আপনার বর্তমান ঠিকানা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">যেসব বিষয়ে ভালো পারেন (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={bestSubjectsText}
                onChange={(e) => setBestSubjectsText(e.target.value)}
                placeholder="যেমন: গণিত, পদার্থবিজ্ঞান, ইংরেজি, বাংলা"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">প্রিয় দক্ষতা ও প্রতিভা (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                placeholder="যেমন: প্রোগ্রামিং, বিতর্ক, কবিতা লেখা, আবৃত্তি"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">অ্যাকাডেমিক অর্জন ও পুরস্কার (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={achievementsText}
                onChange={(e) => setAchievementsText(e.target.value)}
                placeholder="যেমন: SSC GPA 5.00, গণিত অলিম্পিয়াড"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">নিজের সম্পর্কে সংক্ষিপ্ত পরিচিতি (Bio)</label>
              <textarea
                rows={3}
                value={form.bio || ''}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                placeholder="আপনার শিক্ষাজীবন, শখ ও আগ্রহ সম্পর্কে লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          {/* Privacy Settings */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <h4 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <Shield className="w-4 h-4 text-sky-500" /> প্রাইভেসি সেটিংস (কোন তথ্য পাবলিক থাকবে তা বেছে নিন)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showProfilePublicly ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showProfilePublicly: e.target.checked } })}
                />
                <span>'আমাদের শিক্ষার্থীরা' পাতায় প্রোফাইল দেখান</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showAvatarPublicly ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showAvatarPublicly: e.target.checked } })}
                />
                <span>পাবলিক প্রোফাইলে ছবি দেখান (অভিভাবকের সম্মতিসহ)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showInstitution ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showInstitution: e.target.checked } })}
                />
                <span>শিক্ষাপ্রতিষ্ঠানের নাম প্রদর্শন করুন</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.privacy?.showAchievements ?? true}
                  onChange={(e) => setForm({ ...form, privacy: { ...form.privacy, showAchievements: e.target.checked } })}
                />
                <span>অর্জন ও স্বপ্ন প্রদর্শন করুন</span>
              </label>
            </div>
            <p className="text-[11px] text-slate-500">আপনার মোবাইল নম্বর, ইমেইল এবং বাসার ঠিকানা কখনোই পাবলিকলি প্রকাশ করা হয় না।</p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{saving ? 'সংরক্ষণ হচ্ছে...' : 'প্রোফাইল সংরক্ষণ করুন'}</span>
          </button>
        </form>
      )}

      {/* MY COURSES */}
      {subTab === 'courses' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার এনরোল করা কোর্সসমূহ</h3>
          {myEnrolledCourses.length === 0 ? (
            <p className="text-sm text-slate-500">আপনি এখনো কোনো কোর্সে এনরোল করেননি।</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myEnrolledCourses.map((c) => (
                <div key={c.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-xs text-sky-500 font-semibold">{c.category} · {c.duration}</p>
                  <h4 className="font-bold text-base">{c.title}</h4>
                  <p className="text-xs text-slate-500">শিক্ষক: {c.instructor}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY BOOKS */}
      {subTab === 'books' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার সংগৃহীত একাডেমিক বই</h3>
          {myPurchasedBooks.length === 0 ? (
            <p className="text-sm text-slate-500">কোনো বই সংগৃহীত নেই।</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myPurchasedBooks.map((b) => (
                <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-4">
                  <div>
                    <h4 className="font-bold text-sm">{b.title}</h4>
                    <p className="text-xs text-slate-500">{b.author} · {b.class}</p>
                  </div>
                  {b.pdfData && isSafeUrl(b.pdfData) && (
                    <a href={b.pdfData} download={`${b.title}.pdf`} className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold">
                      PDF
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY OFFLINE BATCHES */}
      {subTab === 'offline' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার অফলাইন ব্যাচ ও ক্লাস রুটিন</h3>
          {myBatches.length === 0 ? (
            <p className="text-sm text-slate-500">আপনি এখনো কোনো অফলাইন ব্যাচে যুক্ত হননি।</p>
          ) : (
            <div className="space-y-3">
              {myBatches.map((b) => (
                <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <h4 className="font-bold">{b.name}</h4>
                  <p className="text-xs text-slate-500">{b.branch} · {b.room} · {b.schedule}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY EXAM RESULTS */}
      {subTab === 'results' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="text-lg font-bold mb-4">আমার পরীক্ষার ফলাফল</h3>
          {myResults.length === 0 ? (
            <p className="text-sm text-slate-500">এখনো কোনো পরীক্ষায় অংশগ্রহণ করা হয়নি।</p>
          ) : (
            <div className="space-y-3">
              {myResults.map((r) => (
                <div key={r.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-sm">{r.examTitle}</h4>
                    <p className="text-xs text-slate-500">{r.subject} · সঠিক উত্তর: {r.correct}/{r.totalQuestions}</p>
                  </div>
                  <span className="font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                    {r.score} / {r.totalMarks}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PAYMENTS & NOTIFICATIONS */}
      {subTab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="text-lg font-bold">পেমেন্ট ও ইনভয়েস ইতিহাস</h3>
            {myPayments.length === 0 ? (
              <p className="text-sm text-slate-500">কোনো লেনদেন নেই।</p>
            ) : (
              myPayments.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs">
                  <div>
                    <p className="font-bold text-sm">{p.itemTitle}</p>
                    <p className="text-slate-500">{p.method} · TrxID: {p.trxId} · {p.date}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-sm tabular-nums">৳{p.amount}</p>
                    <p className={p.status === 'Verified' ? 'text-emerald-500 font-bold' : 'text-amber-500 font-bold'}>{p.status}</p>
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="text-lg font-bold flex items-center gap-2">
              <Bell className="w-4 h-4 text-sky-500" /> বিজ্ঞপ্তিসমূহ
            </h3>
            {myNotifications.length === 0 ? (
              <p className="text-sm text-slate-500">কোনো নতুন নোটিশ নেই।</p>
            ) : (
              myNotifications.map((n) => (
                <div key={n.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <p className="font-bold text-sm">{n.title}</p>
                  <p className="text-xs text-slate-500 mt-1">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TEACHER WORKSPACE */}
      {subTab === 'teacher' && user.role === 'Teacher' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={createTeacherCourse} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2"><Plus className="w-4 h-4 text-sky-500" /> নতুন কোর্স তৈরি</h3>
            <input type="text" required placeholder="কোর্সের শিরোনাম" value={tCourse.title} onChange={(e) => setTCourse({ ...tCourse, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="ক্যাটাগরি (SSC/HSC)" value={tCourse.category} onChange={(e) => setTCourse({ ...tCourse, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (৳)" value={tCourse.price} onChange={(e) => setTCourse({ ...tCourse, price: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <textarea rows={2} placeholder="কোর্সের বিবরণ" value={tCourse.description} onChange={(e) => setTCourse({ ...tCourse, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">জমা দিন</button>
          </form>

          <form onSubmit={createTeacherBook} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2"><BookOpen className="w-4 h-4 text-sky-500" /> একাডেমিক PDF / নোট আপলোড</h3>
            <input type="text" required placeholder="বই বা নোটের নাম" value={tBook.title} onChange={(e) => setTBook({ ...tBook, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="বিষয় ও ক্লাস" value={tBook.subject} onChange={(e) => setTBook({ ...tBook, subject: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (ফ্রি হলে ০)" value={tBook.price} onChange={(e) => setTBook({ ...tBook, price: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-500" />
              <span>{tBook.pdfData ? 'PDF সংযুক্ত হয়েছে' : 'PDF ফাইল আপলোড'}</span>
              <input type="file" accept=".pdf" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setTBook({ ...tBook, pdfData: await readFileAsDataUrl(f) }); }} className="hidden" />
            </label>
            <textarea rows={2} placeholder="বিবরণ" value={tBook.description} onChange={(e) => setTBook({ ...tBook, description: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">অ্যাডমিন অনুমোদনের জন্য পাঠান</button>
          </form>

          <form onSubmit={createTeacherPost} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h3 className="font-bold text-base flex items-center gap-2"><FileText className="w-4 h-4 text-sky-500" /> শিক্ষামূলক প্রবন্ধ লিখুন</h3>
            <input type="text" required placeholder="শিরোনাম" value={tPost.title} onChange={(e) => setTPost({ ...tPost, title: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <textarea rows={4} required placeholder="প্রবন্ধের বিষয়বস্তু..." value={tPost.content} onChange={(e) => setTPost({ ...tPost, content: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">প্রকাশ করুন</button>
          </form>
        </div>
      )}
    </div>
  );
};
