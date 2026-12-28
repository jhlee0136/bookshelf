// 문장 하나를 그림으로 그린다. 크기는 인스타그램 스토리(9:16)와 휴대폰 배경화면(9:19.5) 두 가지.
// 스토리는 위아래 약 250px 를 이름·답장 칸이, 배경화면은 위쪽을 시계가 덮으므로 글자는 그 안쪽에 둔다

export interface CardLine {
  text: string;
  title: string;
  author: string;
  page?: number;
}

export const CARD_STYLES = [
  { id: 'paper', label: '종이', bg: '#f7f2e6', ink: '#26292b', sub: '#74716a', accent: '#31504b' },
  { id: 'green', label: '초록', bg: '#31504b', ink: '#f7f2e6', sub: '#c3cfc6', accent: '#e8c878' },
  { id: 'night', label: '밤', bg: '#232528', ink: '#ece6d8', sub: '#9b978d', accent: '#e8b868' },
] as const;

export type CardStyle = (typeof CARD_STYLES)[number];

// 사진 배경 위에서는 흰 글씨를 쓴다
const ON_PHOTO = { bg: '#000', ink: '#ffffff', sub: '#ffffffd0', accent: '#ffffff' };

const W = 1080;
export const CARD_SIZES = [
  // h: 그림 높이, top·room: 문장이 놓이는 자리, shift: 제목 줄을 내리는 만큼
  { id: 'story', label: '스토리', h: 1920, top: 520, room: 840, shift: 0 },
  { id: 'wall', label: '배경화면', h: 2340, top: 780, room: 920, shift: 340 },
] as const;
export type CardSize = (typeof CARD_SIZES)[number];
const PAD = 110;
const SERIF = '"Noto Serif KR", serif';

