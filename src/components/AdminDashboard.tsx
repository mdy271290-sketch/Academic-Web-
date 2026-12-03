import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Users, BookOpen, Building, CreditCard, Settings,
  FileText, Bell, Activity, Plus, Trash2, Check, X, Upload, BookOpenCheck, GraduationCap, Wand2
} from 'lucide-react';
import {
  User, Course, AcademicBook, OfflineBranch, OfflineBatch, Payment, AcademySettings
} from '../types';
import { generateBookCoverDataUrl, readFileAsDataUrl } from '../utils/coverGenerator';

interface AdminDashboardProps {
  currentUser: User;
  authToken: string;
  onRefreshPublic: () => void;
  onOpenReaderApp: () => void;
  onNotify: (msg: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  authToken,
  onRefreshPublic,
  onOpenReaderApp,
  onNotify,
}) => {
  const [section, setSection] = useState<
    'overview' | 'users' | 'courses' | 'books' | 'resources' | 'offline' | 'exams' | 'payments' | 'settings' | 'logs'
  >('overview');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Forms
  const [newCourse, setNewCourse] = useState({ title: '', category: 'HSC', price: 0, originalPrice: 0, lessonsCount: 20, duration: '3 Months', description: '', thumbnail: '' });
  const [newBook, setNewBook] = useState({ title: '', author: '', publisher: '', subject: '', class: 'HSC', price: 0, description: '', cover: '', pdfData: '' });
  const [newResource, setNewResource] = useState({ title: '', category: 'Class Notes', class: 'HSC', size: 'PDF', content: '', fileData: '' });
  const [newBranch, setNewBranch] = useState({ name: '', address: '', phone: '', rooms: '', notice: '' });
  const [newBatch, setNewBatch] = useState({ name: '', branch: '', room: '', instructor: '', schedule: '', capacity: 40, monthlyFee: 0 });
  const [newExam, setNewExam] = useState({ title: '', subject: '', totalMarks: 10, durationMinutes: 20, qText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctIndex: 0 });
  const [newNotif, setNewNotif] = useState({ title: '', message: '', audience: 'All' });
  const [settingsForm, setSettingsForm] = useState<AcademySettings | null>(null);

  useEffect(() => {
    loadOverview();
  }, [authToken]);

  const loadOverview = async () => {
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (json.success) {
        setData(json);
        setSettingsForm(json.academySettings);
      }
    } finally {
      setLoading(false);
    }
  };

  if (loading || !data || !settingsForm) {
    return (
      <div className="py-16 text-center text-sm text-slate-500">অ্যাডমিন কন্ট্রোল প্যানেল লোড হচ্ছে...</div>
    );
  }

  const changeUserRole = async (userId: string, role: 'Student' | 'Teacher' | 'Admin') => {
    const res = await fetch(`/api/admin/users/${userId}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ role }),
    });
    const json = await res.json();
    if (json.success) {
      onNotify(`রোল পরিবর্তন করে ${role} করা হয়েছে।`);
      loadOverview();
      onRefreshPublic();
    } else {
      onNotify(json.message || 'রোল পরিবর্তন ব্যর্থ হয়েছে।');
    }
  };

  const addCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/teacher/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(newCourse),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('কোর্স প্রকাশিত হয়েছে!');
      setNewCourse({ title: '', category: 'HSC', price: 0, originalPrice: 0, lessonsCount: 20, duration: '3 Months', description: '', thumbnail: '' });
      loadOverview();
      onRefreshPublic();
    }
  };

  const addAcademicBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const cover = newBook.cover || generateBookCoverDataUrl({
      title: newBook.title,
      author: newBook.author || currentUser.name,
      publisher: newBook.publisher || settingsForm.name,
      category: 'Academic',
    });
    const res = await fetch('/api/teacher/books', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ ...newBook, cover }),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('একাডেমিক বই প্রকাশিত হয়েছে!');
      setNewBook({ title: '', author: '', publisher: '', subject: '', class: 'HSC', price: 0, description: '', cover: '', pdfData: '' });
      loadOverview();
      onRefreshPublic();
    }
  };

  const addResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/resources', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(newResource),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('ফ্রি রিসোর্স যুক্ত হয়েছে!');
      setNewResource({ title: '', category: 'Class Notes', class: 'HSC', size: 'PDF', content: '', fileData: '' });
      loadOverview();
      onRefreshPublic();
    }
  };

  const addBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/offline-branches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(newBranch),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('নতুন অফলাইন ব্রাঞ্চ যুক্ত হয়েছে!');
      setNewBranch({ name: '', address: '', phone: '', rooms: '', notice: '' });
      loadOverview();
      onRefreshPublic();
    }
  };

  const addBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/offline-batches', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(newBatch),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('নতুন অফলাইন ব্যাচ যুক্ত হয়েছে!');
      setNewBatch({ name: '', branch: '', room: '', instructor: '', schedule: '', capacity: 40, monthlyFee: 0 });
      loadOverview();
      onRefreshPublic();
    }
  };

  const addExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const questions = newExam.qText
      ? [{
          id: `q-${Date.now()}`,
          question: newExam.qText,
          options: [newExam.opt0, newExam.opt1, newExam.opt2, newExam.opt3],
          correctIndex: Number(newExam.correctIndex),
        }]
      : [];
    const res = await fetch('/api/teacher/exams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({
        title: newExam.title,
        subject: newExam.subject,
        totalMarks: newExam.totalMarks,
        durationMinutes: newExam.durationMinutes,
        questions,
      }),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('নতুন পরীক্ষা যুক্ত হয়েছে!');
      setNewExam({ title: '', subject: '', totalMarks: 10, durationMinutes: 20, qText: '', opt0: '', opt1: '', opt2: '', opt3: '', correctIndex: 0 });
      loadOverview();
      onRefreshPublic();
    }
  };

  const verifyPayment = async (id: string, status: 'Verified' | 'Rejected') => {
    await fetch(`/api/admin/payments/${id}/verify`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ status }),
    });
    onNotify(`পেমেন্ট ${status === 'Verified' ? 'অনুমোদিত' : 'বাতিল'} হয়েছে।`);
    loadOverview();
  };

  const approveCourse = async (id: string, status: 'Published' | 'Rejected') => {
    await fetch(`/api/admin/courses/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ status }),
    });
    loadOverview();
    onRefreshPublic();
  };

  const approveBook = async (id: string, status: 'Published' | 'Rejected') => {
    await fetch(`/api/admin/books/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ status }),
    });
    loadOverview();
    onRefreshPublic();
  };

  const sendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(newNotif),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('নোটিশ পাঠানো হয়েছে!');
      setNewNotif({ title: '', message: '', audience: 'All' });
      loadOverview();
      onRefreshPublic();
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(settingsForm),
    });
    const json = await res.json();
    if (json.success) {
      onNotify('অ্যাকাডেমি সেটিংস ও যোগাযোগের তথ্য সংরক্ষিত হয়েছে!');
      loadOverview();
      onRefreshPublic();
    }
  };

  const handleFileUpdate = async (e: React.ChangeEvent<HTMLInputElement>, field: 'logo' | 'heroCover') => {
    const file = e.target.files?.[0];
    if (!file || !settingsForm) return;
    const dataUrl = await readFileAsDataUrl(file);
    setSettingsForm({ ...settingsForm, [field]: dataUrl });
  };

  const totalRevenue = (data.payments as Payment[])
    .filter((p) => p.status === 'Verified')
    .reduce((acc, p) => acc + (p.amount || 0), 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-sky-500" /> সুপার অ্যাডমিন কন্ট্রোল সেন্টার
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            অনুমোদিত অ্যাডমিন: {currentUser.email} · সকল শিক্ষার্থী, শিক্ষক, বই, ব্রাঞ্চ ও পেমেন্ট নিয়ন্ত্রণ
          </p>
        </div>
        <button
          onClick={onOpenReaderApp}
          className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs inline-flex items-center gap-2 whitespace-nowrap self-start"
        >
          <BookOpenCheck className="w-4 h-4" /> 'একাডেমিক পড়ার বাহিরে' বই যোগ করুন
        </button>
      </div>

      {/* Section Nav */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'overview', label: 'ওভারভিউ' },
          { id: 'users', label: `শিক্ষার্থী ও রোল (${data.users.length})` },
          { id: 'courses', label: `কোর্স (${data.courses.length})` },
          { id: 'books', label: `একাডেমিক বই (${data.academicBooks.length})` },
          { id: 'resources', label: `ফ্রি রিসোর্স (${data.resources.length})` },
          { id: 'offline', label: `অফলাইন ব্রাঞ্চ (${data.offlineBranches.length})` },
          { id: 'exams', label: `পরীক্ষা (${data.exams.length})` },
          { id: 'payments', label: `পেমেন্ট (${data.payments.length})` },
          { id: 'settings', label: 'অ্যাকাডেমি সেটিংস ও কভার' },
          { id: 'logs', label: 'অ্যাক্টিভিটি লগ' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSection(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
              section === tab.id
                ? 'bg-sky-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'মোট নিবন্ধিত ব্যবহারকারী', value: data.users.length, icon: Users },
              { label: 'প্রকাশিত কোর্স', value: data.courses.length, icon: GraduationCap },
              { label: 'সর্বমোট বই (একাডেমিক + রিডার)', value: data.academicBooks.length + data.readerBooks.length, icon: BookOpen },
              { label: 'যাচাইকৃত আয়', value: `৳${totalRevenue.toLocaleString()}`, icon: CreditCard },
            ].map((card, idx) => (
              <div key={idx} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <card.icon className="w-5 h-5 text-sky-500 mb-3" />
                <p className="text-2xl font-extrabold tabular-nums">{card.value}</p>
                <p className="text-xs text-slate-500 mt-1">{card.label}</p>
              </div>
            ))}
          </div>

          <form onSubmit={sendNotification} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="font-bold text-base flex items-center gap-2"><Bell className="w-4 h-4 text-sky-500" /> সকল শিক্ষার্থীকে নোটিশ পাঠান</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input type="text" required placeholder="নোটিশের শিরোনাম" value={newNotif.title} onChange={(e) => setNewNotif({ ...newNotif, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" required placeholder="বিস্তারিত বার্তা..." value={newNotif.message} onChange={(e) => setNewNotif({ ...newNotif, message: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">নোটিশ প্রকাশ করুন</button>
          </form>
        </div>
      )}

      {/* USERS & ROLE MANAGEMENT */}
      {section === 'users' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-6 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-lg">সকল শিক্ষার্থী, শিক্ষক ও রোল নিয়ন্ত্রণ</h3>
            <p className="text-xs text-slate-500">যে কোনো অ্যাকাউন্টকে Teacher করলে তা স্বয়ংক্রিয়ভাবে 'আমাদের শিক্ষকবৃন্দ' বিভাগে প্রদর্শিত হবে।</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
                <tr>
                  <th className="p-4">নাম ও প্রতিষ্ঠান</th>
                  <th className="p-4">ইমেইল ও মোবাইল</th>
                  <th className="p-4">পিতা-মাতা ও বিভাগ</th>
                  <th className="p-4">বর্তমান রোল</th>
                  <th className="p-4">রোল পরিবর্তন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.users as User[]).map((u) => (
                  <tr key={u.id}>
                    <td className="p-4">
                      <p className="font-bold text-sm">{u.name}</p>
                      <p className="text-slate-500">{u.institution || '—'} · {u.classLevel}</p>
                    </td>
                    <td className="p-4">
                      <p>{u.email || '—'}</p>
                      <p className="text-slate-500">{u.mobile || '—'}</p>
                    </td>
                    <td className="p-4">
                      <p>{u.fatherName ? `পিতা: ${u.fatherName}` : '—'}</p>
                      <p className="text-slate-500">{u.department}</p>
                    </td>
                    <td className="p-4 font-bold">{u.role}</td>
                    <td className="p-4">
                      <select
                        value={u.role}
                        onChange={(e) => changeUserRole(u.id, e.target.value as any)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-bold"
                      >
                        <option value="Student">Student</option>
                        <option value="Teacher">Teacher</option>
                        <option value="Admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* COURSES */}
      {section === 'courses' && (
        <div className="space-y-6">
          <form onSubmit={addCourse} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <h3 className="sm:col-span-2 lg:col-span-3 font-bold text-base">নতুন কোর্স যুক্ত করুন</h3>
            <input type="text" required placeholder="কোর্সের নাম" value={newCourse.title} onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="ক্যাটাগরি (SSC, HSC, Dakhil, Skill)" value={newCourse.category} onChange={(e) => setNewCourse({ ...newCourse, category: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (৳)" value={newCourse.price} onChange={(e) => setNewCourse({ ...newCourse, price: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="মেয়াদ (যেমন: 6 Months)" value={newCourse.duration} onChange={(e) => setNewCourse({ ...newCourse, duration: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মোট ক্লাস সংখ্যা" value={newCourse.lessonsCount} onChange={(e) => setNewCourse({ ...newCourse, lessonsCount: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-500" />
              <span>{newCourse.thumbnail ? 'থাম্বনেইল যুক্ত হয়েছে' : 'কোর্স ছবি আপলোড'}</span>
              <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNewCourse({ ...newCourse, thumbnail: await readFileAsDataUrl(f) }); }} className="hidden" />
            </label>
            <textarea rows={2} placeholder="কোর্সের বিবরণ" value={newCourse.description} onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })} className="sm:col-span-2 lg:col-span-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">কোর্স প্রকাশ করুন</button>
          </form>

          <div className="space-y-3">
            {(data.courses as Course[]).map((c) => (
              <div key={c.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h4 className="font-bold text-sm">{c.title}</h4>
                  <p className="text-xs text-slate-500">{c.category} · ৳{c.price} · {c.status}</p>
                </div>
                <div className="flex gap-2">
                  {c.status !== 'Published' && (
                    <button onClick={() => approveCourse(c.id, 'Published')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">অনুমোদন</button>
                  )}
                  <button onClick={() => approveCourse(c.id, 'Rejected')} className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 text-xs font-bold">বাতিল</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ACADEMIC BOOKS */}
      {section === 'books' && (
        <div className="space-y-6">
          <form onSubmit={addAcademicBook} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <h3 className="sm:col-span-2 lg:col-span-3 font-bold text-base">নতুন একাডেমিক বই / PDF প্রকাশ করুন</h3>
            <input type="text" required placeholder="বইয়ের নাম" value={newBook.title} onChange={(e) => setNewBook({ ...newBook, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" required placeholder="লেখক" value={newBook.author} onChange={(e) => setNewBook({ ...newBook, author: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="প্রকাশনী" value={newBook.publisher} onChange={(e) => setNewBook({ ...newBook, publisher: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="text" placeholder="বিষয় ও ক্লাস (যেমন: Physics HSC)" value={newBook.subject} onChange={(e) => setNewBook({ ...newBook, subject: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <input type="number" placeholder="মূল্য (ফ্রি হলে ০)" value={newBook.price} onChange={(e) => setNewBook({ ...newBook, price: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-sky-500" />
              <span>{newBook.pdfData ? 'PDF সংযুক্ত হয়েছে' : 'PDF আপলোড করুন'}</span>
              <input type="file" accept=".pdf" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNewBook({ ...newBook, pdfData: await readFileAsDataUrl(f) }); }} className="hidden" />
            </label>
            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-2 items-center">
              <label className="cursor-pointer px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-2">
                <Upload className="w-4 h-4 text-sky-500" />
                <span>{newBook.cover ? 'কভার ছবি যুক্ত হয়েছে' : 'মোবাইল থেকে কভার আপলোড'}</span>
                <input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNewBook({ ...newBook, cover: await readFileAsDataUrl(f) }); }} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => {
                  if (!newBook.title.trim()) {
                    onNotify('কভার তৈরি করতে বইয়ের নাম লিখুন।');
                    return;
                  }
                  setNewBook({
                    ...newBook,
                    cover: generateBookCoverDataUrl({
                      title: newBook.title,
                      author: newBook.author || currentUser.name,
                      publisher: newBook.publisher || settingsForm.name,
                      category: 'Academic',
                    }),
                  });
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <Wand2 className="w-4 h-4 text-sky-400" />
                <span>ওয়েবসাইট থেকেই কভার তৈরি করুন</span>
              </button>
            </div>
            <textarea rows={2} placeholder="বইয়ের বিবরণ" value={newBook.description} onChange={(e) => setNewBook({ ...newBook, description: e.target.value })} className="sm:col-span-2 lg:col-span-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">বই প্রকাশ করুন</button>
          </form>

          <div className="space-y-3">
            {(data.academicBooks as AcademicBook[]).map((b) => (
              <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center">
                <div>
                  <h4 className="font-bold text-sm">{b.title}</h4>
                  <p className="text-xs text-slate-500">{b.author} · {b.isFree ? 'ফ্রি' : `৳${b.price}`} · {b.status}</p>
                </div>
                <div className="flex gap-2">
                  {b.status !== 'Published' && (
                    <button onClick={() => approveBook(b.id, 'Published')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">অনুমোদন</button>
                  )}
                  <button onClick={() => approveBook(b.id, 'Rejected')} className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 text-xs font-bold">বাতিল</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FREE RESOURCES */}
      {section === 'resources' && (
        <form onSubmit={addResource} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <h3 className="sm:col-span-2 font-bold text-base">ফ্রি শিক্ষামূলক রিসোর্স / নোট / সাজেশন যুক্ত করুন</h3>
          <input type="text" required placeholder="রিসোর্সের নাম" value={newResource.title} onChange={(e) => setNewResource({ ...newResource, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" placeholder="ক্যাটাগরি (নোট, সাজেশন, মডেল প্রশ্ন)" value={newResource.category} onChange={(e) => setNewResource({ ...newResource, category: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" placeholder="ক্লাস (SSC/HSC)" value={newResource.class} onChange={(e) => setNewResource({ ...newResource, class: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
            <Upload className="w-4 h-4 text-sky-500" />
            <span>{newResource.fileData ? 'ফাইল সংযুক্ত' : 'PDF ফাইল আপলোড'}</span>
            <input type="file" accept=".pdf,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setNewResource({ ...newResource, fileData: await readFileAsDataUrl(f) }); }} className="hidden" />
          </label>
          <textarea rows={2} placeholder="বিবরণ বা নোট টেক্সট" value={newResource.content} onChange={(e) => setNewResource({ ...newResource, content: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">প্রকাশ করুন</button>
        </form>
      )}

      {/* OFFLINE BRANCHES & BATCHES */}
      {section === 'offline' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={addBranch} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-bold text-base flex items-center gap-2"><Building className="w-4 h-4 text-sky-500" /> অফলাইন ব্রাঞ্চের ঠিকানা ও তথ্য যুক্ত করুন</h3>
              <input type="text" required placeholder="ব্রাঞ্চের নাম (যেমন: মূল ক্যাম্পাস)" value={newBranch.name} onChange={(e) => setNewBranch({ ...newBranch, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" required placeholder="সম্পূর্ণ ঠিকানা" value={newBranch.address} onChange={(e) => setNewBranch({ ...newBranch, address: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" required placeholder="অফিস মোবাইল নম্বর" value={newBranch.phone} onChange={(e) => setNewBranch({ ...newBranch, phone: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" placeholder="ক্লাসরুম তথ্য" value={newBranch.rooms} onChange={(e) => setNewBranch({ ...newBranch, rooms: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">ব্রাঞ্চ যুক্ত করুন</button>
            </form>

            <form onSubmit={addBatch} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-bold text-base">নতুন অফলাইন ব্যাচ তৈরি করুন</h3>
              <input type="text" required placeholder="ব্যাচের নাম" value={newBatch.name} onChange={(e) => setNewBatch({ ...newBatch, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" placeholder="ব্রাঞ্চ ও রুম নং" value={newBatch.branch} onChange={(e) => setNewBatch({ ...newBatch, branch: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="text" placeholder="সময়সূচি (যেমন: শনি-সোম-বুধ বিকাল ৪টা)" value={newBatch.schedule} onChange={(e) => setNewBatch({ ...newBatch, schedule: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <input type="number" placeholder="মাসিক ফি (৳)" value={newBatch.monthlyFee} onChange={(e) => setNewBatch({ ...newBatch, monthlyFee: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold">ব্যাচ যুক্ত করুন</button>
            </form>
          </div>

          {(data.offlineBranches.length > 0 || data.offlineBatches.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-2">
                <h4 className="font-bold text-sm">সংযুক্ত ব্রাঞ্চসমূহ</h4>
                {(data.offlineBranches as OfflineBranch[]).map((b) => (
                  <div key={b.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-sm">{b.name}</p>
                      <p className="text-slate-500">{b.address} · {b.phone}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await fetch(`/api/admin/offline-branches/${b.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${authToken}` } });
                        loadOverview();
                        onRefreshPublic();
                      }}
                      className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <h4 className="font-bold text-sm">সক্রিয় ব্যাচসমূহ</h4>
                {(data.offlineBatches as OfflineBatch[]).map((batch) => (
                  <div key={batch.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center text-xs">
                    <div>
                      <p className="font-bold text-sm">{batch.name}</p>
                      <p className="text-slate-500">{batch.branch} · {batch.schedule} · ৳{batch.monthlyFee}</p>
                    </div>
                    <button
                      onClick={async () => {
                        await fetch(`/api/admin/offline-batches/${batch.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${authToken}` } });
                        loadOverview();
                        onRefreshPublic();
                      }}
                      className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* EXAMS */}
      {section === 'exams' && (
        <form onSubmit={addExam} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <h3 className="sm:col-span-2 font-bold text-base">নতুন MCQ পরীক্ষা তৈরি করুন</h3>
          <input type="text" required placeholder="পরীক্ষার শিরোনাম" value={newExam.title} onChange={(e) => setNewExam({ ...newExam, title: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" required placeholder="বিষয়" value={newExam.subject} onChange={(e) => setNewExam({ ...newExam, subject: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" required placeholder="প্রশ্ন ১" value={newExam.qText} onChange={(e) => setNewExam({ ...newExam, qText: e.target.value })} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" required placeholder="অপশন ১" value={newExam.opt0} onChange={(e) => setNewExam({ ...newExam, opt0: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" required placeholder="অপশন ২" value={newExam.opt1} onChange={(e) => setNewExam({ ...newExam, opt1: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" required placeholder="অপশন ৩" value={newExam.opt2} onChange={(e) => setNewExam({ ...newExam, opt2: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <input type="text" required placeholder="অপশন ৪" value={newExam.opt3} onChange={(e) => setNewExam({ ...newExam, opt3: e.target.value })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
          <select value={newExam.correctIndex} onChange={(e) => setNewExam({ ...newExam, correctIndex: Number(e.target.value) })} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm">
            <option value={0}>সঠিক উত্তর: অপশন ১</option>
            <option value={1}>সঠিক উত্তর: অপশন ২</option>
            <option value={2}>সঠিক উত্তর: অপশন ৩</option>
            <option value={3}>সঠিক উত্তর: অপশন ৪</option>
          </select>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold justify-self-start">পরীক্ষা প্রকাশ করুন</button>
        </form>
      )}

      {/* PAYMENTS VERIFICATION */}
      {section === 'payments' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h3 className="font-bold text-lg">পেমেন্ট ও লেনদেন যাচাই (bKash / Nagad / Rocket / Bank)</h3>
          {data.payments.length === 0 ? (
            <p className="text-sm text-slate-500">এখনো কোনো পেমেন্ট জমা পড়েনি।</p>
          ) : (
            <div className="space-y-3">
              {(data.payments as Payment[]).map((p) => (
                <div key={p.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-4 text-xs">
                  <div>
                    <p className="font-bold text-sm">{p.userName} — {p.itemTitle}</p>
                    <p className="text-slate-500">{p.method} · TrxID: {p.trxId} · ৳{p.amount} · {p.date}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{p.status}</span>
                    {p.status !== 'Verified' && (
                      <button onClick={() => verifyPayment(p.id, 'Verified')} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> যাচাই ও আনলক
                      </button>
                    )}
                    {p.status !== 'Rejected' && (
                      <button onClick={() => verifyPayment(p.id, 'Rejected')} className="px-3 py-1.5 rounded-lg border border-rose-500/40 text-rose-500 font-bold flex items-center gap-1">
                        <X className="w-3.5 h-3.5" /> বাতিল
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ACADEMY SETTINGS */}
      {section === 'settings' && (
        <form onSubmit={saveSettings} className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-5">
          <h3 className="font-bold text-lg flex items-center gap-2"><Settings className="w-5 h-5 text-sky-500" /> ওয়েবসাইট লোগো, কভার, যোগাযোগ ও পেমেন্ট নম্বর</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">প্রতিষ্ঠানের নাম</label>
              <input type="text" value={settingsForm.name} onChange={(e) => setSettingsForm({ ...settingsForm, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">ট্যাগলাইন / স্লোগান</label>
              <input type="text" value={settingsForm.tagline} onChange={(e) => setSettingsForm({ ...settingsForm, tagline: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">অফিসিয়াল হটলাইন নম্বর</label>
              <input type="text" value={settingsForm.hotline} onChange={(e) => setSettingsForm({ ...settingsForm, hotline: e.target.value })} placeholder="আপনার আসল মোবাইল নম্বর লিখুন" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">যোগাযোগের ইমেইল</label>
              <input type="email" value={settingsForm.supportEmail} onChange={(e) => setSettingsForm({ ...settingsForm, supportEmail: e.target.value })} placeholder="support@..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1">মূল অফলাইন শাখার ঠিকানা</label>
              <input type="text" value={settingsForm.mainAddress} onChange={(e) => setSettingsForm({ ...settingsForm, mainAddress: e.target.value })} placeholder="অফলাইন ব্রাঞ্চের সম্পূর্ণ ঠিকানা" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">bKash নম্বর</label>
              <input type="text" value={settingsForm.paymentBkash} onChange={(e) => setSettingsForm({ ...settingsForm, paymentBkash: e.target.value })} placeholder="bKash Personal / Merchant" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Nagad নম্বর</label>
              <input type="text" value={settingsForm.paymentNagad} onChange={(e) => setSettingsForm({ ...settingsForm, paymentNagad: e.target.value })} placeholder="Nagad Number" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Rocket নম্বর</label>
              <input type="text" value={settingsForm.paymentRocket} onChange={(e) => setSettingsForm({ ...settingsForm, paymentRocket: e.target.value })} placeholder="Rocket Number" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">ব্যাংক অ্যাকাউন্ট তথ্য</label>
              <input type="text" value={settingsForm.paymentBank} onChange={(e) => setSettingsForm({ ...settingsForm, paymentBank: e.target.value })} placeholder="Bank Name & Account No." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-500 mb-1">প্রতিষ্ঠান সম্পর্কে সংক্ষিপ্ত বিবরণ (About Us)</label>
              <textarea rows={2} value={settingsForm.aboutText} onChange={(e) => setSettingsForm({ ...settingsForm, aboutText: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">ওয়েবসাইটের লোগো পরিবর্তন</label>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
                <Upload className="w-4 h-4 text-sky-500" />
                <span>নতুন লোগো আপলোড করুন</span>
                <input type="file" accept="image/*" onChange={(e) => handleFileUpdate(e, 'logo')} className="hidden" />
              </label>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">হোমপেজ কভার ছবি পরিবর্তন</label>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-2">
                <Upload className="w-4 h-4 text-sky-500" />
                <span>নতুন কভার আপলোড করুন</span>
                <input type="file" accept="image/*" onChange={(e) => handleFileUpdate(e, 'heroCover')} className="hidden" />
              </label>
            </div>
          </div>
          <button type="submit" className="px-6 py-3 rounded-xl bg-sky-600 text-white text-sm font-bold">সেটিংস সংরক্ষণ করুন</button>
        </form>
      )}

      {/* AUDIT LOGS */}
      {section === 'logs' && (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
          <h3 className="font-bold text-lg flex items-center gap-2"><Activity className="w-5 h-5 text-sky-500" /> অ্যাডমিন অ্যাক্টিভিটি লগ</h3>
          {data.auditLogs.map((log: any) => (
            <div key={log.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs flex justify-between items-center gap-3">
              <div>
                <span className="font-bold text-sky-600 dark:text-sky-400">{log.actor}</span>: {log.action}
              </div>
              <span className="text-slate-400 tabular-nums shrink-0">{new Date(log.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
