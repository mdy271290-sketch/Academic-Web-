import React, { useState, useEffect, useMemo } from 'react';
import {
  Search, Plus, ArrowRight, User as UserIcon, Eye, Star,
  Briefcase, ShoppingBag, BookOpen, Code2, Palette, FileText, Layers
} from 'lucide-react';
import { SkillCategoryGroup, SkillSubmission, User } from '../types';
import { isSafeUrl } from '../utils/coverGenerator';

/** Unique, modern, minimal geometric emblem representing student skills, enterprise & growth */
export const SkillsHubIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
    <circle cx="12" cy="12" r="2.2" />
  </svg>
);

interface StudentSkillsHubProps {
  categories: SkillCategoryGroup[];
  initialSubmissions: SkillSubmission[];
  currentUser: User | null;
  onOpenSubmitModal: () => void;
  onSelectWork: (work: SkillSubmission) => void;
  onOpenPortfolio: (userId: string) => void;
}

const FILTER_TABS = [
  { id: 'all', label: 'সব কাজ' },
  { id: 'services', label: 'সার্ভিস' },
  { id: 'products', label: 'পণ্য' },
  { id: 'business', label: 'ব্যবসা' },
  { id: 'books', label: 'বই' },
  { id: 'tech', label: 'প্রযুক্তি' },
  { id: 'design', label: 'ডিজাইন' },
  { id: 'writing', label: 'লেখালেখি' },
  { id: 'other', label: 'অন্যান্য দক্ষতা' },
] as const;

