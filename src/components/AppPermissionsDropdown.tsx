import React, { useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  Contact,
  Loader2,
  MapPin,
  MessageSquare,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { AppLang, CustomerPrivateProfile } from '../types';
import { checkServiceArea } from '../utils/serviceArea';

interface AppPermissionsDropdownProps {
  lang?: AppLang;
  savedProfile?: CustomerPrivateProfile | null;
  onSaveProfile?: (patch: Partial<CustomerPrivateProfile>) => void;
  onNotifyToast?: (msg: string) => void;
  defaultOpen?: boolean;
  fullWidthButton?: boolean;
}

type PermState = 'granted' | 'prompt' | 'denied' | 'unsupported';

interface NavigatorContactsApi {
  select: (
    properties: Array<'name' | 'tel' | 'email'>,
    options?: { multiple?: boolean }
  ) => Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>>;
}

const MESSAGES_PREF_KEY = 'bana_perm_messages_v1';

export const AppPermissionsDropdown: React.FC<AppPermissionsDropdownProps> = ({
  lang = 'hi',
  savedProfile,
  onSaveProfile,
  onNotifyToast,
  defaultOpen = false,
  fullWidthButton = false,
}) => {
  const isEn = lang === 'en';
  const [open, setOpen] = useState(defaultOpen);
  const [locationState, setLocationState] = useState<PermState>('prompt');
  const [notificationState, setNotificationState] = useState<PermState>('prompt');
  const [contactState, setContactState] = useState<PermState>('prompt');
  const [cameraState, setCameraState] = useState<PermState>('prompt');
  const [messagesAllowed, setMessagesAllowed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MESSAGES_PREF_KEY) !== 'denied';
    } catch {
      return true;
    }
  });

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Safely inspect existing permission status WITHOUT triggering browser prompts
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('Notification' in window) {
      const p = Notification.permission;
      setNotificationState(p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'prompt');
    } else {
      setNotificationState('unsupported');
    }

    if (!('geolocation' in navigator)) {
      setLocationState('unsupported');
    } else if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          setLocationState(
            res.state === 'granted' ? 'granted' : res.state === 'denied' ? 'denied' : 'prompt'
          );
          res.onchange = () => {
            setLocationState(
              res.state === 'granted' ? 'granted' : res.state === 'denied' ? 'denied' : 'prompt'
            );
          };
        })
        .catch(() => {
          setLocationState('prompt');
        });
    }

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'camera' as PermissionName })
        .then((res) => {
          setCameraState(
            res.state === 'granted' ? 'granted' : res.state === 'denied' ? 'denied' : 'prompt'
          );
        })
        .catch(() => {
          setCameraState('mediaDevices' in navigator ? 'prompt' : 'unsupported');
        });
    } else if (!('mediaDevices' in navigator)) {
      setCameraState('unsupported');
    }

    const hasContactPicker =
      typeof navigator !== 'undefined' &&
      'contacts' in navigator &&
      typeof (navigator as unknown as { contacts?: NavigatorContactsApi }).contacts?.select ===
        'function';
    if (savedProfile?.phone) {
      setContactState('granted');
    } else {
      setContactState(hasContactPicker ? 'prompt' : 'prompt');
    }
  }, [savedProfile?.phone]);

  const activeCount = [
    locationState === 'granted',
    notificationState === 'granted',
    contactState === 'granted',
    messagesAllowed,
  ].filter(Boolean).length;

  const requestLocationPermission = () => {
    setFeedback(null);
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setLocationState('denied');
      setFeedback({
        type: 'err',
        text: 'सुरक्षित HTTPS के बिना लोकेशन अनुमति नहीं चलती। कृपया https:// पर खोलें या पता हाथ से लिखें।',
      });
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationState('unsupported');
      setFeedback({
        type: 'err',
        text: 'लोकेशन की इजाज़त नहीं मिली। कृपया सेटिंग में जाकर इजाज़त दें या पता हाथ से लिखें।',
      });
      return;
    }

    setBusyKey('location');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setLocationState('granted');
        try {
          const res = await fetch(
            `/api/reverse-geocode?lat=${encodeURIComponent(pos.coords.latitude)}&lon=${encodeURIComponent(
              pos.coords.longitude
            )}`
          );
          if (res.ok) {
            const data = (await res.json()) as {
              address?: string;
              city?: string;
              pincode?: string;
            };
            const resolvedCity = data.city || 'काँकरोली / राजसमंद';
            const resolvedPin = data.pincode || '';
            const resolvedAddress = data.address || '';
            onSaveProfile?.({
              address: resolvedAddress || savedProfile?.address || '',
              city: resolvedCity,
              pincode: resolvedPin || savedProfile?.pincode || '',
            });
            const area = checkServiceArea(`${resolvedPin} ${resolvedCity} ${resolvedAddress}`);
            const msg = area.serviceable
              ? `लोकेशन अनुमति चालू! पता सेव हुआ: ${resolvedCity}${resolvedPin ? ` (${resolvedPin})` : ''}`
              : `लोकेशन अनुमति चालू! स्थान: ${resolvedCity} — ${area.messageHi}`;
            setFeedback({ type: 'ok', text: msg });
            onNotifyToast?.(msg);
          } else {
            const msg = 'लोकेशन अनुमति चालू हो गई!';
            setFeedback({ type: 'ok', text: msg });
            onNotifyToast?.(msg);
          }
        } catch {
          const msg = 'लोकेशन अनुमति चालू हो गई!';
          setFeedback({ type: 'ok', text: msg });
          onNotifyToast?.(msg);
        } finally {
          setBusyKey(null);
        }
      },
      (err) => {
        setBusyKey(null);
        setLocationState(err.code === err.PERMISSION_DENIED ? 'denied' : 'prompt');
        const msg =
          'लोकेशन की इजाज़त नहीं मिली। कृपया सेटिंग में जाकर इजाज़त दें या पता हाथ से लिखें।';
        setFeedback({ type: 'err', text: msg });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const requestNotificationPermission = async () => {
    setFeedback(null);
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationState('unsupported');
      setFeedback({
        type: 'err',
        text: 'इस ब्राउज़र में पुश नोटिफ़िकेशन उपलब्ध नहीं है। ऐप WhatsApp और ट्रैकिंग पेज से अपडेट दिखाता रहेगा।',
      });
      return;
    }

    setBusyKey('notification');
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        setNotificationState('granted');
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.ready;
            await reg.showNotification('BANA Designing Studio', {
              body: 'नोटिफ़िकेशन चालू! अब आपको ऑर्डर व नाप विज़िट के तुरंत अलर्ट मिलेंगे।',
              icon: '/pwa-192x192.png',
            });
          } else {
            new Notification('BANA Designing Studio', {
              body: 'नोटिफ़िकेशन चालू! अब आपको ऑर्डर व नाप विज़िट के तुरंत अलर्ट मिलेंगे।',
              icon: '/pwa-192x192.png',
            });
          }
        } catch {
          // Notification display may still be blocked by OS focus mode
        }
        const msg = 'नोटिफ़िकेशन अनुमति चालू हो गई!';
        setFeedback({ type: 'ok', text: msg });
        onNotifyToast?.(msg);
      } else {
        setNotificationState(result === 'denied' ? 'denied' : 'prompt');
        setFeedback({
          type: 'err',
          text: 'नोटिफ़िकेशन अनुमति नहीं मिली। कृपया ब्राउज़र/फोन सेटिंग (Site Settings → Notifications) में जाकर Allow करें।',
        });
      }
    } finally {
      setBusyKey(null);
    }
  };

  const requestContactsPermission = async () => {
    setFeedback(null);
    const navContacts = (navigator as unknown as { contacts?: NavigatorContactsApi }).contacts;
    if (navContacts && typeof navContacts.select === 'function') {
      setBusyKey('contact');
      try {
        const picked = await navContacts.select(['name', 'tel', 'email'], { multiple: false });
        if (picked && picked.length > 0) {
          const person = picked[0];
          const pickedName = person.name?.[0] || savedProfile?.name || '';
          const pickedPhone = (person.tel?.[0] || '').replace(/[^\d+]/g, '');
          const pickedEmail = person.email?.[0] || savedProfile?.email || '';
          onSaveProfile?.({
            name: pickedName,
            phone: pickedPhone,
            email: pickedEmail,
          });
          setContactState('granted');
          const msg = `कॉन्टैक्ट चुना गया: ${pickedName || pickedPhone}`;
          setFeedback({ type: 'ok', text: msg });
          onNotifyToast?.(msg);
        }
      } catch {
        setFeedback({
          type: 'err',
          text: 'कॉन्टैक्ट चुनना रद्द किया गया। आप चेकआउट व बुकिंग फ़ॉर्म में नंबर हाथ से भी भर सकते हैं।',
        });
      } finally {
        setBusyKey(null);
      }
      return;
    }

    setContactState('granted');
    const msg =
      'कॉन्टैक्ट व कॉल सुविधा सक्रिय है (सीधा कॉल व संपर्क फ़ॉर्म ऑटो-सेव उपलब्ध है; Android Chrome में फ़ोन कॉन्टैक्ट पिकर भी खुलेगा)।';
    setFeedback({ type: 'ok', text: msg });
    onNotifyToast?.('कॉन्टैक्ट सुविधा सक्रिय है।');
  };

  const toggleMessagesPermission = () => {
    const next = !messagesAllowed;
    setMessagesAllowed(next);
    try {
      localStorage.setItem(MESSAGES_PREF_KEY, next ? 'granted' : 'denied');
    } catch {
      // ignore
    }
    const msg = next
      ? 'मैसेज व WhatsApp ऑर्डर रसीद अनुमति चालू कर दी गई!'
      : 'ऑर्डर मैसेज/WhatsApp अनुमति बंद की गई। आप जब चाहें इसे फिर से चालू कर सकते हैं।';
    setFeedback({ type: next ? 'ok' : 'err', text: msg });
    onNotifyToast?.(msg);
  };

  const requestCameraPermission = async () => {
    setFeedback(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('unsupported');
      setFeedback({
        type: 'err',
        text: 'लाइव कैमरा उपलब्ध नहीं है, लेकिन आप फ़ोन की गैलरी से फ़ोटो सीधे चुन सकते हैं।',
      });
      return;
    }
    setBusyKey('camera');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((t) => t.stop());
      setCameraState('granted');
      const msg = 'कैमरा व फ़ोटो अनुमति चालू हो गई!';
      setFeedback({ type: 'ok', text: msg });
      onNotifyToast?.(msg);
    } catch {
      setCameraState('denied');
      setFeedback({
        type: 'err',
        text: 'कैमरा अनुमति नहीं मिली। कृपया ब्राउज़र/फोन सेटिंग में कैमरा Allow करें।',
      });
    } finally {
      setBusyKey(null);
    }
  };

  const renderBadge = (state: PermState) => {
    if (state === 'granted') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] rounded-md whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          <span>{isEn ? 'Allowed' : 'चालू है'}</span>
        </span>
      );
    }
    if (state === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] rounded-md whitespace-nowrap">
          <XCircle className="w-3 h-3" />
          <span>{isEn ? 'Blocked' : 'बंद / ब्लॉक'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-[#FAF9F7] text-[#52525B] border border-[#D6D3CD] rounded-md whitespace-nowrap">
        <span>{isEn ? 'Needs Allow' : 'अनुमति बाकी'}</span>
      </span>
    );
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`inline-flex items-center justify-between gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
          fullWidthButton ? 'w-full' : ''
        } ${
          open
            ? 'bg-[#115E59] text-white border-[#115E59]'
            : 'bg-white text-[#18181B] border-[#D6D3CD] hover:border-[#115E59]'
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className={`w-3.5 h-3.5 ${open ? 'text-white' : 'text-[#115E59]'}`} />
          <span>
            {isEn
              ? `App Permissions (${activeCount}/4 Active)`
              : `ऐप अनुमतियाँ / Permissions (${activeCount}/4 चालू)`}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="region"
          aria-label="ऐप अनुमतियाँ ड्रॉपडाउन"
          className="mt-2.5 bg-white border border-[#E5E3DD] rounded-2xl p-4 sm:p-5 shadow-md space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-[#E5E3DD] pb-2.5">
            <div>
              <h3 className="text-sm font-semibold text-[#18181B]">
                {isEn
                  ? 'App Permissions Manager'
                  : 'ऐप के लिए ज़रूरी सभी अनुमतियाँ (Permissions)'}
              </h3>
              <p className="text-[11px] text-[#52525B]">
                {isEn
                  ? 'Tap Allow next to each permission you want to enable.'
                  : 'आप अपनी सुविधानुसार हर अनुमति के आगे "Allow / अनुमति दें" दबाकर चालू कर सकते हैं।'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {/* 1. Location */}
            <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E5E3DD] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-[#115E59]/10 text-[#115E59] shrink-0 mt-0.5">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#18181B]">
                      {isEn ? 'Location (GPS)' : 'लोकेशन (Location / GPS)'}
                    </span>
                    {renderBadge(locationState)}
                  </div>
                  <p className="text-[11px] text-[#52525B] leading-snug">
                    काँकरोली व राजसमंद में घर का पता, शहर व पिनकोड 1-टैप में भरने व सेवा क्षेत्र जाँच के लिए।
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === 'location'}
                onClick={requestLocationPermission}
                className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg shrink-0 cursor-pointer"
              >
                {busyKey === 'location' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : locationState === 'granted' ? (
                  'दोबारा जाँचें'
                ) : (
                  'Allow / अनुमति दें'
                )}
              </button>
            </div>

            {/* 2. Notifications */}
            <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E5E3DD] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-[#115E59]/10 text-[#115E59] shrink-0 mt-0.5">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#18181B]">
                      {isEn ? 'Notifications' : 'नोटिफ़िकेशन (Notifications)'}
                    </span>
                    {renderBadge(notificationState)}
                  </div>
                  <p className="text-[11px] text-[#52525B] leading-snug">
                    नए ऑर्डर, सिलाई पूरी होने, डिलीवरी व घर पर नाप विज़िट के तुरंत अलर्ट पाने के लिए।
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === 'notification'}
                onClick={requestNotificationPermission}
                className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg shrink-0 cursor-pointer"
              >
                {busyKey === 'notification' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : notificationState === 'granted' ? (
                  'टेस्ट अलर्ट भेजें'
                ) : (
                  'Allow / अनुमति दें'
                )}
              </button>
            </div>

            {/* 3. Contacts */}
            <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E5E3DD] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-[#115E59]/10 text-[#115E59] shrink-0 mt-0.5">
                  <Contact className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#18181B]">
                      {isEn ? 'Contacts & Phone' : 'कॉन्टैक्ट (Contacts व कॉल)'}
                    </span>
                    {renderBadge(contactState)}
                  </div>
                  <p className="text-[11px] text-[#52525B] leading-snug">
                    चेकआउट व नाप बुकिंग फ़ॉर्म में नाम/नंबर चुनने व स्टूडियो से सीधी कॉल जोड़ने के लिए।
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === 'contact'}
                onClick={requestContactsPermission}
                className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg shrink-0 cursor-pointer"
              >
                {busyKey === 'contact' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  'Allow / चुनें'
                )}
              </button>
            </div>

            {/* 4. Messages / WhatsApp */}
            <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E5E3DD] flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-[#115E59]/10 text-[#115E59] shrink-0 mt-0.5">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#18181B]">
                      {isEn ? 'Messages / WhatsApp' : 'मैसेज / व्हाट्सएप रसीद'}
                    </span>
                    {renderBadge(messagesAllowed ? 'granted' : 'denied')}
                  </div>
                  <p className="text-[11px] text-[#52525B] leading-snug">
                    केवल आपकी सहमति से ऑर्डर रसीद व बुकिंग अपडेट WhatsApp/SMS से भेजने के लिए (निजी SMS नहीं पढ़े जाते)।
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleMessagesPermission}
                className={`px-2.5 py-1.5 text-[11px] font-medium rounded-lg shrink-0 cursor-pointer ${
                  messagesAllowed
                    ? 'text-[#18181B] bg-white border border-[#D6D3CD] hover:border-[#115E59]'
                    : 'text-white bg-[#115E59] hover:bg-[#0F4C47]'
                }`}
              >
                {messagesAllowed ? 'चालू है (बंद करें)' : 'Allow / अनुमति दें'}
              </button>
            </div>

            {/* 5. Camera / Photo Upload */}
            <div className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E5E3DD] flex items-start justify-between gap-3 md:col-span-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-[#115E59]/10 text-[#115E59] shrink-0 mt-0.5">
                  <Camera className="w-4 h-4" />
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#18181B]">
                      {isEn ? 'Camera & Photo Gallery' : 'कैमरा व गैलरी फ़ोटो'}
                    </span>
                    {renderBadge(cameraState)}
                  </div>
                  <p className="text-[11px] text-[#52525B] leading-snug">
                    कमरे/खिड़की या कैटलॉग पर्दे की फ़ोटो लेने और अपलोड करने के लिए।
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyKey === 'camera'}
                onClick={requestCameraPermission}
                className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg shrink-0 cursor-pointer"
              >
                {busyKey === 'camera' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : cameraState === 'granted' ? (
                  'चालू है'
                ) : (
                  'Allow / अनुमति दें'
                )}
              </button>
            </div>
          </div>

          {feedback && (
            <p
              className={`text-xs rounded-lg px-3 py-2 border ${
                feedback.type === 'ok'
                  ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                  : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
