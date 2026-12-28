// 내 서재 책장을 그림으로 그린다. 문장 카드(card.ts)와 같은 배경색을 쓴다.
// 책등 그림이 있으면 그 그림을, 없으면 색 책등을 화면의 책장과 같은 크기 규칙으로 그린다. 책이 적을수록 크게 그린다.
import type { CardStyle } from './card';
import { isDone, spineStyle } from './lib';
import type { SpineImage } from './spineImg';
import type { Reading } from './types';

// 화면 책장(Shelf.tsx)의 책등 그림 크기와 같게: 색 책등보다 1.35배 높고 비율은 그대로
interface Photo { img: HTMLImageElement; ratio: number }
type Size = (b: Reading) => { w: number; h: number; photo?: HTMLImageElement };
const sizer = (photos: ReadonlyMap<string, Photo>): Size => (b) => {
  const s = spineStyle(b);
  const p = photos.get(b.id);
  if (!p) return { w: s.width, h: s.height };
  const h = Math.round(s.height * 1.35);
  return { w: Math.max(14, Math.round(h * p.ratio)), h, photo: p.img };
};

// 그림을 못 받은 책은 색 책등으로 그린다. crossOrigin 이 있어야 그림을 저장할 수 있다 (예스24는 허용한다)
function loadPhoto({ url, ratio }: SpineImage) {
  return new Promise<Photo | null>((ok) => {
    const img = new Image();
    const done = (v: Photo | null) => {
      clearTimeout(t);
      ok(v);
    };
    const t = setTimeout(() => done(null), 8000);
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => done({ img, ratio });
    img.onerror = () => done(null);
    img.src = url;
  });
}

export interface ShelfGroup {
  label?: string; // 분류별일 때 '800 문학'
  books: Reading[];
}

export const SHELF_RATIOS = [
  { id: 'story', label: '스토리 9:16', h: 1920, top: 250, bottom: 250 }, // 스토리는 위아래를 이름·답장 칸이 덮는다
  { id: 'feed', label: '피드 4:5', h: 1350, top: 80, bottom: 80 },
] as const;
export type ShelfRatio = (typeof SHELF_RATIOS)[number];

const W = 1080;
const PAD = 70;
const ROOM = W - PAD * 2 - 24; // 선반 안쪽 너비
const SERIF = '"Noto Serif KR", serif';
const SANS = 'Pretendard, system-ui, sans-serif';
const WOOD = '#d2b48c';
const HEAD = 190; // 제목과 권수가 차지하는 높이
const FOOT = 70;
const GAP = 2;

// 선반 한 줄은 여러 분류가 옆으로 이어 쓴다. 분류 이름은 그 묶음 위에 적는다
interface Part { label?: string; books: Reading[]; width: number }
type Line = Part[];

const labelFont = (k: number) => `600 ${Math.max(22, 10 * k)}px ${SERIF}`;

function layout(ctx: CanvasRenderingContext2D, groups: ShelfGroup[], k: number, size: Size) {
  ctx.font = labelFont(k);
  const lines: Line[] = [[]];
  let used = 0;
  for (const g of groups) {
    const name = g.label ? ctx.measureText(g.label).width : 0;
    let part: Part | null = null;
    for (const b of g.books) {
      const w = size(b).w * k;
      let line = lines[lines.length - 1];
      const lead = part ? GAP * k : line.length ? 14 * k : 0; // 분류 사이는 조금 띄운다
      const need = part ? Math.max(part.width + lead + w, name) - Math.max(part.width, name) : lead + Math.max(w, name);
      if (line.length && used + need > ROOM) {
        lines.push((line = []));
        used = 0;
        part = null;
      }
      if (!part) {
        const gap = line.length ? 14 * k : 0;
        part = { label: g.label, books: [b], width: w };
        line.push(part);
        used += gap + Math.max(w, name);
      } else {
        used += Math.max(part.width + GAP * k + w, name) - Math.max(part.width, name);
        part.books.push(b);
        part.width += GAP * k + w;
      }
    }
  }
  return lines.filter((l) => l.length);
}

const labelHeight = (l: Line, k: number) => (l.some((p) => p.label) ? Math.max(22, 10 * k) * 1.6 : 0);
const lineHeight = (l: Line, k: number, size: Size) => labelHeight(l, k) + Math.max(...l.flatMap((p) => p.books.map((b) => size(b).h))) * k + 16 + 40;