export const StudentSkillsHub: React.FC<StudentSkillsHubProps> = ({
  categories,
  initialSubmissions,
  onOpenSubmitModal,
  onSelectWork,
  onOpenPortfolio,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryGroup, setSelectedCategoryGroup] = useState('All');
  const [activeFilterTab, setActiveFilterTab] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'popular'>('newest');
  const [page, setPage] = useState(1);
  const [works, setWorks] = useState<SkillSubmission[]>(initialSubmissions);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(initialSubmissions.length);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setWorks(initialSubmissions);
    setTotalCount(initialSubmissions.length);
  }, [initialSubmissions]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (selectedCategoryGroup !== 'All') params.set('categoryGroupId', selectedCategoryGroup);
        params.set('sort', sortBy);
        params.set('page', String(page));
        params.set('limit', '18');

        const res = await fetch(`/api/skills?${params.toString()}`, { signal: controller.signal });
        const json = await res.json();
        if (json.success) {
          setWorks(json.items || []);
          setTotalCount(json.total || 0);
          setTotalPages(json.totalPages || 1);
        }
      } catch {
        // ignore abort or offline fallback to initialSubmissions
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, selectedCategoryGroup, sortBy, page, initialSubmissions]);

  const displayedWorks = useMemo(() => {
    if (activeFilterTab === 'all') return works;
    return works.filter((w) => {
      if (activeFilterTab === 'services') {
        return ['সার্ভিস প্রদান', 'ফ্রিল্যান্সিং', 'পেশাগত কাজ'].includes(w.workType);
      }
      if (activeFilterTab === 'products') {
        return ['পণ্য বিক্রি', 'ডিজিটাল পণ্য'].includes(w.workType);
      }
      if (activeFilterTab === 'business') {
        return w.workType === 'ব্যবসায়িক উদ্যোগ' || w.categoryGroupId === 'cat-F' || w.categoryGroupId === 'cat-K' || w.categoryGroupId === 'cat-N';
      }
      if (activeFilterTab === 'books') {
        return w.workType === 'বই প্রকাশ';
      }
      if (activeFilterTab === 'tech') {
        return w.workType === 'প্রজেক্ট' || ['cat-B', 'cat-I'].includes(w.categoryGroupId);
      }
      if (activeFilterTab === 'design') {
        return ['cat-A', 'cat-C', 'cat-D', 'cat-O'].includes(w.categoryGroupId);
      }
      if (activeFilterTab === 'writing') {
        return w.workType === 'লেখালেখি' || w.categoryGroupId === 'cat-E';
      }
      return w.workType === 'অন্যান্য' || ['cat-J', 'cat-L', 'cat-M', 'cat-P'].includes(w.categoryGroupId);
    });
  }, [works, activeFilterTab]);

  const featuredWorks = useMemo(
    () => initialSubmissions.filter((w) => w.featured).slice(0, 3),
    [initialSubmissions]
  );

  const uniqueCreators = useMemo(() => {
    const map = new Map<string, { id: string; name: string; avatar: string; classLevel: string; skill: string; count: number }>();
    for (const w of initialSubmissions) {
      const existing = map.get(w.ownerId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(w.ownerId, {
          id: w.ownerId,
          name: w.ownerName,
          avatar: w.ownerAvatar,
          classLevel: w.ownerClass,
          skill: w.specificSkill,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).slice(0, 8);
  }, [initialSubmissions]);

  return (
    <div className="space-y-10">
      {/* Hero Section */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 lg:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="space-y-4 max-w-2xl">
          <div className="flex items-center gap-2.5 text-xs font-bold text-sky-600 dark:text-sky-400">
            <SkillsHubIcon className="w-5 h-5 shrink-0" />
            <span>Student Skills &amp; Entrepreneurship · শিখছি, দক্ষ হচ্ছি, কাজ করছি এবং নিজের পরিচয় তৈরি করছি।</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.18]">
            প্রতিটি শিক্ষার্থীর মাঝেই রয়েছে নিজের পরিচয় গড়ার সম্ভাবনা।
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            তোমার দক্ষতা, কাজ, ব্যবসা, সার্ভিস ও উদ্যোগ সবার সামনে তুলে ধরো।
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenSubmitModal}
              className="px-6 py-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              <span>নিজের কাজ প্রকাশ করো</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveFilterTab('services')}
              className="px-5 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-sky-500 text-sm font-bold inline-flex items-center gap-2 transition"
            >
              <span>সার্ভিস ও পণ্য দেখুন</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Clean Summary Grid */}
        <div className="grid grid-cols-2 gap-3 shrink-0 lg:w-80">
          {[
            { label: 'মোট দক্ষতার বিভাগ', val: `${categories.length}টি`, icon: Layers },
            { label: 'প্রকাশিত কাজ ও উদ্যোগ', val: `${totalCount}টি`, icon: Briefcase },
            { label: 'দক্ষ শিক্ষার্থী', val: `${uniqueCreators.length}জন`, icon: UserIcon },
            { label: 'সার্ভিস, পণ্য ও প্রজেক্ট', val: 'সক্রিয়', icon: ShoppingBag },
          ].map((stat, i) => (
            <div key={i} className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1">
              <stat.icon className="w-4 h-4 text-sky-500" />
              <p className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">{stat.val}</p>
              <p className="text-[11px] text-slate-500">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Student Works (Admin Highlighted) */}
      {featuredWorks.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-500" /> নির্বাচিত ফিচারড কাজসমূহ
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {featuredWorks.map((fw) => (
              <div
                key={fw.id}
                onClick={() => onSelectWork(fw)}
                className="cursor-pointer rounded-2xl border border-amber-500/40 bg-white dark:bg-slate-900 overflow-hidden hover:border-amber-500 transition flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden">
                    {fw.coverImage && isSafeUrl(fw.coverImage) ? (
                      <img src={fw.coverImage} alt={fw.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs font-bold text-amber-500">
                        {fw.specificSkill}
                      </div>
                    )}
                  </div>
                  <div className="p-5 space-y-1.5">
                    <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      ফিচারড · {fw.workType} · {fw.specificSkill}
                    </p>
                    <h3 className="font-bold text-base line-clamp-1">{fw.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2">{fw.description}</p>
                  </div>
                </div>
                <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-bold">{fw.ownerName}</span>
                  <span className="text-sky-600 dark:text-sky-400 font-bold">বিস্তারিত →</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search, Category Selector & Filter Bar */}
      <section className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="শিক্ষার্থীর নাম, দক্ষতা, কাজ, সার্ভিস বা পণ্যের নাম..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm outline-none focus:border-sky-500"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedCategoryGroup}
              onChange={(e) => {
                setSelectedCategoryGroup(e.target.value);
                setPage(1);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-semibold outline-none focus:border-sky-500"
            >
              <option value="All">সকল ক্যাটাগরি (A–P)</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.code}. {cat.nameBn} ({cat.nameEn})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex gap-2">
            <button
              type="button"
              onClick={() => { setSortBy('newest'); setPage(1); }}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition ${
                sortBy === 'newest'
                  ? 'bg-sky-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
              }`}
            >
              নতুন প্রকাশিত
            </button>
            <button
              type="button"
              onClick={() => { setSortBy('popular'); setPage(1); }}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition ${
                sortBy === 'popular'
                  ? 'bg-sky-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
              }`}
            >
              জনপ্রিয় কাজ
            </button>
          </div>
        </div>

        {/* Interactive Work Type Filter Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveFilterTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                activeFilterTab === tab.id
                  ? 'bg-slate-900 dark:bg-sky-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-sky-500'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Main Works Grid */}
      {loading && works.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <div className="w-10 h-10 border-4 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-500">শিক্ষার্থীদের কাজ ও দক্ষতা লোড হচ্ছে...</p>
        </div>
      ) : displayedWorks.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-4">
          <SkillsHubIcon className="w-10 h-10 text-sky-500 mx-auto" />
          <div className="space-y-1">
            <p className="font-extrabold text-base">এই বিভাগে এখনো কোনো অনুমোদিত কাজ প্রকাশিত হয়নি</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              শিক্ষার্থী হিসেবে লগইন করে তোমার নিজের দক্ষতা, সার্ভিস, পণ্য, ব্যবসা, বই বা প্রজেক্ট প্রকাশ করো। অ্যাডমিন অনুমোদনের পর তা এখানে সবার জন্য উন্মুক্ত হবে।
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSubmitModal}
            className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> প্রথম কাজ প্রকাশ করুন
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedWorks.map((work) => (
              <article
                key={work.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between hover:border-sky-500 transition"
              >
                <div>
                  <div
                    onClick={() => onSelectWork(work)}
                    className="aspect-video bg-slate-100 dark:bg-slate-950 overflow-hidden cursor-pointer relative"
                  >
                    {work.coverImage && isSafeUrl(work.coverImage) ? (
                      <img src={work.coverImage} alt={work.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-4 text-center gap-2">
                        {work.workType === 'বই প্রকাশ' ? (
                          <BookOpen className="w-8 h-8 text-amber-500" />
                        ) : work.workType === 'প্রজেক্ট' ? (
                          <Code2 className="w-8 h-8 text-indigo-500" />
                        ) : ['পণ্য বিক্রি', 'ব্যবসায়িক উদ্যোগ'].includes(work.workType) ? (
                          <ShoppingBag className="w-8 h-8 text-emerald-500" />
                        ) : work.workType === 'লেখালেখি' ? (
                          <FileText className="w-8 h-8 text-sky-500" />
                        ) : (
                          <Palette className="w-8 h-8 text-sky-500" />
                        )}
                        <span className="text-xs font-bold text-slate-500">{work.specificSkill}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-bold text-sky-600 dark:text-sky-400 truncate pr-2">
                        {work.workType} · {work.specificSkill}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Eye className="w-3.5 h-3.5" /> {work.views || 0}
                      </span>
                    </div>
                    <h3
                      onClick={() => onSelectWork(work)}
                      className="font-bold text-base text-slate-900 dark:text-white leading-snug line-clamp-2 cursor-pointer hover:text-sky-500 transition"
                    >
                      {work.title}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">{work.categoryName}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                      {work.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenPortfolio(work.ownerId)}
                    className="flex items-center gap-2 text-left min-w-0 group"
                  >
                    <div className="w-7 h-7 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      {work.ownerAvatar && isSafeUrl(work.ownerAvatar) ? (
                        <img src={work.ownerAvatar} alt={work.ownerName} className="w-full h-full object-cover" />
                      ) : (
                        <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </div>
                    <span className="text-xs font-bold truncate group-hover:text-sky-500 transition">
                      {work.ownerName}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectWork(work)}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0"
                  >
                    বিস্তারিত দেখুন
                  </button>
                </div>
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold disabled:opacity-40"
              >
                পূর্ববর্তী
              </button>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                পৃষ্ঠা {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold disabled:opacity-40"
              >
                পরবর্তী
              </button>
            </div>
          )}
        </div>
      )}

      {/* Active Student Portfolios Strip */}
      {uniqueCreators.length > 0 && (
        <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4">
          <div>
            <h2 className="text-xl font-extrabold">দক্ষ শিক্ষার্থীদের পোর্টফোলিও</h2>
            <p className="text-xs text-slate-500 mt-0.5">যেকোনো শিক্ষার্থীর প্রোফাইলে ক্লিক করে তাদের সম্পূর্ণ ডিজিটাল পোর্টফোলিও দেখুন</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {uniqueCreators.map((creator) => (
              <button
                key={creator.id}
                type="button"
                onClick={() => onOpenPortfolio(creator.id)}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-sky-500 text-left flex items-center gap-3 transition"
              >
                <div className="w-11 h-11 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                  {creator.avatar && isSafeUrl(creator.avatar) ? (
                    <img src={creator.avatar} alt={creator.name} className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon className="w-5 h-5 text-slate-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{creator.name}</p>
                  <p className="text-[11px] text-sky-600 dark:text-sky-400 truncate">{creator.skill}</p>
                  <p className="text-[11px] text-slate-500">{creator.count}টি প্রকাশিত কাজ →</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
