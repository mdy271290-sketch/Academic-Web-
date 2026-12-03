import React, { useState } from 'react';
import {
  BookOpen, ArrowLeft, Search, Download, ExternalLink, Wand2, Upload,
  Plus, Trash2, X, BookOpenCheck, Sun, Moon, Type, Sparkles
} from 'lucide-react';
import { ReaderBook, User } from '../types';
import { generateBookCoverDataUrl, isSafeUrl, readFileAsDataUrl } from '../utils/coverGenerator';

interface ReaderAppViewProps {
  books: ReaderBook[];
  currentUser: User | null;
  authToken: string;
  onExitReaderApp: () => void;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

const BOOK_TYPES = ['সব ফরম্যাট', 'হার্ডকভার বই', 'ই-বুক বই', 'পিডিএফ বই', 'মোবাইলে পড়ার মতো সবকিছু'];
const BOOK_CATEGORIES = [
  { id: 'All', label: 'সকল বই' },
  { id: 'Non-Fiction', label: 'নন-ফিকশন' },
  { id: 'Fiction', label: 'ফিকশন' },
  { id: 'Islamic', label: 'ইসলামিক' },
  { id: 'Self-Development', label: 'আত্মউন্নয়নমূলক সাহিত্য' },
];

export const ReaderAppView: React.FC<ReaderAppViewProps> = ({
  books,
  currentUser,
  authToken,
  onExitReaderApp,
  onRefresh,
  onNotify,
}) => {
  const isAdmin = currentUser?.role === 'Admin';
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedType, setSelectedType] = useState('সব ফরম্যাট');
  const [activeBook, setActiveBook] = useState<ReaderBook | null>(null);
  const [readerTheme, setReaderTheme] = useState<'dark' | 'sepia' | 'light'>('sepia');
  const [fontSize, setFontSize] = useState(17);
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [editExternalUrl, setEditExternalUrl] = useState('');
  const [updatingLink, setUpdatingLink] = useState(false);

