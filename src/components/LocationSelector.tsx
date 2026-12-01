import React, { useState } from 'react';
import { CheckCircle2, Edit3, Loader2, LocateFixed, MapPin, RefreshCw } from 'lucide-react';
import { checkServiceArea } from '../utils/serviceArea';

interface LocationResult {
  address: string;
  city: string;
  pincode: string;
  houseBuilding?: string;
  street?: string;
  locality?: string;
}

interface LocationSelectorProps {
  onSelectLocation: (loc: LocationResult) => void;
  onChooseManual?: () => void;
  compact?: boolean;
  label?: string;
  currentAddress?: string;
  currentCity?: string;
  currentPincode?: string;
}

export const LocationSelector: React.FC<LocationSelectorProps> = ({
  onSelectLocation,
  onChooseManual,
  compact = false,
  label = 'मेरी मौजूदा लोकेशन / पता चुनें',
  currentAddress,
  currentCity,
  currentPincode,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mode, setMode] = useState<'none' | 'current' | 'manual'>('none');
  const [loading, setLoading] = useState(false);
  const [resolvedCard, setResolvedCard] = useState<{
    fullLine: string;
    accuracyMeters?: number;
    serviceable: boolean;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [areaWarningMsg, setAreaWarningMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleUseCurrentLocation = () => {
    setErrorMsg('');
    setStatusMsg('');
    setAreaWarningMsg('');

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setErrorMsg(
        'सुरक्षित HTTPS कनेक्शन के बिना लोकेशन की इजाज़त नहीं चलती। कृपया https:// पर खोलें या नीचे पता हाथ से लिखें।'
      );
      setMode('manual');
      onChooseManual?.();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg(
        'लोकेशन की इजाज़त नहीं मिली। कृपया सेटिंग में जाकर इजाज़त दें या पता हाथ से लिखें।'
      );
      setMode('manual');
      onChooseManual?.();
      return;
    }

    setLoading(true);
    setMode('current');

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const accuracyMeters = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : undefined;

        try {
          const res = await fetch(
            `/api/reverse-geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
          );
          const data = (await res.json()) as {
            address?: string;
            houseBuilding?: string;
            street?: string;
            locality?: string;
            city?: string;
            pincode?: string;
            displayName?: string;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error || 'पता पढ़ने में समस्या आई।');
          }

          const resolvedAddress =
            (data.address || '').trim() ||
            (data.displayName ? data.displayName.split(',').slice(0, 4).join(', ').trim() : '') ||
            `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
          const resolvedCity = (data.city || '').trim() || 'राजसमंद';
          const resolvedPin = (data.pincode || '').trim();

          const fullLineParts = [
            resolvedAddress,
            resolvedCity && !resolvedAddress.toLowerCase().includes(resolvedCity.toLowerCase())
              ? resolvedCity
              : '',
            resolvedPin ? `पिन: ${resolvedPin}` : '',
          ].filter(Boolean);
          const fullLine = fullLineParts.join(', ');

          onSelectLocation({
            address: resolvedAddress,
            city: resolvedCity,
            pincode: resolvedPin,
            houseBuilding: data.houseBuilding,
            street: data.street,
            locality: data.locality,
          });

          const areaCheck = checkServiceArea(
            `${resolvedPin} ${resolvedCity} ${resolvedAddress}`.trim()
          );

          setResolvedCard({
            fullLine,
            accuracyMeters,
            serviceable: areaCheck.serviceable,
          });

          if (areaCheck.serviceable) {
            setStatusMsg(areaCheck.messageHi);
          } else {
            setAreaWarningMsg(areaCheck.messageHi);
          }
          setMenuOpen(false);
        } catch {
          const coordText = `GPS निर्देशांक: ${lat.toFixed(5)}, ${lon.toFixed(5)}`;
          onSelectLocation({
            address: coordText,
            city: 'राजसमंद',
            pincode: '',
          });
          setResolvedCard({
            fullLine: coordText,
            accuracyMeters,
            serviceable: false,
          });
          setErrorMsg(
            'GPS सिग्नल मिल गया, लेकिन सड़क/मोहल्ले का पूरा पता नहीं पढ़ पाए। कृपया नीचे पता हाथ से पूरा लिखें।'
          );
        } finally {
          setLoading(false);
        }
      },
      (geoErr) => {
        setLoading(false);
        setMode('manual');
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setErrorMsg(
            'लोकेशन की इजाज़त नहीं मिली। कृपया सेटिंग में जाकर इजाज़त दें या पता हाथ से लिखें।'
          );
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setErrorMsg(
            'GPS से सटीक लोकेशन मिलने में समय लगा। कृपया सेटिंग में जाकर इजाज़त दें या पता हाथ से लिखें।'
          );
        } else {
          setErrorMsg(
            'लोकेशन की इजाज़त नहीं मिली। कृपया सेटिंग में जाकर इजाज़त दें या पता हाथ से लिखें।'
          );
        }
        onChooseManual?.();
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleChooseManual = () => {
    setMode('manual');
    setErrorMsg('');
    setAreaWarningMsg('');
    setStatusMsg('नीचे अपना सटीक मकान नं., गली/सड़क, मोहल्ला, शहर व पिन कोड हाथ से लिखें या सुधारें।');
    setMenuOpen(false);
    onChooseManual?.();
  };

  const previewSavedLine = [
    currentAddress?.trim(),
    currentCity?.trim() &&
    !(currentAddress || '').toLowerCase().includes(currentCity.trim().toLowerCase())
      ? currentCity.trim()
      : '',
    currentPincode?.trim() ? `पिन: ${currentPincode.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          disabled={loading}
          className={`inline-flex items-center gap-2 font-medium rounded-lg border transition-colors cursor-pointer ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
          } ${
            menuOpen || mode === 'current'
              ? 'bg-[#115E59] text-white border-[#115E59]'
              : 'bg-white text-[#115E59] border-[#115E59]/40 hover:border-[#115E59] hover:bg-[#115E59]/5'
          }`}
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{loading ? 'सटीक GPS लोकेशन ली जा रही है...' : label}</span>
        </button>

        <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#115E59] bg-[#115E59]/10 rounded-md whitespace-nowrap">
          सिर्फ़ राजसमंद में उपलब्ध
        </span>

        {resolvedCard && !loading && (
          <button
            type="button"
            onClick={handleChooseManual}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#18181B] underline hover:text-[#115E59] cursor-pointer"
          >
            <Edit3 className="w-3 h-3" />
            <span>पता बदलें</span>
          </button>
        )}
      </div>

      {menuOpen && (
        <div
          role="region"
          aria-label="लोकेशन विकल्प चुनें"
          className="bg-[#FAF9F7] border border-[#D6D3CD] rounded-xl p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 shadow-sm"
        >
          <button
            type="button"
            disabled={loading}
            onClick={handleUseCurrentLocation}
            className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white border border-[#E5E3DD] hover:border-[#115E59] text-left transition-colors cursor-pointer"
          >
            <div className="p-1.5 rounded-lg bg-[#115E59]/10 text-[#115E59] shrink-0">
              <LocateFixed className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#18181B]">सटीक करंट लोकेशन (GPS)</p>
              <p className="text-[11px] text-[#71717A]">मकान, गली, मोहल्ला, शहर व पिन भरें</p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleChooseManual}
            className="flex items-center gap-2.5 p-2.5 rounded-lg bg-white border border-[#E5E3DD] hover:border-[#18181B] text-left transition-colors cursor-pointer"
          >
            <div className="p-1.5 rounded-lg bg-[#F3F2EE] text-[#18181B] shrink-0">
              <Edit3 className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#18181B]">पता हाथ से लिखें / सुधारें</p>
              <p className="text-[11px] text-[#71717A]">मकान नंबर, रोड, मोहल्ला, शहर खुद भरें</p>
            </div>
          </button>
        </div>
      )}

      {resolvedCard && (
        <div className="bg-[#FAF9F7] border border-[#D6D3CD] rounded-xl p-2.5 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <CheckCircle2
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  resolvedCard.serviceable ? 'text-[#15803D]' : 'text-[#B45309]'
                }`}
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#18181B]">
                  GPS से मिला सटीक पता
                  {resolvedCard.accuracyMeters ? ` (~${resolvedCard.accuracyMeters}m सटीकता)` : ''}:
                </p>
                <p className="text-xs text-[#18181B] break-words">
                  {previewSavedLine || resolvedCard.fullLine}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={loading}
                title="दोबारा सटीक GPS लोकेशन लें"
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#115E59] bg-white border border-[#D6D3CD] rounded-md hover:border-[#115E59] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>फिर से GPS</span>
              </button>
              <button
                type="button"
                onClick={handleChooseManual}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded-md hover:border-[#18181B] cursor-pointer"
              >
                <Edit3 className="w-3 h-3" />
                <span>सुधारें</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {statusMsg && (
        <p className="text-[11px] font-medium text-[#15803D]">{statusMsg}</p>
      )}
      {areaWarningMsg && (
        <p className="text-[11px] font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
          {areaWarningMsg}
        </p>
      )}
      {errorMsg && (
        <p className="text-[11px] font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-2.5 py-1.5">
          {errorMsg}
        </p>
      )}
    </div>
  );
};
