// DB(Supabase)가 새 알림·메시지를 알려 주면 그 사람의 기기로 푸시를 보낸다.
// Secrets: VAPID_PRIVATE_KEY, PUSH_SECRET (DB 의 push_config.secret 과 같은 값)
// DB 가 직접 부르므로 "Verify JWT" 는 끄고, 대신 x-push-secret 헤더로 확인한다.
import webpush from 'npm:web-push@3';

declare const Deno: any;

// 공개 키는 비밀이 아니다. src/push.ts 와 같아야 한다
const PUBLIC_KEY = 'BKyE6S2IiMPKPM8nu5Rx2Bi4YjGTtv6m0W-M_SDv85ED4FEfdG771uas2djau-2U9TA3h6ZM7GBkdEFDu9s_rVk';
// 푸시 서비스에 알리는 보낸 곳 주소
const SITE = 'https://jhlee0136.github.io/readshelf';

// 길이가 달라도 비교 시간이 같게
function same(a: string, b: string) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  const key = Deno.env.get('VAPID_PRIVATE_KEY');
  const secret = Deno.env.get('PUSH_SECRET');
  if (!key || !secret) return new Response('not configured', { status: 503 });
  if (req.method !== 'POST' || !same(req.headers.get('x-push-secret') ?? '', secret)) return new Response('no', { status: 401 });

  let data: any;
  try {
    data = await req.json();
  } catch {
    return new Response('bad request', { status: 400 });
  }
  webpush.setVapidDetails(SITE, PUBLIC_KEY, key);
  const payload = JSON.stringify({ title: data.title, body: data.body });
  const subs = Array.isArray(data.subscriptions) ? data.subscriptions.slice(0, 10) : [];
  const results = await Promise.allSettled(subs.map((s: any) => webpush.sendNotification(s, payload, { TTL: 86400 })));
  const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
  failed.forEach((r) => console.error('push failed', r.reason?.statusCode ?? r.reason?.message));
  return Response.json({ sent: results.length - failed.length, failed: failed.length });
});
