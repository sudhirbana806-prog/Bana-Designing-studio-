import { CurtainProduct, StoreSettings } from '../types';
import { STUDIO_CONTACTS } from './contacts';

export const DEFAULT_PRODUCTS: CurtainProduct[] = [];

export const INITIAL_SETTINGS: StoreSettings = {
  storeName: STUDIO_CONTACTS.studioName,
  supportContactName: STUDIO_CONTACTS.ordersAndCurtains.name,
  supportPhone: '+91 98286 08144',
  whatsappPhone: STUDIO_CONTACTS.ordersAndCurtains.whatsapp,
  installationContactName: STUDIO_CONTACTS.measurementAndFitting.name,
  installationPhone: '+91 91660 13024',
  email: STUDIO_CONTACTS.masterAdminEmail,
  shopAddress: STUDIO_CONTACTS.address,
  offerBannerText:
    'राजसमंद व काँकरोली में होम नाप सेवा उपलब्ध · ₹2,500+ ऑर्डर पर निःशुल्क डिलीवरी',
  customReturnPolicy:
    'तैयार पर्दों पर 7-दिन एक्सचेंज; कस्टम नाप पर सिले पर्दों की फ़िटिंग व सिलाई संशोधन की पूर्ण गारंटी।',
  customReturnPolicyNotes:
    'कस्टमाइज़्ड सिलाई और ग्राहक की स्वीकृत नाप के अनुसार बने पर्दों में बदलाव/फ़िटिंग सुधार निःशुल्क किया जाता है।',
  aboutUsText:
    'बाना डिज़ाइनिंग स्टूडियो, काँकरोली (राजसमंद) — आपके घर के हर कमरे के लिए कस्टम पर्दे, रोमन/ज़ेब्रा/रोलर ब्लाइंड्स, नाप और संपूर्ण फ़िटिंग सेवा।',
  deliveryZones: [
    {
      id: 'kankroli-city',
      name: 'काँकरोली शहर (स्थानीय)',
      fee: 80,
      freeAbove: 2500,
      etaDays: '1–2 दिन',
    },
    {
      id: 'rajsamand-city',
      name: 'राजसमंद शहर व आसपास (15 किमी तक)',
      fee: 120,
      freeAbove: 3000,
      etaDays: '2–3 दिन',
    },
    {
      id: 'nathdwara-nearby',
      name: 'नाथद्वारा / रेलमगरा / आमेट / कुंभलगढ़',
      fee: 180,
      freeAbove: 4500,
      etaDays: '3–4 दिन',
    },
    {
      id: 'rajasthan-courier',
      name: 'अन्य राजस्थान / भारत कूरियर',
      fee: 250,
      freeAbove: 6000,
      etaDays: '4–6 दिन',
    },
  ],
  addonsPricing: {
    liningPerSqFt: {
      'बिना लाइनिंग': 0,
      'कॉटन लाइनिंग': 18,
      '100% ब्लैकआउट लाइनिंग': 35,
    },
    stylePerPanel: {
      'आईलेट रिंग्स (Eyelet)': 140,
      'रॉड पॉकेट (Rod Pocket)': 110,
      'पिंच प्लीट (Pinch Pleat)': 220,
      'रिपल फ़ोल्ड (Ripple Fold)': 260,
      'रोमन ब्लाइंड (Roman Blind)': 380,
      'ज़ेब्रा ब्लाइंड (Zebra Blind)': 450,
      'रोलर ब्लाइंड (Roller Blind)': 340,
    },
    rodFlat: {
      'रॉड नहीं चाहिए': 0,
      'स्टेनलेस स्टील रॉड': 450,
      'ब्रश्ड ब्रास रॉड': 780,
      'डबल चैनल ट्रैक': 950,
    },
    pleatsExtraPerPanel: {
      '1.8x मानक चुन्नट': 0,
      '2.0x मध्यम चुन्नट': 120,
      '2.2x रिच ड्रेप': 240,
    },
  },
  coupons: [
    {
      id: 'cpn-bana10',
      code: 'BANA10',
      title: '10% विशेष छूट (नए ऑर्डर पर)',
      discountType: 'percent',
      value: 10,
      minOrder: 2000,
      active: true,
    },
  ],
  styleVideos: {
    rodDrape: '',
    romanBlind: '',
    zebraBlind: '',
    rollerBlind: '',
  },
};
