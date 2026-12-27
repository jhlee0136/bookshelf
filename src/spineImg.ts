// 내가 넣은 책등 이미지. 이 기기(IndexedDB)에만 저장하고 서버에는 올리지 않는다.
// 그래서 내 책장에만 보이고, 다른 사람의 화면과 공유 그림에는 표지 색 책등이 쓰인다.
import { useEffect, useSyncExternalStore } from 'react';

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

/** 예스24 도서 페이지 주소를 예스24가 안내한 책등 이미지 주소로 바꾼다. 예스24 주소가 아니면 null */
export function yes24SideUrl(text: string) {
  const m = text.match(/yes24\.com\/(?:product\/)?goods\/(?:detail\/)?(\d+)/i);
  return m ? `https://image.yes24.com/goods/detail/${m[1]}/side` : null;
}
