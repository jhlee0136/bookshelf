// 앱 안 알림. 알림은 DB 트리거가 만들고, 여기서는 읽고 읽음 표시만 한다
import { useCallback, useEffect, useState } from 'react';
import type { Owner } from './db';
import { supabase } from './supabase';
import { isBlocked } from './blocks';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export interface Noti {
  id: string;
  type: string;
  actor: Owner;
  clubId?: string;
  clubName?: string;
  readingId?: string;
  quoteId?: string;
  read: boolean;
  at: string;
}

const SELECT = '*, actor:profiles!notifications_actor_id_fkey(handle, display_name, avatar_url), clubs(name)';

export function notiText(n: Noti): string {
  const who = `${n.actor.name}님`;
  const club = `'${n.clubName ?? '모임'}'`;
  const text: Record<string, string> = {
    join_request: `${who}이 ${club} 모임에 참여를 신청했어요.`,
    join_approved: `${club} 모임 참여가 승인됐어요.`,
    club_post: `${who}이 ${club} 모임에 새 글을 올렸어요.`,
    club_reply: `${who}이 ${club} 모임에서 내 글에 댓글을 달았어요.`,
    meeting_new: `${club} 모임에 약속 투표가 열렸어요.`,
    meeting_confirmed: `${club} 모임 날짜가 확정됐어요.`,
    follow: `${who}이 나를 팔로우해요.`,
    reading_like: `${who}이 내 책을 좋아해요.`,
    reading_comment: `${who}이 내 책에 댓글을 달았어요.`,
    quote_like: `${who}이 내 문장을 좋아해요.`,
    quote_comment: `${who}이 내 문장에 댓글을 달았어요.`,
    cheer_curious: `${who}이 내 책이 궁금하대요.`,
    cheer_support: `${who}이 내 독서를 응원해요.`,
    cheer_congrats: `${who}이 완독을 축하해요.`,
  };
  return text[n.type] ?? '새 소식이 있어요.';
}

export function useNotifications(uid: string | null) {
  const [items, setItems] = useState<Noti[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!supabase || !uid) return;
    const { data, error: e } = await supabase.from('notifications').select(SELECT).eq('user_id', uid).order('created_at', { ascending: false }).limit(50);
    if (e) {
      console.error(e.message);
      setError('알림을 불러오지 못했어요.');
    } else {
      setError('');
      setItems(
        ((data ?? []) as unknown as Row[]).filter((n) => !isBlocked(n.actor_id)).map((n) => ({
          id: n.id,
          type: n.type,
          actor: { id: n.actor_id, handle: n.actor?.handle ?? '', name: n.actor?.display_name || '독서가', avatar: n.actor?.avatar_url ?? undefined },
          clubId: n.club_id ?? undefined,
          clubName: n.clubs?.name,
          readingId: n.reading_id ?? undefined,
          quoteId: n.quote_id ?? undefined,
          read: !!n.read_at,
          at: n.created_at,
        })),
      );
    }
    setReady(true);
  }, [uid]);

  // 처음 한 번, 그다음 1분마다, 다른 앱에 갔다 돌아올 때
  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000);
    const back = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', back);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', back);
    };
  }, [load]);

  const markAllRead = useCallback(async () => {
    if (!supabase || !uid) return;
    const { error: e } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', uid).is('read_at', null);
    if (e) console.error(e.message);
    else setItems((p) => p.map((n) => ({ ...n, read: true })));
  }, [uid]);

  return { items, unread: items.filter((n) => !n.read).length, ready, error, load, markAllRead };
}
