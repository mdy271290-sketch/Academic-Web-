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
  price: number;
  isFree: boolean;
  cover: string;
  pdfData?: string;
  description: string;
  status: string;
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
  itemId: string;
  itemType: 'course' | 'book' | 'batch';
  itemTitle: string;
  amount: number;
  method: string;
  trxId: string;
  date: string;
  status: string;
}

export interface Post {
  id: string;
  title: string;
  author: string;
  date: string;
  category: string;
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
}

export interface PublicState {
  academySettings: AcademySettings;
  courses: Course[];
  academicBooks: AcademicBook[];
  readerBooks: ReaderBook[];
  resources: Resource[];
  offlineBranches: OfflineBranch[];
  offlineBatches: OfflineBatch[];
  exams: Exam[];
  posts: Post[];
  notifications: NotificationItem[];
  teachers: PublicTeacher[];
  students: PublicStudent[];
  stats: {
    totalStudents: number;
    totalTeachers: number;
    totalCourses: number;
    totalBooks: number;
  };
}
