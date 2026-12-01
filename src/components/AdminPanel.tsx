import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Package,
  Plus,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Tag,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import {
  Booking,
  BookingStatus,
  Coupon,
  CurtainProduct,
  CurtainStyle,
  FabricType,
  FullnessOption,
  LiningOption,
  Order,
  OrderStatus,
  RodOption,
  RoomType,
  StoreSettings,
  VideoStyleCategory,
} from '../types';
import { STUDIO_CONTACTS } from '../config/contacts';
import { getResolvedUserEmail } from '../firebase';
import { ALL_CURTAIN_STYLES, isBlindStyle } from '../utils/blinds';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import {
  buildCustomerStatusWhatsAppUrl,
  buildOrderWhatsAppUrl,
  formatINR,
} from '../utils/whatsapp';

interface AdminPanelProps {
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  firebaseUser?: User | null;
  isFirebaseMasterAdmin?: boolean;
  onGoogleAdminLogin?: () => Promise<void>;
  onGoogleLogout?: () => Promise<void>;
  initialTab?: AdminTab;
  products: CurtainProduct[];
  orders: Order[];
  bookings: Booking[];
  settings: StoreSettings;
  onAddProduct: (product: Omit<CurtainProduct, 'id'>) => Promise<boolean> | boolean | void;
  onUpdateProduct: (
    id: string,
    patch: Partial<CurtainProduct>
  ) => Promise<boolean> | boolean | void;
  onDeleteProduct: (id: string) => Promise<boolean> | boolean | void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onRecalculateOrderMeasurement: (
    orderId: string,
    measuredWidthInches: number,
    measuredHeightInches: number
  ) => void;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => void;
  onSaveSettings: (next: StoreSettings) => Promise<boolean> | boolean | void;
  onResetDemoData: () => Promise<boolean> | boolean | void;
}

export type AdminTab =
  | 'report'
  | 'products'
  | 'orders'
  | 'bookings'
  | 'offers'
  | 'android'
  | 'settings';
type ReportPeriod = 'daily' | 'weekly' | 'monthly';

const ORDER_STATUSES: OrderStatus[] = [
  'ऑर्डर मिला',
  'नाप की पुष्टि',
  'सिलाई शुरू',
  'सिलाई पूरी',
  'डिलीवरी के लिए निकला',
  'डिलीवर हुआ',
  'इंस्टॉलेशन पूरा',
];

const BOOKING_STATUSES: BookingStatus[] = ['निर्धारित', 'टेक्नीशियन असाइन', 'पूर्ण हुआ'];

const PHOTO_PRESETS = [
  { label: 'कोई नहीं (SVG ड्रेप व्यू)', url: '' },
  { label: 'बेल्जियन लिनन फ़ोटो', url: '/src/assets/images/curtain_linen_oatmeal_1796042690085.jpg' },
  { label: 'पीकॉक टील वेलवेट फ़ोटो', url: '/src/assets/images/curtain_velvet_teal_1796042690761.jpg' },
  { label: 'चारकोल ब्लैकआउट फ़ोटो', url: '/src/assets/images/curtain_blackout_slate_1796042692709.jpg' },
  { label: 'आइवरी शीयर फ़ोटो', url: '/src/assets/images/curtain_sheer_ivory_1796042692170.jpg' },
  { label: 'शैंपेन जैकार्ड फ़ोटो', url: '/src/assets/images/curtain_jacquard_champagne_1796042692642.jpg' },
  { label: 'रोमन ब्लाइंड फ़ोटो (बेज हैंडलूम)', url: '/src/assets/images/blind_roman_1796112471642.jpg' },
  { label: 'ज़ेब्रा ब्लाइंड फ़ोटो (डे-नाइट ओटमील)', url: '/src/assets/images/blind_zebra_1796112472198.jpg' },
  { label: 'रोलर ब्लाइंड फ़ोटो (मैट चारकोल)', url: '/src/assets/images/blind_roller_1796112473615.jpg' },
];

const VIDEO_CATEGORIES: Array<{ key: VideoStyleCategory; label: string; hint: string }> = [
  {
    key: 'rodDrape',
    label: 'रॉड में पाइप डालकर लगने वाले पर्दे',
    hint: 'आईलेट रिंग्स, रॉड पॉकेट, पिंच प्लीट व रिपल फ़ोल्ड पर्दों के लिए',
  },
  {
    key: 'romanBlind',
    label: 'रोमन ब्लाइंड (Roman Blind)',
    hint: 'डोरी/चेन से ऊपर तह होने वाला कपड़ा ब्लाइंड',
  },
  {
    key: 'zebraBlind',
    label: 'ज़ेब्रा ब्लाइंड (Zebra Blind)',
    hint: 'डे-नाइट डबल लेयर धूप कंट्रोल ब्लाइंड',
  },
  {
    key: 'rollerBlind',
    label: 'रोलर ब्लाइंड (Roller Blind)',
    hint: 'ऊपर रोल होने वाला स्लीक ब्लैकआउट/प्राइवेसी ब्लाइंड',
  },
];

