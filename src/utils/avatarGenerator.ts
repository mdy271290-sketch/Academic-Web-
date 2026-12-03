export function generateAvatarCartoonDataUrl(params: {
  gender: 'male' | 'female' | 'student';
  style: 'anime' | '3d' | 'classic' | 'chibi';
  hairColor: string;
  expression: string;
  accessory: string;
}): string {
  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 400, 400);
  if (params.gender === 'female') {
    bgGrad.addColorStop(0, '#f43f5e');
    bgGrad.addColorStop(1, '#881337');
  } else {
    bgGrad.addColorStop(0, '#0284c7');
    bgGrad.addColorStop(1, '#0f172a');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 400, 400);

  // Outer ring
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(200, 200, 180, 0, Math.PI * 2);
  ctx.stroke();

  // Shoulders / Hoodie / Outfit
  ctx.fillStyle = params.gender === 'female' ? '#fb7185' : '#38bdf8';
  ctx.beginPath();
  ctx.arc(200, 420, 140, Math.PI, 2 * Math.PI);
  ctx.fill();

  // Face Skin
  ctx.fillStyle = '#fed7aa';
  ctx.beginPath();
  ctx.arc(200, 190, 85, 0, Math.PI * 2);
  ctx.fill();

  // Ears
  ctx.beginPath();
  ctx.arc(115, 190, 18, 0, Math.PI * 2);
  ctx.arc(285, 190, 18, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#0f172a';
  if (params.expression === 'wink') {
    ctx.beginPath();
    ctx.arc(165, 175, 9, 0, Math.PI * 2);
    ctx.fill();
    // wink right
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(235, 175, 10, Math.PI, 2 * Math.PI);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(165, 175, 9, 0, Math.PI * 2);
    ctx.arc(235, 175, 9, 0, Math.PI * 2);
    ctx.fill();
    // eye highlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(168, 172, 3, 0, Math.PI * 2);
    ctx.arc(238, 172, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smile / Mouth
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (params.expression === 'smile') {
    ctx.arc(200, 205, 22, 0.1 * Math.PI, 0.9 * Math.PI);
  } else if (params.expression === 'cool') {
    ctx.moveTo(180, 215);
    ctx.lineTo(220, 215);
  } else {
    ctx.arc(200, 210, 18, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  ctx.stroke();

  // Hair
  ctx.fillStyle = params.hairColor || '#1e293b';
  ctx.beginPath();
  if (params.gender === 'female') {
    // Long hair flow
    ctx.arc(200, 150, 92, Math.PI, 2 * Math.PI);
    ctx.lineTo(290, 260);
    ctx.lineTo(110, 260);
    ctx.closePath();
  } else {
    // Anime spikes / messy hair
    ctx.arc(200, 145, 88, 1.1 * Math.PI, 1.9 * Math.PI);
    ctx.lineTo(280, 180);
    ctx.lineTo(250, 110);
    ctx.lineTo(210, 95);
    ctx.lineTo(150, 110);
    ctx.closePath();
  }
  ctx.fill();

  // Glasses / Accessory
  if (params.accessory === 'glasses') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(142, 160, 38, 28);
    ctx.strokeRect(220, 160, 38, 28);
    ctx.beginPath();
    ctx.moveTo(180, 174);
    ctx.lineTo(220, 174);
    ctx.stroke();
  } else if (params.accessory === 'cap') {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(125, 95, 150, 30);
    ctx.fillRect(100, 115, 130, 15);
  }

  // Academic branding watermark badge
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Excellence Teaching Home', 200, 372);

  return canvas.toDataURL('image/png');
}
