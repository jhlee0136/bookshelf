// 정보나루(도서관 정보나루, data4library.kr) 연동. 인증키는 Supabase 함수의 Secrets 에만 둔다.
//   DATA4LIBRARY_KEY
//
//   ?kind=find&isbn=13자리&region=11[&dtl=11140]  → 이 책을 가진 도서관과 대출 가능 여부
//   ?kind=recommend&isbn=13자리&type=mania|reader → 이 책과 함께 읽힌 책
//   ?kind=hot                                     → 요즘 대출이 급상승한 책
//   ?kind=popular[&region=11]                     → 최근 30일 많이 빌린 책(전국 또는 지역)
//
// 표지 이미지는 정보나루 약관상 비영리 서비스의 화면 표시에만 쓸 수 있어서, 저장하지 않고 주소만 그대로 넘긴다.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type, apikey, authorization' };

const json = (body, status = 200, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store', ...CORS },
  });

// 같은 요청을 짧게 기억해 두어 정보나루 호출 수(하루 한도)를 아낀다. 함수가 새로 뜨면 비워진다
const memo = new Map();
async function cached(key, ttlMs, make) {
  const hit = memo.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await make();
  if (memo.size > 300) memo.clear();
  memo.set(key, { until: Date.now() + ttlMs, value });
  return value;
}

// https 가 안 되면 http 로 한 번 더
async function call(path, params, key) {
  const qs = new URLSearchParams({ authKey: key, format: 'json', ...params }).toString();
  let lastErr;
  for (const scheme of ['https', 'http']) {
    try {
      const res = await fetch(`${scheme}://data4library.kr/api/${path}?${qs}`);
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = await res.json();
      const r = data?.response ?? data;
      // 인증이 안 되거나 지역·날짜가 틀리면 HTTP 200 으로 error 를 돌려준다
      if (r?.error) throw new Error(`api ${r.errCode ?? ''} ${r.error}`);
      return r;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

// 목록이 한 개일 때는 배열이 아닐 수 있다
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const book = (o) => ({
  isbn: String(o?.isbn13 ?? ''),
  title: String(o?.bookname ?? '').trim(),
  author: String(o?.authors ?? '').replace(/^지은이:\s*/, '').trim(),
  publisher: String(o?.publisher ?? '').trim(),
  year: String(o?.publication_year ?? '').trim(),
  cover: String(o?.bookImageURL ?? '').replace(/^http:\/\//, 'https://'),
});

async function find(isbn, region, dtl, key) {
  const r = await call('libSrchByBook', { isbn, region, ...(dtl ? { dtl_region: dtl } : {}), pageSize: '30' }, key);
  const libs = list(r.libs).map((x) => x.lib ?? x).slice(0, 12);
  // 도서관마다 대출 가능 여부를 한꺼번에 묻는다
  const out = await Promise.all(
    libs.map(async (l) => {
      let hasBook = null;
      let loanAvailable = null;
      try {
        const e = await call('bookExist', { libCode: String(l.libCode), isbn13: isbn }, key);
        hasBook = e.result?.hasBook === 'Y';
        loanAvailable = e.result?.loanAvailable === 'Y';
      } catch {
        // 한 곳이 안 되어도 나머지는 보여 준다
      }
      return {
        code: String(l.libCode),
        name: String(l.libName ?? ''),
        address: String(l.address ?? ''),
        tel: String(l.tel ?? ''),
        homepage: String(l.homepage ?? ''),
        closed: String(l.closed ?? ''),
        hasBook,
        loanAvailable,
      };
    }),
  );
  return { total: Number(r.numFound ?? out.length), libs: out };
}

async function recommend(isbn, type, key) {
  const r = await call('recommandList', { isbn13: isbn, type }, key);
  const seen = new Set([isbn]);
  const items = [];
  for (const d of list(r.docs)) {
    const b = book(d.book ?? d);
    if (!b.isbn || !b.title || seen.has(b.isbn)) continue;
    seen.add(b.isbn);
    items.push(b);
    if (items.length >= 12) break;
  }
  return { items };
}

// 서울 기준 오늘 날짜 (yyyy-mm-dd)
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

async function hot(key) {
  // 오늘 자료가 아직 없으면 하루 전으로 한 번 더
  for (const back of [0, 1]) {
    const d = new Date(Date.now() + 9 * 3600_000 - back * 86400_000).toISOString().slice(0, 10);
    const r = await call('hotTrend', { searchDt: d }, key);
    const seen = new Set();
    const items = [];
    for (const day of list(r.results)) {
      for (const x of list((day.result ?? day).docs)) {
        const o = x.doc ?? x;
        const b = book(o);
        if (!b.isbn || !b.title || seen.has(b.isbn)) continue;
        seen.add(b.isbn);
        items.push({ ...b, up: Number(o.difference ?? 0) });
      }
    }
    if (items.length || back) return { date: d, items: items.sort((a, z) => z.up - a.up).slice(0, 10) };
  }
  return { date: today(), items: [] };
}

async function popular(region, key) {
  const day = (back) => new Date(Date.now() + 9 * 3600_000 - back * 86400_000).toISOString().slice(0, 10);
  const r = await call('loanItemSrch', { startDt: day(31), endDt: day(1), pageNo: '1', pageSize: '12', ...(region ? { region } : {}) }, key);
  const seen = new Set();
  const items = [];
  for (const x of list(r.docs)) {
    const o = x.doc ?? x;
    const b = book(o);
    if (!b.isbn || !b.title || seen.has(b.isbn)) continue;
    seen.add(b.isbn);
    items.push({ ...b, loans: Number(o.loan_count ?? 0) });
  }
  return { items };
}

export async function handle(params, env) {
  const key = env.DATA4LIBRARY_KEY;
  if (!key) return json({ error: 'no_key' }, 200);
  const kind = params.get('kind');
  const isbn = (params.get('isbn') ?? '').replace(/[^0-9]/g, '');
  try {
    if (kind === 'find') {
      const region = (params.get('region') ?? '').replace(/[^0-9]/g, '');
      const dtl = (params.get('dtl') ?? '').replace(/[^0-9]/g, '');
      if (isbn.length !== 13 || !region) return json({ error: 'bad_request' }, 400);
      return json(await cached(`find:${isbn}:${region}:${dtl}`, 10 * 60_000, () => find(isbn, region, dtl, key)));
    }
    if (kind === 'recommend') {
      const type = params.get('type') === 'reader' ? 'reader' : 'mania';
      if (isbn.length < 10) return json({ error: 'bad_request' }, 400);
      return json(await cached(`rec:${isbn}:${type}`, 24 * 3600_000, () => recommend(isbn, type, key)), 200, 3600);
    }
    if (kind === 'hot') {
      return json(await cached(`hot:${today()}`, 3 * 3600_000, () => hot(key)), 200, 1800);
    }
    if (kind === 'popular') {
      const region = (params.get('region') ?? '').replace(/[^0-9]/g, '');
      return json(await cached(`pop:${region}:${today()}`, 6 * 3600_000, () => popular(region, key)), 200, 3600);
    }
    return json({ error: 'bad_request' }, 400);
  } catch (e) {
    // 원인을 알 수 있게 짧게 알려 준다. 주소에 인증키가 섞여 있을 수 있어 가려서 내보낸다
    const detail = String(e?.message ?? e).replace(/authKey=[^&\s)'"]*/gi, 'authKey=***').slice(0, 200);
    return json({ error: 'upstream', detail }, 502);
  }
}

declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    return handle(new URL(req.url).searchParams, Deno.env.toObject());
  });
}
