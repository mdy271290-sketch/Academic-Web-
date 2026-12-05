export function isSafeUrl(url?: string): boolean {
  if (!url) return false;
  if (
    url.startsWith('/assets/') ||
    url.startsWith('/src/assets/') ||
    url.startsWith('/api/entertainment/media/') ||
    url.startsWith('data:image/') ||
    url.startsWith('data:application/pdf')
  ) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function validatePdfFileSize(file: File, maxMb = 6.5): { ok: boolean; error?: string } {
  const maxBytes = maxMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `ফাইলের সাইজ ${maxMb} মেগাবাইটের কম হতে হবে (বর্তমান সাইজ: ${(file.size / (1024 * 1024)).toFixed(1)} MB)।`,
    };
  }
  return { ok: true };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDim = 1280,
  quality = 0.82
): Promise<string> {
  const raw = await readFileAsDataUrl(file);
  if (!raw.startsWith('data:image/')) return raw;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (!width || !height) {
          resolve(raw);
          return;
        }
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(raw);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed && compressed.length < raw.length ? compressed : raw);
      } catch {
        resolve(raw);
      }
    };
    img.onerror = () => resolve(raw);
    img.src = raw;
  });
}

const CATEGORY_PALETTES: Record<string, { bg1: string; bg2: string; accent: string; label: string }> = {
  Islamic: { bg1: '#064e3b', bg2: '#022c22', accent: '#fbbf24', label: 'ইসলামিক সাহিত্য' },
  Fiction: { bg1: '#1e1b4b', bg2: '#0f172a', accent: '#38bdf8', label: 'ফিকশন ও গল্প' },
  'Non-Fiction': { bg1: '#1e293b', bg2: '#0f172a', accent: '#f59e0b', label: 'নন-ফিকশন' },
  'Self-Development': { bg1: '#0c4a6e', bg2: '#082f49', accent: '#34d399', label: 'আত্মউন্নয়নমূলক' },
  Literature: { bg1: '#4c1d95', bg2: '#1e1b4b', accent: '#fcd34d', label: 'সাহিত্য' },
  Academic: { bg1: '#0f172a', bg2: '#1e3a8a', accent: '#38bdf8', label: 'একাডেমিক' },
};

export function generateBookCoverDataUrl(params: {
  title: string;
  author: string;
  publisher?: string;
  category?: string;
}): string {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const palette = CATEGORY_PALETTES[params.category || 'Self-Development'] || CATEGORY_PALETTES['Self-Development'];

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 480, 640);
  grad.addColorStop(0, palette.bg1);
  grad.addColorStop(1, palette.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 480, 640);

  // Subtle spine shadow on the left
  const spineGrad = ctx.createLinearGradient(0, 0, 28, 0);
  spineGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
  spineGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, 28, 640);

  // Decorative inner border frame
  ctx.strokeStyle = palette.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, 416, 576);
  ctx.globalAlpha = 1;

  // Geometric emblem at top center
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(240, 118, 36, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(240, 74);
  ctx.lineTo(276, 118);
  ctx.lineTo(240, 162);
  ctx.lineTo(204, 118);
  ctx.closePath();
  ctx.stroke();

  // Category label
  ctx.fillStyle = palette.accent;
  ctx.font = '600 15px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(palette.label.toUpperCase(), 240, 198);

  // Book title (wrapped)
  const titleText = (params.title || 'শিরোনামহীন বই').trim();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  const words = titleText.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';
  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > 360) {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);

  const visibleLines = lines.slice(0, 4);
  let y = 275;
  for (const line of visibleLines) {
    ctx.fillText(line, 240, y);
    y += 46;
  }

  // Divider line
  ctx.fillStyle = palette.accent;
  ctx.fillRect(180, Math.max(y + 18, 430), 120, 3);

  // Author name
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 20px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.fillText(params.author || 'অজানা লেখক', 240, Math.max(y + 62, 480));

  // Publisher footer
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '500 14px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.fillText(params.publisher || 'Excellence Teaching Home', 240, 578);

  return canvas.toDataURL('image/png');
}

export function generateArticleThumbnailDataUrl(params: {
  title: string;
  author?: string;
  category?: string;
  type?: 'Article' | 'Blog';
  tags?: string[];
}): string {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isBlog = params.type === 'Blog';
  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  if (isBlog) {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#451a03');
    grad.addColorStop(1, '#78350f');
  } else {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#0c4a6e');
    grad.addColorStop(1, '#1e3a8a');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  // Decorative background rings
  ctx.fillStyle = isBlog ? 'rgba(245, 158, 11, 0.12)' : 'rgba(56, 189, 248, 0.12)';
  ctx.beginPath();
  ctx.arc(820, 110, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(140, 460, 130, 0, Math.PI * 2);
  ctx.fill();

  const accent = isBlog ? '#fbbf24' : '#38bdf8';

  // Top Type + Category Pill
  ctx.fillStyle = accent;
  ctx.fillRect(60, 56, 12, 30);
  ctx.font = '700 18px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.textAlign = 'left';
  const badgeText = `${isBlog ? 'ব্লগ পোস্ট' : 'শিক্ষামূলক আর্টিকেল'}  ·  ${params.category || 'সাধারণ'}`;
  ctx.fillText(badgeText, 86, 78);

  // Multi-line Title wrapping
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  const words = (params.title || 'Excellence Teaching Home আর্টিকেল').trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > 820) {
      if (line) lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  let y = 165;
  for (const l of lines.slice(0, 4)) {
    ctx.fillText(l, 60, y);
    y += 60;
  }

  // Hashtag chips
  const tags = (params.tags || []).slice(0, 5);
  if (tags.length > 0) {
    let tx = 60;
    const ty = Math.max(y + 22, 380);
    ctx.font = '700 16px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
    for (const tag of tags) {
      const label = tag.startsWith('#') ? tag : `#${tag}`;
      const w = ctx.measureText(label).width + 24;
      if (tx + w > 900) break;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(tx, ty - 24, w, 34);
      ctx.fillStyle = accent;
      ctx.fillText(label, tx + 12, ty - 2);
      tx += w + 12;
    }
  }

  // Footer Author & Brand
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 18px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.fillText(`লেখক: ${params.author || 'Excellence Teaching Home'}`, 60, 488);

  ctx.textAlign = 'right';
  ctx.fillStyle = accent;
  ctx.font = '700 16px "Plus Jakarta Sans", "Hind Siliguri", sans-serif';
  ctx.fillText('Excellence Teaching Home', 900, 488);

  return canvas.toDataURL('image/png');
}