export const AdminPanel: React.FC<AdminPanelProps> = ({
  adminToken,
  onAdminTokenChange,
  firebaseUser,
  isFirebaseMasterAdmin = false,
  onGoogleAdminLogin,
  onGoogleLogout,
  initialTab = 'report',
  products,
  orders,
  bookings,
  settings,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
  onRecalculateOrderMeasurement,
  onUpdateBookingStatus,
  onSaveSettings,
  onResetDemoData,
}) => {
  const [authLoading, setAuthLoading] = useState(true);
  const [hasPasscode, setHasPasscode] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [envManaged, setEnvManaged] = useState(false);
  const [hasRecoveryEmail, setHasRecoveryEmail] = useState(false);
  const [maskedRecoveryEmail, setMaskedRecoveryEmail] = useState('');
  const [hasRecoveryKey, setHasRecoveryKey] = useState(false);
  const [emailOtpConfigured, setEmailOtpConfigured] = useState(false);
  const [emailProvider, setEmailProvider] = useState('');

  const [passwordInput, setPasswordInput] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [setupRecoveryEmail, setSetupRecoveryEmail] = useState<string>(
    STUDIO_CONTACTS.masterAdminEmail
  );
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [loginLockSeconds, setLoginLockSeconds] = useState(0);

  // Forgot & Reset Password State
  const [authViewMode, setAuthViewMode] = useState<'default' | 'forgot'>('default');
  const [recoveryMethod, setRecoveryMethod] = useState<'otp' | 'key'>('otp');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotRecoveryKey, setForgotRecoveryKey] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newResetPassword, setNewResetPassword] = useState('');
  const [confirmResetPassword, setConfirmResetPassword] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);

  // One-time Recovery Key Banner + Authenticated Security Settings
  const [justGeneratedRecoveryKey, setJustGeneratedRecoveryKey] = useState('');
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);
  const [secRecoveryEmail, setSecRecoveryEmail] = useState('');
  const [secMessage, setSecMessage] = useState('');
  const [secError, setSecError] = useState('');
  const [secSubmitting, setSecSubmitting] = useState(false);
  const [chgCurrentPassword, setChgCurrentPassword] = useState('');
  const [chgNewPassword, setChgNewPassword] = useState('');
  const [chgConfirmPassword, setChgConfirmPassword] = useState('');
  const [chgMessage, setChgMessage] = useState('');
  const [chgError, setChgError] = useState('');
  const [chgSubmitting, setChgSubmitting] = useState(false);
  const [otpResendSeconds, setOtpResendSeconds] = useState(0);
  const [testEmailSubmitting, setTestEmailSubmitting] = useState(false);
  const [testEmailMessage, setTestEmailMessage] = useState('');
  const [testEmailError, setTestEmailError] = useState('');

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('monthly');
  const [orderFilter, setOrderFilter] = useState<'सभी' | OrderStatus>('सभी');

  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [directPasscode, setDirectPasscode] = useState('');
  const [directPassMessage, setDirectPassMessage] = useState('');
  const [directPassError, setDirectPassError] = useState('');
  const [directPassSaving, setDirectPassSaving] = useState(false);

  // Android APK Management State
  const [apkServerState, setApkServerState] = useState<{
    available: boolean;
    fileName: string;
    sizeBytes: number;
    updatedAt: string | null;
  }>({ available: false, fileName: 'BANA-Designing-Studio.apk', sizeBytes: 0, updatedAt: null });
  const [apkUploading, setApkUploading] = useState(false);
  const [apkUploadMessage, setApkUploadMessage] = useState('');
  const [apkUploadError, setApkUploadError] = useState('');
  const [twaPackageId, setTwaPackageId] = useState(
    settings.androidPackageId || 'com.banadesigningstudio.app'
  );
  const [twaSha256, setTwaSha256] = useState(settings.androidSha256 || '');
  const [twaSaving, setTwaSaving] = useState(false);
  const [twaMessage, setTwaMessage] = useState('');

  // New Product State
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newFabric, setNewFabric] = useState<FabricType>('लिनन');
  const [newColorName, setNewColorName] = useState('नैचुरल क्रीम');
  const [newColorHex, setNewColorHex] = useState('#DDD6C7');
  const [newRoom, setNewRoom] = useState<RoomType>('ड्रॉइंग रूम');
  const [newStyle, setNewStyle] = useState<CurtainStyle>('आईलेट रिंग्स (Eyelet)');
  const [newPrice, setNewPrice] = useState(1890);
  const [newSqFtPrice, setNewSqFtPrice] = useState(68);
  const [newStock, setNewStock] = useState(20);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newPhotoUploading, setNewPhotoUploading] = useState(false);
  const [photoUploadError, setPhotoUploadError] = useState('');
  const [videoUploadingKey, setVideoUploadingKey] = useState<string | null>(null);
  const [videoUploadError, setVideoUploadError] = useState('');
  const [videoUploadSuccess, setVideoUploadSuccess] = useState('');
  const [newWashing, setNewWashing] = useState('हल्के डिटर्जेंट से ठंडे पानी में मशीन वॉश करें।');
  const [newAiNotes, setNewAiNotes] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [savingProductId, setSavingProductId] = useState<string | null>(null);
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [productDrafts, setProductDrafts] = useState<
    Record<string, { name: string; basePrice: number; pricePerSqFt: number; stock: number }>
  >({});

  // Measurement Recalc State per Order
  const [measureEdits, setMeasureEdits] = useState<
    Record<string, { w: number; h: number }>
  >({});

  // Draft Settings State
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponTitle, setNewCouponTitle] = useState('');
  const [newCouponValue, setNewCouponValue] = useState(15);
  const [newCouponType, setNewCouponType] = useState<'percent' | 'flat'>('percent');
  const [newCouponMin, setNewCouponMin] = useState(2000);
  const [newCouponExpiry, setNewCouponExpiry] = useState('');
  const [newCouponMaxUses, setNewCouponMaxUses] = useState<number>(50);
  const [exportingFormat, setExportingFormat] = useState<'json' | 'csv' | null>(null);
  const [exportMessage, setExportMessage] = useState('');
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    setDraftSettings(settings);
    if (settings.androidPackageId) setTwaPackageId(settings.androidPackageId);
    if (settings.androidSha256) setTwaSha256(settings.androidSha256);
  }, [settings]);

  useEffect(() => {
    setProductDrafts((prev) => {
      const next: Record<
        string,
        { name: string; basePrice: number; pricePerSqFt: number; stock: number }
      > = {};
      for (const p of products) {
        next[p.id] = {
          name: prev[p.id]?.name ?? p.name,
          basePrice: prev[p.id]?.basePrice ?? p.basePrice,
          pricePerSqFt: prev[p.id]?.pricePerSqFt ?? p.pricePerSqFt,
          stock: prev[p.id]?.stock ?? p.stock,
        };
      }
      return next;
    });
  }, [products]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    fetch('/api/apk/info')
      .then((r) => r.json())
      .then((d) => setApkServerState(d))
      .catch(() => {});
    fetch('/api/twa-config')
      .then((r) => r.json())
      .then((d: { packageId?: string; sha256Fingerprints?: string[] }) => {
        if (d.packageId) setTwaPackageId(d.packageId);
        if (d.sha256Fingerprints?.length) setTwaSha256(d.sha256Fingerprints.join(', '));
      })
      .catch(() => {});
  }, []);

  const getBearerToken = async (): Promise<string | null> => {
    if (adminToken) return adminToken;
    if (firebaseUser && isFirebaseMasterAdmin) {
      return firebaseUser.getIdToken();
    }
    return null;
  };

  const refreshAuthStatus = async () => {
    const res = await fetch('/api/admin/status', {
      headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
    });
    const data = (await res.json()) as {
      hasPasscode: boolean;
      authenticated: boolean;
      envManaged?: boolean;
      hasRecoveryEmail?: boolean;
      maskedRecoveryEmail?: string;
      hasRecoveryKey?: boolean;
      emailOtpConfigured?: boolean;
      emailProvider?: string;
    };
    setHasPasscode(Boolean(data.hasPasscode));
    setAuthenticated(Boolean(data.authenticated));
    setEnvManaged(Boolean(data.envManaged));
    setHasRecoveryEmail(Boolean(data.hasRecoveryEmail));
    setMaskedRecoveryEmail(data.maskedRecoveryEmail || '');
    setHasRecoveryKey(Boolean(data.hasRecoveryKey));
    setEmailOtpConfigured(Boolean(data.emailOtpConfigured));
    setEmailProvider(data.emailProvider || '');
    if (!data.emailOtpConfigured && data.hasRecoveryKey) {
      setRecoveryMethod('key');
    }
    return data;
  };

  useEffect(() => {
    if (otpResendSeconds <= 0) return;
    const t = setTimeout(() => setOtpResendSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpResendSeconds]);

  useEffect(() => {
    if (loginLockSeconds <= 0) return;
    const t = setTimeout(() => setLoginLockSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [loginLockSeconds]);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      setAuthLoading(true);
      try {
        const res = await fetch('/api/admin/status', {
          headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
        });
        const data = (await res.json()) as {
          hasPasscode: boolean;
          authenticated: boolean;
          envManaged?: boolean;
          hasRecoveryEmail?: boolean;
          maskedRecoveryEmail?: string;
          hasRecoveryKey?: boolean;
          emailOtpConfigured?: boolean;
          emailProvider?: string;
          lockedRemainingSeconds?: number;
        };
        if (!active) return;
        setHasPasscode(Boolean(data.hasPasscode));
        setAuthenticated(Boolean(data.authenticated));
        setEnvManaged(Boolean(data.envManaged));
        setHasRecoveryEmail(Boolean(data.hasRecoveryEmail));
        setMaskedRecoveryEmail(data.maskedRecoveryEmail || '');
        setHasRecoveryKey(Boolean(data.hasRecoveryKey));
        setEmailOtpConfigured(Boolean(data.emailOtpConfigured));
        setEmailProvider(data.emailProvider || '');
        if (typeof data.lockedRemainingSeconds === 'number' && data.lockedRemainingSeconds > 0) {
          setLoginLockSeconds(data.lockedRemainingSeconds);
        }
        if (!data.emailOtpConfigured && data.hasRecoveryKey) {
          setRecoveryMethod('key');
        }
        if (!data.authenticated && adminToken) {
          onAdminTokenChange(null);
        }
      } catch {
        if (active) setAuthError('सर्वर से एडमिन स्थिति लोड नहीं हो सकी।');
      } finally {
        if (active) setAuthLoading(false);
      }
    };
    checkStatus();
    return () => {
      active = false;
    };
  }, [adminToken]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setForgotSuccess('');
    if (loginLockSeconds > 0) {
      setAuthError(`लगातार 3 बार ग़लत पासवर्ड के कारण लॉगिन अस्थायी रूप से बंद है। कृपया ${loginLockSeconds} सेकंड प्रतीक्षा करें।`);
      return;
    }
    const cleanPass = passwordInput.trim();
    if (!hasPasscode) {
      if (cleanPass.length < 6) {
        setAuthError('कृपया कम से कम 6 अक्षरों का पासवर्ड चुनें।');
        return;
      }
      if (cleanPass !== confirmPasswordInput.trim()) {
        setAuthError('दोनों पासवर्ड मेल नहीं खा रहे हैं।');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(setupRecoveryEmail.trim())) {
        setAuthError('पासवर्ड रिकवरी के लिए कृपया मालिक का मान्य ईमेल पता दर्ज करें।');
        return;
      }
    }
    setAuthSubmitting(true);
    try {
      const endpoint = hasPasscode ? '/api/admin/login' : '/api/admin/setup';
      const payload = hasPasscode
        ? { password: cleanPass }
        : { password: cleanPass, recoveryEmail: setupRecoveryEmail.trim() };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        token?: string;
        authenticated?: boolean;
        recoveryKey?: string;
        error?: string;
        retryAfterSeconds?: number;
      };
      if (!res.ok || !data.token) {
        if (typeof data.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0) {
          setLoginLockSeconds(data.retryAfterSeconds);
        }
        setAuthError(data.error || 'लॉगिन असफल रहा। कृपया सही पासवर्ड डालें।');
        return;
      }
      if (data.recoveryKey) {
        setJustGeneratedRecoveryKey(data.recoveryKey);
        setCopiedRecoveryKey(false);
      }
      setLoginLockSeconds(0);
      onAdminTokenChange(data.token);
      setAuthenticated(true);
      setHasPasscode(true);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setSetupRecoveryEmail('');
    } catch {
      setAuthError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setForgotSubmitting(true);
    try {
      const res = await fetch('/api/admin/forgot-password/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const data = (await res.json()) as { sent?: boolean; message?: string; error?: string };
      if (!res.ok || !data.sent) {
        setForgotError(data.error || 'OTP नहीं भेजा जा सका। कृपया विवरण जाँचें।');
        return;
      }
      setForgotOtpSent(true);
      setOtpResendSeconds(45);
      setForgotSuccess(data.message || 'आपके पंजीकृत ईमेल पर OTP भेज दिया गया है।');
    } catch {
      setForgotError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSubmitting(true);
    try {
      const res = await fetch('/api/admin/forgot-password/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim(), otp: forgotOtp.trim() }),
      });
      const data = (await res.json()) as { verified?: boolean; resetToken?: string; error?: string };
      if (!res.ok || !data.resetToken) {
        setForgotError(data.error || 'OTP सत्यापित नहीं हो सका।');
        return;
      }
      setResetToken(data.resetToken);
      setForgotSuccess('पहचान सत्यापित हो गई! अब नीचे नया एडमिन पासवर्ड सेट करें।');
    } catch {
      setForgotError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleVerifyRecoveryKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotSuccess('');
    setForgotSubmitting(true);
    try {
      const res = await fetch('/api/admin/forgot-password/verify-recovery-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          recoveryKey: forgotRecoveryKey.trim(),
        }),
      });
      const data = (await res.json()) as { verified?: boolean; resetToken?: string; error?: string };
      if (!res.ok || !data.resetToken) {
        setForgotError(data.error || 'मास्टर रिकवरी कुंजी अमान्य है।');
        return;
      }
      setResetToken(data.resetToken);
      setForgotSuccess('मालिक पहचान सत्यापित हो गई! अब नीचे नया एडमिन पासवर्ड सेट करें।');
    } catch {
      setForgotError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    if (newResetPassword.trim().length < 6) {
      setForgotError('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }
    if (newResetPassword !== confirmResetPassword) {
      setForgotError('दोनों नए पासवर्ड मेल नहीं खा रहे हैं।');
      return;
    }
    setForgotSubmitting(true);
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resetToken,
          newPassword: newResetPassword.trim(),
        }),
      });
      const data = (await res.json()) as {
        reset?: boolean;
        sessionsInvalidated?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.reset) {
        setForgotError(data.error || 'पासवर्ड रीसेट नहीं हो सका।');
        return;
      }

      onAdminTokenChange(null);
      setAuthenticated(false);
      setResetToken('');
      setNewResetPassword('');
      setConfirmResetPassword('');
      setForgotOtp('');
      setForgotOtpSent(false);
      setForgotRecoveryKey('');
      setPasswordInput('');
      setAuthViewMode('default');
      setAuthError('');
      setForgotSuccess(
        data.message ||
          'नया पासवर्ड सेव हो गया है और सभी पुराने एडमिन सेशन समाप्त कर दिए गए हैं। अब नए पासवर्ड से लॉगिन करें।'
      );
      await refreshAuthStatus().catch(() => {});
    } catch {
      setForgotError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleUpdateRecoverySettings = async (regenerateKey: boolean) => {
    const bearer = await getBearerToken();
    if (!bearer) return;
    setSecError('');
    setSecMessage('');
    if (!regenerateKey && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secRecoveryEmail.trim())) {
      setSecError('कृपया मान्य रिकवरी ईमेल दर्ज करें।');
      return;
    }
    setSecSubmitting(true);
    try {
      const res = await fetch('/api/admin/security/update-recovery', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          recoveryEmail: secRecoveryEmail.trim() || undefined,
          regenerateKey,
        }),
      });
      const data = (await res.json()) as {
        updated?: boolean;
        maskedRecoveryEmail?: string;
        hasRecoveryEmail?: boolean;
        hasRecoveryKey?: boolean;
        recoveryKey?: string;
        error?: string;
      };
      if (!res.ok || !data.updated) {
        setSecError(data.error || 'रिकवरी सेटिंग्स अपडेट नहीं हो सकीं।');
        return;
      }
      setMaskedRecoveryEmail(data.maskedRecoveryEmail || '');
      setHasRecoveryEmail(Boolean(data.hasRecoveryEmail));
      setHasRecoveryKey(Boolean(data.hasRecoveryKey));
      if (data.recoveryKey) {
        setJustGeneratedRecoveryKey(data.recoveryKey);
        setCopiedRecoveryKey(false);
      }
      setSecMessage(
        regenerateKey
          ? 'नई मास्टर रिकवरी कुंजी तैयार हो गई है। कृपया इसे ऊपर बॉक्स से सुरक्षित नोट कर लें।'
          : 'मालिक का रिकवरी ईमेल सफलतापूर्वक अपडेट हो गया।'
      );
      setSecRecoveryEmail('');
      await refreshAuthStatus().catch(() => {});
    } catch {
      setSecError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setSecSubmitting(false);
    }
  };

  const handleSetPasscodeDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    const bearer = await getBearerToken();
    if (!bearer) return;
    setDirectPassError('');
    setDirectPassMessage('');
    if (directPasscode.trim().length < 6) {
      setDirectPassError('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }
    setDirectPassSaving(true);
    try {
      const res = await fetch('/api/admin/security/set-passcode-direct', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ newPassword: directPasscode.trim() }),
      });
      const data = (await res.json()) as { saved?: boolean; token?: string; message?: string; error?: string };
      if (!res.ok || !data.saved) {
        setDirectPassError(data.error || 'पासवर्ड सेव नहीं हो सका।');
        return;
      }
      if (data.token) onAdminTokenChange(data.token);
      setDirectPasscode('');
      setDirectPassMessage(data.message || 'नया एडमिन पासवर्ड सेव हो गया!');
      await refreshAuthStatus().catch(() => {});
    } catch {
      setDirectPassError('नेटवर्क त्रुटि।');
    } finally {
      setDirectPassSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const bearer = await getBearerToken();
    if (!bearer) return;
    setChgError('');
    setChgMessage('');
    if (chgNewPassword.trim().length < 6) {
      setChgError('नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।');
      return;
    }
    if (chgNewPassword !== chgConfirmPassword) {
      setChgError('दोनों नए पासवर्ड मेल नहीं खा रहे हैं।');
      return;
    }
    setChgSubmitting(true);
    try {
      const res = await fetch('/api/admin/security/change-password', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          currentPassword: chgCurrentPassword,
          newPassword: chgNewPassword.trim(),
        }),
      });
      const data = (await res.json()) as {
        changed?: boolean;
        token?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.changed) {
        setChgError(data.error || 'पासवर्ड नहीं बदला जा सका।');
        return;
      }
      if (data.token) {
        onAdminTokenChange(data.token);
      }
      setChgCurrentPassword('');
      setChgNewPassword('');
      setChgConfirmPassword('');
      setChgMessage(
        data.message || 'पासवर्ड बदल गया है और अन्य सभी पुराने सेशन समाप्त कर दिए गए हैं।'
      );
    } catch {
      setChgError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setChgSubmitting(false);
    }
  };

  const handleTestEmailDelivery = async () => {
    const bearer = await getBearerToken();
    if (!bearer) return;
    setTestEmailError('');
    setTestEmailMessage('');
    setTestEmailSubmitting(true);
    try {
      const res = await fetch('/api/admin/security/test-email', {
        method: 'POST',
        headers: { Authorization: `Bearer ${bearer}` },
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        setTestEmailError(data.error || 'ईमेल परीक्षण असफल रहा।');
        return;
      }
      setTestEmailMessage(data.message || 'परीक्षण ईमेल सफलतापूर्वक भेजा गया!');
    } catch {
      setTestEmailError('नेटवर्क त्रुटि। कृपया दोबारा प्रयास करें।');
    } finally {
      setTestEmailSubmitting(false);
    }
  };

  const copyRecoveryKeyToClipboard = async () => {
    if (!justGeneratedRecoveryKey) return;
    try {
      await navigator.clipboard.writeText(justGeneratedRecoveryKey);
      setCopiedRecoveryKey(true);
    } catch {
      setCopiedRecoveryKey(false);
    }
  };

  const reportMetrics = useMemo(() => {
    const scopedOrders =
      reportPeriod === 'daily'
        ? orders.filter((o) => o.createdAt.startsWith('आज'))
        : reportPeriod === 'weekly'
        ? orders.slice(0, Math.max(1, orders.length))
        : orders;

    const totalRevenue = scopedOrders.reduce((sum, o) => sum + o.total, 0);
    const totalOrders = scopedOrders.length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const customOrdersCount = scopedOrders.filter((o) =>
      o.items.some((i) => i.isCustom)
    ).length;

    const fabricTotals: Record<string, number> = {};
    scopedOrders.forEach((o) => {
      o.items.forEach((it) => {
        fabricTotals[it.fabric] = (fabricTotals[it.fabric] || 0) + it.unitPrice * it.quantity;
      });
    });

    const fabricBreakdown = Object.entries(fabricTotals)
      .map(([fabric, revenue]) => ({ fabric, revenue }))
      .sort((a, b) => b.revenue - a.revenue);

    const maxFabricRevenue = Math.max(1, ...fabricBreakdown.map((f) => f.revenue));

    return {
      scopedOrders,
      totalRevenue,
      totalOrders,
      avgOrderValue,
      customOrdersCount,
      fabricBreakdown,
      maxFabricRevenue,
    };
  }, [orders, reportPeriod]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'सभी') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || newPrice <= 0 || creatingProduct) return;
    const isBlind = isBlindStyle(newStyle);
    setCreatingProduct(true);
    try {
      const ok = await onAddProduct({
        name: newName.trim(),
        fabric: newFabric,
        colorName: newColorName.trim() || 'कस्टम शेड',
        colorHex: newColorHex,
        style: newStyle,
        room: newRoom,
        basePrice: newPrice,
        pricePerSqFt: newSqFtPrice,
        stock: newStock,
        active: true,
        gsm: isBlind ? 290 : 260,
        opacity: newStyle.includes('ज़ेब्रा')
          ? 'डे-नाइट एडजस्टेबल (30%–85% धूप कंट्रोल)'
          : newStyle.includes('रोलर')
          ? '90%–100% ब्लैकआउट व प्राइवेसी'
          : '75% लाइट फ़िल्टरिंग',
        washingCare:
          newWashing.trim() ||
          (isBlind
            ? 'सूखे माइक्रोफ़ाइबर कपड़ा या वैक्यूम ब्रश से साफ करें; पानी में न भिगोएँ।'
            : 'हल्का मशीन वॉश या ड्राई क्लीन।'),
        aiNotes:
          newAiNotes.trim() ||
          `${newRoom} के लिए उपयुक्त ${newStyle} (${newFabric})। हल्की या न्यूट्रल दीवारों के साथ सुंदर लगता है।`,
        description:
          newDesc.trim() ||
          `${newFabric} सामग्री से तैयार ${newStyle} स्टाइल का प्रीमियम ${newRoom} ${isBlind ? 'ब्लाइंड' : 'पर्दा'}।`,
        imageUrl: newImageUrl || undefined,
        videoUrl: newVideoUrl.trim() || undefined,
        pattern: newStyle.includes('ज़ेब्रा')
          ? 'striped'
          : newStyle.includes('रोलर')
          ? 'solid'
          : newFabric === 'शीयर'
          ? 'sheer'
          : newFabric === 'पॉलिएस्टर'
          ? 'jacquard'
          : 'woven',
        isNew: true,
        sizes: isBlind
          ? [
              { label: '3x4 फीट (छोटी खिड़की)', dimensions: '3 x 4 फीट', price: Math.round(newPrice * 0.85) },
              { label: '4x5 फीट (स्टैंडर्ड खिड़की)', dimensions: '4 x 5 फीट', price: newPrice },
              { label: '5x6 फीट (बड़ी खिड़की)', dimensions: '5 x 6 फीट', price: Math.round(newPrice * 1.38) },
              { label: '6x7 फीट (बालकनी ग्लास)', dimensions: '6 x 7 फीट', price: Math.round(newPrice * 1.72) },
            ]
          : [
              { label: '4 फीट (छोटी खिड़की)', dimensions: '4 x 4 फीट', price: Math.round(newPrice * 0.88) },
              { label: '5 फीट (खिड़की)', dimensions: '4 x 5 फीट', price: newPrice },
              { label: '7 फीट (दरवाज़ा)', dimensions: '4 x 7 फीट', price: Math.round(newPrice * 1.25) },
              { label: '9 फीट (लॉन्ग डोर)', dimensions: '4 x 9 फीट', price: Math.round(newPrice * 1.52) },
            ],
      });

      if (ok !== false) {
        setNewName('');
        setNewDesc('');
        setNewAiNotes('');
        setNewVideoUrl('');
        setNewImageUrl('');
        setShowAddForm(false);
      }
    } finally {
      setCreatingProduct(false);
    }
  };

  const handleAddCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCouponCode.trim()) return;
    const nextCoupon: Coupon = {
      id: `cpn-${Date.now()}`,
      code: newCouponCode.trim().toUpperCase(),
      title: newCouponTitle.trim() || `${newCouponValue}${newCouponType === 'percent' ? '%' : '₹'} छूट`,
      discountType: newCouponType,
      value: newCouponValue,
      minOrder: newCouponMin,
      expiresAt: newCouponExpiry.trim() || undefined,
      maxUses: newCouponMaxUses > 0 ? Math.round(newCouponMaxUses) : undefined,
      usedCount: 0,
      active: true,
    };
    const nextSettings = {
      ...draftSettings,
      coupons: [nextCoupon, ...draftSettings.coupons],
    };
    setDraftSettings(nextSettings);
    onSaveSettings(nextSettings);
    setNewCouponCode('');
    setNewCouponTitle('');
    setNewCouponExpiry('');
  };

  const handleDownloadBackup = async (format: 'json' | 'csv') => {
    setExportError('');
    setExportMessage('');
    const bearer = await getBearerToken();
    if (!bearer) {
      setExportError('बैकअप डाउनलोड करने के लिए एडमिन लॉगिन आवश्यक है।');
      return;
    }
    setExportingFormat(format);
    try {
      const res = await fetch(`/api/admin/export?format=${format}`, {
        headers: { Authorization: `Bearer ${bearer}` },
      });
      if (!res.ok) {
        setExportError('बैकअप डाउनलोड नहीं हो सका। कृपया पुनः प्रयास करें।');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download =
        format === 'csv'
          ? `bana-orders-backup-${stamp}.csv`
          : `bana-studio-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportMessage(
        format === 'csv'
          ? 'ऑर्डर CSV एक्सेल शीट सफलतापूर्वक डाउनलोड हो गई!'
          : 'संपूर्ण स्टोर JSON बैकअप फ़ाइल सफलतापूर्वक डाउनलोड हो गई!'
      );
    } catch {
      setExportError('नेटवर्क त्रुटि के कारण बैकअप डाउनलोड नहीं हो सका।');
    } finally {
      setExportingFormat(null);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'report', label: 'बिक्री की रिपोर्ट', icon: BarChart3 },
    { id: 'products', label: 'पर्दे, AI नोट्स व स्टॉक', icon: ShoppingBag },
    { id: 'orders', label: 'ऑर्डर व नाप अपडेट', icon: Package },
    { id: 'bookings', label: 'नाप व इंस्टॉलेशन बुकिंग', icon: Calendar },
    { id: 'offers', label: 'ऑफ़र, कूपन व विकल्प दाम', icon: Tag },
    { id: 'android', label: 'Android App व APK', icon: Smartphone },
    { id: 'settings', label: 'संपर्क, पता व डिलीवरी', icon: Settings },
  ];

  const handleNewProductPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploadError('');
    setNewPhotoUploading(true);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setNewImageUrl(compressed);
    } catch (err: unknown) {
      setPhotoUploadError(
        err instanceof Error ? err.message : 'फ़ोटो अपलोड नहीं हो सकी।'
      );
    } finally {
      setNewPhotoUploading(false);
      e.target.value = '';
    }
  };

  const handleExistingProductPhotoUpload = async (
    productId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoUploadError('');
    setSavingProductId(productId);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      await onUpdateProduct(productId, { imageUrl: compressed });
    } catch (err: unknown) {
      setPhotoUploadError(
        err instanceof Error ? err.message : 'फ़ोटो अपलोड नहीं हो सकी।'
      );
    } finally {
      setSavingProductId(null);
      e.target.value = '';
    }
  };

  const handleSaveProductRow = async (p: CurtainProduct) => {
    const draft = productDrafts[p.id];
    if (!draft) return;
    const nextName = draft.name.trim() || p.name;
    const nextBasePrice = Math.max(100, Math.round(draft.basePrice || p.basePrice));
    const nextPricePerSqFt = Math.max(15, Math.round(draft.pricePerSqFt || p.pricePerSqFt));
    const nextStock = Math.max(0, Math.round(draft.stock ?? p.stock));

    const ratio = p.basePrice > 0 ? nextBasePrice / p.basePrice : 1;
    const nextSizes =
      nextBasePrice !== p.basePrice && Array.isArray(p.sizes) && p.sizes.length > 0
        ? p.sizes.map((sz) => ({
            ...sz,
            price: Math.max(100, Math.round(sz.price * ratio)),
          }))
        : p.sizes;

    setSavingProductId(p.id);
    try {
      const ok = await onUpdateProduct(p.id, {
        name: nextName,
        basePrice: nextBasePrice,
        pricePerSqFt: nextPricePerSqFt,
        stock: nextStock,
        sizes: nextSizes,
      });
      if (ok !== false) {
        setProductDrafts((prev) => ({
          ...prev,
          [p.id]: {
            name: nextName,
            basePrice: nextBasePrice,
            pricePerSqFt: nextPricePerSqFt,
            stock: nextStock,
          },
        }));
      }
    } finally {
      setSavingProductId(null);
    }
  };

  const handleUploadDemoVideo = async (
    target:
      | { kind: 'category'; category: VideoStyleCategory }
      | { kind: 'product'; productId: string }
      | { kind: 'newProduct' },
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoUploadError('');
    setVideoUploadSuccess('');

    if (file.size > 45 * 1024 * 1024) {
      setVideoUploadError('वीडियो फ़ाइल 45 MB से छोटी होनी चाहिए (MP4, WebM या MOV)।');
      e.target.value = '';
      return;
    }

    const bearer = await getBearerToken();
    if (!bearer) {
      setVideoUploadError('वीडियो अपलोड करने के लिए एडमिन लॉगिन आवश्यक है।');
      e.target.value = '';
      return;
    }

    const key =
      target.kind === 'category'
        ? `cat:${target.category}`
        : target.kind === 'product'
        ? `prod:${target.productId}`
        : 'newProduct';
    setVideoUploadingKey(key);

    try {
      const res = await fetch('/api/admin/video', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/octet-stream',
          'X-Video-Filename': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        setVideoUploadError(data.error || 'वीडियो अपलोड नहीं हो सका।');
        return;
      }

      if (target.kind === 'category') {
        const nextStyleVideos = {
          ...(draftSettings.styleVideos || {}),
          [target.category]: data.url,
        };
        const nextSettings: StoreSettings = {
          ...draftSettings,
          styleVideos: nextStyleVideos,
        };
        setDraftSettings(nextSettings);
        onSaveSettings(nextSettings);
        setVideoUploadSuccess('स्टाइल का डेमो वीडियो सफलतापूर्वक सेव हो गया!');
      } else if (target.kind === 'product') {
        onUpdateProduct(target.productId, { videoUrl: data.url });
        setVideoUploadSuccess('उत्पाद का अलग डेमो वीडियो सेव हो गया!');
      } else {
        setNewVideoUrl(data.url);
        setVideoUploadSuccess('नए उत्पाद के लिए डेमो वीडियो अपलोड हो गया!');
      }
    } catch {
      setVideoUploadError('वीडियो अपलोड में नेटवर्क त्रुटि हुई।');
    } finally {
      setVideoUploadingKey(null);
      e.target.value = '';
    }
  };

  const handleClearCategoryVideo = async (category: VideoStyleCategory) => {
    const currentUrl = draftSettings.styleVideos?.[category] || '';
    if (currentUrl.startsWith('/api/videos/')) {
      const bearer = await getBearerToken();
      if (bearer) {
        const fileName = currentUrl.replace('/api/videos/', '');
        fetch(`/api/admin/video/${encodeURIComponent(fileName)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${bearer}` },
        }).catch(() => {});
      }
    }
    const nextSettings: StoreSettings = {
      ...draftSettings,
      styleVideos: {
        ...(draftSettings.styleVideos || {}),
        [category]: '',
      },
    };
    setDraftSettings(nextSettings);
    onSaveSettings(nextSettings);
    setVideoUploadSuccess('डेमो वीडियो हटाया गया। अब ग्राहकों को इस स्टाइल में वीडियो बॉक्स नहीं दिखेगा।');
  };

  const handleSaveTwaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const bearer = await getBearerToken();
    if (!bearer) return;
    setTwaSaving(true);
    setTwaMessage('');
    try {
      const res = await fetch('/api/admin/twa-config', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ packageId: twaPackageId, sha256: twaSha256 }),
      });
      if (res.ok) {
        const nextSettings = {
          ...draftSettings,
          androidPackageId: twaPackageId,
          androidSha256: twaSha256,
        };
        setDraftSettings(nextSettings);
        onSaveSettings(nextSettings);
        setTwaMessage('AssetLinks व Android APK पहचान सेव हो गई!');
      }
    } finally {
      setTwaSaving(false);
    }
  };

  const handleApkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const bearer = await getBearerToken();
    if (!file || !bearer) return;
    setApkUploadError('');
    setApkUploadMessage('');
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setApkUploadError('कृपया केवल .apk फ़ाइल चुनें।');
      return;
    }
    setApkUploading(true);
    try {
      const res = await fetch('/api/admin/apk', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearer}`,
          'Content-Type': 'application/octet-stream',
          'X-Apk-Filename': encodeURIComponent(file.name),
        },
        body: file,
      });
      const data = await res.json();
      if (!res.ok) {
        setApkUploadError(data.error || 'APK अपलोड नहीं हो सका।');
        return;
      }
      setApkServerState(data);
      setApkUploadMessage(`"${data.fileName}" सफलतापूर्वक अपलोड हो गया! अब ग्राहक सीधे डाउनलोड कर सकते हैं।`);
    } catch {
      setApkUploadError('APK अपलोड में नेटवर्क त्रुटि हुई।');
    } finally {
      setApkUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveServerApk = async () => {
    const bearer = await getBearerToken();
    if (!bearer) return;
    setApkUploadError('');
    setApkUploadMessage('');
    const res = await fetch('/api/admin/apk', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${bearer}` },
    });
    if (res.ok) {
      setApkServerState({ available: false, fileName: 'BANA-Designing-Studio.apk', sizeBytes: 0, updatedAt: null });
      setApkUploadMessage('सर्वर से APK फ़ाइल हटा दी गई।');
    }
  };

  const effectivelyAuthenticated = authenticated || isFirebaseMasterAdmin;

  if (authLoading && !effectivelyAuthenticated) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 text-center text-sm text-[#52525B]">
        एडमिन सुरक्षा जाँच हो रही है...
      </section>
    );
  }

  if (!effectivelyAuthenticated) {
    if (authViewMode === 'forgot') {
      return (
        <section className="mx-auto max-w-md px-4 py-12 sm:py-16">
          <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm">
            <button
              type="button"
              onClick={() => {
                setAuthViewMode('default');
                setForgotError('');
                setForgotSuccess('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#115E59] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>लॉगिन पर वापस जाएँ</span>
            </button>

            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-[#115E59]/10 text-[#115E59] rounded-xl">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-[#18181B]">
                  एडमिन पासवर्ड रीसेट (केवल मालिक)
                </h1>
                <p className="text-xs font-medium text-[#115E59]">
                  {STUDIO_CONTACTS.studioName} · {STUDIO_CONTACTS.tagline}
                </p>
              </div>
            </div>

            {maskedRecoveryEmail && (
              <p className="text-xs text-[#52525B] bg-[#FAF9F7] border border-[#E5E3DD] rounded-lg px-3 py-2">
                पंजीकृत मालिक ईमेल: <span className="font-medium text-[#18181B]">{maskedRecoveryEmail}</span>
                {envManaged && (
                  <span className="block text-[11px] text-[#71717A] mt-0.5">
                    सफल सत्यापन के बाद नया पासवर्ड सीधे इसी लॉगिन पर सक्रिय हो जाएगा।
                  </span>
                )}
              </p>
            )}

            {forgotSuccess && (
              <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 leading-relaxed">
                {forgotSuccess}
              </p>
            )}

            {forgotError && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 leading-relaxed">
                {forgotError}
              </p>
            )}

            {!resetToken ? (
              <div className="space-y-4">
                {/* Verification Method Toggle */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3F2EE] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('otp');
                      setForgotError('');
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      recoveryMethod === 'otp'
                        ? 'bg-white text-[#115E59] shadow-sm'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>ईमेल OTP द्वारा</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryMethod('key');
                      setForgotError('');
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      recoveryMethod === 'key'
                        ? 'bg-white text-[#115E59] shadow-sm'
                        : 'text-[#52525B] hover:text-[#18181B]'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>मास्टर रिकवरी कुंजी</span>
                  </button>
                </div>

                {recoveryMethod === 'otp' ? (
                  <div className="space-y-3.5">
                    {!emailOtpConfigured && (
                      <p className="text-xs text-[#52525B] bg-[#FAF9F7] border border-[#E5E3DD] rounded-lg p-3 leading-relaxed">
                        ईमेल OTP के लिए AI Studio Settings &gt; Secrets में <code>GMAIL_USER</code> + <code>GMAIL_APP_PASSWORD</code> (या सत्यापित <code>RESEND_API_KEY</code>) जोड़ें। यदि ईमेल सेवा सेट नहीं है, तो ऊपर <strong>मास्टर रिकवरी कुंजी</strong> टैब चुनें।
                      </p>
                    )}

                    <form onSubmit={forgotOtpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-medium text-[#18181B] mb-1">
                          पंजीकृत मालिक ईमेल (Owner Email)
                        </label>
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="sudhirbana806@gmail.com"
                          disabled={forgotOtpSent}
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59] disabled:opacity-70"
                        />
                      </div>

                      {forgotOtpSent && (
                        <div>
                          <label className="block text-xs font-medium text-[#18181B] mb-1">
                            ईमेल पर आया 6 अंकों का OTP
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]{6}"
                            maxLength={6}
                            required
                            value={forgotOtp}
                            onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ''))}
                            placeholder="123456"
                            className="w-full px-3.5 py-2.5 text-sm tracking-widest tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={forgotSubmitting}
                        className="w-full py-2.5 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                      >
                        {forgotSubmitting
                          ? 'प्रक्रिया जारी है...'
                          : forgotOtpSent
                          ? 'OTP सत्यापित करें'
                          : 'ईमेल पर OTP भेजें'}
                      </button>

                      {forgotOtpSent && (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            disabled={forgotSubmitting || otpResendSeconds > 0}
                            onClick={handleRequestOtp}
                            className="text-[#115E59] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer"
                          >
                            {otpResendSeconds > 0
                              ? `नया OTP ${otpResendSeconds}s में भेजें`
                              : 'OTP दोबारा भेजें'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotOtpSent(false);
                              setForgotOtp('');
                              setForgotError('');
                            }}
                            className="text-[#52525B] hover:text-[#115E59] underline cursor-pointer"
                          >
                            ईमेल बदलें
                          </button>
                        </div>
                      )}
                    </form>
                  </div>
                ) : (
                  <form onSubmit={handleVerifyRecoveryKey} className="space-y-3.5">
                    {hasRecoveryEmail && (
                      <div>
                        <label className="block text-xs font-medium text-[#18181B] mb-1">
                          पंजीकृत मालिक ईमेल (Owner Email)
                        </label>
                        <input
                          type="email"
                          required
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="owner@example.com"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-medium text-[#18181B] mb-1">
                        मास्टर रिकवरी कुंजी (Master Recovery Key)
                      </label>
                      <input
                        type="password"
                        required
                        value={forgotRecoveryKey}
                        onChange={(e) => setForgotRecoveryKey(e.target.value)}
                        placeholder="BANA-XXXX-XXXX-XXXX"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                      />
                      <p className="text-[11px] text-[#71717A] mt-1">
                        पहली बार सेटअप पर मिली रिकवरी कुंजी या <code>ADMIN_RECOVERY_KEY</code> डालें।
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={forgotSubmitting}
                      className="w-full py-2.5 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                    >
                      {forgotSubmitting ? 'जाँच हो रही है...' : 'पहचान सत्यापित करें'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    नया एडमिन पासवर्ड (कम से कम 6 अक्षर)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newResetPassword}
                    onChange={(e) => setNewResetPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    नया पासवर्ड दोबारा लिखें
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmResetPassword}
                    onChange={(e) => setConfirmResetPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="w-full py-2.5 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {forgotSubmitting
                    ? 'सेव हो रहा है...'
                    : 'पासवर्ड रीसेट करें व पुराने सेशन समाप्त करें'}
                </button>
              </form>
            )}
          </div>
        </section>
      );
    }

    return (
      <section className="mx-auto max-w-md px-4 py-12 sm:py-16">
        <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#115E59]/10 text-[#115E59] rounded-xl">
              {hasPasscode ? <KeyRound className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[#18181B]">
                {hasPasscode ? 'एडमिन पैनल लॉगिन' : 'पहली बार एडमिन पासवर्ड सेट करें'}
              </h1>
              <p className="text-xs font-medium text-[#115E59]">
                {STUDIO_CONTACTS.studioName} · {STUDIO_CONTACTS.tagline}
              </p>
            </div>
          </div>

          {onGoogleAdminLogin && (
            <div className="bg-[#FAF9F7] border border-[#115E59]/30 rounded-xl p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#18181B]">
                1-क्लिक सुरक्षित एडमिन लॉगिन (बिना पासवर्ड झंझट)
              </p>
              <button
                type="button"
                disabled={googleSigningIn}
                onClick={async () => {
                  setAuthError('');
                  setGoogleSigningIn(true);
                  try {
                    await onGoogleAdminLogin();
                  } catch (err: unknown) {
                    setAuthError(
                      err instanceof Error
                        ? err.message
                        : 'Google साइन-इन पूरा नहीं हो सका। कृपया पॉप-अप अनुमति जाँचें।'
                    );
                  } finally {
                    setGoogleSigningIn(false);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {googleSigningIn
                    ? 'Google सत्यापन हो रहा है...'
                    : `Google से एडमिन खोलें (${STUDIO_CONTACTS.masterAdminEmail})`}
                </span>
              </button>
              {firebaseUser && !isFirebaseMasterAdmin && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] p-2.5 space-y-2">
                  <p className="text-[11px] text-[#B91C1C] leading-relaxed">
                    ऐप को प्राप्त ईमेल:{' '}
                    <strong>{getResolvedUserEmail(firebaseUser) || 'ईमेल प्राप्त नहीं'}</strong> (सत्यापित:{' '}
                    {firebaseUser.emailVerified ? 'हाँ' : 'नहीं'}) — यह मास्टर एडमिन नहीं है। कृपया{' '}
                    <strong>{STUDIO_CONTACTS.masterAdminEmail}</strong> से लॉगिन करें।
                  </p>
                  {onGoogleLogout && (
                    <button
                      type="button"
                      onClick={() => void onGoogleLogout()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEE2E2] rounded-md cursor-pointer"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>लॉगआउट करें व सही ईमेल से लॉगिन करें</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#E5E3DD]" />
            <span className="shrink mx-3 text-[11px] text-[#71717A]">या पासवर्ड से लॉगिन करें</span>
            <div className="flex-grow border-t border-[#E5E3DD]" />
          </div>

          <p className="text-xs text-[#52525B] leading-relaxed">
            {hasPasscode
              ? 'नए पर्दे जोड़ने, ऑर्डर की स्थिति बदलने और दुकान की सेटिंग्स एडिट करने के लिए एडमिन पासवर्ड डालें।'
              : 'सुरक्षा के लिए अभी तक कोई एडमिन पासवर्ड सेट नहीं है। पहली बार उपयोग के लिए पासवर्ड और मालिक का रिकवरी ईमेल दर्ज करें।'}
          </p>

          {forgotSuccess && (
            <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2 leading-relaxed">
              {forgotSuccess}
            </p>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {!hasPasscode && (
              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1">
                  मालिक रिकवरी ईमेल (Owner Recovery Email)
                </label>
                <input
                  type="email"
                  required
                  value={setupRecoveryEmail}
                  onChange={(e) => setSetupRecoveryEmail(e.target.value)}
                  placeholder="owner@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                />
                <p className="text-[11px] text-[#71717A] mt-1">
                  भविष्य में केवल इसी ईमेल की पुष्टि से पासवर्ड रीसेट किया जा सकेगा।
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1">
                {hasPasscode ? 'एडमिन पासवर्ड' : 'नया पासवर्ड (कम से कम 6 अक्षर)'}
              </label>
              <div className="relative">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  minLength={hasPasscode ? 1 : 6}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="current-password"
                  disabled={loginLockSeconds > 0}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59] disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((s) => !s)}
                  aria-label={showLoginPassword ? 'पासवर्ड छिपाएँ' : 'पासवर्ड दिखाएँ'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#71717A] hover:text-[#18181B] cursor-pointer"
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#71717A] mt-1">
                नोट: छोटे-बड़े अक्षरों का ध्यान रखें (आगे-पीछे का खाली स्पेस अपने-आप हट जाता है)।
              </p>
            </div>

            {!hasPasscode && (
              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1">
                  पासवर्ड दोबारा लिखें
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                />
              </div>
            )}

            {loginLockSeconds > 0 && (
              <p className="text-xs font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FCD34D] rounded-lg px-3 py-2 tabular-nums">
                लगातार 3 बार ग़लत पासवर्ड डालने के कारण अस्थायी रोक सक्रिय है — {loginLockSeconds} सेकंड में अनलॉक होगा।
              </p>
            )}

            {authError && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting || loginLockSeconds > 0}
              className="w-full py-2.5 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {authSubmitting
                ? 'जाँच हो रही है...'
                : loginLockSeconds > 0
                ? `प्रतीक्षा करें (${loginLockSeconds}s)`
                : hasPasscode
                ? 'एडमिन अनलॉक करें'
                : 'पासवर्ड सेट करें व खोलें'}
            </button>

            {hasPasscode && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthViewMode('forgot');
                    setAuthError('');
                    setForgotError('');
                    setForgotSuccess('');
                    setResetToken('');
                    setForgotOtpSent(false);
                    setForgotOtp('');
                  }}
                  className="text-xs font-medium text-[#115E59] hover:underline cursor-pointer"
                >
                  पासवर्ड भूल गए? (Forgot Password)
                </button>
              </div>
            )}
          </form>
        </div>
      </section>
    );
  }

  const resolvedAdminEmail = getResolvedUserEmail(firebaseUser);

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E3DD] pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-[#52525B]">स्टोर एडमिन कंसोल · {settings.storeName}</p>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
              <CheckCircle2 className="w-3 h-3" />
              <span>
                {isFirebaseMasterAdmin
                  ? `सत्यापित मास्टर एडमिन: ${resolvedAdminEmail || STUDIO_CONTACTS.masterAdminEmail}`
                  : 'पासवर्ड एडमिन सेशन सक्रिय'}
              </span>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B] mt-1">
            प्रबंधन व बिक्री डैशबोर्ड
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onResetDemoData()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#52525B] bg-white border border-[#D6D3CD] hover:text-[#18181B] rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>डिफ़ॉल्ट डेटा रीसेट करें</span>
          </button>
          <button
            type="button"
            onClick={async () => {
              onAdminTokenChange(null);
              setAuthenticated(false);
              if (onGoogleLogout) {
                await onGoogleLogout().catch(() => {});
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>लॉगआउट</span>
          </button>
        </div>
      </div>

      {justGeneratedRecoveryKey && (
        <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#92400E] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>आपकी मास्टर रिकवरी कुंजी (सुरक्षित लिख कर रखें — यह केवल एक बार दिखती है)</span>
            </p>
            <p className="text-xs text-[#78350F]">
              पासवर्ड भूलने पर केवल इसी कुंजी या पंजीकृत ईमेल OTP से मालिक अपना एडमिन पासवर्ड रीसेट कर सकेंगे:
            </p>
            <p className="inline-block mt-1 px-3 py-1.5 bg-white border border-[#F59E0B] rounded-lg font-mono text-sm font-bold text-[#18181B] tracking-wider">
              {justGeneratedRecoveryKey}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyRecoveryKeyToClipboard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] hover:border-[#115E59] rounded-lg cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#115E59]" />
              <span>{copiedRecoveryKey ? 'कॉपी हो गया' : 'कुंजी कॉपी करें'}</span>
            </button>
            <button
              type="button"
              onClick={() => setJustGeneratedRecoveryKey('')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer"
            >
              मैंने सुरक्षित लिख लिया
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bg-white border border-[#E5E3DD] rounded-2xl p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-[#115E59] text-white'
                    : 'text-[#52525B] hover:bg-[#F3F2EE] hover:text-[#18181B]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {/* TAB 1: DAILY / WEEKLY / MONTHLY SALES REPORT */}
          {tab === 'report' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-[#18181B]">बिक्री सारांश</h2>
                <div className="inline-flex p-1 bg-[#F3F2EE] rounded-lg">
                  {(
                    [
                      { id: 'daily', label: 'रोज़ की' },
                      { id: 'weekly', label: 'इस हफ़्ते की' },
                      { id: 'monthly', label: 'इस महीने की' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setReportPeriod(p.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        reportPeriod === p.id ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-[#E5E3DD] rounded-xl p-5">
                  <p className="text-xs text-[#71717A]">कुल बिक्री</p>
                  <p className="text-2xl font-semibold text-[#18181B] tabular-nums mt-1">
                    {formatINR(reportMetrics.totalRevenue)}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E3DD] rounded-xl p-5">
                  <p className="text-xs text-[#71717A]">कुल ऑर्डर</p>
                  <p className="text-2xl font-semibold text-[#18181B] tabular-nums mt-1">
                    {reportMetrics.totalOrders}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E3DD] rounded-xl p-5">
                  <p className="text-xs text-[#71717A]">औसत ऑर्डर मूल्य</p>
                  <p className="text-2xl font-semibold text-[#115E59] tabular-nums mt-1">
                    {formatINR(reportMetrics.avgOrderValue)}
                  </p>
                </div>
                <div className="bg-white border border-[#E5E3DD] rounded-xl p-5">
                  <p className="text-xs text-[#71717A]">कस्टम सिलाई ऑर्डर</p>
                  <p className="text-2xl font-semibold text-[#18181B] tabular-nums mt-1">
                    {reportMetrics.customOrdersCount}
                  </p>
                </div>
              </div>

              <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-semibold text-[#18181B]">कपड़े के अनुसार बिक्री</h3>
                {reportMetrics.fabricBreakdown.length === 0 ? (
                  <p className="text-xs text-[#71717A]">इस अवधि में अभी कोई ऑर्डर नहीं है।</p>
                ) : (
                  <div className="space-y-3">
                    {reportMetrics.fabricBreakdown.map((row) => {
                      const pct = Math.round((row.revenue / reportMetrics.maxFabricRevenue) * 100);
                      return (
                        <div key={row.fabric} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-[#18181B]">{row.fabric}</span>
                            <span className="font-semibold tabular-nums">{formatINR(row.revenue)}</span>
                          </div>
                          <div className="h-2.5 bg-[#F3F2EE] rounded-full overflow-hidden">
                            <div className="h-full bg-[#115E59] rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E5E3DD] rounded-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E5E3DD]">
                  <h3 className="text-sm font-semibold text-[#18181B]">ऑर्डर लेज़र</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F7] border-b border-[#E5E3DD] text-[#52525B]">
                        <th className="py-3 px-4 font-medium">ऑर्डर ID</th>
                        <th className="py-3 px-4 font-medium">ग्राहक</th>
                        <th className="py-3 px-4 font-medium">पेमेंट</th>
                        <th className="py-3 px-4 font-medium">स्थिति</th>
                        <th className="py-3 px-4 font-medium text-right">राशि</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EEE9]">
                      {reportMetrics.scopedOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 px-4 font-mono font-medium">{o.id}</td>
                          <td className="py-3 px-4">{o.customerName}</td>
                          <td className="py-3 px-4 text-[#52525B]">{o.paymentPlan}</td>
                          <td className="py-3 px-4 font-medium text-[#115E59]">{o.status}</td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums">
                            {formatINR(o.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Backup & Database Export Card */}
              <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#18181B]">
                      डेटाबेस बैकअप व एक्सपोर्ट (ऑर्डर, बुकिंग, रिव्यू और ग्राहक)
                    </h3>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      सभी ऑर्डर व ग्राहक रिकॉर्ड एक क्लिक में Excel/CSV या संपूर्ण JSON फ़ाइल के रूप में सुरक्षित रखें।
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={exportingFormat !== null}
                      onClick={() => handleDownloadBackup('csv')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{exportingFormat === 'csv' ? 'डाउनलोड...' : 'CSV (Excel) एक्सपोर्ट'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingFormat !== null}
                      onClick={() => handleDownloadBackup('json')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-[#F3F2EE] border border-[#D6D3CD] hover:border-[#115E59] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-[#115E59]" />
                      <span>{exportingFormat === 'json' ? 'डाउनलोड...' : 'पूर्ण JSON बैकअप'}</span>
                    </button>
                  </div>
                </div>
                {exportMessage && (
                  <p className="text-xs text-[#15803D] font-medium">{exportMessage}</p>
                )}
                {exportError && (
                  <p className="text-xs text-[#DC2626] font-medium">{exportError}</p>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PRODUCTS, AI KNOWLEDGE & STOCK */}
          {tab === 'products' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#18181B]">
                  कैटलॉग पर्दे ({products.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAddForm((s) => !s)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showAddForm ? 'फ़ॉर्म बंद करें' : 'नया पर्दा जोड़ें'}</span>
                </button>
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleCreateProduct}
                  className="bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-4"
                >
                  <h3 className="text-sm font-semibold text-[#18181B]">नया पर्दा और AI जानकारी जोड़ें</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs text-[#52525B] mb-1">पर्दे का नाम *</label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="जैसे: जयपुर हैंडब्लॉक कॉटन पर्दा"
                        className="w-full px-3 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">फ़ोटो चुनें या अपलोड करें</label>
                      <div className="space-y-2">
                        <select
                          value={PHOTO_PRESETS.some((p) => p.url === newImageUrl) ? newImageUrl : ''}
                          onChange={(e) => setNewImageUrl(e.target.value)}
                          className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                        >
                          {PHOTO_PRESETS.map((ph) => (
                            <option key={ph.label} value={ph.url}>
                              {ph.label}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-2">
                          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#115E59] bg-[#115E59]/10 hover:bg-[#115E59]/15 rounded-lg cursor-pointer">
                            <ImageIcon className="w-3.5 h-3.5" />
                            <span>{newPhotoUploading ? 'अपलोड...' : 'मोबाइल/PC से फ़ोटो अपलोड'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={newPhotoUploading}
                              onChange={handleNewProductPhotoUpload}
                              className="sr-only"
                            />
                          </label>
                          {newImageUrl && (
                            <button
                              type="button"
                              onClick={() => setNewImageUrl('')}
                              className="text-[11px] text-[#DC2626] hover:underline cursor-pointer"
                            >
                              हटाएँ
                            </button>
                          )}
                        </div>
                        {newImageUrl && (
                          <img
                            src={newImageUrl}
                            alt="प्रीव्यू"
                            className="w-16 h-12 object-cover rounded border border-[#D6D3CD]"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">कपड़ा</label>
                      <select
                        value={newFabric}
                        onChange={(e) => setNewFabric(e.target.value as FabricType)}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                      >
                        {(['कॉटन', 'लिनन', 'वेलवेट', 'शीयर', 'ब्लैकआउट', 'पॉलिएस्टर'] as FabricType[]).map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">कमरा</label>
                      <select
                        value={newRoom}
                        onChange={(e) => setNewRoom(e.target.value as RoomType)}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                      >
                        {(['ड्रॉइंग रूम', 'बेडरूम', 'किचन', 'ऑफिस', 'बच्चों का कमरा', 'बालकनी'] as RoomType[]).map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">स्टैंडर्ड दाम (₹)</label>
                      <input
                        type="number"
                        required
                        min={200}
                        value={newPrice}
                        onChange={(e) => setNewPrice(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">दाम प्रति वर्ग फ़ीट (₹)</label>
                      <input
                        type="number"
                        required
                        min={20}
                        value={newSqFtPrice}
                        onChange={(e) => setNewSqFtPrice(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">स्टाइल / ब्लाइंड प्रकार</label>
                      <select
                        value={newStyle}
                        onChange={(e) => setNewStyle(e.target.value as CurtainStyle)}
                        className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                      >
                        {ALL_CURTAIN_STYLES.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">रंग व कोड</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newColorName}
                          onChange={(e) => setNewColorName(e.target.value)}
                          className="flex-1 px-3 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                        />
                        <input
                          type="color"
                          value={newColorHex}
                          onChange={(e) => setNewColorHex(e.target.value)}
                          className="w-10 h-9 p-0.5 bg-white border border-[#D6D3CD] rounded-lg cursor-pointer"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">स्टॉक (पीस)</label>
                      <input
                        type="number"
                        min={0}
                        value={newStock}
                        onChange={(e) => setNewStock(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">धुलाई की जानकारी</label>
                      <input
                        type="text"
                        value={newWashing}
                        onChange={(e) => setNewWashing(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">
                        AI असिस्टेंट जानकारी (कमरा, दीवार मैचिंग, ख़ासियत)
                      </label>
                      <input
                        type="text"
                        value={newAiNotes}
                        onChange={(e) => setNewAiNotes(e.target.value)}
                        placeholder="जैसे: क्रीम दीवार पर सुंदर, 80% धूप रोकता है"
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">विवरण</label>
                      <input
                        type="text"
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                        placeholder="ग्राहक को दिखने वाला संक्षिप्त विवरण..."
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">
                        प्रोडक्ट डेमो वीडियो लिंक / MP4 (वैकल्पिक — खाली छोड़ने पर स्टाइल वीडियो दिखेगा)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newVideoUrl}
                          onChange={(e) => setNewVideoUrl(e.target.value)}
                          placeholder="YouTube लिंक या /api/videos/... डालें"
                          className="flex-1 px-3 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                        />
                        <label className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-[#115E59] bg-[#115E59]/10 hover:bg-[#115E59]/15 rounded-lg cursor-pointer shrink-0">
                          <Video className="w-3.5 h-3.5" />
                          <span>{videoUploadingKey === 'newProduct' ? 'अपलोड...' : 'MP4'}</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            disabled={videoUploadingKey === 'newProduct'}
                            onChange={(e) => handleUploadDemoVideo({ kind: 'newProduct' }, e)}
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={creatingProduct}
                      className="px-5 py-2.5 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {creatingProduct ? 'सेव हो रहा है...' : 'कैटलॉग में सेव करें'}
                    </button>
                  </div>
                </form>
              )}

              {/* Explanatory Demo Videos Manager (Admin Only — 4 Styles) */}
              <div className="bg-white border border-[#E5E3DD] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#18181B] flex items-center gap-2">
                      <Video className="w-4 h-4 text-[#115E59]" />
                      <span>समझाने वाले डेमो वीडियो (रॉड पर्दे, रोमन, ज़ेब्रा व रोलर ब्लाइंड)</span>
                    </h3>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      जहाँ वीडियो डाला जाएगा सिर्फ़ वहीं ग्राहक को प्रोडक्ट फ़ोटो के पास वीडियो प्लेयर दिखेगा; खाली जगह अपने-आप छिपी रहेगी।
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveSettings(draftSettings);
                      setVideoUploadSuccess('सभी स्टाइल वीडियो लिंक सेव हो गए!');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>वीडियो लिंक सेव करें</span>
                  </button>
                </div>

                {videoUploadError && (
                  <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                    {videoUploadError}
                  </p>
                )}
                {videoUploadSuccess && (
                  <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3 py-2">
                    {videoUploadSuccess}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {VIDEO_CATEGORIES.map((cat) => {
                    const currentVal = draftSettings.styleVideos?.[cat.key] || '';
                    const isUploading = videoUploadingKey === `cat:${cat.key}`;
                    return (
                      <div
                        key={cat.key}
                        className="p-3.5 rounded-xl border border-[#E5E3DD] bg-[#FAF9F7] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-[#18181B]">{cat.label}</p>
                            <p className="text-[11px] text-[#71717A]">{cat.hint}</p>
                          </div>
                          {currentVal.trim() ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] shrink-0">
                              वीडियो सक्रिय
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-[#F4F4F5] text-[#71717A] shrink-0">
                              अभी कोई वीडियो नहीं
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={currentVal}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                styleVideos: {
                                  ...(draftSettings.styleVideos || {}),
                                  [cat.key]: e.target.value,
                                },
                              })
                            }
                            placeholder="YouTube लिंक या MP4 URL चिपकाएँ..."
                            className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                          />
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#115E59] bg-white border border-[#115E59]/35 hover:bg-[#115E59]/10 rounded-lg cursor-pointer">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{isUploading ? 'अपलोड...' : 'वीडियो अपलोड'}</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/quicktime"
                              disabled={isUploading}
                              onChange={(e) =>
                                handleUploadDemoVideo({ kind: 'category', category: cat.key }, e)
                              }
                              className="sr-only"
                            />
                          </label>
                          {currentVal.trim() && (
                            <button
                              type="button"
                              onClick={() => handleClearCategoryVideo(cat.key)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg cursor-pointer"
                            >
                              हटाएँ
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {photoUploadError && (
                <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {photoUploadError}
                </p>
              )}

              <div className="bg-white border border-[#E5E3DD] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F7] border-b border-[#E5E3DD] text-[#52525B]">
                        <th className="py-3 px-4 font-medium">पर्दे का नाम · कमरा · फ़ोटो व स्टाइल</th>
                        <th className="py-3 px-3 font-medium">बेस ₹</th>
                        <th className="py-3 px-3 font-medium">₹/sq.ft</th>
                        <th className="py-3 px-3 font-medium">स्टॉक</th>
                        <th className="py-3 px-3 font-medium">चालू/बंद</th>
                        <th className="py-3 px-4 font-medium text-right">सेव / हटाएँ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EEE9]">
                      {products.map((p) => {
                        const draft = productDrafts[p.id] ?? {
                          name: p.name,
                          basePrice: p.basePrice,
                          pricePerSqFt: p.pricePerSqFt,
                          stock: p.stock,
                        };
                        const isDirty =
                          draft.name.trim() !== p.name ||
                          draft.basePrice !== p.basePrice ||
                          draft.pricePerSqFt !== p.pricePerSqFt ||
                          draft.stock !== p.stock;
                        const isRowSaving = savingProductId === p.id;

                        return (
                          <tr key={p.id} className="hover:bg-[#FAF9F7]">
                            <td className="py-3 px-4 min-w-[280px]">
                              <div className="flex items-start gap-2.5">
                                {p.imageUrl ? (
                                  <img
                                    src={p.imageUrl}
                                    alt={p.name}
                                    className="w-12 h-12 rounded-lg object-cover border border-[#D6D3CD] shrink-0"
                                  />
                                ) : (
                                  <span
                                    className="w-12 h-12 rounded-lg border border-black/15 shrink-0"
                                    style={{ backgroundColor: p.colorHex }}
                                  />
                                )}
                                <div className="flex-1 min-w-0 space-y-1.5">
                                  <input
                                    type="text"
                                    value={draft.name}
                                    onChange={(e) =>
                                      setProductDrafts((prev) => ({
                                        ...prev,
                                        [p.id]: { ...draft, name: e.target.value },
                                      }))
                                    }
                                    aria-label={`${p.name} नाम`}
                                    className="w-full px-2 py-1 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded focus:outline-none focus:border-[#115E59]"
                                  />
                                  <span className="text-[11px] text-[#71717A] block">
                                    {p.fabric} · {p.room}
                                  </span>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <select
                                      value={p.style}
                                      onChange={(e) =>
                                        void onUpdateProduct(p.id, {
                                          style: e.target.value as CurtainStyle,
                                        })
                                      }
                                      aria-label={`${p.name} स्टाइल`}
                                      className="px-1.5 py-0.5 text-[11px] bg-[#FAF9F7] border border-[#D6D3CD] rounded"
                                    >
                                      {ALL_CURTAIN_STYLES.map((st) => (
                                        <option key={st} value={st}>
                                          {st}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      value={
                                        PHOTO_PRESETS.some((ph) => ph.url === (p.imageUrl || ''))
                                          ? p.imageUrl || ''
                                          : '__custom__'
                                      }
                                      onChange={(e) => {
                                        if (e.target.value !== '__custom__') {
                                          void onUpdateProduct(p.id, { imageUrl: e.target.value });
                                        }
                                      }}
                                      aria-label={`${p.name} प्रीसेट फ़ोटो`}
                                      className="px-1.5 py-0.5 text-[11px] bg-white border border-[#D6D3CD] rounded max-w-[140px]"
                                    >
                                      {!PHOTO_PRESETS.some((ph) => ph.url === (p.imageUrl || '')) && (
                                        <option value="__custom__">कस्टम फ़ोटो ✓</option>
                                      )}
                                      {PHOTO_PRESETS.map((ph) => (
                                        <option key={ph.label} value={ph.url}>
                                          {ph.label}
                                        </option>
                                      ))}
                                    </select>
                                    <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#115E59] hover:underline cursor-pointer">
                                      <ImageIcon className="w-3 h-3" />
                                      <span>{isRowSaving ? 'अपलोड...' : 'फ़ोटो बदलें'}</span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        disabled={isRowSaving}
                                        onChange={(e) => handleExistingProductPhotoUpload(p.id, e)}
                                        className="sr-only"
                                      />
                                    </label>
                                    <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#115E59] hover:underline cursor-pointer">
                                      <Video className="w-3 h-3" />
                                      <span>
                                        {videoUploadingKey === `prod:${p.id}`
                                          ? 'अपलोड...'
                                          : p.videoUrl
                                          ? 'वीडियो बदलें'
                                          : 'प्रोडक्ट वीडियो'}
                                      </span>
                                      <input
                                        type="file"
                                        accept="video/mp4,video/webm,video/quicktime"
                                        disabled={videoUploadingKey === `prod:${p.id}`}
                                        onChange={(e) =>
                                          handleUploadDemoVideo({ kind: 'product', productId: p.id }, e)
                                        }
                                        className="sr-only"
                                      />
                                    </label>
                                    {p.videoUrl && (
                                      <button
                                        type="button"
                                        onClick={() => void onUpdateProduct(p.id, { videoUrl: '' })}
                                        className="text-[11px] text-[#DC2626] hover:underline cursor-pointer"
                                      >
                                        वीडियो हटाएँ
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                min={100}
                                value={draft.basePrice}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...draft,
                                      basePrice: Number(e.target.value) || 0,
                                    },
                                  }))
                                }
                                className="w-20 px-2 py-1 text-xs tabular-nums border border-[#D6D3CD] rounded bg-white"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                min={15}
                                value={draft.pricePerSqFt}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...draft,
                                      pricePerSqFt: Number(e.target.value) || 0,
                                    },
                                  }))
                                }
                                className="w-16 px-2 py-1 text-xs tabular-nums border border-[#D6D3CD] rounded bg-white"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                min={0}
                                value={draft.stock}
                                onChange={(e) =>
                                  setProductDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      ...draft,
                                      stock: Number(e.target.value) || 0,
                                    },
                                  }))
                                }
                                className="w-16 px-2 py-1 text-xs tabular-nums border border-[#D6D3CD] rounded bg-white"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <button
                                type="button"
                                onClick={() => void onUpdateProduct(p.id, { active: !p.active })}
                                className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer ${
                                  p.active
                                    ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                                    : 'bg-[#F4F4F5] text-[#71717A] border border-[#E4E4E7]'
                                }`}
                              >
                                {p.active ? 'चालू' : 'बंद'}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isRowSaving}
                                  onClick={() => void handleSaveProductRow(p)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-medium cursor-pointer ${
                                    isDirty
                                      ? 'bg-[#115E59] text-white hover:bg-[#0F4C47]'
                                      : 'bg-[#F3F2EE] text-[#18181B] border border-[#D6D3CD] hover:border-[#115E59]'
                                  }`}
                                >
                                  <Save className="w-3 h-3" />
                                  <span>{isRowSaving ? 'सेव...' : 'सेव करें'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isRowSaving}
                                  onClick={() => void onDeleteProduct(p.id)}
                                  aria-label={`${p.name} हटाएँ`}
                                  className="p-1.5 text-[#71717A] hover:text-[#DC2626] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ORDERS + ACTUAL MEASUREMENT UPDATE + WHATSAPP NOTIFY */}
          {tab === 'orders' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-[#18181B]">
                  ग्राहक ऑर्डर ({filteredOrders.length})
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {(['सभी', ...ORDER_STATUSES] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-lg border cursor-pointer ${
                        orderFilter === st
                          ? 'bg-[#18181B] text-white border-[#18181B]'
                          : 'bg-white text-[#52525B] border-[#E5E3DD]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                {filteredOrders.map((ord) => {
                  const mEdit = measureEdits[ord.id] || { w: 60, h: 84 };
                  return (
                    <div
                      key={ord.id}
                      className="bg-white border border-[#E5E3DD] rounded-2xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-xs font-mono text-[#71717A]">
                            {ord.id} · {ord.createdAt}
                          </p>
                          <h3 className="text-base font-semibold text-[#18181B] mt-0.5">
                            {ord.customerName} · {ord.phone}
                          </h3>
                          <p className="text-xs text-[#52525B]">
                            {ord.address}, {ord.pincode} ({ord.paymentMethod} · {ord.paymentPlan})
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-base font-semibold text-[#115E59] tabular-nums">
                            {formatINR(ord.total)}
                          </span>
                          <select
                            value={ord.status}
                            onChange={(e) =>
                              onUpdateOrderStatus(ord.id, e.target.value as OrderStatus)
                            }
                            className="px-3 py-1.5 text-xs font-medium bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                          <a
                            href={buildOrderWhatsAppUrl(settings, ord)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#18181B] bg-[#F3F2EE] border border-[#D6D3CD] rounded-lg"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-[#15803D]" />
                            <span>दुकान रसीद</span>
                          </a>
                          <a
                            href={buildCustomerStatusWhatsAppUrl(ord, ord.status, settings.storeName)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>ग्राहक को WhatsApp सूचना</span>
                          </a>
                        </div>
                      </div>

                      <div className="border-t border-[#F0EEE9] pt-3 space-y-1">
                        {ord.items.map((it) => (
                          <div key={it.id} className="flex justify-between text-xs text-[#52525B]">
                            <span>
                              {it.name} × {it.quantity} ({it.sizeLabel})
                            </span>
                            <span className="tabular-nums font-medium text-[#18181B]">
                              {formatINR(it.unitPrice * it.quantity)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Actual Measurement Recalculation Box */}
                      <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-[#18181B]">
                          घर पर नाप लेने के बाद असली साइज़ व दाम अपडेट करें (इंच):
                        </span>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            value={mEdit.w}
                            onChange={(e) =>
                              setMeasureEdits((prev) => ({
                                ...prev,
                                [ord.id]: { ...mEdit, w: Number(e.target.value) || 0 },
                              }))
                            }
                            className="w-16 px-2 py-1 tabular-nums bg-white border border-[#D6D3CD] rounded"
                            aria-label="असली चौड़ाई इंच"
                          />
                          <span>×</span>
                          <input
                            type="number"
                            value={mEdit.h}
                            onChange={(e) =>
                              setMeasureEdits((prev) => ({
                                ...prev,
                                [ord.id]: { ...mEdit, h: Number(e.target.value) || 0 },
                              }))
                            }
                            className="w-16 px-2 py-1 tabular-nums bg-white border border-[#D6D3CD] rounded"
                            aria-label="असली ऊँचाई इंच"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              onRecalculateOrderMeasurement(ord.id, mEdit.w, mEdit.h)
                            }
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#115E59] rounded-lg cursor-pointer"
                          >
                            दाम फिर निकालें
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 4: BOOKINGS */}
          {tab === 'bookings' && (
            <div className="bg-white border border-[#E5E3DD] rounded-2xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E5E3DD]">
                <h2 className="text-base font-semibold text-[#18181B]">
                  नाप व इंस्टॉलेशन बुकिंग ({bookings.length})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F7] border-b border-[#E5E3DD] text-[#52525B]">
                      <th className="py-3 px-4 font-medium">ID / प्रकार</th>
                      <th className="py-3 px-4 font-medium">ग्राहक व पता</th>
                      <th className="py-3 px-4 font-medium">तारीख़ व समय</th>
                      <th className="py-3 px-4 font-medium">रेटिंग / विवरण</th>
                      <th className="py-3 px-4 font-medium">स्थिति</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EEE9]">
                    {bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-[#FAF9F7]">
                        <td className="py-3.5 px-4">
                          <span className="font-mono font-medium block">{b.id}</span>
                          <span className="text-[#115E59] font-medium">{b.type}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium">
                            {b.customerName} ({b.phone})
                          </p>
                          <p className="text-[#52525B]">{b.address}</p>
                        </td>
                        <td className="py-3.5 px-4 tabular-nums">
                          <p className="font-medium">{b.date}</p>
                          <p className="text-[#52525B]">{b.timeSlot}</p>
                        </td>
                        <td className="py-3.5 px-4 text-[#52525B]">
                          <p>{b.windowsCount} खिड़कियाँ</p>
                          {b.rating && <p className="text-[#B45309]">★ {b.rating}/5 — {b.review}</p>}
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={b.status}
                            onChange={(e) =>
                              onUpdateBookingStatus(b.id, e.target.value as BookingStatus)
                            }
                            className="px-2.5 py-1.5 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                          >
                            {BOOKING_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: OFFERS, COUPONS & ADD-ONS PRICING */}
          {tab === 'offers' && (
            <div className="space-y-6">
              {/* Offer Banner & Addons Pricing */}
              <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-5">
                <h2 className="text-base font-semibold text-[#18181B]">
                  ऑफ़र बैनर और अतिरिक्त विकल्पों के दाम
                </h2>

                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    होम स्क्रीन ऑफ़र बैनर टेक्स्ट
                  </label>
                  <input
                    type="text"
                    value={draftSettings.offerBannerText}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, offerBannerText: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#18181B]">लाइनिंग दाम (₹ प्रति sq.ft)</p>
                    {(Object.keys(draftSettings.addonsPricing.liningPerSqFt) as LiningOption[]).map(
                      (k) => (
                        <div key={k} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#52525B]">{k}</span>
                          <input
                            type="number"
                            min={0}
                            value={draftSettings.addonsPricing.liningPerSqFt[k]}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                addonsPricing: {
                                  ...draftSettings.addonsPricing,
                                  liningPerSqFt: {
                                    ...draftSettings.addonsPricing.liningPerSqFt,
                                    [k]: Number(e.target.value) || 0,
                                  },
                                },
                              })
                            }
                            className="w-20 px-2 py-1 tabular-nums border border-[#D6D3CD] rounded"
                          />
                        </div>
                      )
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#18181B]">रॉड दाम (₹ प्रति सेट)</p>
                    {(Object.keys(draftSettings.addonsPricing.rodFlat) as RodOption[]).map((k) => (
                      <div key={k} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#52525B]">{k}</span>
                        <input
                          type="number"
                          min={0}
                          value={draftSettings.addonsPricing.rodFlat[k]}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              addonsPricing: {
                                ...draftSettings.addonsPricing,
                                rodFlat: {
                                  ...draftSettings.addonsPricing.rodFlat,
                                  [k]: Number(e.target.value) || 0,
                                },
                              },
                            })
                          }
                          className="w-20 px-2 py-1 tabular-nums border border-[#D6D3CD] rounded"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#18181B]">रिंग/प्लीट स्टाइल (₹ प्रति पैनल)</p>
                    {(Object.keys(draftSettings.addonsPricing.stylePerPanel) as CurtainStyle[]).map(
                      (k) => (
                        <div key={k} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#52525B] truncate">{k}</span>
                          <input
                            type="number"
                            min={0}
                            value={draftSettings.addonsPricing.stylePerPanel[k]}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                addonsPricing: {
                                  ...draftSettings.addonsPricing,
                                  stylePerPanel: {
                                    ...draftSettings.addonsPricing.stylePerPanel,
                                    [k]: Number(e.target.value) || 0,
                                  },
                                },
                              })
                            }
                            className="w-20 px-2 py-1 tabular-nums border border-[#D6D3CD] rounded"
                          />
                        </div>
                      )
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#18181B]">चुन्नट अतिरिक्त (₹ प्रति पैनल)</p>
                    {(
                      Object.keys(
                        draftSettings.addonsPricing.pleatsExtraPerPanel
                      ) as FullnessOption[]
                    ).map((k) => (
                      <div key={k} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#52525B]">{k}</span>
                        <input
                          type="number"
                          min={0}
                          value={draftSettings.addonsPricing.pleatsExtraPerPanel[k]}
                          onChange={(e) =>
                            setDraftSettings({
                              ...draftSettings,
                              addonsPricing: {
                                ...draftSettings.addonsPricing,
                                pleatsExtraPerPanel: {
                                  ...draftSettings.addonsPricing.pleatsExtraPerPanel,
                                  [k]: Number(e.target.value) || 0,
                                },
                              },
                            })
                          }
                          className="w-20 px-2 py-1 tabular-nums border border-[#D6D3CD] rounded"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onSaveSettings(draftSettings)}
                    className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium text-white bg-[#115E59] rounded-lg cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>विकल्प दाम सेव करें</span>
                  </button>
                </div>
              </div>

              {/* Coupon Creator */}
              <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 space-y-4">
                <h3 className="text-sm font-semibold text-[#18181B]">
                  कूपन कोड बनाएँ (छूट, अंतिम तारीख़ व अधिकतम उपयोग सीमा सहित)
                </h3>
                <form onSubmit={handleAddCoupon} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-[#71717A] mb-1">कोड *</label>
                    <input
                      type="text"
                      required
                      value={newCouponCode}
                      onChange={(e) => setNewCouponCode(e.target.value)}
                      placeholder="BANA15"
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg uppercase"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] text-[#71717A] mb-1">ऑफ़र शीर्षक</label>
                    <input
                      type="text"
                      value={newCouponTitle}
                      onChange={(e) => setNewCouponTitle(e.target.value)}
                      placeholder="त्योहार विशेष 15% छूट"
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71717A] mb-1">छूट प्रकार</label>
                    <select
                      value={newCouponType}
                      onChange={(e) => setNewCouponType(e.target.value as 'percent' | 'flat')}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                    >
                      <option value="percent">% छूट</option>
                      <option value="flat">₹ सीधी छूट</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71717A] mb-1">छूट मान (%/₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={newCouponValue}
                      onChange={(e) => setNewCouponValue(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 text-xs tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71717A] mb-1">न्यूनतम ऑर्डर (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={newCouponMin}
                      onChange={(e) => setNewCouponMin(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 text-xs tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#71717A] mb-1">अंतिम तारीख़ (वैकल्पिक)</label>
                    <input
                      type="date"
                      value={newCouponExpiry}
                      onChange={(e) => setNewCouponExpiry(e.target.value)}
                      className="w-full px-3 py-2 text-xs tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label className="block text-[11px] text-[#71717A] mb-1">अधिकतम उपयोग</label>
                      <input
                        type="number"
                        min={1}
                        value={newCouponMaxUses}
                        onChange={(e) => setNewCouponMaxUses(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 text-xs tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-medium text-white bg-[#115E59] rounded-lg cursor-pointer shrink-0"
                    >
                      जोड़ें
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-[#F0EEE9]">
                  {draftSettings.coupons.map((cp) => (
                    <div key={cp.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-[#18181B]">{cp.code}</span>
                        <span className="text-[#52525B] ml-2">
                          {cp.title} · न्यूनतम {formatINR(cp.minOrder)}
                          {cp.expiresAt ? ` · वैध: ${cp.expiresAt} तक` : ''}
                          {cp.maxUses ? ` · सीमा: ${cp.usedCount ?? 0}/${cp.maxUses}` : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const updated = {
                            ...draftSettings,
                            coupons: draftSettings.coupons.filter((c) => c.id !== cp.id),
                          };
                          setDraftSettings(updated);
                          onSaveSettings(updated);
                        }}
                        className="text-[#71717A] hover:text-[#DC2626] cursor-pointer"
                      >
                        हटाएँ
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: CONTACT, SHOP ADDRESS & DELIVERY */}
          {tab === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveSettings(draftSettings);
              }}
              className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-5"
            >
              <h2 className="text-lg font-semibold text-[#18181B]">
                संपर्क नंबर, दुकान का पता व डिलीवरी शुल्क
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    स्टूडियो का नाम
                  </label>
                  <input
                    type="text"
                    value={draftSettings.storeName}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, storeName: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    ईमेल (बाद में भरें या बदलें)
                  </label>
                  <input
                    type="email"
                    value={draftSettings.email}
                    placeholder="उदाहरण: banadesigningstudio@gmail.com"
                    onChange={(e) => setDraftSettings({ ...draftSettings, email: e.target.value })}
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    पर्दे व ऑर्डर संपर्क नाम (भींवाराम बाना)
                  </label>
                  <input
                    type="text"
                    value={draftSettings.supportContactName}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, supportContactName: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    पर्दे बनवाने व ऑर्डर कॉल नंबर
                  </label>
                  <input
                    type="text"
                    value={draftSettings.supportPhone}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, supportPhone: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    व्हाट्सएप ऑर्डर नंबर
                  </label>
                  <input
                    type="text"
                    value={draftSettings.whatsappPhone}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, whatsappPhone: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    फ़िटिंग व इंस्टॉलेशन नाम (प्रहलाद गुर्जर)
                  </label>
                  <input
                    type="text"
                    value={draftSettings.installationContactName}
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        installationContactName: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    फ़िटिंग व इंस्टॉलेशन नंबर
                  </label>
                  <input
                    type="text"
                    value={draftSettings.installationPhone}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, installationPhone: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm tabular-nums bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    दुकान का पता
                  </label>
                  <input
                    type="text"
                    value={draftSettings.shopAddress}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, shopAddress: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#18181B] mb-1">
                  कस्टम सिले पर्दों की वापसी नीति (मुख्य सारांश)
                </label>
                <textarea
                  rows={2}
                  value={draftSettings.customReturnPolicy}
                  onChange={(e) =>
                    setDraftSettings({ ...draftSettings, customReturnPolicy: e.target.value })
                  }
                  className="w-full px-3.5 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    विस्तृत रिटर्न व रिफ़ंड नीति — अपने नियम यहाँ लिखें (रिटर्न व नीतियाँ पेज पर दिखेगा)
                  </label>
                  <textarea
                    rows={3}
                    value={draftSettings.customReturnPolicyNotes || ''}
                    placeholder="अपनी रिटर्न, बदलाव व रिफ़ंड से जुड़ी विस्तृत शर्तें यहाँ लिख सकते हैं..."
                    onChange={(e) =>
                      setDraftSettings({
                        ...draftSettings,
                        customReturnPolicyNotes: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#18181B] mb-1">
                    हमारे बारे में (About Us विवरण)
                  </label>
                  <textarea
                    rows={3}
                    value={draftSettings.aboutUsText || ''}
                    onChange={(e) =>
                      setDraftSettings({ ...draftSettings, aboutUsText: e.target.value })
                    }
                    className="w-full px-3.5 py-2 text-xs bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                  />
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#E5E3DD]">
                <p className="text-xs font-semibold text-[#18181B]">
                  डिलीवरी ज़ोन (केवल राजसमंद व काँकरोली)
                </p>
                <div className="space-y-2">
                  {draftSettings.deliveryZones.map((zone, idx) => (
                    <div
                      key={zone.id}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-2.5 text-xs"
                    >
                      <input
                        type="text"
                        value={zone.name}
                        onChange={(e) => {
                          const updated = [...draftSettings.deliveryZones];
                          updated[idx] = { ...zone, name: e.target.value };
                          setDraftSettings({ ...draftSettings, deliveryZones: updated });
                        }}
                        className="sm:col-span-5 px-2.5 py-1.5 bg-white border border-[#D6D3CD] rounded-lg"
                      />
                      <div className="sm:col-span-2 flex items-center gap-1">
                        <span className="text-[#71717A]">शुल्क ₹</span>
                        <input
                          type="number"
                          min={0}
                          value={zone.fee}
                          onChange={(e) => {
                            const updated = [...draftSettings.deliveryZones];
                            updated[idx] = { ...zone, fee: Number(e.target.value) || 0 };
                            setDraftSettings({ ...draftSettings, deliveryZones: updated });
                          }}
                          className="w-full px-2 py-1.5 tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                        />
                      </div>
                      <div className="sm:col-span-3 flex items-center gap-1">
                        <span className="text-[#71717A]">फ़्री &gt;₹</span>
                        <input
                          type="number"
                          min={0}
                          value={zone.freeAbove}
                          onChange={(e) => {
                            const updated = [...draftSettings.deliveryZones];
                            updated[idx] = { ...zone, freeAbove: Number(e.target.value) || 0 };
                            setDraftSettings({ ...draftSettings, deliveryZones: updated });
                          }}
                          className="w-full px-2 py-1.5 tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                        />
                      </div>
                      <input
                        type="text"
                        value={zone.etaDays}
                        onChange={(e) => {
                          const updated = [...draftSettings.deliveryZones];
                          updated[idx] = { ...zone, etaDays: e.target.value };
                          setDraftSettings({ ...draftSettings, deliveryZones: updated });
                        }}
                        className="sm:col-span-2 px-2 py-1.5 bg-white border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>सेटिंग्स सेव करें</span>
                </button>
              </div>
            </form>
          )}

          {tab === 'settings' && (
            <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-[#18181B] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#115E59]" />
                  <span>एडमिन पासवर्ड व मालिक रिकवरी सुरक्षा</span>
                </h2>
                <p className="text-xs text-[#52525B] mt-1">
                  केवल अधिकृत मालिक ही ईमेल OTP या मास्टर रिकवरी कुंजी के ज़रिए पासवर्ड रीसेट कर सकते हैं। पासवर्ड बदलने या रीसेट होने पर सभी पुराने सेशन तुरंत समाप्त हो जाते हैं।
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3">
                  <p className="text-[#71717A]">मालिक रिकवरी ईमेल</p>
                  <p className="font-medium text-[#18181B] mt-0.5">
                    {maskedRecoveryEmail || 'अभी सेट नहीं'}
                  </p>
                </div>
                <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3">
                  <p className="text-[#71717A]">मास्टर रिकवरी कुंजी</p>
                  <p className="font-medium text-[#18181B] mt-0.5">
                    {hasRecoveryKey ? 'सक्रिय व सुरक्षित (Hashed)' : 'अभी बनी नहीं'}
                  </p>
                </div>
                <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-3">
                  <p className="text-[#71717A]">ईमेल OTP सेवा</p>
                  <p className="font-medium text-[#18181B] mt-0.5">
                    {emailOtpConfigured
                      ? `सक्रिय (${emailProvider || 'Email'})`
                      : 'कुंजी आधारित (Gmail SMTP / Resend वैकल्पिक)'}
                  </p>
                </div>
              </div>

              {/* Owner Email OTP Test Diagnostic */}
              <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#18181B]">
                      ईमेल OTP डिलीवरी परीक्षण (Gmail SMTP / Resend)
                    </p>
                    <p className="text-[11px] text-[#52525B]">
                      जाँचें कि {maskedRecoveryEmail || 'मालिक ईमेल'} पर OTP ईमेल सही पहुँच रहे हैं या नहीं। सीधे Gmail के लिए Secrets में <code>GMAIL_USER</code> व <code>GMAIL_APP_PASSWORD</code> सबसे विश्वसनीय हैं।
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={testEmailSubmitting}
                    onClick={handleTestEmailDelivery}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg cursor-pointer shrink-0"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{testEmailSubmitting ? 'भेज रहा है...' : 'टेस्ट ईमेल भेजें'}</span>
                  </button>
                </div>
                {testEmailMessage && (
                  <p className="text-xs text-[#15803D] font-medium">{testEmailMessage}</p>
                )}
                {testEmailError && (
                  <p className="text-xs text-[#DC2626] font-medium leading-relaxed">{testEmailError}</p>
                )}
              </div>

              {/* Owner Recovery Email & Master Recovery Key */}
              <div className="pt-4 border-t border-[#E5E3DD] space-y-3">
                <h3 className="text-sm font-semibold text-[#18181B]">
                  रिकवरी ईमेल व मास्टर रिकवरी कुंजी अपडेट करें
                </h3>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="email"
                    value={secRecoveryEmail}
                    onChange={(e) => setSecRecoveryEmail(e.target.value)}
                    placeholder={maskedRecoveryEmail || 'sudhirbana806@gmail.com'}
                    className="flex-1 px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                  />
                  <button
                    type="button"
                    disabled={secSubmitting}
                    onClick={() => handleUpdateRecoverySettings(false)}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    रिकवरी ईमेल सेव करें
                  </button>
                  <button
                    type="button"
                    disabled={secSubmitting}
                    onClick={() => handleUpdateRecoverySettings(true)}
                    className="px-4 py-2 text-xs font-medium text-[#18181B] bg-[#F3F2EE] hover:bg-[#E5E3DD] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    नई रिकवरी कुंजी बनाएँ
                  </button>
                </div>
                {secMessage && <p className="text-xs text-[#15803D] font-medium">{secMessage}</p>}
                {secError && <p className="text-xs text-[#DC2626] font-medium">{secError}</p>}
              </div>

              {/* Direct Password Change for Authenticated Owner */}
              <form
                onSubmit={handleChangePassword}
                className="pt-4 border-t border-[#E5E3DD] space-y-3"
              >
                <h3 className="text-sm font-semibold text-[#18181B]">
                  एडमिन पासवर्ड बदलें (अन्य सभी सेशन समाप्त होंगे)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="password"
                    required
                    value={chgCurrentPassword}
                    onChange={(e) => setChgCurrentPassword(e.target.value)}
                    placeholder="मौजूदा पासवर्ड"
                    className="px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={chgNewPassword}
                    onChange={(e) => setChgNewPassword(e.target.value)}
                    placeholder="नया पासवर्ड (6+ अक्षर)"
                    className="px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={chgConfirmPassword}
                    onChange={(e) => setChgConfirmPassword(e.target.value)}
                    placeholder="नया पासवर्ड दोबारा लिखें"
                    className="px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                  />
                </div>
                {chgMessage && <p className="text-xs text-[#15803D] font-medium">{chgMessage}</p>}
                {chgError && <p className="text-xs text-[#DC2626] font-medium">{chgError}</p>}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={chgSubmitting}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#27272A] disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{chgSubmitting ? 'अपडेट हो रहा है...' : 'पासवर्ड बदलें'}</span>
                  </button>
                </div>
              </form>

              {/* Direct Passcode Set (when signed in via Google or active Admin session) */}
              <form
                onSubmit={handleSetPasscodeDirect}
                className="pt-4 border-t border-[#E5E3DD] space-y-3"
              >
                <h3 className="text-sm font-semibold text-[#18181B]">
                  सीधे नया वैकल्पिक पासवर्ड सेट करें (पुराने पासवर्ड के बिना)
                </h3>
                <p className="text-xs text-[#52525B]">
                  यदि आप पहले से Google ({STUDIO_CONTACTS.masterAdminEmail}) या सक्रिय एडमिन सत्र से लॉगिन हैं, तो बिना पुराना पासवर्ड डाले यहाँ नया बैकअप पासवर्ड सेट कर सकते हैं।
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="password"
                    minLength={6}
                    required
                    value={directPasscode}
                    onChange={(e) => setDirectPasscode(e.target.value)}
                    placeholder="नया सरल एडमिन पासवर्ड (6+ अक्षर)"
                    className="flex-1 px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
                  />
                  <button
                    type="submit"
                    disabled={directPassSaving}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-lg cursor-pointer shrink-0"
                  >
                    {directPassSaving ? 'सेव हो रहा है...' : 'पासवर्ड सेव करें'}
                  </button>
                </div>
                {directPassMessage && (
                  <p className="text-xs text-[#15803D] font-medium">{directPassMessage}</p>
                )}
                {directPassError && (
                  <p className="text-xs text-[#DC2626] font-medium">{directPassError}</p>
                )}
              </form>
            </div>
          )}

          {/* TAB 7: ANDROID APP & APK DOWNLOAD SYSTEM */}
          {tab === 'android' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold text-[#18181B]">
                      Android App व APK डाउनलोड सिस्टम
                    </h2>
                    <p className="text-xs text-[#52525B] mt-1">
                      यह ऐप पहले से Installable Android PWA के रूप में तैयार है। आप यहाँ से अपनी साइन की हुई `.apk` फ़ाइल अपलोड कर सकते हैं या बाहरी `.apk` डाउनलोड लिंक जोड़ सकते हैं।
                    </p>
                  </div>
                </div>

                {/* Upload APK directly to Express Server */}
                <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#18181B]">
                      सर्वर पर APK फ़ाइल होस्ट करें (`/api/apk/download`)
                    </p>
                    {apkServerState.available && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          सक्रिय: {apkServerState.fileName} (
                          {(apkServerState.sizeBytes / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{apkUploading ? 'अपलोड हो रहा है...' : '.apk फ़ाइल अपलोड करें'}</span>
                      <input
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        onChange={handleApkFileUpload}
                        disabled={apkUploading}
                        className="sr-only"
                      />
                    </label>

                    {apkServerState.available && (
                      <>
                        <a
                          href="/api/apk/download"
                          download={apkServerState.fileName}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded-lg"
                        >
                          <Download className="w-4 h-4 text-[#115E59]" />
                          <span>टेस्ट डाउनलोड</span>
                        </a>
                        <button
                          type="button"
                          onClick={handleRemoveServerApk}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>हटाएँ</span>
                        </button>
                      </>
                    )}
                  </div>

                  {apkUploadMessage && (
                    <p className="text-xs text-[#15803D] font-medium">{apkUploadMessage}</p>
                  )}
                  {apkUploadError && (
                    <p className="text-xs text-[#DC2626] font-medium">{apkUploadError}</p>
                  )}
                </div>

                {/* External APK Link + Version Settings */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveSettings(draftSettings);
                  }}
                  className="space-y-4 pt-2 border-t border-[#E5E3DD]"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#18181B] mb-1">
                        ऐप वर्ज़न (App Version)
                      </label>
                      <input
                        type="text"
                        value={draftSettings.apkVersion || 'v1.0.0'}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, apkVersion: e.target.value })
                        }
                        placeholder="v1.0.0"
                        className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-[#18181B] mb-1">
                        बाहरी APK डाउनलोड लिंक (Google Drive / GitHub Release — वैकल्पिक)
                      </label>
                      <input
                        type="url"
                        value={draftSettings.apkDownloadUrl || ''}
                        onChange={(e) =>
                          setDraftSettings({ ...draftSettings, apkDownloadUrl: e.target.value })
                        }
                        placeholder="https://example.com/BANA-Designing-Studio.apk"
                        className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#18181B] mb-1">
                      ऐप डाउनलोड कार्ड विवरण (Release Notes)
                    </label>
                    <input
                      type="text"
                      value={draftSettings.apkReleaseNotes || ''}
                      onChange={(e) =>
                        setDraftSettings({ ...draftSettings, apkReleaseNotes: e.target.value })
                      }
                      className="w-full px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>APK सेटिंग्स सेव करें</span>
                    </button>
                  </div>
                </form>

                {/* 1-Click Cloud APK Packaging (PWABuilder) + Bubblewrap CLI */}
                <div className="bg-[#F3F2EE] border border-[#E5E3DD] rounded-xl p-5 space-y-3 text-xs text-[#52525B]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#18181B]">
                      बिना कोडिंग असली साइन किया `.apk` बनाएँ (PWABuilder / Bubblewrap)
                    </p>
                    <span className="text-[11px] font-medium text-[#15803D]">
                      Web Manifest, 512px Icons व Service Worker तैयार ✓
                    </span>
                  </div>
                  <p className="leading-relaxed">
                    अपने लाइव ऐप (Shared App URL) से सीधे Android मोबाइल में इंस्टॉल होने वाली `.apk` फ़ाइल बनाने के लिए नीचे दिए बटन से PWABuilder पर जाएँ, Android → Store Package / APK डाउनलोड करें और ऊपर अपलोड कर दें:
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <a
                      href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(
                        typeof window !== 'undefined' ? window.location.origin : ''
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>PWABuilder से 1-क्लिक APK बनाएँ →</span>
                    </a>
                    <a
                      href="/api/android-twa-manifest"
                      download="twa-manifest.json"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] hover:border-[#115E59] rounded-lg"
                    >
                      <Download className="w-3.5 h-3.5 text-[#115E59]" />
                      <span>twa-manifest.json डाउनलोड करें</span>
                    </a>
                    <a
                      href="/manifest.webmanifest"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[#115E59] hover:underline"
                    >
                      लाइव Web Manifest देखें →
                    </a>
                  </div>
                  <pre className="bg-[#18181B] text-[#FAF9F7] rounded-lg p-3 overflow-x-auto font-mono text-[11px] leading-relaxed">
{`npm i -g @bubblewrap/cli
bubblewrap init --manifest ${typeof window !== 'undefined' ? window.location.origin : 'https://your-app-url'}/manifest.webmanifest
bubblewrap build`}
                  </pre>
                </div>

                {/* Android Digital Asset Links Config (/.well-known/assetlinks.json) for full-screen original APK */}
                <form
                  onSubmit={handleSaveTwaConfig}
                  className="bg-white border border-[#E5E3DD] rounded-xl p-5 space-y-3"
                >
                  <p className="text-sm font-semibold text-[#18181B]">
                    Android APK फ़ुल-स्क्रीन सत्यापन (`.well-known/assetlinks.json`)
                  </p>
                  <p className="text-xs text-[#52525B]">
                    PWABuilder / Android Studio से `.apk` बनाते समय मिला SHA-256 Fingerprint यहाँ सेव करें ताकि APK बिना ब्राउज़र एड्रेस बार के ओरिजिनल ऐप जैसा खुले।
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#18181B] mb-1">
                        Android Package Name
                      </label>
                      <input
                        type="text"
                        value={twaPackageId}
                        onChange={(e) => setTwaPackageId(e.target.value)}
                        placeholder="com.banadesigningstudio.app"
                        className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#18181B] mb-1">
                        SHA-256 Signing Certificate Fingerprint
                      </label>
                      <input
                        type="text"
                        value={twaSha256}
                        onChange={(e) => setTwaSha256(e.target.value)}
                        placeholder="AA:BB:CC:DD:..."
                        className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg"
                      />
                    </div>
                  </div>
                  {twaMessage && <p className="text-xs text-[#15803D] font-medium">{twaMessage}</p>}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={twaSaving}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-lg cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{twaSaving ? 'सेव हो रहा है...' : 'AssetLinks सेव करें'}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
