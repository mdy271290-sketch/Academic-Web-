import React, { useState } from 'react';
import { X, Upload, Wand2, Hash, FileText, Sparkles, Image as ImageIcon, Link2 } from 'lucide-react';
import { compressImageFileToDataUrl, generateArticleThumbnailDataUrl, isSafeUrl } from '../utils/coverGenerator';
import { syncPostDirectToCloud } from '../utils/cloudSync';

interface ArticleEditorModalProps {
  open: boolean;
  authorName: string;
  authToken: string;
  onClose: () => void;
  onSuccess: () => void;
  onNotify: (msg: string) => void;
  initialType?: 'Article' | 'Blog';
}

const CATEGORIES = [
  'পড়াশোনা ও প্রস্তুতি',
  'বিজ্ঞান ও প্রযুক্তি',
  'অনুপ্রেরণা ও মোটিভেশন',
  'ক্যারিয়ার গাইডলাইন',
  'পরীক্ষার টিপস ও কৌশল',
  'সাহিত্য ও চিন্তা',
  'সাধারণ ব্লগ',
];

export const ArticleEditorModal: React.FC<ArticleEditorModalProps> = ({
  open,
  authorName,
  authToken,
  onClose,
  onSuccess,
  onNotify,
  initialType = 'Article',
}) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'Article' | 'Blog'>(initialType);
  const [category, setCategory] = useState('পড়াশোনা ও প্রস্তুতি');
  const [tagsInput, setTagsInput] = useState('#HSC2026 #পড়াশোনা #টিপস');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [thumbnail, setThumbnail] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const parsedTags = tagsInput
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t.startsWith('#') ? t : `#${t}`));

  const handleImportFromUrl = async () => {
    const cleanUrl = importUrl.trim();
    if (!cleanUrl) {
      onNotify('অনুগ্রহ করে আর্টিকেলের লিংক পেস্ট করুন।');
      return;
    }
    setImporting(true);
    try {
      const res = await fetch('/api/utils/fetch-article-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ url: cleanUrl }),
      });
      const data = await res.json();
      if (!data.success) {
        onNotify(data.message || 'লিংক থেকে আর্টিকেল আনা সম্ভব হয়নি।');
        return;
      }
      if (data.title) setTitle(data.title);
      if (data.thumbnail) setThumbnail(data.thumbnail);
      if (data.summary) setSummary(data.summary);
      if (data.content) setContent(data.content);
      onNotify('আর্টিকেলের শিরোনাম, থাম্বনেল এবং মূল লেখা সফলভাবে যুক্ত হয়েছে!');
    } catch {
      onNotify('নেটওয়ার্ক সমস্যার কারণে লিংকটি পড়া যায়নি।');
    } finally {
      setImporting(false);
    }
  };

  const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      onNotify('থাম্বনেলের সাইজ ৫ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await compressImageFileToDataUrl(file);
    setThumbnail(dataUrl);
    onNotify('গ্যালারি থেকে থাম্বনেল আপলোড হয়েছে!');
  };

  const handleAutoGenerateThumbnail = () => {
    if (!title.trim()) {
      onNotify('থাম্বনেল তৈরি করতে প্রথমে শিরোনাম লিখুন।');
      return;
    }
    const generated = generateArticleThumbnailDataUrl({
      title,
      author: authorName,
      category,
      type,
      tags: parsedTags,
    });
    setThumbnail(generated);
    onNotify('ওয়েবসাইট থেকে স্বয়ংক্রিয়ভাবে আকর্ষণীয় থাম্বনেল ব্যানার তৈরি হয়েছে!');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      onNotify('শিরোনাম ও বিস্তারিত লেখা আবশ্যক।');
      return;
    }

    setSubmitting(true);
    try {
      let finalThumbnail = thumbnail;
      if (!finalThumbnail) {
        finalThumbnail = generateArticleThumbnailDataUrl({
          title,
          author: authorName,
          category,
          type,
          tags: parsedTags,
        });
      }

      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          type,
          category,
          content: content.trim(),
          summary: summary.trim(),
          tags: parsedTags,
          thumbnail: finalThumbnail,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        onNotify(data.message || 'লেখা প্রকাশ করা সম্ভব হয়নি।');
        return;
      }
      if (data.post) {
        await syncPostDirectToCloud(data.post);
      }

      onNotify(type === 'Blog' ? 'ব্লগটি স্থায়ীভাবে প্রকাশিত হয়েছে!' : 'আর্টিকেলটি স্থায়ীভাবে প্রকাশিত হয়েছে!');
      setTitle('');
      setSummary('');
      setContent('');
      setThumbnail('');
      setImportUrl('');
      await onSuccess();
      onClose();
    } catch {
      onNotify('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6 my-8 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-slate-900 dark:text-white">
                {type === 'Blog' ? 'নতুন ব্লগ লিখুন' : 'নতুন শিক্ষামূলক আর্টিকেল লিখুন'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                লেখক: <span className="font-semibold text-sky-600 dark:text-sky-400">{authorName}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Import Article directly from URL */}
        <div className="p-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-2">
          <label className="block text-xs font-bold text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
            <Link2 className="w-4 h-4" /> কোনো পছন্দের আর্টিকেলের লিংক দিলে পুরো আর্টিকেল থাম্বনেলসহ চলে আসবে
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              placeholder="https://example.com/interesting-article"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs sm:text-sm outline-none focus:border-sky-500"
            />
            <button
              type="button"
              onClick={handleImportFromUrl}
              disabled={importing}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50"
            >
              {importing ? 'আর্টিকেল আনা হচ্ছে...' : 'লিংক থেকে আর্টিকেল আনুন'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              লেখার ধরন বেছে নিন
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setType('Article')}
                className={`py-3 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition ${
                  type === 'Article'
                    ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>শিক্ষামূলক আর্টিকেল (Article)</span>
              </button>
              <button
                type="button"
                onClick={() => setType('Blog')}
                className={`py-3 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition ${
                  type === 'Blog'
                    ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>ব্লগ পোস্ট (Blog)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                শিরোনাম (Title) *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: এইচএসসি রসায়ন সহজ করার ৫টি প্রমাণিত কৌশল..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                ক্যাটাগরি
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold outline-none"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Hash className="w-3.5 h-3.5 text-amber-500" /> ট্যাগ ও হ্যাশট্যাগ (টপিক বা কীওয়ার্ড লিখুন)
              </span>
              <span className="text-[11px] font-normal text-slate-400">স্পেস বা কমা দিয়ে লিখুন</span>
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="#HSC26 #পদার্থবিজ্ঞান #StudyTips #গাইডলাইন"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-amber-400"
            />
            {parsedTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-2">
                {parsedTags.map((tag, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-sky-500" /> থাম্বনেল ছবি
              </span>
              <span className="text-[11px] text-slate-500">
                গ্যালারি থেকে দিন অথবা ওয়েবসাইট দিয়েই ব্যানার তৈরি করুন
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-center">
              <div className="w-full sm:w-56 aspect-video rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0">
                {thumbnail && isSafeUrl(thumbnail) ? (
                  <img src={thumbnail} alt="Thumbnail preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center p-3 text-slate-400">
                    <ImageIcon className="w-8 h-8 mx-auto mb-1 opacity-50" />
                    <p className="text-[11px]">কোনো থাম্বনেল নেই</p>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2.5 w-full">
                <label className="cursor-pointer w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-sky-500 bg-white dark:bg-slate-900 text-xs font-bold flex items-center justify-center gap-2 transition">
                  <Upload className="w-4 h-4 text-sky-500" />
                  <span>সরাসরি গ্যালারি থেকে থাম্বনেল আপলোড</span>
                  <input type="file" accept="image/*" onChange={handleThumbnailUpload} className="hidden" />
                </label>

                <button
                  type="button"
                  onClick={handleAutoGenerateThumbnail}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-600 hover:opacity-95 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-2 transition shadow-sm"
                >
                  <Wand2 className="w-4 h-4" />
                  <span>ওয়েবসাইট থেকেই থাম্বনেল তৈরি করুন</span>
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              সংক্ষিপ্ত সারসংক্ষেপ (Summary / Excerpt)
            </label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="পাঠকদের জন্য আর্টিকেলের ২-৩ লাইনের আকর্ষণীয় সারসংক্ষেপ..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
              পূর্ণ বিবরণ ও আর্টিকেল বডি *
            </label>
            <textarea
              required
              rows={8}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="এখানে আপনার আর্টিকেলের পূর্ণ বিষয়বস্তু, পয়েন্ট ও বিস্তারিত তথ্য লিখুন..."
              className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500 leading-relaxed font-sans"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition disabled:opacity-50 flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              <span>{submitting ? 'প্রকাশ হচ্ছে...' : type === 'Blog' ? 'ব্লগ প্রকাশ করুন' : 'আর্টিকেল প্রকাশ করুন'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
