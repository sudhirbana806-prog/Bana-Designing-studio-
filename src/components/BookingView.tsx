import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
  Star,
  Wrench,
} from 'lucide-react';
import { STUDIO_CONTACTS } from '../config/contacts';
import { Booking, BookingType, CustomerPrivateProfile, StoreSettings } from '../types';
import { checkServiceArea } from '../utils/serviceArea';
import {
  buildBookingWhatsAppUrl,
  buildGeneralWhatsAppUrl,
  buildTelUrl,
} from '../utils/whatsapp';
import { CustomerAuthBox, CustomerAuthSuccessPayload } from './CustomerAuthBox';
import { LocationSelector } from './LocationSelector';

interface BookingViewProps {
  initialTab?: BookingType;
  bookings: Booking[];
  settings: StoreSettings;
  savedProfile?: CustomerPrivateProfile | null;
  isCustomerAuthenticated: boolean;
  customerPhone?: string;
  onCustomerAuthenticated: (payload: CustomerAuthSuccessPayload) => void;
  onSignInGoogle?: () => Promise<void>;
  onSaveProfile?: (patch: Partial<CustomerPrivateProfile>) => void;
  onCreateBooking: (booking: Omit<Booking, 'id' | 'status' | 'createdAt'>) => Promise<Booking>;
  onSubmitBookingReview: (bookingId: string, rating: number, review: string) => void;
}

const TIME_SLOTS = [
  'सुबह 10:00 – 12:00',
  'दोपहर 12:00 – 03:00',
  'शाम 03:00 – 06:00',
  'शाम 06:00 – 08:00',
];

const ROD_OPTIONS = [
  'रॉड/चैनल पहले से लगा है (केवल पर्दा टाँगना है)',
  'नया स्टेनलेस स्टील / ब्लैक रॉड लगवाना है',
  'नया ब्रश्ड ब्रास रॉड लगवाना है',
  'डबल ट्रैक / शीयर + मुख्य पर्दा चैनल लगवाना है',
];

