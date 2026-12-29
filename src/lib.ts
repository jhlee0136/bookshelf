import type { Reading } from './types';
import { accentOf, inkOn, tintOf } from './tint';

// ---------- 날짜 ----------
export const todayStr = () => toStr(new Date());
/** 오늘부터 n일 전 날짜 */
export const daysAgoStr = (n: number) => toStr(new Date(Date.now() - n * 86400_000));

export function toStr(d: Date) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function parse(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(s: string, n: number) {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return toStr(d);
}

export function diffDays(a: string, b: string) {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);
}

/** 다 읽은 책인가. 날짜를 하나도 모르는 책은 예전에 읽은 책으로 본다 */
export const isDone = (r: Reading) => !!r.endDate || !r.startDate;

/** 책장에서 꽂힐 연도. 날짜가 없으면 0 */
export const yearOf = (r: Reading) => Number((r.endDate || r.startDate).slice(0, 4));
export const yearLabel = (y: number) => (y ? String(y) : '날짜 없음');

// ---------- 책 정보 (카카오 + 국립중앙도서관, Supabase 서버 함수 경유) ----------
// 개발 서버는 같은 주소의 /api/book 을, 배포본은 Supabase 의 book 함수를 부른다
const BOOK_API = import.meta.env.DEV || !import.meta.env.VITE_SUPABASE_URL
  ? '/api/book'
  : `${String(import.meta.env.VITE_SUPABASE_URL).replace(/\/$/, '')}/functions/v1/book`;

export interface BookMeta {
  title: string;
  author: string;
  pages: number | null;
  cover: string;
  kdc: string;
  source: 'kakao' | 'nl';
}

export type LookupResult =
  | { ok: true; book: BookMeta }
  | { ok: false; reason: 'not_found' | 'no_key' | 'error' };

export interface BookHit {
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  year: string;
  cover: string;
}

export type SearchBy = 'all' | 'title' | 'person' | 'publisher';

export type SearchResult =
  | { ok: true; items: BookHit[]; more: boolean }
  | { ok: false; reason: 'no_key' | 'error' };

export async function searchBooks(query: string, by: SearchBy, page = 1): Promise<SearchResult> {
  try {
    const res = await fetch(`${BOOK_API}?q=${encodeURIComponent(query)}&by=${by}&page=${page}`);
    const body = await res.json();
    if (res.ok && Array.isArray(body.items)) return { ok: true, items: body.items, more: !!body.more };
    return { ok: false, reason: body.error === 'no_key' ? 'no_key' : 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export async function lookupIsbn(isbn: string): Promise<LookupResult> {
  try {
    const res = await fetch(`${BOOK_API}?isbn=${isbn}`);
    if (res.ok) return { ok: true, book: await res.json() };
    const { error } = await res.json().catch(() => ({ error: '' }));
    return { ok: false, reason: error === 'not_found' ? 'not_found' : error === 'no_key' ? 'no_key' : 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

// ---------- 책등 스타일 (ISBN으로 결정되는 색/크기) ----------
// 채도를 낮춘 북유럽 톤 (배경색, 글자색)
const SPINE_COLORS: [string, string][] = [
  ['#7d9183', '#fff'], ['#a9bccb', '#26292b'], ['#dcc3a4', '#26292b'], ['#b9674c', '#fff'],
  ['#44505c', '#fff'], ['#e8dbb2', '#26292b'], ['#968aa3', '#fff'], ['#31504b', '#fff'],
  ['#d6cec1', '#26292b'], ['#9c4f40', '#fff'],
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function spineStyle(r: Reading) {
  const h = hash(r.isbn || r.title);
  const pages = r.pages ?? 250;
  // 표지에서 뽑은 색이 있으면 그 색으로, 아직 없으면 이름으로 정한 색으로
  const tint = tintOf(r.cover);
  const ink = tint ? inkOn(tint) : SPINE_COLORS[h % SPINE_COLORS.length][1];
  const accent = tint ? accentOf(r.cover) : undefined;
  return {
    color: tint ?? SPINE_COLORS[h % SPINE_COLORS.length][0],
    ink,
    // 장식에 쓰는 색 (표지의 보조 색, 아직 없으면 글자색을 옅게)
    accent: accent ?? ink,
    accented: !!accent,
    variant: (h >> 4) % 8,
    width: Math.max(34, Math.min(64, Math.round(pages / 9))),
    height: 170 + (h % 5) * 12,
  };
}

export const uid = () => crypto.randomUUID();

export const VISIBILITY = [
  { value: 'private', label: '비공개' },
  { value: 'followers', label: '팔로워에게 공개' },
  { value: 'public', label: '전체 공개' },
] as const;

// ---------- 도서관 분류 (한국십진분류 KDC 주류) ----------
export const KDC_CLASSES = [
  { code: '000', name: '총류' },
  { code: '100', name: '철학' },
  { code: '200', name: '종교' },
  { code: '300', name: '사회과학' },
  { code: '400', name: '자연과학' },
  { code: '500', name: '기술과학' },
  { code: '600', name: '예술' },
  { code: '700', name: '언어' },
  { code: '800', name: '문학' },
  { code: '900', name: '역사' },
];

// ---------- 사용자 ID(handle) ----------
const RESERVED = ['admin', 'root', 'support', 'readlog', 'api', 'me', 'null', 'undefined', 'settings', 'explore', 'login'];

/** 문제가 없으면 빈 문자열, 있으면 안내 문구 (DB 제약과 같은 규칙) */
export function validateHandle(h: string): string {
  if (h.length < 3 || h.length > 20) return '3~20자로 입력해 주세요.';
  if (!/^[a-z0-9_.]+$/.test(h)) return '영문 소문자, 숫자, _ 와 . 만 쓸 수 있어요.';
  if (h.startsWith('user_')) return '"user_"로 시작하는 ID는 쓸 수 없어요.';
  if (RESERVED.includes(h)) return '사용할 수 없는 ID예요.';
  return '';
}
