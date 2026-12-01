import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, MessageCircle, Ruler, ShoppingBag, Sparkles } from 'lucide-react';
import {
  CartItem,
  CurtainStyle,
  FabricType,
  FullnessOption,
  LiningOption,
  RodOption,
  StoreSettings,
} from '../types';
import { buildGeneralWhatsAppUrl, formatINR } from '../utils/whatsapp';
import { isBlindStyle } from '../utils/blinds';

interface CustomOrderCalculatorProps {
  settings: StoreSettings;
  prefill?: {
    fabric: FabricType;
    colorName: string;
    colorHex: string;
    style: CurtainStyle;
    pricePerSqFt?: number;
  } | null;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onBookMeasurement: () => void;
  onOpenAI: () => void;
}

const FABRIC_RATES: Record<FabricType, { rateSqFt: number; note: string }> = {
  शीयर: { rateSqFt: 42, note: 'हल्का पारदर्शी वील' },
  कॉटन: { rateSqFt: 48, note: '100% कॉम्ब्ड कॉटन' },
  लिनन: { rateSqFt: 68, note: 'बेल्जियन लिनन बुनाई' },
  ब्लैकआउट: { rateSqFt: 78, note: 'थर्मल 3-लेयर ब्लैकआउट' },
  पॉलिएस्टर: { rateSqFt: 72, note: 'सिलवट-रोधी जैकार्ड/ब्लेंड' },
  वेलवेट: { rateSqFt: 95, note: 'हेवी 380 GSM वेलवेट' },
};

const COLOR_SWATCHES = [
  { name: 'ओटमील बेज', hex: '#D8CEBE' },
  { name: 'पीकॉक टील', hex: '#115E59' },
  { name: 'स्लेट चारकोल', hex: '#2E3238' },
  { name: 'सॉफ्ट आइवरी', hex: '#F3EFE6' },
  { name: 'शैंपेन गोल्ड', hex: '#C8B088' },
  { name: 'सेज ग्रीन', hex: '#6F826A' },
  { name: 'इंडिगो ब्लू', hex: '#2B4263' },
  { name: 'सॉफ्ट स्काई ब्लू', hex: '#7A9EB8' },
  { name: 'मस्टर्ड ओकर', hex: '#B5842A' },
  { name: 'सैंडस्टोन', hex: '#B6A38A' },
];

type DimUnit = 'feet' | 'inches' | 'cm';

