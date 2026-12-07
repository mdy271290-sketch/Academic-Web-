export type UserRole = 'Student' | 'Teacher' | 'Admin';

export interface UserPrivacy {
  showProfilePublicly: boolean;
  showAvatarPublicly: boolean;
  showInstitution: boolean;
  showAchievements: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  fatherName: string;
  motherName: string;
  institution: string;
  classLevel: string;
  department: 'Science' | 'Arts' | 'Commerce' | 'Humanities';
  board: string;
  session: string;
  address: string;
  avatar: string;
  coverPhoto?: string;
  bio: string;
  dreams: string;
  bestSubjects: string[];
  skills: string[];
  achievements: string[];
  designation?: string;
  experience?: string;
  qualifications?: string;
  subjects?: string[];
  enrolledCourses: string[];
  purchasedBooks: string[];
  enrolledBatches: string[];
  guardianConsent: boolean;
  privacy: UserPrivacy;
  createdAt?: string;
}

export interface PublicTeacher {
  id: string;
  name: string;
  avatar: string;
  institution: string;
  designation: string;
  experience: string;
  qualifications: string;
  subjects: string[];
  bio: string;
  achievements: string[];
}

export interface PublicStudent {
  id: string;
  name: string;
  avatar: string;
  coverPhoto?: string;
  institution: string;
  classLevel: string;
  department: string;
  board: string;
  session: string;
  bio: string;
  dreams: string;
  bestSubjects: string[];
  skills: string[];
  achievements: string[];
}

export interface Course {
  id: string;
  title: string;
  category: string;
  instructor: string;
  instructorId: string;
  thumbnail: string;
  price: number;
  originalPrice: number;
  lessonsCount: number;
  duration: string;
  description: string;
  curriculum: { title: string; duration: string; lessons: number }[];
  status: string;
}

export interface AcademicBook {
  id: string;
  title: string;
  author: string;
  publisher: string;
  subject: string;
  class: string;
  sector?: 'একাডেমিক বই' | 'একাডেমিক ই-বুক' | 'পিডিএফ' | 'হার্ডকভার';
  price: number;
  isFree: boolean;
  cover: string;
  pdfData?: string;
  description: string;
  status: string;
}

export interface VideoClass {
  id: string;
  title: string;
  youtubeUrl: string;
  videoId: string;
  thumbnail: string;
  subject: string;
  instructor: string;
  description?: string;
  duration?: string;
  playlistId?: string;
  playlistTitle?: string;
  playlistOrder?: number;
  createdAt?: string;
}

export interface YoutubePlaylistRecord {
  id: string;
  playlistId: string;
  title: string;
  channelTitle?: string;
  thumbnail?: string;
  youtubeUrl: string;
  targetSection: 'video-classes' | 'entertainment';
  categoryId?: string;
  subject?: string;
  instructor?: string;
  totalCount: number;
  importedCount: number;
  lastUpdatedAt: string;
  createdAt: string;
}

export interface ClothProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  originalPrice?: number;
  sizes: string[];
  color: string;
  image: string;
  description: string;
  inStock: boolean;
  createdAt?: string;
}

export interface ReaderBook {
  id: string;
  title: string;
  author: string;
  publisher: string;
  category: string;
  type: string;
  cover: string;
  description: string;
  content: string;
  pdfData?: string;
  externalUrl?: string;
  downloads: number;
  addedBy: string;
}

export interface OfflineBranch {
  id: string;
  name: string;
  address: string;
  phone: string;
  rooms: string;
  notice?: string;
}

export interface OfflineBatch {
  id: string;
  name: string;
  branch: string;
  room: string;
  instructor: string;
  schedule: string;
  capacity: number;
  enrolled: number;
  monthlyFee: number;
  status: string;
}

export interface ExamQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex?: number;
}

export interface Exam {
  id: string;
  title: string;
  subject: string;
  totalMarks: number;
  durationMinutes: number;
  questions: ExamQuestion[];
  createdBy?: string;
  status: string;
}

export interface Resource {
  id: string;
  title: string;
  category: string;
  class: string;
  size: string;
  content?: string;
  fileData?: string;
  downloads: number;
  date: string;
}

