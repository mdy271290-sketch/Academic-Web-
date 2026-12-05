export interface AvatarParams {
  gender: 'male' | 'female';
  style: 'anime' | '3d' | 'classic' | 'chibi';
  skinTone: string;
  hairStyle: 'spiky' | 'sidepart' | 'curly' | 'long' | 'ponytail' | 'hijab';
  hairColor: string;
  expression: 'smile' | 'wink' | 'cool' | 'happy';
  accessory: 'none' | 'glasses' | 'cap' | 'headphones';
  bgTheme: 'sky' | 'rose' | 'emerald' | 'amber' | 'violet';
}

const BG_THEMES: Record<AvatarParams['bgTheme'], [string, string, string]> = {
  sky: ['#0284c7', '#0f172a', '#38bdf8'],
  rose: ['#e11d48', '#4c0519', '#fb7185'],
  emerald: ['#059669', '#022c22', '#34d399'],
  amber: ['#d97706', '#451a03', '#fbbf24'],
  violet: ['#7c3aed', '#2e1065', '#a78bfa'],
};

function drawCharacterPortrait(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  params: AvatarParams
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const skin = params.skinTone || '#f5cba7';
  const hair = params.hairColor || '#1e293b';
  const outfitColor = params.gender === 'female' ? '#fb7185' : '#38bdf8';
  const accentColor = params.gender === 'female' ? '#fda4af' : '#bae6fd';

  // Back hair for long/ponytail/hijab
  if (params.hairStyle === 'hijab') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, -10, 108, Math.PI * 0.9, Math.PI * 2.1);
    ctx.lineTo(118, 175);
    ctx.lineTo(-118, 175);
    ctx.closePath();
    ctx.fill();
  } else if (params.hairStyle === 'long' || params.gender === 'female') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.arc(0, -15, 98, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(106, 130);
    ctx.quadraticCurveTo(0, 150, -106, 130);
    ctx.closePath();
    ctx.fill();
  }

  if (params.hairStyle === 'ponytail') {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(90, -25, 28, 70, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shoulders / Hoodie / Academic Blazer
  ctx.fillStyle = outfitColor;
  ctx.beginPath();
  ctx.arc(0, 215, 145, Math.PI, 2 * Math.PI);
  ctx.fill();

  // Collar / Shirt highlight
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-36, 95);
  ctx.lineTo(0, 145);
  ctx.lineTo(36, 95);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.moveTo(-12, 118);
  ctx.lineTo(0, 165);
  ctx.lineTo(12, 118);
  ctx.closePath();
  ctx.fill();

  // Neck
  ctx.fillStyle = skin;
  ctx.fillRect(-24, 58, 48, 48);

  // Ears (hidden if hijab)
  if (params.hairStyle !== 'hijab') {
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(-85, -5, 18, 0, Math.PI * 2);
    ctx.arc(85, -5, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head / Face
  const headRadius = params.style === 'chibi' ? 92 : 84;
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0, -10, headRadius, 0, Math.PI * 2);
  ctx.fill();

  // Subtle 3D cheek shading if 3d/anime
  if (params.style === '3d' || params.style === 'anime' || params.style === 'chibi') {
    ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
    ctx.beginPath();
    ctx.ellipse(-44, 14, 16, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(44, 14, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = hair === '#1e293b' ? '#0f172a' : hair;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-48, -44);
  ctx.quadraticCurveTo(-34, -52, -20, -45);
  ctx.moveTo(20, -45);
  ctx.quadraticCurveTo(34, -52, 48, -44);
  ctx.stroke();

  // Eyes
  const eyeY = -20;
  if (params.expression === 'wink') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-34, eyeY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-31, eyeY - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(34, eyeY + 2, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else if (params.expression === 'happy') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(-34, eyeY + 4, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(34, eyeY + 4, 11, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-34, eyeY, 10.5, 0, Math.PI * 2);
    ctx.arc(34, eyeY, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-31, eyeY - 3, 3.5, 0, Math.PI * 2);
    ctx.arc(37, eyeY - 3, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nose
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-3, 5);
  ctx.lineTo(3, 7);
  ctx.stroke();

  // Mouth / Smile
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (params.expression === 'cool') {
    ctx.moveTo(-16, 28);
    ctx.quadraticCurveTo(4, 33, 20, 22);
    ctx.stroke();
  } else if (params.expression === 'happy') {
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(0, 22, 19, 0, Math.PI);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.arc(0, 18, 20, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // Front Hair / Hijab Trim
  ctx.fillStyle = hair;
  if (params.hairStyle === 'hijab') {
    ctx.beginPath();
    ctx.arc(0, -14, 92, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(0, -56, -90, -10);
    ctx.fill();
  } else if (params.hairStyle === 'spiky') {
    ctx.beginPath();
    ctx.arc(0, -34, 88, Math.PI, 2 * Math.PI);
    ctx.lineTo(75, -22);
    ctx.lineTo(48, -68);
    ctx.lineTo(24, -36);
    ctx.lineTo(0, -82);
    ctx.lineTo(-28, -42);
    ctx.lineTo(-56, -68);
    ctx.lineTo(-78, -24);
    ctx.closePath();
    ctx.fill();
  } else if (params.hairStyle === 'curly') {
    for (let angle = Math.PI; angle <= Math.PI * 2; angle += 0.32) {
      const hx = Math.cos(angle) * 76;
      const hy = -28 + Math.sin(angle) * 68;
      ctx.beginPath();
      ctx.arc(hx, hy, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Side part / sleek bangs
    ctx.beginPath();
    ctx.arc(0, -28, 90, Math.PI * 0.98, Math.PI * 2.02);
    ctx.quadraticCurveTo(28, -64, -76, -18);
    ctx.closePath();
    ctx.fill();
  }

  // Accessories
  if (params.accessory === 'glasses') {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4.5;
    ctx.strokeRect(-58, -36, 44, 30);
    ctx.strokeRect(14, -36, 44, 30);
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(14, -22);
    ctx.stroke();
  } else if (params.accessory === 'cap') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, -56, 86, Math.PI, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-95, -62, 165, 16);
  } else if (params.accessory === 'headphones') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, -18, 98, Math.PI, 2 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-106, -32, 20, 48);
    ctx.fillRect(86, -32, 20, 48);
  }

  ctx.restore();
}

export function generateAvatarCartoonDataUrl(params: Partial<AvatarParams> & { gender: 'male' | 'female' | 'student' }): string {
  const normalized: AvatarParams = {
    gender: params.gender === 'female' ? 'female' : 'male',
    style: params.style || 'anime',
    skinTone: params.skinTone || '#f5cba7',
    hairStyle: params.hairStyle || (params.gender === 'female' ? 'long' : 'spiky'),
    hairColor: params.hairColor || '#1e293b',
    expression: (params.expression as AvatarParams['expression']) || 'smile',
    accessory: (params.accessory as AvatarParams['accessory']) || 'none',
    bgTheme: params.bgTheme || (params.gender === 'female' ? 'rose' : 'sky'),
  };

  const canvas = document.createElement('canvas');
  canvas.width = 400;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const [c1, c2] = BG_THEMES[normalized.bgTheme];
  const bgGrad = ctx.createLinearGradient(0, 0, 400, 400);
  bgGrad.addColorStop(0, c1);
  bgGrad.addColorStop(1, c2);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 400, 400);

  // Outer decorative ring
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(200, 200, 182, 0, Math.PI * 2);
  ctx.stroke();

  drawCharacterPortrait(ctx, 200, 200, 1, normalized);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Excellence Teaching Home', 200, 382);

  return canvas.toDataURL('image/png');
}

export function generateCharacterCoverDataUrl(
  params: AvatarParams,
  info: { name: string; classLevel?: string; institution?: string; dream?: string }
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const [c1, c2, accent] = BG_THEMES[params.bgTheme || 'sky'];
  const grad = ctx.createLinearGradient(0, 0, 960, 360);
  grad.addColorStop(0, c2);
  grad.addColorStop(0.6, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 360);

  // Subtle decorative circles
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(840, 60, 160, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(140, 340, 140, 0, Math.PI * 2);
  ctx.fill();

  // Character circle backdrop on the right
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.arc(760, 185, 138, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(760, 185, 130, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = c1;
  ctx.fillRect(620, 45, 280, 280);
  drawCharacterPortrait(ctx, 760, 195, 0.72, params);
  ctx.restore();

  // Ring border around character
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(760, 185, 132, 0, Math.PI * 2);
  ctx.stroke();

  // Student info typography on the left
  ctx.fillStyle = accent;
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('EXCELLENCE TEACHING HOME · STUDENT PROFILE', 56, 78);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((info.name || 'শিক্ষার্থী').slice(0, 26), 56, 145);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  const sub = [info.classLevel, info.institution].filter(Boolean).join(' · ') || 'শিক্ষার্থী প্রোফাইল';
  ctx.fillText(sub.slice(0, 44), 56, 195);

  if (info.dream) {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(56, 232, 420, 46);
    ctx.fillStyle = '#fde047';
    ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`লক্ষ্য ও স্বপ্ন: ${info.dream.slice(0, 32)}`, 74, 261);
  }

  return canvas.toDataURL('image/png');
}
