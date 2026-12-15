// ?isbn= → 책 정보. 카카오 책 검색(표지·제목·저자) + 국립중앙도서관 ISBN 서지정보(쪽수·KDC)를 합친다.
// ?q=    → 검색한 후보 목록 (카카오). &by=title|person|publisher 로 좁히고, &page= 로 다음 쪽.
//          고른 책은 다시 ?isbn= 으로 자세히 조회한다.
// API 키는 Supabase 함수의 Secrets 로만 사용 (브라우저에 노출되지 않음).
//   KAKAO_REST_KEY, NL_CERT_KEY
// 개발 서버(vite.config.ts)도 같은 handle 을 불러다 쓴다.

// 화면(GitHub Pages)과 함수(Supabase)는 주소가 달라서, 브라우저가 읽을 수 있게 허용해 준다
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type, apikey, authorization' };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400', ...CORS },
  });

const strip = (s = '') => s.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
const https = (u = '') => u.replace(/^http:\/\//, 'https://');

// 국립중앙도서관 ISBN 서지정보: KDC 분류기호(예: "813.7") → 주류("800"). 쪽수는 "320 p." 같은 문자열에서 숫자만 뽑는다.
const pick = (o, ...keys) => keys.map((k) => o?.[k]).find((v) => v != null && String(v).trim() !== '');
async function nl(isbn, key) {
  const url =
    `https://www.nl.go.kr/seoji/SearchApi.do?cert_key=${encodeURIComponent(key)}` +
    `&result_style=json&page_no=1&page_size=1&isbn=${isbn}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const doc = (data.docs ?? data.DOCS ?? [])[0];
  if (!doc) return null;
  const pages = parseInt(String(pick(doc, 'PAGE', 'PAGES', 'PAGE_CNT') ?? '').replace(/[^0-9]/g, ''), 10);
  const k = String(pick(doc, 'KDC', 'SUBJECT') ?? '').match(/\d/);
  return {
    title: strip(String(pick(doc, 'TITLE') ?? '')),
    author: strip(String(pick(doc, 'AUTHOR') ?? '')),
    pages: pages > 0 ? pages : null,
    kdc: k ? k[0] + '00' : '',
    cover: https(String(pick(doc, 'TITLE_URL') ?? '')),
  };
}

async function kakao(isbn, key) {
  const res = await fetch(`https://dapi.kakao.com/v3/search/book?target=isbn&query=${isbn}`, {
    headers: { Authorization: `KakaoAK ${key}` },
  });
  if (!res.ok) return null;
  const d = (await res.json()).documents?.[0];
  if (!d) return null;
  return {
    title: strip(d.title),
    author: (d.authors ?? []).join(', '),
    cover: bigCover(d.thumbnail ?? ''),
  };
}

// 카카오 썸네일은 120x174 로 줄어든 주소다. 같은 주소의 크기 지정(R120x174)을 키우면 원본 크기(보통 ~460x660)까지 받을 수 있다.
const bigCover = (u) => https(u).replace(/\/thumb\/R\d+x\d+(\.q\d+)?\//, '/thumb/R640x0.q90/');

export async function lookup(isbn, env) {
  if (!/^(\d{13}|\d{9}[\dX])$/i.test(isbn)) return json({ error: 'bad_isbn' }, 400);
  const { NL_CERT_KEY, KAKAO_REST_KEY } = env;
  if (!NL_CERT_KEY && !KAKAO_REST_KEY) return json({ error: 'no_key' }, 503);
  try {
    // 카카오(표지·제목·저자) + 국립중앙도서관(쪽수·분류). 한쪽이 실패해도 나머지로 응답한다.
    const [n, l] = await Promise.all([
      KAKAO_REST_KEY ? kakao(isbn, KAKAO_REST_KEY).catch(() => null) : null,
      NL_CERT_KEY ? nl(isbn, NL_CERT_KEY).catch(() => null) : null,
    ]);
    if (!n && !l) return json({ error: 'not_found' }, 404);
    return json({
      source: n ? 'kakao' : 'nl',
      title: n?.title || l?.title || '',
      author: n?.author || l?.author || '',
      pages: l?.pages ?? null,
      cover: n?.cover || l?.cover || '',
      kdc: l?.kdc ?? '',
    });
  } catch {
    return json({ error: 'upstream' }, 502);
  }
}

// 검색 범위. 없으면 제목·작가·출판사 전체에서 찾는다
const TARGETS = ['title', 'person', 'publisher'];

export async function search(query, env, by, pageParam) {
  const q = query.trim().slice(0, 100);
  if (!q) return json({ error: 'bad_query' }, 400);
  if (!env.KAKAO_REST_KEY) return json({ error: 'no_key' }, 503);
  const page = Math.min(Math.max(parseInt(pageParam, 10) || 1, 1), 50); // 카카오는 50쪽까지
  const target = TARGETS.includes(by) ? `&target=${by}` : '';
  try {
    const res = await fetch(`https://dapi.kakao.com/v3/search/book?size=20&page=${page}${target}&query=${encodeURIComponent(q)}`, {
      headers: { Authorization: `KakaoAK ${env.KAKAO_REST_KEY}` },
    });
    if (!res.ok) return json({ error: 'upstream' }, 502);
    const data = await res.json();
    const items = (data.documents ?? []).flatMap((d) => {
      // isbn 은 "10자리 13자리" 형태로 온다. 번호가 없는 책은 등록할 수 없어 뺀다.
      const codes = String(d.isbn ?? '').split(/\s+/);
      const isbn = codes.find((c) => /^\d{13}$/.test(c)) ?? codes.find((c) => /^\d{9}[\dX]$/i.test(c));
      if (!isbn) return [];
      return [{
        isbn,
        title: strip(d.title),
        author: (d.authors ?? []).join(', '),
        publisher: d.publisher ?? '',
        year: String(d.datetime ?? '').slice(0, 4),
        cover: bigCover(d.thumbnail ?? ''),
      }];
    });
    return json({ items, more: data.meta?.is_end === false && page < 50 });
  } catch {
    return json({ error: 'upstream' }, 502);
  }
}

// 주소의 검색 조건에 따라 검색이나 ISBN 조회로 보낸다 (개발 서버도 같이 쓴다)
export function handle(params, env) {
  const q = params.get('q');
  if (q !== null) return search(q, env, params.get('by'), params.get('page'));
  return lookup((params.get('isbn') ?? '').replace(/[^0-9X]/gi, ''), env);
}

// Supabase Edge Function(Deno)으로 실행될 때만 서버를 연다. 개발 서버에서 불러올 때는 열지 않는다
declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    return handle(new URL(req.url).searchParams, Deno.env.toObject());
  });
}
