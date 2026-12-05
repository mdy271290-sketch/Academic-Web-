import React, { useState, useMemo } from 'react';
import { X, Sparkles, CheckCircle2, Image as ImageIcon, User as UserIcon } from 'lucide-react';
import {
  AvatarParams,
  generateAvatarCartoonDataUrl,
  generateCharacterCoverDataUrl,
} from '../utils/avatarGenerator';

interface CharacterAvatarModalProps {
  open: boolean;
  studentName: string;
  classLevel?: string;
  institution?: string;
  dream?: string;
  allowCover?: boolean;
  onClose: () => void;
  onApply: (result: { avatar?: string; coverPhoto?: string }) => void;
}

const SKIN_TONES = [
  { label: 'ফর্সা', value: '#fde6d8' },
  { label: 'স্বাভাবিক', value: '#f5cba7' },
  { label: 'শ্যামলা', value: '#e0ac69' },
  { label: 'গাঢ়', value: '#c68642' },
];

const HAIR_COLORS = [
  { label: 'কালো', value: '#1e293b' },
  { label: 'বাদামি', value: '#451a03' },
  { label: 'মেহগনি', value: '#7c2d12' },
  { label: 'নীল', value: '#1d4ed8' },
  { label: 'গোলাপি', value: '#be185d' },
];

const BG_OPTIONS: { label: string; value: AvatarParams['bgTheme']; color: string }[] = [
  { label: 'আকাশী', value: 'sky', color: 'bg-sky-500' },
  { label: 'গোলাপি', value: 'rose', color: 'bg-rose-500' },
  { label: 'সবুজ', value: 'emerald', color: 'bg-emerald-500' },
  { label: 'সোনালি', value: 'amber', color: 'bg-amber-500' },
  { label: 'বেগুনি', value: 'violet', color: 'bg-violet-500' },
];

