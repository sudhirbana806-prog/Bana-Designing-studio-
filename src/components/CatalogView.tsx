import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Download,
  Globe,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  PlayCircle,
  Plus,
  Ruler,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
  ZoomIn,
} from 'lucide-react';
import { STUDIO_CONTACTS } from '../config/contacts';

const HERO_IMAGE_PATH = '/src/assets/images/hero_living_curtains_1796042690166.jpg';
import {
  AppLang,
  CartItem,
  CurtainProduct,
  CurtainStyle,
  CustomerPrivateProfile,
  FabricType,
  FullnessOption,
  LiningOption,
  PriceBreakdown,
  ProductReview,
  RodOption,
  RoomType,
  StoreSettings,
} from '../types';
import {
  ALL_CURTAIN_STYLES,
  getStyleVideoUrl,
  isBlindStyle,
  parseEmbedVideo,
} from '../utils/blinds';
import { compressImageFileToDataUrl } from '../utils/imageUpload';
import { checkServiceArea, ServiceCheckResult } from '../utils/serviceArea';
import {
  buildGeneralWhatsAppUrl,
  buildProductWhatsAppUrl,
  buildTelUrl,
  formatINR,
} from '../utils/whatsapp';
import { SuggestedOptions } from './AIAssistantDrawer';
import { AppPermissionsDropdown } from './AppPermissionsDropdown';
import { CurtainArtwork } from './CurtainArtwork';
import { LocationSelector } from './LocationSelector';

interface CatalogViewProps {
  lang: AppLang;
  onToggleLang: (next: AppLang) => void;
  products: CurtainProduct[];
  settings: StoreSettings;
  savedProfile?: CustomerPrivateProfile | null;
  onSaveProfile?: (patch: Partial<CustomerPrivateProfile>) => void;
  wishlistIds: string[];
  onToggleWishlist: (productId: string) => void;
  productReviews: ProductReview[];
  purchasedProductIds: string[];
  isCustomerAuthenticated: boolean;
  onSubmitProductReview: (payload: {
    productId: string;
    orderId?: string;
    rating: number;
    comment: string;
    photoUrl?: string;
  }) => Promise<void>;
  externalSelectedProduct?: CurtainProduct | null;
  pendingSuggestedOptions?: SuggestedOptions | null;
  onClearExternalProduct?: () => void;
  onClearPendingSuggestions?: () => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onNavigateCustom: (prefill?: {
    fabric: FabricType;
    colorName: string;
    colorHex: string;
    style: CurtainStyle;
    pricePerSqFt?: number;
  }) => void;
  onNavigateBooking: (tab?: 'नाप' | 'इंस्टॉलेशन') => void;
  onOpenAI: (product: CurtainProduct | null) => void;
  onOpenAndroidApp: () => void;
  onNotifyToast: (msg: string) => void;
}

const FABRICS: Array<'सभी' | FabricType> = [
  'सभी',
  'कॉटन',
  'लिनन',
  'वेलवेट',
  'शीयर',
  'ब्लैकआउट',
  'पॉलिएस्टर',
];

const ROOMS: Array<'सभी' | RoomType> = [
  'सभी',
  'ड्रॉइंग रूम',
  'बेडरूम',
  'किचन',
  'ऑफिस',
  'बच्चों का कमरा',
  'बालकनी',
];

const STYLES: Array<'सभी' | CurtainStyle> = ['सभी', ...ALL_CURTAIN_STYLES];

type StyleCategoryGroup =
  | 'all'
  | 'drapes'
  | 'रोमन ब्लाइंड (Roman Blind)'
  | 'ज़ेब्रा ब्लाइंड (Zebra Blind)'
  | 'रोलर ब्लाइंड (Roller Blind)';

type PriceRange = 'all' | 'under1500' | '1500to2500' | 'above2500';
type DimUnit = 'feet' | 'inches' | 'cm';

function toInches(val: number, unit: DimUnit): number {
  if (unit === 'feet') return Math.round(val * 12);
  if (unit === 'cm') return Math.round(val / 2.54);
  return Math.round(val);
}

