import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Building2,
  CreditCard,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Smartphone,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { STUDIO_CONTACTS } from '../config/contacts';
import {
  CartItem,
  CustomerPrivateProfile,
  Order,
  PaymentMethod,
  PaymentPlan,
  StoreSettings,
} from '../types';
import { checkServiceArea } from '../utils/serviceArea';
import {
  buildCartWhatsAppMessage,
  buildGeneralWhatsAppUrl,
  formatINR,
} from '../utils/whatsapp';
import { CustomerAuthBox, CustomerAuthSuccessPayload } from './CustomerAuthBox';
import { LocationSelector } from './LocationSelector';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  settings: StoreSettings;
  couponUses?: Record<string, number>;
  savedProfile?: CustomerPrivateProfile | null;
  userEmail?: string | null;
  isCustomerAuthenticated: boolean;
  customerPhone?: string;
  onCustomerAuthenticated: (payload: CustomerAuthSuccessPayload) => void;
  onSignInGoogle?: () => Promise<void>;
  onSaveProfile?: (patch: Partial<CustomerPrivateProfile>) => void;
  onUpdateQty: (itemId: string, qty: number) => void;
  onRemoveItem: (itemId: string) => void;
  onPlaceOrder: (orderPayload: {
    customerName: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    pincode: string;
    deliveryZoneId: string;
    deliveryZoneName: string;
    deliveryFee: number;
    paymentMethod: PaymentMethod;
    paymentPlan: PaymentPlan;
    paidNow: number;
    balanceOnDelivery: number;
    couponCode?: string;
    discountAmount: number;
    measurementRequested: boolean;
    preferredVisitDate?: string;
    subtotal: number;
    total: number;
  }) => Promise<Order>;
  onOrderCreated: (orderId: string) => void;
}

