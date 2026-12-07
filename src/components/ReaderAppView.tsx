import React, { useState } from 'react';
import {
  BookOpen, ArrowLeft, Search, ExternalLink, Wand2, Upload,
  Plus, Trash2, X, BookOpenCheck, Sun, Moon, Type, Smartphone
} from 'lucide-react';
import { ReaderBook, User } from '../types';
import { generateBookCoverDataUrl, isSafeUrl, compressImageFileToDataUrl } from '../utils/coverGenerator';
import { deleteCloudItem, syncSingleReaderBookToCloud } from '../utils/cloudSync';
import { purgeDeletedItemFromVaults } from '../utils/localVault';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface ReaderAppViewProps {
  books: ReaderBook[];
  currentUser: User | null;
  authToken: string;
  bookAppUrl?: string;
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
  bookAppUrl,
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
    externalUrl: '',
  });
  const [saving, setSaving] = useState(false);
  const [confirmDeleteBook, setConfirmDeleteBook] = useState<ReaderBook | null>(null);
  const [deletingBook, setDeletingBook] = useState(false);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      onNotify('কভার ছবির সাইজ ৬ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await compressImageFileToDataUrl(file);
    setForm((prev) => ({ ...prev, cover: dataUrl }));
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
      if (!res.ok || !data.success) {
        onNotify(data.message || 'বই যোগ করা যায়নি।');
        return;
      }
      if (data.book) {
        await syncSingleReaderBookToCloud(data.book);
      }
      onNotify('নতুন বই ই-বুক অ্যাপে স্থায়ীভাবে প্রকাশিত হয়েছে!');
      setForm({
        title: '',
        author: '',
        publisher: '',
        category: 'Self-Development',
        type: 'ই-বুক বই',
        cover: '',
        description: '',
        content: '',
        externalUrl: '',
      });
      setShowAdminForm(false);
      await onRefresh();
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBook = async (id: string) => {
    if (!isAdmin) return;
    setDeletingBook(true);
    try {
      const res = await fetch(`/api/admin/reader-books/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        await purgeDeletedItemFromVaults('readerBooks', id);
        await deleteCloudItem('reader_books', id);
        onNotify(json.message || 'বইটি স্থায়ীভাবে তালিকা থেকে সরানো হয়েছে।');
        setConfirmDeleteBook(null);
        setActiveBook(null);
        onRefresh();
      } else {
        onNotify(json.message || 'বইটি মুছা যায়নি।');
      }
    } catch {
      onNotify('সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setDeletingBook(false);
    }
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
      if (!res.ok || !data.success) {
        onNotify(data.message || 'লিংক আপডেট করা যায়নি।');
        return;
      }
      setActiveBook(data.book);
      await syncSingleReaderBookToCloud(data.book);
      onNotify('বইয়ের লিংক স্থায়ীভাবে আপডেট হয়েছে!');
      await onRefresh();
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setUpdatingLink(false);
    }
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
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              onClick={onExitReaderApp}
              className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">কোচিং হোমে ফিরুন</span>
              <span className="sm:hidden">হোম</span>
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <BookOpenCheck className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500 shrink-0" />
              <span className="font-bold text-xs sm:text-base truncate">একাডেমিক পড়ার বাহিরে</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {bookAppUrl && isSafeUrl(bookAppUrl) && (
              <a
                href={bookAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 sm:px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] sm:text-xs flex items-center gap-1.5 whitespace-nowrap"
              >
                <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden sm:inline">বইয়ের অ্যাপে প্রবেশ করুন</span>
                <span className="sm:hidden">অ্যাপ</span>
              </a>
            )}
            {isAdmin && (
              <button
                onClick={() => setShowAdminForm(!showAdminForm)}
                className="px-2.5 sm:px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-[11px] sm:text-xs flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden sm:inline">নতুন বই যুক্ত করুন</span>
                <span className="sm:hidden">নতুন বই</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        {/* Reader App Hero Header */}
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/80 text-white p-6 sm:p-10 border border-slate-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold text-emerald-400 tracking-wide">
                সকল বই: হার্ডকভার বই · ই-বুক বই · পিডিএফ বই · মোবাইলে পড়ার মতো সবকিছু
              </p>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                নন-ফিকশন, ফিকশন, ইসলামিক ও আত্মউন্নয়নমূলক সাহিত্যের ডিজিটাল পাঠাগার
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                প্রতিটি বইয়ের কভারের নিচে সবুজ রঙের "বই সম্পর্কে জানুন" বাটনে ক্লিক করে সরাসরি বইটির বিস্তারিত ও মূল উৎস দেখুন।
              </p>
            </div>
            {bookAppUrl && isSafeUrl(bookAppUrl) && (
              <a
                href={bookAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-6 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-sm whitespace-nowrap shrink-0 inline-flex items-center gap-2 shadow-lg transition hover:scale-[1.02]"
              >
                <Smartphone className="w-5 h-5" />
                <span>বইয়ের অ্যাপে প্রবেশ করুন</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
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
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950/80 border border-slate-700 text-white text-sm outline-none focus:border-emerald-400"
              />
            </div>
            <div className="flex flex-wrap gap-1.5 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800">
              {BOOK_TYPES.map((type) => (
                <button
                  key={type}
                  onClick={() => setSelectedType(type)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                    selectedType === type ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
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
          <section className="rounded-3xl bg-white dark:bg-slate-900 border border-emerald-500/40 p-6 sm:p-8 space-y-5 shadow-lg">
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
                      <p className="text-xs text-slate-500">বইয়ের প্রচ্ছদ/কভার আপলোড করুন</p>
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
                <div className="sm:col-span-2">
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

                {/* Green "বই সম্পর্কে জানুন" link */}
                <div className="sm:col-span-2 p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs">
                      <ExternalLink className="w-3.5 h-3.5" /> বই সম্পর্কে জানুন (সবুজ বাটনের লিংক)
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">বইয়ের কভারের নিচে সবুজ বাটনে ক্লিক করলে এই লিংকে যাবে</span>
                  </div>
                  <input
                    type="url"
                    required
                    value={form.externalUrl}
                    onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                    placeholder="https://example.com/book-details (বইয়ের লিংক পেস্ট করুন)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-emerald-500/40 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">বইয়ের সামারি (ঐচ্ছিক)</label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="বইয়ের মূল বিষয়বস্তু ও সারসংক্ষেপ লিখুন..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>

                <div className="sm:col-span-2 flex justify-end gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm transition"
                  >
                    {saving ? 'সেভ হচ্ছে...' : 'বইটি সেভ ও প্রকাশ করুন'}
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
                  ? 'bg-emerald-600 text-white shadow-sm'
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
                : 'অ্যাডমিন নতুন বই প্রকাশ করলে এখানে কভারসহ "বই সম্পর্কে জানুন" বাটন দেখতে পাবেন।'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredBooks.map((book) => (
              <article
                key={book.id}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-emerald-500/60 transition flex flex-col justify-between"
              >
                <div
                  onClick={() => {
                    setActiveBook(book);
                    setEditExternalUrl(book.externalUrl || '');
                  }}
                  className="cursor-pointer"
                >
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
                        <BookOpen className="w-10 h-10 text-emerald-400 mb-2" />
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
                    {book.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-1">{book.description}</p>
                    )}
                  </div>
                </div>

                {/* Green "বই সম্পর্কে জানুন" button right below the cover & info — NO buy or download button */}
                <div className="px-4 pb-4 pt-1">
                  {book.externalUrl && isSafeUrl(book.externalUrl) ? (
                    <a
                      href={book.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <span>বই সম্পর্কে জানুন</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      onClick={() => {
                        setActiveBook(book);
                        setEditExternalUrl(book.externalUrl || '');
                      }}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm transition"
                    >
                      <span>বই সম্পর্কে জানুন</span>
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Book Summary + Learn More Modal */}
      {activeBook && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-6 animate-modal-enter">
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

            {activeBook.content && (
              <>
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
                <div
                  style={{ fontSize: `${fontSize}px` }}
                  className={`p-6 sm:p-8 max-h-[38vh] overflow-y-auto leading-relaxed whitespace-pre-line ${
                    readerTheme === 'sepia'
                      ? 'bg-[#f4ecd8] text-[#433422]'
                      : readerTheme === 'light'
                      ? 'bg-white text-slate-800'
                      : 'bg-slate-950 text-slate-200'
                  }`}
                >
                  {activeBook.content}
                </div>
              </>
            )}

            {/* Footer with Green Learn More Button (No Download or Buy button) */}
            <div className="p-6 border-t border-slate-200 dark:border-slate-800 space-y-4 bg-slate-50 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  {activeBook.externalUrl && isSafeUrl(activeBook.externalUrl) ? (
                    <a
                      href={activeBook.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/20 hover:scale-[1.02] transition inline-flex items-center gap-2"
                    >
                      <span>বই সম্পর্কে জানুন</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  ) : (
                    <p className="text-xs text-slate-500">এই বইয়ের বহিঃস্থ লিংক এখনো যুক্ত করা হয়নি।</p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBook(activeBook)}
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
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    অ্যাডমিন লিংক (বই সম্পর্কে জানুন):
                  </span>
                  <input
                    type="url"
                    value={editExternalUrl}
                    onChange={(e) => setEditExternalUrl(e.target.value)}
                    placeholder="https://example.com/book-link"
                    className="flex-1 px-3 py-2 rounded-xl border border-emerald-500/40 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={updatingLink}
                    className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold whitespace-nowrap"
                  >
                    {updatingLink ? 'সংরক্ষণ হচ্ছে...' : 'লিংক সেভ করুন'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(confirmDeleteBook)}
        title={confirmDeleteBook?.title || ''}
        itemTypeLabel="বই"
        deleting={deletingBook}
        onCancel={() => !deletingBook && setConfirmDeleteBook(null)}
        onConfirm={() => confirmDeleteBook && handleDeleteBook(confirmDeleteBook.id)}
      />
    </div>
  );
};