function fromInches(inches: number, unit: DimUnit): number {
  if (unit === 'feet') return Number((inches / 12).toFixed(1));
  if (unit === 'cm') return Math.round(inches * 2.54);
  return inches;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  lang,
  onToggleLang,
  products,
  settings,
  savedProfile,
  onSaveProfile,
  wishlistIds,
  onToggleWishlist,
  productReviews,
  purchasedProductIds,
  isCustomerAuthenticated,
  onSubmitProductReview,
  externalSelectedProduct,
  pendingSuggestedOptions,
  onClearExternalProduct,
  onClearPendingSuggestions,
  onAddToCart,
  onNavigateCustom,
  onNavigateBooking,
  onOpenAI,
  onOpenAndroidApp,
  onNotifyToast,
}) => {
  const isEn = lang === 'en';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFabric, setSelectedFabric] = useState<'सभी' | FabricType>('सभी');
  const [selectedRoom, setSelectedRoom] = useState<'सभी' | RoomType>('सभी');
  const [selectedStyle, setSelectedStyle] = useState<'सभी' | CurtainStyle>('सभी');
  const [selectedColor, setSelectedColor] = useState<string>('सभी');
  const [wishlistOnly, setWishlistOnly] = useState(false);
  const [styleGroup, setStyleGroup] = useState<StyleCategoryGroup>('all');
  const [priceRange, setPriceRange] = useState<PriceRange>('all');
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [pinQuery, setPinQuery] = useState(
    () =>
      [savedProfile?.address, savedProfile?.city, savedProfile?.pincode]
        .filter(Boolean)
        .join(', ')
  );
  const [pinCheckResult, setPinCheckResult] = useState<ServiceCheckResult | null>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  // Product Detail Page Modal state
  const [activeProduct, setActiveProduct] = useState<CurtainProduct | null>(null);
  const [galleryTab, setGalleryTab] = useState<'photo' | 'elevation' | 'swatch' | 'video'>('photo');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [sizeMode, setSizeMode] = useState<'standard' | 'custom'>('standard');
  const [selectedSizeIndex, setSelectedSizeIndex] = useState(0);
  const [dimUnit, setDimUnit] = useState<DimUnit>('feet');
  const [customWInches, setCustomWInches] = useState(60);
  const [customHInches, setCustomHInches] = useState(84);
  const [lining, setLining] = useState<LiningOption>('बिना लाइनिंग');
  const [styleChoice, setStyleChoice] = useState<CurtainStyle>('आईलेट रिंग्स (Eyelet)');
  const [fullness, setFullness] = useState<FullnessOption>('1.8x मानक चुन्नट');
  const [rodOption, setRodOption] = useState<RodOption>('रॉड नहीं चाहिए');
  const [qty, setQty] = useState(1);

  // Modal Review form state (verified buyer only)
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revPhotoUrl, setRevPhotoUrl] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revError, setRevError] = useState('');

  useEffect(() => {
    if (externalSelectedProduct) {
      openProductModal(externalSelectedProduct);
      onClearExternalProduct?.();
    }
  }, [externalSelectedProduct]);

  useEffect(() => {
    if (pendingSuggestedOptions && activeProduct) {
      if (pendingSuggestedOptions.lining) setLining(pendingSuggestedOptions.lining);
      if (pendingSuggestedOptions.style) setStyleChoice(pendingSuggestedOptions.style);
      if (pendingSuggestedOptions.fullness) setFullness(pendingSuggestedOptions.fullness);
      if (pendingSuggestedOptions.rodOption) setRodOption(pendingSuggestedOptions.rodOption);
      onClearPendingSuggestions?.();
    }
  }, [pendingSuggestedOptions, activeProduct]);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const availableColors = useMemo(
    () => ['सभी', ...Array.from(new Set(activeProducts.map((p) => p.colorName)))],
    [activeProducts]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (wishlistOnly && !wishlistIds.includes(p.id)) return false;
      if (selectedFabric !== 'सभी' && p.fabric !== selectedFabric) return false;
      if (selectedRoom !== 'सभी' && p.room !== selectedRoom) return false;
      if (selectedStyle !== 'सभी' && p.style !== selectedStyle) return false;
      if (selectedColor !== 'सभी' && p.colorName !== selectedColor) return false;
      if (styleGroup === 'drapes' && isBlindStyle(p.style)) return false;
      if (
        styleGroup !== 'all' &&
        styleGroup !== 'drapes' &&
        p.style !== styleGroup
      ) {
        return false;
      }
      if (priceRange === 'under1500' && p.basePrice >= 1500) return false;
      if (priceRange === '1500to2500' && (p.basePrice < 1500 || p.basePrice > 2500)) return false;
      if (priceRange === 'above2500' && p.basePrice <= 2500) return false;
      if (q) {
        const hay = `${p.name} ${p.fabric} ${p.colorName} ${p.room} ${p.style} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeProducts,
    searchQuery,
    wishlistOnly,
    wishlistIds,
    selectedFabric,
    selectedRoom,
    selectedStyle,
    selectedColor,
    styleGroup,
    priceRange,
  ]);

  const openProductModal = (product: CurtainProduct) => {
    setActiveProduct(product);
    setGalleryTab(product.imageUrl ? 'photo' : 'elevation');
    setSizeMode('standard');
    setSelectedSizeIndex(0);
    setLining('बिना लाइनिंग');
    setStyleChoice(product.style);
    setFullness('1.8x मानक चुन्नट');
    setRodOption('रॉड नहीं चाहिए');
    setQty(1);
  };

  const activeVideoUrl = activeProduct
    ? getStyleVideoUrl(styleChoice, settings.styleVideos, activeProduct.videoUrl)
    : '';
  const parsedVideo = activeVideoUrl ? parseEmbedVideo(activeVideoUrl) : null;

  useEffect(() => {
    if (galleryTab === 'video' && !activeVideoUrl && activeProduct) {
      setGalleryTab(activeProduct.imageUrl ? 'photo' : 'elevation');
    }
  }, [activeVideoUrl, galleryTab, activeProduct]);

  // Live Itemized Pricing Calculation inside Product Detail Modal (auto-supports curtains & blinds)
  const productQuote = useMemo(() => {
    if (!activeProduct) return null;
    const { addonsPricing } = settings;
    const blindSelected = isBlindStyle(styleChoice);
    const liningRate = blindSelected ? 0 : (addonsPricing.liningPerSqFt[lining] ?? 0);
    const styleCostPerPanel = addonsPricing.stylePerPanel[styleChoice] ?? 140;
    const pleatsCostPerPanel = blindSelected ? 0 : (addonsPricing.pleatsExtraPerPanel[fullness] ?? 0);
    const rodCost = blindSelected ? 0 : (addonsPricing.rodFlat[rodOption] ?? 0);

    if (sizeMode === 'standard') {
      const stdSize = activeProduct.sizes[selectedSizeIndex] || activeProduct.sizes[0];
      const panels = 1;
      const approxSqFt = 24;
      const fabricCost = stdSize.price;
      const stitchingCost = styleChoice === activeProduct.style ? 0 : styleCostPerPanel;
      const liningCost = Math.round(approxSqFt * liningRate);
      const pleatsCost = pleatsCostPerPanel * panels;
      const unitPrice = fabricCost + stitchingCost + liningCost + pleatsCost + rodCost;
      return {
        unitPrice,
        panels,
        sqFt: approxSqFt,
        sizeWarning: false,
        breakdown: { fabricCost, stitchingCost, liningCost, pleatsCost, rodCost } as PriceBreakdown,
        sizeLabel: `${stdSize.label} (${stdSize.dimensions})`,
      };
    }

    const safeW = Math.max(12, Math.min(260, customWInches || 48));
    const safeH = Math.max(20, Math.min(180, customHInches || 84));
    const sqFt = Number(((safeW * safeH) / 144).toFixed(1));
    const panels = blindSelected ? 1 : safeW >= 44 ? 2 : 1;
    const fullnessMult = blindSelected
      ? 1
      : fullness === '2.2x रिच ड्रेप'
      ? 1.2
      : fullness === '2.0x मध्यम चुन्नट'
      ? 1.1
      : 1;

    const fabricCost = Math.round(sqFt * activeProduct.pricePerSqFt * fullnessMult);
    const stitchingCost = panels * styleCostPerPanel;
    const liningCost = Math.round(sqFt * liningRate);
    const pleatsCost = panels * pleatsCostPerPanel;
    const unitPrice = fabricCost + stitchingCost + liningCost + pleatsCost + rodCost;
    const sizeWarning = safeW < 24 || safeW > 168 || safeH < 36 || safeH > 132;

    return {
      unitPrice,
      panels,
      sqFt,
      sizeWarning,
      breakdown: { fabricCost, stitchingCost, liningCost, pleatsCost, rodCost } as PriceBreakdown,
      sizeLabel: blindSelected
        ? `कस्टम ब्लाइंड ${safeW}" चौ. × ${safeH}" ऊँ. (${sqFt} sq.ft)`
        : `कस्टम ${safeW}" चौ. × ${safeH}" ऊँ. (${panels} पैनल)`,
    };
  }, [
    activeProduct,
    settings,
    sizeMode,
    selectedSizeIndex,
    customWInches,
    customHInches,
    lining,
    styleChoice,
    fullness,
    rodOption,
  ]);

  const handleAddActiveToCart = () => {
    if (!activeProduct || !productQuote) return;
    onAddToCart({
      productId: activeProduct.id,
      name:
        sizeMode === 'custom'
          ? `${activeProduct.name} (कस्टम नाप)`
          : activeProduct.name,
      fabric: activeProduct.fabric,
      colorName: activeProduct.colorName,
      colorHex: activeProduct.colorHex,
      style: styleChoice,
      sizeLabel: productQuote.sizeLabel,
      unitPrice: productQuote.unitPrice,
      quantity: qty,
      imageUrl: activeProduct.imageUrl,
      isCustom: sizeMode === 'custom',
      breakdown: productQuote.breakdown,
      customSpec:
        sizeMode === 'custom'
          ? {
              windowName: activeProduct.name,
              widthInches: customWInches,
              heightInches: customHInches,
              lining,
              fullness,
              rodOption,
              panels: productQuote.panels,
              fabricMeters: Number(
                (((customWInches * 2) / 54) * (customHInches / 39.37)).toFixed(1)
              ),
              breakdown: productQuote.breakdown,
            }
          : undefined,
    });
    setActiveProduct(null);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedFabric('सभी');
    setSelectedRoom('सभी');
    setSelectedStyle('सभी');
    setSelectedColor('सभी');
    setWishlistOnly(false);
    setStyleGroup('all');
    setPriceRange('all');
  };

  const hasActiveFilters =
    searchQuery !== '' ||
    selectedFabric !== 'सभी' ||
    selectedRoom !== 'सभी' ||
    selectedStyle !== 'सभी' ||
    selectedColor !== 'सभी' ||
    wishlistOnly ||
    styleGroup !== 'all' ||
    priceRange !== 'all';

  return (
    <div className="space-y-12 pb-16">
      {/* Slim Dismissible Offer & Discount Banner (<= 40px) */}
      {!bannerDismissed && settings.offerBannerText && (
        <div className="bg-[#115E59] text-white h-10 px-4 flex items-center justify-center gap-4 text-xs">
          <p className="truncate font-medium">{settings.offerBannerText}</p>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText('BANA10');
              onNotifyToast('कूपन कोड BANA10 कॉपी हो गया। कार्ट में लागू करें!');
            }}
            className="underline shrink-0 font-semibold cursor-pointer"
          >
            कॉपी करें
          </button>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="बैनर बंद करें"
            className="text-white/80 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Storefront Hero + Search Bar */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 pt-6 sm:pt-8 space-y-6">
        {/* Top Search, Language Switch & Quick AI / Contact Row */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white border border-[#E5E3DD] rounded-xl p-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? 'Search curtains by fabric (Linen, Velvet, Blackout), room, or color...'
                  : 'कपड़ा (लिनन, वेलवेट, ब्लैकआउट), कमरा या रंग से पर्दे खोजें...'
              }
              className="w-full pl-10 pr-4 py-2 text-sm bg-[#FAF9F7] border border-[#E5E3DD] rounded-lg focus:outline-none focus:border-[#115E59]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleLang(isEn ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#18181B] bg-[#F3F2EE] border border-[#D6D3CD] hover:border-[#18181B] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              aria-label={isEn ? 'Switch to Hindi' : 'अंग्रेज़ी में बदलें'}
            >
              <Globe className="w-3.5 h-3.5 text-[#115E59]" />
              <span>{isEn ? 'हिंदी में देखें' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenAI(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#115E59] bg-[#115E59]/10 hover:bg-[#115E59]/15 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isEn ? 'AI Curtain Advisor' : 'AI पर्दा सलाहकार'}</span>
            </button>
            <a
              href={buildTelUrl(settings.supportPhone)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-[#FAF9F7] border border-[#D6D3CD] hover:border-[#18181B] rounded-lg transition-colors whitespace-nowrap"
            >
              <Phone className="w-3.5 h-3.5 text-[#115E59]" />
              <span>{isEn ? 'Call Shop' : 'कॉल करें'}</span>
            </a>
            <a
              href={buildGeneralWhatsAppUrl(settings.whatsappPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{isEn ? 'WhatsApp' : 'व्हाट्सएप'}</span>
            </a>
            <button
              type="button"
              onClick={onOpenAndroidApp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Android APK' : 'Android ऐप / APK'}</span>
            </button>
          </div>
        </div>

        {/* App Permissions Dropdown (Location, Notifications, Contacts, Messages, Camera) */}
        <AppPermissionsDropdown
          lang={lang}
          savedProfile={savedProfile}
          onSaveProfile={onSaveProfile}
          onNotifyToast={onNotifyToast}
        />

        {/* Hero Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#F3F2EE] border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 lg:p-10">
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-[#18181B]">
                  {STUDIO_CONTACTS.studioName}
                </p>
                <p className="text-xs font-medium text-[#115E59] mt-0.5">
                  {STUDIO_CONTACTS.tagline}
                </p>
              </div>
              <h1 className="text-3xl sm:text-4xl font-semibold leading-[1.2] text-[#18181B]">
                {isEn
                  ? 'Custom Curtains Sized to Your Window, Priced Instantly'
                  : 'अपनी खिड़की का नाप डालें, तुरंत दाम देखें और ऑर्डर करें'}
              </h1>
              <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
                {isEn
                  ? 'Made-to-measure curtains for living rooms, bedrooms, offices & kitchens across Rajsamand & Kankroli — transparent per-sq.ft pricing & direct WhatsApp order routing.'
                  : 'ड्रॉइंग रूम से लेकर किचन और ऑफिस तक — राजसमंद व काँकरोली में हर पर्दे पर प्रति वर्ग फ़ीट साफ़ दाम, AI सलाहकार और सीधे व्हाट्सएप ऑर्डर सुविधा।'}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href="#catalog-grid"
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{isEn ? 'Browse Collection' : 'कलेक्शन देखें'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => onNavigateCustom()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-[#18181B] bg-white border border-[#D6D3CD] hover:border-[#18181B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Ruler className="w-4 h-4" />
                  <span>{isEn ? 'Custom Size Calculator' : 'कस्टम साइज़ कैलकुलेटर'}</span>
                </button>
              </div>
            </div>

            <div className="mt-8 pt-5 border-t border-[#E0DDD5] space-y-1.5 text-xs text-[#52525B]">
              <p className="tabular-nums">
                {isEn ? 'Orders & Stitching' : 'पर्दे व ऑर्डर'}:{' '}
                <span className="font-medium text-[#18181B]">
                  {settings.supportContactName} ({settings.supportPhone})
                </span>
              </p>
              <p className="tabular-nums">
                {isEn ? 'Fitting & Installation' : 'फ़िटिंग व इंस्टॉलेशन'}:{' '}
                <span className="font-medium text-[#18181B]">
                  {settings.installationContactName} ({settings.installationPhone})
                </span>
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-[#E5E3DD] bg-[#E9E5DC] min-h-[260px] sm:min-h-[360px]">
            <img
              src={HERO_IMAGE_PATH}
              alt="बाना डिज़ाइनिंग स्टूडियो (BANA Designing Studio) — आधुनिक लिविंग रूम में लिनन व शीयर पर्दे"
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover lg:h-full"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-6 sm:p-8">
              <p className="text-xs text-white/80">
                {isEn
                  ? 'Rajsamand & Kankroli Home Visit · 50% Advance Option'
                  : 'राजसमंद व काँकरोली होम सर्विस · कस्टम नाप पर 50% एडवांस विकल्प'}
              </p>
              <p className="text-base sm:text-lg font-medium text-white mt-0.5">
                {isEn
                  ? 'Belgian Linen, Rich Velvet & 100% Blackout Drapes'
                  : 'बेल्जियन लिनन, मखमल और 100% ट्रिपल ब्लैकआउट पर्दे'}
              </p>
            </div>
          </div>
        </div>

        {/* Service Area PIN / Locality Checker (Rajsamand & Kankroli only) */}
        <div className="bg-white border border-[#E5E3DD] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-[#115E59]/10 text-[#115E59] rounded-xl shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                {isEn
                  ? 'Check Delivery, Measurement & Fitting Availability'
                  : 'अपने सटीक पते या पिन कोड में सेवा जाँचें'}
              </h2>
              <p className="text-xs text-[#52525B] mt-0.5">
                {isEn
                  ? 'Available only in Rajsamand & Kankroli — browse designs and ask on WhatsApp from anywhere.'
                  : 'सिर्फ़ राजसमंद में उपलब्ध — होम नाप व फ़िटिंग राजसमंद और काँकरोली में, पर आप हर जगह से पर्दे देख व व्हाट्सएप पर पूछ सकते हैं।'}
              </p>
            </div>
          </div>

          <div className="space-y-2.5 lg:min-w-[460px]">
            <LocationSelector
              compact
              label={isEn ? 'Choose Location (GPS / Manual)' : 'लोकेशन चुनें (करंट / मैनुअल)'}
              currentAddress={savedProfile?.address}
              currentCity={savedProfile?.city}
              currentPincode={savedProfile?.pincode}
              onSelectLocation={(loc) => {
                const fullDisplay = [
                  loc.address,
                  loc.city && !loc.address.toLowerCase().includes(loc.city.toLowerCase()) ? loc.city : '',
                  loc.pincode ? loc.pincode : '',
                ]
                  .filter(Boolean)
                  .join(', ');
                setPinQuery(fullDisplay);
                onSaveProfile?.({
                  address: loc.address,
                  city: loc.city,
                  pincode: loc.pincode,
                });
                setPinCheckResult(checkServiceArea(`${loc.address} ${loc.city} ${loc.pincode}`));
              }}
              onChooseManual={() => {
                pinInputRef.current?.focus();
              }}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = pinQuery.trim();
                const pinMatch = cleaned.match(/\b\d{6}\b/);
                if (cleaned) {
                  onSaveProfile?.({
                    address: cleaned,
                    pincode: pinMatch ? pinMatch[0] : savedProfile?.pincode,
                  });
                }
                setPinCheckResult(checkServiceArea(cleaned));
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                ref={pinInputRef}
                type="text"
                value={pinQuery}
                onChange={(e) => setPinQuery(e.target.value)}
                placeholder={
                  isEn
                    ? 'Edit full address (house, road, locality, PIN 313324)'
                    : 'पूरा पता (मकान, सड़क, मोहल्ला, शहर) या पिन कोड (313324) लिखें/बदलें'
                }
                className="flex-1 px-3.5 py-2 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              />
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isEn ? 'Save & Check' : 'पता जाँचें'}
              </button>
            </form>
          </div>
        </div>

        {pinCheckResult && (
          <div
            className={`rounded-xl px-4 py-3 border text-xs flex flex-wrap items-center justify-between gap-3 ${
              pinCheckResult.serviceable
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
            }`}
          >
            <div className="flex items-center gap-2">
              {pinCheckResult.serviceable ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{isEn ? pinCheckResult.messageEn : pinCheckResult.messageHi}</span>
            </div>
            {pinCheckResult.serviceable ? (
              <button
                type="button"
                onClick={() => onNavigateBooking('नाप')}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                {isEn ? 'Book Measurement' : 'नाप बुक करें'}
              </button>
            ) : (
              <a
                href={buildGeneralWhatsAppUrl(
                  settings.whatsappPhone,
                  `नमस्ते BANA Designing Studio! मेरा पता "${pinQuery}" है — कृपया उपलब्धता व पर्दों की जानकारी दें।`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#15803D] underline shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>व्हाट्सएप पर पूछें</span>
              </a>
            )}
          </div>
        )}

        {/* Home Screen Showcase: Blinds & Drapes Categories */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#18181B]">
              {isEn ? 'Curtain & Blinds Types' : 'ब्लाइंड्स और पर्दों के प्रकार'}
            </h2>
            {styleGroup !== 'all' && (
              <button
                type="button"
                onClick={() => setStyleGroup('all')}
                className="text-xs font-medium text-[#115E59] hover:underline cursor-pointer"
              >
                सभी प्रकार देखें
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(
              [
                {
                  id: 'all',
                  title: isEn ? 'All Designs' : 'सभी पर्दे व ब्लाइंड्स',
                  sub: 'संपूर्ण कैटलॉग',
                  count: activeProducts.length,
                },
                {
                  id: 'रोमन ब्लाइंड (Roman Blind)',
                  title: 'रोमन ब्लाइंड',
                  sub: 'तहों वाला मॉडर्न स्टाइल',
                  count: activeProducts.filter((p) => p.style === 'रोमन ब्लाइंड (Roman Blind)').length,
                },
                {
                  id: 'ज़ेब्रा ब्लाइंड (Zebra Blind)',
                  title: 'ज़ेब्रा ब्लाइंड',
                  sub: 'डे-नाइट डुअल पट्टियाँ',
                  count: activeProducts.filter((p) => p.style === 'ज़ेब्रा ब्लाइंड (Zebra Blind)').length,
                },
                {
                  id: 'रोलर ब्लाइंड (Roller Blind)',
                  title: 'रोलर ब्लाइंड',
                  sub: 'कैसेट व 100% ब्लैकआउट',
                  count: activeProducts.filter((p) => p.style === 'रोलर ब्लाइंड (Roller Blind)').length,
                },
                {
                  id: 'drapes',
                  title: 'रॉड / रिंग पर्दे',
                  sub: 'आईलेट, प्लीट व रिपल',
                  count: activeProducts.filter((p) => !isBlindStyle(p.style)).length,
                },
              ] as Array<{ id: StyleCategoryGroup; title: string; sub: string; count: number }>
            ).map((cat) => {
              const active = styleGroup === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setStyleGroup(active ? 'all' : cat.id);
                    setSelectedStyle('सभी');
                    document.getElementById('catalog-grid')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#115E59] text-white border-[#115E59]'
                      : 'bg-white text-[#18181B] border-[#E5E3DD] hover:border-[#115E59]'
                  }`}
                >
                  <p className="text-sm font-semibold truncate">{cat.title}</p>
                  <p
                    className={`text-[11px] mt-0.5 truncate ${
                      active ? 'text-white/85' : 'text-[#71717A]'
                    }`}
                  >
                    {cat.sub} · {cat.count}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Home Screen Room Categories Strip (ड्रॉइंग रूम, बेडरूम, किचन, ऑफिस, बच्चों का कमरा, बालकनी) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {ROOMS.filter((r): r is RoomType => r !== 'सभी').map((room) => {
            const count = activeProducts.filter((p) => p.room === room).length;
            const active = selectedRoom === room;
            return (
              <button
                key={room}
                type="button"
                onClick={() => {
                  setSelectedRoom(active ? 'सभी' : room);
                  document.getElementById('catalog-grid')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#115E59] text-white border-[#115E59]'
                    : 'bg-white text-[#18181B] border-[#E5E3DD] hover:border-[#115E59]'
                }`}
              >
                <p className="text-sm font-semibold truncate">{room}</p>
                <p
                  className={`text-xs mt-0.5 tabular-nums ${
                    active ? 'text-white/80' : 'text-[#71717A]'
                  }`}
                >
                  {count} {isEn ? 'designs' : 'डिज़ाइन'}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Catalog Filter & Grid Section */}
      <section id="catalog-grid" className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E3DD] pb-4">
          <div>
            <p className="text-xs text-[#52525B]">
              {isEn
                ? 'New & Popular Curtains · Per Sq.Ft & Standard Sizes'
                : 'नए और लोकप्रिय पर्दे · प्रति वर्ग फ़ीट व स्टैंडर्ड साइज़'}
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#18181B] mt-1">
              {isEn
                ? `Curtain Catalog (${filteredProducts.length})`
                : `पर्दों का कैटलॉग (${filteredProducts.length})`}
            </h2>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-medium text-[#115E59] hover:underline self-start sm:self-auto cursor-pointer"
            >
              सभी फ़िल्टर हटाएँ
            </button>
          )}
        </div>

        {/* Filter Controls */}
        <div className="bg-[#F3F2EE] border border-[#E5E3DD] rounded-xl p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs text-[#52525B] mb-1">कमरे का प्रकार</label>
              <select
                value={selectedRoom}
                onChange={(e) => setSelectedRoom(e.target.value as 'सभी' | RoomType)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              >
                {ROOMS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#52525B] mb-1">कपड़ा (Fabric)</label>
              <select
                value={selectedFabric}
                onChange={(e) => setSelectedFabric(e.target.value as 'सभी' | FabricType)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              >
                {FABRICS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#52525B] mb-1">रंग (Color)</label>
              <select
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              >
                {availableColors.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#52525B] mb-1">प्रकार / सिलाई स्टाइल</label>
              <select
                value={selectedStyle}
                onChange={(e) => setSelectedStyle(e.target.value as 'सभी' | CurtainStyle)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              >
                {STYLES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#52525B] mb-1">दाम की सीमा</label>
              <select
                value={priceRange}
                onChange={(e) => setPriceRange(e.target.value as PriceRange)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              >
                <option value="all">सभी दाम</option>
                <option value="under1500">₹1,500 से कम</option>
                <option value="1500to2500">₹1,500 – ₹2,500</option>
                <option value="above2500">₹2,500 से अधिक</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#71717A] mr-1" />
              {FABRICS.map((fab) => (
                <button
                  key={fab}
                  type="button"
                  onClick={() => setSelectedFabric(fab)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedFabric === fab
                      ? 'bg-[#18181B] text-white'
                      : 'bg-white text-[#52525B] border border-[#E5E3DD] hover:text-[#18181B]'
                  }`}
                >
                  {fab}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setWishlistOnly((w) => !w)}
              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                wishlistOnly
                  ? 'bg-[#DC2626] text-white border-[#DC2626]'
                  : 'bg-white text-[#18181B] border-[#D6D3CD] hover:border-[#DC2626]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${wishlistOnly ? 'fill-current' : 'text-[#DC2626]'}`} />
              <span>पसंदीदा सूची ({wishlistIds.length})</span>
            </button>
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#E5E3DD] rounded-2xl p-12 text-center space-y-3">
            <p className="text-base font-medium text-[#18181B]">
              {wishlistOnly
                ? 'आपकी पसंदीदा सूची (❤️) अभी खाली है।'
                : 'इस फ़िल्टर में कोई पर्दा नहीं मिला।'}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[42px] px-4 py-2 text-xs font-medium text-white bg-[#115E59] rounded-lg cursor-pointer"
            >
              फ़िल्टर रीसेट करें
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {filteredProducts.map((product) => {
              const isWishlisted = wishlistIds.includes(product.id);
              const prodReviews = productReviews.filter((r) => r.productId === product.id);
              const avgStars =
                prodReviews.length > 0
                  ? (prodReviews.reduce((s, r) => s + r.rating, 0) / prodReviews.length).toFixed(1)
                  : null;
              return (
              <article
                key={product.id}
                className="group bg-white border border-[#E5E3DD] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F1EFEA]">
                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="w-full h-full text-left cursor-pointer block"
                  >
                    <CurtainArtwork
                      name={product.name}
                      imageUrl={product.imageUrl}
                      colorHex={product.colorHex}
                      style={product.style}
                      pattern={product.pattern}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWishlist(product.id);
                    }}
                    aria-label={isWishlisted ? 'पसंदीदा से हटाएँ' : 'पसंदीदा में सहेजें'}
                    className={`absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center border shadow-sm transition-colors cursor-pointer ${
                      isWishlisted
                        ? 'bg-[#DC2626] text-white border-[#DC2626]'
                        : 'bg-white/95 text-[#18181B] border-[#E5E3DD] hover:text-[#DC2626]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                  </button>
                  {avgStars && (
                    <div className="absolute bottom-3 left-3 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/95 text-[11px] font-semibold text-[#18181B] border border-[#E5E3DD] shadow-sm tabular-nums">
                      <Star className="w-3 h-3 text-[#D97706] fill-current" />
                      <span>{avgStars}</span>
                      <span className="text-[#71717A] font-normal">({prodReviews.length})</span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#71717A]">
                      <span className="truncate">
                        {product.fabric} · {product.room}
                        {product.isNew ? ' · नया' : ''}
                      </span>
                      <span className="inline-flex items-center gap-1.5 shrink-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-black/15"
                          style={{ backgroundColor: product.colorHex }}
                          aria-hidden="true"
                        />
                        <span>{product.colorName}</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openProductModal(product)}
                      className="text-left w-full cursor-pointer"
                    >
                      <h3 className="text-base font-semibold text-[#18181B] group-hover:text-[#115E59] transition-colors">
                        {product.name}
                      </h3>
                    </button>

                    <p className="text-xs text-[#52525B] line-clamp-2 leading-relaxed">
                      {product.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#F0EEE9] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-[#71717A] tabular-nums">
                        कस्टम: ₹{product.pricePerSqFt}/sq.ft
                      </p>
                      <p className="text-base font-semibold text-[#18181B] tabular-nums">
                        {formatINR(product.basePrice)}{' '}
                        <span className="text-xs font-normal text-[#71717A]">से</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenAI(product)}
                        title="इस पर्दे के बारे में AI से पूछें"
                        aria-label={`${product.name} के बारे में AI से पूछें`}
                        className="p-2 text-[#115E59] bg-[#115E59]/10 hover:bg-[#115E59]/20 rounded-lg transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>
                      <a
                        href={buildProductWhatsAppUrl(
                          settings.whatsappPhone,
                          product,
                          product.sizes[0]?.label,
                          product.basePrice,
                          savedProfile
                            ? {
                                address: savedProfile.address,
                                city: savedProfile.city,
                                pincode: savedProfile.pincode,
                              }
                            : undefined
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="व्हाट्सएप पर पूछें"
                        aria-label={`${product.name} के बारे में व्हाट्सएप पर पूछें`}
                        className="p-2 text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] hover:bg-[#DCFCE7] rounded-lg transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openProductModal(product)}
                        className="min-h-[40px] inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>साइज़ चुनें</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Curtain Detail Page Modal with Multi-Photo Gallery, Zoom, Custom Size, Add-ons, AI Assistant & WhatsApp */}
      {activeProduct && productQuote && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={activeProduct.name}
        >
          <div className="bg-white border border-[#E5E3DD] rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Multi-View Gallery + Zoom + Care Info */}
            <div className="lg:col-span-5 bg-[#FAF9F7] border-b lg:border-b-0 lg:border-r border-[#E5E3DD] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[#E5E3DD] bg-[#F1EFEA]">
                  {galleryTab === 'video' && parsedVideo ? (
                    parsedVideo.kind === 'direct' ? (
                      <video
                        key={parsedVideo.src}
                        src={parsedVideo.src}
                        controls
                        autoPlay
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-contain bg-black"
                      />
                    ) : (
                      <iframe
                        src={parsedVideo.src}
                        title={`${activeProduct.name} डेमो वीडियो`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="w-full h-full border-0 bg-black"
                      />
                    )
                  ) : galleryTab === 'photo' && activeProduct.imageUrl ? (
                    <CurtainArtwork
                      name={activeProduct.name}
                      imageUrl={activeProduct.imageUrl}
                      colorHex={activeProduct.colorHex}
                      style={styleChoice}
                      pattern={activeProduct.pattern}
                      className="w-full h-full"
                    />
                  ) : galleryTab === 'swatch' ? (
                    <div
                      className="w-full h-full flex flex-col items-center justify-center p-6 text-center"
                      style={{ backgroundColor: activeProduct.colorHex }}
                    >
                      <div className="bg-white/90 backdrop-blur-sm px-4 py-3 rounded-xl text-xs text-[#18181B] space-y-1">
                        <p className="font-semibold">
                          {activeProduct.fabric} · {activeProduct.colorName}
                        </p>
                        <p className="tabular-nums">
                          {activeProduct.gsm} GSM · {activeProduct.opacity}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <CurtainArtwork
                      name={activeProduct.name}
                      colorHex={activeProduct.colorHex}
                      style={styleChoice}
                      pattern={activeProduct.pattern}
                      className="w-full h-full"
                    />
                  )}

                  {galleryTab !== 'video' && (
                    <button
                      type="button"
                      onClick={() => setZoomOpen(true)}
                      aria-label="फ़ोटो ज़ूम करें"
                      className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/95 text-[#18181B] border border-[#D6D3CD] rounded-lg shadow-sm cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>ज़ूम</span>
                    </button>
                  )}
                </div>

                {/* Gallery Thumbnails (includes explanatory video tap button ONLY when video exists) */}
                <div className={`grid gap-2 ${activeVideoUrl ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
                  {activeProduct.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setGalleryTab('photo')}
                      className={`py-2 px-2 text-xs font-medium rounded-lg border cursor-pointer ${
                        galleryTab === 'photo'
                          ? 'border-[#115E59] bg-white text-[#115E59]'
                          : 'border-[#E5E3DD] bg-white/60 text-[#52525B]'
                      }`}
                    >
                      असली फ़ोटो
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setGalleryTab('elevation')}
                    className={`py-2 px-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      galleryTab === 'elevation'
                        ? 'border-[#115E59] bg-white text-[#115E59]'
                        : 'border-[#E5E3DD] bg-white/60 text-[#52525B]'
                    }`}
                  >
                    खिड़की ड्रेप व्यू
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryTab('swatch')}
                    className={`py-2 px-2 text-xs font-medium rounded-lg border cursor-pointer ${
                      galleryTab === 'swatch'
                        ? 'border-[#115E59] bg-white text-[#115E59]'
                        : 'border-[#E5E3DD] bg-white/60 text-[#52525B]'
                    }`}
                  >
                    रंग व टेक्सचर
                  </button>
                  {activeVideoUrl && (
                    <button
                      type="button"
                      onClick={() => setGalleryTab('video')}
                      className={`inline-flex items-center justify-center gap-1 py-2 px-2 text-xs font-medium rounded-lg border cursor-pointer ${
                        galleryTab === 'video'
                          ? 'border-[#115E59] bg-[#115E59] text-white'
                          : 'border-[#115E59]/40 bg-[#115E59]/10 text-[#115E59]'
                      }`}
                    >
                      <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>डेमो वीडियो</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Washing & Care + AI Button */}
              <div className="space-y-3 pt-3 border-t border-[#E5E3DD]">
                <div className="text-xs space-y-1">
                  <p className="font-semibold text-[#18181B]">धुलाई व देखभाल की जानकारी</p>
                  <p className="text-[#52525B] leading-relaxed">{activeProduct.washingCare}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAI(activeProduct)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#115E59] bg-white border border-[#115E59] hover:bg-[#115E59]/5 rounded-lg transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>AI असिस्टेंट: इस पर्दे के बारे में पूछें</span>
                </button>
              </div>
            </div>

            {/* Right: Size Selection, Extra Options, Itemized Price Breakdown & Buy */}
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#71717A]">
                      {activeProduct.fabric} · {activeProduct.room} · {activeProduct.opacity}
                    </p>
                    <h3 className="text-2xl font-semibold text-[#18181B] mt-1 font-display">
                      {activeProduct.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleWishlist(activeProduct.id)}
                      aria-label="पसंदीदा सूची में जोड़ें/हटाएँ"
                      className={`p-2 rounded-lg border cursor-pointer ${
                        wishlistIds.includes(activeProduct.id)
                          ? 'bg-[#DC2626] text-white border-[#DC2626]'
                          : 'bg-white text-[#18181B] border-[#E5E3DD] hover:text-[#DC2626]'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          wishlistIds.includes(activeProduct.id) ? 'fill-current' : ''
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveProduct(null)}
                      aria-label="बंद करें"
                      className="p-2 text-[#71717A] hover:text-[#18181B] hover:bg-[#F3F2EE] rounded-lg cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                  {activeProduct.description}
                </p>

                {/* Standard vs Custom Size Toggle */}
                <div className="grid grid-cols-2 p-1 bg-[#F3F2EE] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSizeMode('standard')}
                    className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      sizeMode === 'standard'
                        ? 'bg-white text-[#18181B] shadow-sm'
                        : 'text-[#52525B]'
                    }`}
                  >
                    स्टैंडर्ड साइज़ (4/5/7/9 फ़ीट)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSizeMode('custom')}
                    className={`py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      sizeMode === 'custom'
                        ? 'bg-white text-[#18181B] shadow-sm'
                        : 'text-[#52525B]'
                    }`}
                  >
                    कस्टम साइज़ डालें (₹{activeProduct.pricePerSqFt}/sq.ft)
                  </button>
                </div>

                {sizeMode === 'standard' ? (
                  <div className="grid grid-cols-2 gap-2">
                    {activeProduct.sizes.map((sz, idx) => (
                      <button
                        key={sz.label}
                        type="button"
                        onClick={() => setSelectedSizeIndex(idx)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          selectedSizeIndex === idx
                            ? 'border-[#115E59] bg-[#115E59]/5'
                            : 'border-[#E5E3DD] hover:border-[#A1A1AA]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[#18181B]">{sz.label}</span>
                          {selectedSizeIndex === idx && (
                            <Check className="w-3.5 h-3.5 text-[#115E59]" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#71717A] tabular-nums mt-0.5">
                          {sz.dimensions} · {formatINR(sz.price)}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#18181B]">नाप की इकाई:</span>
                      <div className="flex gap-1 bg-white border border-[#E5E3DD] p-0.5 rounded-lg">
                        {(
                          [
                            { id: 'feet', label: 'फ़ीट (ft)' },
                            { id: 'inches', label: 'इंच (in)' },
                            { id: 'cm', label: 'सेमी (cm)' },
                          ] as const
                        ).map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setDimUnit(u.id)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                              dimUnit === u.id
                                ? 'bg-[#115E59] text-white'
                                : 'text-[#52525B]'
                            }`}
                          >
                            {u.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-[#52525B] mb-1">
                          चौड़ाई ({dimUnit})
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={1}
                          value={fromInches(customWInches, dimUnit)}
                          onChange={(e) =>
                            setCustomWInches(toInches(parseFloat(e.target.value) || 0, dimUnit))
                          }
                          className="w-full px-3 py-2 text-sm tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#52525B] mb-1">
                          ऊँचाई ({dimUnit})
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min={1}
                          value={fromInches(customHInches, dimUnit)}
                          onChange={(e) =>
                            setCustomHInches(toInches(parseFloat(e.target.value) || 0, dimUnit))
                          }
                          className="w-full px-3 py-2 text-sm tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
                        />
                      </div>
                    </div>

                    {productQuote.sizeWarning && (
                      <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-3 flex items-start gap-2.5 text-xs text-[#92400E]">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p>
                            यह नाप सामान्य खिड़की से बहुत छोटा या बड़ा लग रहा है। सटीक फ़िटिंग के लिए घर पर नाप बुक करना बेहतर रहेगा।
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProduct(null);
                              onNavigateBooking('नाप');
                            }}
                            className="font-semibold underline cursor-pointer"
                          >
                            घर पर नाप बुक करें
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Extra Add-ons: Lining, Style, Pleats, Rod */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#52525B] mb-1">
                      लाइनिंग (अस्तर)
                    </label>
                    <select
                      value={lining}
                      onChange={(e) => setLining(e.target.value as LiningOption)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                    >
                      {(Object.keys(settings.addonsPricing.liningPerSqFt) as LiningOption[]).map(
                        (opt) => (
                          <option key={opt} value={opt}>
                            {opt} (+₹{settings.addonsPricing.liningPerSqFt[opt]}/sq.ft)
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#52525B] mb-1">
                      रिंग / रॉड पॉकेट / प्लीट स्टाइल
                    </label>
                    <select
                      value={styleChoice}
                      onChange={(e) => setStyleChoice(e.target.value as CurtainStyle)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                    >
                      {(Object.keys(settings.addonsPricing.stylePerPanel) as CurtainStyle[]).map(
                        (st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#52525B] mb-1">
                      चुन्नट (Pleats) की संख्या
                    </label>
                    <select
                      value={fullness}
                      onChange={(e) => setFullness(e.target.value as FullnessOption)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                    >
                      {(
                        Object.keys(settings.addonsPricing.pleatsExtraPerPanel) as FullnessOption[]
                      ).map((pl) => (
                        <option key={pl} value={pl}>
                          {pl} (+₹{settings.addonsPricing.pleatsExtraPerPanel[pl]}/पैनल)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#52525B] mb-1">
                      पर्दे के साथ रॉड चाहिए?
                    </label>
                    <select
                      value={rodOption}
                      onChange={(e) => setRodOption(e.target.value as RodOption)}
                      className="w-full px-3 py-2 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                    >
                      {(Object.keys(settings.addonsPricing.rodFlat) as RodOption[]).map((rd) => (
                        <option key={rd} value={rd}>
                          {rd} {settings.addonsPricing.rodFlat[rd] > 0 ? `(+₹${settings.addonsPricing.rodFlat[rd]})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Transparent Separate Breakdown */}
                <div className="bg-[#F3F2EE] border border-[#E5E3DD] rounded-xl p-3.5 text-xs space-y-1">
                  <div className="flex justify-between text-[#52525B]">
                    <span>कपड़ा ({productQuote.sizeLabel})</span>
                    <span className="tabular-nums text-[#18181B]">
                      {formatINR(productQuote.breakdown.fabricCost)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#52525B]">
                    <span>सिलाई व प्लीट्स ({styleChoice.split(' ')[0]})</span>
                    <span className="tabular-nums text-[#18181B]">
                      {formatINR(
                        productQuote.breakdown.stitchingCost + productQuote.breakdown.pleatsCost
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#52525B]">
                    <span>अतिरिक्त (लाइनिंग + रॉड)</span>
                    <span className="tabular-nums text-[#18181B]">
                      {formatINR(
                        productQuote.breakdown.liningCost + productQuote.breakdown.rodCost
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-sm text-[#115E59] pt-1.5 border-t border-[#D6D3CD]">
                    <span>कुल दाम ({qty} सेट)</span>
                    <span className="tabular-nums">{formatINR(productQuote.unitPrice * qty)}</span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5 pt-2">
                <div className="flex items-center gap-3">
                  <div className="inline-flex items-center border border-[#D6D3CD] rounded-lg">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="px-3 py-2 text-sm font-medium hover:bg-[#F3F2EE] cursor-pointer"
                    >
                      −
                    </button>
                    <span className="px-3 py-2 text-sm font-medium tabular-nums">{qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(20, q + 1))}
                      className="px-3 py-2 text-sm font-medium hover:bg-[#F3F2EE] cursor-pointer"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={activeProduct.stock <= 0}
                    onClick={handleAddActiveToCart}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:bg-[#A1A1AA] rounded-lg transition-colors cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>कार्ट में जोड़ें</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={buildProductWhatsAppUrl(
                      settings.whatsappPhone,
                      activeProduct,
                      productQuote.sizeLabel,
                      productQuote.unitPrice,
                      savedProfile
                        ? {
                            address: savedProfile.address,
                            city: savedProfile.city,
                            pincode: savedProfile.pincode,
                          }
                        : undefined
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>व्हाट्सएप पर पूछें</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      const prod = activeProduct;
                      setActiveProduct(null);
                      onNavigateCustom({
                        fabric: prod.fabric,
                        colorName: prod.colorName,
                        colorHex: prod.colorHex,
                        style: styleChoice,
                        pricePerSqFt: prod.pricePerSqFt,
                      });
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-[#18181B] bg-[#F3F2EE] hover:bg-[#E7E5DF] rounded-lg cursor-pointer"
                  >
                    <Ruler className="w-4 h-4" />
                    <span>पूरा कस्टम कैलकुलेटर खोलें</span>
                  </button>
                </div>

                {/* Verified Buyer Reviews & Photo Upload */}
                {(() => {
                  const prodReviews = productReviews.filter((r) => r.productId === activeProduct.id);
                  const isVerifiedBuyer =
                    isCustomerAuthenticated && purchasedProductIds.includes(activeProduct.id);
                  return (
                    <div className="pt-4 mt-2 border-t border-[#E5E3DD] space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-[#18181B]">
                          ग्राहक रेटिंग व फ़ोटो रिव्यू ({prodReviews.length})
                        </p>
                        {prodReviews.length > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#D97706] tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            {(
                              prodReviews.reduce((s, r) => s + r.rating, 0) / prodReviews.length
                            ).toFixed(1)}
                            /5
                          </span>
                        )}
                      </div>

                      {prodReviews.length === 0 ? (
                        <p className="text-xs text-[#71717A]">
                          अभी इस पर्दे पर कोई रिव्यू नहीं है। खरीदारी व इंस्टॉलेशन के बाद रिव्यू जोड़ें।
                        </p>
                      ) : (
                        <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
                          {prodReviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="p-3 rounded-xl bg-[#FAF9F7] border border-[#E5E3DD] space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#18181B]">
                                  {rev.customerName}{' '}
                                  <span className="text-[10px] font-medium text-[#15803D]">
                                    (सत्यापित खरीदार ✓)
                                  </span>
                                </span>
                                <span className="text-[11px] text-[#71717A] tabular-nums">
                                  {rev.createdAt}
                                </span>
                              </div>
                              <div className="flex items-center gap-0.5 text-[#D97706]">
                                {Array.from({ length: rev.rating }).map((_, idx) => (
                                  <Star key={idx} className="w-3 h-3 fill-current" />
                                ))}
                              </div>
                              <p className="text-[#52525B] leading-relaxed">{rev.comment}</p>
                              {rev.photoUrl && (
                                <img
                                  src={rev.photoUrl}
                                  alt={`${rev.customerName} की लगाई हुई पर्दा फ़ोटो`}
                                  className="w-20 h-16 object-cover rounded-lg border border-[#D6D3CD] mt-1"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {isVerifiedBuyer ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (!revComment.trim()) return;
                            setRevError('');
                            setRevSubmitting(true);
                            try {
                              await onSubmitProductReview({
                                productId: activeProduct.id,
                                rating: revRating,
                                comment: revComment.trim(),
                                photoUrl: revPhotoUrl || undefined,
                              });
                              setRevComment('');
                              setRevPhotoUrl('');
                            } catch (err: unknown) {
                              setRevError(
                                err instanceof Error ? err.message : 'रिव्यू सेव नहीं हो सका।'
                              );
                            } finally {
                              setRevSubmitting(false);
                            }
                          }}
                          className="bg-[#F3F2EE] border border-[#E5E3DD] rounded-xl p-3 space-y-2"
                        >
                          <p className="text-[11px] font-semibold text-[#18181B]">
                            अपनी रेटिंग व घर में लगे पर्दे की फ़ोटो साझा करें:
                          </p>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => setRevRating(s)}
                                className="p-0.5 cursor-pointer"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    s <= revRating
                                      ? 'text-[#D97706] fill-current'
                                      : 'text-[#D4D4D8]'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                          {revError && (
                            <p className="text-[11px] text-[#DC2626]">{revError}</p>
                          )}
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              required
                              value={revComment}
                              onChange={(e) => setRevComment(e.target.value)}
                              placeholder="कपड़ा, सिलाई व फ़िटिंग कैसी लगी?"
                              className="flex-1 min-w-[160px] px-3 py-1.5 text-xs bg-white border border-[#D6D3CD] rounded-lg"
                            />
                            <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#115E59] bg-white border border-[#D6D3CD] rounded-lg cursor-pointer">
                              <Camera className="w-3.5 h-3.5" />
                              <span>{revPhotoUrl ? 'फ़ोटो ✓' : 'फ़ोटो'}</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  try {
                                    const compressed = await compressImageFileToDataUrl(f);
                                    setRevPhotoUrl(compressed);
                                  } catch (err: unknown) {
                                    setRevError(
                                      err instanceof Error ? err.message : 'फ़ोटो त्रुटि'
                                    );
                                  } finally {
                                    e.target.value = '';
                                  }
                                }}
                                className="sr-only"
                              />
                            </label>
                            <button
                              type="submit"
                              disabled={revSubmitting}
                              className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#115E59] rounded-lg cursor-pointer"
                            >
                              {revSubmitting ? 'भेज रहे हैं...' : 'सबमिट'}
                            </button>
                          </div>
                        </form>
                      ) : (
                        <p className="text-[11px] text-[#71717A] bg-[#FAF9F7] border border-[#E5E3DD] rounded-lg px-3 py-2">
                          केवल इस पर्दे के सत्यापित खरीदार (जिन्होंने इसे ऑर्डर किया है) ही रेटिंग व फ़ोटो रिव्यू लिख सकते हैं।
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Zoom Lightbox */}
      {zoomOpen && activeProduct && (
        <div
          className="fixed inset-0 z-[70] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label="ज़ूम बंद करें"
            className="absolute top-4 right-4 p-2 bg-white rounded-full text-[#18181B] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div
            className="max-w-3xl w-full aspect-[4/3] rounded-2xl overflow-hidden bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <CurtainArtwork
              name={activeProduct.name}
              imageUrl={activeProduct.imageUrl}
              colorHex={activeProduct.colorHex}
              style={styleChoice}
              pattern={activeProduct.pattern}
              className="w-full h-full"
            />
          </div>
        </div>
      )}
    </div>
  );
};
