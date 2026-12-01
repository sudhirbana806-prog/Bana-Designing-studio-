import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { AppLang, CustomerPrivateProfile, StoreSettings } from '../types';
import { buildGeneralWhatsAppUrl } from '../utils/whatsapp';
import { AppPermissionsDropdown } from './AppPermissionsDropdown';

interface ApkServerInfo {
  available: boolean;
  fileName: string;
  sizeBytes: number;
  updatedAt: string | null;
}

interface AndroidAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: AppLang;
  settings: StoreSettings;
  savedProfile?: CustomerPrivateProfile | null;
  onSaveProfile?: (patch: Partial<CustomerPrivateProfile>) => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallPWA: () => Promise<boolean>;
  onOpenAdminApkTab?: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AndroidAppModal: React.FC<AndroidAppModalProps> = ({
  isOpen,
  onClose,
  lang,
  settings,
  savedProfile,
  onSaveProfile,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallPWA,
  onOpenAdminApkTab,
}) => {
  const isEn = lang === 'en';
  const [apkInfo, setApkInfo] = useState<ApkServerInfo | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installFeedback, setInstallFeedback] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const isAndroid =
    typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const isInAppBrowser =
    typeof navigator !== 'undefined' &&
    /fban|fbav|instagram|whatsapp|line|wv\b/i.test(navigator.userAgent);
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const chromeIntentHref =
    isAndroid && currentUrl.startsWith('http')
      ? `intent://${currentUrl.replace(/^https?:\/\//i, '')}#Intent;scheme=${
          currentUrl.startsWith('http://') ? 'http' : 'https'
        };package=com.android.chrome;end`
      : '';

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/apk/info')
      .then((r) => r.json())
      .then((data: ApkServerInfo) => {
        if (active) setApkInfo(data);
      })
      .catch(() => {
        if (active) setApkInfo(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  function normalizeApkUrl(url: string): string {
    const trimmed = url.trim();
    if (!trimmed) return '';
    // Convert Google Drive share links into direct downloadable links so Android downloads the .apk instead of opening HTML viewer
    const driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (driveMatch && driveMatch[1]) {
      return `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
    }
    return trimmed;
  }

  const externalApkUrl = normalizeApkUrl(settings.apkDownloadUrl || '');
  const hasServerApk = Boolean(apkInfo?.available);
  const serverApkAbsoluteHref =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/apk/download`
      : '/api/apk/download';
  const effectiveApkHref = hasServerApk ? serverApkAbsoluteHref : externalApkUrl;
  const hasAnyApk = hasServerApk || Boolean(externalApkUrl);

  const handleInstantInstall = async () => {
    setInstalling(true);
    setInstallFeedback('');
    try {
      const ok = await onInstallPWA();
      if (ok) {
        setInstallFeedback(
          isEn
            ? 'App installed! Check your Android home screen or app drawer.'
            : 'ऐप इंस्टॉल हो गया! अब आप होम स्क्रीन से सीधे ऐप खोल सकते हैं।'
        );
      } else {
        setInstallFeedback(
          isEn
            ? 'Tap browser menu (⋮) → "Install app" or "Add to Home screen" to install on Android.'
            : 'कृपया ब्राउज़र के ऊपर दाएँ कोने में (⋮) मेनू दबाएँ और "Install app" या "Add to Home screen" चुनें।'
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const handleCopyAppUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'BANA Studio Android App & APK' : 'BANA Studio Android App व APK डाउनलोड'}
    >
      <div className="bg-white border border-[#E5E3DD] rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="BANA Designing Studio App Icon"
              className="w-12 h-12 rounded-xl border border-[#E5E3DD] shrink-0"
            />
            <div>
              <h2 className="text-lg font-semibold text-[#18181B]">
                {isEn ? 'BANA Studio Android App' : 'BANA Designing Studio Android ऐप'}
              </h2>
              <p className="text-xs text-[#52525B] tabular-nums">
                {settings.apkVersion || 'v1.0.0'} · {isEn ? 'Android Ready · Offline Support' : 'Android मोबाइल रेडी · ऑफ़लाइन सपोर्ट'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'बंद करें'}
            className="p-2 text-[#71717A] hover:text-[#18181B] hover:bg-[#F3F2EE] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {settings.apkReleaseNotes && (
          <p className="text-xs text-[#52525B] bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3 leading-relaxed">
            {settings.apkReleaseNotes}
          </p>
        )}

        {/* Option 1: Instant Android Mobile App Install (WebAPK / Chrome) */}
        <div className="border border-[#115E59]/30 rounded-xl p-4 space-y-3 bg-[#F3F2EE]">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#115E59]" />
            <h3 className="text-sm font-semibold text-[#18181B]">
              {isEn ? '1. Install on Android Mobile (1-Tap)' : '1. अपने Android फोन में तुरंत ऐप इंस्टॉल करें'}
            </h3>
          </div>

          {isInstalled ? (
            <div className="flex items-center gap-2 text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isEn
                  ? 'BANA Studio is already installed as an app on this device.'
                  : 'BANA Designing Studio पहले से इस फोन में ऐप के रूप में इंस्टॉल है।'}
              </span>
            </div>
          ) : isIOS ? (
            <div className="text-xs text-[#52525B] space-y-1 bg-white border border-[#E5E3DD] rounded-lg p-3">
              <p className="font-semibold text-[#18181B]">iPhone / iPad (Safari):</p>
              <p>
                {isEn
                  ? '1. Tap the Share button at the bottom of Safari. 2. Tap "Add to Home Screen".'
                  : '1. Safari में नीचे Share बटन दबाएँ। 2. "Add to Home Screen" चुनें।'}
              </p>
            </div>
          ) : (
            <>
              {(isInIframe || isInAppBrowser) && chromeIntentHref && (
                <a
                  href={chromeIntentHref}
                  target="_top"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-xl transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>
                    {isEn ? 'Open in Chrome to Install' : 'इंस्टॉल करने के लिए Chrome में खोलें'}
                  </span>
                </a>
              )}

              <button
                type="button"
                disabled={installing}
                onClick={handleInstantInstall}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-xl transition-colors cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>
                  {isInstallable
                    ? isEn
                      ? 'Install Android App Now'
                      : 'अभी Android ऐप इंस्टॉल करें'
                    : isEn
                    ? 'Install / Add to Android Home Screen'
                    : 'Android मोबाइल पर ऐप इंस्टॉल करें'}
                </span>
              </button>

              {installFeedback && (
                <p className="text-xs text-[#115E59] font-medium bg-white border border-[#E5E3DD] rounded-lg px-3 py-2">
                  {installFeedback}
                </p>
              )}

              <div className="bg-white border border-[#E5E3DD] rounded-lg p-3 space-y-1.5 text-[11px] text-[#52525B]">
                <p className="font-semibold text-[#18181B]">
                  {isEn ? 'Manual Chrome Install (if prompt does not open):' : 'अगर बटन से पॉप-अप न खुले (Android Chrome में):'}
                </p>
                <p>
                  {isEn
                    ? '1. Tap (⋮) at top-right in Chrome. 2. Select "Install app" or "Add to Home screen".'
                    : '1. Chrome में ऊपर दाएँ कोने के 3 डॉट (⋮) दबाएँ। 2. "Install app" या "Add to Home screen" चुनें — फोन में असली ऐप जैसा आइकन बन जाएगा।'}
                </p>
                {currentUrl && (
                  <button
                    type="button"
                    onClick={handleCopyAppUrl}
                    className="inline-flex items-center gap-1.5 pt-1 font-medium text-[#115E59] hover:underline cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{copiedLink ? 'लिंक कॉपी हो गया!' : 'फोन Chrome के लिए ऐप लिंक कॉपी करें'}</span>
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[#52525B] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#115E59] shrink-0" />
                <span>
                  {isEn
                    ? 'Creates a standalone Android app icon, works offline, and updates automatically.'
                    : 'बिना "Unknown Sources" की झंझट के Android होम स्क्रीन पर असली ऐप की तरह इंस्टॉल होता है।'}
                </span>
              </p>
            </>
          )}
        </div>

        {/* Option 2: Direct .apk Binary Download */}
        <div className="border border-[#E5E3DD] rounded-xl p-4 space-y-3 bg-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Download className="w-4 h-4 text-[#115E59]" />
              <h3 className="text-sm font-semibold text-[#18181B]">
                {isEn ? '2. Direct Android APK File (.apk)' : '2. ओरिजिनल Android APK फ़ाइल (.apk)'}
              </h3>
            </div>
            {hasServerApk && apkInfo?.sizeBytes ? (
              <span className="text-[11px] font-medium text-[#52525B] tabular-nums">
                {formatBytes(apkInfo.sizeBytes)}
              </span>
            ) : null}
          </div>

          {hasAnyApk ? (
            <>
              <a
                href={effectiveApkHref}
                download={hasServerApk ? apkInfo?.fileName || 'BANA-Designing-Studio.apk' : undefined}
                target={isInIframe || !hasServerApk ? '_blank' : undefined}
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isEn
                    ? `Download APK (${settings.apkVersion || 'v1.0.0'})`
                    : `APK डाउनलोड करें (${apkInfo?.fileName || settings.apkVersion || 'v1.0.0'})`}
                </span>
                {(!hasServerApk || isInIframe) && <ExternalLink className="w-3.5 h-3.5" />}
              </a>
              <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-lg p-2.5 text-[11px] text-[#52525B] space-y-1 leading-relaxed">
                <p className="font-semibold text-[#18181B]">
                  {isEn ? 'Easy Phone Install Steps:' : 'फोन में बिना रुकावट APK इंस्टॉल करने के 3 आसान चरण:'}
                </p>
                <p>
                  {isEn
                    ? '1. Download finishes → tap the .apk notification. 2. Turn ON "Allow from this source". 3. Tap Install.'
                    : '1. डाउनलोड पूरा होने पर नोटिफ़िकेशन या Files ऐप में .apk पर टैप करें। 2. पहली बार पूछे तो "Settings → इस स्रोत से अनुमति दें" चालू करें। 3. Install दबाएँ।'}
                </p>
              </div>
            </>
          ) : (
            <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-lg p-3 space-y-2 text-xs text-[#52525B]">
              <p>
                {isEn
                  ? 'Standalone .apk binary is not uploaded yet. Use 1-Tap Android App Install above for instant installation on your phone, or generate & upload a signed .apk in Admin → Android App & APK.'
                  : 'अभी अलग `.apk` बाइनरी फ़ाइल अपलोड नहीं की गई है। ऊपर दिए "अभी Android ऐप इंस्टॉल करें" बटन से आप सीधे अपने फोन में WebAPK ऐप इंस्टॉल कर सकते हैं, या एडमिन पैनल से 1-क्लिक में साइन की `.apk` फ़ाइल अपलोड कर सकते हैं।'}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                {onOpenAdminApkTab && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminApkTab();
                    }}
                    className="font-semibold text-[#115E59] hover:underline cursor-pointer"
                  >
                    {isEn ? 'Admin: Build / Upload APK →' : 'एडमिन: 1-क्लिक APK बिल्डर / अपलोड खोलें →'}
                  </button>
                )}
                <a
                  href={buildGeneralWhatsAppUrl(
                    settings.whatsappPhone,
                    'नमस्ते! मुझे BANA Designing Studio का Android APK चाहिए।'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#15803D] hover:underline"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Request APK on WhatsApp' : 'व्हाट्सएप पर APK माँगें'}</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Permissions overview & Allow options inside Android Install Modal */}
        <div className="pt-1 border-t border-[#E5E3DD]">
          <AppPermissionsDropdown
            lang={lang}
            savedProfile={savedProfile}
            onSaveProfile={onSaveProfile}
            fullWidthButton
          />
        </div>
      </div>
    </div>
  );
};