/** 세로쓰기: 한글·한자는 세워서, 영문·숫자는 눕혀서. room 을 넘으면 … 로 줄인다 */
function vertical(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, size: number, room: number, draw = true) {
  const parts = text.match(/[ᄀ-ᇿ　-鿿가-힯＀-￯]|[^ᄀ-ᇿ　-鿿가-힯＀-￯]+/g) ?? [];
  const chars = parts.flatMap((p) => [...p]);
  const adv = (c: string) => (/[ᄀ-鿿가-힯＀-￯]/.test(c) ? size * 1.08 : ctx.measureText(c).width);
  const total = chars.reduce((s, c) => s + adv(c), 0);
  if (!draw) return total <= room;
  let used = 0;
  for (const c of chars) {
    const a = adv(c);
    if (used + a > room - (total > room ? size : 0)) {
      ctx.fillText('⋮', cx, y + used + size / 2);
      break;
    }
    if (/[ᄀ-鿿가-힯＀-￯]/.test(c)) ctx.fillText(c, cx, y + used + a / 2);
    else {
      ctx.save();
      ctx.translate(cx, y + used + a / 2);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(c, 0, 0);
      ctx.restore();
    }
    used += a;
  }
  return total <= room;
}

function bookmark(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, k: number) {
  // 읽는 중인 책의 책갈피
  const rx = x + w - 13 * k;
  ctx.beginPath();
  ctx.moveTo(rx, y);
  ctx.lineTo(rx + 6 * k, y);
  ctx.lineTo(rx + 6 * k, y + 20 * k);
  ctx.lineTo(rx + 3 * k, y + 15.6 * k);
  ctx.lineTo(rx, y + 20 * k);
  ctx.fillStyle = '#8f2f38';
  ctx.fill();
}

function spine(ctx: CanvasRenderingContext2D, r: Reading, x: number, floor: number, k: number, size_: Size) {
  const s = spineStyle(r);
  const box = size_(r);
  const w = box.w * k;
  const h = box.h * k;
  const y = floor - h;
  if (box.photo) {
    ctx.drawImage(box.photo, x, y, w, h);
    if (!isDone(r)) bookmark(ctx, x, y, w, k);
    return;
  }
  const fill = (style: string | CanvasGradient, fx: number, fy: number, fw: number, fh: number) => {
    ctx.fillStyle = style;
    ctx.fillRect(fx, fy, fw, fh);
  };
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, [3 * k, 3 * k, 0, 0]);
  ctx.fillStyle = s.color;
  ctx.fill();
  const sheen = ctx.createLinearGradient(x, 0, x + w, 0);
  sheen.addColorStop(0, '#ffffff1f');
  sheen.addColorStop(0.3, '#ffffff00');
  sheen.addColorStop(1, '#0000001f');
  fill(sheen, x, y, w, h);
  // 표지의 보조 색이 책등 아래쪽에 은은하게 번진다
  if (s.accented) {
    const fade = ctx.createLinearGradient(0, y + h * 0.42, 0, floor);
    fade.addColorStop(0, s.accent + '00');
    fade.addColorStop(1, s.accent + '9e');
    fill(fade, x, y + h * 0.42, w, h * 0.58);
  }

  const a = s.accented ? 0.9 : 0.35;
  const deco = s.accent;
  ctx.globalAlpha = a * (s.variant === 1 ? 0.85 : 1);
  if (s.variant === 1) {
    fill(deco, x, y + 15 * k, w, 8 * k);
    fill(deco, x, floor - 42 * k, w, 4 * k);
  } else if (s.variant === 2) {
    ctx.globalAlpha = 0.3;
    for (let sy = y + 4 * k; sy < floor; sy += 9 * k) fill('#ffffff', x, sy, w, 2 * k);
  } else if (s.variant === 3) {
    ctx.strokeStyle = deco;
    ctx.lineWidth = 2 * k;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 15.5 * k, 5.5 * k, 0, Math.PI * 2);
    ctx.stroke();
  } else if (s.variant === 4) {
    fill(deco, x, y + 14 * k, w, 4 * k);
    fill(deco, x, y + 22 * k, w, 4 * k);
  } else if (s.variant === 5) {
    fill(deco, x, y, w, 9 * k);
    fill(deco, x + w * 0.2, floor - 8 * k, w * 0.6, 2 * k);
  } else if (s.variant === 6) {
    for (const dy of [12, 17, 22]) fill(deco, x + w * 0.2, y + dy * k, w * 0.6, 2 * k);
    fill(deco, x + w * 0.2, floor - 8 * k, w * 0.6, 2 * k);
  } else if (s.variant === 7) {
    ctx.fillStyle = deco;
    ctx.beginPath();
    const cx = x + w / 2, cy = y + 16 * k, d = 7 * k;
    ctx.moveTo(cx, cy - d); ctx.lineTo(cx + d, cy); ctx.lineTo(cx, cy + d); ctx.lineTo(cx - d, cy);
    ctx.fill();
    fill(deco, x + w * 0.2, floor - 8 * k, w * 0.6, 2 * k);
  } else {
    fill(deco, x + w * 0.2, y + 9 * k, w * 0.6, 2 * k);
    fill(deco, x + w * 0.2, floor - 8 * k, w * 0.6, 2 * k);
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = s.ink;

  // 아래에서부터: 분류 표, 저자, 그리고 남는 자리가 제목
  let bottom = floor - 14 * k;
  if (r.kdc) {
    fill('#fbfaf7', x + w * 0.13, bottom - 14 * k, w * 0.74, 14 * k);
    ctx.fillStyle = '#26292b';
    ctx.font = `600 ${9 * k}px ${SANS}`;
    ctx.fillText(r.kdc, x + w / 2, bottom - 6.5 * k);
    bottom -= 18 * k;
  }
  ctx.fillStyle = s.ink;
  const author = r.author.split(',')[0];
  ctx.font = `400 ${9 * k}px ${SANS}`;
  const authorRoom = Math.min(h * 0.28, [...author].length * 9.8 * k);
  ctx.globalAlpha = 0.75;
  vertical(ctx, author, x + w / 2, bottom - authorRoom, 9 * k, authorRoom);
  ctx.globalAlpha = 1;

  const top = y + ([1, 3, 4, 6, 7].includes(s.variant) ? 28 : 18) * k;
  const room = bottom - authorRoom - 6 * k - top;
  // 긴 제목은 글자를 조금 줄여서 덜 잘리게 한다
  let size = 13 * k;
  for (; size > 10.5 * k; size -= 0.5 * k) {
    ctx.font = `700 ${size}px ${SERIF}`;
    if (vertical(ctx, r.title, 0, 0, size, room, false)) break;
  }
  ctx.font = `700 ${size}px ${SERIF}`;
  vertical(ctx, r.title, x + w / 2, top, size, room);

  if (!isDone(r)) bookmark(ctx, x, y, w, k);
}