export const BookingView: React.FC<BookingViewProps> = ({
  initialTab = 'नाप',
  bookings,
  settings,
  savedProfile,
  isCustomerAuthenticated,
  customerPhone,
  onCustomerAuthenticated,
  onSignInGoogle,
  onSaveProfile,
  onCreateBooking,
  onSubmitBookingReview,
}) => {
  const [activeTab, setActiveTab] = useState<BookingType>(initialTab);
  const [customerName, setCustomerName] = useState(savedProfile?.name || '');
  const [phone, setPhone] = useState(savedProfile?.phone || customerPhone || '');
  const [cityZone, setCityZone] = useState(settings.deliveryZones[0]?.name.split(' (')[0] || 'काँकरोली, राजसमंद');
  const [city, setCity] = useState(savedProfile?.city || '');
  const [pincode, setPincode] = useState(savedProfile?.pincode || '');
  const [address, setAddress] = useState(savedProfile?.address || '');
  const [date, setDate] = useState('2026-12-03');
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [windowsCount, setWindowsCount] = useState(3);
  const [rodRequirement, setRodRequirement] = useState(ROD_OPTIONS[0]);
  const [orderId, setOrderId] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const addressRef = useRef<HTMLTextAreaElement>(null);

  const [reviewBookingId, setReviewBookingId] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  useEffect(() => {
    if (savedProfile?.name && !customerName) setCustomerName(savedProfile.name);
    if ((savedProfile?.phone || customerPhone) && !phone) setPhone(savedProfile?.phone || customerPhone || '');
    if (savedProfile?.city && !city) setCity(savedProfile.city);
    if (savedProfile?.pincode && !pincode) setPincode(savedProfile.pincode);
    if (savedProfile?.address && !address) setAddress(savedProfile.address);
  }, [savedProfile, customerPhone]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCustomerAuthenticated) {
      setFormError('बुकिंग पक्की करने के लिए कृपया ऊपर मोबाइल नंबर + OTP से लॉगिन करें।');
      return;
    }
    if (!customerName.trim() || phone.trim().length < 10 || !address.trim() || !date) {
      setFormError('कृपया नाम, 10 अंकों का मोबाइल नंबर, पूरा पता और तारीख़ भरें।');
      return;
    }
    const areaCheck = checkServiceArea(`${cityZone} ${city} ${pincode} ${address}`);
    if (!areaCheck.serviceable) {
      setFormError(areaCheck.messageHi);
      return;
    }
    setFormError('');

    onSaveProfile?.({
      name: customerName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      city: city.trim() || cityZone,
      pincode: pincode.trim(),
    });

    setSubmitting(true);
    try {
      const created = await onCreateBooking({
        type: activeTab,
        customerName: customerName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim() || undefined,
        pincode: pincode.trim() || undefined,
        cityZone,
        date,
        timeSlot,
        windowsCount,
        rodRequirement: activeTab === 'इंस्टॉलेशन' ? rodRequirement : undefined,
        orderId: orderId.trim() ? orderId.trim() : undefined,
        notes: notes.trim() || undefined,
      });
      setConfirmedBooking(created);
      setOrderId('');
      setNotes('');
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'बुकिंग सेव नहीं हो सकी।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E3DD] pb-5">
        <div>
          <p className="text-xs text-[#52525B]">
            सेवा क्षेत्र: केवल राजसमंद व काँकरोली · {STUDIO_CONTACTS.studioName} ({STUDIO_CONTACTS.tagline})
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B] mt-1">
            घर पर नाप, फ़िटिंग और इंस्टॉलेशन बुकिंग
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={buildTelUrl(settings.installationPhone)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] hover:border-[#115E59] rounded-lg transition-colors whitespace-nowrap"
          >
            <Phone className="w-3.5 h-3.5 text-[#115E59]" />
            <span>
              कॉल: {settings.installationContactName} ({settings.installationPhone})
            </span>
          </a>
          <a
            href={buildGeneralWhatsAppUrl(
              settings.installationPhone,
              `नमस्ते ${settings.installationContactName} जी! मुझे राजसमंद / काँकरोली में पर्दे की नाप व फ़िटिंग बुक करनी है।`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>फ़िटिंग व्हाट्सएप</span>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-2 p-1 bg-[#F3F2EE] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setActiveTab('नाप');
                setConfirmedBooking(null);
              }}
              className={`py-2.5 px-4 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === 'नाप' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
              }`}
            >
              घर पर नाप की बुकिंग
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('इंस्टॉलेशन');
                setConfirmedBooking(null);
              }}
              className={`py-2.5 px-4 text-xs sm:text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                activeTab === 'इंस्टॉलेशन' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
              }`}
            >
              फ़िटिंग और इंस्टॉलेशन बुकिंग
            </button>
          </div>

          {confirmedBooking && (
            <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-4 space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
                <div className="text-sm space-y-1">
                  <p className="font-semibold text-[#14532D]">
                    बुकिंग कन्फ़र्म हुई! आईडी: {confirmedBooking.id}
                  </p>
                  <p className="text-xs text-[#166534]">
                    {confirmedBooking.type === 'नाप'
                      ? 'मास्टर फ़िटर सटीक नाप लेकर ऐप में आपका दाम अपडेट करेंगे।'
                      : 'इंस्टॉलेशन टीम तय समय पर पर्दे और हार्डवेयर लगाने पहुँचेगी।'}
                  </p>
                </div>
              </div>
              <a
                href={buildBookingWhatsAppUrl(settings, confirmedBooking)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>फ़िटिंग नंबर पर व्हाट्सएप बुकिंग भेजें</span>
              </a>
            </div>
          )}

          {!isCustomerAuthenticated && (
            <CustomerAuthBox
              title="बुकिंग पक्की करने के लिए फ़ोन OTP से लॉगिन करें"
              subtitle="लॉग-इन करने के बाद आप अपनी बुकिंग का समय और फ़िटर की स्थिति ट्रैक कर सकेंगे।"
              initialPhone={phone}
              onAuthenticated={onCustomerAuthenticated}
              onSignInGoogle={onSignInGoogle}
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {formError && (
              <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
                {formError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  आपका पूरा नाम *
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="जैसे: अमित शर्मा"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  मोबाइल नंबर *
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10 अंकों का नंबर"
                  className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">शहर / इलाका</label>
                <select
                  value={cityZone}
                  onChange={(e) => setCityZone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg"
                >
                  {settings.deliveryZones.map((z) => (
                    <option key={z.id} value={z.name.split(' (')[0]}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  खिड़कियों की संख्या
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={windowsCount}
                  onChange={(e) => setWindowsCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-xs font-medium text-[#18181B]">
                  घर / कार्यालय का पूरा पता *
                </label>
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
                  if (/kankroli|काँकरोली|कांकरोली/i.test(`${loc.city} ${loc.address}`) || loc.pincode === '313324') {
                    const match = settings.deliveryZones.find((z) => z.id === 'kankroli-city');
                    if (match) setCityZone(match.name.split(' (')[0]);
                  } else if (/rajsamand|rajnagar|राजसमंद|राजनगर/i.test(`${loc.city} ${loc.address}`)) {
                    const match = settings.deliveryZones.find((z) => z.id === 'rajsamand-city');
                    if (match) setCityZone(match.name.split(' (')[0]);
                  }
                }}
                onChooseManual={() => addressRef.current?.focus()}
              />
              <textarea
                ref={addressRef}
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="मकान नंबर, कॉलोनी/रोड, इलाक़ा"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                  placeholder="पिनकोड (जैसे 313324)"
                  className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  पसंदीदा तारीख़ *
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  समय स्लॉट
                </label>
                <select
                  value={timeSlot}
                  onChange={(e) => setTimeSlot(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {activeTab === 'इंस्टॉलेशन' && (
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                    रॉड / चैनल की आवश्यकता
                  </label>
                  <select
                    value={rodRequirement}
                    onChange={(e) => setRodRequirement(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg"
                  >
                    {ROD_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={activeTab === 'नाप' ? 'sm:col-span-2' : ''}>
                <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                  संबंधित ऑर्डर नंबर (यदि हो)
                </label>
                <input
                  type="text"
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  placeholder="जैसे: BANA-1041"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                विशेष निर्देश (वैकल्पिक)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="जैसे: लिनन और ब्लैकआउट के सैंपल साथ लाएँ"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:bg-[#A1A1AA] rounded-lg transition-colors cursor-pointer"
            >
              {activeTab === 'नाप' ? (
                <CalendarCheck className="w-4 h-4" />
              ) : (
                <Wrench className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'सेव हो रहा है...'
                  : activeTab === 'नाप'
                  ? 'होम नाप विज़िट कन्फ़र्म करें'
                  : 'फ़िटिंग व इंस्टॉलेशन बुक करें'}
              </span>
            </button>
          </form>
        </div>

        {/* Right: Bookings List + Post-Installation Rating & Review */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#18181B]">बुकिंग स्थिति व ग्राहक समीक्षा</h3>
              <span className="text-xs text-[#71717A] tabular-nums">{bookings.length} बुकिंग</span>
            </div>

            <div className="divide-y divide-[#F0EEE9]">
              {bookings.map((b) => (
                <div key={b.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#18181B] tabular-nums">
                      {b.id} · {b.type}
                    </span>
                    <span className="text-xs font-medium text-[#115E59]">{b.status}</span>
                  </div>
                  <p className="text-xs text-[#52525B]">
                    {b.customerName} · {b.cityZone} ({b.windowsCount} खिड़कियाँ)
                  </p>
                  <p className="text-[11px] text-[#71717A] inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {b.date} · {b.timeSlot}
                  </p>

                  {b.measuredWidthInches && b.measuredHeightInches && (
                    <p className="text-[11px] text-[#115E59] font-medium tabular-nums">
                      असली नाप दर्ज: {b.measuredWidthInches}&quot; × {b.measuredHeightInches}&quot;
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={buildBookingWhatsAppUrl(settings, b)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D] hover:underline"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>फ़िटिंग व्हाट्सएप पर भेजें</span>
                    </a>

                    {b.status === 'पूर्ण हुआ' && !b.rating && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewBookingId(b.id);
                          setRating(5);
                          setReviewText('');
                        }}
                        className="text-[11px] font-medium text-[#115E59] hover:underline cursor-pointer"
                      >
                        रेटिंग व राय दें
                      </button>
                    )}
                  </div>

                  {b.rating && (
                    <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-lg p-2.5 text-xs space-y-1">
                      <div className="flex items-center gap-1 text-[#B45309]">
                        {Array.from({ length: b.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                        ))}
                        <span className="text-[11px] text-[#52525B] ml-1 tabular-nums">
                          ({b.rating}/5)
                        </span>
                      </div>
                      {b.review && <p className="text-[11px] text-[#52525B]">{b.review}</p>}
                    </div>
                  )}

                  {reviewBookingId === b.id && (
                    <div className="bg-[#FAF9F7] border border-[#D6D3CD] rounded-xl p-3 space-y-2.5">
                      <p className="text-xs font-semibold text-[#18181B]">इंस्टॉलेशन कैसा रहा?</p>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            className="cursor-pointer"
                          >
                            <Star
                              className={`w-5 h-5 ${
                                star <= rating
                                  ? 'text-[#D97706] fill-current'
                                  : 'text-[#D4D4D8]'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={reviewText}
                        onChange={(e) => setReviewText(e.target.value)}
                        placeholder="अपना अनुभव लिखें..."
                        className="w-full px-3 py-1.5 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSubmitBookingReview(b.id, rating, reviewText);
                            setReviewBookingId(null);
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-[#115E59] rounded-lg cursor-pointer"
                        >
                          समीक्षा सेव करें
                        </button>
                        <button
                          type="button"
                          onClick={() => setReviewBookingId(null)}
                          className="px-3 py-1.5 text-xs text-[#52525B] cursor-pointer"
                        >
                          रद्द करें
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
