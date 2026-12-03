export function isSafeUrl(url?: string): boolean {
  if (!url) return false;
  if (url.startsWith('/assets/') || url.startsWith('data:image/') || url.startsWith('data:application/pdf')) {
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