export async function drawShelfCard(title: string, stats: string, groups: ShelfGroup[], style: CardStyle, ratio: ShelfRatio, images: ReadonlyMap<string, SpineImage>): Promise<Blob> {
  const photos = new Map<string, Photo>();
  await Promise.all(groups.flatMap((g) => g.books).map(async (b) => {
    const found = images.get(b.id);
    const photo = found && (await loadPhoto(found));
    if (photo) photos.set(b.id, photo);
  }));
  const size = sizer(photos);
  const used = `${title}${stats}읽은 책장외권⋮${groups.map((g) => (g.label ?? '') + g.books.map((b) => b.title + b.author).join('')).join('')}`;
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 40px ${SERIF}`, used))).catch(() => {});

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = ratio.h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, W, ratio.h);

  // 다 들어가는 가장 큰 배율을 고른다
  const room = ratio.h - ratio.top - ratio.bottom - HEAD - FOOT;
  let k = 3.6;
  let lines = layout(ctx, groups, k, size);
  const total = () => lines.reduce((s, l) => s + lineHeight(l, k, size), 0);
  while (total() > room && k > 0.8) {
    k -= 0.05;
    lines = layout(ctx, groups, k, size);
  }
  // 조금만 줄여서 한 줄에 다 꽂히면 두 줄로 나누지 않는다
  if (groups.length === 1 && lines.length > 1) {
    const list = groups[0].books;
    const one = (ROOM - 1) / list.reduce((n, b, i) => n + size(b).w + (i ? GAP : 0), 0);
    if (one >= k * 0.75) {
      k = one;
      lines = layout(ctx, groups, k, size);
    }
  }
  // 가장 작게 해도 넘치면 뒤의 선반을 빼고 권수를 적는다
  let left = 0;
  while (total() > room && lines.length > 1) {
    left += lines.pop()!.reduce((n, p) => n + p.books.length, 0);
  }

  // 전체를 위아래 가운데에 놓는다
  let y = ratio.top + Math.max(0, (room - total()) / 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = style.ink;
  ctx.font = `600 62px ${SERIF}`;
  ctx.fillText(title, PAD, y + 80);
  ctx.fillStyle = style.sub;
  ctx.font = `400 34px ${SERIF}`;
  ctx.fillText(stats, PAD, y + 140);
  y += HEAD;

  for (const l of lines) {
    const h = lineHeight(l, k, size);
    const floor = y + h - 16 - 40;
    let x = PAD + 12;
    for (const p of l) {
      let bx = x;
      for (const b of p.books) {
        spine(ctx, b, bx, floor, k, size);
        bx += (size(b).w + GAP) * k;
      }
      let w = p.width;
      if (p.label) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = style.accent;
        ctx.font = labelFont(k);
        ctx.fillText(p.label, x, y + Math.max(22, 10 * k));
        w = Math.max(w, ctx.measureText(p.label).width);
      }
      x += w + 14 * k;
    }
    ctx.fillStyle = WOOD;
    ctx.fillRect(PAD, floor, W - PAD * 2, 16);
    y += h;
  }

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = style.sub;
  ctx.font = `400 28px ${SERIF}`;
  ctx.fillText(`${left ? `외 ${left}권  ` : ''}읽은 책장`, W - PAD, y + 40);
  if (photos.size) {
    ctx.textAlign = 'left';
    ctx.fillText('책등 그림: 예스24', PAD, y + 40);
  }

  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('shelf card'))), 'image/png'));
}
