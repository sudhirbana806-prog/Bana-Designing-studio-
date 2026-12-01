import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  MessageCircle,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AddonsPricing,
  CurtainProduct,
  CurtainStyle,
  FullnessOption,
  LiningOption,
  RodOption,
  StoreSettings,
} from '../types';
import { buildGeneralWhatsAppUrl, formatINR } from '../utils/whatsapp';

export interface SuggestedOptions {
  lining?: LiningOption;
  style?: CurtainStyle;
  fullness?: FullnessOption;
  rodOption?: RodOption;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestedOptions?: SuggestedOptions;
  similarProductIds?: string[];
  recommendWhatsApp?: boolean;
  error?: boolean;
}

interface AIAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeProduct: CurtainProduct | null;
  catalog: CurtainProduct[];
  addonsPricing: AddonsPricing;
  settings: StoreSettings;
  onSelectProduct: (product: CurtainProduct) => void;
  onApplySuggestedOptions?: (opts: SuggestedOptions) => void;
}

const STARTER_PROMPTS = [
  'इस पर्दे का कपड़ा कैसा है और धूप कितनी रोकेगा?',
  'रोमन, ज़ेब्रा और रोलर ब्लाइंड में से किस कमरे के लिए कौन सा सही है और सफ़ाई कैसे करें?',
  'मेरी खिड़की 6×7 फ़ीट है — कौन-सी लाइनिंग व चुन्नट ठीक रहेगी?',
  'हल्की क्रीम दीवार पर यह रंग कैसा लगेगा और धुलाई कैसे होगी?',
  'इसी तरह के दूसरे पर्दे दिखाएँ',
];

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({
  isOpen,
  onClose,
  activeProduct,
  catalog,
  addonsPricing,
  settings,
  onSelectProduct,
  onApplySuggestedOptions,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [appliedMsgIds, setAppliedMsgIds] = useState<Record<string, boolean>>({});
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: activeProduct
          ? `नमस्ते! मैं BANA Designing Studio का पर्दा सलाहकार हूँ। आप अभी "${activeProduct.name}" (${activeProduct.fabric}, ${formatINR(activeProduct.basePrice)} से) देख रहे हैं। आप हिंदी या English में कपड़ा, साइज़, लाइनिंग या मिलान पूछ सकते हैं।`
          : 'नमस्ते! मैं BANA Designing Studio का पर्दा सलाहकार हूँ। कमरे का प्रकार, खिड़की का साइज़ या रंग बताएँ — मैं सही पर्दा, लाइनिंग और चुन्नट का सुझाव दूँगा।',
      },
    ]);
    setAppliedMsgIds({});
  }, [isOpen, activeProduct?.id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen) return null;

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages.filter((m) => m.id !== 'welcome'), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          activeProduct: activeProduct
            ? {
                id: activeProduct.id,
                name: activeProduct.name,
                fabric: activeProduct.fabric,
                colorName: activeProduct.colorName,
                style: activeProduct.style,
                room: activeProduct.room,
                basePrice: activeProduct.basePrice,
                pricePerSqFt: activeProduct.pricePerSqFt,
                opacity: activeProduct.opacity,
                washingCare: activeProduct.washingCare,
                aiNotes: activeProduct.aiNotes,
              }
            : null,
          catalog: catalog
            .filter((p) => p.active)
            .map((p) => ({
              id: p.id,
              name: p.name,
              fabric: p.fabric,
              colorName: p.colorName,
              style: p.style,
              room: p.room,
              basePrice: p.basePrice,
              pricePerSqFt: p.pricePerSqFt,
              opacity: p.opacity,
              washingCare: p.washingCare,
              aiNotes: p.aiNotes,
            })),
          addonsPricing,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: data.error || 'AI असिस्टेंट से संपर्क नहीं हो सका। कृपया व्हाट्सएप पर पूछें।',
            recommendWhatsApp: true,
            error: true,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply || 'कृपया अपना प्रश्न थोड़ा और स्पष्ट लिखें।',
          suggestedOptions: data.suggestedOptions,
          similarProductIds: Array.isArray(data.similarProductIds) ? data.similarProductIds : undefined,
          recommendWhatsApp: Boolean(data.recommendWhatsApp),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'नेटवर्क त्रुटि के कारण जवाब नहीं मिल सका। आप सीधे व्हाट्सएप पर बात कर सकते हैं।',
          recommendWhatsApp: true,
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="AI पर्दा सलाहकार"
    >
      <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E5E3DD] shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5E3DD] flex items-center justify-between bg-[#FAF9F7]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#115E59] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#18181B] truncate">
                AI पर्दा सलाहकार · BANA Studio
              </h2>
              <p className="text-[11px] text-[#52525B] truncate">
                {activeProduct ? activeProduct.name : 'हिंदी और English दोनों में सलाह'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="p-2 text-[#71717A] hover:text-[#18181B] hover:bg-[#E5E3DD]/50 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => {
            const hasSuggestions =
              msg.suggestedOptions &&
              Object.values(msg.suggestedOptions).some((v) => Boolean(v));
            const matchedProducts = (msg.similarProductIds || [])
              .map((id) => catalog.find((p) => p.id === id))
              .filter((p): p is CurtainProduct => Boolean(p));

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                } space-y-2`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#115E59] text-white'
                      : msg.error
                      ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                      : 'bg-[#F3F2EE] text-[#18181B] border border-[#E5E3DD]'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Suggested Options Apply / Toggle Card */}
                {hasSuggestions && msg.suggestedOptions && onApplySuggestedOptions && (
                  <div className="max-w-[88%] bg-white border border-[#115E59]/30 rounded-xl p-3 space-y-2 text-xs">
                    <p className="font-semibold text-[#18181B]">सुझाए गए विकल्प:</p>
                    <div className="space-y-1 text-[#52525B]">
                      {msg.suggestedOptions.lining && <p>• लाइनिंग: {msg.suggestedOptions.lining}</p>}
                      {msg.suggestedOptions.style && <p>• स्टाइल: {msg.suggestedOptions.style}</p>}
                      {msg.suggestedOptions.fullness && <p>• चुन्नट: {msg.suggestedOptions.fullness}</p>}
                      {msg.suggestedOptions.rodOption && <p>• रॉड: {msg.suggestedOptions.rodOption}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onApplySuggestedOptions(msg.suggestedOptions!);
                        setAppliedMsgIds((prev) => ({ ...prev, [msg.id]: true }));
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        appliedMsgIds[msg.id]
                          ? 'bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]'
                          : 'bg-[#115E59] text-white hover:bg-[#0F4C47]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {appliedMsgIds[msg.id]
                          ? 'विकल्प लागू हो गए'
                          : 'यह सुझाव मेरे पर्दे में जोड़ें'}
                      </span>
                    </button>
                  </div>
                )}

                {/* Similar Catalog Products */}
                {matchedProducts.length > 0 && (
                  <div className="max-w-[88%] w-full space-y-1.5">
                    <p className="text-[11px] font-medium text-[#52525B]">मिलते-जुलते पर्दे:</p>
                    {matchedProducts.map((mp) => (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => {
                          onSelectProduct(mp);
                          onClose();
                        }}
                        className="w-full flex items-center justify-between gap-2 p-2.5 bg-white border border-[#E5E3DD] hover:border-[#115E59] rounded-xl text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-4 h-4 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: mp.colorHex }}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#18181B] truncate">
                              {mp.name}
                            </p>
                            <p className="text-[11px] text-[#71717A] truncate">
                              {mp.fabric} · {mp.room}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#115E59] tabular-nums shrink-0">
                          {formatINR(mp.basePrice)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* WhatsApp Handoff */}
                {msg.recommendWhatsApp && (
                  <a
                    href={buildGeneralWhatsAppUrl(
                      settings.whatsappPhone,
                      activeProduct
                        ? `नमस्ते! मैंने AI असिस्टेंट से "${activeProduct.name}" के बारे में बात की। कृपया कस्टम सलाह दें।`
                        : undefined
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>व्हाट्सएप पर बात करें</span>
                  </a>
                )}
              </div>
            );
          })}

          {loading && (
            <div className="bg-[#F3F2EE] border border-[#E5E3DD] rounded-2xl px-4 py-3 text-xs text-[#52525B] max-w-[75%]">
              सलाह तैयार की जा रही है...
            </div>
          )}

          {/* Quick prompts when conversation just started */}
          {messages.length <= 1 && (
            <div className="pt-2 space-y-2">
              <p className="text-[11px] font-medium text-[#71717A]">त्वरित प्रश्न पूछें:</p>
              <div className="flex flex-col gap-1.5">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="text-left text-xs px-3 py-2 bg-white border border-[#E5E3DD] hover:border-[#115E59] rounded-xl text-[#18181B] transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-4 border-t border-[#E5E3DD] bg-[#FAF9F7] flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="कपड़ा, साइज़ या दीवार मैचिंग पूछें..."
            className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-white border border-[#D6D3CD] rounded-lg focus:outline-none focus:border-[#115E59]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="भेजें"
            className="p-2.5 bg-[#115E59] hover:bg-[#0F4C47] disabled:bg-[#A1A1AA] text-white rounded-lg transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
