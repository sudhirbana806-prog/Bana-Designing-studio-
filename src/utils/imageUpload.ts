/**
 * Compresses an uploaded curtain image file using an offscreen canvas
 * so it remains crisp in product cards/modals while staying well under Firestore's 1MB document limit (< 160 KB).
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 960,
  maxChars = 190000
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('कृपया केवल फ़ोटो फ़ाइल (.jpg, .png, .webp) चुनें।');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('फ़ोटो लोड नहीं हो सकी।'));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('ब्राउज़र में फ़ोटो प्रोसेस नहीं हो सकी।');
    }
    ctx.fillStyle = '#FAF9F7';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/webp', quality);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    while (dataUrl.length > maxChars && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > maxChars) {
      // Scale down further if needed
      const smallCanvas = document.createElement('canvas');
      smallCanvas.width = Math.round(width * 0.65);
      smallCanvas.height = Math.round(height * 0.65);
      const sctx = smallCanvas.getContext('2d');
      if (sctx) {
        sctx.fillStyle = '#FAF9F7';
        sctx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
        sctx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
        dataUrl = smallCanvas.toDataURL('image/jpeg', 0.7);
      }
    }

    if (dataUrl.length > maxChars) {
      throw new Error('यह फ़ोटो बहुत बड़ी है। कृपया छोटी फ़ोटो अपलोड करें।');
    }

    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