const PAYMENT_OPTIONS: Array<{
  id: PaymentMethod;
  label: string;
  sub: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'UPI', label: 'UPI (GPay / PhonePe)', sub: 'तुरंत बिना अतिरिक्त शुल्क', icon: Smartphone },
  { id: 'कार्ड', label: 'डेबिट / क्रेडिट कार्ड', sub: 'Visa, Mastercard, RuPay', icon: CreditCard },
  { id: 'नेट बैंकिंग', label: 'नेट बैंकिंग', sub: 'सभी प्रमुख भारतीय बैंक', icon: Building2 },
  { id: 'कैश ऑन डिलीवरी', label: 'कैश ऑन डिलीवरी (COD)', sub: 'पर्दे मिलने पर नकद दें', icon: Banknote },
];

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  items,
  settings,
  couponUses = {},
  savedProfile,
  userEmail,
  isCustomerAuthenticated,
  customerPhone,
  onCustomerAuthenticated,
  onSignInGoogle,
  onSaveProfile,
  onUpdateQty,
  onRemoveItem,
  onPlaceOrder,
  onOrderCreated,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [zoneId, setZoneId] = useState(settings.deliveryZones[0]?.id || 'kankroli-city');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string>('');
  const [couponError, setCouponError] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>('पूरा भुगतान');
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('स्टेट बैंक ऑफ़ इंडिया (SBI)');
  const [cardLast4, setCardLast4] = useState('');
  const [customerName, setCustomerName] = useState(savedProfile?.name || '');
  const [phone, setPhone] = useState(savedProfile?.phone || customerPhone || '');
  const [email, setEmail] = useState(savedProfile?.email || userEmail || '');
  const [address, setAddress] = useState(savedProfile?.address || '');
  const [city, setCity] = useState(savedProfile?.city || '');
  const [pincode, setPincode] = useState(savedProfile?.pincode || '');
  const [measurementRequested, setMeasurementRequested] = useState(false);
  const [preferredVisitDate, setPreferredVisitDate] = useState('2026-12-03');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const addressRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (savedProfile?.name && !customerName) setCustomerName(savedProfile.name);
    if ((savedProfile?.phone || customerPhone) && !phone) setPhone(savedProfile?.phone || customerPhone || '');
    if ((savedProfile?.email || userEmail) && !email) setEmail(savedProfile?.email || userEmail || '');
    if (savedProfile?.address && !address) setAddress(savedProfile.address);
    if (savedProfile?.city && !city) setCity(savedProfile.city);
    if (savedProfile?.pincode && !pincode) setPincode(savedProfile.pincode);
  }, [savedProfile, userEmail, customerPhone]);

  const hasCustomItems = useMemo(() => items.some((i) => i.isCustom), [items]);

  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
    [items]
  );

  const selectedZone = useMemo(
    () => settings.deliveryZones.find((z) => z.id === zoneId) || settings.deliveryZones[0],
    [settings.deliveryZones, zoneId]
  );

  const isCouponExpired = (expiresAt?: string) => {
    if (!expiresAt) return false;
    const end = new Date(`${expiresAt}T23:59:59`);
    return Number.isFinite(end.getTime()) && end.getTime() < Date.now();
  };

  const getCouponUsedCount = (code: string, baseUsed?: number) =>
    Math.max(baseUsed ?? 0, couponUses[code.toUpperCase()] ?? 0);

  const activeCoupon = useMemo(
    () =>
      settings.coupons.find(
        (c) =>
          c.active &&
          c.code.toUpperCase() === appliedCouponCode.toUpperCase() &&
          !isCouponExpired(c.expiresAt) &&
          (!c.maxUses || getCouponUsedCount(c.code, c.usedCount) < c.maxUses)
      ),
    [settings.coupons, appliedCouponCode, couponUses]
  );

  const discountAmount = useMemo(() => {
    if (!activeCoupon || subtotal < activeCoupon.minOrder) return 0;
    if (activeCoupon.discountType === 'percent') {
      return Math.round((subtotal * activeCoupon.value) / 100);
    }
    return Math.min(subtotal, activeCoupon.value);
  }, [activeCoupon, subtotal]);

  const deliveryFee = useMemo(() => {
    if (!selectedZone || subtotal === 0) return 0;
    return subtotal - discountAmount >= selectedZone.freeAbove ? 0 : selectedZone.fee;
  }, [selectedZone, subtotal, discountAmount]);

  const total = Math.max(0, subtotal - discountAmount + deliveryFee);

  const { paidNow, balanceOnDelivery } = useMemo(() => {
    if (paymentMethod === 'कैश ऑन डिलीवरी' || paymentPlan === 'कैश ऑन डिलीवरी') {
      return { paidNow: 0, balanceOnDelivery: total };
    }
    if (paymentPlan === '50% एडवांस + 50% डिलीवरी पर') {
      const adv = Math.ceil(total / 2);
      return { paidNow: adv, balanceOnDelivery: total - adv };
    }
    return { paidNow: total, balanceOnDelivery: 0 };
  }, [paymentMethod, paymentPlan, total]);

  const serviceCheck = useMemo(() => {
    const query = pincode.trim().length === 6 ? pincode : `${city} ${address}`.trim();
    return query.trim() ? checkServiceArea(query) : null;
  }, [pincode, city, address]);

  if (!isOpen) return null;

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    const found = settings.coupons.find((c) => c.active && c.code.toUpperCase() === code);
    if (!found) {
      setCouponError('अमान्य या बंद कूपन कोड।');
      return;
    }
    if (isCouponExpired(found.expiresAt)) {
      setCouponError(`यह कूपन कोड (${found.expiresAt}) समाप्त हो चुका है।`);
      return;
    }
    if (found.maxUses && getCouponUsedCount(found.code, found.usedCount) >= found.maxUses) {
      setCouponError('इस कूपन कोड की अधिकतम उपयोग सीमा पूरी हो चुकी है।');
      return;
    }
    if (subtotal < found.minOrder) {
      setCouponError(`यह कोड न्यूनतम ${formatINR(found.minOrder)} के ऑर्डर पर लागू होगा।`);
      return;
    }
    setCouponError('');
    setAppliedCouponCode(found.code);
  };

  const cartWhatsAppUrl = buildGeneralWhatsAppUrl(
    settings.whatsappPhone,
    buildCartWhatsAppMessage({
      items,
      customerName: customerName.trim() || undefined,
      phone: phone.trim() || undefined,
      address: [
        address.trim(),
        city.trim() && !address.toLowerCase().includes(city.trim().toLowerCase()) ? city.trim() : '',
        pincode.trim() ? `पिन: ${pincode.trim()}` : '',
      ]
        .filter(Boolean)
        .join(', ') || undefined,
      deliveryZoneName: selectedZone?.name,
      deliveryFee,
      discountAmount,
      couponCode: activeCoupon?.code,
      subtotal,
      total,
      paymentMethod,
      paymentPlan: paymentMethod === 'कैश ऑन डिलीवरी' ? 'कैश ऑन डिलीवरी' : paymentPlan,
      paidNow,
      balanceOnDelivery,
      measurementRequested,
      preferredVisitDate: measurementRequested ? preferredVisitDate : undefined,
    })
  );

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCustomerAuthenticated) {
      setError('ऑर्डर पक्का करने के लिए कृपया पहले मोबाइल नंबर + OTP से लॉगिन करें।');
      return;
    }
    if (!customerName.trim() || phone.trim().length < 10 || !address.trim() || pincode.trim().length < 6) {
      setError('कृपया नाम, 10 अंकों का फ़ोन नंबर, पूरा पता और 6 अंकों का पिनकोड भरें।');
      return;
    }
    const areaCheck = checkServiceArea(`${address} ${city} ${pincode}`);
    if (!areaCheck.serviceable) {
      setError(areaCheck.messageHi);
      return;
    }
    setError('');
    const effectivePlan: PaymentPlan =
      paymentMethod === 'कैश ऑन डिलीवरी' ? 'कैश ऑन डिलीवरी' : paymentPlan;

    onSaveProfile?.({
      name: customerName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      city: city.trim(),
      pincode: pincode.trim(),
    });

    setSubmitting(true);
    try {
      const created = await onPlaceOrder({
        customerName: customerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        city: city.trim() || selectedZone.name.split(' (')[0],
        pincode: pincode.trim(),
        deliveryZoneId: selectedZone.id,
        deliveryZoneName: selectedZone.name,
        deliveryFee,
        paymentMethod,
        paymentPlan: effectivePlan,
        paidNow,
        balanceOnDelivery,
        couponCode: activeCoupon?.code,
        discountAmount,
        measurementRequested,
        preferredVisitDate: measurementRequested ? preferredVisitDate : undefined,
        subtotal,
        total,
      });
      setStep('cart');
      setAppliedCouponCode('');
      setCouponInput('');
      onClose();
      onOrderCreated(created.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ऑर्डर सेव करने में समस्या आई।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="शॉपिंग बैग">
      <div className="w-full max-w-lg bg-white h-full flex flex-col border-l border-[#E5E3DD] shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E3DD] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#18181B]">
              {step === 'cart' ? `आपका कार्ट (${items.length})` : 'पता, पेमेंट व रसीद'}
            </h2>
            <p className="text-xs text-[#115E59] font-medium">
              {STUDIO_CONTACTS.studioName} · {STUDIO_CONTACTS.tagline}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="p-2 text-[#71717A] hover:text-[#18181B] hover:bg-[#F3F2EE] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-10 h-10 text-[#A1A1AA] mx-auto" />
              <p className="text-base font-medium text-[#18181B]">आपका कार्ट अभी खाली है</p>
              <p className="text-xs text-[#52525B] max-w-xs mx-auto">
                कैटलॉग से पसंदीदा पर्दे चुनें या कस्टम साइज़ डालकर दाम देखें।
              </p>
            </div>
          ) : step === 'cart' ? (
            <>
              <div className="divide-y divide-[#F0EEE9]">
                {items.map((item) => (
                  <div key={item.id} className="py-4 first:pt-0 flex items-start gap-4">
                    <div
                      className="w-16 h-16 rounded-lg border border-[#E5E3DD] shrink-0 overflow-hidden flex items-center justify-center"
                      style={{ backgroundColor: item.colorHex }}
                    >
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[10px] font-medium px-1 text-center text-white drop-shadow">
                          {item.fabric}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[#18181B] truncate">{item.name}</p>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label="हटाएँ"
                          className="text-[#A1A1AA] hover:text-[#DC2626] p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-xs text-[#52525B]">
                        {item.fabric} · {item.colorName} · {item.style}
                      </p>
                      <p className="text-xs text-[#71717A] tabular-nums">
                        नाप: {item.sizeLabel}
                        {item.customSpec ? ` · ${item.customSpec.lining} · ${item.customSpec.rodOption}` : ''}
                      </p>

                      <div className="pt-2 flex items-center justify-between">
                        <div className="inline-flex items-center border border-[#D6D3CD] rounded-md">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, item.quantity - 1)}
                            className="px-2 py-1 text-xs hover:bg-[#F3F2EE] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-medium tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id, item.quantity + 1)}
                            className="px-2 py-1 text-xs hover:bg-[#F3F2EE] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="text-sm font-semibold text-[#18181B] tabular-nums">
                          {formatINR(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Coupon Input */}
              <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[#18181B]">
                  <Tag className="w-3.5 h-3.5 text-[#115E59]" />
                  <span>ऑफ़र / कूपन कोड लगाएँ</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="जैसे: BANA10 या HOME500"
                    className="flex-1 px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg uppercase"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-lg cursor-pointer"
                  >
                    लागू करें
                  </button>
                </div>
                {couponError && <p className="text-[11px] text-[#B91C1C]">{couponError}</p>}
                {activeCoupon && discountAmount > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-[#15803D] font-medium">
                    <span>
                      {activeCoupon.code} लागू ({activeCoupon.title}): −{formatINR(discountAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAppliedCouponCode('')}
                      className="underline cursor-pointer"
                    >
                      हटाएँ
                    </button>
                  </div>
                )}
              </div>

              {/* Delivery Zone */}
              <div className="bg-[#F3F2EE] border border-[#E5E3DD] rounded-xl p-4 space-y-2">
                <label className="block text-xs font-medium text-[#18181B]">
                  डिलीवरी का इलाका व शुल्क चुनें
                </label>
                <select
                  value={zoneId}
                  onChange={(e) => setZoneId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                >
                  {settings.deliveryZones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} — {formatINR(z.fee)} ({formatINR(z.freeAbove)}+ पर मुफ़्त)
                    </option>
                  ))}
                </select>
              </div>

              {hasCustomItems && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-3.5 text-[11px] text-[#92400E] leading-relaxed">
                  <p className="font-semibold mb-0.5">कस्टम सिलाई नीति:</p>
                  <p>{settings.customReturnPolicy}</p>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              {!isCustomerAuthenticated && (
                <CustomerAuthBox
                  title="ऑर्डर पक्का करने के लिए फ़ोन OTP से लॉगिन करें"
                  subtitle="आपका पता और ऑर्डर स्टेटस केवल आपके मोबाइल खाते में सुरक्षित रहेगा।"
                  initialPhone={phone}
                  onAuthenticated={onCustomerAuthenticated}
                  onSignInGoogle={onSignInGoogle}
                />
              )}
              <form id="checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
                {error && (
                  <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#18181B]">
                      ग्राहक व पता विवरण {isCustomerAuthenticated && customerPhone ? `(${customerPhone} सत्यापित ✓)` : ''}
                    </p>
                  </div>

                <LocationSelector
                  compact
                  label="लोकेशन चुनें (करंट / मैनुअल)"
                  currentAddress={address}
                  currentCity={city}
                  currentPincode={pincode}
                  onSelectLocation={(loc) => {
                    setAddress(loc.address);
                    setCity(loc.city);
                    if (loc.pincode) setPincode(loc.pincode);
                    const kankroliZone = settings.deliveryZones.find((z) => z.id === 'kankroli-city');
                    const rajsamandZone = settings.deliveryZones.find((z) => z.id === 'rajsamand-city');
                    if (loc.pincode === '313324' || /kankroli|काँकरोली|कांकरोली/i.test(`${loc.city} ${loc.address}`)) {
                      if (kankroliZone) setZoneId(kankroliZone.id);
                    } else if (rajsamandZone && /rajsamand|rajnagar|राजसमंद|राजनगर/i.test(`${loc.city} ${loc.address}`)) {
                      setZoneId(rajsamandZone.id);
                    }
                  }}
                  onChooseManual={() => addressRef.current?.focus()}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="पूरा नाम *"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="मोबाइल नंबर (10 अंक) *"
                    className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ईमेल (रसीद के लिए - वैकल्पिक)"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
                <textarea
                  ref={addressRef}
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="पूरा डिलीवरी पता (मकान नंबर, कॉलोनी/रोड) *"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="शहर (जैसे: काँकरोली / राजसमंद)"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                  <input
                    type="text"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                    placeholder="पिनकोड (जैसे 313324) *"
                    className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                {serviceCheck && (
                  <p
                    className={`text-[11px] font-medium ${
                      serviceCheck.serviceable ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {serviceCheck.messageHi}
                  </p>
                )}
              </div>

              {/* Measurement / Fitting Option */}
              <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3.5 space-y-2.5">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[#18181B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={measurementRequested}
                    onChange={(e) => setMeasurementRequested(e.target.checked)}
                    className="accent-[#115E59] w-4 h-4"
                  />
                  <span>घर पर नाप या फ़िटिंग विज़िट भी चाहिए</span>
                </label>
                {measurementRequested && (
                  <div>
                    <label className="block text-[11px] text-[#52525B] mb-1">
                      पसंदीदा विज़िट तारीख़
                    </label>
                    <input
                      type="date"
                      value={preferredVisitDate}
                      onChange={(e) => setPreferredVisitDate(e.target.value)}
                      className="w-full px-3 py-2 text-xs tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* Payment Method */}
              <div className="space-y-3 pt-2 border-t border-[#E5E3DD]">
                <p className="text-xs font-semibold text-[#18181B]">पेमेंट का तरीक़ा</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PAYMENT_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = paymentMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(opt.id);
                          if (opt.id === 'कैश ऑन डिलीवरी') {
                            setPaymentPlan('कैश ऑन डिलीवरी');
                          } else if (paymentPlan === 'कैश ऑन डिलीवरी') {
                            setPaymentPlan(hasCustomItems ? '50% एडवांस + 50% डिलीवरी पर' : 'पूरा भुगतान');
                          }
                        }}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#115E59] bg-[#115E59]/5'
                            : 'border-[#E5E3DD] hover:border-[#A1A1AA]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4 text-[#115E59] shrink-0" />
                          <span className="text-xs font-semibold text-[#18181B]">{opt.label}</span>
                        </div>
                        <p className="text-[11px] text-[#71717A] mt-1">{opt.sub}</p>
                      </button>
                    );
                  })}
                </div>

                {/* 50% Advance Option for Custom / Online Orders */}
                {paymentMethod !== 'कैश ऑन डिलीवरी' && (
                  <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3.5 space-y-2">
                    <p className="text-xs font-medium text-[#18181B]">
                      भुगतान योजना {hasCustomItems ? '(कस्टम सिलाई पर 50% एडवांस विकल्प)' : ''}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        ['पूरा भुगतान', '50% एडवांस + 50% डिलीवरी पर'] as PaymentPlan[]
                      ).map((plan) => (
                        <button
                          key={plan}
                          type="button"
                          onClick={() => setPaymentPlan(plan)}
                          className={`px-3 py-2 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                            paymentPlan === plan
                              ? 'border-[#115E59] bg-white text-[#115E59]'
                              : 'border-[#E5E3DD] text-[#52525B]'
                          }`}
                        >
                          {plan}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {paymentMethod === 'UPI' && (
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="आपका UPI आईडी (वैकल्पिक, उदा. name@okaxis)"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                  />
                )}
                {paymentMethod === 'कार्ड' && (
                  <input
                    type="text"
                    maxLength={4}
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                    placeholder="कार्ड के अंतिम 4 अंक (जैसे: 4821)"
                    className="w-full px-3 py-2 text-xs tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                  />
                )}
                {paymentMethod === 'नेट बैंकिंग' && (
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                  >
                    <option>स्टेट बैंक ऑफ़ इंडिया (SBI)</option>
                    <option>HDFC बैंक</option>
                    <option>ICICI बैंक</option>
                    <option>एक्सिस बैंक</option>
                  </select>
                )}
                </div>
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="p-6 border-t border-[#E5E3DD] bg-[#FAF9F7] space-y-3">
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[#52525B]">
                <span>उत्पाद उप-योग</span>
                <span className="tabular-nums text-[#18181B]">{formatINR(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>कूपन छूट ({activeCoupon?.code})</span>
                  <span className="tabular-nums">−{formatINR(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#52525B]">
                <span>डिलीवरी शुल्क</span>
                <span className="tabular-nums text-[#18181B]">
                  {deliveryFee === 0 ? 'मुफ़्त (₹0)' : formatINR(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#18181B] pt-2 border-t border-[#E5E3DD]">
                <span>कुल देय राशि</span>
                <span className="tabular-nums text-[#115E59]">{formatINR(total)}</span>
              </div>
              {balanceOnDelivery > 0 && paymentPlan === '50% एडवांस + 50% डिलीवरी पर' && (
                <p className="text-[11px] text-[#52525B] tabular-nums">
                  अभी एडवांस: {formatINR(paidNow)} · डिलीवरी पर शेष: {formatINR(balanceOnDelivery)}
                </p>
              )}
            </div>

            {step === 'cart' ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setStep('checkout')}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg transition-colors cursor-pointer"
                >
                  <span>पता व पेमेंट पर आगे बढ़ें</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href={cartWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>व्हाट्सएप पर ऑर्डर भेजें</span>
                </a>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="min-h-[44px] px-4 py-3 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded-lg cursor-pointer"
                >
                  वापस जाएँ
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || !isCustomerAuthenticated || Boolean(serviceCheck && !serviceCheck.serviceable)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:bg-[#A1A1AA] rounded-lg transition-colors cursor-pointer"
                >
                  <span>
                    {submitting
                      ? 'ऑर्डर दर्ज हो रहा है...'
                      : !isCustomerAuthenticated
                      ? 'पहले ऊपर OTP से लॉगिन करें'
                      : `ऑर्डर पक्का करें · ${formatINR(paidNow > 0 ? paidNow : total)}`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
