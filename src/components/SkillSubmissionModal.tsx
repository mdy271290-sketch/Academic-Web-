import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Upload, Plus, Trash2, Sparkles, CheckCircle2, BookOpen, ShoppingBag,
  Briefcase, Code2, FileText, Palette, ShieldCheck, Send
} from 'lucide-react';
import {
  SkillCategoryGroup,
  SkillSubmission,
  SkillWorkStatus,
  SkillWorkType,
  User,
} from '../types';
import { SKILL_WORK_STATUSES, SKILL_WORK_TYPES } from '../data/skillCategories';
import { compressImageFileToDataUrl, isSafeUrl, readFileAsDataUrl } from '../utils/coverGenerator';
import { syncSkillSubmissionDirectToCloud } from '../utils/cloudSync';

interface SkillSubmissionModalProps {
  open: boolean;
  authToken: string;
  currentUser: User;
  categories: SkillCategoryGroup[];
  initialSubmission?: SkillSubmission | null;
  onClose: () => void;
  onSuccess: () => void;
  onNotify: (msg: string) => void;
}

export const SkillSubmissionModal: React.FC<SkillSubmissionModalProps> = ({
  open,
  authToken,
  currentUser,
  categories,
  initialSubmission,
  onClose,
  onSuccess,
  onNotify,
}) => {
  const isEditing = Boolean(initialSubmission);

  const [title, setTitle] = useState('');
  const [workType, setWorkType] = useState<SkillWorkType>('সার্ভিস প্রদান');
  const [categoryGroupId, setCategoryGroupId] = useState<string>('cat-A');
  const [specificSkill, setSpecificSkill] = useState<string>('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [videoDemoUrl, setVideoDemoUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [completedDate, setCompletedDate] = useState('');
  const [workStatus, setWorkStatus] = useState<SkillWorkStatus>('চলমান');
  const [proofSample, setProofSample] = useState('');
  const [extraNotes, setExtraNotes] = useState('');
  const [safeContactNote, setSafeContactNote] = useState('');
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [guardianApproved, setGuardianApproved] = useState(Boolean(currentUser.guardianConsent));

  // Dynamic Type-Specific States
  const [bookTitle, setBookTitle] = useState('');
  const [authorName, setAuthorName] = useState(currentUser.name);
  const [bookCover, setBookCover] = useState('');
  const [bookDescription, setBookDescription] = useState('');
  const [bookCategory, setBookCategory] = useState('সাহিত্য / নন-ফিকশন');
  const [pdfFile, setPdfFile] = useState('');
  const [bookPublishDate, setBookPublishDate] = useState('');
  const [bookReadLink, setBookReadLink] = useState('');

  const [productName, setProductName] = useState('');
  const [productImage, setProductImage] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [productPrice, setProductPrice] = useState<number>(0);
  const [productAvailability, setProductAvailability] = useState('বিক্রয়ের জন্য উপলব্ধ');
  const [businessName, setBusinessName] = useState('');
  const [deliveryInfo, setDeliveryInfo] = useState('');
  const [contactChannel, setContactChannel] = useState('ওয়েবসাইটের নিরাপদ ইনবক্স');

  const [serviceName, setServiceName] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [pricingType, setPricingType] = useState('আলোচনা সাপেক্ষে');
  const [servicePriceAmount, setServicePriceAmount] = useState<number>(0);
  const [workSample, setWorkSample] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('৩-৫ দিন');
  const [serviceAvailability, setServiceAvailability] = useState('সার্ভিস চালু');
  const [serviceExperience, setServiceExperience] = useState('');

  const [projectName, setProjectName] = useState('');
  const [techStack, setTechStack] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [projectScreenshot, setProjectScreenshot] = useState('');
  const [liveDemoUrl, setLiveDemoUrl] = useState('');
  const [githubOrPortfolioUrl, setGithubOrPortfolioUrl] = useState('');
  const [projectStatus, setProjectStatus] = useState('সম্পন্ন');

  const [writingTitle, setWritingTitle] = useState('');
  const [writingCategory, setWritingCategory] = useState('শিক্ষামূলক আর্টিকেল');
  const [fullContent, setFullContent] = useState('');
  const [writingCoverImage, setWritingCoverImage] = useState('');
  const [writingAuthorName, setWritingAuthorName] = useState(currentUser.name);
  const [writingPublishDate, setWritingPublishDate] = useState('');

  const [designWorkName, setDesignWorkName] = useState('');
  const [designType, setDesignType] = useState('Graphic / UI / Media');
  const [designMediaUrl, setDesignMediaUrl] = useState('');
  const [softwareUsed, setSoftwareUsed] = useState('');
  const [designWorkDescription, setDesignWorkDescription] = useState('');
  const [designPortfolioLink, setDesignPortfolioLink] = useState('');

  // Custom Skill Request State
  const [showCustomSkillBox, setShowCustomSkillBox] = useState(false);
  const [customSkillName, setCustomSkillName] = useState('');
  const [customSkillReason, setCustomSkillReason] = useState('');
  const [requestingSkill, setRequestingSkill] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const selectedGroup = useMemo(
    () => categories.find((c) => c.id === categoryGroupId) || categories[0],
    [categories, categoryGroupId]
  );

  useEffect(() => {
    if (!open) return;
    if (initialSubmission) {
      setTitle(initialSubmission.title || '');
      setWorkType(initialSubmission.workType || 'সার্ভিস প্রদান');
      setCategoryGroupId(initialSubmission.categoryGroupId || (categories[0]?.id || 'cat-A'));
      setSpecificSkill(initialSubmission.specificSkill || '');
      setDescription(initialSubmission.description || '');
      setCoverImage(initialSubmission.coverImage || '');
      setGalleryImages(initialSubmission.galleryImages || []);
      setVideoDemoUrl(initialSubmission.videoDemoUrl || '');
      setPortfolioUrl(initialSubmission.portfolioUrl || '');
      setCompletedDate(initialSubmission.completedDate || '');
      setWorkStatus(initialSubmission.workStatus || 'চলমান');
      setProofSample(initialSubmission.proofSample || '');
      setExtraNotes(initialSubmission.extraNotes || '');
      setSafeContactNote(initialSubmission.safeContactNote || '');
      setDeclarationAccepted(Boolean(initialSubmission.declarationAccepted));
      setGuardianApproved(Boolean(initialSubmission.guardianApproved || currentUser.guardianConsent));

      if (initialSubmission.bookDetails) {
        setBookTitle(initialSubmission.bookDetails.bookTitle || '');
        setAuthorName(initialSubmission.bookDetails.authorName || currentUser.name);
        setBookCover(initialSubmission.bookDetails.bookCover || '');
        setBookDescription(initialSubmission.bookDetails.bookDescription || '');
        setBookCategory(initialSubmission.bookDetails.bookCategory || 'সাহিত্য');
        setPdfFile(initialSubmission.bookDetails.pdfFile || '');
        setBookPublishDate(initialSubmission.bookDetails.publishDate || '');
        setBookReadLink(initialSubmission.bookDetails.readLink || '');
      }
      if (initialSubmission.productDetails) {
        setProductName(initialSubmission.productDetails.productName || '');
        setProductImage(initialSubmission.productDetails.productImage || '');
        setProductDescription(initialSubmission.productDetails.productDescription || '');
        setProductCategory(initialSubmission.productDetails.productCategory || '');
        setProductPrice(initialSubmission.productDetails.price || 0);
        setProductAvailability(initialSubmission.productDetails.availability || 'বিক্রয়ের জন্য উপলব্ধ');
        setBusinessName(initialSubmission.productDetails.businessName || '');
        setDeliveryInfo(initialSubmission.productDetails.deliveryInfo || '');
        setContactChannel(initialSubmission.productDetails.contactChannel || 'ওয়েবসাইটের নিরাপদ ইনবক্স');
      }
      if (initialSubmission.serviceDetails) {
        setServiceName(initialSubmission.serviceDetails.serviceName || '');
        setServiceDescription(initialSubmission.serviceDetails.serviceDescription || '');
        setPricingType(initialSubmission.serviceDetails.pricingType || 'আলোচনা সাপেক্ষে');
        setServicePriceAmount(initialSubmission.serviceDetails.priceAmount || 0);
        setWorkSample(initialSubmission.serviceDetails.workSample || '');
        setDeliveryTime(initialSubmission.serviceDetails.deliveryTime || '৩-৫ দিন');
        setServiceAvailability(initialSubmission.serviceDetails.availability || 'সার্ভিস চালু');
        setServiceExperience(initialSubmission.serviceDetails.experience || '');
      }
      if (initialSubmission.projectDetails) {
        setProjectName(initialSubmission.projectDetails.projectName || '');
        setTechStack(initialSubmission.projectDetails.techStack || '');
        setProjectDescription(initialSubmission.projectDetails.projectDescription || '');
        setProjectScreenshot(initialSubmission.projectDetails.screenshot || '');
        setLiveDemoUrl(initialSubmission.projectDetails.liveDemoUrl || '');
        setGithubOrPortfolioUrl(initialSubmission.projectDetails.githubOrPortfolioUrl || '');
        setProjectStatus(initialSubmission.projectDetails.projectStatus || 'সম্পন্ন');
      }
      if (initialSubmission.writingDetails) {
        setWritingTitle(initialSubmission.writingDetails.writingTitle || '');
        setWritingCategory(initialSubmission.writingDetails.writingCategory || 'শিক্ষামূলক আর্টিকেল');
        setFullContent(initialSubmission.writingDetails.fullContent || '');
        setWritingCoverImage(initialSubmission.writingDetails.coverImage || '');
        setWritingAuthorName(initialSubmission.writingDetails.authorName || currentUser.name);
        setWritingPublishDate(initialSubmission.writingDetails.publishDate || '');
      }
      if (initialSubmission.designMediaDetails) {
        setDesignWorkName(initialSubmission.designMediaDetails.workName || '');
        setDesignType(initialSubmission.designMediaDetails.designType || 'Graphic / UI / Media');
        setDesignMediaUrl(initialSubmission.designMediaDetails.mediaUrl || '');
        setSoftwareUsed(initialSubmission.designMediaDetails.softwareUsed || '');
        setDesignWorkDescription(initialSubmission.designMediaDetails.workDescription || '');
        setDesignPortfolioLink(initialSubmission.designMediaDetails.portfolioLink || '');
      }
    } else {
      setTitle('');
      setWorkType('সার্ভিস প্রদান');
      const firstGroup = categories[0];
      setCategoryGroupId(firstGroup?.id || 'cat-A');
      setSpecificSkill(firstGroup?.skills[0] || '');
      setDescription('');
      setCoverImage('');
      setGalleryImages([]);
      setVideoDemoUrl('');
      setPortfolioUrl('');
      setCompletedDate('');
      setWorkStatus('সার্ভিস চালু');
      setProofSample('');
      setExtraNotes('');
      setSafeContactNote('');
      setDeclarationAccepted(false);
      setGuardianApproved(Boolean(currentUser.guardianConsent));
      setBookTitle('');
      setAuthorName(currentUser.name);
      setBookCover('');
      setBookDescription('');
      setPdfFile('');
      setBookReadLink('');
      setProductName('');
      setProductImage('');
      setProductDescription('');
      setProductPrice(0);
      setBusinessName('');
      setDeliveryInfo('');
      setServiceName('');
      setServiceDescription('');
      setProjectName('');
      setTechStack('');
      setProjectDescription('');
      setProjectScreenshot('');
      setLiveDemoUrl('');
      setGithubOrPortfolioUrl('');
      setWritingTitle('');
      setFullContent('');
      setWritingCoverImage('');
      setDesignWorkName('');
      setDesignMediaUrl('');
      setSoftwareUsed('');
    }
  }, [open, initialSubmission, categories, currentUser]);

  if (!open) return null;

  const isDesignOrMedia =
    ['cat-A', 'cat-C', 'cat-D', 'cat-O'].includes(categoryGroupId) ||
    workType === 'ফ্রিল্যান্সিং';

  const showBookSection = workType === 'বই প্রকাশ';
  const showProductSection = ['পণ্য বিক্রি', 'ব্যবসায়িক উদ্যোগ', 'ডিজিটাল পণ্য'].includes(workType);
  const showServiceSection = ['সার্ভিস প্রদান', 'ফ্রিল্যান্সিং', 'পেশাগত কাজ'].includes(workType);
  const showProjectSection = workType === 'প্রজেক্ট' || categoryGroupId === 'cat-B' || categoryGroupId === 'cat-I';
  const showWritingSection = workType === 'লেখালেখি';
  const showDesignSection = isDesignOrMedia;

  const requiresGuardianCheck = ['পণ্য বিক্রি', 'ব্যবসায়িক উদ্যোগ', 'সার্ভিস প্রদান', 'ডিজিটাল পণ্য'].includes(workType);

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('শুধুমাত্র ছবির ফাইল (JPG/PNG/WEBP) আপলোড করা যাবে।');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      onNotify('ছবির সাইজ ৩ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await compressImageFileToDataUrl(file);
    setter(dataUrl);
  };

  const handleUploadGallery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const valid = files.filter((f) => f.type.startsWith('image/') && f.size <= 3 * 1024 * 1024);
    if (valid.length < files.length) {
      onNotify('৩ মেগাবাইটের বেশি বা ছবি ছাড়া অন্য ফাইল বাদ দেওয়া হয়েছে।');
    }
    const urls = await Promise.all(valid.slice(0, 6 - galleryImages.length).map((f) => compressImageFileToDataUrl(f)));
    setGalleryImages((prev) => [...prev, ...urls].slice(0, 6));
  };

  const handleUploadPdf = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (val: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onNotify('শুধুমাত্র অনুমোদিত PDF ফাইল আপলোড করা যাবে।');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('PDF ফাইলের সাইজ ৫ মেগাবাইটের কম হতে হবে।');
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    setter(dataUrl);
    onNotify('PDF ফাইল সংযুক্ত হয়েছে!');
  };

  const handleRequestCustomSkill = async () => {
    if (!customSkillName.trim()) {
      onNotify('নতুন দক্ষতার নাম লিখুন।');
      return;
    }
    setRequestingSkill(true);
    try {
      const res = await fetch('/api/skills/custom-category-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          skillName: customSkillName.trim(),
          categoryGroupId,
          reason: customSkillReason.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        onNotify(json.message);
        setSpecificSkill(customSkillName.trim());
        setCustomSkillName('');
        setCustomSkillReason('');
        setShowCustomSkillBox(false);
      } else {
        onNotify(json.message || 'আবেদন পাঠানো যায়নি।');
      }
    } catch {
      onNotify('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
    } finally {
      setRequestingSkill(false);
    }
  };

  const handleSubmit = async (saveAsDraft: boolean) => {
    if (!title.trim() || !specificSkill.trim() || !description.trim()) {
      onNotify('শিরোনাম, নির্দিষ্ট দক্ষতা এবং বিস্তারিত বিবরণ দেওয়া বাধ্যতামূলক।');
      return;
    }
    if (!declarationAccepted) {
      onNotify('অনুগ্রহ করে নিজের কাজের মালিকানা ও অনুমতির ঘোষণাটি টিক দিয়ে নিশ্চিত করুন।');
      return;
    }
    if (requiresGuardianCheck && !guardianApproved && currentUser.role === 'Student') {
      onNotify('ব্যবসা, পণ্য বা সার্ভিস প্রকাশের ক্ষেত্রে অভিভাবকের সম্মতি নিশ্চিত করুন।');
      return;
    }

    setSubmitting(true);
    try {
      const payload: any = {
        title: title.trim(),
        workType,
        categoryGroupId,
        categoryName: selectedGroup?.nameBn || 'অন্যান্য আয়যোগ্য দক্ষতা',
        specificSkill: specificSkill.trim(),
        description: description.trim(),
        coverImage: coverImage || bookCover || productImage || projectScreenshot || writingCoverImage || '',
        galleryImages,
        videoDemoUrl: videoDemoUrl.trim(),
        portfolioUrl: portfolioUrl.trim(),
        completedDate,
        workStatus,
        proofSample,
        extraNotes,
        safeContactNote,
        declarationAccepted,
        guardianApproved,
        saveAsDraft,
      };

      if (showBookSection) {
        payload.bookDetails = {
          bookTitle: bookTitle || title,
          authorName: authorName || currentUser.name,
          bookCover: bookCover || coverImage,
          bookDescription: bookDescription || description,
          bookCategory,
          pdfFile,
          publishDate: bookPublishDate,
          readLink: bookReadLink,
        };
      }
      if (showProductSection) {
        payload.productDetails = {
          productName: productName || title,
          productImage: productImage || coverImage,
          productDescription: productDescription || description,
          productCategory: productCategory || specificSkill,
          price: Number(productPrice) || 0,
          availability: productAvailability,
          businessName,
          deliveryInfo,
          contactChannel,
        };
      }
      if (showServiceSection) {
        payload.serviceDetails = {
          serviceName: serviceName || title,
          serviceDescription: serviceDescription || description,
          pricingType,
          priceAmount: Number(servicePriceAmount) || 0,
          workSample,
          deliveryTime,
          availability: serviceAvailability,
          experience: serviceExperience,
        };
      }
      if (showProjectSection) {
        payload.projectDetails = {
          projectName: projectName || title,
          techStack,
          projectDescription: projectDescription || description,
          screenshot: projectScreenshot || coverImage,
          liveDemoUrl,
          githubOrPortfolioUrl: githubOrPortfolioUrl || portfolioUrl,
          projectStatus,
        };
      }
      if (showWritingSection) {
        payload.writingDetails = {
          writingTitle: writingTitle || title,
          writingCategory,
          fullContent: fullContent || description,
          coverImage: writingCoverImage || coverImage,
          authorName: writingAuthorName || currentUser.name,
          publishDate: writingPublishDate,
        };
      }
      if (showDesignSection) {
        payload.designMediaDetails = {
          workName: designWorkName || title,
          designType,
          mediaUrl: designMediaUrl || coverImage,
          softwareUsed,
          workDescription: designWorkDescription || description,
          portfolioLink: designPortfolioLink || portfolioUrl,
        };
      }

      const endpoint = isEditing ? `/api/skills/${initialSubmission!.id}` : '/api/skills';
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.success) {
        if (json.submission) {
          await syncSkillSubmissionDirectToCloud(json.submission);
        }
        onNotify(json.message || 'সফলভাবে সংরক্ষিত হয়েছে!');
        onSuccess();
        onClose();
      } else {
        onNotify(json.message || 'জমা দেওয়া সম্ভব হয়নি।');
      }
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটি হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl my-6 max-h-[92vh] flex flex-col animate-modal-enter">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-sky-500" />
              <span>{isEditing ? 'কাজের তথ্য সম্পাদনা করুন' : 'নতুন কাজ, দক্ষতা বা উদ্যোগ প্রকাশ করুন'}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              সার্ভিস, পণ্য, ব্যবসা, বই, লেখালেখি, ডিজাইন বা প্রজেক্ট — আপনার ধরন বেছে নিলে প্রয়োজনীয় ফিল্ড স্বয়ংক্রিয়ভাবে আসবে
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 sm:p-7 space-y-6 overflow-y-auto">
          {/* 1-4 Core Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ১. কাজের শিরোনাম *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="যেমন: আধুনিক ওয়েবসাইট ডিজাইন সার্ভিস / হাতে তৈরি হ্যান্ডিক্রাফট / আমার লেখা গল্পের বই"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ২. কাজের ধরন *
              </label>
              <select
                value={workType}
                onChange={(e) => setWorkType(e.target.value as SkillWorkType)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold outline-none focus:border-sky-500"
              >
                {SKILL_WORK_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ৩. প্রধান ক্যাটাগরি (A–P) *
              </label>
              <select
                value={categoryGroupId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCategoryGroupId(nextId);
                  const grp = categories.find((c) => c.id === nextId);
                  if (grp && grp.skills.length > 0) {
                    setSpecificSkill(grp.skills[0]);
                  }
                }}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold outline-none focus:border-sky-500"
              >
                {categories.map((grp) => (
                  <option key={grp.id} value={grp.id}>
                    {grp.code}. {grp.nameBn} ({grp.nameEn})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  ৪. নির্দিষ্ট দক্ষতা *
                </label>
                <button
                  type="button"
                  onClick={() => setShowCustomSkillBox(!showCustomSkillBox)}
                  className="text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> তালিকায় না থাকলে নতুন দক্ষতা যুক্ত করার আবেদন করুন
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={selectedGroup?.skills.includes(specificSkill) ? specificSkill : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') setSpecificSkill(e.target.value);
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                >
                  {(selectedGroup?.skills || []).map((sk) => (
                    <option key={sk} value={sk}>{sk}</option>
                  ))}
                  <option value="__custom__">অন্যান্য / নিজস্ব দক্ষতার নাম লিখুন</option>
                </select>
                <input
                  type="text"
                  value={specificSkill}
                  onChange={(e) => setSpecificSkill(e.target.value)}
                  placeholder="নির্দিষ্ট দক্ষতার নাম (যেমন: Logo Design / Cake Making)"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
                />
              </div>

              {showCustomSkillBox && (
                <div className="p-4 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-3">
                  <p className="text-xs font-bold text-sky-600 dark:text-sky-400">
                    নতুন দক্ষতা যুক্ত করার আবেদন (অ্যাডমিন অনুমোদন করলে স্থায়ীভাবে তালিকায় যুক্ত হবে)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={customSkillName}
                      onChange={(e) => setCustomSkillName(e.target.value)}
                      placeholder="নতুন দক্ষতার নাম লিখুন"
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <input
                      type="text"
                      value={customSkillReason}
                      onChange={(e) => setCustomSkillReason(e.target.value)}
                      placeholder="সংক্ষিপ্ত বর্ণনা বা যুক্তি (ঐচ্ছিক)"
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={requestingSkill}
                    onClick={handleRequestCustomSkill}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" /> {requestingSkill ? 'পাঠানো হচ্ছে...' : 'আবেদন পাঠান'}
                  </button>
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ৫. কাজের বিস্তারিত বিবরণ *
              </label>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="আপনি কী কাজ করেন, কীভাবে তৈরি করেছেন, কাদের জন্য উপযোগী এবং অভিজ্ঞতা সম্পর্কে বিস্তারিত লিখুন..."
                className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* 6-13 Media, Links, Status & Proof */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ৬. কাজের কভার ছবি
              </label>
              <div className="flex items-center gap-3">
                <label className="flex-1 cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-500 shrink-0" />
                  <span className="truncate">{coverImage ? 'কভার ছবি সংযুক্ত হয়েছে' : 'কভার ছবি আপলোড (সর্বোচ্চ ৩MB)'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setCoverImage)} className="hidden" />
                </label>
                {coverImage && isSafeUrl(coverImage) && (
                  <img src={coverImage} alt="Preview" className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700" />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ৭. একাধিক ছবি আপলোড (সর্বোচ্চ ৬টি)
              </label>
              <label className="cursor-pointer px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-sky-500 text-xs font-semibold flex items-center gap-2">
                <Upload className="w-4 h-4 text-sky-500 shrink-0" />
                <span>আরো ছবি যুক্ত করুন ({galleryImages.length}/6)</span>
                <input type="file" accept="image/*" multiple onChange={handleUploadGallery} className="hidden" />
              </label>
              {galleryImages.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {galleryImages.map((img, i) => (
                    <div key={i} className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                      <img src={img} alt={`Gallery ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setGalleryImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-0 right-0 bg-slate-950/75 text-white p-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ৮. ভিডিও বা ডেমো লিংক (ঐচ্ছিক)
              </label>
              <input
                type="url"
                value={videoDemoUrl}
                onChange={(e) => setVideoDemoUrl(e.target.value)}
                placeholder="https://youtube.com/... বা ডেমো ভিডিও লিংক"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ৯. ওয়েবসাইট বা পোর্টফোলিও লিংক (ঐচ্ছিক)
              </label>
              <input
                type="url"
                value={portfolioUrl}
                onChange={(e) => setPortfolioUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ১০. কাজ সম্পন্ন করার তারিখ
              </label>
              <input
                type="date"
                value={completedDate}
                onChange={(e) => setCompletedDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ১১. কাজের বর্তমান অবস্থা
              </label>
              <select
                value={workStatus}
                onChange={(e) => setWorkStatus(e.target.value as SkillWorkStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-semibold"
              >
                {SKILL_WORK_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ১২. কাজের নমুনা বা প্রমাণ (PDF ফাইল বা লিংক)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={proofSample.startsWith('data:') ? 'ফাইল সংযুক্ত হয়েছে' : proofSample}
                  onChange={(e) => setProofSample(e.target.value)}
                  placeholder="সার্টিফিকেট / কাজের প্রমাণের লিংক বা PDF"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <label className="cursor-pointer px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1 shrink-0">
                  <Upload className="w-4 h-4 text-sky-500" /> PDF
                  <input type="file" accept=".pdf" onChange={(e) => handleUploadPdf(e, setProofSample)} className="hidden" />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                ১৩. অতিরিক্ত তথ্য / নিরাপদ যোগাযোগ নির্দেশনা
              </label>
              <input
                type="text"
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
                placeholder="যেমন: অর্ডার বা তথ্যের জন্য ওয়েবসাইট ইনবক্স ব্যবহার করুন"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
          </div>

          {/* ================= DYNAMIC WORK-TYPE SPECIFIC FORMS ================= */}

          {/* Book Publishing Specific Fields */}
          {showBookSection && (
            <div className="p-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 space-y-4">
              <h4 className="font-extrabold text-sm text-amber-700 dark:text-amber-400 flex items-center gap-2">
                <BookOpen className="w-4 h-4" /> বই প্রকাশ সংক্রান্ত বিশেষ তথ্য
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" placeholder="বইয়ের নাম" value={bookTitle} onChange={(e) => setBookTitle(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="লেখকের নাম" value={authorName} onChange={(e) => setAuthorName(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="বইয়ের ক্যাটাগরি (উপন্যাস/গল্প/ইসলামিক/একাডেমিক)" value={bookCategory} onChange={(e) => setBookCategory(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="date" value={bookPublishDate} onChange={(e) => setBookPublishDate(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-amber-500/40 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-amber-500" />
                  <span>{bookCover ? 'বইয়ের প্রচ্ছদ যুক্ত হয়েছে' : 'বইয়ের প্রচ্ছদ ছবি আপলোড'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setBookCover)} className="hidden" />
                </label>
                <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-amber-500/40 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-amber-500" />
                  <span>{pdfFile ? 'অনুমোদিত PDF ফাইল সংযুক্ত' : 'অনুমোদিত PDF ফাইল আপলোড (সর্বোচ্চ ৫MB)'}</span>
                  <input type="file" accept=".pdf" onChange={(e) => handleUploadPdf(e, setPdfFile)} className="hidden" />
                </label>
                <input type="url" placeholder="বই পড়ার অনলাইন লিংক (যদি থাকে)" value={bookReadLink} onChange={(e) => setBookReadLink(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <textarea rows={2} placeholder="বইয়ের সংক্ষিপ্ত বিবরণ" value={bookDescription} onChange={(e) => setBookDescription(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
              </div>
            </div>
          )}

          {/* Product / Business Specific Fields */}
          {showProductSection && (
            <div className="p-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-extrabold text-sm text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4" /> পণ্য ও ব্যবসার বিশেষ তথ্য
                </h4>
                <span className="text-[11px] text-slate-500">
                  * এটি প্রদর্শনী ও যোগাযোগের জন্য (স্বয়ংক্রিয় পেমেন্ট গ্রহণ করে না)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" placeholder="পণ্যের নাম" value={productName} onChange={(e) => setProductName(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="ব্যবসার / ব্র্যান্ডের নাম" value={businessName} onChange={(e) => setBusinessName(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="পণ্যের ক্যাটাগরি" value={productCategory} onChange={(e) => setProductCategory(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="number" placeholder="মূল্য (৳)" value={productPrice} onChange={(e) => setProductPrice(Number(e.target.value))} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <select value={productAvailability} onChange={(e) => setProductAvailability(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold">
                  <option value="বিক্রয়ের জন্য উপলব্ধ">বিক্রয়ের জন্য উপলব্ধ</option>
                  <option value="সীমিত স্টক">সীমিত স্টক</option>
                  <option value="প্রি-অর্ডার নেওয়া হচ্ছে">প্রি-অর্ডার নেওয়া হচ্ছে</option>
                  <option value="স্টক শেষ">স্টক শেষ</option>
                </select>
                <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-emerald-500/40 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-emerald-500" />
                  <span>{productImage ? 'পণ্যের ছবি সংযুক্ত' : 'পণ্যের ছবি আপলোড'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setProductImage)} className="hidden" />
                </label>
                <input type="text" placeholder="ডেলিভারি বা সরবরাহের তথ্য" value={deliveryInfo} onChange={(e) => setDeliveryInfo(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="যোগাযোগের অনুমোদিত মাধ্যম (ব্যক্তিগত ঠিকানা/নম্বর না দিয়ে নিরাপদ মাধ্যম দিন)" value={contactChannel} onChange={(e) => setContactChannel(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <textarea rows={2} placeholder="পণ্যের বিস্তারিত বিবরণ" value={productDescription} onChange={(e) => setProductDescription(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
              </div>
            </div>
          )}

          {/* Service Specific Fields */}
          {showServiceSection && (
            <div className="p-5 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-4">
              <h4 className="font-extrabold text-sm text-sky-700 dark:text-sky-400 flex items-center gap-2">
                <Briefcase className="w-4 h-4" /> সার্ভিস প্রদানের বিশেষ তথ্য
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" placeholder="সার্ভিসের নাম" value={serviceName} onChange={(e) => setServiceName(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <select value={pricingType} onChange={(e) => setPricingType(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold">
                  <option value="আলোচনা সাপেক্ষে">আলোচনা সাপেক্ষে</option>
                  <option value="নির্দিষ্ট মূল্য (Fixed Price)">নির্দিষ্ট মূল্য (Fixed Price)</option>
                  <option value="ঘণ্টাভিত্তিক (Hourly)">ঘণ্টাভিত্তিক (Hourly)</option>
                  <option value="প্যাকেজ ভিত্তিক">প্যাকেজ ভিত্তিক</option>
                </select>
                <input type="number" placeholder="আনুমানিক সার্ভিস চার্জ (৳)" value={servicePriceAmount} onChange={(e) => setServicePriceAmount(Number(e.target.value))} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="ডেলিভারি সময় (যেমন: ৩ দিন)" value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <select value={serviceAvailability} onChange={(e) => setServiceAvailability(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold">
                  <option value="সার্ভিস চালু">সার্ভিস চালু</option>
                  <option value="ব্যস্ত সময়সূচি">ব্যস্ত সময়সূচি</option>
                  <option value="সাময়িক বন্ধ">সাময়িক বন্ধ</option>
                </select>
                <input type="text" placeholder="কাজের অভিজ্ঞতা (যেমন: ১+ বছর)" value={serviceExperience} onChange={(e) => setServiceExperience(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="পূর্ববর্তী কাজের নমুনা লিংক (ঐচ্ছিক)" value={workSample} onChange={(e) => setWorkSample(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <textarea rows={2} placeholder="সার্ভিসের বিবরণ ও গ্রাহক কী পাবেন" value={serviceDescription} onChange={(e) => setServiceDescription(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
              </div>
            </div>
          )}

          {/* Programming Project Specific Fields */}
          {showProjectSection && (
            <div className="p-5 rounded-2xl border border-indigo-500/30 bg-indigo-500/5 space-y-4">
              <h4 className="font-extrabold text-sm text-indigo-600 dark:text-indigo-400 flex items-center gap-2">
                <Code2 className="w-4 h-4" /> প্রোগ্রামিং ও প্রযুক্তি প্রজেক্টের তথ্য
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" placeholder="প্রজেক্টের নাম" value={projectName} onChange={(e) => setProjectName(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="ব্যবহৃত প্রযুক্তি (যেমন: React, Python, Node.js)" value={techStack} onChange={(e) => setTechStack(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="url" placeholder="লাইভ ডেমো লিংক (https://...)" value={liveDemoUrl} onChange={(e) => setLiveDemoUrl(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="url" placeholder="GitHub বা পোর্টফোলিও লিংক" value={githubOrPortfolioUrl} onChange={(e) => setGithubOrPortfolioUrl(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <select value={projectStatus} onChange={(e) => setProjectStatus(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold">
                  <option value="সম্পন্ন">সম্পন্ন</option>
                  <option value="প্রজেক্ট ডেমো">প্রজেক্ট ডেমো</option>
                  <option value="চলমান">চলমান</option>
                </select>
                <label className="cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-indigo-500/40 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-indigo-500" />
                  <span>{projectScreenshot ? 'স্ক্রিনশট যুক্ত হয়েছে' : 'প্রজেক্ট স্ক্রিনশট আপলোড'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setProjectScreenshot)} className="hidden" />
                </label>
                <textarea rows={2} placeholder="প্রজেক্টের ফিচার ও বিবরণ" value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
              </div>
            </div>
          )}

          {/* Writing Specific Fields */}
          {showWritingSection && (
            <div className="p-5 rounded-2xl border border-sky-500/30 bg-sky-500/5 space-y-4">
              <h4 className="font-extrabold text-sm text-sky-700 dark:text-sky-400 flex items-center gap-2">
                <FileText className="w-4 h-4" /> লেখালেখি ও প্রকাশনা সংক্রান্ত তথ্য
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" placeholder="লেখার শিরোনাম" value={writingTitle} onChange={(e) => setWritingTitle(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="লেখার ক্যাটাগরি (গল্প/কবিতা/ব্লগ/প্রবন্ধ)" value={writingCategory} onChange={(e) => setWritingCategory(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="লেখকের নাম" value={writingAuthorName} onChange={(e) => setWritingAuthorName(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="date" value={writingPublishDate} onChange={(e) => setWritingPublishDate(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <label className="sm:col-span-2 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-sky-500/40 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-500" />
                  <span>{writingCoverImage ? 'কভার ছবি যুক্ত হয়েছে' : 'লেখার কভার ছবি আপলোড'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setWritingCoverImage)} className="hidden" />
                </label>
                <textarea rows={5} placeholder="লেখার সম্পূর্ণ বিষয়বস্তু এখানে লিখুন..." value={fullContent} onChange={(e) => setFullContent(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
              </div>
            </div>
          )}

          {/* Design & Media Specific Fields */}
          {showDesignSection && (
            <div className="p-5 rounded-2xl border border-rose-500/30 bg-rose-500/5 space-y-4">
              <h4 className="font-extrabold text-sm text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <Palette className="w-4 h-4" /> ডিজাইন ও মিডিয়া কাজের তথ্য
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input type="text" placeholder="কাজের নাম" value={designWorkName} onChange={(e) => setDesignWorkName(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="ডিজাইনের ধরন (Logo/UI/Motion/Video/3D)" value={designType} onChange={(e) => setDesignType(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="text" placeholder="ব্যবহৃত সফটওয়্যার (Figma, Photoshop, Premiere Pro...)" value={softwareUsed} onChange={(e) => setSoftwareUsed(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <input type="url" placeholder="পোর্টফোলিও লিংক (Behance/Dribbble/Drive)" value={designPortfolioLink} onChange={(e) => setDesignPortfolioLink(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
                <label className="sm:col-span-2 cursor-pointer px-3.5 py-2.5 rounded-xl border border-dashed border-rose-500/40 text-xs font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-rose-500" />
                  <span>{designMediaUrl ? 'ডিজাইন ছবি সংযুক্ত হয়েছে' : 'ডিজাইন নমুনা ছবি আপলোড'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setDesignMediaUrl)} className="hidden" />
                </label>
                <textarea rows={2} placeholder="ডিজাইনের ধারণা ও বিবরণ" value={designWorkDescription} onChange={(e) => setDesignWorkDescription(e.target.value)} className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm" />
              </div>
            </div>
          )}

          {/* 14. Declaration & Safety Checkboxes */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={declarationAccepted}
                onChange={(e) => setDeclarationAccepted(e.target.checked)}
                className="mt-0.5"
              />
              <span className="font-semibold">
                আমি নিশ্চিত করছি যে প্রকাশিত কাজটি আমার নিজের অথবা এটি প্রকাশ করার যথাযথ অনুমতি আমার রয়েছে। (অন্যের কপিরাইটযুক্ত কাজ বা অবৈধ/প্রতারণামূলক কিছু প্রকাশ করা নিষিদ্ধ)
              </span>
            </label>

            {requiresGuardianCheck && (
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={guardianApproved}
                  onChange={(e) => setGuardianApproved(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  <ShieldCheck className="w-3.5 h-3.5 inline text-emerald-500 mr-1" />
                  আমি নিশ্চিত করছি যে পণ্য/ব্যবসা বা সার্ভিস প্রকাশে অভিভাবকের সম্মতি রয়েছে এবং এখানে ব্যক্তিগত ঠিকানা বা সংবেদনশীল তথ্য শেয়ার করা হয়নি।
                </span>
              </label>
            )}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="p-5 sm:p-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-3 shrink-0 bg-slate-50/60 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit(true)}
            className="px-4 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold"
          >
            খসড়া (Draft) হিসেবে রাখুন
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSubmit(false)}
            className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'জমা হচ্ছে...' : isEditing ? 'পরিবর্তন সংরক্ষণ করুন' : 'কাজ প্রকাশের জন্য জমা দিন'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
