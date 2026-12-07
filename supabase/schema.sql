-- ============================================================================
-- Excellence Teaching Home — Complete Permanent Supabase PostgreSQL Schema
-- নির্দেশনা: আপনার Supabase Dashboard -> SQL Editor -> New Query তে গিয়ে
-- এই সম্পূর্ণ SQL কোডটি পেস্ট করে "Run" বাটনে ক্লিক করুন।
-- ============================================================================

-- ১. প্রাথমিক স্থায়ী স্টেট স্টোর (Vercel / Cloud Run রিস্টার্ট হলেও কখনো ডেটা মুছবে না)
CREATE TABLE IF NOT EXISTS public.academy_state (
  id TEXT PRIMARY KEY DEFAULT 'main',
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ২. প্রতিষ্ঠান সেটিংস ও যোগাযোগ তথ্য
CREATE TABLE IF NOT EXISTS public.academy_settings (
  id TEXT PRIMARY KEY DEFAULT 'main',
  name TEXT NOT NULL DEFAULT 'Excellence Teaching Home',
  tagline TEXT DEFAULT '',
  logo TEXT DEFAULT '',
  hero_cover TEXT DEFAULT '',
  hotline TEXT DEFAULT '',
  support_email TEXT DEFAULT '',
  main_address TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ৩. শিক্ষার্থী, শিক্ষক ও অ্যাডমিন প্রোফাইল
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  owner_uid TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  mobile TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'Student' CHECK (role IN ('Student', 'Teacher', 'Admin')),
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (lower(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);

-- ৪. অনলাইন ও অফলাইন কোর্স
CREATE TABLE IF NOT EXISTS public.courses (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  class_level TEXT DEFAULT '',
  price NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Published',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ৫. একাডেমিক বই
CREATE TABLE IF NOT EXISTS public.academic_books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  sector TEXT DEFAULT '',
  price NUMERIC DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Published',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ৬. রিডার অ্যাপ ই-বুক লাইব্রেরি (একাডেমিক পড়ার বাহিরে)
CREATE TABLE IF NOT EXISTS public.reader_books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT DEFAULT '',
  category TEXT DEFAULT '',
  downloads INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Published',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ৭. গুরুত্বপূর্ণ ভিডিও ক্লাস (YouTube প্লেলিস্ট ও একক ভিডিও)
CREATE TABLE IF NOT EXISTS public.video_classes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  youtube_url TEXT NOT NULL DEFAULT '',
  subject TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ৮. ক্লথ স্টোর / মার্চেন্ডাইজ পণ্য
CREATE TABLE IF NOT EXISTS public.cloth_products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT DEFAULT '',
  price NUMERIC NOT NULL DEFAULT 0,
  in_stock BOOLEAN NOT NULL DEFAULT TRUE,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ৯. ফ্রি রিসোর্স ও শিট
CREATE TABLE IF NOT EXISTS public.resources (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১০. অফলাইন শাখা ও ব্যাচ
CREATE TABLE IF NOT EXISTS public.offline_branches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.offline_batches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  branch_id TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১১. অনলাইন পরীক্ষা ও ফলাফল
CREATE TABLE IF NOT EXISTS public.exams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_results (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  score NUMERIC NOT NULL DEFAULT 0,
  total INTEGER NOT NULL DEFAULT 0,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১২. আর্টিকেল, ব্লগ ও নোটিফিকেশন
CREATE TABLE IF NOT EXISTS public.posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author_id TEXT DEFAULT '',
  type TEXT DEFAULT 'article',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  audience TEXT DEFAULT 'All',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১৩. এনরোলমেন্ট ও পেমেন্ট রেকর্ড
CREATE TABLE IF NOT EXISTS public.enrollments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'course',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  trx_id TEXT DEFAULT '',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১৪. গ্রাহকের প্রশ্ন, মেসেজ ও ভর্তি তথ্য (Customer Inquiries)
CREATE TABLE IF NOT EXISTS public.customer_inquiries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  inquiry_type TEXT DEFAULT 'সাধারণ তথ্য',
  status TEXT DEFAULT 'নতুন',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১৫. শিক্ষার্থীদের দক্ষতা ও উদ্যোক্তা হাব (Skills Hub)
CREATE TABLE IF NOT EXISTS public.skill_categories (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.skill_submissions (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  moderation_status TEXT NOT NULL DEFAULT 'Pending',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.custom_skill_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  skill_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Pending',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.skill_reports (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১৬. জ্ঞান ও বিনোদন (Knowledge & Entertainment Hub)
CREATE TABLE IF NOT EXISTS public.entertainment_categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.entertainment_videos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category_id TEXT DEFAULT '',
  publish_status TEXT NOT NULL DEFAULT 'Published',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.entertainment_series (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  publish_status TEXT NOT NULL DEFAULT 'Published',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.entertainment_episodes (
  id TEXT PRIMARY KEY,
  series_id TEXT NOT NULL,
  title TEXT NOT NULL,
  publish_status TEXT NOT NULL DEFAULT 'Published',
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.entertainment_watch_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  watched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.entertainment_bookmarks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ১৭. অডিট লগ
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- অটোমেটিক updated_at ট্রিগার এবং Row Level Security (RLS) সুরক্ষা
-- (Serverless API routes SUPABASE_SERVICE_ROLE_KEY দিয়ে সব কাজ নিরাপদে করবে)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_academy_state_updated_at ON public.academy_state;
CREATE TRIGGER trg_academy_state_updated_at
  BEFORE UPDATE ON public.academy_state
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_academy_settings_updated_at ON public.academy_settings;
CREATE TRIGGER trg_academy_settings_updated_at
  BEFORE UPDATE ON public.academy_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Enable RLS across all tables
ALTER TABLE public.academy_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academy_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reader_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cloth_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_skill_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.skill_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entertainment_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entertainment_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entertainment_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entertainment_episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entertainment_watch_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entertainment_bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Public read policies ONLY for non-PII public catalog tables
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'academy_settings',
    'courses',
    'academic_books',
    'reader_books',
    'video_classes',
    'cloth_products',
    'resources',
    'offline_branches',
    'offline_batches',
    'posts',
    'notifications',
    'skill_categories',
    'entertainment_categories'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "public_read_%s" ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY "public_read_%s" ON public.%I FOR SELECT USING (true);', t, t);
  END LOOP;
END $$;
