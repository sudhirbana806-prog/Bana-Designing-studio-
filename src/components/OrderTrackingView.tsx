import React, { useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  LogOut,
  MessageCircle,
  Package,
  Ruler,
  Scissors,
  Search,
  ShieldCheck,
  Star,
  Truck,
  Wrench,
} from 'lucide-react';
import { STUDIO_CONTACTS } from '../config/contacts';
import { AppNotification, Order, OrderStatus, ProductReview, StoreSettings } from '../types';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import { buildOrderWhatsAppUrl, formatINR } from '../utils/whatsapp';
import { CustomerAuthBox, CustomerAuthSuccessPayload } from './CustomerAuthBox';

interface OrderTrackingViewProps {
  orders: Order[];
  notifications: AppNotification[];
  settings: StoreSettings;
  highlightedOrderId?: string | null;
  isCustomerAuthenticated: boolean;
  customerPhone?: string;
  customerEmail?: string;
  isFirebaseMasterAdmin?: boolean;
  productReviews: ProductReview[];
  onCustomerAuthenticated: (payload: CustomerAuthSuccessPayload) => void;
  onCustomerLogout: () => Promise<void>;
  onSignInGoogle?: () => Promise<void>;
  onOpenAdminPanel?: () => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onBookInstallation: () => void;
  onSubmitOrderReview: (orderId: string, rating: number, review: string) => void;
  onSubmitProductReview: (payload: {
    productId: string;
    orderId?: string;
    rating: number;
    comment: string;
    photoUrl?: string;
  }) => Promise<void>;
}

