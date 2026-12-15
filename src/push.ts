// 휴대폰 푸시 알림 켜고 끄기. 보내는 일은 DB 트리거 → supabase/functions/push/index.ts 가 한다
import { supabase } from './supabase';

// 공개 키는 비밀이 아니다. supabase/functions/push/index.ts 와 같아야 한다
const PUBLIC_KEY = 'BKyE6S2IiMPKPM8nu5Rx2Bi4YjGTtv6m0W-M_SDv85ED4FEfdG771uas2djau-2U9TA3h6ZM7GBkdEFDu9s_rVk';

// 아이폰은 홈 화면에 추가한 앱에서만 이 기능들이 있다
export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const keyBytes = () => {
  const b64 = PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
};

async function current() {
  if (!pushSupported) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export const isPushOn = async () => pushSupported && Notification.permission === 'granted' && !!(await current());

/** 'denied' 오류: 사용자가 알림을 막아 둠 */
export async function enablePush() {
  if (!supabase) throw new Error('supabase not configured');
  // 아이폰은 누른 직후에 물어야 하므로 가장 먼저
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('denied');
  await navigator.serviceWorker.register('./sw.js');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() }));
  const { keys } = sub.toJSON();
  const { error } = await supabase.rpc('save_push', { p_endpoint: sub.endpoint, p_p256dh: keys!.p256dh, p_auth: keys!.auth });
  if (error) {
    await sub.unsubscribe();
    throw new Error(error.message);
  }
}

export async function disablePush() {
  const sub = await current();
  if (!sub) return;
  await supabase?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}
