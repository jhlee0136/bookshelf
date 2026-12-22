// 표지에서 대표 색을 뽑아 책등 색으로 쓴다.
// 카카오·국립중앙도서관 서버는 다른 사이트가 이미지 색을 읽는 것을 허용하지 않아서, 서버 함수(cover)가 대신 받아 준다.
// 이미지는 저장하지 않고 색(#rrggbb)만 이 기기에 기억한다. 못 읽은 책은 이름으로 정한 색을 그대로 쓴다.
import { useEffect, useSyncExternalStore } from 'react';

const KEY = 'readlog.tint.v1';
const COVER_API = import.meta.env.VITE_SUPABASE_URL ? `${String(import.meta.env.VITE_SUPABASE_URL).replace(/\/$/, '')}/functions/v1/cover` : '';

const mem = new Map<string, string>();
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>)) mem.set(k, v);
} catch {
  /* 저장된 것이 깨졌으면 새로 뽑는다 */
}
const subs = new Set<() => void>();
let version = 0;
const failed = new Set<string>(); // 이번 접속에서 못 읽은 것 (다음에 다시 시도)
const queue: string[] = [];
let running = 0;

/** 책등에 쓸 표지 색 (아직 못 뽑았으면 undefined) */
export const tintOf = (cover?: string) => (cover ? mem.get(cover) : undefined);

/** 배경색 위에서 읽히는 글자색 */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // 흰 글씨와 짙은 글씨 중 대비가 큰 쪽
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.0724 ? '#fff' : '#26292b';
}

const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0');

function toHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

/** 픽셀들에서 대표 색을 고른다. 채도가 있고 너무 밝거나 어둡지 않은 색에 힘을 실어, 하얀 여백이나 검은 띠에 끌려가지 않게 한다 */
export function dominant(px: Uint8ClampedArray | number[]) {
  const bins = new Map<number, { w: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const [, s, l] = toHsl(r, g, b);
    const w = (0.25 + s * 2) * (1 - Math.abs(2 * l - 1) ** 3);
    if (w <= 0.01) continue;
    const key = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const bin = bins.get(key) ?? { w: 0, r: 0, g: 0, b: 0 };
    bin.w += w; bin.r += r * w; bin.g += g * w; bin.b += b * w;
    bins.set(key, bin);
  }
  let best: { w: number; r: number; g: number; b: number } | null = null;
  for (const bin of bins.values()) if (!best || bin.w > best.w) best = bin;
  if (!best) return null;
  let [h, s, l] = toHsl(best.r / best.w, best.g / best.w, best.b / best.w);
  // 책장의 차분한 색감에 맞춘다 (너무 쨍하거나 너무 밝고 어두운 책등은 눌러 준다)
  s = Math.min(s, 0.55);
  l = Math.min(0.78, Math.max(0.28, l));
  const [r, g, b] = fromHsl(h, s, l);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

/** 이 주소를 브라우저가 읽을 수 있는 길로 바꾼다. 읽을 길이 없으면 null */
function readable(cover: string) {
  if (cover.startsWith('data:') || cover.startsWith('blob:')) return cover;
  try {
    if (new URL(cover, location.href).origin === location.origin) return cover;
  } catch {
    return null;
  }
  return COVER_API ? `${COVER_API}?url=${encodeURIComponent(cover)}` : null;
}

async function extract(cover: string) {
  const src = readable(cover);
  if (!src) throw new Error('no route');
  const res = await fetch(src);
  if (!res.ok) throw new Error('fetch ' + res.status);
  const url = URL.createObjectURL(await res.blob());
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  const w = 40, h = Math.max(1, Math.round(((img.naturalHeight || 58) / (img.naturalWidth || 40)) * 40));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const color = dominant(ctx.getImageData(0, 0, w, h).data);
  if (!color) throw new Error('blank');
  return color;
}

function pump() {
  while (running < 3 && queue.length) {
    const cover = queue.shift()!;
    running++;
    extract(cover)
      .then((color) => {
        mem.set(cover, color);
        try {
          localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(mem)));
        } catch {
          /* 저장 공간이 없으면 이번 접속에서만 쓴다 */
        }
        version++;
        subs.forEach((f) => f());
      })
      .catch(() => failed.add(cover))
      .finally(() => {
        running--;
        pump();
      });
  }
}

/** 책장에 보이는 책들의 표지 색을 뽑아 둔다. 새 색이 생기면 다시 그린다 */
export function useCoverTints(covers: string[]) {
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => version);
  const key = covers.join('\n');
  useEffect(() => {
    for (const c of new Set(covers)) {
      if (!c || mem.has(c) || failed.has(c) || queue.includes(c)) continue;
      queue.push(c);
    }
    pump();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
