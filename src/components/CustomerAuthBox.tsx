import React, { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, Phone, ShieldCheck } from 'lucide-react';
import { CustomerPrivateProfile } from '../types';

export interface CustomerAuthSuccessPayload {
  token: string;
  phone: string;
  profile?: CustomerPrivateProfile | null;
  wishlist?: string[];
}

interface CustomerAuthBoxProps {
  title?: string;
  subtitle?: string;
  initialPhone?: string;
  onAuthenticated: (payload: CustomerAuthSuccessPayload) => void;
  onSignInGoogle?: () => Promise<void>;
}

export const CustomerAuthBox: React.FC<CustomerAuthBoxProps> = ({
  title = 'फ़ोन नंबर व OTP से सुरक्षित ग्राहक लॉगिन',
  subtitle = 'आपके पुराने ऑर्डर और डिलीवरी पता केवल आपके खाते में सुरक्षित रहेंगे।',
  initialPhone = '',
  onAuthenticated,
  onSignInGoogle,
}) => {
  const [phoneInput, setPhoneInput] = useState(() =>
    initialPhone.replace(/\D/g, '').slice(-10)
  );
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [trialOtp, setTrialOtp] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const cleanPhone = phoneInput.replace(/\D/g, '').slice(-10);

  const handleRequestOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setStatusMessage('');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('कृपया मान्य 10 अंकों का भारतीय मोबाइल नंबर डालें।');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/customer/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = (await res.json()) as {
        sent?: boolean;
        message?: string;
        trialOtp?: string;
        retryAfterSeconds?: number;
        error?: string;
      };
      if (!res.ok || !data.sent) {
        if (typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
          setResendCooldown(data.retryAfterSeconds);
        }
        setError(data.error || 'OTP भेजने में समस्या आई। कृपया दोबारा प्रयास करें।');
        return;
      }

      setOtpSent(true);
      setResendCooldown(45);
      setTrialOtp(data.trialOtp || '');
      setStatusMessage(
        data.message || `मोबाइल नंबर ${cleanPhone} पर 6 अंकों का OTP भेज दिया गया है।`
      );
    } catch {
      setError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otpInput.trim())) {
      setError('कृपया 6 अंकों का OTP डालें।');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/customer/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, otp: otpInput.trim() }),
      });
      const data = (await res.json()) as {
        verified?: boolean;
        token?: string;
        phone?: string;
        profile?: CustomerPrivateProfile | null;
        wishlist?: string[];
        error?: string;
      };
      if (!res.ok || !data.verified || !data.token || !data.phone) {
        setError(data.error || 'ग़लत या समाप्त OTP। कृपया जाँच कर दोबारा डालें।');
        return;
      }

      onAuthenticated({
        token: data.token,
        phone: data.phone,
        profile: data.profile ?? null,
        wishlist: Array.isArray(data.wishlist) ? data.wishlist : [],
      });
    } catch {
      setError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="pb-2.5 border-b border-[#E5E3DD]/70">
        <p className="text-sm font-semibold text-[#18181B]">
          बाना डिज़ाइनिंग स्टूडियो (BANA Designing Studio)
        </p>
        <p className="text-[11px] text-[#115E59] font-medium">
          पर्दे, ब्लाइंड्स और फ़िटिंग — राजसमंद
        </p>
      </div>

      <div className="flex items-start gap-2.5">
        <div className="p-2 rounded-lg bg-[#115E59]/10 text-[#115E59] shrink-0">
          <ShieldCheck className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[#18181B]">{title}</h3>
          <p className="text-xs text-[#52525B] mt-0.5 leading-relaxed">{subtitle}</p>
        </div>
      </div>

      {error && (
        <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
          {error}
        </p>
      )}
      {statusMessage && (
        <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 leading-relaxed">
          {statusMessage}
        </p>
      )}
      {trialOtp && (
        <div className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2.5 flex items-center justify-between gap-2">
          <span>
            सत्यापन कोड (OTP):{' '}
            <strong className="font-mono text-sm tracking-widest text-[#18181B]">
              {trialOtp}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => setOtpInput(trialOtp)}
            className="text-[11px] font-semibold underline text-[#115E59] cursor-pointer shrink-0"
          >
            कोड भरें
          </button>
        </div>
      )}

      {!otpSent ? (
        <form onSubmit={handleRequestOtp} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Phone className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={13}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="10 अंकों का मोबाइल नंबर *"
                className="w-full min-h-[44px] pl-9 pr-3 py-2.5 text-sm tabular-nums bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              />
            </div>
            <button
              type="submit"
              disabled={loading || cleanPhone.length < 10}
              className="min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:bg-[#A1A1AA] rounded-lg whitespace-nowrap cursor-pointer"
            >
              {loading ? 'भेज रहे हैं...' : 'OTP भेजें'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="6 अंकों का OTP दर्ज करें *"
                className="w-full min-h-[44px] pl-9 pr-3 py-2.5 text-sm font-mono tracking-widest bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              />
            </div>
            <button
              type="submit"
              disabled={loading || otpInput.length !== 6}
              className="min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:bg-[#A1A1AA] rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? 'जाँच हो रही...' : 'सत्यापित करें'}</span>
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#52525B]">
            <button
              type="button"
              onClick={() => {
                setOtpSent(false);
                setOtpInput('');
                setTrialOtp('');
                setError('');
              }}
              className="underline cursor-pointer"
            >
              मोबाइल नंबर बदलें ({cleanPhone})
            </button>
            <button
              type="button"
              disabled={resendCooldown > 0 || loading}
              onClick={() => handleRequestOtp()}
              className="font-medium text-[#115E59] disabled:text-[#A1A1AA] cursor-pointer"
            >
              {resendCooldown > 0 ? `दोबारा भेजें (${resendCooldown}s)` : 'OTP दोबारा भेजें'}
            </button>
          </div>
        </form>
      )}

      {onSignInGoogle && (
        <div className="pt-2 border-t border-[#E5E3DD] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[#71717A]">अन्य विकल्प:</span>
          <button
            type="button"
            onClick={onSignInGoogle}
            className="text-xs font-medium text-[#115E59] hover:underline cursor-pointer"
          >
            Google अकाउंट से साइन-इन करें
          </button>
        </div>
      )}
    </div>
  );
};