/** 긴 글을 문장 단위로 나눈다 (카드에 넣을 부분을 고를 때) */
export const sentences = (text: string) =>
  (text.match(/.+?(?:[.!?…。]+["'”’)\]]*(?=\s|$)|$)/gm) ?? []).map((s) => s.trim()).filter(Boolean);

/** 고른 문장을 잇는다. 건너뛴 곳은 …로 표시 */
export const joinPicked = (all: string[], picked: number[]) =>
  [...picked].sort((a, b) => a - b).map((n, i, list) => (i > 0 && n !== list[i - 1] + 1 ? `… ${all[n]}` : all[n])).join(' ');

/** 폭에 맞게 줄을 나눈다. 양쪽 정렬에서 띄어쓰기가 벌어지지 않게 한글은 글자에서 끊고,
    영문 낱말·숫자는 붙여 두며, 문장 부호는 줄 맨 앞(여는 부호는 맨 끝)에 오지 않게 한다 */
const UNIT = /\s+|["'‘“([{<《〈「『]*(?:[A-Za-z0-9]+(?:[.,'’-][A-Za-z0-9]+)*|[^\s])[.,!?…:;"'’”)\]}>》〉」』%~]*/g;
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  const ends = new Set<number>(); // 문단의 마지막 줄 (양쪽으로 벌리지 않는다)
  for (const para of text.split('\n')) {
    let line = '';
    let space = '';
    for (const unit of para.trim().match(UNIT) ?? []) {
      if (/^\s/.test(unit)) {
        space = ' ';
        continue;
      }
      const next = line ? line + space + unit : unit;
      space = '';
      if (ctx.measureText(next).width <= max) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      // 한 덩어리가 한 줄보다 길면 글자에서 끊는다
      for (const ch of unit) {
        if (line && ctx.measureText(line + ch).width > max) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    ends.add(lines.length);
    lines.push(line);
  }
  return { lines, ends };
}

/** 낱말 사이를 벌려 양쪽 끝을 맞춘다. 낱말이 하나뿐이면 그대로 둔다 */
function justified(ctx: CanvasRenderingContext2D, line: string, x: number, y: number, width: number) {
  const words = line.split(' ');
  if (words.length < 2) return ctx.fillText(line, x, y);
  const gap = (width - words.reduce((s, w) => s + ctx.measureText(w).width, 0)) / (words.length - 1);
  for (const w of words) {
    ctx.fillText(w, x, y);
    x += ctx.measureText(w).width + gap;
  }
}

/** 한 줄에 안 들어가면 뒤를 줄인다 */
function clip(ctx: CanvasRenderingContext2D, s: string, max: number) {
  if (ctx.measureText(s).width <= max) return s;
  let t = s;
  while (t && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

export async function drawCard(q: CardLine, picked: CardStyle, photo?: HTMLImageElement, shape: CardSize = CARD_SIZES[0]): Promise<Blob> {
  const { h: H, top, room, shift } = shape;
  const style = photo ? ON_PHOTO : picked;
  const author = [q.author.split(',')[0], q.page ? `${q.page}쪽` : ''].filter(Boolean).join(', ');
  // 한글 글꼴은 쓰는 글자만 내려받으므로, 그리기 전에 필요한 글자를 알려 준다
  const used = `${q.text}${q.title}${author}읽은 책장“…`;
  await Promise.all([400, 600].map((w) => document.fonts.load(`${w} 40px ${SERIF}`, used))).catch(() => {});

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;

  // 긴 문장은 글자를 줄여서 맞추고, 가장 작게 해도 넘치면 자르지 않고 그림을 아래로 늘린다
  let size = 64;
  let wrapped: ReturnType<typeof wrap>;
  for (; ; size -= 2) {
    ctx.font = `400 ${size}px ${SERIF}`;
    wrapped = wrap(ctx, q.text.trim(), W - PAD * 2);
    if (wrapped.lines.length * size * 1.75 <= room || size <= 30) break;
  }
  const { lines, ends } = wrapped;
  const lh = size * 1.75;
  const extra = Math.max(0, Math.ceil(lines.length * lh - room));
  canvas.width = W;
  canvas.height = H + extra;
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, W, H + extra);
  if (photo) {
    // 카드를 빈틈없이 채우고 넘치는 부분은 자른 뒤, 글자가 읽히도록 어둡게 덮는다
    const k = Math.max(W / photo.naturalWidth, (H + extra) / photo.naturalHeight);
    const w = photo.naturalWidth * k;
    const h = photo.naturalHeight * k;
    ctx.drawImage(photo, (W - w) / 2, (H + extra - h) / 2, w, h);
    ctx.fillStyle = '#00000073';
    ctx.fillRect(0, 0, W, H + extra);
    ctx.shadowColor = '#00000080';
    ctx.shadowBlur = 12;
  }

  ctx.fillStyle = style.accent;
  ctx.font = `600 190px ${SERIF}`;
  ctx.fillText('“', PAD - 10, top - 40);

  ctx.font = `400 ${size}px ${SERIF}`;
  ctx.fillStyle = style.ink;
  const y0 = top + (room + extra - lines.length * lh) / 2;
  lines.forEach((l, i) => (ends.has(i) ? ctx.fillText(l, PAD, y0 + i * lh + size) : justified(ctx, l, PAD, y0 + i * lh + size, W - PAD * 2)));

  ctx.translate(0, extra + shift); // 아래쪽 제목·지은이는 늘어난 만큼 내려 그린다
  ctx.fillStyle = style.accent;
  ctx.fillRect(PAD, 1440, 70, 4);
  ctx.fillStyle = style.ink;
  ctx.font = `600 38px ${SERIF}`;
  ctx.fillText(clip(ctx, q.title, W - PAD * 2), PAD, 1515);
  ctx.fillStyle = style.sub;
  ctx.font = `400 30px ${SERIF}`;
  ctx.fillText(clip(ctx, author, W - PAD * 2 - 180), PAD, 1572);
  ctx.textAlign = 'right';
  ctx.font = `400 26px ${SERIF}`;
  ctx.fillText('읽은 책장', W - PAD, H - 270 - shift);

  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('card'))), 'image/png'));
}
