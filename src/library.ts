// 정보나루(도서관 정보나루) 연동. 인증키는 서버(Supabase 함수 library)에만 있고, 여기서는 그 함수만 부른다
import { useState } from 'react';

const BASE = import.meta.env.VITE_SUPABASE_URL ? `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/library` : '';

export interface LibBook {
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  year: string;
  cover: string;
  up?: number; // 대출 순위 상승폭
  loans?: number; // 최근 대출 횟수
}

export interface Lib {
  code: string;
  name: string;
  address: string;
  tel: string;
  homepage: string;
  closed: string;
  hasBook: boolean | null; // null: 확인하지 못함
  loanAvailable: boolean | null;
}

async function get<T>(q: Record<string, string>): Promise<T> {
  if (!BASE) throw new Error('unavailable');
  const res = await fetch(`${BASE}?${new URLSearchParams(q)}`);
  if (!res.ok) throw new Error('upstream');
  const data = await res.json();
  if (data?.error) throw new Error(data.error); // 'no_key' 등
  return data as T;
}

// ---------- 같은 작품 묶기: 정보나루는 판본마다 ISBN 이 다른 항목을 따로 준다 ----------
export interface Work {
  title: string;
  author?: string;
}

const squash = (s: string) => s.toLowerCase().replace(/[\s.·]/g, '');

/** 부제(':' 뒤)와 '(개정판)' 같은 덧말을 뺀 본제목 */
const mainTitle = (s: string) => {
  const main = s.split(/[:：]/)[0];
  return squash(main.replace(/[([][^)\]]*[)\]]/g, '')) || squash(main);
};

/** '지은이: 한강 ;옮긴이: …', '한강 지음' 에서 첫 번째 사람의 이름만 */
const mainAuthor = (s: string) =>
  squash(
    s
      .replace(/^[\s[]*(저자|지은이|원작|지음|글)\s*:/, '')
      .split(/[,;|/&(]|\s외(\s|$)/)[0]
      .replace(/[[\]]/g, '')
      .replace(/\s+(지음|지은이|원작|글|그림|저|저자|역|옮김|엮음|편저|편)\s*$/, ''),
  );

/** 본제목과 지은이가 같으면 같은 작품. 지은이를 모르는 쪽이 있으면 본제목만 본다 */
const sameWork = (a: Work, b: Work) => {
  if (mainTitle(a.title) !== mainTitle(b.title)) return false;
  const x = mainAuthor(a.author ?? '');
  const y = mainAuthor(b.author ?? '');
  return !x || !y || x === y;
};

/**
 * 작품마다 한 번만 남긴다. taken(내 책장 등)에 있는 작품은 뺀다.
 * 남긴 책은 taken 에 더하므로, 같은 배열을 다시 넘기면 여러 목록에 걸쳐서도 겹치지 않는다
 */
export function uniqueWorks(books: LibBook[], taken: Work[], limit = Infinity) {
  const out: LibBook[] = [];
  for (const b of books) {
    if (out.length >= limit) break;
    if (taken.some((w) => sameWork(w, b))) continue;
    taken.push(b);
    out.push(b);
  }
  return out;
}

// '흰 :한강 소설' 처럼 붙어 온 부제 표시를 '흰: 한강 소설' 로 다듬는다
const tidyTitle = (s: string) => s.replace(/\s+[:：]\s*|[:：](?!\d)\s*/g, ': ').replace(/[\s:]+$/, '');
const books = <T extends { items: LibBook[] }>(r: T): T => ({ ...r, items: r.items.map((b) => ({ ...b, title: tidyTitle(b.title) })) });

export const libraryAvailable = !!BASE;
export const findLibraries = (isbn: string, region: string, dtl: string) =>
  get<{ total: number; libs: Lib[] }>({ kind: 'find', isbn, region, ...(dtl ? { dtl } : {}) });
export const recommend = (isbn: string, type: 'mania' | 'reader') => get<{ items: LibBook[] }>({ kind: 'recommend', isbn, type }).then(books);
export const popularBooks = (region: string) => get<{ items: LibBook[] }>({ kind: 'popular', ...(region ? { region } : {}) }).then(books);
export const hotBooks = () => get<{ date: string; items: LibBook[] }>({ kind: 'hot' }).then(books);

// 내 동네는 이 기기에 기억해 둔다
const KEY = 'readlog.region';
export interface Place {
  region: string;
  dtl: string;
}
export function usePlace(): [Place, (p: Place) => void] {
  const [place, setPlace] = useState<Place>(() => {
    try {
      return { region: '', dtl: '', ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    } catch {
      return { region: '', dtl: '' };
    }
  });
  return [
    place,
    (p) => {
      setPlace(p);
      localStorage.setItem(KEY, JSON.stringify(p));
    },
  ];
}
