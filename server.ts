import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const STUDIO_CONTACTS = {
  studioName: 'बाना डिज़ाइनिंग स्टूडियो (BANA Designing Studio)',
  tagline: 'पर्दे, ब्लाइंड्स और फ़िटिंग — राजसमंद',
  address: 'पचास फीट रोड, काँकरोली, राजसमंद',
  masterAdminEmail: 'sudhirbana806@gmail.com',
  ordersAndCurtains: {
    name: 'भींवाराम बाना',
    phone: '919828608144',
    whatsapp: '919828608144',
  },
  measurementAndFitting: {
    name: 'प्रहलाद गुज्जर',
    phone: '919166013024',
    whatsapp: '919166013024',
  },
} as const;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const AUTH_STORE_DIR = path.resolve(__dirname, 'data');
const AUTH_STORE_PATH = path.resolve(AUTH_STORE_DIR, 'admin-auth.json');
const SESSION_SECRET_PATH = path.resolve(AUTH_STORE_DIR, '.session-secret');
const TWA_CONFIG_PATH = path.resolve(AUTH_STORE_DIR, 'android-twa.json');
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

function getOrCreateSessionSecret(): string {
  const fromEnv = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  try {
    if (fs.existsSync(SESSION_SECRET_PATH)) {
      const existing = fs.readFileSync(SESSION_SECRET_PATH, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    if (!fs.existsSync(AUTH_STORE_DIR)) {
      fs.mkdirSync(AUTH_STORE_DIR, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_PATH, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = getOrCreateSessionSecret();

function getFirebaseProjectId(): string {
  try {
    if (fs.existsSync(FIREBASE_CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf8')) as {
        projectId?: string;
      };
      if (cfg.projectId) return cfg.projectId;
    }
  } catch {
    // ignore
  }
  return process.env.FIREBASE_PROJECT_ID || '';
}

function normalizeEnvSecret(value: string | undefined): string {
  if (!value) return '';
  return value.trim().replace(/^["']|["']$/g, '').trim();
}

const envRecoveryEmailRaw = normalizeEnvSecret(process.env.ADMIN_RECOVERY_EMAIL).toLowerCase();
const DEFAULT_MASTER_ADMIN_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(envRecoveryEmailRaw)
  ? envRecoveryEmailRaw
  : STUDIO_CONTACTS.masterAdminEmail.toLowerCase();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface AdminAuthRecord {
  salt: string;
  hash: string;
  tokenVersion: number;
  ownerPasswordResetAt?: string;
  recoveryEmail?: string;
  recoveryKeySalt?: string;
  recoveryKeyHash?: string;
  otpSalt?: string;
  otpHash?: string;
  otpTargetEmail?: string;
  otpSentAt?: number;
  otpExpiresAt?: number;
  otpAttempts?: number;
  recoveryLockUntil?: number;
  loginFailedAttempts?: number;
  loginLockUntil?: number;
  resetTokenHash?: string;
  resetTokenExpiresAt?: number;
  createdAt: string;
  updatedAt?: string;
}

const memLoginThrottle = {
  failedAttempts: 0,
  lockUntil: 0,
};

function readStoredAdminAuth(): AdminAuthRecord | null {
  try {
    if (!fs.existsSync(AUTH_STORE_PATH)) return null;
    const raw = fs.readFileSync(AUTH_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as AdminAuthRecord;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return {
        ...parsed,
        tokenVersion: typeof parsed.tokenVersion === 'number' ? parsed.tokenVersion : 1,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredAdminAuth(record: AdminAuthRecord): void {
  if (!fs.existsSync(AUTH_STORE_DIR)) {
    fs.mkdirSync(AUTH_STORE_DIR, { recursive: true });
  }
  fs.writeFileSync(AUTH_STORE_PATH, JSON.stringify(record, null, 2), { mode: 0o600 });
}

function getEffectiveTokenVersion(): number {
  return readStoredAdminAuth()?.tokenVersion ?? 1;
}

function createSignedToken(tokenVersion = getEffectiveTokenVersion()): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      tv: tokenVersion,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedToken(token: string | undefined): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      tv?: number;
      exp?: number;
    };
    const currentTv = getEffectiveTokenVersion();
    return (
      data.role === 'admin' &&
      typeof data.exp === 'number' &&
      data.exp > Date.now() &&
      typeof data.tv === 'number' &&
      data.tv === currentTv
    );
  } catch {
    return false;
  }
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function fetchFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts.expiresAt > Date.now() && Object.keys(cachedGoogleCerts.certs).length > 0) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to load Google public certificates');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + ttlMs };
  return certs;
}

async function verifyFirebaseMasterAdminIdToken(
  idToken: string | undefined
): Promise<{ valid: boolean; email?: string; uid?: string }> {
  if (!idToken || idToken.split('.').length !== 3) return { valid: false };
  const projectId = getFirebaseProjectId();
  if (!projectId) return { valid: false };
  try {
    const [headerB64, payloadB64, sigB64] = idToken.split('.');
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return { valid: false };
    const certs = await fetchFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return { valid: false };

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigBuf = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, sigBuf)) return { valid: false };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      payload.email_verified !== true ||
      typeof payload.email !== 'string'
    ) {
      return { valid: false };
    }

    const stored = readStoredAdminAuth();
    if (!isAuthorizedMasterEmail(payload.email, stored)) {
      return { valid: false };
    }

    return { valid: true, email: payload.email.toLowerCase(), uid: payload.sub };
  } catch {
    return { valid: false };
  }
}

async function isAuthorizedAdminRequest(req: express.Request): Promise<boolean> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return false;
  if (verifySignedToken(token)) return true;
  const fbCheck = await verifyFirebaseMasterAdminIdToken(token);
  return fbCheck.valid;
}

function normalizePhone10(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : '';
}

function createCustomerToken(phone10: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'customer',
      phone: phone10,
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyCustomerToken(token: string | undefined): { valid: boolean; phone?: string } {
  if (!token || !token.includes('.')) return { valid: false };
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return { valid: false };
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false };
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      phone?: string;
      exp?: number;
    };
    const phone = normalizePhone10(data.phone);
    if (data.role === 'customer' && phone && typeof data.exp === 'number' && data.exp > Date.now()) {
      return { valid: true, phone };
    }
    return { valid: false };
  } catch {
    return { valid: false };
  }
}

async function verifyFirebaseAnyUserIdToken(
  idToken: string | undefined
): Promise<{ valid: boolean; uid?: string; email?: string }> {
  if (!idToken || idToken.split('.').length !== 3) return { valid: false };
  const projectId = getFirebaseProjectId();
  if (!projectId) return { valid: false };
  try {
    const [headerB64, payloadB64, sigB64] = idToken.split('.');
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return { valid: false };
    const certs = await fetchFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return { valid: false };
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    if (!verifier.verify(certPem, Buffer.from(sigB64, 'base64url'))) return { valid: false };
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300
    ) {
      return { valid: false };
    }
    return { valid: true, uid: payload.sub, email: payload.email?.toLowerCase() };
  } catch {
    return { valid: false };
  }
}

async function resolveCustomerIdentity(
  req: express.Request
): Promise<{ authenticated: boolean; key?: string; phone?: string; uid?: string }> {
  const custHeader = String(req.headers['x-customer-token'] || '').trim();
  const authHeader = String(req.headers.authorization || '').trim();
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  for (const candidate of [custHeader, bearerToken]) {
    if (!candidate) continue;
    const cust = verifyCustomerToken(candidate);
    if (cust.valid && cust.phone) {
      return { authenticated: true, key: `ph:${cust.phone}`, phone: cust.phone };
    }
  }

  if (bearerToken) {
    const fb = await verifyFirebaseAnyUserIdToken(bearerToken);
    if (fb.valid && fb.uid) {
      return { authenticated: true, key: `uid:${fb.uid}`, uid: fb.uid };
    }
  }

  return { authenticated: false };
}

interface StoredProductReview {
  id: string;
  productId: string;
  orderId: string;
  ownerKey: string;
  customerName: string;
  rating: number;
  comment: string;
  photoUrl?: string;
  createdAt: string;
  verifiedBuyer: boolean;
}

interface StoredOrderItem {
  id?: string;
  productId: string;
  name: string;
  fabric: string;
  colorName: string;
  colorHex: string;
  style: string;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
  imageUrl?: string;
  isCustom: boolean;
}

interface StoredOrder {
  id: string;
  userId?: string;
  ownerKey?: string;
  createdAt: string;
  customerName: string;
  phone: string;
  email?: string;
  address: string;
  city?: string;
  pincode: string;
  deliveryZoneId: string;
  deliveryZoneName: string;
  deliveryFee: number;
  paymentMethod: string;
  paymentPlan: string;
  paidNow: number;
  balanceOnDelivery: number;
  couponCode?: string;
  discountAmount: number;
  measurementRequested?: boolean;
  preferredVisitDate?: string;
  items: StoredOrderItem[];
  subtotal: number;
  total: number;
  status: string;
  statusHistory: Array<{ status: string; timestamp: string; note: string }>;
  rating?: number;
  review?: string;
}

interface StoredBooking {
  id: string;
  userId?: string;
  ownerKey?: string;
  type: string;
  customerName: string;
  phone: string;
  address: string;
  city?: string;
  pincode?: string;
  cityZone: string;
  date: string;
  timeSlot: string;
  windowsCount: number;
  rodRequirement?: string;
  orderId?: string;
  notes?: string;
  rating?: number;
  review?: string;
  status: string;
  createdAt: string;
}

interface StoredCustomerProfile {
  userId: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  pincode?: string;
  updatedAt: string;
}

interface StoreDatabase {
  orders: StoredOrder[];
  bookings: StoredBooking[];
  reviews: StoredProductReview[];
  wishlists: Record<string, string[]>;
  customerProfiles: Record<string, StoredCustomerProfile>;
  couponUses: Record<string, number>;
  products: Record<string, Record<string, unknown>>;
  deletedProductIds: string[];
  storeSettings: Record<string, unknown> | null;
}

const STORE_DB_PATH = path.resolve(AUTH_STORE_DIR, 'store-db.json');

function readStoreDb(): StoreDatabase {
  const empty: StoreDatabase = {
    orders: [],
    bookings: [],
    reviews: [],
    wishlists: {},
    customerProfiles: {},
    couponUses: {},
    products: {},
    deletedProductIds: [],
    storeSettings: null,
  };
  try {
    if (!fs.existsSync(STORE_DB_PATH)) return empty;
    const raw = fs.readFileSync(STORE_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreDatabase>;
    return {
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      wishlists: parsed.wishlists && typeof parsed.wishlists === 'object' ? parsed.wishlists : {},
      customerProfiles:
        parsed.customerProfiles && typeof parsed.customerProfiles === 'object'
          ? parsed.customerProfiles
          : {},
      couponUses:
        parsed.couponUses && typeof parsed.couponUses === 'object' ? parsed.couponUses : {},
      products:
        parsed.products && typeof parsed.products === 'object' ? parsed.products : {},
      deletedProductIds: Array.isArray(parsed.deletedProductIds)
        ? parsed.deletedProductIds.filter((id): id is string => typeof id === 'string')
        : [],
      storeSettings:
        parsed.storeSettings && typeof parsed.storeSettings === 'object'
          ? parsed.storeSettings
          : null,
    };
  } catch {
    return empty;
  }
}

function writeStoreDb(dbData: StoreDatabase): void {
  if (!fs.existsSync(AUTH_STORE_DIR)) {
    fs.mkdirSync(AUTH_STORE_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(dbData, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, STORE_DB_PATH);
}

const RAJSAMAND_PINS = new Set([
  '313324',
  '313326',
  '313301',
  '313325',
  '313333',
  '313322',
  '313329',
  '313334',
  '313342',
  '313321',
]);

function isServiceableRajsamandServer(input: string): boolean {
  const raw = input.trim();
  if (!raw) return false;
  const pinMatch = raw.match(/\b\d{6}\b/);
  if (pinMatch) {
    return RAJSAMAND_PINS.has(pinMatch[0]);
  }
  const lower = raw.toLowerCase();
  return [
    'राजसमंद',
    'काँकरोली',
    'कांकरोली',
    'राजनगर',
    'पचास फीट',
    'rajsamand',
    'kankroli',
    'rajnagar',
    '50 feet',
  ].some((kw) => lower.includes(kw));
}

function isSafeImageSrc(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const clean = val.trim();
  if (!clean) return undefined;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(clean) && clean.length <= 350000) {
    return clean;
  }
  if (clean.startsWith('/src/assets/images/') && !clean.includes('..')) {
    return clean;
  }
  return undefined;
}

interface CustomerOtpEntry {
  salt: string;
  hash: string;
  sentAt: number;
  expiresAt: number;
  attempts: number;
  lockUntil: number;
}
const customerOtpMap = new Map<string, CustomerOtpEntry>();

function timingSafeCompareText(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function hashSecretScrypt(secret: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash };
}

function verifySecretScrypt(secret: string, salt: string, hashHex: string): boolean {
  const candidate = crypto.scryptSync(secret, salt, 64);
  const stored = Buffer.from(hashHex, 'hex');
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
}

function maskEmail(email: string | undefined): string {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (!local || !domain) return '';
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${domain}`;
}

function generateRecoveryKey(): string {
  const part = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BANA-${part()}-${part()}-${part()}`;
}

function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function getAuthorizedMasterEmails(stored?: AdminAuthRecord | null): string[] {
  const candidates = [
    stored?.recoveryEmail,
    normalizeEnvSecret(process.env.ADMIN_RECOVERY_EMAIL),
    STUDIO_CONTACTS.masterAdminEmail,
  ]
    .map((e) => (e || '').trim().toLowerCase())
    .filter((e) => isValidEmailFormat(e));
  return Array.from(new Set(candidates));
}

function getMasterAdminEmail(stored?: AdminAuthRecord | null): string {
  const storedEmail = (stored?.recoveryEmail || '').trim().toLowerCase();
  if (isValidEmailFormat(storedEmail)) return storedEmail;
  return DEFAULT_MASTER_ADMIN_EMAIL || STUDIO_CONTACTS.masterAdminEmail.toLowerCase();
}

function isAuthorizedMasterEmail(email: string, stored?: AdminAuthRecord | null): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !isValidEmailFormat(normalized)) return false;
  return getAuthorizedMasterEmails(stored).some((allowed) =>
    timingSafeCompareText(normalized, allowed)
  );
}

function getEmailDeliveryConfig() {
  const gmailUser = normalizeEnvSecret(process.env.GMAIL_USER || process.env.SMTP_USER);
  const gmailPass = normalizeEnvSecret(process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS);
  const smtpHost = normalizeEnvSecret(process.env.SMTP_HOST);
  const smtpPort = Number(normalizeEnvSecret(process.env.SMTP_PORT) || 465);
  const resendApiKey = normalizeEnvSecret(process.env.RESEND_API_KEY);
  const resendFrom =
    normalizeEnvSecret(process.env.RESEND_FROM_EMAIL) ||
    'BANA Designing Studio <onboarding@resend.dev>';

  const hasSmtp = Boolean(gmailUser && gmailPass);
  const hasResend = Boolean(resendApiKey);

  return {
    gmailUser,
    gmailPass,
    smtpHost,
    smtpPort,
    resendApiKey,
    resendFrom,
    hasSmtp,
    hasResend,
    configured: hasSmtp || hasResend,
  };
}

async function sendOwnerOtpEmail(params: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<{ ok: boolean; provider?: string; errorMessage?: string }> {
  const cfg = getEmailDeliveryConfig();

  // 1. Prefer Gmail / Custom SMTP via Nodemailer when configured (reliable direct Gmail inbox delivery)
  if (cfg.hasSmtp) {
    try {
      const transporter = cfg.smtpHost
        ? nodemailer.createTransport({
            host: cfg.smtpHost,
            port: cfg.smtpPort,
            secure: cfg.smtpPort === 465,
            auth: { user: cfg.gmailUser, pass: cfg.gmailPass },
          })
        : nodemailer.createTransport({
            service: 'gmail',
            auth: { user: cfg.gmailUser, pass: cfg.gmailPass },
          });

      await transporter.sendMail({
        from: `"BANA Designing Studio" <${cfg.gmailUser}>`,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return { ok: true, provider: cfg.smtpHost ? 'SMTP' : 'Gmail SMTP' };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'SMTP error';
      console.error('SMTP OTP delivery failed:', msg);
      if (!cfg.hasResend) {
        return {
          ok: false,
          errorMessage:
            'Gmail/SMTP से ईमेल भेजने में त्रुटि आई। कृपया Settings > Secrets में GMAIL_USER और 16-अक्षरों का Gmail App Password जाँचें (या मास्टर रिकवरी कुंजी का उपयोग करें)।',
        };
      }
    }
  }

  // 2. Fallback to Resend API when RESEND_API_KEY is configured
  if (cfg.hasResend) {
    try {
      const mailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: cfg.resendFrom,
          to: [params.to],
          subject: params.subject,
          text: params.text,
          html: params.html,
        }),
      });

      if (mailRes.ok) {
        return { ok: true, provider: 'Resend' };
      }

      const rawErr = await mailRes.text();
      let detail = '';
      try {
        const parsed = JSON.parse(rawErr) as { message?: string };
        detail = parsed.message || rawErr;
      } catch {
        detail = rawErr;
      }
      console.error('Resend OTP delivery failed:', mailRes.status, detail);

      if (
        mailRes.status === 403 ||
        /own email address|verify a domain|testing emails/i.test(detail)
      ) {
        return {
          ok: false,
          errorMessage:
            `ईमेल सेवा (Resend) सैंडबॉक्स मोड में है — बिना कस्टम डोमेन वेरिफिकेशन के यह ${params.to} पर OTP नहीं भेज सकती। समाधान: (1) मास्टर रिकवरी कुंजी से तुरंत रीसेट करें, या (2) Settings > Secrets में GMAIL_USER व GMAIL_APP_PASSWORD (Gmail App Password) जोड़ें।`,
        };
      }
      if (mailRes.status === 401) {
        return {
          ok: false,
          errorMessage:
            'RESEND_API_KEY अमान्य है। कृपया Settings > Secrets में सही कुंजी या GMAIL_USER + GMAIL_APP_PASSWORD जोड़ें (या मास्टर रिकवरी कुंजी उपयोग करें)।',
        };
      }
      return {
        ok: false,
        errorMessage: `ईमेल सर्वर से त्रुटि (${mailRes.status}): OTP नहीं भेजा जा सका। कृपया मास्टर रिकवरी कुंजी का उपयोग करें या Gmail SMTP जोड़ें।`,
      };
    } catch {
      return {
        ok: false,
        errorMessage:
          'ईमेल सर्वर से संपर्क नहीं हो सका। कृपया मास्टर रिकवरी कुंजी से पहचान सत्यापित करें।',
      };
    }
  }

  return {
    ok: false,
    errorMessage:
      'ईमेल OTP भेजने के लिए कोई ईमेल प्रदाता सक्रिय नहीं है। Settings > Secrets में GMAIL_USER + GMAIL_APP_PASSWORD या RESEND_API_KEY जोड़ें, या तुरंत "मास्टर रिकवरी कुंजी" टैब का उपयोग करें।',
  };
}

