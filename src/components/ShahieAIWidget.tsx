import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, X, Send, Image as ImageIcon, User, Bot, GraduationCap, BookOpenCheck, ExternalLink, PlayCircle } from 'lucide-react';
import { AcademicBook, ReaderBook, VideoClass } from '../types';

interface RecommendedBook {
  id: string;
  title: string;
  author: string;
  type: string;
  kind: 'academic' | 'reader';
  externalUrl?: string;
}

interface RecommendedClass {
  id: string;
  title: string;
  youtubeUrl: string;
  subject: string;
  thumbnail: string;
}

interface Message {
  id: string;
  sender: 'user' | 'teacher';
  text: string;
  image?: string;
  timestamp: string;
  isStreaming?: boolean;
  recommendedBooks?: RecommendedBook[];
  recommendedClasses?: RecommendedClass[];
}

interface ShahieAIWidgetProps {
  academyName: string;
  maleTeacherAvatar?: string;
  femaleTeacherAvatar?: string;
  academicBooks?: AcademicBook[];
  readerBooks?: ReaderBook[];
  videoClasses?: VideoClass[];
  onOpenBook?: (bookId: string, kind: 'academic' | 'reader') => void;
  onOpenVideoClass?: (vcId: string) => void;
}

export const ShahieAIWidget: React.FC<ShahieAIWidgetProps> = ({
  maleTeacherAvatar,
  femaleTeacherAvatar,
  onOpenBook,
  onOpenVideoClass,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [teacherType, setTeacherType] = useState<'sir' | 'madam'>('sir');
  const [inputMessage, setInputMessage] = useState('');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'm-1',
      sender: 'teacher',
      text: `আসসালামু আলাইকুম! আমি "শাহী কোশ্চেনস এআই"। পড়ালেখার যেকোনো প্রশ্ন (যেমন: Right Form of Verbs, গণিতের সূত্র, পদার্থবিজ্ঞান, রসায়ন বা যেকোনো অধ্যায়) আমাকে করতে পারেন। আমি ধাপে ধাপে সহজভাবে উত্তর দেবো এবং প্রয়োজনীয় বই ও ভিডিও ক্লাসও খুঁজে দেবো।`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setSelectedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!inputMessage.trim() && !selectedImage) || isStreaming) return;

    const userText = inputMessage.trim();
    const userImg = selectedImage;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    const newMsg: Message = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: userText || 'ছবির প্রশ্নটি সমাধান করে দিন',
      image: userImg || undefined,
      timestamp: nowTime,
    };

    const aiMsgId = `t-${Date.now() + 1}`;
    const placeholderAiMsg: Message = {
      id: aiMsgId,
      sender: 'teacher',
      text: '',
      timestamp: nowTime,
      isStreaming: true,
    };

    const historySnapshot = messages.slice(-6).map((m) => ({ sender: m.sender, text: m.text }));
    setMessages((prev) => [...prev, newMsg, placeholderAiMsg]);
    setInputMessage('');
    setSelectedImage(null);
    setIsStreaming(true);

    try {
      const resp = await fetch('/api/ai/ask-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          image: userImg,
          teacherType,
          history: historySnapshot,
        }),
      });

      if (!resp.ok || !resp.body) {
        throw new Error('AI সার্ভার থেকে উত্তর পাওয়া যায়নি।');
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          try {
            const payload = JSON.parse(jsonStr);
            if (payload.type === 'chunk') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId ? { ...m, text: m.text + payload.text } : m
                )
              );
            } else if (payload.type === 'done') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? {
                        ...m,
                        isStreaming: false,
                        recommendedBooks: payload.recommendedBooks || [],
                        recommendedClasses: payload.recommendedClasses || [],
                      }
                    : m
                )
              );
            } else if (payload.type === 'error') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === aiMsgId
                    ? { ...m, isStreaming: false, text: payload.message || 'উত্তর তৈরিতে সমস্যা হয়েছে।' }
                    : m
                )
              );
            }
          } catch {
            // ignore partial JSON
          }
        }
      }
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiMsgId
            ? {
                ...m,
                isStreaming: false,
                text: err?.message || 'নেটওয়ার্ক সমস্যার কারণে উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।',
              }
            : m
        )
      );
    } finally {
      setMessages((prev) =>
        prev.map((m) => (m.id === aiMsgId ? { ...m, isStreaming: false } : m))
      );
      setIsStreaming(false);
    }
  };

  const currentTeacherName = teacherType === 'sir' ? 'হ্যান্ডসাম স্যার (Handsome Sir)' : 'সম্মানিত ম্যাডাম (Madam Teacher)';
  const currentAvatar = teacherType === 'sir' ? maleTeacherAvatar : femaleTeacherAvatar;

  return (
    <>
      {/* Floating Widget Trigger Button */}
      <button
        onClick={() => setIsOpen(true)}
        aria-label="শাহী কোশ্চেনস এআই"
        className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-40 bg-gradient-to-r from-sky-600 via-indigo-600 to-sky-700 hover:from-sky-500 hover:to-indigo-600 text-white px-4 py-3.5 rounded-2xl shadow-2xl shadow-sky-500/30 flex items-center gap-3 transition-all hover:scale-105 border border-sky-400/30 group"
      >
        <div className="w-9 h-9 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5 text-amber-300" />
        </div>
        <div className="text-left">
          <p className="text-[10px] tracking-wider text-sky-100 font-semibold">শিক্ষক সহকারী</p>
          <p className="text-xs sm:text-sm font-extrabold">শাহী কোশ্চেনস এআই</p>
        </div>
      </button>

      {/* Chat Window Modal */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-xl h-[90vh] sm:h-[680px] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden animate-modal-enter">
            {/* Header */}
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-sky-500/20 border border-sky-500/30 overflow-hidden flex items-center justify-center shrink-0">
                  {currentAvatar ? (
                    <img src={currentAvatar} alt="Teacher Avatar" className="w-full h-full object-cover" />
                  ) : (
                    <GraduationCap className="w-6 h-6 text-sky-400" />
                  )}
                </div>
                <div>
                  <h3 className="font-extrabold text-sm">{currentTeacherName}</h3>
                  <p className="text-[11px] text-sky-300">শাহী কোশ্চেনস এআই · শুধুমাত্র পড়ালেখার জন্য</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setTeacherType(teacherType === 'sir' ? 'madam' : 'sir')}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-sky-300 border border-slate-700 transition"
                >
                  {teacherType === 'sir' ? 'শিক্ষিকাকে জিজ্ঞাসা করুন' : 'শিক্ষককে জিজ্ঞাসা করুন'}
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  aria-label="বন্ধ করুন"
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Chat Messages */}
            <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-50 dark:bg-slate-950">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.sender === 'teacher' && (
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0 mt-1 shadow-sm">
                      {msg.isStreaming ? (
                        <Sparkles className="w-4 h-4 animate-spin" />
                      ) : (
                        <Bot className="w-4 h-4" />
                      )}
                    </div>
                  )}
                  <div
                    className={`max-w-[85%] rounded-2xl p-4 space-y-3 text-xs sm:text-sm transition-all ${
                      msg.sender === 'user'
                        ? 'bg-sky-600 text-white rounded-tr-none'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-none shadow-sm'
                    }`}
                  >
                    {msg.image && (
                      <img src={msg.image} alt="Uploaded problem" className="rounded-xl max-h-48 w-full object-cover" />
                    )}

                    {msg.isStreaming && !msg.text ? (
                      <div className="flex items-center gap-2 py-1 text-sky-500 font-semibold">
                        <span className="w-2 h-2 rounded-full bg-sky-500 animate-bounce" />
                        <span className="w-2 h-2 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.15s]" />
                        <span className="w-2 h-2 rounded-full bg-sky-400 animate-bounce [animation-delay:0.3s]" />
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">চিন্তা করছি এবং উত্তর সাজাচ্ছি...</span>
                      </div>
                    ) : (
                      <div className="whitespace-pre-line leading-relaxed">
                        {msg.text}
                        {msg.isStreaming && (
                          <span className="inline-block w-2 h-4 ml-1 align-middle bg-sky-500 animate-pulse rounded-sm" />
                        )}
                      </div>
                    )}

                    {/* Recommended Books & Video Classes from Website */}
                    {msg.sender === 'teacher' &&
                      !msg.isStreaming &&
                      ((msg.recommendedBooks && msg.recommendedBooks.length > 0) ||
                        (msg.recommendedClasses && msg.recommendedClasses.length > 0)) && (
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                          <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                            <BookOpenCheck className="w-4 h-4" /> আরও ভালো করে বুঝতে এগুলোর সাহায্য নাও:
                          </p>
                          {msg.recommendedBooks?.map((b) => (
                            <div
                              key={b.id}
                              className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-extrabold truncate">{b.title}</p>
                                <p className="text-[10px] text-slate-500 truncate">{b.author} · {b.type}</p>
                              </div>
                              {b.externalUrl ? (
                                <a
                                  href={b.externalUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[10px] shrink-0"
                                >
                                  বই সম্পর্কে জানুন
                                </a>
                              ) : (
                                onOpenBook && (
                                  <button
                                    onClick={() => {
                                      setIsOpen(false);
                                      onOpenBook(b.id, b.kind);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-bold text-[10px] shrink-0"
                                  >
                                    বই দেখুন
                                  </button>
                                )
                              )}
                            </div>
                          ))}
                          {msg.recommendedClasses?.map((c) => (
                            <div
                              key={c.id}
                              className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <PlayCircle className="w-5 h-5 text-rose-500 shrink-0" />
                                <div className="min-w-0">
                                  <p className="font-extrabold text-sky-700 dark:text-sky-300 truncate">{c.title}</p>
                                  <p className="text-[10px] text-slate-500">{c.subject} · গুরুত্বপূর্ণ ভিডিও ক্লাস</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {onOpenVideoClass && (
                                  <button
                                    onClick={() => {
                                      setIsOpen(false);
                                      onOpenVideoClass(c.id);
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 text-white font-bold text-[10px]"
                                  >
                                    দেখুন
                                  </button>
                                )}
                                <a
                                  href={c.youtubeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg bg-rose-600 text-white"
                                  title="YouTube-এ দেখুন"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                    <p className={`text-[10px] text-right ${msg.sender === 'user' ? 'text-sky-200' : 'text-slate-400'}`}>
                      {msg.timestamp}
                    </p>
                  </div>
                  {msg.sender === 'user' && (
                    <div className="w-8 h-8 rounded-xl bg-slate-800 text-white flex items-center justify-center shrink-0 mt-1">
                      <User className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Form */}
            <form onSubmit={handleSendMessage} className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-2 shrink-0">
              {selectedImage && (
                <div className="flex items-center justify-between p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                  <span className="truncate">প্রশ্নের ছবি সংযুক্ত করা হয়েছে</span>
                  <button type="button" onClick={() => setSelectedImage(null)} className="text-rose-500 font-bold">মুছুন</button>
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept="image/*"
                  ref={fileInputRef}
                  onChange={handleImageSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="প্রশ্নের ছবি আপলোড করুন"
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>
                <input
                  type="text"
                  value={inputMessage}
                  onChange={(e) => setInputMessage(e.target.value)}
                  disabled={isStreaming}
                  placeholder="যেমন: রাইট ফর্ম অফ ভার্ব কিভাবে সহজে পড়া যায়?"
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm outline-none focus:border-sky-500 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isStreaming}
                  aria-label="পাঠান"
                  className="p-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white shrink-0 shadow-md disabled:opacity-50"
                >
                  <Send className="w-5 h-5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