  const [form, setForm] = useState({
    title: '',
    author: '',
    publisher: '',
    category: 'Self-Development',
    type: 'ই-বুক বই',
    cover: '',
    description: '',
    content: '',
    pdfData: '',
    externalUrl: '',
  });
  const [saving, setSaving] = useState(false);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('কভার ছবির সাইজ ৫ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setForm((prev) => ({ ...prev, cover: dataUrl }));
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      onNotify('PDF ফাইলের সাইজ ১২ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setForm((prev) => ({ ...prev, pdfData: dataUrl }));
    onNotify('PDF ফাইল যুক্ত হয়েছে!');
  };

  const handleAutoGenerateCover = () => {
    if (!form.title.trim()) {
      onNotify('কভার তৈরি করতে প্রথমে বইয়ের নাম লিখুন।');
      return;
    }
    const generated = generateBookCoverDataUrl({
      title: form.title,
      author: form.author || 'Excellence Teaching Home',
      publisher: form.publisher || 'Excellence Publications',
      category: form.category,
    });
    setForm((prev) => ({ ...prev, cover: generated }));
    onNotify('ওয়েবসাইট থেকে স্বয়ংক্রিয়ভাবে বইয়ের কভার তৈরি হয়েছে!');
  };

  const handlePublishBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    try {
      let finalCover = form.cover.trim();
      if (!finalCover) {
        finalCover = generateBookCoverDataUrl({
          title: form.title,
          author: form.author,
          publisher: form.publisher || 'Excellence Publications',
          category: form.category,
        });
      }
      const res = await fetch('/api/admin/reader-books', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ ...form, cover: finalCover }),
      });
      const data = await res.json();
      if (!data.success) {
        onNotify(data.message || 'বই যোগ করা যায়নি।');
        return;
      }
      onNotify('নতুন বই ই-বুক অ্যাপে প্রকাশিত হয়েছে!');
      setForm({
        title: '',
        author: '',
        publisher: '',
        category: 'Self-Development',
        type: 'ই-বুক বই',
        cover: '',
        description: '',
        content: '',
        pdfData: '',
        externalUrl: '',
      });
      setShowAdminForm(false);
      onRefresh();
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBook = async (id: string) => {
    if (!isAdmin) return;
    await fetch(`/api/admin/reader-books/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    onNotify('বইটি তালিকা থেকে সরানো হয়েছে।');
    setActiveBook(null);
    onRefresh();
  };

  const handleUpdateExternalUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !activeBook) return;
    setUpdatingLink(true);
    try {
      const res = await fetch(`/api/admin/reader-books/${activeBook.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ externalUrl: editExternalUrl.trim() }),
      });
      const data = await res.json();
      if (!data.success) {
        onNotify(data.message || 'লিংক আপডেট করা যায়নি।');
        return;
      }
      setActiveBook(data.book);
      onNotify('গোল্ডেন বাটনের লিংক আপডেট হয়েছে!');
      onRefresh();
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setUpdatingLink(false);
    }
  };

  const handleDownloadBook = async (book: ReaderBook) => {
    fetch(`/api/reader-books/${book.id}/download`, { method: 'POST' }).catch(() => {});
    if (book.pdfData && isSafeUrl(book.pdfData)) {
      const a = document.createElement('a');
      a.href = book.pdfData;
      a.download = `${book.title}.pdf`;
      a.click();
    } else {
      const blob = new Blob([`${book.title}\nলেখক: ${book.author}\nপ্রকাশনী: ${book.publisher}\n\n${book.description}\n\n${book.content}`], {
        type: 'text/plain;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${book.title}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    }
    onNotify(`"${book.title}" ডাউনলোড শুরু হয়েছে!`);
  };

  const filteredBooks = books.filter((b) => {
    const matchesCat = selectedCategory === 'All' || b.category === selectedCategory;
    const matchesType = selectedType === 'সব ফরম্যাট' || b.type === selectedType;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.author.toLowerCase().includes(q) ||
      (b.publisher || '').toLowerCase().includes(q);
    return matchesCat && matchesType && matchesQuery;
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24">
      {/* Dedicated E-Book App Top Bar */}
      <div className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onExitReaderApp}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" /> কোচিং হোমে ফিরুন
            </button>
            <div className="flex items-center gap-2">
              <BookOpenCheck className="w-5 h-5 text-amber-500 shrink-0" />
              <span className="font-bold text-sm sm:text-base truncate">একাডেমিক পড়ার বাহিরে — ই-বুক অ্যাপ</span>
            </div>
          </div>

          {isAdmin && (
            <button
              onClick={() => setShowAdminForm(!showAdminForm)}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" /> নতুন বই যুক্ত করুন
            </button>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* Reader App Hero Header */}
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950 text-white p-6 sm:p-10 border border-slate-800">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-amber-400 tracking-wide">
              সকল বই: হার্ডকভার বই · ই-বুক বই · পিডিএফ বই · মোবাইলে পড়ার মতো সবকিছু
            </p>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              নন-ফিকশন, ফিকশন, ইসলামিক ও আত্মউন্নয়নমূলক সাহিত্যের ডিজিটাল পাঠাগার
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              আপনার অবসর সময়ে মোবাইলে ই-বুক আকারে পড়ুন কিংবা পিডিএফ ডাউনলোড করে সংরক্ষণ করুন।
            </p>
          </div>

          {/* Search & Format Filter */}
          <div className="mt-6 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="বইয়ের নাম, লেখক বা প্রকাশনী দিয়ে খুঁজুন..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950/80 border border-slate-700 text-white text-sm outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800">
              {BOOK_TYPES.map((type) => (
                <button
                  key={type}
                  onClick={() => setSelectedType(type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                    selectedType === type ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* STRICT ADMIN-ONLY BOOK UPLOADER */}
        {isAdmin && showAdminForm && (
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-amber-500/40 p-6 sm:p-8 space-y-5 shadow-lg">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                নতুন বই প্রকাশ করুন (শুধুমাত্র অ্যাডমিন)
              </h2>
              <button onClick={() => setShowAdminForm(false)} className="text-xs text-slate-500 hover:text-slate-300">
                বন্ধ করুন
              </button>
            </div>

            <form onSubmit={handlePublishBook} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Cover Preview & Generator */}
              <div className="space-y-3">
                <div className="aspect-[3/4] w-full max-w-[220px] mx-auto rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
                  {form.cover && isSafeUrl(form.cover) ? (
                    <img src={form.cover} alt="Cover preview" className="w-full h-full object-cover" />
                  ) : (
                    <div className="text-center p-4 space-y-2">
                      <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
                      <p className="text-xs text-slate-500">কভার আপলোড করুন অথবা নিচের বাটনে তৈরি করুন</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label className="cursor-pointer w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-sky-500 text-xs font-bold flex items-center justify-center gap-2 transition">
                    <Upload className="w-4 h-4 text-sky-500" />
                    <span>মোবাইল থেকে কভার আপলোড করুন</span>
                    <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={handleAutoGenerateCover}
                    className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
                  >
                    <Wand2 className="w-4 h-4" />
                    <span>ওয়েবসাইট থেকেই কভার তৈরি করুন</span>
                  </button>
                </div>
              </div>

              {/* Book Details */}
              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">বইয়ের নাম *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="বইয়ের পূর্ণ নাম"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">লেখকের নাম *</label>
                  <input
                    type="text"
                    required
                    value={form.author}
                    onChange={(e) => setForm({ ...form, author: e.target.value })}
                    placeholder="লেখকের নাম"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">প্রকাশনীর নাম</label>
                  <input
                    type="text"
                    value={form.publisher}
                    onChange={(e) => setForm({ ...form, publisher: e.target.value })}
                    placeholder="প্রকাশনীর নাম"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ক্যাটাগরি</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold"
                  >
                    <option value="Non-Fiction">নন-ফিকশন</option>
                    <option value="Fiction">ফিকশন</option>
                    <option value="Islamic">ইসলামিক</option>
                    <option value="Self-Development">আত্মউন্নয়নমূলক সাহিত্য</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">বইয়ের ধরন</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold"
                  >
                    <option value="হার্ডকভার বই">হার্ডকভার বই</option>
                    <option value="ই-বুক বই">ই-বুক বই</option>
                    <option value="পিডিএফ বই">পিডিএফ বই</option>
                    <option value="মোবাইলে পড়ার মতো সবকিছু">মোবাইলে পড়ার মতো সবকিছু</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">PDF ফাইল আপলোড (ঐচ্ছিক)</label>
                  <label className="cursor-pointer w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold flex items-center gap-2">
                    <Upload className="w-4 h-4 text-sky-500" />
                    <span className="truncate">{form.pdfData ? 'PDF যুক্ত হয়েছে' : 'PDF বা টেক্সট ফাইল বেছে নিন'}</span>
                    <input type="file" accept=".pdf,.txt" onChange={handlePdfUpload} className="hidden" />
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">বইয়ের সামারি (Summary) *</label>
                  <textarea
                    required
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="বইয়ের মূল বিষয়বস্তু ও সারসংক্ষেপ লিখুন..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ই-বুক পড়ার কন্টেন্ট (মোবাইলে পড়ার জন্য)</label>
                  <textarea
                    rows={4}
                    value={form.content}
                    onChange={(e) => setForm({ ...form, content: e.target.value })}
                    placeholder="বইয়ের অধ্যায় বা পাঠ্য এখানে লিখুন যাতে গ্রাহকরা সরাসরি ই-বুক হিসেবে পড়তে পারেন..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>

                {/* Golden Button URL configuration directly below preview */}
                <div className="sm:col-span-2 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 font-extrabold text-xs">
                      <Sparkles className="w-3.5 h-3.5" /> এরকম বই আরও পড়তে চাই
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">গোল্ডেন বাটনে ক্লিক করলে নিচের লিংকে যাবে</span>
                  </div>
                  <input
                    type="url"
                    value={form.externalUrl}
                    onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                    placeholder="https://example.com/more-books (যে ওয়েবসাইটে নিয়ে যাবে)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-amber-500/40 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div className="sm:col-span-2 flex justify-end gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition"
                  >
                    {saving ? 'প্রকাশ হচ্ছে...' : 'বইটি প্রকাশ করুন'}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {/* Category Filter Bar */}
        <div className="flex flex-wrap gap-2">
          {BOOK_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Books Grid */}
        {filteredBooks.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
            <BookOpen className="w-12 h-12 text-slate-400 mx-auto" />
            <h3 className="text-lg font-bold">এই বিভাগে এখনো কোনো বই প্রকাশিত হয়নি</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {isAdmin
                ? 'উপরের "নতুন বই যুক্ত করুন" বাটনে ক্লিক করে প্রথম বইটি যুক্ত করুন।'
                : 'অ্যাডমিন নতুন বই প্রকাশ করলে এখানে সরাসরি ই-বুক ও পিডিএফ হিসেবে পড়তে পারবেন।'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBooks.map((book) => (
              <article
                key={book.id}
                onClick={() => {
                  setActiveBook(book);
                  setEditExternalUrl(book.externalUrl || '');
                  setShowPdfPreview(false);
                }}
                className="group cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-sky-500/60 transition flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[3/4] w-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
                    {book.cover && isSafeUrl(book.cover) ? (
                      <img
                        src={book.cover}
                        alt={book.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-br from-slate-800 to-slate-900 text-white">
                        <BookOpen className="w-10 h-10 text-amber-400 mb-2" />
                        <p className="font-bold text-sm">{book.title}</p>
                      </div>
                    )}
                  </div>
                  <div className="p-4 space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {book.type} · {book.category}
                    </p>
                    <h3 className="font-bold text-base text-slate-900 dark:text-white line-clamp-1">{book.title}</h3>
                    <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">{book.author}</p>
                    {book.publisher && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">প্রকাশনী: {book.publisher}</p>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-1">{book.description}</p>
                  </div>
                </div>
                <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-500 tabular-nums">{book.downloads} পঠিত</span>
                  <span className="text-sky-600 dark:text-sky-400">পড়ুন →</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Book Summary + Interactive E-Reader Modal */}
      {activeBook && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6 animate-modal-enter">
            {/* Header */}
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-5 items-start justify-between">
              <div className="flex gap-4 items-start">
                <img
                  src={
                    activeBook.cover && isSafeUrl(activeBook.cover)
                      ? activeBook.cover
                      : generateBookCoverDataUrl({
                          title: activeBook.title,
                          author: activeBook.author,
                          publisher: activeBook.publisher,
                          category: activeBook.category,
                        })
                  }
                  alt={activeBook.title}
                  className="w-24 h-32 rounded-xl object-cover shadow-md shrink-0"
                />
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {activeBook.type} · {activeBook.category}
                  </p>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">{activeBook.title}</h2>
                  <p className="text-sm font-semibold text-sky-600 dark:text-sky-400">লেখক: {activeBook.author}</p>
                  {activeBook.publisher && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">প্রকাশনী: {activeBook.publisher}</p>
                  )}
                  <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{activeBook.description}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveBook(null)}
                aria-label="বন্ধ করুন"
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* E-Reader Toolbar */}
            <div className="px-6 py-3 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Type className="w-4 h-4 text-slate-500" />
                <button
                  onClick={() => setFontSize((s) => Math.max(13, s - 2))}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  A-
                </button>
                <span className="text-xs font-mono tabular-nums">{fontSize}px</span>
                <button
                  onClick={() => setFontSize((s) => Math.min(26, s + 2))}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold"
                >
                  A+
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setReaderTheme('light')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${readerTheme === 'light' ? 'bg-sky-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
                >
                  <Sun className="w-3.5 h-3.5" /> Light
                </button>
                <button
                  onClick={() => setReaderTheme('sepia')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold ${readerTheme === 'sepia' ? 'bg-amber-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
                >
                  Sepia
                </button>
                <button
                  onClick={() => setReaderTheme('dark')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${readerTheme === 'dark' ? 'bg-slate-800 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
                >
                  <Moon className="w-3.5 h-3.5" /> Dark
                </button>
              </div>
            </div>

            {/* E-Book Reader Canvas or PDF Preview */}
            {showPdfPreview && activeBook.pdfData && activeBook.pdfData.startsWith('data:application/pdf') ? (
              <div className="bg-slate-950 p-2 sm:p-4">
                <iframe
                  title={activeBook.title}
                  src={activeBook.pdfData}
                  className="w-full h-[50vh] rounded-xl bg-white"
                />
              </div>
            ) : (
              <div
                style={{ fontSize: `${fontSize}px` }}
                className={`p-6 sm:p-8 max-h-[45vh] overflow-y-auto leading-relaxed whitespace-pre-line ${
                  readerTheme === 'sepia'
                    ? 'bg-[#f4ecd8] text-[#433422]'
                    : readerTheme === 'light'
                    ? 'bg-white text-slate-800'
                    : 'bg-slate-950 text-slate-200'
                }`}
              >
                {activeBook.content || activeBook.description || 'বইয়ের মূল পাঠ্য এখানে প্রদর্শিত হবে। নিচের ডাউনলোড বাটনের মাধ্যমে PDF সংগ্রহ করতে পারেন।'}
              </div>
            )}

            {/* Footer with Golden Button & Download */}
            <div className="p-6 border-t border-slate-200 dark:border-slate-800 space-y-4 bg-slate-50 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  {activeBook.externalUrl && isSafeUrl(activeBook.externalUrl) && (
                    <a
                      href={activeBook.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/25 hover:scale-[1.02] transition inline-flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>এরকম বই আরও পড়তে চাই</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}

                  {activeBook.pdfData && activeBook.pdfData.startsWith('data:application/pdf') && (
                    <button
                      onClick={() => setShowPdfPreview(!showPdfPreview)}
                      className="px-4 py-3.5 rounded-2xl border border-sky-500/40 text-sky-600 dark:text-sky-400 font-bold text-sm inline-flex items-center gap-2 transition"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>{showPdfPreview ? 'টেক্সট রিডারে ফিরুন' : 'PDF প্রিভিউ পড়ুন'}</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleDownloadBook(activeBook)}
                    className="px-5 py-3.5 rounded-2xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm inline-flex items-center gap-2 transition"
                  >
                    <Download className="w-4 h-4" />
                    <span>{activeBook.pdfData ? 'PDF ডাউনলোড করুন' : 'ডাউনলোড করুন'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      onClick={() => handleDeleteBook(activeBook.id)}
                      className="px-4 py-3 rounded-xl border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-4 h-4" /> মুছুন
                    </button>
                  )}
                  <button
                    onClick={() => setActiveBook(null)}
                    className="px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-bold"
                  >
                    বন্ধ করুন
                  </button>
                </div>
              </div>

              {isAdmin && (
                <form onSubmit={handleUpdateExternalUrl} className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                  <span className="text-xs font-bold text-amber-600 dark:text-amber-400 shrink-0">
                    অ্যাডমিন লিংক (গোল্ডেন বাটন):
                  </span>
                  <input
                    type="url"
                    value={editExternalUrl}
                    onChange={(e) => setEditExternalUrl(e.target.value)}
                    placeholder="https://example.com/more-books"
                    className="flex-1 px-3 py-2 rounded-xl border border-amber-500/40 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={updatingLink}
                    className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-bold whitespace-nowrap"
                  >
                    {updatingLink ? 'সংরক্ষণ হচ্ছে...' : 'লিংক সেভ করুন'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