export interface Payment {
  id: string;
  userId: string;
  userName: string;
  userPhone?: string;
  itemId: string;
  itemType: 'course' | 'book' | 'batch' | 'cloth';
  itemTitle: string;
  amount: number;
  method: string;
  trxId: string;
  size?: string;
  deliveryAddress?: string;
  date: string;
  status: string;
}

export interface CustomerInquiry {
  id: string;
  name: string;
  phone: string;
  email?: string;
  inquiryType: string;
  subject?: string;
  message: string;
  status: 'New' | 'Contacted' | 'Resolved';
  adminNote?: string;
  date: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Post {
  id: string;
  title: string;
  author: string;
  authorId?: string;
  authorRole?: string;
  authorAvatar?: string;
  date: string;
  category: string;
  type?: 'Article' | 'Blog';
  summary?: string;
  thumbnail?: string;
  tags?: string[];
  status?: string;
  reads?: number;
  content: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  audience: string;
  date: string;
}

export interface AcademySettings {
  name: string;
  tagline: string;
  logo: string;
  heroCover: string;
  hotline: string;
  supportEmail: string;
  mainAddress: string;
  aboutText: string;
  paymentBkash: string;
  paymentNagad: string;
  paymentRocket: string;
  paymentBank: string;
  bookAppUrl?: string;
  maleTeacherAvatar?: string;
  femaleTeacherAvatar?: string;
}

export type SkillWorkType =
  | 'সার্ভিস প্রদান'
  | 'পণ্য বিক্রি'
  | 'ফ্রিল্যান্সিং'
  | 'ব্যবসায়িক উদ্যোগ'
  | 'ডিজিটাল পণ্য'
  | 'বই প্রকাশ'
  | 'লেখালেখি'
  | 'প্রজেক্ট'
  | 'পেশাগত কাজ'
  | 'অন্যান্য';

export type SkillWorkStatus =
  | 'চলমান'
  | 'সম্পন্ন'
  | 'সার্ভিস চালু'
  | 'বিক্রয়ের জন্য উপলব্ধ'
  | 'প্রজেক্ট ডেমো'
  | 'বন্ধ';

export type SkillModerationStatus = 'Pending' | 'Approved' | 'Rejected' | 'Draft' | 'Archived';

export interface SkillCategoryGroup {
  id: string;
  code: string;
  nameBn: string;
  nameEn: string;
  skills: string[];
}

export interface CustomSkillRequest {
  id: string;
  userId: string;
  userName: string;
  categoryGroupId: string;
  categoryGroupName: string;
  skillName: string;
  reason?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdAt: string;
}

export interface SkillReport {
  id: string;
  submissionId: string;
  submissionTitle: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string;
  status: 'Open' | 'Reviewed' | 'Dismissed';
  createdAt: string;
}

export interface SkillSubmission {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  ownerClass: string;
  ownerInstitution: string;
  title: string;
  workType: SkillWorkType;
  categoryGroupId: string;
  categoryName: string;
  specificSkill: string;
  description: string;
  coverImage: string;
  galleryImages: string[];
  videoDemoUrl?: string;
  portfolioUrl?: string;
  completedDate?: string;
  workStatus: SkillWorkStatus;
  proofSample?: string;
  extraNotes?: string;
  declarationAccepted: boolean;
  guardianApproved?: boolean;
  safeContactNote?: string;
  moderationStatus: SkillModerationStatus;
  moderationNote?: string;
  featured: boolean;
  views: number;
  // Dynamic Type-Specific Details
  bookDetails?: {
    bookTitle: string;
    authorName: string;
    bookCover?: string;
    bookDescription?: string;
    bookCategory?: string;
    pdfFile?: string;
    publishDate?: string;
    readLink?: string;
  };
  productDetails?: {
    productName: string;
    productImage?: string;
    productDescription?: string;
    productCategory?: string;
    price: number;
    availability: string;
    businessName?: string;
    deliveryInfo?: string;
    contactChannel?: string;
  };
  serviceDetails?: {
    serviceName: string;
    serviceDescription?: string;
    pricingType: string;
    priceAmount?: number;
    workSample?: string;
    deliveryTime?: string;
    availability: string;
    experience?: string;
  };
  projectDetails?: {
    projectName: string;
    techStack: string;
    projectDescription?: string;
    screenshot?: string;
    liveDemoUrl?: string;
    githubOrPortfolioUrl?: string;
    projectStatus: string;
  };
  writingDetails?: {
    writingTitle: string;
    writingCategory: string;
    fullContent: string;
    coverImage?: string;
    authorName?: string;
    publishDate?: string;
  };
  designMediaDetails?: {
    workName: string;
    designType: string;
    mediaUrl?: string;
    softwareUsed?: string;
    workDescription?: string;
    portfolioLink?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export type EntertainmentVideoSource = 'youtube' | 'upload';
export type EntertainmentPublishStatus = 'Published' | 'Draft';

export interface EntertainmentCategory {
  id: string;
  slug: string;
  nameBn: string;
  nameEn: string;
  sectionKey: 'animation' | 'series' | 'skills' | 'documentary' | 'inspiration' | 'general';
  description?: string;
  subTopics: string[];
}

export interface EntertainmentVideo {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  videoSource: EntertainmentVideoSource;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  storageUrl?: string;
  categoryId: string;
  categoryName?: string;
  subTopic?: string;
  duration: string;
  language: string;
  releaseDate: string;
  publishStatus: EntertainmentPublishStatus;
  featuredStatus: boolean;
  trendingStatus: boolean;
  recommendedStatus: boolean;
  seriesId?: string;
  episodeNumber?: number;
  playlistId?: string;
  playlistTitle?: string;
  playlistOrder?: number;
  views: number;
  createdAt: string;
  updatedAt: string;
}

export interface EntertainmentSeries {
  id: string;
  title: string;
  description: string;
  coverImage: string;
  categoryId: string;
  categoryName?: string;
  subTopic?: string;
  language: string;
  publishStatus: EntertainmentPublishStatus;
  featuredStatus: boolean;
  trendingStatus: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EntertainmentEpisode {
  id: string;
  seriesId: string;
  episodeNumber: number;
  title: string;
  description: string;
  thumbnailUrl: string;
  videoSource: EntertainmentVideoSource;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  storageUrl?: string;
  duration: string;
  publishStatus: EntertainmentPublishStatus;
  views: number;
  createdAt: string;
  updatedAt: string;
}

export interface EntertainmentFeaturedContent {
  heroMode: 'default' | 'video' | 'series';
  heroVideoId?: string;
  heroSeriesId?: string;
  customHeadline?: string;
  customSubtitle?: string;
  customBackdropUrl?: string;
}

export interface EntertainmentWatchHistory {
  id: string;
  userId: string;
  itemType: 'video' | 'episode';
  itemId: string;
  seriesId?: string;
  title: string;
  thumbnailUrl: string;
  categoryName?: string;
  progressSeconds: number;
  durationSeconds: number;
  completed: boolean;
  watchedAt: string;
}

export interface EntertainmentBookmark {
  id: string;
  userId: string;
  itemType: 'video' | 'series' | 'episode';
  itemId: string;
  listType: 'saved' | 'watch_later';
  createdAt: string;
}

export interface PublicState {
  academySettings: AcademySettings;
  courses: Course[];
  academicBooks: AcademicBook[];
  readerBooks: ReaderBook[];
  videoClasses: VideoClass[];
  clothProducts: ClothProduct[];
  resources: Resource[];
  offlineBranches: OfflineBranch[];
  offlineBatches: OfflineBatch[];
  exams: Exam[];
  posts: Post[];
  notifications: NotificationItem[];
  teachers: PublicTeacher[];
  students: PublicStudent[];
  skillCategories: SkillCategoryGroup[];
  skillSubmissions: SkillSubmission[];
  entertainmentCategories?: EntertainmentCategory[];
  entertainmentVideos?: EntertainmentVideo[];
  entertainmentSeries?: EntertainmentSeries[];
  entertainmentEpisodes?: EntertainmentEpisode[];
  entertainmentFeaturedContent?: EntertainmentFeaturedContent;
  youtubePlaylists?: YoutubePlaylistRecord[];
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalCourses: number;
    totalBooks: number;
    totalSkillWorks?: number;
    totalEntertainmentVideos?: number;
  };
}
