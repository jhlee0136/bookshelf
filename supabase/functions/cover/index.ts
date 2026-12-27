// ?url=표지 이미지 주소 → 그 이미지를 그대로 돌려준다.
// 카카오·국립중앙도서관 서버는 다른 사이트가 이미지의 색을 읽도록 허용하지 않아서,
// 화면(GitHub Pages)이 책등 색을 뽑을 수 있게 이 함수가 대신 받아 준다.
// 이미지는 저장하지 않고, 아래 허용 목록의 서버만 받는다. API 키는 쓰지 않는다.
//
// ?spine=13자리 ISBN → { url } 예스24의 책등 이미지 주소 (없으면 url: null).
// 예스24 검색 화면에서 상품 번호만 읽고, 이미지는 화면이 예스24에서 바로 받는다(저장·중계하지 않는다).
// 배포할 때 "Verify JWT" 는 끈다 (book·library 함수와 같게).

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type, apikey, authorization' }

const ALLOWED = [/(^|\.)daumcdn\.net$/, /(^|\.)kakaocdn\.net$/, /^(www\.)?nl\.go\.kr$/];
const MAX_BYTES = 2_000_000;

const fail = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...CORS } });

const allowed = (u: URL) => (u.protocol === 'https:' || u.protocol === 'http:') && ALLOWED.some((re) => re.test(u.hostname));

async function handle(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return fail(400, 'bad_url');
  }
  // 옮겨 가는 주소도 허용한 서버인지 매번 확인한다 (다른 서버로 새지 않게 직접 따라간다)
  for (let hop = 0; hop < 4; hop++) {
    if (!allowed(u)) return fail(403, 'host');
    u.protocol = 'https:';
    let res: Response;
    try {
      res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { accept: 'image/*' } });
    } catch {
      return fail(502, 'upstream');
    }
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      if (!next) return fail(502, 'upstream');
      u = new URL(next, u);
      continue;
    }
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) return fail(502, 'upstream');
    if (Number(res.headers.get('content-length') ?? 0) > MAX_BYTES) return fail(413, 'too_big');
    const body = new Uint8Array(await res.arrayBuffer());
    if (body.length > MAX_BYTES) return fail(413, 'too_big');
    return new Response(body, { status: 200, headers: { 'content-type': type, 'cache-control': 'public, max-age=604800', ...CORS } });
  }
  return fail(502, 'redirects');
}

const json = (body: unknown, maxAge: number) =>
  new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}`, ...CORS } });

// 같은 책을 다시 묻지 않게 기억해 둔다 (예스24에 보내는 요청을 줄인다)
const memo = new Map<string, string | null>();

async function spine(isbn: string) {
  if (!/^97[89]\d{10}$/.test(isbn)) return fail(400, 'bad_isbn');
  let url = memo.get(isbn);
  if (url === undefined) {
    let html: string;
    try {
      const res = await fetch(`https://www.yes24.com/product/search?domain=BOOK&query=${isbn}`, { signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'readlog-bookshelf' } });
      if (!res.ok) return fail(502, 'upstream');
      html = await res.text();
    } catch {
      return fail(502, 'upstream');
    }
    // 검색 결과 목록 안의 첫 상품만 본다 (결과가 없으면 목록 자체가 없다)
    const at = html.indexOf('id="yesSchList"');
    const id = at < 0 ? undefined : html.slice(at).match(/data-goods-no="(\d+)"/)?.[1];
    url = id ? `https://image.yes24.com/goods/${id}/side` : null;
    if (memo.size > 500) memo.clear();
    memo.set(isbn, url);
  }
  return json({ url }, url ? 604800 : 86400);
}

export { handle, spine }; // 개발 중 시험용

declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const q = new URL(req.url).searchParams;
    return q.has('spine') ? spine(q.get('spine') ?? '') : handle(q.get('url') ?? '');
  });
}