export const CustomOrderCalculator: React.FC<CustomOrderCalculatorProps> = ({
  settings,
  prefill,
  onAddToCart,
  onBookMeasurement,
  onOpenAI,
}) => {
  const [windowName, setWindowName] = useState('ड्रॉइंग रूम मुख्य खिड़की');
  const [unit, setUnit] = useState<DimUnit>('feet');
  const [widthInches, setWidthInches] = useState(60);
  const [heightInches, setHeightInches] = useState(84);
  const [fabric, setFabric] = useState<FabricType>('लिनन');
  const [customRateOverride, setCustomRateOverride] = useState<number | null>(null);
  const [colorName, setColorName] = useState('ओटमील बेज');
  const [colorHex, setColorHex] = useState('#D8CEBE');
  const [style, setStyle] = useState<CurtainStyle>('पिंच प्लीट (Pinch Pleat)');
  const [lining, setLining] = useState<LiningOption>('कॉटन लाइनिंग');
  const [fullness, setFullness] = useState<FullnessOption>('1.8x मानक चुन्नट');
  const [rodOption, setRodOption] = useState<RodOption>('रॉड नहीं चाहिए');
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (prefill) {
      setFabric(prefill.fabric);
      setColorName(prefill.colorName);
      setColorHex(prefill.colorHex);
      setStyle(prefill.style);
      setCustomRateOverride(prefill.pricePerSqFt ?? null);
    }
  }, [prefill]);

  const activeSqFtRate = customRateOverride ?? FABRIC_RATES[fabric].rateSqFt;

  const calc = useMemo(() => {
    const safeW = Math.max(12, Math.min(260, widthInches || 24));
    const safeH = Math.max(20, Math.min(180, heightInches || 36));
    const sqFt = Number(((safeW * safeH) / 144).toFixed(1));
    const blindSelected = isBlindStyle(style);
    const fullnessMult = blindSelected
      ? 1
      : fullness === '2.2x रिच ड्रेप'
      ? 1.2
      : fullness === '2.0x मध्यम चुन्नट'
      ? 1.1
      : 1;
    const panels = blindSelected ? 1 : safeW >= 44 ? 2 : 1;
    const fabricMeters = Number(
      (
        ((safeW *
          (blindSelected
            ? 1.05
            : fullness === '2.2x रिच ड्रेप'
            ? 2.2
            : fullness === '2.0x मध्यम चुन्नट'
            ? 2.0
            : 1.8)) /
          54) *
        (safeH / 39.37) *
        1.08
      ).toFixed(1)
    );

    const fabricCost = Math.round(sqFt * activeSqFtRate * fullnessMult);
    const liningRate = blindSelected ? 0 : (settings.addonsPricing.liningPerSqFt[lining] ?? 0);
    const liningCost = Math.round(sqFt * liningRate);
    const stitchingCost = panels * (settings.addonsPricing.stylePerPanel[style] ?? 140);
    const pleatsCost = blindSelected
      ? 0
      : panels * (settings.addonsPricing.pleatsExtraPerPanel[fullness] ?? 0);
    const rodCost = blindSelected ? 0 : (settings.addonsPricing.rodFlat[rodOption] ?? 0);

    const unitPrice = fabricCost + liningCost + stitchingCost + pleatsCost + rodCost;
    const sizeWarning = safeW < 24 || safeW > 168 || safeH < 36 || safeH > 132;

    return {
      safeW,
      safeH,
      sqFt,
      panels,
      fabricMeters,
      fabricCost,
      liningCost,
      stitchingCost,
      pleatsCost,
      rodCost,
      unitPrice,
      sizeWarning,
    };
  }, [widthInches, heightInches, activeSqFtRate, style, lining, fullness, rodOption, settings.addonsPricing]);

  const handleDimensionInput = (axis: 'w' | 'h', rawVal: number) => {
    if (Number.isNaN(rawVal)) return;
    let inches = Math.round(rawVal);
    if (unit === 'feet') inches = Math.round(rawVal * 12);
    if (unit === 'cm') inches = Math.round(rawVal / 2.54);
    if (axis === 'w') setWidthInches(inches);
    else setHeightInches(inches);
  };

  const displayDim = (inches: number) => {
    if (unit === 'feet') return Number((inches / 12).toFixed(1));
    if (unit === 'cm') return Math.round(inches * 2.54);
    return inches;
  };

  const handleAddCustom = () => {
    const cleanName = windowName.trim() || 'कस्टम खिड़की पर्दा';
    onAddToCart({
      productId: 'custom',
      name: `कस्टम नाप: ${cleanName}`,
      fabric,
      colorName,
      colorHex,
      style,
      sizeLabel: isBlindStyle(style)
        ? `ब्लाइंड ${calc.safeW}" चौ. × ${calc.safeH}" ऊँ. (${calc.sqFt} sq.ft)`
        : `${calc.safeW}" चौ. × ${calc.safeH}" ऊँ. (${calc.panels} पैनल)`,
      unitPrice: calc.unitPrice,
      quantity,
      isCustom: true,
      breakdown: {
        fabricCost: calc.fabricCost,
        stitchingCost: calc.stitchingCost,
        liningCost: calc.liningCost,
        pleatsCost: calc.pleatsCost,
        rodCost: calc.rodCost,
      },
      customSpec: {
        windowName: cleanName,
        widthInches: calc.safeW,
        heightInches: calc.safeH,
        lining,
        fullness,
        rodOption,
        panels: calc.panels,
        fabricMeters: calc.fabricMeters,
        breakdown: {
          fabricCost: calc.fabricCost,
          stitchingCost: calc.stitchingCost,
          liningCost: calc.liningCost,
          pleatsCost: calc.pleatsCost,
          rodCost: calc.rodCost,
        },
      },
    });
  };

  const waQuoteMsg = `नमस्ते BANA Designing Studio! मुझे कस्टम नाप के पर्दे का ऑर्डर देना है:\n• खिड़की: ${windowName}\n• नाप: ${calc.safeW}" चौड़ाई × ${calc.safeH}" ऊँचाई\n• कपड़ा व रंग: ${fabric} (${colorName})\n• स्टाइल: ${style}\n• लाइनिंग: ${lining} | चुन्नट: ${fullness} | रॉड: ${rodOption}\n• कुल दाम: ${formatINR(calc.unitPrice * quantity)}`;

  const svgWinW = Math.max(90, Math.min(220, (calc.safeW / 120) * 180));
  const svgWinH = Math.max(85, Math.min(175, (calc.safeH / 108) * 155));
  const svgWinX = (320 - svgWinW) / 2;
  const svgWinY = 36;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E5E3DD] pb-5">
        <div>
          <p className="text-xs text-[#52525B]">फ़ीट, इंच या सेंटीमीटर में नाप डालें · तुरंत अलग-अलग दाम देखें</p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#18181B] mt-1">
            कस्टम साइज़ और दाम कैलकुलेटर
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenAI}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#115E59] bg-[#115E59]/10 hover:bg-[#115E59]/15 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI से साइज़ सलाह लें</span>
          </button>
          <button
            type="button"
            onClick={onBookMeasurement}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#115E59] bg-white border border-[#115E59] hover:bg-[#115E59]/5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Ruler className="w-3.5 h-3.5" />
            <span>घर पर नाप बुक करें</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-7">
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                कमरा / खिड़की का नाम
              </label>
              <input
                type="text"
                value={windowName}
                onChange={(e) => setWindowName(e.target.value)}
                placeholder="जैसे: मास्टर बेडरूम बालकनी डोर"
                className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                नाप की इकाई (Unit)
              </label>
              <div className="grid grid-cols-3 p-1 bg-[#F3F2EE] rounded-lg">
                {(
                  [
                    { id: 'feet', label: 'फ़ीट' },
                    { id: 'inches', label: 'इंच' },
                    { id: 'cm', label: 'सेमी' },
                  ] as const
                ).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setUnit(u.id)}
                    className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      unit === u.id ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B]'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Dimensions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#18181B]">
                  खिड़की की चौड़ाई ({unit})
                </label>
                <span className="text-xs text-[#71717A] tabular-nums">
                  {calc.safeW}&quot; / {(calc.safeW / 12).toFixed(1)} ft
                </span>
              </div>
              <input
                type="number"
                step={unit === 'feet' ? 0.5 : 1}
                min={1}
                value={displayDim(widthInches)}
                onChange={(e) => handleDimensionInput('w', parseFloat(e.target.value))}
                className="w-full px-3 py-2 text-sm font-medium tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
              />
              <input
                type="range"
                min={20}
                max={180}
                value={calc.safeW}
                onChange={(e) => setWidthInches(Number(e.target.value))}
                className="w-full accent-[#115E59]"
              />
            </div>

            <div className="bg-[#FAF9F7] border border-[#E5E3DD] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[#18181B]">
                  पर्दे की ऊँचाई ({unit})
                </label>
                <span className="text-xs text-[#71717A] tabular-nums">
                  {calc.safeH}&quot; / {(calc.safeH / 12).toFixed(1)} ft
                </span>
              </div>
              <input
                type="number"
                step={unit === 'feet' ? 0.5 : 1}
                min={1}
                value={displayDim(heightInches)}
                onChange={(e) => handleDimensionInput('h', parseFloat(e.target.value))}
                className="w-full px-3 py-2 text-sm font-medium tabular-nums bg-white border border-[#D6D3CD] rounded-lg"
              />
              <input
                type="range"
                min={30}
                max={144}
                value={calc.safeH}
                onChange={(e) => setHeightInches(Number(e.target.value))}
                className="w-full accent-[#115E59]"
              />
            </div>
          </div>

          {calc.sizeWarning && (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex items-start gap-3 text-xs text-[#92400E]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">नाप की जाँच चेतावनी</p>
                <p>
                  डाला गया साइज़ सामान्य खिड़की/दरवाज़े से बहुत छोटा या बड़ा है। गलत सिलाई से बचने के लिए घर पर नाप बुक करें।
                </p>
                <button
                  type="button"
                  onClick={onBookMeasurement}
                  className="font-semibold underline cursor-pointer"
                >
                  अभी घर पर नाप बुक करें →
                </button>
              </div>
            </div>
          )}

          {/* Fabric Selection */}
          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-[#18181B]">कपड़ा चुनें</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(Object.keys(FABRIC_RATES) as FabricType[]).map((fab) => {
                const info = FABRIC_RATES[fab];
                const active = fabric === fab;
                return (
                  <button
                    key={fab}
                    type="button"
                    onClick={() => {
                      setFabric(fab);
                      setCustomRateOverride(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#115E59] bg-[#115E59]/5'
                        : 'border-[#E5E3DD] hover:border-[#A1A1AA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#18181B]">{fab}</span>
                      <span className="text-[11px] font-medium text-[#115E59] tabular-nums">
                        ₹{info.rateSqFt}/sq.ft
                      </span>
                    </div>
                    <p className="text-[11px] text-[#71717A] mt-0.5 truncate">{info.note}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Swatches */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#18181B]">रंग चुनें</label>
              <span className="text-xs text-[#52525B]">{colorName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw.name}
                  type="button"
                  onClick={() => {
                    setColorName(sw.name);
                    setColorHex(sw.hex);
                  }}
                  title={sw.name}
                  className={`w-8 h-8 rounded-full border transition-transform cursor-pointer ${
                    colorName === sw.name
                      ? 'ring-2 ring-offset-2 ring-[#115E59] scale-110 border-black/20'
                      : 'border-black/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: sw.hex }}
                />
              ))}
            </div>
          </div>

          {/* Extra Choices */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                रिंग / रॉड पॉकेट / प्लीट स्टाइल
              </label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as CurtainStyle)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg"
              >
                {(Object.keys(settings.addonsPricing.stylePerPanel) as CurtainStyle[]).map((st) => (
                  <option key={st} value={st}>
                    {st} (+₹{settings.addonsPricing.stylePerPanel[st]}/पैनल)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                लाइनिंग (अस्तर)
              </label>
              <select
                value={lining}
                onChange={(e) => setLining(e.target.value as LiningOption)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg"
              >
                {(Object.keys(settings.addonsPricing.liningPerSqFt) as LiningOption[]).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt} (+₹{settings.addonsPricing.liningPerSqFt[opt]}/sq.ft)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                चुन्नट (Pleats) की संख्या
              </label>
              <select
                value={fullness}
                onChange={(e) => setFullness(e.target.value as FullnessOption)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg"
              >
                {(Object.keys(settings.addonsPricing.pleatsExtraPerPanel) as FullnessOption[]).map(
                  (pl) => (
                    <option key={pl} value={pl}>
                      {pl} (+₹{settings.addonsPricing.pleatsExtraPerPanel[pl]}/पैनल)
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#18181B] mb-1.5">
                पर्दे के साथ रॉड चाहिए?
              </label>
              <select
                value={rodOption}
                onChange={(e) => setRodOption(e.target.value as RodOption)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6D3CD] rounded-lg"
              >
                {(Object.keys(settings.addonsPricing.rodFlat) as RodOption[]).map((rd) => (
                  <option key={rd} value={rd}>
                    {rd} {settings.addonsPricing.rodFlat[rd] > 0 ? `(+₹${settings.addonsPricing.rodFlat[rd]})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#18181B] mb-1.5">
              कितनी खिड़कियों के लिए (सेट)
            </label>
            <div className="inline-flex items-center border border-[#D6D3CD] rounded-lg bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3.5 py-2 text-sm font-medium hover:bg-[#F3F2EE] cursor-pointer"
              >
                −
              </button>
              <span className="px-4 py-2 text-sm font-medium tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="px-3.5 py-2 text-sm font-medium hover:bg-[#F3F2EE] cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Right: Live Preview + Itemized Breakdown */}
        <div className="lg:col-span-5 bg-[#F3F2EE] border border-[#E5E3DD] rounded-2xl p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
          <div className="space-y-1">
            <p className="text-xs text-[#52525B]">लाइव विंडो प्रीव्यू</p>
            <h2 className="text-lg font-semibold text-[#18181B]">{windowName || 'कस्टम खिड़की'}</h2>
          </div>

          <div className="bg-white border border-[#E5E3DD] rounded-xl p-4">
            <svg viewBox="0 0 320 240" className="w-full h-52" role="img" aria-label="विंडो नाप प्रीव्यू">
              <rect width="320" height="240" fill="#FAF9F7" />
              <rect
                x={svgWinX - 18}
                y={svgWinY - 10}
                width={svgWinW + 36}
                height="4"
                rx="2"
                fill={rodOption.includes('ब्रास') ? '#B09462' : '#27272A'}
              />
              <rect
                x={svgWinX}
                y={svgWinY}
                width={svgWinW}
                height={svgWinH}
                fill="#E6EDF2"
                stroke="#B8B3A8"
                strokeWidth="1.5"
              />
              <line x1={160} y1={svgWinY} x2={160} y2={svgWinY + svgWinH} stroke="#CBD5E1" strokeWidth="1.5" />
              {style === 'रोमन ब्लाइंड (Roman Blind)' ? (
                <g>
                  <rect
                    x={svgWinX}
                    y={svgWinY}
                    width={svgWinW}
                    height={svgWinH * 0.68}
                    fill={colorHex}
                    fillOpacity={fabric === 'शीयर' ? 0.65 : 0.94}
                  />
                  {[0.18, 0.36, 0.54].map((ratio) => (
                    <line
                      key={ratio}
                      x1={svgWinX}
                      y1={svgWinY + svgWinH * ratio}
                      x2={svgWinX + svgWinW}
                      y2={svgWinY + svgWinH * ratio}
                      stroke="#000000"
                      strokeOpacity="0.2"
                      strokeWidth="1.2"
                    />
                  ))}
                </g>
              ) : style === 'ज़ेब्रा ब्लाइंड (Zebra Blind)' ? (
                <g>
                  <rect x={svgWinX - 3} y={svgWinY - 6} width={svgWinW + 6} height="7" rx="2" fill="#9CA3AF" />
                  {[0, 1, 2, 3, 4, 5].map((band) => {
                    const stepH = (svgWinH * 0.78) / 6;
                    const by = svgWinY + band * stepH;
                    return (
                      <g key={band}>
                        <rect x={svgWinX} y={by} width={svgWinW} height={stepH * 0.58} fill={colorHex} fillOpacity="0.94" />
                        <rect x={svgWinX} y={by + stepH * 0.58} width={svgWinW} height={stepH * 0.42} fill="#FFFFFF" fillOpacity="0.52" />
                      </g>
                    );
                  })}
                  <rect x={svgWinX} y={svgWinY + svgWinH * 0.78} width={svgWinW} height="3" fill="#71717A" />
                </g>
              ) : style === 'रोलर ब्लाइंड (Roller Blind)' ? (
                <g>
                  <rect x={svgWinX - 3} y={svgWinY - 7} width={svgWinW + 6} height="9" rx="2.5" fill="#A1A1AA" />
                  <rect
                    x={svgWinX}
                    y={svgWinY + 2}
                    width={svgWinW}
                    height={svgWinH * 0.72}
                    fill={colorHex}
                    fillOpacity="0.96"
                  />
                  <rect x={svgWinX} y={svgWinY + svgWinH * 0.72} width={svgWinW} height="3" fill="#D4D4D8" />
                </g>
              ) : calc.panels === 2 ? (
                <>
                  <rect
                    x={svgWinX - 12}
                    y={svgWinY - 6}
                    width={svgWinW * 0.36}
                    height={svgWinH + 10}
                    fill={colorHex}
                    fillOpacity={fabric === 'शीयर' ? 0.62 : 0.95}
                  />
                  <rect
                    x={svgWinX + svgWinW - svgWinW * 0.36 + 12}
                    y={svgWinY - 6}
                    width={svgWinW * 0.36}
                    height={svgWinH + 10}
                    fill={colorHex}
                    fillOpacity={fabric === 'शीयर' ? 0.62 : 0.95}
                  />
                </>
              ) : (
                <rect
                  x={svgWinX - 10}
                  y={svgWinY - 6}
                  width={svgWinW * 0.55}
                  height={svgWinH + 10}
                  fill={colorHex}
                  fillOpacity={fabric === 'शीयर' ? 0.62 : 0.95}
                />
              )}
              <text x="160" y="18" textAnchor="middle" fontSize="11" fill="#52525B" fontFamily="JetBrains Mono, monospace">
                चौड़ाई: {calc.safeW}&quot; ({(calc.safeW / 12).toFixed(1)} ft)
              </text>
              <text x="160" y="230" textAnchor="middle" fontSize="11" fill="#52525B" fontFamily="JetBrains Mono, monospace">
                ऊँचाई: {calc.safeH}&quot; · {calc.sqFt} sq.ft ·{' '}
                {isBlindStyle(style) ? '1 ब्लाइंड सेट' : `${calc.panels} पैनल · ${calc.fabricMeters} मी. कपड़ा`}
              </text>
            </svg>
          </div>

          <div className="space-y-2 text-xs border-t border-[#E0DDD5] pt-4">
            <div className="flex justify-between text-[#52525B]">
              <span>कपड़ा ({fabric} · {calc.sqFt} sq.ft × ₹{activeSqFtRate})</span>
              <span className="tabular-nums text-[#18181B]">{formatINR(calc.fabricCost)}</span>
            </div>
            <div className="flex justify-between text-[#52525B]">
              <span>सिलाई ({calc.panels} पैनल · {style.split(' ')[0]})</span>
              <span className="tabular-nums text-[#18181B]">{formatINR(calc.stitchingCost)}</span>
            </div>
            <div className="flex justify-between text-[#52525B]">
              <span>लाइनिंग ({lining})</span>
              <span className="tabular-nums text-[#18181B]">{formatINR(calc.liningCost)}</span>
            </div>
            <div className="flex justify-between text-[#52525B]">
              <span>चुन्नट ({fullness})</span>
              <span className="tabular-nums text-[#18181B]">{formatINR(calc.pleatsCost)}</span>
            </div>
            <div className="flex justify-between text-[#52525B]">
              <span>रॉड / चैनल ({rodOption})</span>
              <span className="tabular-nums text-[#18181B]">{formatINR(calc.rodCost)}</span>
            </div>

            <div className="flex items-baseline justify-between pt-3 border-t border-[#D6D3CD]">
              <div>
                <span className="text-sm font-semibold text-[#18181B] block">
                  कुल कस्टम दाम {quantity > 1 ? `(${quantity} सेट)` : ''}
                </span>
                <span className="text-[11px] text-[#71717A]">50% एडवांस विकल्प चेकआउट पर उपलब्ध</span>
              </div>
              <span className="text-2xl font-semibold text-[#115E59] tabular-nums">
                {formatINR(calc.unitPrice * quantity)}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleAddCustom}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#115E59] hover:bg-[#0F4C47] rounded-lg transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>कस्टम पर्दा कार्ट में जोड़ें</span>
            </button>

            <a
              href={buildGeneralWhatsAppUrl(settings.whatsappPhone, waQuoteMsg)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-[#15803D] bg-white border border-[#BBF7D0] hover:bg-[#F0FDF4] rounded-lg transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>यह कस्टम नाप व्हाट्सएप पर भेजें</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
