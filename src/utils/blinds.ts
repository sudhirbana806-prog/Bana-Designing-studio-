import { CurtainStyle, StyleVideosConfig, VideoStyleCategory } from '../types';

export const ALL_CURTAIN_STYLES: CurtainStyle[] = [
  'आईलेट रिंग्स (Eyelet)',
  'रॉड पॉकेट (Rod Pocket)',
  'पिंच प्लीट (Pinch Pleat)',
  'रिपल फ़ोल्ड (Ripple Fold)',
  'रोमन ब्लाइंड (Roman Blind)',
  'ज़ेब्रा ब्लाइंड (Zebra Blind)',
  'रोलर ब्लाइंड (Roller Blind)',
];

export const BLIND_STYLES: CurtainStyle[] = [
  'रोमन ब्लाइंड (Roman Blind)',
  'ज़ेब्रा ब्लाइंड (Zebra Blind)',
  'रोलर ब्लाइंड (Roller Blind)',
];

export function isBlindStyle(style: CurtainStyle): boolean {
  return (
    style.includes('रोमन') ||
    style.includes('ज़ेब्रा') ||
    style.includes('रोलर') ||
    /blind/i.test(style)
  );
}

export function getVideoCategoryForStyle(style: CurtainStyle): VideoStyleCategory {
  if (style.includes('रोमन') || /roman/i.test(style)) return 'romanBlind';
  if (style.includes('ज़ेब्रा') || /zebra/i.test(style)) return 'zebraBlind';
  if (style.includes('रोलर') || /roller/i.test(style)) return 'rollerBlind';
  return 'rodDrape';
}

export function getStyleVideoUrl(
  style: CurtainStyle,
  styleVideos?: StyleVideosConfig,
  productVideoUrl?: string
): string {
  const prodUrl = (productVideoUrl || '').trim();
  if (prodUrl) return prodUrl;
  const cat = getVideoCategoryForStyle(style);
  const catUrl = (styleVideos?.[cat] || '').trim();
  return catUrl;
}

export function parseEmbedVideo(url: string): { kind: 'direct' | 'youtube' | 'vimeo'; src: string } {
  const clean = url.trim();

  // YouTube standard, shorts, or youtu.be links
  const ytMatch = clean.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/i
  );
  if (ytMatch && ytMatch[1]) {
    return {
      kind: 'youtube',
      src: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0&playsinline=1`,
    };
  }

  // Vimeo links
  const vimeoMatch = clean.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      kind: 'vimeo',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
    };
  }

  return { kind: 'direct', src: clean };
}
