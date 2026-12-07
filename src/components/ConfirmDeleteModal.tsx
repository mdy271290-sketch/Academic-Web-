import React, { useEffect } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  itemTypeLabel: string;
  extraWarning?: string;
  deleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  open,
  title,
  itemTypeLabel,
  extraWarning,
  deleting = false,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deleting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, deleting, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-heading"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-rose-500/30 shadow-2xl overflow-hidden animate-modal-enter">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-rose-500/5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 id="confirm-delete-heading" className="font-extrabold text-base text-slate-900 dark:text-white">
                স্থায়ীভাবে ডিলিট নিশ্চিত করুন
              </h3>
              <p className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                {itemTypeLabel} ডিলিট সতর্কতা
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={onCancel}
            aria-label="বন্ধ করুন"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <p className="text-[11px] text-slate-500 font-semibold mb-1">{itemTypeLabel}:</p>
            <p className="font-bold text-sm text-slate-900 dark:text-white break-words">{title}</p>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            আপনি কি নিশ্চিতভাবে এই {itemTypeLabel}টি ডিলিট করতে চান? ডিলিট করলে এটি ওয়েবসাইটের সকল সেকশন, ডেটাবেজ এবং স্টোরেজ থেকে <strong className="text-rose-600 dark:text-rose-400">স্থায়ীভাবে মুছে যাবে</strong> (কোনো Trash বা Recycle Bin-এ জমা থাকবে না)।
          </p>

          {extraWarning && (
            <p className="text-xs text-amber-600 dark:text-amber-400 font-semibold bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
              {extraWarning}
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={deleting}
              onClick={onCancel}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              বাতিল করুন
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={onConfirm}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? 'স্থায়ীভাবে মুছে ফেলা হচ্ছে...' : 'হ্যাঁ, স্থায়ীভাবে মুছুন'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
