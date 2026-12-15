import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { disablePush } from './push';
import { setBadge } from './badge';

export interface Me {
  id: string;
  name: string;
  email?: string;
  avatar?: string;
}

const toMe = (u: User): Me => ({
  id: u.id,
  name: (u.user_metadata?.full_name ?? u.user_metadata?.name ?? u.email?.split('@')[0] ?? '독서가') as string,
  email: u.email,
  avatar: u.user_metadata?.avatar_url as string | undefined,
});

// 로그인 후 돌아올 주소 (사이트 루트, GitHub Pages 하위 경로 모두 대응)
const redirectTo = () => window.location.origin + window.location.pathname;

export function useAuth() {
  const [me, setMe] = useState<Me | null>(null);
  // Supabase 미설정(로컬 모드)이면 확인할 세션이 없으므로 바로 준비 완료
  const [ready, setReady] = useState(!supabase);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setMe(data.session?.user ? toMe(data.session.user) : null);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setMe(session?.user ? toMe(session.user) : null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return { me, ready, enabled: !!supabase };
}

export async function signInWithGoogle(chooseAccount = false) {
  if (!supabase) throw new Error('supabase not configured');
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectTo(),
      ...(chooseAccount ? { queryParams: { prompt: 'select_account' } } : {}),
    },
  });
  if (error) throw error;
}

export async function signOut() {
  // 로그아웃한 기기에는 내 알림이 가지 않게
  await disablePush().catch(console.error);
  await setBadge(0);
  await supabase?.auth.signOut();
}
