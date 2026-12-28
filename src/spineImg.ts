// 책등 이미지. ISBN 으로 예스24의 책등 이미지를 찾아 그 주소를 바로 보여 준다 (이미지는 저장하지 않고 주소만 기억)
// 공유 그림에는 표지 색 책등을 쓴다.
import { useEffect, useMemo, useSyncExternalStore } from 'react';

export interface SpineImage {
  url: string;
  ratio: number; // 가로 / 세로
}

/** 이보다 넓으면 책등이 아니라 표지나 '이미지 없음' 그림으로 본다 */
const MAX_RATIO = 0.5;

const COVER_API = import.meta.env.VITE_SUPABASE_URL ? `${String(import.meta.env.VITE_SUPABASE_URL).replace(/\/$/, '')}/functions/v1/cover` : '';
const KEY = 'readlog.spine.v1';
const RETRY_MS = 7 * 86400_000; // 책등이 없던 책은 일주일 뒤에 다시 찾아본다

type Found = { url: string; ratio: number } | { none: number };
const found = new Map<string, Found>();
try {
  for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Found>)) {
    if (!('none' in v) || Date.now() - v.none < RETRY_MS) found.set(k, v);
  }
} catch {
  /* 저장된 것이 깨졌으면 새로 찾는다 */
}
let autoVersion = 0;
const autoSubs = new Set<() => void>();
const queue: string[] = [];
const tried = new Set<string>(); // 이번 접속에서 이미 물어본 책 (실패해도 되풀이하지 않는다)
let running = false;

function measure(url: string) {
  return new Promise<number>((ok, no) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => ok(img.naturalWidth / img.naturalHeight);
    img.onerror = () => no(new Error('image'));
    img.src = url;
  });
}

// 예스24에 부담을 주지 않게 한 권씩 차례로 찾는다
async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const isbn = queue.shift()!;
    try {
      const res = await fetch(`${COVER_API}?spine=${isbn}`);
      if (!res.ok) continue;
      const body = (await res.json()) as { url?: string | null };
      if (body.url === undefined) continue; // 아직 이 기능이 없는 함수
      const ratio = body.url ? await measure(body.url) : 1;
      found.set(isbn, body.url && ratio <= MAX_RATIO ? { url: body.url, ratio } : { none: Date.now() });
      try {
        localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(found)));
      } catch {
        /* 저장 공간이 없으면 이번 접속에서만 쓴다 */
      }
      autoVersion++;
      autoSubs.forEach((f) => f());
    } catch {
      /* 다음 접속에서 다시 */
    }
  }
  running = false;
}

/** 책장에 꽂을 책등 이미지: 기록 id → 이미지 */
export function useShelfSpines(books: { id: string; isbn: string }[]): ReadonlyMap<string, SpineImage> {
  const version = useSyncExternalStore((f) => (autoSubs.add(f), () => autoSubs.delete(f)), () => autoVersion);
  const key = books.map((b) => b.isbn).join();
  useEffect(() => {
    if (!COVER_API) return;
    for (const { isbn } of books) {
      if (!/^97[89]\d{10}$/.test(isbn) || found.has(isbn) || tried.has(isbn)) continue;
      tried.add(isbn);
      queue.push(isbn);
    }
    pump();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return useMemo(() => {
    const out = new Map<string, SpineImage>();
    for (const b of books) {
      const auto = found.get(b.isbn);
      if (auto && 'url' in auto) out.set(b.id, auto);
    }
    return out;
  }, [books, version]);
}
