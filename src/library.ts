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

export const libraryAvailable = !!BASE;
export const findLibraries = (isbn: string, region: string, dtl: string) =>
  get<{ total: number; libs: Lib[] }>({ kind: 'find', isbn, region, ...(dtl ? { dtl } : {}) });
export const recommend = (isbn: string, type: 'mania' | 'reader') => get<{ items: LibBook[] }>({ kind: 'recommend', isbn, type });
export const popularBooks = (region: string) => get<{ items: LibBook[] }>({ kind: 'popular', ...(region ? { region } : {}) });
export const hotBooks = () => get<{ date: string; items: LibBook[] }>({ kind: 'hot' });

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
