// 친구(내가 팔로우하는 사람)가 지금 읽는 책과, 거기에 한 번에 보내는 응원
import { isBlocked } from './blocks';
import { fetchFollowing } from './db';
import type { Owner } from './db';
import { daysAgoStr } from './lib';
import { supabase } from './supabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

export type CheerKind = 'curious' | 'support' | 'congrats';

export interface FriendBook {
  id: string; // 친구의 읽기 기록
  owner: Owner;
  title: string;
  author: string;
  cover: string;
  done: boolean;
  current?: number;
  pages: number | null;
  sent: CheerKind[];
}

/** 최근 이만큼 안에 다 읽은 책까지 보여 준다 */
const DONE_DAYS = 14;
const MAX = 6;

/** cheers 가 false 면 응원 표가 아직 없는 것 (migration_023 전) */
export async function fetchFriendBooks(uid: string): Promise<{ books: FriendBook[]; cheers: boolean }> {
  if (!supabase) return { books: [], cheers: false };
  const following = await fetchFollowing(uid);
  if (!following.length) return { books: [], cheers: false };
  const since = daysAgoStr(DONE_DAYS);
  const { data, error } = await supabase
    .from('readings')
    .select('id, user_id, start_date, end_date, current_page, pages, books(title, author, cover_url, pages), profiles!readings_user_id_fkey(handle, display_name, avatar_url, bio)')
    .in('user_id', following)
    .neq('visibility', 'private') // 비공개 책은 규칙(RLS)에서도 막혀 있다
    .or(`end_date.is.null,end_date.gte.${since}`)
    .order('start_date', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  const rows = ((data ?? []) as unknown as Row[])
    .filter((r) => !isBlocked(r.user_id) && (!r.end_date || r.end_date >= since))
    .sort((a, b) => Number(!!a.end_date) - Number(!!b.end_date)) // 읽는 중인 책이 먼저
    .slice(0, MAX);
  if (!rows.length) return { books: [], cheers: false };

  const mine = await supabase.from('cheers').select('reading_id, kind').eq('user_id', uid).in('reading_id', rows.map((r) => r.id));
  const sent = (mine.data ?? []) as Row[];
  return {
    cheers: !mine.error,
    books: rows.map((r) => {
      const p = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) ?? {};
      const b = (Array.isArray(r.books) ? r.books[0] : r.books) ?? {};
      return {
        id: r.id,
        owner: { id: r.user_id, handle: p.handle ?? '', name: p.display_name || '독서가', avatar: p.avatar_url ?? undefined, bio: p.bio ?? undefined },
        title: b.title ?? '',
        author: b.author ?? '',
        cover: b.cover_url ?? '',
        done: !!r.end_date,
        current: r.current_page ?? undefined,
        pages: r.pages ?? b.pages ?? null,
        sent: sent.filter((s) => s.reading_id === r.id).map((s) => s.kind as CheerKind),
      };
    }),
  };
}

export async function setCheer(uid: string, readingId: string, kind: CheerKind, on: boolean) {
  if (!supabase) return;
  const { error } = on
    ? await supabase.from('cheers').insert({ reading_id: readingId, user_id: uid, kind })
    : await supabase.from('cheers').delete().eq('reading_id', readingId).eq('user_id', uid).eq('kind', kind);
  if (error && error.code !== '23505') throw new Error(error.message); // 이미 보낸 응원은 그대로 둔다
}
