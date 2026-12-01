export type FabricType =
  | 'कॉटन'
  | 'लिनन'
  | 'वेलवेट'
  | 'शीयर'
  | 'ब्लैकआउट'
  | 'पॉलिएस्टर';

export type CurtainStyle =
  | 'आईलेट रिंग्स (Eyelet)'
  | 'रॉड पॉकेट (Rod Pocket)'
  | 'पिंच प्लीट (Pinch Pleat)'
  | 'रिपल फ़ोल्ड (Ripple Fold)'
  | 'रोमन ब्लाइंड (Roman Blind)'
  | 'ज़ेब्रा ब्लाइंड (Zebra Blind)'
  | 'रोलर ब्लाइंड (Roller Blind)';

export type VideoStyleCategory = 'rodDrape' | 'romanBlind' | 'zebraBlind' | 'rollerBlind';

export interface StyleVideosConfig {
  rodDrape?: string;
  romanBlind?: string;
  zebraBlind?: string;
  rollerBlind?: string;
}

export type RoomType =
  | 'ड्रॉइंग रूम'
  | 'बेडरूम'
  | 'किचन'
  | 'ऑफिस'
  | 'बच्चों का कमरा'
  | 'बालकनी';

export type OrderStatus =
  | 'ऑर्डर मिला'
  | 'नाप की पुष्टि'
  | 'सिलाई शुरू'
  | 'सिलाई पूरी'
  | 'डिलीवरी के लिए निकला'
  | 'डिलीवर हुआ'
  | 'इंस्टॉलेशन पूरा';

export type PaymentMethod =
  | 'UPI'
  | 'कार्ड'
  | 'नेट बैंकिंग'
  | 'कैश ऑन डिलीवरी';

export type PaymentPlan =
  | 'पूरा भुगतान'
  | '50% एडवांस + 50% डिलीवरी पर'
  | 'कैश ऑन डिलीवरी';

export type BookingType = 'नाप' | 'इंस्टॉलेशन';

export type BookingStatus = 'निर्धारित' | 'टेक्नीशियन असाइन' | 'पूर्ण हुआ';

export type LiningOption =
  | 'बिना लाइनिंग'
  | 'कॉटन लाइनिंग'
  | '100% ब्लैकआउट लाइनिंग';

export type FullnessOption =
  | '1.8x मानक चुन्नट'
  | '2.0x मध्यम चुन्नट'
  | '2.2x रिच ड्रेप';

export type RodOption =
  | 'रॉड नहीं चाहिए'
  | 'स्टेनलेस स्टील रॉड'
  | 'ब्रश्ड ब्रास रॉड'
  | 'डबल चैनल ट्रैक';

export interface SizeOption {
  label: string;
  dimensions: string;
  price: number;
}

export interface CurtainProduct {
  id: string;
  name: string;
  fabric: FabricType;
  colorName: string;
  colorHex: string;
  style: CurtainStyle;
  room: RoomType;
  sizes: SizeOption[];
  basePrice: number;
  pricePerSqFt: number;
  stock: number;
  active: boolean;
  gsm: number;
  opacity: string;
  washingCare: string;
  aiNotes: string;
  description: string;
  imageUrl?: string;
  videoUrl?: string;
  pattern: 'solid' | 'woven' | 'jacquard' | 'sheer' | 'striped';
  featured?: boolean;
  isNew?: boolean;
}

export interface PriceBreakdown {
  fabricCost: number;
  stitchingCost: number;
  liningCost: number;
  pleatsCost: number;
  rodCost: number;
}

export interface CustomCurtainSpec {
  windowName: string;
  widthInches: number;
  heightInches: number;
  lining: LiningOption;
  fullness: FullnessOption;
  rodOption: RodOption;
  panels: number;
  fabricMeters: number;
  breakdown: PriceBreakdown;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  fabric: FabricType;
  colorName: string;
  colorHex: string;
  style: CurtainStyle;
  sizeLabel: string;
  unitPrice: number;
  quantity: number;
  imageUrl?: string;
  isCustom: boolean;
  customSpec?: CustomCurtainSpec;
  breakdown?: PriceBreakdown;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  timestamp: string;
  note: string;
}

export interface Order {
  id: string;
  userId?: string;
  createdAt: string;
  customerName: string;
  phone: string;
  email: string;
  address: string;
  city?: string;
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
  measurementRequested?: boolean;
  preferredVisitDate?: string;
  items: CartItem[];
  subtotal: number;
  total: number;
  status: OrderStatus;
  statusHistory: OrderStatusEvent[];
  rating?: number;
  review?: string;
}

export interface Booking {
  id: string;
  userId?: string;
  type: BookingType;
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
  measuredWidthInches?: number;
  measuredHeightInches?: number;
  rating?: number;
  review?: string;
  status: BookingStatus;
  createdAt: string;
}

export interface CustomerPrivateProfile {
  userId: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  pincode?: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  category: 'order' | 'booking' | 'admin';
  referenceId?: string;
}

export interface DeliveryZone {
  id: string;
  name: string;
  fee: number;
  freeAbove: number;
  etaDays: string;
}

export interface AddonsPricing {
  liningPerSqFt: Record<LiningOption, number>;
  stylePerPanel: Record<CurtainStyle, number>;
  rodFlat: Record<RodOption, number>;
  pleatsExtraPerPanel: Record<FullnessOption, number>;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'flat';
  value: number;
  minOrder: number;
  active: boolean;
  expiresAt?: string;
  maxUses?: number;
  usedCount?: number;
}

export interface ProductReview {
  id: string;
  productId: string;
  orderId: string;
  customerName: string;
  rating: number;
  comment: string;
  photoUrl?: string;
  createdAt: string;
  verifiedBuyer: boolean;
}

export type AppLang = 'hi' | 'en';

export interface StoreSettings {
  storeName: string;
  supportContactName: string;
  supportPhone: string;
  whatsappPhone: string;
  installationContactName: string;
  installationPhone: string;
  email: string;
  shopAddress: string;
  offerBannerText: string;
  customReturnPolicy: string;
  customReturnPolicyNotes?: string;
  aboutUsText?: string;
  deliveryZones: DeliveryZone[];
  addonsPricing: AddonsPricing;
  coupons: Coupon[];
  styleVideos?: StyleVideosConfig;
  apkVersion?: string;
  apkDownloadUrl?: string;
  apkReleaseNotes?: string;
  androidPackageId?: string;
  androidSha256?: string;
}

export type AppView = 'catalog' | 'custom' | 'booking' | 'tracking' | 'info' | 'admin';
