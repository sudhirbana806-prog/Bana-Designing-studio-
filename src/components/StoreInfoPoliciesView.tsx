import React from 'react';
import {
  FileText,
  Info,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { StoreSettings } from '../types';
import { buildGeneralWhatsAppUrl, buildTelUrl } from '../utils/whatsapp';

interface StoreInfoPoliciesViewProps {
  settings: StoreSettings;
  onNavigateBooking: () => void;
}

function formatIndianDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  return digits || phone;
}

export const StoreInfoPoliciesView: React.FC<StoreInfoPoliciesViewProps> = ({
  settings,
  onNavigateBooking,
}) => {
  const ownerPolicyNotes = (settings.customReturnPolicyNotes || '').trim();
  const aboutText =
    (settings.aboutUsText || '').trim() ||
    'BANA Designing Studio (बाना डिज़ाइनिंग स्टूडियो), पचास फीट रोड, काँकरोली, राजसमंद — कस्टम नाप के पर्दे, रोमन ब्लाइंड, ज़ेब्रा ब्लाइंड, रोलर ब्लाइंड और घर पर नाप व फ़िटिंग सेवा।';

  return (
    <section className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="border-b border-[#E5E3DD] pb-5">
        <p className="text-xs text-[#52525B]">
          {settings.storeName} · सेवा क्षेत्र: सिर्फ़ राजसमंद व काँकरोली
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B] mt-1">
          संपर्क, हमारे बारे में और रिटर्न व रिफ़ंड नीतियाँ
        </h1>
      </div>

      {/* Contact Page Card */}
      <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#115E59]/10 text-[#115E59]">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[#18181B]">संपर्क करें (दुकान व टीम)</h2>
            <p className="text-xs text-[#52525B]">सीधा फ़ोन कॉल, व्हाट्सएप और शोरूम विज़िट</p>
          </div>
        </div>

        <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-[#115E59] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-[#18181B]">दुकान का पता</p>
              <p className="text-sm text-[#18181B] mt-0.5">{settings.shopAddress}</p>
              <p className="text-[11px] text-[#115E59] font-medium mt-1">
                सेवा क्षेत्र: सिर्फ़ राजसमंद और काँकरोली में होम नाप, डिलीवरी व फ़िटिंग उपलब्ध
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateBooking}
            className="min-h-[42px] px-4 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer"
          >
            घर पर नाप बुक करें
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-[#E5E3DD] bg-[#FAF9F7] space-y-3">
            <div>
              <p className="text-xs text-[#71717A]">पर्दे बनवाने, कपड़ा व ऑर्डर</p>
              <p className="text-base font-semibold text-[#18181B] mt-0.5">
                {settings.supportContactName}
              </p>
              <p className="text-sm font-mono font-medium text-[#115E59] tabular-nums mt-0.5">
                {formatIndianDisplay(settings.supportPhone)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildTelUrl(settings.supportPhone)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded-lg"
              >
                <Phone className="w-3.5 h-3.5 text-[#115E59]" />
                <span>कॉल करें</span>
              </a>
              <a
                href={buildGeneralWhatsAppUrl(settings.whatsappPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#15803D] rounded-lg"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>व्हाट्सएप</span>
              </a>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-[#E5E3DD] bg-[#FAF9F7] space-y-3">
            <div>
              <p className="text-xs text-[#71717A]">घर पर नाप, रॉड व फ़िटिंग/इंस्टॉलेशन</p>
              <p className="text-base font-semibold text-[#18181B] mt-0.5">
                {settings.installationContactName}
              </p>
              <p className="text-sm font-mono font-medium text-[#115E59] tabular-nums mt-0.5">
                {formatIndianDisplay(settings.installationPhone)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={buildTelUrl(settings.installationPhone)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded-lg"
              >
                <Phone className="w-3.5 h-3.5 text-[#115E59]" />
                <span>कॉल करें</span>
              </a>
              <a
                href={buildGeneralWhatsAppUrl(
                  settings.installationPhone,
                  `नमस्ते ${settings.installationContactName} जी! मुझे घर पर नाप या फ़िटिंग की जानकारी चाहिए।`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#15803D] rounded-lg"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>फ़िटिंग व्हाट्सएप</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* About Us Card */}
      <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#115E59]/10 text-[#115E59]">
            <Info className="w-5 h-5" />
          </div>
          <h2 className="text-lg font-semibold text-[#18181B]">हमारे बारे में</h2>
        </div>
        <p className="text-sm text-[#52525B] leading-relaxed whitespace-pre-line">{aboutText}</p>
      </div>

      {/* Return & Refund Policy Card (with empty editable space reserved for owner) */}
      <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#115E59]/10 text-[#115E59]">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[#18181B]">रिटर्न और रिफ़ंड नीति</h2>
            <p className="text-xs text-[#52525B]">कस्टम सिले हुए पर्दों व ब्लाइंड्स के लिए नियम</p>
          </div>
        </div>

        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 space-y-1.5">
          <p className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>कस्टम सिलाई संबंधी मुख्य नियम</span>
          </p>
          <p className="text-sm text-[#18181B] leading-relaxed">{settings.customReturnPolicy}</p>
        </div>

        <div className="border border-dashed border-[#D6D3CD] rounded-xl p-5 bg-[#FAF9F7] space-y-2 min-h-[120px]">
          <p className="text-xs font-semibold text-[#52525B]">
            विस्तृत रिटर्न, रिफ़ंड व बदलाव नीति (मालिक द्वारा जोड़ी जाने वाली शर्तें):
          </p>
          {ownerPolicyNotes ? (
            <p className="text-sm text-[#18181B] leading-relaxed whitespace-pre-line">
              {ownerPolicyNotes}
            </p>
          ) : (
            <p className="text-xs text-[#71717A] italic leading-relaxed">
              [यह स्थान रिटर्न और रिफ़ंड से जुड़े अतिरिक्त नियमों के लिए सुरक्षित रखा गया है — मालिक अपनी शर्तें बाद में एडमिन सेटिंग्स से यहाँ लिख सकते हैं।]
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
