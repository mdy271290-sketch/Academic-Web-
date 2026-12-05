import React, { useState, useEffect } from 'react';
import {
  X, ExternalLink, Download, User as UserIcon, Flag, Send,
  ShieldAlert, BookOpen, ShoppingBag, Briefcase, Code2, FileText, Palette, Eye, Calendar
} from 'lucide-react';
import { SkillSubmission, User } from '../types';
import { isSafeUrl } from '../utils/coverGenerator';

interface SkillDetailModalProps {
  submission: SkillSubmission | null;
  currentUser: User | null;
  authToken: string;
  onClose: () => void;
  onOpenPortfolio: (userId: string) => void;
  onRequireLogin: () => void;
  onNotify: (msg: string) => void;
}

function getYouTubeEmbedId(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') return parsed.pathname.slice(1).split('/')[0] || null;
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname === '/watch') return parsed.searchParams.get('v');
      if (parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/').filter(Boolean)[1] || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export const SkillDetailModal: React.FC<SkillDetailModalProps> = ({
  submission,
  currentUser,
  authToken,
  onClose,
  onOpenPortfolio,
  onRequireLogin,
  onNotify,
}) => {
  const [contactMessage, setContactMessage] = useState('');
  const [sendingContact, setSendingContact] = useState(false);
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState('কপিরাইট লঙ্ঘন / অন্যের কাজ');
  const [reportDetails, setReportDetails] = useState('');
  const [sendingReport, setSendingReport] = useState(false);

  useEffect(() => {
    if (!submission) return;
    fetch(`/api/skills/${submission.id}/view`, { method: 'POST' }).catch(() => {});
    setContactMessage('');
    setShowReportBox(false);
    setReportDetails('');
  }, [submission?.id]);

  if (!submission) return null;

  const youtubeId = getYouTubeEmbedId(submission.videoDemoUrl);

  const handleSendContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken) {
      onRequireLogin();
      return;
    }
    if (!contactMessage.trim()) return;
    setSendingContact(true);
    try {
      const res = await fetch(`/api/skills/${submission.id}/contact`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ message: contactMessage.trim() }),
      });
      const json = await res.json();
      if (json.success) {
        onNotify(json.message);
        setContactMessage('');
      } else {
        onNotify(json.message || 'বার্তা পাঠানো যায়নি।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setSendingContact(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken) {
      onRequireLogin();
      return;
    }
    setSendingReport(true);
    try {
      const res = await fetch(`/api/skills/${submission.id}/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        onNotify(json.message);
        setShowReportBox(false);
        setReportDetails('');
      } else {
        onNotify(json.message || 'রিপোর্ট পাঠানো যায়নি।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে।');
    } finally {
      setSendingReport(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-6 max-h-[90vh] flex flex-col animate-modal-enter">
        {/* Top Media Header */}
        <div className="relative bg-slate-950 shrink-0">
          {youtubeId ? (
            <div className="aspect-video w-full">
              <iframe
                src={`https://www.youtube.com/embed/${youtubeId}`}
                title={submission.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : submission.coverImage && isSafeUrl(submission.coverImage) ? (
            <div className="aspect-video max-h-72 w-full overflow-hidden">
              <img src={submission.coverImage} alt={submission.title} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="h-28 bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 flex items-center px-6">
              <span className="text-xs font-bold text-sky-400">{submission.categoryName} · {submission.specificSkill}</span>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-xl bg-slate-950/75 text-white flex items-center justify-center hover:bg-slate-900"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 sm:p-8 space-y-6 overflow-y-auto">
          {/* Clean Metadata & Title */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-bold text-sky-600 dark:text-sky-400">{submission.workType}</span>
              <span aria-hidden="true">·</span>
              <span>{submission.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{submission.specificSkill}</span>
              <span aria-hidden="true">·</span>
              <span>{submission.workStatus}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {submission.views || 0}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white leading-snug">
              {submission.title}
            </h2>
          </div>

          {/* Author Strip -> Opens Student Portfolio */}
          <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-y border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPortfolio(submission.ownerId);
              }}
              className="flex items-center gap-3 text-left group"
            >
              <div className="w-11 h-11 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                {submission.ownerAvatar && isSafeUrl(submission.ownerAvatar) ? (
                  <img src={submission.ownerAvatar} alt={submission.ownerName} className="w-full h-full object-cover" />
                ) : (
                  <UserIcon className="w-5 h-5 text-slate-400" />
                )}
              </div>
              <div>
                <p className="font-bold text-sm text-slate-900 dark:text-white group-hover:text-sky-500 transition">
                  {submission.ownerName}
                </p>
                <p className="text-xs text-slate-500">
                  {submission.ownerClass} {submission.ownerInstitution ? `· ${submission.ownerInstitution}` : ''} · পোর্টফোলিও দেখুন →
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 text-xs">
              {submission.completedDate && (
                <span className="text-slate-500 inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> {submission.completedDate}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowReportBox(!showReportBox)}
                className="px-3 py-1.5 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 font-bold inline-flex items-center gap-1"
              >
                <Flag className="w-3.5 h-3.5" /> রিপোর্ট
              </button>
            </div>
          </div>

          {/* Moderation Report Box */}
          {showReportBox && (
            <form onSubmit={handleReportSubmit} className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/5 space-y-3">
              <p className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" /> অনুপযুক্ত বা কপিরাইট লঙ্ঘনকারী পোস্ট রিপোর্ট করুন
              </p>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
              >
                <option value="কপিরাইট লঙ্ঘন / অন্যের কাজ">কপিরাইট লঙ্ঘন / অন্যের কাজ</option>
                <option value="প্রতারণামূলক বা মিথ্যা তথ্য">প্রতারণামূলক বা মিথ্যা তথ্য</option>
                <option value="অনুপযুক্ত বা অবৈধ পণ্য/সার্ভিস">অনুপযুক্ত বা অবৈধ পণ্য/সার্ভিস</option>
                <option value="সংবেদনশীল ব্যক্তিগত তথ্য প্রকাশ">সংবেদনশীল ব্যক্তিগত তথ্য প্রকাশ</option>
              </select>
              <textarea
                rows={2}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="বিস্তারিত কারণ লিখুন..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
              <button
                type="submit"
                disabled={sendingReport}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                {sendingReport ? 'পাঠানো হচ্ছে...' : 'রিপোর্ট জমা দিন'}
              </button>
            </form>
          )}

          {/* Description */}
          <div className="space-y-2">
            <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">বিস্তারিত বিবরণ</h4>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {submission.description}
            </p>
          </div>

          {/* Type-Specific Details */}
          {submission.bookDetails && (
            <div className="p-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-3">
              <h4 className="font-extrabold text-sm text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <BookOpen className="w-4 h-4" /> প্রকাশিত বইয়ের তথ্য
              </h4>
              <div className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                <p><strong>বইয়ের নাম:</strong> {submission.bookDetails.bookTitle}</p>
                <p><strong>লেখক:</strong> {submission.bookDetails.authorName}</p>
                {submission.bookDetails.bookCategory && <p><strong>ক্যাটাগরি:</strong> {submission.bookDetails.bookCategory}</p>}
                {submission.bookDetails.publishDate && <p><strong>প্রকাশের তারিখ:</strong> {submission.bookDetails.publishDate}</p>}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {submission.bookDetails.pdfFile && isSafeUrl(submission.bookDetails.pdfFile) && (
                  <a
                    href={submission.bookDetails.pdfFile}
                    download={`${submission.bookDetails.bookTitle || submission.title}.pdf`}
                    className="px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> বইয়ের PDF ডাউনলোড
                  </a>
                )}
                {submission.bookDetails.readLink && isSafeUrl(submission.bookDetails.readLink) && (
                  <a
                    href={submission.bookDetails.readLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> অনলাইনে পড়ুন
                  </a>
                )}
              </div>
            </div>
          )}

          {submission.productDetails && (
            <div className="p-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4" /> পণ্য ও ব্যবসায়িক তথ্য
                </h4>
                <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {submission.productDetails.price > 0 ? `৳${submission.productDetails.price}` : 'আলোচনা সাপেক্ষে'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
                <p><strong>পণ্যের নাম:</strong> {submission.productDetails.productName}</p>
                {submission.productDetails.businessName && <p><strong>ব্যবসা/ব্র্যান্ড:</strong> {submission.productDetails.businessName}</p>}
                <p><strong>প্রাপ্যতা:</strong> {submission.productDetails.availability}</p>
                {submission.productDetails.deliveryInfo && <p><strong>ডেলিভারি তথ্য:</strong> {submission.productDetails.deliveryInfo}</p>}
                {submission.productDetails.contactChannel && <p className="sm:col-span-2"><strong>যোগাযোগের মাধ্যম:</strong> {submission.productDetails.contactChannel}</p>}
              </div>
              <p className="text-[11px] text-slate-500">
                * এটি পণ্যের প্রদর্শনী। আগ্রহী হলে নিচের নিরাপদ বার্তা বক্সের মাধ্যমে শিক্ষার্থীর সাথে যোগাযোগ করুন।
              </p>
            </div>
          )}

          {submission.serviceDetails && (
            <div className="p-5 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-sm text-sky-700 dark:text-sky-400 flex items-center gap-2">
                  <Briefcase className="w-4 h-4" /> সার্ভিস বিবরণ
                </h4>
                <span className="text-sm font-extrabold text-sky-600 dark:text-sky-400 tabular-nums">
                  {submission.serviceDetails.priceAmount
                    ? `৳${submission.serviceDetails.priceAmount} (${submission.serviceDetails.pricingType})`
                    : submission.serviceDetails.pricingType}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
                <p><strong>সার্ভিস:</strong> {submission.serviceDetails.serviceName}</p>
                <p><strong>অবস্থা:</strong> {submission.serviceDetails.availability}</p>
                {submission.serviceDetails.deliveryTime && <p><strong>ডেলিভারি সময়:</strong> {submission.serviceDetails.deliveryTime}</p>}
                {submission.serviceDetails.experience && <p><strong>অভিজ্ঞতা:</strong> {submission.serviceDetails.experience}</p>}
              </div>
            </div>
          )}

          {submission.projectDetails && (
            <div className="p-5 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 space-y-3">
              <h4 className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                <Code2 className="w-4 h-4" /> প্রজেক্ট ও প্রযুক্তি
              </h4>
              <div className="text-xs space-y-1.5 text-slate-700 dark:text-slate-300">
                <p><strong>প্রজেক্টের নাম:</strong> {submission.projectDetails.projectName}</p>
                {submission.projectDetails.techStack && <p><strong>ব্যবহৃত প্রযুক্তি:</strong> {submission.projectDetails.techStack}</p>}
                <p><strong>অবস্থা:</strong> {submission.projectDetails.projectStatus}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {submission.projectDetails.liveDemoUrl && isSafeUrl(submission.projectDetails.liveDemoUrl) && (
                  <a href={submission.projectDetails.liveDemoUrl} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center gap-1.5">
                    <ExternalLink className="w-3.5 h-3.5" /> লাইভ ডেমো
                  </a>
                )}
                {submission.projectDetails.githubOrPortfolioUrl && isSafeUrl(submission.projectDetails.githubOrPortfolioUrl) && (
                  <a href={submission.projectDetails.githubOrPortfolioUrl} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 text-xs font-bold inline-flex items-center gap-1.5">
                    <ExternalLink className="w-3.5 h-3.5" /> GitHub / পোর্টফোলিও
                  </a>
                )}
              </div>
            </div>
          )}

          {submission.writingDetails && submission.writingDetails.fullContent && (
            <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
              <h4 className="font-extrabold text-sm flex items-center gap-2">
                <FileText className="w-4 h-4 text-sky-500" /> {submission.writingDetails.writingTitle || submission.title}
              </h4>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {submission.writingDetails.fullContent}
              </p>
            </div>
          )}

          {submission.designMediaDetails && (
            <div className="p-5 rounded-2xl border border-rose-500/30 bg-rose-500/5 space-y-2 text-xs">
              <h4 className="font-extrabold text-sm text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <Palette className="w-4 h-4" /> ডিজাইন ও মিডিয়া বিবরণ
              </h4>
              <p><strong>ধরন:</strong> {submission.designMediaDetails.designType}</p>
              {submission.designMediaDetails.softwareUsed && <p><strong>ব্যবহৃত সফটওয়্যার:</strong> {submission.designMediaDetails.softwareUsed}</p>}
              {submission.designMediaDetails.portfolioLink && isSafeUrl(submission.designMediaDetails.portfolioLink) && (
                <a href={submission.designMediaDetails.portfolioLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-rose-500 font-bold hover:underline">
                  <ExternalLink className="w-3.5 h-3.5" /> পোর্টফোলিও দেখুন
                </a>
              )}
            </div>
          )}

          {/* Gallery Images */}
          {Array.isArray(submission.galleryImages) && submission.galleryImages.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-extrabold">কাজের গ্যালারি</h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {submission.galleryImages.map((img, i) =>
                  isSafeUrl(img) ? (
                    <div key={i} className="aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                      <img src={img} alt={`${submission.title} ${i + 1}`} className="w-full h-full object-cover" />
                    </div>
                  ) : null
                )}
              </div>
            </div>
          )}

          {/* Links & Proof */}
          {(submission.portfolioUrl || submission.videoDemoUrl || submission.proofSample) && (
            <div className="flex flex-wrap gap-2">
              {submission.portfolioUrl && isSafeUrl(submission.portfolioUrl) && (
                <a href={submission.portfolioUrl} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5" /> ওয়েবসাইট / পোর্টফোলিও
                </a>
              )}
              {submission.videoDemoUrl && isSafeUrl(submission.videoDemoUrl) && !youtubeId && (
                <a href={submission.videoDemoUrl} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5" /> ভিডিও ডেমো দেখুন
                </a>
              )}
              {submission.proofSample && isSafeUrl(submission.proofSample) && (
                <a
                  href={submission.proofSample}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={submission.proofSample.startsWith('data:') ? 'proof.pdf' : undefined}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> কাজের প্রমাণ / নমুনা
                </a>
              )}
            </div>
          )}

          {/* Safe In-Platform Contact Form */}
          <form onSubmit={handleSendContact} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
            <h4 className="font-bold text-sm">শিক্ষার্থীর সাথে নিরাপদ যোগাযোগ করুন</h4>
            <p className="text-[11px] text-slate-500">
              গোপনীয়তা সুরক্ষায় কোনো ফোন নম্বর বা ব্যক্তিগত ঠিকানা প্রকাশ করা হয় না। আপনার বার্তা সরাসরি শিক্ষার্থীর অ্যাকাউন্টে পৌঁছাবে।
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="এই কাজ, সার্ভিস বা পণ্য সম্পর্কে আপনার প্রশ্ন লিখুন..."
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={sendingContact}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-3.5 h-3.5" /> {sendingContact ? 'পাঠানো হচ্ছে...' : 'বার্তা পাঠান'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
