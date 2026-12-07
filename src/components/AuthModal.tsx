import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Mail, Phone, Lock, UserPlus, ArrowRight, Upload, CheckCircle2, KeyRound, Eye, EyeOff, Sparkles, GraduationCap, Plus } from 'lucide-react';
import { User } from '../types';
import { compressImageFileToDataUrl } from '../utils/coverGenerator';
import { CharacterAvatarModal } from './CharacterAvatarModal';
import { auth, signInWithFirebaseGoogle, AUTHORIZED_ADMIN_EMAILS } from '../firebase';
import { fetchMyUserProfileFromCloud, syncUserProfileDirectToCloud } from '../utils/cloudSync';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register';
  logoUrl: string;
  academyName: string;
  onClose: () => void;
  onSuccess: (token: string, user: User, message: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  logoUrl,
  academyName,
  onClose,
  onSuccess,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'otp' | 'recover'>(initialMode);
  const [loginMethod, setLoginMethod] = useState<'google' | 'email'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [requireAdminPass, setRequireAdminPass] = useState(false);
  const [requireAdminClaim, setRequireAdminClaim] = useState(false);

  // Mobile OTP state
  const [otpIdentifier, setOtpIdentifier] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [previewOtpHint, setPreviewOtpHint] = useState('');

  // Recovery state
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverOtp, setRecoverOtp] = useState('');
  const [recoverNewPassword, setRecoverNewPassword] = useState('');
  const [recoverSent, setRecoverSent] = useState(false);

  // Registration state
  const [registerRole, setRegisterRole] = useState<'Student' | 'Teacher'>('Student');
  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    mobile: '',
    password: '',
    fatherName: '',
    motherName: '',
    institution: '',
    classLevel: 'HSC 2026',
    department: 'Science' as 'Science' | 'Arts' | 'Commerce' | 'Humanities',
    board: 'Dhaka',
    session: '2026',
    address: '',
    dreams: '',
    avatar: '',
    coverPhoto: '',
    guardianConsent: true,
  });

  // Teacher registration multi-subject state
  const [teacherForm, setTeacherForm] = useState({
    name: '',
    fatherName: '',
    mobile: '',
    email: '',
    password: '',
    designation: 'শিক্ষক (Instructor)',
    institution: '',
    avatar: '',
  });
  const [teacherSubjects, setTeacherSubjects] = useState<string[]>([]);
  const [subjectDraft, setSubjectDraft] = useState('');

  const QUICK_TEACHER_SUBJECTS = [
    'বাংলা',
    'ইংরেজি',
    'গণিত',
    'পদার্থবিজ্ঞান',
    'রসায়ন',
    'জীববিজ্ঞান',
    'আইসিটি',
    'হিসাববিজ্ঞান',
    'ফিন্যান্স',
    'ইসলাম শিক্ষা',
    'বাংলাদেশ ও বিশ্বপরিচয়',
    'সাধারণ জ্ঞান',
  ];

  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(initialMode);
      setErrorMsg('');
      setPreviewOtpHint('');
      setRequireAdminPass(false);
      setRequireAdminClaim(false);
    }
  }, [open, initialMode]);

  if (!open) return null;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg('ছবির সাইজ ৩ মেগাবাইটের কম হতে হবে।');
      return;
    }
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setRegForm((prev) => ({ ...prev, avatar: dataUrl }));
      setErrorMsg('');
    } catch {
      setErrorMsg('ছবি লোড করা যায়নি।');
    }
  };

  const submitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          claimPassword,
          mode: loginMethod,
        }),
      });
      const data = await res.json();
      if (data.requireAdminPassword) {
        setRequireAdminPass(true);
        setRequireAdminClaim(false);
        setErrorMsg(data.message || 'পাসওয়ার্ড দিয়ে যাচাই করুন।');
        setSubmitting(false);
        return;
      }
      if (data.requireAdminClaim) {
        setRequireAdminClaim(true);
        setRequireAdminPass(false);
        setErrorMsg(data.message || 'অ্যাডমিন পাসওয়ার্ড সেট করুন।');
        setSubmitting(false);
        return;
      }
      if (!data.success) {
        setErrorMsg(data.message || 'লগইন ব্যর্থ হয়েছে।');
        setSubmitting(false);
        return;
      }
      onSuccess(data.token, data.user, 'সফলভাবে লগইন সম্পন্ন হয়েছে!');
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGooglePopupSignIn = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const fbUser = await signInWithFirebaseGoogle();
      const gEmail = (fbUser.email || '').trim().toLowerCase();
      if (!gEmail) {
        setErrorMsg('Google অ্যাকাউন্ট থেকে ইমেইল পাওয়া যায়নি।');
        return;
      }
      setEmail(gEmail);
      setLoginMethod('google');
      const idToken = await fbUser.getIdToken();
      const isPrivilegedAdmin = AUTHORIZED_ADMIN_EMAILS.includes(gEmail);
      const cloudProfile = isPrivilegedAdmin ? null : await fetchMyUserProfileFromCloud(fbUser.uid);
      const res = await fetch('/api/auth/firebase-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, cloudProfile }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Google লগইন ব্যর্থ হয়েছে।');
        return;
      }
      if (data.user && data.user.role !== 'Admin') {
        await syncUserProfileDirectToCloud(data.user);
      }
      onSuccess(data.token, data.user, 'Google অ্যাকাউন্ট দিয়ে সফলভাবে লগইন সম্পন্ন হয়েছে!');
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        setErrorMsg('Google সাইন-ইন পপআপ সম্পন্ন করা যায়নি। নিচে আপনার Gmail লিখেও প্রবেশ করতে পারেন।');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const requestOtp = async (identifier: string, isRecovery = false) => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json();
      if (!data.success) {
        setErrorMsg(data.message || 'OTP পাঠানো যায়নি।');
        return;
      }
      if (isRecovery) {
        setRecoverSent(true);
      } else {
        setOtpSent(true);
      }
      if (data.previewOtp) {
        setPreviewOtpHint(`OTP কোড: ${data.previewOtp}`);
      }
    } catch {
      setErrorMsg('সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const verifyOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: otpIdentifier.trim(), code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!data.success) {
        setErrorMsg(data.message || 'OTP সঠিক নয়।');
        return;
      }
      onSuccess(data.token, data.user, 'মোবাইল OTP যাচাই সফল হয়েছে!');
    } catch {
      setErrorMsg('সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const submitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: recoverEmail.trim(),
          code: recoverOtp.trim(),
          newPassword: recoverNewPassword,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setErrorMsg(data.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।');
        return;
      }
      setTab('login');
      setLoginMethod('email');
      setEmail(recoverEmail);
      setPreviewOtpHint('');
      setErrorMsg('');
    } catch {
      setErrorMsg('সার্ভার ত্রুটি হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  const addTeacherSubject = (raw?: string) => {
    const source = raw !== undefined ? raw : subjectDraft;
    const parts = source
      .split(/[,।\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setTeacherSubjects((prev) => Array.from(new Set([...prev, ...parts])));
    if (raw === undefined) setSubjectDraft('');
  };

  const removeTeacherSubject = (subj: string) => {
    setTeacherSubjects((prev) => prev.filter((s) => s !== subj));
  };

  const handleTeacherAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setErrorMsg('ছবির সাইজ ৩ মেগাবাইটের কম হতে হবে।');
      return;
    }
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setTeacherForm((prev) => ({ ...prev, avatar: dataUrl }));
      setErrorMsg('');
    } catch {
      setErrorMsg('ছবি লোড করা যায়নি।');
    }
  };

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    let payload: any;
    if (registerRole === 'Teacher') {
      const draftExtras = subjectDraft
        .split(/[,।\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const finalSubjects = Array.from(new Set([...teacherSubjects, ...draftExtras]));
      if (finalSubjects.length === 0) {
        setErrorMsg('অনুগ্রহ করে আপনি কী কী বিষয় পড়ান (কমপক্ষে একটি সাবজেক্ট) যুক্ত করুন।');
        return;
      }
      payload = {
        accountType: 'Teacher',
        ...teacherForm,
        subjects: finalSubjects,
      };
    } else {
      payload = {
        accountType: 'Student',
        ...regForm,
      };
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data.success) {
        setErrorMsg(data.message || 'রেজিস্ট্রেশন ব্যর্থ হয়েছে।');
        return;
      }
      if (data.user && auth.currentUser?.emailVerified) {
        await syncUserProfileDirectToCloud(data.user);
      }
      onSuccess(
        data.token,
        data.user,
        data.message || (registerRole === 'Teacher' ? 'স্বাগতম! আপনার টিচার অ্যাকাউন্ট তৈরি হয়েছে।' : 'স্বাগতম! আপনার শিক্ষার্থী অ্যাকাউন্ট তৈরি হয়েছে।')
      );
    } catch {
      setErrorMsg('সার্ভারের সাথে সংযোগ করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      >
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8"
        >
          {/* Top Brand Strip */}
          <div className="relative px-6 pt-6 pb-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src={logoUrl}
                alt={academyName}
                className="w-11 h-11 rounded-xl object-contain bg-white p-1 border border-slate-200 dark:border-slate-700"
              />
              <div>
                <h2 className="font-bold text-lg text-slate-900 dark:text-white leading-tight">{academyName}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">শিক্ষার্থী ও অভিভাবক পোর্টাল</p>
              </div>
            </div>
            <button
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Interactive Mode Switcher */}
          <div className="px-6 pt-4">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => { setTab('login'); setErrorMsg(''); }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  tab === 'login'
                    ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                লগইন (Google / Email)
              </button>
              <button
                type="button"
                onClick={() => { setTab('otp'); setErrorMsg(''); }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  tab === 'otp'
                    ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                মোবাইল OTP লগইন
              </button>
              <button
                type="button"
                onClick={() => { setTab('register'); setErrorMsg(''); }}
                className={`py-2.5 px-3 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  tab === 'register'
                    ? 'bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                নতুন রেজিস্ট্রেশন
              </button>
            </div>
          </div>

          <div className="p-6 max-h-[75vh] overflow-y-auto">
            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {previewOtpHint && (
              <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{previewOtpHint}</span>
              </div>
            )}

            {/* LOGIN TAB */}
            {tab === 'login' && (
              <form onSubmit={submitLogin} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => { setLoginMethod('google'); setErrorMsg(''); }}
                    className={`py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                      loginMethod === 'google'
                        ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                    </svg>
                    Google দিয়ে লগইন
                  </button>
                  <button
                    type="button"
                    onClick={() => { setLoginMethod('email'); setErrorMsg(''); }}
                    className={`py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition ${
                      loginMethod === 'email'
                        ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Mail className="w-4 h-4" />
                    ইমেইল ও পাসওয়ার্ড
                  </button>
                </div>

                {loginMethod === 'google' && !requireAdminPass && !requireAdminClaim && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleGooglePopupSignIn}
                      className="w-full py-3 px-4 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 hover:border-sky-500 text-slate-900 dark:text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 shadow-sm transition disabled:opacity-60"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
                      </svg>
                      <span>{submitting ? 'Google যাচাই হচ্ছে...' : 'Google অ্যাকাউন্ট দিয়ে সরাসরি লগইন করুন'}</span>
                    </button>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                      <span>অথবা Gmail লিখে এগিয়ে যান</span>
                      <span className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {loginMethod === 'google' ? 'আপনার Google / Gmail ঠিকানা' : 'ইমেইল ঠিকানা'}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setRequireAdminPass(false);
                      setRequireAdminClaim(false);
                    }}
                    placeholder="example@gmail.com"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm outline-none focus:border-sky-500"
                  />
                </div>

                {(loginMethod === 'email' || requireAdminPass) && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                      পাসওয়ার্ড
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="আপনার পাসওয়ার্ড লিখুন"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm outline-none focus:border-sky-500 pr-11"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {requireAdminClaim && (
                  <div>
                    <label className="block text-xs font-semibold text-amber-600 dark:text-amber-400 mb-1.5">
                      নতুন সুরক্ষিত পাসওয়ার্ড সেট করুন (কমপক্ষে ৬ অক্ষর)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="নতুন পাসওয়ার্ড লিখুন"
                      className="w-full px-4 py-3 rounded-xl border border-amber-500/40 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm outline-none focus:border-amber-500"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-lg shadow-sky-600/20 transition flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span>{submitting ? 'যাচাই করা হচ্ছে...' : loginMethod === 'google' ? 'Google দিয়ে এগিয়ে যান' : 'লগইন করুন'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex items-center justify-between pt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => { setTab('recover'); setErrorMsg(''); }}
                    className="text-slate-500 hover:text-sky-500 font-semibold flex items-center gap-1"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> পাসওয়ার্ড ভুলে গেছেন?
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTab('register'); setErrorMsg(''); }}
                    className="text-sky-600 dark:text-sky-400 font-bold hover:underline flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> নতুন সাইন আপ করুন
                  </button>
                </div>
              </form>
            )}

            {/* MOBILE OTP LOGIN TAB */}
            {tab === 'otp' && (
              <form onSubmit={verifyOtpLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    মোবাইল নম্বর লিখুন
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="tel"
                        required
                        value={otpIdentifier}
                        onChange={(e) => setOtpIdentifier(e.target.value)}
                        placeholder="+8801XXXXXXXXX"
                        className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm outline-none focus:border-sky-500"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={submitting || !otpIdentifier.trim()}
                      onClick={() => requestOtp(otpIdentifier.trim(), false)}
                      className="px-4 py-3 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-bold whitespace-nowrap hover:opacity-90 disabled:opacity-50"
                    >
                      OTP পাঠান
                    </button>
                  </div>
                </div>

                {otpSent && (
                  <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                        ৬ সংখ্যার OTP কোড লিখুন
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        placeholder="123456"
                        className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm font-mono tracking-widest text-center outline-none focus:border-sky-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm transition"
                    >
                      OTP যাচাই করে লগইন করুন
                    </button>
                  </motion.div>
                )}
              </form>
            )}

            {/* PASSWORD RECOVERY TAB */}
            {tab === 'recover' && (
              <form onSubmit={submitRecovery} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    নিবন্ধিত ইমেইল ঠিকানা
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      required
                      value={recoverEmail}
                      onChange={(e) => setRecoverEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      disabled={submitting || !recoverEmail.trim()}
                      onClick={() => requestOtp(recoverEmail.trim(), true)}
                      className="px-4 py-3 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-bold whitespace-nowrap"
                    >
                      কোড পাঠান
                    </button>
                  </div>
                </div>
                {recoverSent && (
                  <>
                    <input
                      type="text"
                      required
                      value={recoverOtp}
                      onChange={(e) => setRecoverOtp(e.target.value)}
                      placeholder="OTP কোড"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={recoverNewPassword}
                      onChange={(e) => setRecoverNewPassword(e.target.value)}
                      placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 rounded-xl bg-sky-600 text-white font-bold text-sm"
                    >
                      পাসওয়ার্ড রিসেট করুন
                    </button>
                  </>
                )}
                <button type="button" onClick={() => setTab('login')} className="text-xs text-sky-500 font-semibold hover:underline">
                  ← লগইনে ফিরে যান
                </button>
              </form>
            )}

            {/* REGISTRATION TAB (DUAL SYSTEM: STUDENT SIGN UP & TEACHER SIGN UP) */}
            {tab === 'register' && (
              <div className="space-y-5">
                {/* Separate Student vs Teacher Sign Up Switcher */}
                <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => { setRegisterRole('Student'); setErrorMsg(''); }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition min-h-[42px] ${
                      registerRole === 'Student'
                        ? 'bg-sky-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>স্টুডেন্ট সাইন আপ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setRegisterRole('Teacher'); setErrorMsg(''); }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 transition min-h-[42px] ${
                      registerRole === 'Teacher'
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    <span>টিচার সাইন আপ</span>
                  </button>
                </div>

                {registerRole === 'Student' ? (
                  <form onSubmit={submitRegister} className="space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                          {regForm.avatar ? (
                            <img src={regForm.avatar} alt="Preview" className="w-full h-full object-cover" />
                          ) : (
                            <UserPlus className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <div className="flex-1 flex flex-col sm:flex-row gap-2">
                          <label className="flex-1 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 transition flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                            <Upload className="w-4 h-4 text-sky-500 shrink-0" />
                            <span>ছবি আপলোড করুন</span>
                            <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                          </label>
                          <button
                            type="button"
                            onClick={() => setAvatarModalOpen(true)}
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 transition flex items-center justify-center gap-1.5 text-xs font-extrabold"
                          >
                            <Sparkles className="w-4 h-4 shrink-0" />
                            <span>ক্যারেক্টার তৈরি করুন</span>
                          </button>
                        </div>
                      </div>
                      {regForm.coverPhoto && (
                        <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-20">
                          <img src={regForm.coverPhoto} alt="Cover Preview" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পূর্ণ নাম *</label>
                        <input
                          type="text"
                          required
                          value={regForm.name}
                          onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                          placeholder="আপনার পূর্ণ নাম"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ইমেইল / জিমেইল *</label>
                        <input
                          type="email"
                          required
                          value={regForm.email}
                          onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                          placeholder="student@gmail.com"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">মোবাইল নম্বর *</label>
                        <input
                          type="tel"
                          required
                          value={regForm.mobile}
                          onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পাসওয়ার্ড *</label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={regForm.password}
                          onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                          placeholder="কমপক্ষে ৬ অক্ষর"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পিতার নাম</label>
                        <input
                          type="text"
                          value={regForm.fatherName}
                          onChange={(e) => setRegForm({ ...regForm, fatherName: e.target.value })}
                          placeholder="পিতার নাম"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">মাতার নাম</label>
                        <input
                          type="text"
                          value={regForm.motherName}
                          onChange={(e) => setRegForm({ ...regForm, motherName: e.target.value })}
                          placeholder="মাতার নাম"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">শিক্ষাপ্রতিষ্ঠান *</label>
                        <input
                          type="text"
                          required
                          value={regForm.institution}
                          onChange={(e) => setRegForm({ ...regForm, institution: e.target.value })}
                          placeholder="স্কুল / কলেজ / মাদ্রাসা"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ক্লাস / একাডেমিক স্তর</label>
                        <input
                          type="text"
                          value={regForm.classLevel}
                          onChange={(e) => setRegForm({ ...regForm, classLevel: e.target.value })}
                          placeholder="SSC / HSC / Alim"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">বিভাগ</label>
                        <select
                          value={regForm.department}
                          onChange={(e) => setRegForm({ ...regForm, department: e.target.value as any })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        >
                          <option value="Science">বিজ্ঞান (Science)</option>
                          <option value="Arts">মানবিক (Arts / Humanities)</option>
                          <option value="Commerce">ব্যবসায় শিক্ষা (Commerce)</option>
                          <option value="Humanities">অন্যান্য</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">শিক্ষা বোর্ড ও সেশন</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={regForm.board}
                            onChange={(e) => setRegForm({ ...regForm, board: e.target.value })}
                            placeholder="Dhaka"
                            className="w-1/2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                          />
                          <input
                            type="text"
                            value={regForm.session}
                            onChange={(e) => setRegForm({ ...regForm, session: e.target.value })}
                            placeholder="2026"
                            className="w-1/2 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ঠিকানা (ঐচ্ছিক)</label>
                        <input
                          type="text"
                          value={regForm.address}
                          onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                          placeholder="জেলা / থানা / এলাকা"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">ভবিষ্যৎ স্বপ্ন / লক্ষ্য (ঐচ্ছিক)</label>
                        <input
                          type="text"
                          value={regForm.dreams}
                          onChange={(e) => setRegForm({ ...regForm, dreams: e.target.value })}
                          placeholder="ডাক্তার / ইঞ্জিনিয়ার / শিক্ষক"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                    </div>

                    <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={regForm.guardianConsent}
                        onChange={(e) => setRegForm({ ...regForm, guardianConsent: e.target.checked })}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span>অভিভাবকের সম্মতিতে প্রোফাইল ছবি ও একাডেমিক অর্জন আমাদের স্টুডেন্ট কমিউনিটিতে প্রদর্শনের অনুমতি দিচ্ছি।</span>
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 px-6 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm shadow-lg shadow-sky-600/20 transition flex items-center justify-center gap-2"
                    >
                      <Lock className="w-4 h-4" />
                      <span>{submitting ? 'অ্যাকাউন্ট তৈরি হচ্ছে...' : 'স্টুডেন্ট রেজিস্ট্রেশন সম্পন্ন করুন'}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={submitRegister} className="space-y-4">
                    {/* Optional Teacher Avatar Upload */}
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 overflow-hidden flex items-center justify-center shrink-0">
                        {teacherForm.avatar ? (
                          <img src={teacherForm.avatar} alt="Teacher Preview" className="w-full h-full object-cover" />
                        ) : (
                          <GraduationCap className="w-7 h-7 text-indigo-500" />
                        )}
                      </div>
                      <label className="flex-1 cursor-pointer px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 transition flex items-center justify-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <Upload className="w-4 h-4 text-indigo-500 shrink-0" />
                        <span>টিচারের প্রোফাইল ছবি আপলোড করুন (ঐচ্ছিক)</span>
                        <input type="file" accept="image/*" onChange={handleTeacherAvatarUpload} className="hidden" />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">টিচারের নাম *</label>
                        <input
                          type="text"
                          required
                          value={teacherForm.name}
                          onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
                          placeholder="টিচারের পূর্ণ নাম"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">টিচারের পিতার নাম *</label>
                        <input
                          type="text"
                          required
                          value={teacherForm.fatherName}
                          onChange={(e) => setTeacherForm({ ...teacherForm, fatherName: e.target.value })}
                          placeholder="পিতার পূর্ণ নাম"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">টিচারের মোবাইল নম্বর *</label>
                        <input
                          type="tel"
                          required
                          value={teacherForm.mobile}
                          onChange={(e) => setTeacherForm({ ...teacherForm, mobile: e.target.value })}
                          placeholder="01XXXXXXXXX"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">টিচারের জিমেইল নম্বর / ইমেইল *</label>
                        <input
                          type="email"
                          required
                          value={teacherForm.email}
                          onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                          placeholder="teacher@gmail.com"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পাসওয়ার্ড *</label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={teacherForm.password}
                          onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                          placeholder="কমপক্ষে ৬ অক্ষর"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">পদবি / প্রতিষ্ঠান (ঐচ্ছিক)</label>
                        <input
                          type="text"
                          value={teacherForm.institution}
                          onChange={(e) => setTeacherForm({ ...teacherForm, institution: e.target.value })}
                          placeholder="স্কুল / কলেজ / কোচিং"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                      </div>
                    </div>

                    {/* Multi-Subject Picker ("টিচার কী পড়ান — একের অধিক সাবজেক্ট") */}
                    <div className="p-4 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
                          টিচার কী পড়ান * (একের অধিক সাবজেক্ট যোগ করতে পারবেন)
                        </label>
                        <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                          {teacherSubjects.length} টি যুক্ত
                        </span>
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={subjectDraft}
                          onChange={(e) => setSubjectDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addTeacherSubject();
                            }
                          }}
                          placeholder="বিষয়ের নাম লিখুন (যেমন: গণিত, পদার্থবিজ্ঞান)..."
                          className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => addTeacherSubject()}
                          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 min-h-[42px]"
                        >
                          <Plus className="w-4 h-4" /> যোগ করুন
                        </button>
                      </div>

                      {/* Quick Subject Selector */}
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-500">অথবা তালিকা থেকে একাধিক সাবজেক্টে ক্লিক করুন:</p>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_TEACHER_SUBJECTS.map((subj) => {
                            const selected = teacherSubjects.includes(subj);
                            return (
                              <button
                                key={subj}
                                type="button"
                                onClick={() =>
                                  selected ? removeTeacherSubject(subj) : addTeacherSubject(subj)
                                }
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                                  selected
                                    ? 'border-indigo-500 bg-indigo-600 text-white'
                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-indigo-400'
                                }`}
                              >
                                {selected ? `✓ ${subj}` : `+ ${subj}`}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {teacherSubjects.length > 0 && (
                        <div className="pt-2 border-t border-indigo-500/20 space-y-1.5">
                          <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">সংরক্ষিত সাবজেক্টসমূহ:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {teacherSubjects.map((s) => (
                              <span
                                key={s}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600/15 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 text-xs font-bold inline-flex items-center gap-1.5"
                              >
                                <span>{s}</span>
                                <button
                                  type="button"
                                  onClick={() => removeTeacherSubject(s)}
                                  className="hover:text-rose-500"
                                  aria-label={`${s} সরান`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-lg shadow-indigo-600/20 transition flex items-center justify-center gap-2"
                    >
                      <GraduationCap className="w-4 h-4" />
                      <span>{submitting ? 'টিচার অ্যাকাউন্ট তৈরি হচ্ছে...' : 'টিচার রেজিস্ট্রেশন সম্পন্ন করুন'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </motion.div>

        <CharacterAvatarModal
          open={avatarModalOpen}
          studentName={regForm.name || 'শিক্ষার্থী'}
          classLevel={regForm.classLevel}
          institution={regForm.institution}
          dream={regForm.dreams}
          onClose={() => setAvatarModalOpen(false)}
          onApply={({ avatar, coverPhoto }) => {
            setRegForm((prev) => ({
              ...prev,
              ...(avatar ? { avatar } : {}),
              ...(coverPhoto ? { coverPhoto } : {}),
            }));
            setAvatarModalOpen(false);
          }}
        />
      </motion.div>
    </AnimatePresence>
  );
};
