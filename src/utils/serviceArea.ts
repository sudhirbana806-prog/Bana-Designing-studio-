export interface ServiceCheckResult {
  serviceable: boolean;
  areaLabel: string;
  messageHi: string;
  messageEn: string;
}

export const RAJSAMAND_KANKROLI_PINCODES = new Set([
  '313324', // Kankroli / Rajsamand
  '313326', // Rajsamand Collectorate / Rajnagar
  '313301', // Rajsamand
  '313325', // Kankroli / Kelwa nearby
  '313333', // Rajsamand rural/area
  '313322', // Rajsamand
  '313329', // Rajsamand
  '313334', // Rajsamand
  '313342', // Rajsamand
  '313321', // Rajsamand
]);

const AREA_KEYWORDS = [
  'राजसमंद',
  'काँकरोली',
  'कांकरोली',
  'राजनगर',
  'पचास फीट',
  'rajsamand',
  'kankroli',
  'rajnagar',
  '50 feet',
  'fifty feet',
];

export function checkServiceArea(input: string): ServiceCheckResult {
  const raw = input.trim();
  if (!raw) {
    return {
      serviceable: false,
      areaLabel: '',
      messageHi: 'कृपया अपना पिन कोड या इलाक़ा (जैसे 313324 या काँकरोली) लिखें।',
      messageEn: 'Please enter your PIN code or area (e.g., 313324 or Kankroli).',
    };
  }

  const pinMatch = raw.match(/\b\d{6}\b/);
  if (pinMatch) {
    const pin = pinMatch[0];
    if (RAJSAMAND_KANKROLI_PINCODES.has(pin)) {
      return {
        serviceable: true,
        areaLabel: `पिन कोड ${pin} (काँकरोली / राजसमंद)`,
        messageHi: `बधाई हो! पिन कोड ${pin} हमारे सेवा क्षेत्र (राजसमंद व काँकरोली) में है — नाप, डिलीवरी व फ़िटिंग उपलब्ध है।`,
        messageEn: `Available! PIN ${pin} is inside our Rajsamand & Kankroli service zone.`,
      };
    }
    return {
      serviceable: false,
      areaLabel: `पिन कोड ${pin}`,
      messageHi: `माफ़ कीजिए, अभी हमारी सेवा सिर्फ़ राजसमंद और काँकरोली में है। (पिन कोड ${pin} सेवा क्षेत्र से बाहर है — आप कैटलॉग देख सकते हैं और व्हाट्सएप पर पूछ सकते हैं।)`,
      messageEn: `Sorry, our service is currently available only in Rajsamand and Kankroli (PIN ${pin} is outside our zone — you can still browse and ask on WhatsApp).`,
    };
  }

  const lower = raw.toLowerCase();
  const matchedKeyword = AREA_KEYWORDS.some((kw) => lower.includes(kw));
  if (matchedKeyword) {
    return {
      serviceable: true,
      areaLabel: raw,
      messageHi: `सेवा उपलब्ध है! "${raw}" (राजसमंद / काँकरोली) में होम नाप, डिलीवरी व फ़िटिंग की सुविधा मिलती है।`,
      messageEn: `Service available in "${raw}" (Rajsamand & Kankroli).`,
    };
  }

  return {
    serviceable: false,
    areaLabel: raw,
    messageHi: `माफ़ कीजिए, अभी हमारी सेवा सिर्फ़ राजसमंद और काँकरोली में है। ("${raw}" सेवा क्षेत्र से बाहर है — आप पर्दे देख सकते हैं व व्हाट्सएप पर पूछ सकते हैं।)`,
    messageEn: `Sorry, our service is currently available only in Rajsamand and Kankroli ("${raw}" is outside our zone).`,
  };
}
