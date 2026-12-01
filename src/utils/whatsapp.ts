import { STUDIO_CONTACTS } from '../config/contacts';
import { Booking, CartItem, CurtainProduct, Order, OrderStatus, StoreSettings } from '../types';

export function sanitizePhoneForWa(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return STUDIO_CONTACTS.ordersAndCurtains.whatsapp;
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildTelUrl(phone: string): string {
  const cleanNumber = sanitizePhoneForWa(phone);
  return `tel:+${cleanNumber}`;
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function buildProductWhatsAppUrl(
  whatsappPhone: string,
  product: CurtainProduct,
  selectedSizeLabel?: string,
  selectedPrice?: number,
  customerLocation?: { address?: string; city?: string; pincode?: string }
): string {
  const cleanNumber = sanitizePhoneForWa(
    whatsappPhone || STUDIO_CONTACTS.ordersAndCurtains.whatsapp
  );
  const price = selectedPrice ?? product.basePrice;
  const sizeText = selectedSizeLabel ? ` (${selectedSizeLabel})` : '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const photoRef = product.imageUrl ? `${origin}${product.imageUrl}` : 'स्टोर कैटलॉग डिज़ाइन';
  const locText = [
    customerLocation?.address?.trim(),
    customerLocation?.city?.trim(),
    customerLocation?.pincode?.trim() ? `पिन: ${customerLocation.pincode.trim()}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const message = [
    `नमस्ते ${STUDIO_CONTACTS.studioName}!`,
    `_${STUDIO_CONTACTS.tagline}_`,
    `मुझे इस पर्दे/ब्लाइंड के बारे में जानकारी चाहिए:`,
    ``,
    `• पर्दे का नाम: ${product.name}${sizeText}`,
    `• कपड़ा व रंग: ${product.fabric} — ${product.colorName}`,
    `• स्टाइल: ${product.style}`,
    `• दाम: ${formatINR(price)} (कस्टम दर: ₹${product.pricePerSqFt}/sq.ft)`,
    locText ? `• ग्राहक पता: ${locText}` : '',
    `• फ़ोटो लिंक: ${photoRef}`,
    ``,
    `कृपया उपलब्धता और कस्टम नाप के बारे में बताएँ।`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const encoded = encodeURIComponent(message);
  return `https://wa.me/${cleanNumber}?text=${encoded}`;
}

export function buildGeneralWhatsAppUrl(whatsappPhone: string, customMessage?: string): string {
  const cleanNumber = sanitizePhoneForWa(
    whatsappPhone || STUDIO_CONTACTS.ordersAndCurtains.whatsapp
  );
  const msg =
    customMessage ||
    `नमस्ते ${STUDIO_CONTACTS.studioName}!\n_${STUDIO_CONTACTS.tagline}_\nमुझे नए पर्दे, ब्लाइंड्स, कस्टम नाप या ऑर्डर के बारे में बात करनी है।`;
  const encoded = encodeURIComponent(msg);
  return `https://wa.me/${cleanNumber}?text=${encoded}`;
}

export function buildCartWhatsAppMessage(params: {
  items: CartItem[];
  customerName?: string;
  phone?: string;
  address?: string;
  deliveryZoneName?: string;
  deliveryFee: number;
  discountAmount: number;
  couponCode?: string;
  subtotal: number;
  total: number;
  paymentMethod: string;
  paymentPlan: string;
  paidNow: number;
  balanceOnDelivery: number;
  measurementRequested?: boolean;
  preferredVisitDate?: string;
  orderId?: string;
  createdAt?: string;
}): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const lines: string[] = [
    `*${STUDIO_CONTACTS.studioName} — नया ऑर्डर विवरण*`,
    `_${STUDIO_CONTACTS.tagline}_`,
    params.orderId ? `ऑर्डर नंबर: ${params.orderId}` : `नया कार्ट ऑर्डर अनुरोध`,
    params.createdAt ? `तारीख़ व समय: ${params.createdAt}` : `दिनांक: ${new Date().toLocaleString('hi-IN')}`,
    ``,
    `*ग्राहक विवरण:*`,
    `नाम: ${params.customerName || 'ग्राहक'}`,
    `फ़ोन: ${params.phone || '—'}`,
    `पता: ${params.address || '—'}`,
    params.deliveryZoneName ? `डिलीवरी ज़ोन: ${params.deliveryZoneName}` : '',
    ``,
    `*पर्दों का विवरण:*`,
  ];

  params.items.forEach((it, idx) => {
    const photoLink = it.imageUrl ? `${origin}${it.imageUrl}` : 'कस्टम फ़ैब्रिक डिज़ाइन';
    lines.push(`${idx + 1}. ${it.name} × ${it.quantity}`);
    lines.push(`   कपड़ा/रंग: ${it.fabric} — ${it.colorName}`);
    lines.push(`   साइज़: ${it.sizeLabel} | स्टाइल: ${it.style}`);
    if (it.customSpec) {
      lines.push(
        `   विकल्प: ${it.customSpec.lining}, ${it.customSpec.fullness}, ${it.customSpec.rodOption}`
      );
      lines.push(
        `   अलग-अलग दाम: कपड़ा ${formatINR(it.customSpec.breakdown.fabricCost)} + सिलाई ${formatINR(
          it.customSpec.breakdown.stitchingCost
        )} + लाइनिंग ${formatINR(it.customSpec.breakdown.liningCost)} + चुन्नट ${formatINR(
          it.customSpec.breakdown.pleatsCost
        )} + रॉड ${formatINR(it.customSpec.breakdown.rodCost)}`
      );
    }
    lines.push(`   आइटम कुल: ${formatINR(it.unitPrice * it.quantity)}`);
    lines.push(`   फ़ोटो: ${photoLink}`);
  });

  lines.push(
    ``,
    `*बिल सारांश:*`,
    `उप-योग: ${formatINR(params.subtotal)}`,
    params.discountAmount > 0
      ? `छूट (${params.couponCode || 'ऑफ़र'}): -${formatINR(params.discountAmount)}`
      : '',
    `डिलीवरी शुल्क: ${params.deliveryFee === 0 ? 'मुफ़्त' : formatINR(params.deliveryFee)}`,
    `*कुल रकम: ${formatINR(params.total)}*`,
    `पेमेंट तरीक़ा: ${params.paymentMethod} (${params.paymentPlan})`,
    params.balanceOnDelivery > 0
      ? `अभी देय (50% एडवांस): ${formatINR(params.paidNow)} | डिलीवरी पर शेष: ${formatINR(
          params.balanceOnDelivery
        )}`
      : '',
    params.measurementRequested
      ? `घर पर नाप/फ़िटिंग अनुरोध: हाँ (पसंदीदा तारीख़: ${params.preferredVisitDate || 'जल्द'})`
      : `घर पर नाप/फ़िटिंग: नहीं`
  );

  return lines.filter(Boolean).join('\n');
}

export function buildOrderWhatsAppUrl(settings: StoreSettings, order: Order): string {
  const fullAddress = [
    order.address,
    order.city && !order.address.toLowerCase().includes(order.city.toLowerCase()) ? order.city : '',
    order.pincode ? `पिन: ${order.pincode}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const msg = buildCartWhatsAppMessage({
    orderId: order.id,
    createdAt: order.createdAt,
    items: order.items,
    customerName: order.customerName,
    phone: order.phone,
    address: fullAddress,
    deliveryZoneName: order.deliveryZoneName,
    deliveryFee: order.deliveryFee,
    discountAmount: order.discountAmount,
    couponCode: order.couponCode,
    subtotal: order.subtotal,
    total: order.total,
    paymentMethod: order.paymentMethod,
    paymentPlan: order.paymentPlan,
    paidNow: order.paidNow,
    balanceOnDelivery: order.balanceOnDelivery,
    measurementRequested: order.measurementRequested,
    preferredVisitDate: order.preferredVisitDate,
  });
  return buildGeneralWhatsAppUrl(settings.whatsappPhone, msg);
}

export function buildBookingWhatsAppUrl(settings: StoreSettings, booking: Booking): string {
  const fullAddress = [
    booking.address,
    booking.city && !booking.address.toLowerCase().includes(booking.city.toLowerCase()) ? booking.city : '',
    booking.pincode ? `पिन: ${booking.pincode}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const msg = [
    `*${STUDIO_CONTACTS.studioName} — ${booking.type} बुकिंग*`,
    `_${STUDIO_CONTACTS.tagline}_`,
    `बुकिंग ID: ${booking.id}`,
    `ग्राहक: ${booking.customerName} (${booking.phone})`,
    `सटीक पता: ${fullAddress} (${booking.cityZone})`,
    `तारीख़ व समय: ${booking.date} | ${booking.timeSlot}`,
    `खिड़कियाँ: ${booking.windowsCount}`,
    booking.rodRequirement ? `रॉड/चैनल: ${booking.rodRequirement}` : '',
    booking.orderId ? `संबंधित ऑर्डर: ${booking.orderId}` : '',
    booking.notes ? `नोट्स: ${booking.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return buildGeneralWhatsAppUrl(settings.installationPhone, msg);
}

export function buildCustomerStatusWhatsAppUrl(
  order: Order,
  status: OrderStatus,
  studioName: string = STUDIO_CONTACTS.studioName
): string {
  const cleanCustomerWa = sanitizePhoneForWa(order.phone);
  const fullAddress = [
    order.address,
    order.city && !order.address.toLowerCase().includes(order.city.toLowerCase()) ? order.city : '',
    order.pincode ? `पिन: ${order.pincode}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const statusHints: Record<OrderStatus, string> = {
    'ऑर्डर मिला': 'आपका ऑर्डर सफलतापूर्वक दर्ज हो गया है।',
    'नाप की पुष्टि': 'आपकी खिड़की/दरवाज़े का सटीक नाप सत्यापित हो गया है।',
    'सिलाई शुरू': 'आपके पर्दों की कटिंग और सिलाई शुरू हो गई है।',
    'सिलाई पूरी': 'आपके पर्दे सिलकर व स्टीम प्रेस होकर तैयार हैं।',
    'डिलीवरी के लिए निकला': 'हमारी टीम आपके पर्दे लेकर डिलीवरी के लिए निकल चुकी है।',
    'डिलीवर हुआ': 'आपके पर्दे सफलतापूर्वक डिलीवर हो गए हैं।',
    'इंस्टॉलेशन पूरा': 'घर पर फ़िटिंग और इंस्टॉलेशन सफलतापूर्वक पूरा हो गया है! कृपया ऐप में अपनी रेटिंग व फ़ोटो साझा करें।',
  };

  const msg = [
    `नमस्ते ${order.customerName} जी!`,
    `*${studioName}*`,
    `_${STUDIO_CONTACTS.tagline}_`,
    `आपके ऑर्डर *${order.id}* का नया अपडेट:`,
    ``,
    `• वर्तमान स्थिति: *${status}*`,
    `• विवरण: ${statusHints[status]}`,
    fullAddress ? `• पता: ${fullAddress}` : '',
    `• कुल राशि: ${formatINR(order.total)}${
      order.balanceOnDelivery > 0 ? ` (डिलीवरी पर शेष: ${formatINR(order.balanceOnDelivery)})` : ''
    }`,
    ``,
    `सहायता के लिए संपर्क करें: ${STUDIO_CONTACTS.ordersAndCurtains.name} (9828608144) | फ़िटिंग: ${STUDIO_CONTACTS.measurementAndFitting.name} (9166013024)`,
  ]
    .filter(Boolean)
    .join('\n');

  return `https://wa.me/${cleanCustomerWa}?text=${encodeURIComponent(msg)}`;
}
