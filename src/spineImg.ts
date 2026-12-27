// 책등 이미지. 두 가지가 있다.
//  1) 자동: ISBN 으로 예스24의 책등 이미지를 찾아 그 주소를 바로 보여 준다 (이미지는 저장하지 않고 주소만 기억)
//  2) 직접 넣기: 이 기기(IndexedDB)에만 저장하고 서버에는 올리지 않는다. 자동보다 앞선다
// 공유 그림에는 표지 색 책등을 쓴다.
import { useEffect, useMemo, useSyncExternalStore } from 'react';

export interface SpineImage {
  url: string;
  ratio: number; // 가로 / 세로
}

const DB = 'readlog-spines';
const STORE = 'img';
const MAX_H = 800;
/** 이보다 넓으면 책등이 아니라 표지나 '이미지 없음' 그림으로 본다 */
const MAX_RATIO = 0.5;

let map: ReadonlyMap<string, SpineImage> = new Map();
const subs = new Set<() => void>();
let loading: Promise<void> | null = null;

function open() {
  return new Promise<IDBDatabase>((ok, fail) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}

async function write(run: (s: IDBObjectStore) => void) {
  const db = await open();
  await new Promise<void>((ok, fail) => {
    const tx = db.transaction(STORE, 'readwrite');
    run(tx.objectStore(STORE));
    tx.oncomplete = () => ok();
    tx.onerror = tx.onabort = () => fail(tx.error);
  });
  db.close();
}

function put(id: string, img: SpineImage | null) {
  const next = new Map(map);
  const old = next.get(id);
  if (old) URL.revokeObjectURL(old.url);
  if (img) next.set(id, img);
  else next.delete(id);
  map = next;
  subs.forEach((f) => f());
}

async function load() {
  const db = await open();
  await new Promise<void>((ok, fail) => {
    const req = db.transaction(STORE).objectStore(STORE).openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return ok();
      const v = c.value as { blob: Blob; ratio: number };
      put(String(c.key), { url: URL.createObjectURL(v.blob), ratio: v.ratio });
      c.continue();
    };
    req.onerror = () => fail(req.error);
  });
  db.close();
}

/** 기록 id → 책등 이미지. 바뀌면 다시 그린다 */
export function useSpineImages() {
  useEffect(() => {
    loading ??= load().catch(() => {}); // 저장소를 못 쓰는 브라우저에서는 이미지 없이 보여 준다
  }, []);
  return useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => map);
}

/** 고른 파일을 줄여서 저장한다. 실패하면 사용자에게 보여 줄 문구를 던진다 */
export async function saveSpineImage(id: string, file: Blob) {
  const src = URL.createObjectURL(file);
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch {
    throw new Error('이미지를 읽지 못했어요. 다른 파일을 골라 주세요.');
  } finally {
    URL.revokeObjectURL(src);
  }
  const ratio = img.naturalWidth / img.naturalHeight;
  if (ratio > MAX_RATIO) throw new Error('책등 이미지가 아닌 것 같아요. 세로로 긴 책등 부분만 잘라 넣어 주세요.');
  const h = Math.min(MAX_H, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(h * ratio));
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
  if (!blob) throw new Error('이미지를 저장하지 못했어요.');
  try {
    await write((s) => s.put({ blob, ratio }, id));
  } catch {
    throw new Error('이 브라우저에는 이미지를 저장할 수 없어요.');
  }
  put(id, { url: URL.createObjectURL(blob), ratio });
}

export async function removeSpineImage(id: string) {
  await write((s) => s.delete(id)).catch(() => {});
  put(id, null);
}

// ---------- 자동으로 가져오기 ----------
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

/** 책장에 꽂을 책등 이미지: 기록 id → 이미지. 직접 넣은 것이 먼저, 없으면 자동으로 찾은 것 */
export function useShelfSpines(books: { id: string; isbn: string }[]): ReadonlyMap<string, SpineImage> {
  const mine = useSpineImages();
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
      const img = mine.get(b.id) ?? (auto && 'url' in auto ? auto : undefined);
      if (img) out.set(b.id, img);
    }
    return out;
  }, [books, mine, version]);
}
