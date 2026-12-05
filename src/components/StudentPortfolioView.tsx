import React, { useState, useEffect } from 'react';
import {
  ArrowLeft, User as UserIcon, Share2, Award, Briefcase, ShoppingBag,
  BookOpen, Code2, FileText, Sparkles, Eye, Plus, CheckCircle2
} from 'lucide-react';
import { SkillSubmission, User } from '../types';
import { isSafeUrl } from '../utils/coverGenerator';

interface PortfolioProfile {
  id: string;
  name: string;
  role: string;
  avatar: string;
  coverPhoto: string;
  institution: string;
  classLevel: string;
  department: string;
  board: string;
  session: string;
  bio: string;
  dreams: string;
  skills: string[];
  bestSubjects: string[];
  achievements: string[];
  experience: string;
  qualifications: string;
}

interface StudentPortfolioViewProps {
  userId: string;
  currentUser: User | null;
  authToken: string;
  onBack: () => void;
  onSelectWork: (work: SkillSubmission) => void;
  onPublishNew: () => void;
  onNotify: (msg: string) => void;
}

export const StudentPortfolioView: React.FC<StudentPortfolioViewProps> = ({
  userId,
  currentUser,
  authToken,
  onBack,
  onSelectWork,
  onPublishNew,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<PortfolioProfile | null>(null);
  const [works, setWorks] = useState<SkillSubmission[]>([]);
  const [isOwnerView, setIsOwnerView] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'services' | 'products' | 'books' | 'projects' | 'writing'>('all');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadPortfolio();
  }, [userId, authToken]);

  const loadPortfolio = async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/skills/portfolio/${encodeURIComponent(userId)}`, { headers });
      const json = await res.json();
      if (json.success) {
        setProfile(json.profile);
        setWorks(json.works || []);
        setIsOwnerView(Boolean(json.isOwnerView));
      } else {
        setProfile(null);
      }
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}/?portfolio=${encodeURIComponent(userId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      onNotify('শেয়ারযোগ্য পোর্টফোলিও লিংক কপি হয়েছে!');
      setTimeout(() => setCopied(false), 3000);
    } catch {
      onNotify(`পোর্টফোলিও লিংক: ${url}`);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center space-y-3">
        <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-semibold text-slate-500">শিক্ষার্থীর ডিজিটাল পোর্টফোলিও লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-4">
        <UserIcon className="w-10 h-10 text-slate-400 mx-auto" />
        <p className="font-bold text-base">শিক্ষার্থীর পোর্টফোলিও পাওয়া যায়নি</p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" /> ফিরে যান
        </button>
      </div>
    );
  }

  const allSkills = Array.from(
    new Set([
      ...(profile.skills || []),
      ...works.map((w) => w.specificSkill).filter(Boolean),
    ])
  );

  const filteredWorks = works.filter((w) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'services') return ['সার্ভিস প্রদান', 'ফ্রিল্যান্সিং', 'পেশাগত কাজ'].includes(w.workType);
    if (activeTab === 'products') return ['পণ্য বিক্রি', 'ব্যবসায়িক উদ্যোগ', 'ডিজিটাল পণ্য'].includes(w.workType);
    if (activeTab === 'books') return w.workType === 'বই প্রকাশ';
    if (activeTab === 'projects') return w.workType === 'প্রজেক্ট';
    return w.workType === 'লেখালেখি' || w.workType === 'অন্যান্য';
  });

  const serviceCount = works.filter((w) => ['সার্ভিস প্রদান', 'ফ্রিল্যান্সিং', 'পেশাগত কাজ'].includes(w.workType)).length;
  const productCount = works.filter((w) => ['পণ্য বিক্রি', 'ব্যবসায়িক উদ্যোগ', 'ডিজিটাল পণ্য'].includes(w.workType)).length;
  const bookCount = works.filter((w) => w.workType === 'বই প্রকাশ').length;
  const projectCount = works.filter((w) => w.workType === 'প্রজেক্ট').length;

  return (
    <div className="space-y-8">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-2 hover:border-sky-500 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>দক্ষতা ও উদ্যোগ পাতায় ফিরুন</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="px-4 py-2 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 text-xs font-bold inline-flex items-center gap-2"
          >
            {copied ? <CheckCircle2 className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            <span>{copied ? 'লিংক কপি হয়েছে' : 'পোর্টফোলিও লিংক শেয়ার করুন'}</span>
          </button>
          {currentUser?.id === profile.id && (
            <button
              type="button"
              onClick={onPublishNew}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> নতুন কাজ যুক্ত করুন
            </button>
          )}
        </div>
      </div>

      {/* Portfolio Profile Hero Card */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="h-36 sm:h-48 w-full bg-gradient-to-r from-slate-900 via-sky-950 to-slate-900 relative overflow-hidden">
          {profile.coverPhoto && isSafeUrl(profile.coverPhoto) && (
            <img src={profile.coverPhoto} alt={profile.name} className="w-full h-full object-cover" />
          )}
        </div>
        <div className="p-6 sm:p-8 -mt-12 sm:-mt-16 relative flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-end gap-5">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl overflow-hidden bg-slate-100 dark:bg-slate-800 border-4 border-white dark:border-slate-900 shadow-lg flex items-center justify-center shrink-0">
              {profile.avatar && isSafeUrl(profile.avatar) ? (
                <img src={profile.avatar} alt={profile.name} className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-10 h-10 text-slate-400" />
              )}
            </div>
            <div className="space-y-1.5 sm:pb-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                {profile.name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                {profile.classLevel} · {profile.department} {profile.institution ? `· ${profile.institution}` : ''}
              </p>
              {profile.dreams && (
                <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  ভবিষ্যৎ লক্ষ্য: {profile.dreams}
                </p>
              )}
            </div>
          </div>

          {/* Summary Portfolio Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="px-4 py-2.5 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <p className="text-lg font-extrabold tabular-nums">{works.length}</p>
              <p className="text-[11px] text-slate-500">মোট কাজ</p>
            </div>
            <div className="px-4 py-2.5 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <p className="text-lg font-extrabold tabular-nums">{serviceCount}</p>
              <p className="text-[11px] text-slate-500">সার্ভিস</p>
            </div>
            <div className="px-4 py-2.5 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <p className="text-lg font-extrabold tabular-nums">{productCount}</p>
              <p className="text-[11px] text-slate-500">পণ্য ও ব্যবসা</p>
            </div>
            <div className="px-4 py-2.5 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <p className="text-lg font-extrabold tabular-nums">{projectCount + bookCount}</p>
              <p className="text-[11px] text-slate-500">প্রজেক্ট ও বই</p>
            </div>
          </div>
        </div>

        {/* Bio, Skills, Experience & Achievements */}
        <div className="px-6 sm:px-8 pb-8 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs sm:text-sm">
          <div className="space-y-2">
            <h3 className="font-extrabold text-slate-900 dark:text-white">সংক্ষিপ্ত পরিচিতি ও অভিজ্ঞতা</h3>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {profile.bio || 'দক্ষতা, সৃজনশীলতা এবং শেখার মাধ্যমে নিজের পেশাগত পরিচিতি গড়ে তুলছি।'}
            </p>
            {profile.experience && (
              <p className="text-xs text-sky-600 dark:text-sky-400 font-semibold">অভিজ্ঞতা: {profile.experience}</p>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-sky-500" /> দক্ষতাসমূহ
            </h3>
            {allSkills.length === 0 ? (
              <p className="text-xs text-slate-500">এখনো কোনো দক্ষতা যুক্ত করা হয়নি।</p>
            ) : (
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-semibold">
                {allSkills.join(' · ')}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-500" /> অর্জন ও সার্টিফিকেট
            </h3>
            {profile.achievements.length === 0 ? (
              <p className="text-xs text-slate-500">কোনো অর্জন এখনো যুক্ত করা হয়নি।</p>
            ) : (
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {profile.achievements.join(' · ')}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Portfolio Works Filter Tabs */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl sm:text-2xl font-extrabold">প্রকাশিত কাজ ও উদ্যোগসমূহ</h2>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'all', label: `সব কাজ (${works.length})` },
              { id: 'services', label: `সার্ভিস (${serviceCount})`, icon: Briefcase },
              { id: 'products', label: `পণ্য ও ব্যবসা (${productCount})`, icon: ShoppingBag },
              { id: 'books', label: `বই (${bookCount})`, icon: BookOpen },
              { id: 'projects', label: `প্রজেক্ট (${projectCount})`, icon: Code2 },
              { id: 'writing', label: 'লেখালেখি ও অন্যান্য', icon: FileText },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  activeTab === tab.id
                    ? 'bg-sky-600 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-500'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredWorks.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center space-y-2">
            <Sparkles className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="font-bold text-sm">এই ক্যাটাগরিতে এখনো কোনো কাজ প্রকাশিত হয়নি</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredWorks.map((w) => (
              <div
                key={w.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between hover:border-sky-500 transition"
              >
                <div>
                  <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                    {w.coverImage && isSafeUrl(w.coverImage) ? (
                      <img src={w.coverImage} alt={w.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-bold px-4 text-center">
                        {w.categoryName} · {w.specificSkill}
                      </div>
                    )}
                  </div>
                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-bold text-sky-600 dark:text-sky-400">{w.workType} · {w.specificSkill}</span>
                      <span className="inline-flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> {w.views || 0}</span>
                    </div>
                    <h3 className="font-bold text-base line-clamp-2">{w.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{w.description}</p>
                    {isOwnerView && w.moderationStatus !== 'Approved' && (
                      <p className="text-[11px] font-bold text-amber-500">অবস্থা: {w.moderationStatus}</p>
                    )}
                  </div>
                </div>
                <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {w.productDetails?.price
                      ? `৳${w.productDetails.price}`
                      : w.serviceDetails?.priceAmount
                      ? `৳${w.serviceDetails.priceAmount}`
                      : w.workStatus}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectWork(w)}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
                  >
                    বিস্তারিত দেখুন
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