export const CharacterAvatarModal: React.FC<CharacterAvatarModalProps> = ({
  open,
  studentName,
  classLevel,
  institution,
  dream,
  allowCover = true,
  onClose,
  onApply,
}) => {
  const [params, setParams] = useState<AvatarParams>({
    gender: 'male',
    style: 'anime',
    skinTone: '#f5cba7',
    hairStyle: 'spiky',
    hairColor: '#1e293b',
    expression: 'smile',
    accessory: 'none',
    bgTheme: 'sky',
  });

  const avatarPreview = useMemo(() => {
    if (!open) return '';
    return generateAvatarCartoonDataUrl(params);
  }, [open, params]);

  const coverPreview = useMemo(() => {
    if (!open || !allowCover) return '';
    return generateCharacterCoverDataUrl(params, {
      name: studentName || 'শিক্ষার্থী',
      classLevel,
      institution,
      dream,
    });
  }, [open, allowCover, params, studentName, classLevel, institution, dream]);

  if (!open) return null;

  const setGender = (gender: 'male' | 'female') => {
    setParams((prev) => ({
      ...prev,
      gender,
      hairStyle: gender === 'female' ? 'long' : 'spiky',
      bgTheme: gender === 'female' ? 'rose' : 'sky',
    }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6 my-8 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-slate-900 dark:text-white">
                নিজের কার্টুন ক্যারেক্টার তৈরি করুন
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                নিজের ছবি আপলোড না করতে চাইলে আপনার পছন্দমতো প্রোফাইল ছবি ও কাভার ব্যানার বানিয়ে নিন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Live Preview Side */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col items-center gap-3">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                প্রোফাইল ফটো প্রিভিউ
              </span>
              <div className="w-44 h-44 rounded-3xl overflow-hidden shadow-lg border-4 border-white dark:border-slate-800">
                {avatarPreview && (
                  <img src={avatarPreview} alt="Character Avatar" className="w-full h-full object-cover" />
                )}
              </div>
            </div>

            {allowCover && coverPreview && (
              <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2">
                <span className="text-[11px] font-bold text-slate-500 block text-center">
                  রেফারেন্স প্রোফাইল কাভার প্রিভিউ
                </span>
                <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                  <img src={coverPreview} alt="Character Cover" className="w-full h-auto object-cover" />
                </div>
              </div>
            )}
          </div>

          {/* Customization Controls */}
          <div className="lg:col-span-7 space-y-4">
            {/* Gender */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                ছেলে / মেয়ে নির্বাচন করুন
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGender('male')}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition ${
                    params.gender === 'male'
                      ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  ছেলে ক্যারেক্টার (Boy)
                </button>
                <button
                  type="button"
                  onClick={() => setGender('female')}
                  className={`py-2.5 rounded-xl border text-xs font-bold transition ${
                    params.gender === 'female'
                      ? 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  মেয়ে ক্যারেক্টার (Girl)
                </button>
              </div>
            </div>

            {/* Hair Style */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                চুলের ধরন / হিজাব
              </label>
              <div className="flex flex-wrap gap-2">
                {(params.gender === 'female'
                  ? [
                      { id: 'long', label: 'লম্বা চুল' },
                      { id: 'ponytail', label: 'পনিটেইল' },
                      { id: 'hijab', label: 'হিজাব' },
                      { id: 'curly', label: 'কোঁকড়ানো' },
                    ]
                  : [
                      { id: 'spiky', label: 'স্পাইকি স্টাইল' },
                      { id: 'sidepart', label: 'সাইড পার্ট' },
                      { id: 'curly', label: 'কোঁকড়ানো' },
                    ]
                ).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setParams({ ...params, hairStyle: h.id as AvatarParams['hairStyle'] })}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${
                      params.hairStyle === h.id
                        ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Skin Tone & Hair Color */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  গায়ের রঙ (Skin Tone)
                </label>
                <div className="flex gap-2">
                  {SKIN_TONES.map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => setParams({ ...params, skinTone: s.value })}
                      className={`flex-1 py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center gap-1 ${
                        params.skinTone === s.value ? 'border-sky-500 ring-2 ring-sky-500/20' : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full border border-black/10" style={{ backgroundColor: s.value }} />
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  চুল / হিজাবের রঙ
                </label>
                <div className="flex gap-2">
                  {HAIR_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setParams({ ...params, hairColor: c.value })}
                      title={c.label}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                        params.hairColor === c.value ? 'border-sky-500 ring-2 ring-sky-500/30' : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <span className="w-6 h-6 rounded-lg" style={{ backgroundColor: c.value }} />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Expression & Accessories */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  চেহারার অভিব্যক্তি
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'smile', label: 'মিষ্টি হাসি' },
                    { id: 'happy', label: 'আনন্দিত' },
                    { id: 'wink', label: 'উইংক' },
                    { id: 'cool', label: 'স্মার্ট কুল' },
                  ].map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => setParams({ ...params, expression: ex.id as AvatarParams['expression'] })}
                      className={`py-1.5 px-2.5 rounded-xl border text-xs font-bold ${
                        params.expression === ex.id
                          ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  অ্যাক্সেসরিজ
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'none', label: 'সাধারণ' },
                    { id: 'glasses', label: 'চশমা' },
                    { id: 'cap', label: 'ক্যাপ' },
                    { id: 'headphones', label: 'হেডফোন' },
                  ].map((ac) => (
                    <button
                      key={ac.id}
                      type="button"
                      onClick={() => setParams({ ...params, accessory: ac.id as AvatarParams['accessory'] })}
                      className={`py-1.5 px-2.5 rounded-xl border text-xs font-bold ${
                        params.accessory === ac.id
                          ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {ac.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Background Theme */}
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                ব্যাকগ্রাউন্ড থিম
              </label>
              <div className="flex flex-wrap gap-2">
                {BG_OPTIONS.map((bg) => (
                  <button
                    key={bg.value}
                    type="button"
                    onClick={() => setParams({ ...params, bgTheme: bg.value })}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                      params.bgTheme === bg.value
                        ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${bg.color}`} />
                    <span>{bg.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Apply Buttons */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300"
          >
            বাতিল
          </button>
          <button
            type="button"
            onClick={() => onApply({ avatar: avatarPreview })}
            className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <UserIcon className="w-4 h-4" />
            <span>শুধু প্রোফাইল ছবি দিন</span>
          </button>
          {allowCover && (
            <>
              <button
                type="button"
                onClick={() => onApply({ coverPhoto: coverPreview })}
                className="px-4 py-2.5 rounded-xl bg-slate-800 dark:bg-slate-700 hover:opacity-90 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ImageIcon className="w-4 h-4" />
                <span>শুধু কাভার ছবি দিন</span>
              </button>
              <button
                type="button"
                onClick={() => onApply({ avatar: avatarPreview, coverPhoto: coverPreview })}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>প্রোফাইল ছবি ও কাভার দুটোই সেট করুন</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