interface AssistantMessageInput {
  role: 'user' | 'assistant';
  text: string;
}

interface CatalogSummaryItem {
  id: string;
  name: string;
  fabric: string;
  colorName: string;
  style: string;
  room: string;
  basePrice: number;
  pricePerSqFt: number;
  opacity: string;
  washingCare: string;
  aiNotes: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self)');
    next();
  });

  // Ensure /manifest.json and /manifest.webmanifest resolve cleanly for PWABuilder & Chrome Android
  const pwaManifestPayload = {
    id: '/',
    name: 'बाना डिज़ाइनिंग स्टूडियो (BANA Designing Studio) — पर्दे, ब्लाइंड्स और फ़िटिंग',
    short_name: 'बाना स्टूडियो',
    description:
      'बाना डिज़ाइनिंग स्टूडियो (काँकरोली, राजसमंद): पर्दे, ब्लाइंड्स और फ़िटिंग — राजसमंद।',
    theme_color: '#115E59',
    background_color: '#FAF9F7',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'hi',
    dir: 'ltr',
    prefer_related_applications: false,
    start_url: '/',
    scope: '/',
    categories: ['shopping', 'lifestyle'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };

  app.get(['/manifest.json', '/manifest.webmanifest'], (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.json(pwaManifestPayload);
  });

  // Admin auth status
  app.get('/api/admin/status', async (req, res) => {
    const envPasscode = normalizeEnvSecret(process.env.ADMIN_PASSCODE);
    const stored = readStoredAdminAuth();
    const hasPasscode = Boolean(envPasscode || stored);
    const authenticated = await isAuthorizedAdminRequest(req);
    const masterEmail = getMasterAdminEmail(stored);
    const hasRecoveryEmail = Boolean(masterEmail);
    const hasRecoveryKey = Boolean(
      normalizeEnvSecret(process.env.ADMIN_RECOVERY_KEY) || stored?.recoveryKeyHash
    );
    const emailCfg = getEmailDeliveryConfig();
    const emailOtpConfigured = Boolean(emailCfg.configured && hasRecoveryEmail);
    const lockUntil = Math.max(stored?.loginLockUntil || 0, memLoginThrottle.lockUntil || 0);
    const lockedRemainingSeconds = lockUntil > Date.now() ? Math.ceil((lockUntil - Date.now()) / 1000) : 0;

    res.json({
      hasPasscode,
      authenticated,
      envManaged: Boolean(envPasscode && !stored?.ownerPasswordResetAt),
      canResetInApp: true,
      hasRecoveryEmail,
      maskedRecoveryEmail: maskEmail(masterEmail),
      hasRecoveryKey,
      emailOtpConfigured,
      emailProvider: emailCfg.hasSmtp ? 'Gmail / SMTP' : emailCfg.hasResend ? 'Resend' : '',
      lockedRemainingSeconds,
    });
  });

  // First-run atomic admin passcode setup (only when no env passcode and no stored hash)
  app.post('/api/admin/setup', (req, res) => {
    const envPasscode = normalizeEnvSecret(process.env.ADMIN_PASSCODE);
    if (envPasscode) {
      res.status(409).json({ error: 'Admin passcode is configured via environment secret.' });
      return;
    }
    const existing = readStoredAdminAuth();
    if (existing) {
      res.status(409).json({ error: 'Admin passcode has already been claimed. Please sign in.' });
      return;
    }

    const body = req.body as { password?: string; recoveryEmail?: string };
    const password = typeof body?.password === 'string' ? body.password.trim() : '';
    const recoveryEmail = (
      typeof body?.recoveryEmail === 'string' && body.recoveryEmail.trim()
        ? body.recoveryEmail
        : DEFAULT_MASTER_ADMIN_EMAIL
    )
      .trim()
      .toLowerCase();

    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'कृपया कम से कम 6 अक्षरों का पासवर्ड चुनें (Min 6 characters).' });
      return;
    }
    if (!recoveryEmail || !isValidEmailFormat(recoveryEmail)) {
      res.status(400).json({
        error: 'पासवर्ड रिकवरी के लिए कृपया मालिक का मान्य ईमेल दर्ज करें।',
      });
      return;
    }

    const { salt, hash } = hashSecretScrypt(password);
    const recoveryKey = generateRecoveryKey();
    const recHash = hashSecretScrypt(recoveryKey);

    writeStoredAdminAuth({
      salt,
      hash,
      tokenVersion: 1,
      recoveryEmail,
      recoveryKeySalt: recHash.salt,
      recoveryKeyHash: recHash.hash,
      loginFailedAttempts: 0,
      createdAt: new Date().toISOString(),
    });

    const token = createSignedToken(1);
    res.json({ token, authenticated: true, recoveryKey });
  });

  // Admin login (stable verification with leading/trailing space trim + 3-attempt temporary lockout)
  app.post('/api/admin/login', (req, res) => {
    const body = req.body as { password?: string };
    const password = typeof body?.password === 'string' ? body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'कृपया पासवर्ड दर्ज करें।' });
      return;
    }

    const envPasscode = normalizeEnvSecret(process.env.ADMIN_PASSCODE);
    const stored = readStoredAdminAuth();

    const activeLockUntil = Math.max(stored?.loginLockUntil || 0, memLoginThrottle.lockUntil || 0);
    if (activeLockUntil > Date.now()) {
      const secsLeft = Math.ceil((activeLockUntil - Date.now()) / 1000);
      const minsText = secsLeft >= 60 ? `${Math.ceil(secsLeft / 60)} मिनट` : `${secsLeft} सेकंड`;
      res.status(429).json({
        error: `लगातार 3 बार ग़लत पासवर्ड डालने के कारण अस्थायी रोक लगी है। कृपया ${minsText} बाद प्रयास करें।`,
        retryAfterSeconds: secsLeft,
      });
      return;
    }

    if (!stored && !envPasscode) {
      res.status(400).json({ error: 'अभी एडमिन पासवर्ड सेट नहीं किया गया है।' });
      return;
    }

    let isValid = false;
    if (stored?.ownerPasswordResetAt) {
      isValid = verifySecretScrypt(password, stored.salt, stored.hash);
    } else if (envPasscode) {
      isValid = timingSafeCompareText(password, envPasscode);
    } else if (stored) {
      isValid = verifySecretScrypt(password, stored.salt, stored.hash);
    }

    if (isValid) {
      memLoginThrottle.failedAttempts = 0;
      memLoginThrottle.lockUntil = 0;
      if (stored && (stored.loginFailedAttempts || stored.loginLockUntil)) {
        writeStoredAdminAuth({
          ...stored,
          loginFailedAttempts: 0,
          loginLockUntil: undefined,
        });
      }
      res.json({ token: createSignedToken(stored?.tokenVersion ?? 1), authenticated: true });
      return;
    }

    const nextAttempts = Math.max(stored?.loginFailedAttempts || 0, memLoginThrottle.failedAttempts) + 1;
    const shouldLock = nextAttempts >= 3;
    const nextLockUntil = shouldLock ? Date.now() + 5 * 60 * 1000 : 0;

    memLoginThrottle.failedAttempts = shouldLock ? 0 : nextAttempts;
    memLoginThrottle.lockUntil = nextLockUntil;

    if (stored) {
      writeStoredAdminAuth({
        ...stored,
        loginFailedAttempts: shouldLock ? 0 : nextAttempts,
        loginLockUntil: nextLockUntil || undefined,
      });
    }

    if (shouldLock) {
      res.status(429).json({
        error: 'लगातार 3 बार ग़लत पासवर्ड! सुरक्षा के लिए एडमिन लॉगिन 5 मिनट के लिए रोका गया है।',
        retryAfterSeconds: 300,
      });
      return;
    }

    const left = 3 - nextAttempts;
    res.status(401).json({
      error: `ग़लत पासवर्ड। कृपया छोटे-बड़े अक्षरों व स्पेस का ध्यान रखें (${left} प्रयास शेष)।`,
      attemptsLeft: left,
    });
  });

  // Forgot Password Step 1A: Request Email OTP (strictly sent to authorized Master Admin email via SMTP/Gmail or Resend)
  app.post('/api/admin/forgot-password/request-otp', async (req, res) => {
    const stored = readStoredAdminAuth();
    if (stored?.recoveryLockUntil && stored.recoveryLockUntil > Date.now()) {
      const minsLeft = Math.ceil((stored.recoveryLockUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `सुरक्षा लॉक सक्रिय है। कृपया ${minsLeft} मिनट बाद दोबारा प्रयास करें।`,
      });
      return;
    }

    if (stored?.otpSentAt && Date.now() - stored.otpSentAt < 45 * 1000) {
      const secsLeft = Math.ceil((45 * 1000 - (Date.now() - stored.otpSentAt)) / 1000);
      res.status(429).json({
        error: `कृपया नया OTP भेजने के लिए ${secsLeft} सेकंड प्रतीक्षा करें।`,
      });
      return;
    }

    const body = req.body as { email?: string };
    const submittedEmail =
      typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!isAuthorizedMasterEmail(submittedEmail, stored)) {
      res.status(403).json({
        error: 'यह ईमेल पंजीकृत मालिक के ईमेल से मेल नहीं खाती। केवल अधिकृत मालिक ही रीसेट कर सकते हैं।',
      });
      return;
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const otpHashed = hashSecretScrypt(otp);

    const delivery = await sendOwnerOtpEmail({
      to: submittedEmail,
      subject: `BANA Designing Studio — Admin Password Reset OTP: ${otp}`,
      text: `नमस्ते,\n\nआपका BANA Designing Studio एडमिन पासवर्ड रीसेट OTP कोड है: ${otp}\n\nयह कोड 10 मिनट तक मान्य है। यदि आपने यह अनुरोध नहीं किया, तो इस ईमेल को अनदेखा करें।`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#FAF9F7;border:1px solid #E5E3DD;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#115E59;font-size:18px;">BANA Designing Studio</h2>
          <p style="margin:0 0 16px;color:#52525B;font-size:13px;">एडमिन पासवर्ड रीसेट सत्यापन कोड (Owner Verification OTP)</p>
          <div style="background:#FFFFFF;border:1px solid #D6D3CD;border-radius:10px;padding:18px;text-align:center;margin-bottom:16px;">
            <span style="font-family:monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#18181B;">${otp}</span>
          </div>
          <p style="margin:0;color:#52525B;font-size:12px;line-height:1.5;">यह 6 अंकों का OTP अगले <strong>10 मिनट</strong> तक मान्य है। सुरक्षा कारणों से इसे किसी के साथ साझा न करें।</p>
        </div>
      `,
    });

    if (!delivery.ok) {
      res.status(502).json({
        error:
          delivery.errorMessage ||
          'ईमेल OTP भेजने में समस्या आई। कृपया मास्टर रिकवरी कुंजी से पहचान सत्यापित करें।',
      });
      return;
    }

    const baseRecord =
      stored ||
      (() => {
        const placeholder = hashSecretScrypt(crypto.randomBytes(24).toString('hex'));
        return {
          salt: placeholder.salt,
          hash: placeholder.hash,
          tokenVersion: 1,
          recoveryEmail: submittedEmail,
          createdAt: new Date().toISOString(),
        };
      })();

    writeStoredAdminAuth({
      ...baseRecord,
      recoveryEmail: baseRecord.recoveryEmail || submittedEmail,
      otpSalt: otpHashed.salt,
      otpHash: otpHashed.hash,
      otpTargetEmail: submittedEmail,
      otpSentAt: Date.now(),
      otpExpiresAt: Date.now() + 10 * 60 * 1000,
      otpAttempts: 0,
    });

    res.json({
      sent: true,
      provider: delivery.provider,
      message: `${maskEmail(submittedEmail)} पर ${delivery.provider} के माध्यम से 6 अंकों का OTP भेज दिया गया है (10 मिनट तक मान्य)। स्पैम/जंक फ़ोल्डर भी जाँच लें।`,
    });
  });

  // Forgot Password Step 1B: Verify Email OTP -> Issue short-lived single-use resetToken
  app.post('/api/admin/forgot-password/verify-otp', (req, res) => {
    const stored = readStoredAdminAuth();
    if (!stored || !stored.otpHash || !stored.otpSalt) {
      res.status(400).json({ error: 'पहले मान्य ईमेल OTP का अनुरोध करें।' });
      return;
    }
    if (stored.recoveryLockUntil && stored.recoveryLockUntil > Date.now()) {
      const minsLeft = Math.ceil((stored.recoveryLockUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `बहुत अधिक गलत प्रयास। कृपया ${minsLeft} मिनट बाद प्रयास करें।`,
      });
      return;
    }
    if (!stored.otpExpiresAt || stored.otpExpiresAt < Date.now()) {
      res.status(400).json({ error: 'OTP की समय सीमा समाप्त हो गई है। कृपया नया OTP मँगाएँ।' });
      return;
    }

    const body = req.body as { email?: string; otp?: string };
    const submittedEmail =
      typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const otp = typeof body?.otp === 'string' ? body.otp.trim() : '';

    const targetEmail = (stored.otpTargetEmail || getMasterAdminEmail(stored)).toLowerCase();
    const emailOk =
      Boolean(submittedEmail) &&
      timingSafeCompareText(submittedEmail, targetEmail) &&
      isAuthorizedMasterEmail(submittedEmail, stored);
    const otpOk = Boolean(otp) && verifySecretScrypt(otp, stored.otpSalt, stored.otpHash);

    if (!emailOk || !otpOk) {
      const nextAttempts = (stored.otpAttempts || 0) + 1;
      const locked = nextAttempts >= 5;
      writeStoredAdminAuth({
        ...stored,
        otpAttempts: nextAttempts,
        recoveryLockUntil: locked ? Date.now() + 15 * 60 * 1000 : stored.recoveryLockUntil,
        ...(locked
          ? { otpSalt: undefined, otpHash: undefined, otpTargetEmail: undefined, otpExpiresAt: undefined }
          : {}),
      });
      res.status(401).json({
        error: locked
          ? '5 गलत प्रयास के कारण 15 मिनट का सुरक्षा लॉक लगाया गया है।'
          : 'गलत ईमेल या OTP। कृपया दोबारा जाँचें।',
      });
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    writeStoredAdminAuth({
      ...stored,
      otpSalt: undefined,
      otpHash: undefined,
      otpTargetEmail: undefined,
      otpSentAt: undefined,
      otpExpiresAt: undefined,
      otpAttempts: 0,
      recoveryLockUntil: undefined,
      resetTokenHash,
      resetTokenExpiresAt: Date.now() + 10 * 60 * 1000,
    });

    res.json({ verified: true, resetToken });
  });

  // Forgot Password Step 1C: Verify Owner Identity via Master Recovery Key (ADMIN_RECOVERY_KEY or hashed recoveryKey)
  app.post('/api/admin/forgot-password/verify-recovery-key', (req, res) => {
    const stored = readStoredAdminAuth();
    const masterEmail = getMasterAdminEmail(stored);
    if (stored?.recoveryLockUntil && stored.recoveryLockUntil > Date.now()) {
      const minsLeft = Math.ceil((stored.recoveryLockUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `बहुत अधिक गलत प्रयास। कृपया ${minsLeft} मिनट बाद प्रयास करें।`,
      });
      return;
    }

    const body = req.body as { email?: string; recoveryKey?: string };
    const submittedEmail =
      typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const recoveryKey =
      typeof body?.recoveryKey === 'string' ? body.recoveryKey.trim() : '';

    if (!recoveryKey) {
      res.status(400).json({ error: 'कृपया मास्टर रिकवरी कुंजी दर्ज करें।' });
      return;
    }

    if (!submittedEmail || !isAuthorizedMasterEmail(submittedEmail, stored)) {
      res.status(403).json({
        error: 'पंजीकृत मालिक ईमेल मेल नहीं खाती। केवल अधिकृत मालिक ही रीसेट कर सकते हैं।',
      });
      return;
    }

    const envRecoveryKey = normalizeEnvSecret(process.env.ADMIN_RECOVERY_KEY);
    const envKeyMatches =
      Boolean(envRecoveryKey) && timingSafeCompareText(recoveryKey, envRecoveryKey);
    const storedKeyMatches = Boolean(
      stored?.recoveryKeyHash &&
        stored?.recoveryKeySalt &&
        verifySecretScrypt(recoveryKey, stored.recoveryKeySalt, stored.recoveryKeyHash)
    );

    if (!envKeyMatches && !storedKeyMatches) {
      if (stored) {
        const nextAttempts = (stored.otpAttempts || 0) + 1;
        const locked = nextAttempts >= 5;
        writeStoredAdminAuth({
          ...stored,
          otpAttempts: nextAttempts,
          recoveryLockUntil: locked ? Date.now() + 15 * 60 * 1000 : stored.recoveryLockUntil,
        });
      }
      res.status(401).json({
        error: 'अमान्य मास्टर रिकवरी कुंजी। केवल अधिकृत मालिक ही पासवर्ड रीसेट कर सकते हैं।',
      });
      return;
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');

    if (stored) {
      writeStoredAdminAuth({
        ...stored,
        recoveryEmail: stored.recoveryEmail || submittedEmail || masterEmail,
        otpAttempts: 0,
        recoveryLockUntil: undefined,
        resetTokenHash,
        resetTokenExpiresAt: Date.now() + 10 * 60 * 1000,
      });
    } else {
      const placeholder = hashSecretScrypt(crypto.randomBytes(24).toString('hex'));
      writeStoredAdminAuth({
        salt: placeholder.salt,
        hash: placeholder.hash,
        tokenVersion: 1,
        recoveryEmail: submittedEmail || masterEmail,
        resetTokenHash,
        resetTokenExpiresAt: Date.now() + 10 * 60 * 1000,
        createdAt: new Date().toISOString(),
      });
    }

    res.json({ verified: true, resetToken });
  });

  // Forgot Password Step 2: Reset Admin Password & Invalidate ALL Prior Sessions
  app.post('/api/admin/reset-password', (req, res) => {
    const stored = readStoredAdminAuth();
    if (!stored || !stored.resetTokenHash || !stored.resetTokenExpiresAt) {
      res.status(400).json({ error: 'पहले पहचान सत्यापित करें (OTP या रिकवरी कुंजी द्वारा)।' });
      return;
    }
    if (stored.resetTokenExpiresAt < Date.now()) {
      res.status(400).json({ error: 'रीसेट टोकन की समय सीमा समाप्त हो गई है। कृपया दोबारा सत्यापित करें।' });
      return;
    }

    const body = req.body as { resetToken?: string; newPassword?: string };
    const resetToken = typeof body?.resetToken === 'string' ? body.resetToken.trim() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword.trim() : '';

    if (!resetToken) {
      res.status(400).json({ error: 'अमान्य रीसेट टोकन।' });
      return;
    }

    const candidateHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    if (!timingSafeCompareText(candidateHash, stored.resetTokenHash)) {
      res.status(401).json({ error: 'रीसेट टोकन अमान्य है।' });
      return;
    }

    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({
        error: 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए (Min 6 characters).',
      });
      return;
    }

    const { salt, hash } = hashSecretScrypt(newPassword);
    const nextTokenVersion = (stored.tokenVersion || 1) + 1;
    const nowIso = new Date().toISOString();

    writeStoredAdminAuth({
      ...stored,
      salt,
      hash,
      tokenVersion: nextTokenVersion,
      ownerPasswordResetAt: nowIso,
      otpSalt: undefined,
      otpHash: undefined,
      otpTargetEmail: undefined,
      otpSentAt: undefined,
      otpExpiresAt: undefined,
      otpAttempts: 0,
      recoveryLockUntil: undefined,
      resetTokenHash: undefined,
      resetTokenExpiresAt: undefined,
      updatedAt: nowIso,
    });

    res.json({
      reset: true,
      sessionsInvalidated: true,
      message:
        'नया पासवर्ड सुरक्षित रूप से सेव हो गया है और सभी पुराने एडमिन सेशन समाप्त कर दिए गए हैं। अब नए पासवर्ड से लॉगिन करें।',
    });
  });

  // Authenticated Owner: Update Recovery Email / Regenerate Recovery Key
  app.post('/api/admin/security/update-recovery', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }

    const stored = readStoredAdminAuth();
    const body = req.body as { recoveryEmail?: string; regenerateKey?: boolean };
    let nextEmail = getMasterAdminEmail(stored);
    if (typeof body?.recoveryEmail === 'string' && body.recoveryEmail.trim()) {
      const candidate = body.recoveryEmail.trim().toLowerCase();
      if (!isValidEmailFormat(candidate)) {
        res.status(400).json({ error: 'कृपया मान्य ईमेल पता दर्ज करें।' });
        return;
      }
      nextEmail = candidate;
    }

    let plainRecoveryKey: string | undefined;
    let nextKeySalt = stored?.recoveryKeySalt;
    let nextKeyHash = stored?.recoveryKeyHash;

    if (body?.regenerateKey || !stored?.recoveryKeyHash) {
      plainRecoveryKey = generateRecoveryKey();
      const hashed = hashSecretScrypt(plainRecoveryKey);
      nextKeySalt = hashed.salt;
      nextKeyHash = hashed.hash;
    }

    const baseRecord =
      stored ||
      (() => {
        const placeholder = hashSecretScrypt(crypto.randomBytes(24).toString('hex'));
        return {
          salt: placeholder.salt,
          hash: placeholder.hash,
          tokenVersion: 1,
          createdAt: new Date().toISOString(),
        };
      })();

    writeStoredAdminAuth({
      ...baseRecord,
      recoveryEmail: nextEmail,
      recoveryKeySalt: nextKeySalt,
      recoveryKeyHash: nextKeyHash,
      updatedAt: new Date().toISOString(),
    });

    res.json({
      updated: true,
      maskedRecoveryEmail: maskEmail(nextEmail),
      hasRecoveryEmail: Boolean(nextEmail),
      hasRecoveryKey: Boolean(nextKeyHash),
      recoveryKey: plainRecoveryKey,
    });
  });

  // Authenticated Owner: Test Email OTP Delivery Configuration
  app.post('/api/admin/security/test-email', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }

    const stored = readStoredAdminAuth();
    const targetEmail = getMasterAdminEmail(stored);
    const result = await sendOwnerOtpEmail({
      to: targetEmail,
      subject: 'BANA Designing Studio — Email OTP सेवा परीक्षण सफल',
      text: `नमस्ते,\n\nयह BANA Designing Studio एडमिन पैनल की ओर से एक परीक्षण ईमेल है। आपकी ईमेल OTP सेवा (${targetEmail}) सही काम कर रही है।`,
      html: `<p style="font-family:Arial,sans-serif;color:#18181B;">नमस्ते,<br/><br/>यह <strong>BANA Designing Studio</strong> की ओर से एक परीक्षण ईमेल है। आपकी Master Admin OTP सेवा <strong>${targetEmail}</strong> के लिए सही काम कर रही है।</p>`,
    });

    if (!result.ok) {
      res.status(502).json({
        ok: false,
        error: result.errorMessage || 'ईमेल परीक्षण असफल रहा।',
      });
      return;
    }

    res.json({
      ok: true,
      provider: result.provider,
      message: `${maskEmail(targetEmail)} पर ${result.provider} द्वारा परीक्षण ईमेल सफलतापूर्वक भेजा गया!`,
    });
  });

  // Authenticated Owner: Change Password Directly & Rotate tokenVersion
  app.post('/api/admin/security/change-password', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }

    const envPasscode = normalizeEnvSecret(process.env.ADMIN_PASSCODE);
    const stored = readStoredAdminAuth();

    const body = req.body as { currentPassword?: string; newPassword?: string };
    const currentPassword =
      typeof body?.currentPassword === 'string' ? body.currentPassword.trim() : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword.trim() : '';

    const currentValid = stored?.ownerPasswordResetAt
      ? verifySecretScrypt(currentPassword, stored.salt, stored.hash)
      : (Boolean(envPasscode) && timingSafeCompareText(currentPassword, envPasscode)) ||
        Boolean(stored && verifySecretScrypt(currentPassword, stored.salt, stored.hash));

    if (!currentValid) {
      res.status(401).json({ error: 'मौजूदा पासवर्ड गलत है।' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' });
      return;
    }

    const { salt, hash } = hashSecretScrypt(newPassword);
    const baseRecord =
      stored ||
      (() => {
        const recKey = generateRecoveryKey();
        const recHash = hashSecretScrypt(recKey);
        return {
          salt,
          hash,
          tokenVersion: 1,
          recoveryEmail: getMasterAdminEmail(null),
          recoveryKeySalt: recHash.salt,
          recoveryKeyHash: recHash.hash,
          createdAt: new Date().toISOString(),
        };
      })();

    const nextTokenVersion = (baseRecord.tokenVersion || 1) + 1;
    const nowIso = new Date().toISOString();

    writeStoredAdminAuth({
      ...baseRecord,
      salt,
      hash,
      tokenVersion: nextTokenVersion,
      ownerPasswordResetAt: nowIso,
      updatedAt: nowIso,
    });

    const freshToken = createSignedToken(nextTokenVersion);
    res.json({
      changed: true,
      token: freshToken,
      message: 'पासवर्ड बदल गया है और अन्य सभी पुराने सेशन समाप्त कर दिए गए हैं।',
    });
  });

  // Firebase Google Sign-In Bridge: verified Master Admin gets full server session token
  app.post('/api/admin/firebase-login', async (req, res) => {
    const body = req.body as { idToken?: string };
    const verified = await verifyFirebaseMasterAdminIdToken(body?.idToken);
    if (!verified.valid) {
      res.status(403).json({
        error: `केवल अधिकृत मालिक (${DEFAULT_MASTER_ADMIN_EMAIL}) का सत्यापित Google खाता ही एडमिन पैनल खोल सकता है।`,
      });
      return;
    }
    const token = createSignedToken(getEffectiveTokenVersion());
    res.json({ token, authenticated: true, email: verified.email });
  });

  // Authenticated Admin (via Google Login or active session): Set/Update fallback passcode directly without old password
  app.post('/api/admin/security/set-passcode-direct', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const body = req.body as { newPassword?: string };
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword.trim() : '';
    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।' });
      return;
    }
    const stored = readStoredAdminAuth();
    const { salt, hash } = hashSecretScrypt(newPassword);
    const nextTokenVersion = (stored?.tokenVersion || 1) + 1;
    const nowIso = new Date().toISOString();

    const baseRecord =
      stored ||
      (() => {
        const recKey = generateRecoveryKey();
        const recHash = hashSecretScrypt(recKey);
        return {
          salt,
          hash,
          tokenVersion: 1,
          recoveryEmail: getMasterAdminEmail(null),
          recoveryKeySalt: recHash.salt,
          recoveryKeyHash: recHash.hash,
          createdAt: nowIso,
        };
      })();

    writeStoredAdminAuth({
      ...baseRecord,
      salt,
      hash,
      tokenVersion: nextTokenVersion,
      ownerPasswordResetAt: nowIso,
      updatedAt: nowIso,
    });

    const freshToken = createSignedToken(nextTokenVersion);
    res.json({
      saved: true,
      token: freshToken,
      message: 'एडमिन पासवर्ड अपडेट हो गया! अब यही पासवर्ड एक बार में काम करेगा।',
    });
  });

  // ===============================================================
  // Customer Mobile OTP Authentication, Profile, Wishlist, Orders & Reviews
  // ===============================================================

  app.post('/api/customer/request-otp', async (req, res) => {
    const body = req.body as { phone?: string };
    const phone = normalizePhone10(body?.phone);
    if (!phone) {
      res.status(400).json({ error: 'कृपया 10 अंकों का मान्य भारतीय मोबाइल नंबर दर्ज करें।' });
      return;
    }

    const existing = customerOtpMap.get(phone);
    if (existing?.lockUntil && existing.lockUntil > Date.now()) {
      const minsLeft = Math.ceil((existing.lockUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `बहुत अधिक ग़लत OTP प्रयास। कृपया ${minsLeft} मिनट बाद कोशिश करें।`,
      });
      return;
    }
    if (existing?.sentAt && Date.now() - existing.sentAt < 30 * 1000) {
      const retryAfterSeconds = Math.ceil((30 * 1000 - (Date.now() - existing.sentAt)) / 1000);
      res.status(429).json({
        error: `कृपया नया OTP पाने के लिए ${retryAfterSeconds} सेकंड प्रतीक्षा करें।`,
        retryAfterSeconds,
      });
      return;
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const hashed = hashSecretScrypt(otp);
    const fast2SmsKey = normalizeEnvSecret(process.env.FAST2SMS_API_KEY);

    if (fast2SmsKey) {
      try {
        const smsRes = await fetch('https://www.fast2sms.com/dev/bulkV2', {
          method: 'POST',
          headers: {
            authorization: fast2SmsKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            route: 'otp',
            variables_values: otp,
            numbers: phone,
          }),
        });
        if (!smsRes.ok) {
          throw new Error(`SMS HTTP ${smsRes.status}`);
        }
        customerOtpMap.set(phone, {
          salt: hashed.salt,
          hash: hashed.hash,
          sentAt: Date.now(),
          expiresAt: Date.now() + 5 * 60 * 1000,
          attempts: 0,
          lockUntil: 0,
        });
        res.json({
          sent: true,
          deliveryMode: 'sms',
          message: `आपके मोबाइल नंबर ${phone} पर 6 अंकों का OTP SMS भेज दिया गया है।`,
        });
        return;
      } catch (err) {
        console.error('Fast2SMS delivery failed:', err instanceof Error ? err.message : 'err');
        res.status(502).json({
          error: 'SMS OTP भेजने में समस्या आई। कृपया थोड़ी देर बाद प्रयास करें या Google साइन-इन चुनें।',
        });
        return;
      }
    }

    customerOtpMap.set(phone, {
      salt: hashed.salt,
      hash: hashed.hash,
      sentAt: Date.now(),
      expiresAt: Date.now() + 5 * 60 * 1000,
      attempts: 0,
      lockUntil: 0,
    });

    res.json({
      sent: true,
      deliveryMode: 'app_otp',
      trialOtp: otp,
      message: `मोबाइल ${phone} के लिए 6 अंकों का सत्यापन OTP तैयार है (5 मिनट तक मान्य)।`,
    });
  });

  app.post('/api/customer/verify-otp', (req, res) => {
    const body = req.body as { phone?: string; otp?: string };
    const phone = normalizePhone10(body?.phone);
    const otp = typeof body?.otp === 'string' ? body.otp.trim() : '';
    if (!phone || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'कृपया सही मोबाइल नंबर और 6 अंकों का OTP डालें।' });
      return;
    }

    const entry = customerOtpMap.get(phone);
    if (!entry) {
      res.status(400).json({ error: 'पहले OTP का अनुरोध करें।' });
      return;
    }
    if (entry.lockUntil && entry.lockUntil > Date.now()) {
      const minsLeft = Math.ceil((entry.lockUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `5 बार ग़लत OTP डालने के कारण 15 मिनट की रोक लगी है। कृपया ${minsLeft} मिनट बाद प्रयास करें।`,
      });
      return;
    }
    if (entry.expiresAt < Date.now()) {
      res.status(400).json({ error: 'OTP की समय-सीमा समाप्त हो गई है। कृपया नया OTP मँगाएँ।' });
      return;
    }

    if (!verifySecretScrypt(otp, entry.salt, entry.hash)) {
      const nextAttempts = entry.attempts + 1;
      const locked = nextAttempts >= 5;
      customerOtpMap.set(phone, {
        ...entry,
        attempts: nextAttempts,
        lockUntil: locked ? Date.now() + 15 * 60 * 1000 : 0,
      });
      res.status(401).json({
        error: locked
          ? 'लगातार 5 ग़लत प्रयास! कृपया 15 मिनट बाद पुनः प्रयास करें।'
          : 'ग़लत OTP। कृपया सही 6 अंकों का कोड डालें।',
      });
      return;
    }

    customerOtpMap.delete(phone);
    const token = createCustomerToken(phone);
    const dbData = readStoreDb();
    const ownerKey = `ph:${phone}`;
    const existingProfile = dbData.customerProfiles[ownerKey] || {
      userId: ownerKey,
      phone,
      updatedAt: new Date().toISOString(),
    };
    if (!dbData.customerProfiles[ownerKey]) {
      dbData.customerProfiles[ownerKey] = existingProfile;
      writeStoreDb(dbData);
    }

    res.json({
      verified: true,
      token,
      phone,
      profile: existingProfile,
      wishlist: dbData.wishlists[ownerKey] || [],
    });
  });

  app.get('/api/customer/session', async (req, res) => {
    const ident = await resolveCustomerIdentity(req);
    if (!ident.authenticated || !ident.key) {
      res.status(401).json({ error: 'ग्राहक लॉगिन आवश्यक है।' });
      return;
    }
    const dbData = readStoreDb();
    res.json({
      authenticated: true,
      phone: ident.phone || '',
      uid: ident.uid || '',
      profile: dbData.customerProfiles[ident.key] || null,
      wishlist: dbData.wishlists[ident.key] || [],
    });
  });

  app.put('/api/customer/profile', async (req, res) => {
    const ident = await resolveCustomerIdentity(req);
    if (!ident.authenticated || !ident.key) {
      res.status(401).json({ error: 'ग्राहक लॉगिन आवश्यक है।' });
      return;
    }
    const body = req.body as Partial<StoredCustomerProfile>;
    const dbData = readStoreDb();
    const prev = dbData.customerProfiles[ident.key] || {
      userId: ident.key,
      updatedAt: new Date().toISOString(),
    };
    const next: StoredCustomerProfile = {
      ...prev,
      userId: ident.key,
      name: typeof body.name === 'string' ? body.name.trim().slice(0, 120) : prev.name,
      phone: ident.phone || (typeof body.phone === 'string' ? body.phone.trim().slice(0, 20) : prev.phone),
      email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : prev.email,
      address: typeof body.address === 'string' ? body.address.trim().slice(0, 400) : prev.address,
      city: typeof body.city === 'string' ? body.city.trim().slice(0, 120) : prev.city,
      pincode: typeof body.pincode === 'string' ? body.pincode.replace(/\D/g, '').slice(0, 6) : prev.pincode,
      updatedAt: new Date().toISOString(),
    };
    dbData.customerProfiles[ident.key] = next;
    writeStoreDb(dbData);
    res.json({ saved: true, profile: next });
  });

  app.put('/api/customer/wishlist', async (req, res) => {
    const ident = await resolveCustomerIdentity(req);
    if (!ident.authenticated || !ident.key) {
      res.status(401).json({ error: 'ग्राहक लॉगिन आवश्यक है।' });
      return;
    }
    const body = req.body as { productIds?: unknown };
    const cleanIds = Array.isArray(body?.productIds)
      ? Array.from(
          new Set(
            body.productIds
              .filter((id): id is string => typeof id === 'string' && id.trim().length > 0 && id.length <= 64)
              .slice(0, 100)
          )
        )
      : [];
    const dbData = readStoreDb();
    dbData.wishlists[ident.key] = cleanIds;
    writeStoreDb(dbData);
    res.json({ saved: true, wishlist: cleanIds });
  });

  app.get('/api/customer/orders', async (req, res) => {
    const ident = await resolveCustomerIdentity(req);
    if (!ident.authenticated || !ident.key) {
      res.status(401).json({ error: 'अपने ऑर्डर देखने के लिए कृपया फ़ोन OTP या Google से लॉगिन करें।' });
      return;
    }
    const dbData = readStoreDb();
    const matchesOwner = (item: { ownerKey?: string; userId?: string; phone?: string }) => {
      if (item.ownerKey && item.ownerKey === ident.key) return true;
      if (ident.uid && item.userId === ident.uid) return true;
      if (ident.phone && normalizePhone10(item.phone) === ident.phone) return true;
      return false;
    };
    const orders = dbData.orders.filter(matchesOwner);
    const bookings = dbData.bookings.filter(matchesOwner);
    res.json({ orders, bookings });
  });

  app.get('/api/coupons/usage', (_req, res) => {
    const dbData = readStoreDb();
    res.json({ couponUses: dbData.couponUses });
  });

  app.post('/api/customer/orders', async (req, res) => {
    const ident = await resolveCustomerIdentity(req);
    const isAdmin = await isAuthorizedAdminRequest(req);
    if (!ident.authenticated && !isAdmin) {
      res.status(401).json({ error: 'ऑर्डर पक्का करने के लिए कृपया मोबाइल नंबर + OTP से लॉगिन करें।' });
      return;
    }

    const body = req.body as Partial<StoredOrder>;
    const customerName = typeof body?.customerName === 'string' ? body.customerName.trim() : '';
    const phone = normalizePhone10(body?.phone) || ident.phone || '';
    const address = typeof body?.address === 'string' ? body.address.trim() : '';
    const city = typeof body?.city === 'string' ? body.city.trim() : '';
    const pincode = typeof body?.pincode === 'string' ? body.pincode.replace(/\D/g, '').slice(0, 6) : '';

    if (!customerName || !phone || !address || pincode.length < 6) {
      res.status(400).json({ error: 'कृपया नाम, 10 अंकों का फ़ोन, पूरा पता और 6 अंकों का पिनकोड भरें।' });
      return;
    }

    if (!isServiceableRajsamandServer(`${address} ${city} ${pincode}`)) {
      res.status(400).json({
        error: 'माफ़ कीजिए, अभी हमारी सेवा सिर्फ़ राजसमंद और काँकरोली में है।',
      });
      return;
    }

    if (!Array.isArray(body?.items) || body.items.length === 0) {
      res.status(400).json({ error: 'कार्ट खाली है।' });
      return;
    }

    const dbData = readStoreDb();
    const ownerKey = ident.key || `ph:${phone}`;
    const orderId =
      typeof body.id === 'string' && /^BANA-[A-Za-z0-9-]+$/.test(body.id)
        ? body.id
        : `BANA-${1041 + dbData.orders.length}-${Date.now().toString().slice(-3)}`;

    const nowTime = new Date().toLocaleTimeString('hi-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newOrder: StoredOrder = {
      id: orderId,
      userId: ident.uid || (typeof body.userId === 'string' ? body.userId : ownerKey),
      ownerKey,
      createdAt: typeof body.createdAt === 'string' ? body.createdAt : `आज, ${nowTime}`,
      customerName: customerName.slice(0, 120),
      phone,
      email: typeof body.email === 'string' ? body.email.trim().slice(0, 120) : '',
      address: address.slice(0, 400),
      city: city.slice(0, 120),
      pincode,
      deliveryZoneId: typeof body.deliveryZoneId === 'string' ? body.deliveryZoneId : 'kankroli-city',
      deliveryZoneName:
        typeof body.deliveryZoneName === 'string' ? body.deliveryZoneName : 'काँकरोली (राजसमंद)',
      deliveryFee: Math.max(0, Number(body.deliveryFee) || 0),
      paymentMethod: typeof body.paymentMethod === 'string' ? body.paymentMethod : 'UPI',
      paymentPlan: typeof body.paymentPlan === 'string' ? body.paymentPlan : 'पूरा भुगतान',
      paidNow: Math.max(0, Number(body.paidNow) || 0),
      balanceOnDelivery: Math.max(0, Number(body.balanceOnDelivery) || 0),
      couponCode: typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : undefined,
      discountAmount: Math.max(0, Number(body.discountAmount) || 0),
      measurementRequested: Boolean(body.measurementRequested),
      preferredVisitDate:
        typeof body.preferredVisitDate === 'string' ? body.preferredVisitDate.slice(0, 32) : undefined,
      items: body.items.slice(0, 50),
      subtotal: Math.max(0, Number(body.subtotal) || 0),
      total: Math.max(0, Number(body.total) || 0),
      status: 'ऑर्डर मिला',
      statusHistory: Array.isArray(body.statusHistory) && body.statusHistory.length > 0
        ? body.statusHistory
        : [{ status: 'ऑर्डर मिला', timestamp: `आज, ${nowTime}`, note: 'ऑर्डर प्राप्त हुआ।' }],
    };

    dbData.orders = [newOrder, ...dbData.orders];

    if (newOrder.couponCode) {
      dbData.couponUses[newOrder.couponCode] = (dbData.couponUses[newOrder.couponCode] || 0) + 1;
    }

    let autoBooking: StoredBooking | null = null;
    if (newOrder.measurementRequested) {
      autoBooking = {
        id: `BKG-${301 + dbData.bookings.length}-${Date.now().toString().slice(-3)}`,
        userId: newOrder.userId,
        ownerKey,
        type: 'नाप',
        customerName: newOrder.customerName,
        phone: newOrder.phone,
        address: `${newOrder.address}, पिन: ${newOrder.pincode}`,
        city: newOrder.city,
        pincode: newOrder.pincode,
        cityZone: newOrder.deliveryZoneName.split(' (')[0],
        date: newOrder.preferredVisitDate || '2026-12-03',
        timeSlot: 'सुबह 10:00 – 12:00',
        windowsCount: Math.max(
          1,
          Math.round(newOrder.items.reduce((s, c) => s + (Number(c.quantity) || 1), 0) || 1)
        ),
        orderId: newOrder.id,
        status: 'निर्धारित',
        createdAt: 'आज',
      };
      dbData.bookings = [autoBooking, ...dbData.bookings];
    }

    dbData.customerProfiles[ownerKey] = {
      ...(dbData.customerProfiles[ownerKey] || {}),
      userId: ownerKey,
      name: newOrder.customerName,
      phone: newOrder.phone,
      email: newOrder.email,
      address: newOrder.address,
      city: newOrder.city,
      pincode: newOrder.pincode,
      updatedAt: new Date().toISOString(),
    };

    writeStoreDb(dbData);
    res.json({ order: newOrder, autoBooking, couponUses: dbData.couponUses });
  });

  app.post('/api/customer/bookings', async (req, res) => {
    const ident = await resolveCustomerIdentity(req);
    const isAdmin = await isAuthorizedAdminRequest(req);
    if (!ident.authenticated && !isAdmin) {
      res.status(401).json({ error: 'बुकिंग सेव करने के लिए कृपया मोबाइल नंबर + OTP से लॉगिन करें।' });
      return;
    }

    const body = req.body as Partial<StoredBooking>;
    const customerName = typeof body?.customerName === 'string' ? body.customerName.trim() : '';
    const phone = normalizePhone10(body?.phone) || ident.phone || '';
    const address = typeof body?.address === 'string' ? body.address.trim() : '';
    const city = typeof body?.city === 'string' ? body.city.trim() : '';
    const pincode = typeof body?.pincode === 'string' ? body.pincode.replace(/\D/g, '').slice(0, 6) : '';
    const cityZone = typeof body?.cityZone === 'string' ? body.cityZone.trim() : '';

    if (!customerName || !phone || !address) {
      res.status(400).json({ error: 'कृपया नाम, 10 अंकों का फ़ोन और पूरा पता दर्ज करें।' });
      return;
    }

    if (!isServiceableRajsamandServer(`${cityZone} ${city} ${pincode} ${address}`)) {
      res.status(400).json({ error: 'माफ़ कीजिए, अभी हमारी सेवा सिर्फ़ राजसमंद और काँकरोली में है।' });
      return;
    }

    const dbData = readStoreDb();
    const ownerKey = ident.key || `ph:${phone}`;
    const booking: StoredBooking = {
      id: `BKG-${301 + dbData.bookings.length}-${Date.now().toString().slice(-3)}`,
      userId: ident.uid || ownerKey,
      ownerKey,
      type: body.type === 'इंस्टॉलेशन' ? 'इंस्टॉलेशन' : 'नाप',
      customerName: customerName.slice(0, 120),
      phone,
      address: address.slice(0, 400),
      city: city.slice(0, 120),
      pincode,
      cityZone: cityZone || 'काँकरोली',
      date: typeof body.date === 'string' ? body.date.slice(0, 32) : '2026-12-03',
      timeSlot: typeof body.timeSlot === 'string' ? body.timeSlot.slice(0, 60) : 'सुबह 10:00 – 12:00',
      windowsCount: Math.max(1, Math.min(100, Math.round(Number(body.windowsCount) || 1))),
      rodRequirement:
        typeof body.rodRequirement === 'string' ? body.rodRequirement.slice(0, 120) : undefined,
      orderId: typeof body.orderId === 'string' ? body.orderId.slice(0, 64) : undefined,
      notes: typeof body.notes === 'string' ? body.notes.slice(0, 500) : undefined,
      status: 'निर्धारित',
      createdAt: 'आज',
    };
    dbData.bookings = [booking, ...dbData.bookings];
    writeStoreDb(dbData);
    res.json({ booking });
  });

  // Public non-PII Product Reviews & Verified-Buyer Review Submission
  app.get('/api/reviews', (_req, res) => {
    const dbData = readStoreDb();
    const publicReviews = dbData.reviews.map((r) => ({
      id: r.id,
      productId: r.productId,
      orderId: r.orderId,
      customerName: r.customerName,
      rating: r.rating,
      comment: r.comment,
      photoUrl: r.photoUrl,
      createdAt: r.createdAt,
      verifiedBuyer: r.verifiedBuyer,
    }));
    res.json({ reviews: publicReviews });
  });

  app.post('/api/reviews', async (req, res) => {
    const ident = await resolveCustomerIdentity(req);
    if (!ident.authenticated || !ident.key) {
      res.status(401).json({ error: 'रिव्यू लिखने के लिए कृपया ग्राहक लॉगिन करें।' });
      return;
    }

    const body = req.body as {
      productId?: string;
      orderId?: string;
      rating?: number;
      comment?: string;
      photoUrl?: string;
    };
    const productId = typeof body?.productId === 'string' ? body.productId.trim() : '';
    const comment = typeof body?.comment === 'string' ? body.comment.trim().slice(0, 500) : '';
    const rating = Math.min(5, Math.max(1, Math.round(Number(body?.rating) || 0)));

    if (!productId || !rating || !comment) {
      res.status(400).json({ error: 'कृपया रेटिंग (1–5 सितारे) और अपनी राय लिखें।' });
      return;
    }

    const dbData = readStoreDb();
    const matchingOrder = dbData.orders.find((ord) => {
      const ownsOrder =
        (ord.ownerKey && ord.ownerKey === ident.key) ||
        (ident.uid && ord.userId === ident.uid) ||
        (ident.phone && normalizePhone10(ord.phone) === ident.phone);
      if (!ownsOrder) return false;
      if (body.orderId && ord.id !== body.orderId) return false;
      return ord.items.some((it) => it.productId === productId);
    });

    if (!matchingOrder) {
      res.status(403).json({
        error: 'केवल इस पर्दे के सत्यापित खरीदार (जिन्होंने इसे ऑर्डर किया है) ही रेटिंग व फ़ोटो रिव्यू लिख सकते हैं।',
      });
      return;
    }

    const alreadyReviewed = dbData.reviews.find(
      (r) => r.orderId === matchingOrder.id && r.productId === productId && r.ownerKey === ident.key
    );
    if (alreadyReviewed) {
      res.status(409).json({ error: 'आप इस ऑर्डर के इस पर्दे पर पहले ही रिव्यू दे चुके हैं।' });
      return;
    }

    const safePhoto = isSafeImageSrc(body.photoUrl);
    const review: StoredProductReview = {
      id: `rev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      productId,
      orderId: matchingOrder.id,
      ownerKey: ident.key,
      customerName: matchingOrder.customerName,
      rating,
      comment,
      photoUrl: safePhoto,
      createdAt: new Date().toLocaleDateString('hi-IN'),
      verifiedBuyer: true,
    };
    dbData.reviews = [review, ...dbData.reviews];
    writeStoreDb(dbData);

    res.json({
      review: {
        id: review.id,
        productId: review.productId,
        orderId: review.orderId,
        customerName: review.customerName,
        rating: review.rating,
        comment: review.comment,
        photoUrl: review.photoUrl,
        createdAt: review.createdAt,
        verifiedBuyer: review.verifiedBuyer,
      },
    });
  });

  // ===============================================================
  // Public Catalog Sync + Admin Catalog / Orders / Settings Endpoints
  // ===============================================================

  app.get('/api/catalog', (_req, res) => {
    const dbData = readStoreDb();
    res.json({
      products: Object.values(dbData.products),
      deletedProductIds: dbData.deletedProductIds,
      storeSettings: dbData.storeSettings,
    });
  });

  app.post('/api/admin/products', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'पर्दा जोड़ने के लिए एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const id = typeof body?.id === 'string' ? body.id.trim() : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!id || !name) {
      res.status(400).json({ error: 'पर्दे की ID और नाम आवश्यक हैं।' });
      return;
    }
    const dbData = readStoreDb();
    dbData.products[id] = body;
    dbData.deletedProductIds = dbData.deletedProductIds.filter((d) => d !== id);
    writeStoreDb(dbData);
    res.json({ saved: true, product: body });
  });

  app.patch('/api/admin/products/:productId', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'पर्दे में बदलाव के लिए एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const productId = String(req.params.productId || '').trim();
    const body = req.body as Record<string, unknown>;
    if (!productId || !body || typeof body !== 'object') {
      res.status(400).json({ error: 'अमान्य उत्पाद विवरण।' });
      return;
    }
    const dbData = readStoreDb();
    const existing = dbData.products[productId] || {};
    const merged = { ...existing, ...body, id: productId };
    dbData.products[productId] = merged;
    dbData.deletedProductIds = dbData.deletedProductIds.filter((d) => d !== productId);
    writeStoreDb(dbData);
    res.json({ updated: true, product: merged });
  });

  app.delete('/api/admin/products/:productId', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'पर्दा हटाने के लिए एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const productId = String(req.params.productId || '').trim();
    if (!productId) {
      res.status(400).json({ error: 'अमान्य उत्पाद ID।' });
      return;
    }
    const dbData = readStoreDb();
    delete dbData.products[productId];
    if (!dbData.deletedProductIds.includes(productId)) {
      dbData.deletedProductIds.push(productId);
    }
    writeStoreDb(dbData);
    res.json({ deleted: true, productId });
  });

  app.put('/api/admin/settings', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'सेटिंग्स सेव करने के लिए एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'अमान्य सेटिंग्स डेटा।' });
      return;
    }
    const dbData = readStoreDb();
    dbData.storeSettings = body;
    writeStoreDb(dbData);
    res.json({ saved: true, storeSettings: body });
  });

  app.post('/api/admin/catalog/reset', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'डेटा रीसेट के लिए एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const dbData = readStoreDb();
    dbData.products = {};
    dbData.deletedProductIds = [];
    dbData.storeSettings = null;
    writeStoreDb(dbData);
    res.json({ reset: true });
  });

  app.get('/api/admin/orders', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const dbData = readStoreDb();
    res.json({
      orders: dbData.orders,
      bookings: dbData.bookings,
      couponUses: dbData.couponUses,
    });
  });

  app.patch('/api/admin/orders/:orderId/status', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const orderId = String(req.params.orderId || '');
    const body = req.body as { status?: string; note?: string };
    const status = typeof body?.status === 'string' ? body.status.trim() : '';
    if (!status) {
      res.status(400).json({ error: 'अमान्य ऑर्डर स्थिति।' });
      return;
    }
    const dbData = readStoreDb();
    const target = dbData.orders.find((o) => o.id === orderId);
    if (!target) {
      res.status(404).json({ error: 'ऑर्डर नहीं मिला।' });
      return;
    }
    const nowTime = new Date().toLocaleTimeString('hi-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    target.status = status;
    target.statusHistory = [
      ...target.statusHistory,
      {
        status,
        timestamp: `आज, ${nowTime}`,
        note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : `स्थिति अपडेट: ${status}`,
      },
    ];
    writeStoreDb(dbData);
    res.json({ updated: true, order: target });
  });

  app.patch('/api/admin/bookings/:bookingId/status', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const bookingId = String(req.params.bookingId || '');
    const body = req.body as { status?: string };
    const status = typeof body?.status === 'string' ? body.status.trim() : '';
    const dbData = readStoreDb();
    const target = dbData.bookings.find((b) => b.id === bookingId);
    if (!target || !status) {
      res.status(404).json({ error: 'बुकिंग नहीं मिली।' });
      return;
    }
    target.status = status;
    writeStoreDb(dbData);
    res.json({ updated: true, booking: target });
  });

  app.get('/api/admin/export', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'बैकअप डाउनलोड करने के लिए एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const dbData = readStoreDb();
    const format = String(req.query.format || 'json').toLowerCase();
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === 'csv') {
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header = ['Order ID', 'Date', 'Customer Name', 'Phone', 'Address', 'City', 'Pincode', 'Items', 'Total INR', 'Payment', 'Status'].join(',');
      const rows = dbData.orders.map((o) =>
        [
          esc(o.id),
          esc(o.createdAt),
          esc(o.customerName),
          esc(o.phone),
          esc(o.address),
          esc(o.city || ''),
          esc(o.pincode),
          esc(o.items.map((it) => `${it.name} x${it.quantity} (${it.style})`).join(' | ')),
          esc(o.total),
          esc(`${o.paymentMethod} / ${o.paymentPlan}`),
          esc(o.status),
        ].join(',')
      );
      const csvContent = '\uFEFF' + [header, ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="bana-orders-backup-${dateStamp}.csv"`);
      res.send(csvContent);
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="bana-studio-backup-${dateStamp}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      studio: STUDIO_CONTACTS.studioName,
      orders: dbData.orders,
      bookings: dbData.bookings,
      reviews: dbData.reviews,
      customersCount: Object.keys(dbData.customerProfiles).length,
      customerProfiles: Object.values(dbData.customerProfiles),
      couponUses: dbData.couponUses,
    });
  });

  // Reverse Geocoding Proxy for Customer Current Location (SSRF-safe allowlisted Nominatim)
  app.get('/api/reverse-geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'अमान्य लोकेशन निर्देशांक।' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&zoom=18&addressdetails=1&accept-language=hi,en`;
      const geoRes = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'BANA-Designing-Studio/1.0',
          Accept: 'application/json',
        },
      });
      if (!geoRes.ok) {
        throw new Error(`Nominatim ${geoRes.status}`);
      }
      const data = (await geoRes.json()) as {
        display_name?: string;
        name?: string;
        address?: Record<string, string>;
      };
      const addr = data.address || {};

      const dedupeJoin = (parts: Array<string | undefined>): string => {
        const seen = new Set<string>();
        const out: string[] = [];
        for (const p of parts) {
          const clean = (p || '').trim();
          if (!clean) continue;
          const norm = clean.toLowerCase();
          if (seen.has(norm)) continue;
          seen.add(norm);
          out.push(clean);
        }
        return out.join(', ');
      };

      const houseBuilding = dedupeJoin([
        addr.house_number,
        addr.house_name,
        addr.building,
        addr.premises,
        addr.amenity || addr.shop || addr.office || addr.commercial,
        data.name && data.name !== addr.road ? data.name : '',
      ]);

      const street = dedupeJoin([
        addr.road,
        addr.street,
        addr.pedestrian || addr.footway || addr.path,
      ]);

      const locality = dedupeJoin([
        addr.neighbourhood,
        addr.suburb,
        addr.residential,
        addr.quarter,
        addr.locality,
        addr.hamlet,
        addr.city_district,
      ]);

      const city = (
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        addr.county ||
        addr.state_district ||
        ''
      ).trim();

      const rawPin = (addr.postcode || '').replace(/\D/g, '');
      const pincode = rawPin.length >= 6 ? rawPin.slice(0, 6) : '';

      const detailedStreetLine = dedupeJoin([houseBuilding, street, locality]);
      const fallbackParts = (data.display_name || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && s !== pincode && s.toLowerCase() !== 'india' && s.toLowerCase() !== 'भारत')
        .slice(0, 4);

      const resolvedAddress = detailedStreetLine || fallbackParts.join(', ');

      res.json({
        address: resolvedAddress,
        houseBuilding,
        street,
        locality,
        city,
        state: (addr.state || '').trim(),
        pincode,
        displayName: data.display_name || '',
      });
    } catch {
      res.status(502).json({
        error: 'लोकेशन से पता पढ़ने में समस्या आई। कृपया पता और पिनकोड हाथ से लिखें।',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // --- Admin-only Explanatory Video Upload, Delete & Public Byte-Range Stream ---
  const VIDEOS_DIR = path.resolve(AUTH_STORE_DIR, 'videos');

  app.get('/api/videos/:fileName', (req, res) => {
    const safeFile = path.basename(String(req.params.fileName || ''));
    if (!/^[a-zA-Z0-9._-]+\.(mp4|webm|mov|m4v)$/i.test(safeFile)) {
      res.status(400).json({ error: 'अमान्य वीडियो फ़ाइल।' });
      return;
    }
    const targetPath = path.resolve(VIDEOS_DIR, safeFile);
    if (!targetPath.startsWith(VIDEOS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'वीडियो नहीं मिला।' });
      return;
    }
    const ext = path.extname(safeFile).toLowerCase();
    const mime =
      ext === '.webm'
        ? 'video/webm'
        : ext === '.mov'
        ? 'video/quicktime'
        : 'video/mp4';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  app.post(
    '/api/admin/video',
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'application/octet-stream'],
      limit: '45mb',
    }),
    async (req, res) => {
      if (!(await isAuthorizedAdminRequest(req))) {
        res.status(401).json({ error: 'वीडियो अपलोड करने के लिए एडमिन लॉगिन आवश्यक है।' });
        return;
      }
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 256) {
        res.status(400).json({ error: 'अमान्य या खाली वीडियो फ़ाइल।' });
        return;
      }

      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      const rawName = String(req.headers['x-video-filename'] || 'demo.mp4').toLowerCase();
      const isWebmMagic = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      const isIsoBmffMagic = buf.slice(4, 8).toString('ascii') === 'ftyp';

      if (!isWebmMagic && !isIsoBmffMagic) {
        res.status(400).json({
          error: 'कृपया केवल मान्य MP4, WebM या MOV वीडियो फ़ाइल अपलोड करें।',
        });
        return;
      }

      let ext = '.mp4';
      if (isWebmMagic || contentType.includes('webm') || rawName.endsWith('.webm')) {
        ext = '.webm';
      } else if (rawName.endsWith('.mov') || contentType.includes('quicktime')) {
        ext = '.mov';
      }

      if (!fs.existsSync(VIDEOS_DIR)) {
        fs.mkdirSync(VIDEOS_DIR, { recursive: true });
      }
      const id = `bana-demo-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
      fs.writeFileSync(path.resolve(VIDEOS_DIR, id), buf);

      res.json({
        url: `/api/videos/${id}`,
        fileName: id,
        sizeBytes: buf.length,
      });
    }
  );

  app.delete('/api/admin/video/:fileName', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const safeFile = path.basename(String(req.params.fileName || ''));
    if (!/^[a-zA-Z0-9._-]+\.(mp4|webm|mov|m4v)$/i.test(safeFile)) {
      res.status(400).json({ error: 'अमान्य फ़ाइल नाम।' });
      return;
    }
    const targetPath = path.resolve(VIDEOS_DIR, safeFile);
    if (targetPath.startsWith(VIDEOS_DIR + path.sep) && fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    res.json({ deleted: true });
  });

  // --- Android APK Download & Admin Upload Endpoints ---
  const APK_FILE_PATH = path.resolve(AUTH_STORE_DIR, 'bana-designing-studio.apk');
  const APK_META_PATH = path.resolve(AUTH_STORE_DIR, 'bana-apk-meta.json');

  interface ApkMeta {
    fileName: string;
    sizeBytes: number;
    updatedAt: string;
  }

  function readApkMeta(): ApkMeta | null {
    try {
      if (!fs.existsSync(APK_FILE_PATH)) return null;
      const stat = fs.statSync(APK_FILE_PATH);
      if (fs.existsSync(APK_META_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(APK_META_PATH, 'utf8')) as Partial<ApkMeta>;
        return {
          fileName: parsed.fileName || 'BANA-Designing-Studio.apk',
          sizeBytes: stat.size,
          updatedAt: parsed.updatedAt || stat.mtime.toISOString(),
        };
      }
      return {
        fileName: 'BANA-Designing-Studio.apk',
        sizeBytes: stat.size,
        updatedAt: stat.mtime.toISOString(),
      };
    } catch {
      return null;
    }
  }

  function readTwaConfig(): { packageId: string; sha256Fingerprints: string[] } {
    try {
      if (fs.existsSync(TWA_CONFIG_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(TWA_CONFIG_PATH, 'utf8')) as {
          packageId?: string;
          sha256Fingerprints?: string[];
        };
        return {
          packageId: parsed.packageId || 'com.banadesigningstudio.app',
          sha256Fingerprints: Array.isArray(parsed.sha256Fingerprints)
            ? parsed.sha256Fingerprints.filter((s) => typeof s === 'string' && s.trim().length > 0)
            : [],
        };
      }
    } catch {
      // ignore
    }
    return { packageId: 'com.banadesigningstudio.app', sha256Fingerprints: [] };
  }

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const twa = readTwaConfig();
    if (twa.sha256Fingerprints.length === 0) {
      res.json([]);
      return;
    }
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: twa.packageId,
          sha256_cert_fingerprints: twa.sha256Fingerprints,
        },
      },
    ]);
  });

  app.get('/api/twa-config', (_req, res) => {
    res.json(readTwaConfig());
  });

  app.post('/api/admin/twa-config', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    const body = req.body as { packageId?: string; sha256?: string };
    const packageId =
      typeof body?.packageId === 'string' && /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(body.packageId.trim())
        ? body.packageId.trim()
        : 'com.banadesigningstudio.app';
    const rawSha = typeof body?.sha256 === 'string' ? body.sha256.trim() : '';
    const sha256Fingerprints = rawSha
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));

    if (!fs.existsSync(AUTH_STORE_DIR)) {
      fs.mkdirSync(AUTH_STORE_DIR, { recursive: true });
    }
    const nextCfg = { packageId, sha256Fingerprints };
    fs.writeFileSync(TWA_CONFIG_PATH, JSON.stringify(nextCfg, null, 2));
    res.json({ saved: true, ...nextCfg });
  });

  app.get('/api/apk/info', (_req, res) => {
    const meta = readApkMeta();
    if (!meta) {
      res.json({ available: false, fileName: 'BANA-Designing-Studio.apk', sizeBytes: 0, updatedAt: null });
      return;
    }
    res.json({ available: true, ...meta });
  });

  app.head('/api/apk/download', (_req, res) => {
    const meta = readApkMeta();
    if (!meta || !fs.existsSync(APK_FILE_PATH)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Length', String(meta.sizeBytes));
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).end();
  });

  app.get('/api/apk/download', (_req, res) => {
    const meta = readApkMeta();
    if (!meta || !fs.existsSync(APK_FILE_PATH)) {
      res.status(404).json({
        error: 'अभी कोई .apk फ़ाइल सर्वर पर अपलोड नहीं है। कृपया Admin पैनल से APK अपलोड करें या Instant Android App इंस्टॉल करें।',
      });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${meta.fileName.replace(/["\r\n]/g, '')}"`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(APK_FILE_PATH);
  });

  app.post(
    '/api/admin/apk',
    express.raw({
      type: ['application/vnd.android.package-archive', 'application/octet-stream'],
      limit: '80mb',
    }),
    async (req, res) => {
      if (!(await isAuthorizedAdminRequest(req))) {
        res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
        return;
      }

      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 100) {
        res.status(400).json({ error: 'अमान्य या खाली फ़ाइल।' });
        return;
      }

      // Android APK files are ZIP archives starting with PK\x03\x04 and containing AndroidManifest.xml
      if (buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
        res.status(400).json({ error: 'यह मान्य Android .apk फ़ाइल नहीं है।' });
        return;
      }
      if (!buf.includes(Buffer.from('AndroidManifest.xml'))) {
        res.status(400).json({
          error: 'इस फ़ाइल में AndroidManifest.xml नहीं मिला। कृपया असली साइन किया Android .apk अपलोड करें।',
        });
        return;
      }

      if (!fs.existsSync(AUTH_STORE_DIR)) {
        fs.mkdirSync(AUTH_STORE_DIR, { recursive: true });
      }
      const rawNameHeader = String(req.headers['x-apk-filename'] || 'BANA-Designing-Studio.apk');
      let safeName = 'BANA-Designing-Studio.apk';
      try {
        const decoded = path.basename(decodeURIComponent(rawNameHeader)).replace(/[^a-zA-Z0-9._-]/g, '_');
        if (decoded.toLowerCase().endsWith('.apk')) safeName = decoded;
      } catch {
        safeName = 'BANA-Designing-Studio.apk';
      }

      fs.writeFileSync(APK_FILE_PATH, buf);
      const meta: ApkMeta = {
        fileName: safeName,
        sizeBytes: buf.length,
        updatedAt: new Date().toISOString(),
      };
      fs.writeFileSync(APK_META_PATH, JSON.stringify(meta, null, 2));
      res.json({ available: true, ...meta });
    }
  );

  app.delete('/api/admin/apk', async (req, res) => {
    if (!(await isAuthorizedAdminRequest(req))) {
      res.status(401).json({ error: 'एडमिन लॉगिन आवश्यक है।' });
      return;
    }
    if (fs.existsSync(APK_FILE_PATH)) fs.unlinkSync(APK_FILE_PATH);
    if (fs.existsSync(APK_META_PATH)) fs.unlinkSync(APK_META_PATH);
    res.json({ available: false });
  });

  app.get('/api/android-twa-manifest', (req, res) => {
    const host = req.get('host') || 'localhost:3000';
    const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
    const origin = `${proto}://${host}`;
    const twa = readTwaConfig();
    res.setHeader('Content-Disposition', 'attachment; filename="twa-manifest.json"');
    res.json({
      packageId: twa.packageId || 'com.banadesigningstudio.app',
      host,
      name: 'BANA Designing Studio',
      launcherName: 'BANA Studio',
      display: 'standalone',
      themeColor: '#115E59',
      navigationColor: '#115E59',
      backgroundColor: '#FAF9F7',
      enableNotifications: true,
      startUrl: '/',
      iconUrl: `${origin}/pwa-512x512.png`,
      maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
      webManifestUrl: `${origin}/manifest.webmanifest`,
      appVersionName: '1.0.0',
      appVersionCode: 1,
    });
  });

  // AI Curtain Assistant endpoint
  app.post('/api/assistant', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          `AI सेवा अभी कॉन्फ़िगर नहीं है। कृपया सीधे ${STUDIO_CONTACTS.ordersAndCurtains.name} (${STUDIO_CONTACTS.ordersAndCurtains.phone}) को व्हाट्सएप करें या Settings > Secrets में GEMINI_API_KEY जोड़ें।`,
      });
      return;
    }

    const body = req.body as {
      messages?: AssistantMessageInput[];
      activeProduct?: CatalogSummaryItem | null;
      catalog?: CatalogSummaryItem[];
      addonsPricing?: Record<string, unknown>;
    };

    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: 'कृपया अपना प्रश्न लिखें।' });
      return;
    }

    const cleanMessages = body.messages
      .slice(-10)
      .filter(
        (m): m is AssistantMessageInput =>
          Boolean(m) &&
          (m.role === 'user' || m.role === 'assistant') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0
      )
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text.slice(0, 1500) }],
      }));

    if (cleanMessages.length === 0) {
      res.status(400).json({ error: 'मान्य संदेश नहीं मिला।' });
      return;
    }

    const catalogList = Array.isArray(body.catalog) ? body.catalog.slice(0, 30) : [];
    const activeProd = body.activeProduct ?? null;

    const systemInstruction = [
      'आप "BANA Designing Studio (बाना डिज़ाइनिंग स्टूडियो — पचास फीट रोड, काँकरोली, राजसमंद)" के विशेषज्ञ पर्दा व ब्लाइंड्स सलाहकार हैं।',
      'नियम (सख्ती से पालन करें):',
      '1. सेवा क्षेत्र केवल राजसमंद और काँकरोली है।',
      '2. केवल नीचे दिए गए कैटलॉग के पर्दों व ब्लाइंड्स और उन्हीं के दामों का उल्लेख करें। कभी भी कोई नया उत्पाद या मनगढ़ंत दाम न बनाएँ।',
      '3. ग्राहक हिंदी या अंग्रेज़ी जिस भाषा में पूछे, उसी भाषा में छोटे, साफ़ और व्यावहारिक जवाब दें (अधिकतम 4 वाक्य)।',
      '4. बताएँ कि कपड़ा कैसा है, धूप कितनी रोकेगा, किस कमरे में अच्छा लगेगा, धुलाई/सफ़ाई कैसे होगी, और खिड़की के साइज़ के हिसाब से कौन-सी लाइनिंग/स्टाइल ठीक रहेगी।',
      '5. ब्लाइंड्स की विशेषज्ञ जानकारी (ज़रूरत पड़ने पर स्पष्ट समझाएँ):',
      '   • रोमन ब्लाइंड (Roman Blind): कपड़े की साफ़ तहों वाला स्टाइल — ड्रॉइंग रूम, बेडरूम व ऑफिस के लिए; ~85% धूप कंट्रोल; ड्राई क्लीन या वैक्यूम ब्रश/हल्के गीले कपड़े से सफ़ाई।',
      '   • ज़ेब्रा ब्लाइंड (Zebra Blind): दो-परत शीयर+सॉलिड पट्टियाँ (Day-Night) — लिविंग रूम, ऑफिस व स्टडी के लिए; 0% से 85% एडजस्टेबल रोशनी व प्राइवेसी; धोना नहीं पड़ता, डस्टर या नम कपड़े से पोंछें।',
      '   • रोलर ब्लाइंड (Roller Blind): ऊपर एल्युमिनियम रोल में लिपटता है — बेडरूम, ऑफिस (स्क्रीन ग्लेयर रोकने) व किचन विंडो के लिए; 100% ब्लैकआउट व हीट ब्लॉक विकल्प; बहुत आसान रखरखाव (स्पंज/कपड़े से पोंछें)।',
      '6. यदि आप किसी लाइनिंग, स्टाइल (जैसे रोमन ब्लाइंड, ज़ेब्रा ब्लाइंड, रोलर ब्लाइंड या आईलेट), चुन्नट या रॉड विकल्प की सलाह देते हैं, तो सही विकल्प suggestedOptions में भरें ताकि ग्राहक 1 टैप में जोड़ सके।',
      '7. मिलते-जुलते पर्दों/ब्लाइंड्स के लिए similarProductIds में कैटलॉग से 1-3 सटीक id दें।',
      `8. कस्टम नाप या ऑर्डर के लिए recommendWhatsApp को true करें (${STUDIO_CONTACTS.ordersAndCurtains.phone} — ${STUDIO_CONTACTS.ordersAndCurtains.name})।`,
      '',
      activeProd
        ? `वर्तमान उत्पाद:\n${JSON.stringify(activeProd)}`
        : 'ग्राहक सामान्य कैटलॉग देख रहा है।',
      `अतिरिक्त विकल्पों के दाम:\n${JSON.stringify(body.addonsPricing ?? {})}`,
      `सक्रिय कैटलॉग:\n${JSON.stringify(catalogList)}`,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: cleanMessages,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Concise reply in Hindi or English matching customer language.',
              },
              suggestedOptions: {
                type: Type.OBJECT,
                properties: {
                  lining: { type: Type.STRING },
                  style: { type: Type.STRING },
                  fullness: { type: Type.STRING },
                  rodOption: { type: Type.STRING },
                },
              },
              similarProductIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendWhatsApp: { type: Type.BOOLEAN },
            },
            required: ['reply', 'recommendWhatsApp'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('Gemini assistant error:', message);
      res.status(502).json({
        error: `AI असिस्टेंट से अभी उत्तर प्राप्त नहीं हो सका। कृपया व्हाट्सएप (${STUDIO_CONTACTS.ordersAndCurtains.phone}) पर पूछें।`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BANA Designing Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