const ORDER_STAGES: Array<{
  status: OrderStatus;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { status: 'ऑर्डर मिला', label: 'ऑर्डर मिला', icon: Package },
  { status: 'नाप की पुष्टि', label: 'नाप की पुष्टि', icon: Ruler },
  { status: 'सिलाई शुरू', label: 'सिलाई शुरू', icon: Scissors },
  { status: 'सिलाई पूरी', label: 'सिलाई पूरी', icon: CheckCircle2 },
  { status: 'डिलीवरी के लिए निकला', label: 'डिलीवरी के लिए निकला', icon: Truck },
  { status: 'डिलीवर हुआ', label: 'डिलीवर हुआ', icon: Check },
  { status: 'इंस्टॉलेशन पूरा', label: 'इंस्टॉलेशन पूरा', icon: Wrench },
];

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  orders,
  notifications,
  settings,
  highlightedOrderId,
  isCustomerAuthenticated,
  customerPhone,
  customerEmail,
  isFirebaseMasterAdmin = false,
  productReviews,
  onCustomerAuthenticated,
  onCustomerLogout,
  onSignInGoogle,
  onOpenAdminPanel,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onBookInstallation,
  onSubmitOrderReview,
  onSubmitProductReview,
}) => {
  const [lookupId, setLookupId] = useState(highlightedOrderId || orders[0]?.id || '');
  const [selectedOrderId, setSelectedOrderId] = useState(highlightedOrderId || orders[0]?.id || '');
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  const [itemReviewRating, setItemReviewRating] = useState<Record<string, number>>({});
  const [itemReviewComment, setItemReviewComment] = useState<Record<string, string>>({});
  const [itemReviewPhoto, setItemReviewPhoto] = useState<Record<string, string>>({});
  const [itemReviewBusy, setItemReviewBusy] = useState<string | null>(null);
  const [itemReviewErr, setItemReviewErr] = useState<string>('');

  useEffect(() => {
    if (highlightedOrderId) {
      setLookupId(highlightedOrderId);
      setSelectedOrderId(highlightedOrderId);
    }
  }, [highlightedOrderId]);

  useEffect(() => {
    if (!selectedOrderId && orders.length > 0) {
      setSelectedOrderId(orders[0].id);
      setLookupId(orders[0].id);
    }
  }, [orders, selectedOrderId]);

  const activeOrder =
    orders.find((o) => o.id.toLowerCase() === selectedOrderId.trim().toLowerCase()) ||
    orders[0];

  const activeStageIndex = activeOrder
    ? ORDER_STAGES.findIndex((s) => s.status === activeOrder.status)
    : 0;

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const match = orders.find(
      (o) =>
        o.id.toLowerCase() === lookupId.trim().toLowerCase() ||
        o.phone === lookupId.trim()
    );
    if (match) {
      setSelectedOrderId(match.id);
    }
  };

  if (!isCustomerAuthenticated && orders.length === 0) {
    return (
      <section className="mx-auto max-w-2xl px-4 sm:px-6 py-10 sm:py-14 space-y-6">
        <div className="text-center space-y-1.5">
          <p className="text-xs font-semibold text-[#115E59]">
            {STUDIO_CONTACTS.studioName} · {STUDIO_CONTACTS.tagline}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B]">
            मेरे ऑर्डर और लाइव ट्रैकिंग
          </h1>
          <p className="text-xs sm:text-sm text-[#52525B]">
            गोपनीयता सुरक्षा के लिए केवल लॉग-इन किए हुए ग्राहक ही अपने ऑर्डर व रसीद देख सकते हैं।
          </p>
        </div>

        <CustomerAuthBox
          title="अपने ऑर्डर देखने के लिए फ़ोन OTP से लॉगिन करें"
          subtitle="जिस मोबाइल नंबर से ऑर्डर किया है, उसी पर 6 अंकों का OTP मँगाकर अपने सभी पुराने व चालू ऑर्डर देखें।"
          initialPhone={customerPhone}
          onAuthenticated={onCustomerAuthenticated}
          onSignInGoogle={onSignInGoogle}
        />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E3DD] pb-5">
        <div>
          <p className="text-xs text-[#52525B]">
            {STUDIO_CONTACTS.studioName} · {STUDIO_CONTACTS.tagline}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B] mt-1">
            मेरे ऑर्डर, ट्रैकिंग और नोटिफ़िकेशन
          </h1>
          {isCustomerAuthenticated && (
            <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs">
              <span className="px-2.5 py-1 rounded-md bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] font-medium tabular-nums">
                लॉगिन: {customerEmail || customerPhone || 'सत्यापित खाता'}
              </span>
              {isFirebaseMasterAdmin && onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={onOpenAdminPanel}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#115E59] text-white font-semibold hover:bg-[#0F4C47] cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>मास्टर एडमिन पैनल खोलें</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onCustomerLogout()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] hover:bg-[#FEE2E2] font-medium cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>लॉगआउट</span>
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="ऑर्डर ID (जैसे BANA-1041) खोजें"
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            ट्रैक करें
          </button>
        </form>
      </div>

      {/* Quick Order Switcher */}
      {orders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#71717A] mr-1">आपके ऑर्डर ({orders.length}):</span>
          {orders.map((ord) => (
            <button
              key={ord.id}
              type="button"
              onClick={() => {
                setSelectedOrderId(ord.id);
                setLookupId(ord.id);
              }}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors tabular-nums cursor-pointer ${
                activeOrder?.id === ord.id
                  ? 'bg-[#115E59] text-white border-[#115E59]'
                  : 'bg-white text-[#18181B] border-[#E5E3DD] hover:border-[#115E59]'
              }`}
            >
              {ord.id} · {ord.status}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {!activeOrder ? (
            <div className="bg-white border border-[#E5E3DD] rounded-2xl p-10 text-center space-y-2">
              <p className="text-base font-medium text-[#18181B]">
                इस खाते में अभी कोई ऑर्डर दर्ज नहीं है।
              </p>
              <p className="text-xs text-[#52525B]">
                कैटलॉग या कस्टम साइज़ कैलकुलेटर से अपना पहला पर्दा ऑर्डर करें।
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-7">
              {/* Branded Receipt Header */}
              <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-[#18181B]">
                    {STUDIO_CONTACTS.studioName}
                  </p>
                  <p className="text-[11px] font-medium text-[#115E59]">
                    {STUDIO_CONTACTS.tagline}
                  </p>
                </div>
                <span className="text-[11px] text-[#52525B] tabular-nums">
                  {settings.shopAddress}
                </span>
              </div>

              {/* Order Summary */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#F0EEE9] pb-5">
                <div>
                  <p className="text-xs text-[#71717A] tabular-nums">
                    रसीद व ऑर्डर आईडी: {activeOrder.id} · {activeOrder.createdAt}
                  </p>
                  <h2 className="text-xl font-semibold text-[#18181B] mt-1">
                    {activeOrder.customerName} — {activeOrder.status}
                  </h2>
                  <p className="text-xs text-[#52525B] mt-1">
                    {activeOrder.address}
                    {activeOrder.city &&
                    !activeOrder.address.toLowerCase().includes(activeOrder.city.toLowerCase())
                      ? `, ${activeOrder.city}`
                      : ''}
                    , पिन: {activeOrder.pincode}
                  </p>
                </div>

                <div className="text-right space-y-1">
                  <p className="text-xs text-[#71717A]">
                    {activeOrder.paymentMethod} ({activeOrder.paymentPlan})
                  </p>
                  <p className="text-xl font-semibold text-[#115E59] tabular-nums">
                    {formatINR(activeOrder.total)}
                  </p>
                  {activeOrder.balanceOnDelivery > 0 && (
                    <p className="text-[11px] text-[#52525B] tabular-nums">
                      चुकाया: {formatINR(activeOrder.paidNow)} · शेष:{' '}
                      {formatINR(activeOrder.balanceOnDelivery)}
                    </p>
                  )}
                </div>
              </div>

              {/* 7-Stage Stepper */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                {ORDER_STAGES.map((stage, idx) => {
                  const Icon = stage.icon;
                  const completed = idx <= activeStageIndex;
                  const isCurrent = idx === activeStageIndex;
                  return (
                    <div
                      key={stage.status}
                      className={`p-3 rounded-xl border transition-colors ${
                        isCurrent
                          ? 'border-[#115E59] bg-[#115E59]/5'
                          : completed
                          ? 'border-[#D6D3CD] bg-[#FAF9F7]'
                          : 'border-[#F0EEE9] bg-white opacity-55'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center ${
                            completed
                              ? 'bg-[#115E59] text-white'
                              : 'bg-[#F3F2EE] text-[#71717A]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                        </span>
                        <span className="text-[10px] font-medium text-[#71717A] tabular-nums">
                          0{idx + 1}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#18181B] leading-snug">
                        {stage.label}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* WhatsApp Receipt & Installation Actions */}
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={buildOrderWhatsAppUrl(settings, activeOrder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>व्हाट्सएप पर रसीद कॉपी भेजें</span>
                </a>
                <button
                  type="button"
                  onClick={onBookInstallation}
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#115E59] bg-white border border-[#115E59] hover:bg-[#115E59]/5 rounded-lg cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>फ़िटिंग व इंस्टॉलेशन बुक करें</span>
                </button>
              </div>

              {/* Status Log */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[#18181B]">ऑर्डर अपडेट लॉग</h3>
                <div className="divide-y divide-[#F0EEE9] border border-[#E5E3DD] rounded-xl px-4">
                  {activeOrder.statusHistory.map((ev, i) => (
                    <div
                      key={i}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#18181B]">{ev.status}</span>
                        <span className="text-[#52525B] ml-2">— {ev.note}</span>
                      </div>
                      <span className="text-[#71717A] tabular-nums shrink-0">{ev.timestamp}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Items Summary */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-[#18181B]">ऑर्डर रसीद विवरण</h3>
                <div className="divide-y divide-[#F0EEE9] border border-[#E5E3DD] rounded-xl px-4">
                  {activeOrder.items.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#18181B] truncate">
                          {item.name} × {item.quantity}
                        </p>
                        <p className="text-[#71717A]">
                          {item.fabric} · {item.colorName} · {item.sizeLabel}
                        </p>
                      </div>
                      <span className="font-semibold text-[#18181B] tabular-nums shrink-0">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Post-Delivery / Post-Installation Verified Product Photo Reviews & Order Rating */}
              {(activeOrder.status === 'डिलीवर हुआ' ||
                activeOrder.status === 'इंस्टॉलेशन पूरा') && (
                <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-4 sm:p-5 space-y-4">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#18181B]">
                      पर्दे लग जाने के बाद अपनी रेटिंग व फ़ोटो रिव्यू दें (केवल सत्यापित खरीदार)
                    </p>

                    {itemReviewErr && (
                      <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                        {itemReviewErr}
                      </p>
                    )}

                    <div className="space-y-3">
                      {activeOrder.items.map((item) => {
                        const existingReview = productReviews.find(
                          (r) =>
                            r.orderId === activeOrder.id && r.productId === item.productId
                        );
                        const rVal = itemReviewRating[item.productId] ?? 5;
                        const cVal = itemReviewComment[item.productId] ?? '';
                        const pVal = itemReviewPhoto[item.productId] ?? '';

                        return (
                          <div
                            key={item.id}
                            className="bg-white border border-[#E5E3DD] rounded-xl p-3.5 space-y-2.5"
                          >
                            <p className="text-xs font-semibold text-[#18181B]">{item.name}</p>
                            {existingReview ? (
                              <div className="text-xs space-y-1 text-[#15803D]">
                                <div className="flex items-center gap-1 text-[#D97706]">
                                  {Array.from({ length: existingReview.rating }).map((_, i) => (
                                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                                  ))}
                                  <span className="text-[11px] text-[#15803D] ml-1.5 font-medium">
                                    आपका रिव्यू प्रकाशित ✓
                                  </span>
                                </div>
                                <p className="text-[#52525B]">{existingReview.comment}</p>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <div className="flex items-center gap-1.5">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <button
                                      key={s}
                                      type="button"
                                      onClick={() =>
                                        setItemReviewRating((prev) => ({
                                          ...prev,
                                          [item.productId]: s,
                                        }))
                                      }
                                      className="p-0.5 cursor-pointer"
                                    >
                                      <Star
                                        className={`w-5 h-5 ${
                                          s <= rVal
                                            ? 'text-[#D97706] fill-current'
                                            : 'text-[#D4D4D8]'
                                        }`}
                                      />
                                    </button>
                                  ))}
                                </div>
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    type="text"
                                    value={cVal}
                                    onChange={(e) =>
                                      setItemReviewComment((prev) => ({
                                        ...prev,
                                        [item.productId]: e.target.value,
                                      }))
                                    }
                                    placeholder="लगने के बाद पर्दा कैसा लगा?"
                                    className="flex-1 min-h-[40px] px-3 py-1.5 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                                  />
                                  <label className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#115E59] bg-[#115E59]/10 hover:bg-[#115E59]/15 rounded-lg cursor-pointer shrink-0">
                                    <Camera className="w-3.5 h-3.5" />
                                    <span>{pVal ? 'फ़ोटो चुनी ✓' : 'फ़ोटो जोड़ें'}</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        setItemReviewErr('');
                                        try {
                                          const compressed = await compressImageFileToDataUrl(file);
                                          setItemReviewPhoto((prev) => ({
                                            ...prev,
                                            [item.productId]: compressed,
                                          }));
                                        } catch (err: unknown) {
                                          setItemReviewErr(
                                            err instanceof Error
                                              ? err.message
                                              : 'फ़ोटो अपलोड नहीं हो सकी।'
                                          );
                                        } finally {
                                          e.target.value = '';
                                        }
                                      }}
                                      className="sr-only"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    disabled={
                                      itemReviewBusy === item.productId || !cVal.trim()
                                    }
                                    onClick={async () => {
                                      setItemReviewErr('');
                                      setItemReviewBusy(item.productId);
                                      try {
                                        await onSubmitProductReview({
                                          productId: item.productId,
                                          orderId: activeOrder.id,
                                          rating: rVal,
                                          comment: cVal.trim(),
                                          photoUrl: pVal || undefined,
                                        });
                                      } catch (err: unknown) {
                                        setItemReviewErr(
                                          err instanceof Error
                                            ? err.message
                                            : 'रिव्यू सेव नहीं हो सका।'
                                        );
                                      } finally {
                                        setItemReviewBusy(null);
                                      }
                                    }}
                                    className="min-h-[40px] px-4 py-1.5 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:bg-[#A1A1AA] rounded-lg cursor-pointer shrink-0"
                                  >
                                    {itemReviewBusy === item.productId ? 'भेज रहे हैं...' : 'रिव्यू भेजें'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {activeOrder.rating ? (
                    <div className="pt-2 border-t border-[#E5E3DD] space-y-1">
                      <p className="text-xs font-semibold text-[#18181B]">समग्र ऑर्डर व फ़िटिंग रेटिंग</p>
                      <div className="flex items-center gap-1 text-[#D97706]">
                        {Array.from({ length: activeOrder.rating }).map((_, idx) => (
                          <Star key={idx} className="w-4 h-4 fill-current" />
                        ))}
                      </div>
                      {activeOrder.review && (
                        <p className="text-xs text-[#52525B]">{activeOrder.review}</p>
                      )}
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-[#E5E3DD] space-y-2.5">
                      <p className="text-xs font-semibold text-[#18181B]">
                        समग्र डिलीवरी व इंस्टॉलेशन अनुभव:
                      </p>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setRating(s)}
                            className="cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                s <= rating ? 'text-[#D97706] fill-current' : 'text-[#D4D4D8]'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={reviewText}
                          onChange={(e) => setReviewText(e.target.value)}
                          placeholder="फ़िटिंग व सेवा पर फ़ीडबैक लिखें..."
                          className="flex-1 min-h-[40px] px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onSubmitOrderReview(activeOrder.id, rating, reviewText);
                            setReviewText('');
                          }}
                          className="min-h-[40px] px-4 py-2 text-xs font-medium text-white bg-[#18181B] rounded-lg cursor-pointer"
                        >
                          सबमिट करें
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Notifications */}
        <div className="lg:col-span-4 bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#F0EEE9] pb-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#115E59]" />
              <h3 className="text-sm font-semibold text-[#18181B]">
                नोटिफ़िकेशन ({unreadCount} नए)
              </h3>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllNotificationsRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#115E59] hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>सभी पढ़ें</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-xs text-[#71717A] py-6 text-center">
                अभी कोई नया नोटिफ़िकेशन नहीं है।
              </p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onMarkNotificationRead(n.id);
                    if (n.referenceId && n.category === 'order') {
                      setSelectedOrderId(n.referenceId);
                      setLookupId(n.referenceId);
                    }
                  }}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    n.read
                      ? 'bg-white border-[#F0EEE9]'
                      : 'bg-[#F0FDF4]/60 border-[#BBF7D0]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-[#18181B]">{n.title}</p>
                    {!n.read && (
                      <span className="text-[10px] font-medium text-[#115E59] shrink-0">नया</span>
                    )}
                  </div>
                  <p className="text-xs text-[#52525B] mt-1 leading-relaxed">{n.message}</p>
                  <p className="text-[11px] text-[#71717A] mt-1.5 tabular-nums">{n.timestamp}</p>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
