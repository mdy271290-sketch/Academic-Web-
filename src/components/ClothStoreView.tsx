import React, { useState } from 'react';
import {
  ArrowLeft, ShoppingBag, Search, Tag, CheckCircle2, X, ShieldCheck
} from 'lucide-react';
import { ClothProduct, User } from '../types';
import { isSafeUrl } from '../utils/coverGenerator';
import { syncInquiryDirectToCloud, syncOrderDirectToCloud } from '../utils/cloudSync';

interface ClothStoreViewProps {
  products: ClothProduct[];
  currentUser: User | null;
  authToken: string;
  academyName: string;
  paymentBkash?: string;
  paymentNagad?: string;
  paymentRocket?: string;
  onExitStore: () => void;
  onOpenAdminCloth: () => void;
  onRequireLogin: () => void;
  onNotify: (msg: string) => void;
}

const CLOTH_CATEGORIES = ['সব পোশাক', 'T-Shirt', 'Polo', 'Hoodie', 'Panjabi', 'Jacket', 'Cap', 'Accessories'];

export const ClothStoreView: React.FC<ClothStoreViewProps> = ({
  products,
  currentUser,
  authToken,
  academyName,
  paymentBkash,
  paymentNagad,
  paymentRocket,
  onExitStore,
  onOpenAdminCloth,
  onRequireLogin,
  onNotify,
}) => {
  const isAdmin = currentUser?.role === 'Admin';
  const [selectedCategory, setSelectedCategory] = useState('সব পোশাক');
  const [search, setSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<ClothProduct | null>(null);
  const [selectedSize, setSelectedSize] = useState('L');
  const [userPhone, setUserPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [payMethod, setPayMethod] = useState<'bKash' | 'Nagad' | 'Rocket'>('bKash');
  const [trxId, setTrxId] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredProducts = products.filter((p) => {
    const matchCat = selectedCategory === 'সব পোশাক' || p.category.toLowerCase() === selectedCategory.toLowerCase();
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.color.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const handleOpenOrder = (product: ClothProduct) => {
    setSelectedProduct(product);
    setSelectedSize(product.sizes?.[0] || 'L');
    setUserPhone(currentUser?.mobile || '');
    setDeliveryAddress(currentUser?.address || '');
    setGuestName(currentUser?.name || '');
    setGuestEmail(currentUser?.email || '');
    setTrxId('');
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    if (!deliveryAddress.trim()) {
      onNotify('ডেলিভারির ঠিকানা দিন।');
      return;
    }
    if (!userPhone.trim() || userPhone.trim().length < 6) {
      onNotify('সচল মোবাইল নম্বর লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      if (currentUser && authToken) {
        const res = await fetch('/api/payments', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            itemId: selectedProduct.id,
            itemType: 'cloth',
            itemTitle: `${selectedProduct.name} (${selectedSize})`,
            amount: selectedProduct.price,
            method: payMethod,
            trxId,
            size: selectedSize,
            userPhone: userPhone.trim(),
            deliveryAddress: deliveryAddress.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          onNotify(data.message || 'অর্ডার জমা দেওয়া যায়নি।');
          return;
        }
        if (data.payment) {
          await syncOrderDirectToCloud(data.payment);
        }
        setSelectedProduct(null);
        onNotify(data.message || 'অর্ডার স্থায়ীভাবে জমা হয়েছে!');
      } else {
        if (!guestName.trim() || guestName.trim().length < 2) {
          onNotify('আপনার পূর্ণ নাম লিখুন।');
          return;
        }
        const messageText = `পণ্য: ${selectedProduct.name} | সাইজ: ${selectedSize} | মূল্য: ৳${selectedProduct.price} | পেমেন্ট: ${payMethod} ${trxId ? `(TrxID: ${trxId})` : '(ক্যাশ/যোগাযোগে)'} | ঠিকানা: ${deliveryAddress.trim()}`;
        const res = await fetch('/api/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: guestName.trim(),
            phone: userPhone.trim(),
            email: guestEmail.trim(),
            inquiryType: 'ক্লোথ স্টোর অর্ডার',
            subject: `${selectedProduct.name} (${selectedSize}) - ৳${selectedProduct.price}`,
            message: messageText,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          onNotify(data.message || 'অর্ডার তথ্য সংরক্ষণ করা যায়নি।');
          return;
        }
        if (data.inquiry) {
          await syncInquiryDirectToCloud(data.inquiry);
        }
        setSelectedProduct(null);
        onNotify('আপনার অর্ডার ও যোগাযোগের তথ্য স্থায়ীভাবে সংরক্ষিত হয়েছে! শীঘ্রই কল করা হবে।');
      }
    } catch {
      onNotify('সার্ভারের সাথে সংযোগ বিচ্ছিন্ন হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 dark:bg-zinc-950 text-stone-900 dark:text-stone-100 pb-24">
      {/* Brand Storefront Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-b border-stone-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              onClick={onExitStore}
              className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl border border-stone-300 dark:border-zinc-700 hover:bg-stone-100 dark:hover:bg-zinc-800 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">মূল ওয়েবসাইটে ফিরুন</span>
              <span className="sm:hidden">হোম</span>
            </button>
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5 text-amber-500 shrink-0" />
              <span className="font-extrabold text-xs sm:text-base tracking-tight truncate">
                {academyName} — ক্লোথ স্টোর
              </span>
            </div>
          </div>

          {isAdmin && (
            <button
              onClick={onOpenAdminCloth}
              className="px-2.5 sm:px-4 py-2 rounded-xl bg-stone-900 dark:bg-amber-500 text-white dark:text-zinc-950 text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">+ প্রোডাক্ট যুক্ত করুন (অ্যাডমিন)</span>
              <span className="sm:hidden">+ প্রোডাক্ট</span>
            </button>
          )}
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-10">
        {/* Clothing Brand Hero Showcase */}
        <section className="rounded-3xl bg-zinc-900 text-white p-8 sm:p-12 border border-zinc-800 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-semibold text-amber-400 tracking-wide">
              অফিসিয়াল অ্যাপারেল ও লাইফস্টাইল কালেকশন
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              প্রিমিয়াম টি-শার্ট, হুডি ও ব্র্যান্ড ক্লোথিং কালেকশন
            </h1>
            <p className="text-sm text-zinc-300 max-w-xl leading-relaxed">
              আরামদায়ক ১০০% কটন ফ্যাব্রিক ও আধুনিক ডিজাইনের টি-শার্ট, পোলো, পাঞ্জাবি ও শীতকালীন হুডি সরাসরি অনলাইনে অর্ডার করুন।
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="টি-শার্ট, হুডি বা কালার খুঁজুন..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>
            </div>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-3 text-xs">
            <div className="p-4 rounded-2xl bg-zinc-800/70 border border-zinc-700/60 space-y-1">
              <p className="font-extrabold text-base text-amber-400">১০০% কটন</p>
              <p className="text-zinc-300">প্রিমিয়াম জিএসএম কাপড় ও নিখুঁত সেলাই</p>
            </div>
            <div className="p-4 rounded-2xl bg-zinc-800/70 border border-zinc-700/60 space-y-1">
              <p className="font-extrabold text-base text-emerald-400">সারা দেশে ডেলিভারি</p>
              <p className="text-zinc-300">দ্রুত ও নিরাপদ হোম ডেলিভারি সুবিধা</p>
            </div>
            <div className="p-4 rounded-2xl bg-zinc-800/70 border border-zinc-700/60 space-y-1 col-span-2">
              <p className="font-extrabold text-sm text-white">সহজ সাইজ ও অর্ডার ট্র্যাকিং</p>
              <p className="text-zinc-400">M, L, XL, XXL সকল সাইজে সরাসরি অর্ডার করুন</p>
            </div>
          </div>
        </section>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap gap-2">
          {CLOTH_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-stone-900 dark:bg-amber-500 text-white dark:text-zinc-950 shadow-sm'
                  : 'bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 text-stone-700 dark:text-stone-300'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Products Catalog Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-14 text-center space-y-3">
            <ShoppingBag className="w-12 h-12 text-stone-400 mx-auto" />
            <h3 className="text-lg font-bold">ক্লোথ স্টোরে এখনো কোনো প্রোডাক্ট যুক্ত হয়নি</h3>
            <p className="text-sm text-stone-500 max-w-md mx-auto">
              {isAdmin
                ? 'অ্যাডমিন প্যানেলের "ক্লোথ স্টোর" বিভাগ থেকে টি-শার্ট, হুডি বা অন্যান্য পোশাক যুক্ত করুন।'
                : 'অ্যাডমিন নতুন পোশাক যুক্ত করলে এখানে দেখতে ও অর্ডার করতে পারবেন।'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredProducts.map((product) => (
              <article
                key={product.id}
                className="group rounded-2xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden hover:border-amber-500/60 transition flex flex-col justify-between"
              >
                <div>
                  <div className="aspect-[4/5] w-full bg-stone-100 dark:bg-zinc-950 overflow-hidden relative">
                    {product.image && isSafeUrl(product.image) ? (
                      <img
                        src={product.image}
                        alt={product.name}
                        className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-stone-400">
                        <ShoppingBag className="w-10 h-10 mb-2" />
                        <span className="text-xs font-bold">{product.name}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-4 space-y-1.5">
                    <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                      {product.category} · কালার: {product.color}
                    </p>
                    <h3 className="font-bold text-base text-stone-900 dark:text-white line-clamp-1">{product.name}</h3>
                    {product.description && (
                      <p className="text-xs text-stone-600 dark:text-stone-300 line-clamp-2">{product.description}</p>
                    )}
                    <p className="text-[11px] text-stone-500 pt-1">
                      সাইজ: {product.sizes.join(', ')}
                    </p>
                  </div>
                </div>
                <div className="px-4 pb-4 pt-2 border-t border-stone-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-lg tabular-nums text-stone-900 dark:text-amber-400">
                      ৳{product.price}
                    </span>
                    {product.originalPrice && product.originalPrice > product.price && (
                      <span className="ml-2 text-xs line-through text-stone-400 tabular-nums">
                        ৳{product.originalPrice}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => handleOpenOrder(product)}
                    disabled={!product.inStock}
                    className="px-4 py-2 rounded-xl bg-stone-900 dark:bg-amber-500 text-white dark:text-zinc-950 font-extrabold text-xs hover:opacity-90 transition disabled:opacity-50"
                  >
                    {product.inStock ? 'অর্ডার করুন' : 'স্টক শেষ'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Order Checkout Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmitOrder}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-800 p-6 space-y-4 my-6"
          >
            <div className="flex justify-between items-center">
              <h3 className="font-extrabold text-lg flex items-center gap-2">
                <Tag className="w-5 h-5 text-amber-500" /> পোশাক অর্ডার ফর্ম
              </h3>
              <button type="button" onClick={() => setSelectedProduct(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-zinc-950 border border-stone-200 dark:border-zinc-800 flex justify-between items-center text-sm">
              <span className="font-bold truncate pr-2">{selectedProduct.name}</span>
              <span className="font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                ৳{selectedProduct.price}
              </span>
            </div>

            {(!currentUser || !authToken) && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-amber-700 dark:text-amber-300 font-semibold">
                  লগইন ছাড়াই অর্ডার তথ্য জমা দিতে পারবেন
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProduct(null);
                    onRequireLogin();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 text-zinc-950 font-bold whitespace-nowrap"
                >
                  লগইন করুন
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-stone-500 mb-1.5">সাইজ বেছে নিন</label>
              <div className="flex flex-wrap gap-2">
                {selectedProduct.sizes.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSize(sz)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                      selectedSize === sz
                        ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'border-stone-200 dark:border-zinc-800'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {(!currentUser || !authToken) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-stone-500 mb-1">আপনার নাম *</label>
                  <input
                    type="text"
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="পূর্ণ নাম"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-500 mb-1">ইমেইল (ঐচ্ছিক)</label>
                  <input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="email@gmail.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-xs sm:text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-stone-500 mb-1">মোবাইল নম্বর *</label>
              <input
                type="tel"
                required
                value={userPhone}
                onChange={(e) => setUserPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-500 mb-1">ডেলিভারি ঠিকানা *</label>
              <textarea
                required
                rows={2}
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="বাড়ি/রোড, এলাকা, থানা ও জেলা লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-500 mb-1.5">পেমেন্ট মাধ্যম</label>
              <div className="grid grid-cols-3 gap-2">
                {(['bKash', 'Nagad', 'Rocket'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMethod(m)}
                    className={`py-2 rounded-xl text-xs font-bold border ${
                      payMethod === m
                        ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'border-stone-200 dark:border-zinc-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-stone-500 mt-1.5">
                {payMethod === 'bKash' && paymentBkash ? `bKash: ${paymentBkash}` : ''}
                {payMethod === 'Nagad' && paymentNagad ? `Nagad: ${paymentNagad}` : ''}
                {payMethod === 'Rocket' && paymentRocket ? `Rocket: ${paymentRocket}` : ''}
                {!paymentBkash && !paymentNagad && !paymentRocket && 'পেমেন্ট সম্পন্ন করে নিচে Transaction ID (TrxID) লিখুন।'}
              </p>
            </div>

            <input
              type="text"
              required={Boolean(currentUser && authToken)}
              value={trxId}
              onChange={(e) => setTrxId(e.target.value)}
              placeholder={currentUser ? 'Transaction ID (TrxID) *' : 'Transaction ID (অথবা ক্যাশ অন ডেলিভারি)'}
              className="w-full px-4 py-3 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-50 dark:bg-zinc-950 text-sm font-mono uppercase"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'জমা হচ্ছে...' : 'অর্ডার কনফার্ম করুন'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
