import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Me } from './auth';
import type { Comment, Owner } from './db';
import { supabase } from './supabase';
import { isBlocked } from './blocks';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const db = () => {
  if (!supabase) throw new Error('supabase not configured');
  return supabase;
};
const check = ({ error }: { error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
};
const one = (v: Row | Row[] | null | undefined): Row | undefined => (Array.isArray(v) ? v[0] : v ?? undefined);
const toOwner = (id: string, p?: Row): Owner => ({
  id,
  handle: p?.handle ?? '',
  name: p?.display_name || '독서가',
  avatar: p?.avatar_url ?? undefined,
  bio: p?.bio ?? undefined,
});

// ---------- 둘러보기: 전체 공개한 책의 글귀 ----------
export interface PublicQuote {
  id: string;
  text: string;
  page?: number;
  note?: string; // 글쓴이가 공개한 생각
  at: string;
  owner: Owner;
  readingId: string;
  title: string;
  author: string;
  cover: string;
  likes: number;
  liked: boolean;
  comments: Comment[];
}

// 테이블 사이의 길이 여러 개라서, 어떤 관계로 profiles 를 가져올지 (!...) 꼭 적어야 한다
const QUOTES =
  'id, text, page, created_at, user_id,' +
  ' quote_notes(body, is_public),' +
  ' profiles!quotes_user_id_fkey(handle, display_name, avatar_url, bio),' +
  ' readings!inner(id, visibility, books(title, author, cover_url)),' +
  ' quote_likes(user_id),' +
  ' quote_comments(id, body, created_at, user_id, profiles!quote_comments_user_id_fkey(handle, display_name, avatar_url))';

async function fetchPublicQuotes(uid: string): Promise<PublicQuote[]> {
  const { data, error } = await db()
    .from('quotes')
    .select(QUOTES)
    .eq('readings.visibility', 'public')
    .eq('is_public', true)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).filter((q) => !isBlocked(q.user_id)).map((q) => {
    const reading = one(q.readings) ?? {};
    const book = one(reading.books) ?? {};
    const likes: Row[] = q.quote_likes ?? [];
    const note = one(q.quote_notes);
    return {
      id: q.id,
      text: q.text,
      page: q.page ?? undefined,
      note: note?.is_public ? note.body : undefined, // 내 글귀라도 비공개 생각은 여기에 안 보인다
      at: q.created_at,
      owner: toOwner(q.user_id, one(q.profiles)),
      readingId: reading.id,
      title: book.title ?? '',
      author: book.author ?? '',
      cover: book.cover_url ?? '',
      likes: likes.length,
      liked: likes.some((l) => l.user_id === uid),
      comments: [...(q.quote_comments ?? [])]
        .filter((c: Row) => !isBlocked(c.user_id))
        .sort((a: Row, z: Row) => String(a.created_at).localeCompare(String(z.created_at)))
        .map((c: Row) => ({ id: c.id, body: c.body, createdAt: c.created_at, author: toOwner(c.user_id, one(c.profiles)) })),
    };
  });
}

export function usePublicQuotes(me: Me | null, active: boolean, myName: Owner) {
  const [items, setItems] = useState<PublicQuote[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    try {
      setItems(await fetchPublicQuotes(me.id));
      setError('');
    } catch (e) {
      console.error(e);
      setError('문장을 불러오지 못했어요.');
    } finally {
      setLoading(false);
    }
  }, [me]);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const patch = (id: string, fn: (q: PublicQuote) => PublicQuote) => setItems((p) => p.map((q) => (q.id === id ? fn(q) : q)));

  const toggleLike = async (id: string) => {
    const cur = items.find((q) => q.id === id);
    if (!me || !cur) return;
    const on = !cur.liked;
    patch(id, (q) => ({ ...q, liked: on, likes: q.likes + (on ? 1 : -1) }));
    try {
      if (on) check(await db().from('quote_likes').insert({ user_id: me.id, quote_id: id }));
      else check(await db().from('quote_likes').delete().eq('user_id', me.id).eq('quote_id', id));
    } catch (e) {
      console.error(e);
      patch(id, () => cur);
      setError('좋아요를 저장하지 못했어요.');
    }
  };

  const comment = async (id: string, body: string) => {
    const text = body.trim().slice(0, 500);
    if (!me || !text) return;
    const { data, error: err } = await db()
      .from('quote_comments')
      .insert({ user_id: me.id, quote_id: id, body: text })
      .select('id')
      .single();
    if (err) {
      console.error(err);
      setError('댓글을 저장하지 못했어요.');
      throw new Error(err.message); // 입력한 글이 지워지지 않게
    }
    const c: Comment = { id: data.id as string, body: text, createdAt: new Date().toISOString(), author: { ...myName, id: me.id } };
    patch(id, (q) => ({ ...q, comments: [...q.comments, c] }));
  };

  const removeComment = async (id: string, commentId: string) => {
    try {
      check(await db().from('quote_comments').delete().eq('id', commentId));
      patch(id, (q) => ({ ...q, comments: q.comments.filter((c) => c.id !== commentId) }));
    } catch (e) {
      console.error(e);
      setError('댓글을 지우지 못했어요.');
    }
  };

  return { items, loading, error, toggleLike, comment, removeComment };
}

// ---------- 오늘의 한 문장: 내가 좋아요한 다른 사람의 글귀 ----------
export interface LikedQuote {
  id: string;
  text: string;
  page?: number;
  note?: string;
  owner: Owner;
  isbn: string;
  title: string;
  author: string;
  cover: string;
}

// 따로 복사해 두지 않고 볼 때마다 원본을 읽는다.
// 글쓴이가 지우면 좋아요도 함께 지워지고(cascade), 비공개로 바꾸면 DB 규칙(RLS)이 걸러서 여기서도 사라진다.
const LIKED =
  'quotes!inner(id, text, page, user_id, quote_notes(body, is_public),' +
  ' profiles!quotes_user_id_fkey(handle, display_name, avatar_url),' +
  ' readings!inner(isbn, books(title, author, cover_url)))';

async function fetchLikedQuotes(uid: string): Promise<LikedQuote[]> {
  const { data, error } = await db().from('quote_likes').select(LIKED).eq('user_id', uid).limit(500);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).flatMap((row) => {
    const q = one(row.quotes);
    if (!q || q.user_id === uid || isBlocked(q.user_id)) return []; // 내 글귀는 이미 내 기록에 있다
    const reading = one(q.readings) ?? {};
    const book = one(reading.books) ?? {};
    const note = one(q.quote_notes);
    return [{
      id: q.id,
      text: q.text,
      page: q.page ?? undefined,
      note: note?.is_public ? note.body : undefined,
      owner: toOwner(q.user_id, one(q.profiles)),
      isbn: reading.isbn ?? '',
      title: book.title ?? '',
      author: book.author ?? '',
      cover: book.cover_url ?? '',
    }];
  });
}

/** 오늘 화면을 열 때마다 새로 읽는다. 읽기 전에는 ready=false */
export function useLikedQuotes(me: Me | null, active: boolean) {
  const [items, setItems] = useState<LikedQuote[]>([]);
  const [ready, setReady] = useState(!me);

  useEffect(() => {
    if (!me || !active) return;
    let stale = false;
    fetchLikedQuotes(me.id)
      .then((list) => !stale && setItems(list))
      .catch((e) => {
        console.error(e);
        if (!stale) setItems([]); // 확인할 수 없으면 남의 글은 보여 주지 않는다
      })
      .finally(() => !stale && setReady(true));
    return () => {
      stale = true;
    };
  }, [me, active]);

  return { items, ready };
}

// ---------- DM ----------
export interface Message {
  id: string;
  mine: boolean;
  body: string;
  at: string;
  read: boolean;
}

export interface Thread {
  partner: Owner;
  messages: Message[]; // 오래된 것부터
  unread: number;
}

const MESSAGES =
  '*, sender:profiles!messages_sender_id_fkey(handle, display_name, avatar_url),' +
  ' recipient:profiles!messages_recipient_id_fkey(handle, display_name, avatar_url)';

/** 내가 지운 대화: 상대 → 어느 시각까지 지웠는지 */
async function fetchClears(uid: string): Promise<Map<string, number>> {
  const { data, error } = await db().from('dm_clears').select('partner_id, cleared_at').eq('user_id', uid);
  if (error) console.error(error.message); // 못 읽어도 메시지는 보여 준다
  return new Map(((data ?? []) as Row[]).map((r) => [r.partner_id, Date.parse(r.cleared_at)]));
}

async function fetchThreads(uid: string): Promise<Thread[]> {
  const [{ data, error }, cleared] = await Promise.all([
    db()
      .from('messages')
      .select(MESSAGES)
      .or(`sender_id.eq.${uid},recipient_id.eq.${uid}`)
      .order('created_at', { ascending: false })
      .limit(500),
    fetchClears(uid),
  ]);
  if (error) throw new Error(error.message);
  const map = new Map<string, Thread>(); // 최근 대화가 앞
  for (const m of (data ?? []) as unknown as Row[]) {
    const mine = m.sender_id === uid;
    const pid: string = mine ? m.recipient_id : m.sender_id;
    if (Date.parse(m.created_at) <= (cleared.get(pid) ?? -Infinity)) continue;
    if (isBlocked(pid)) continue;
    const t = map.get(pid) ?? { partner: toOwner(pid, one(mine ? m.recipient : m.sender)), messages: [], unread: 0 };
    t.messages.unshift({ id: m.id, mine, body: m.body, at: m.created_at, read: !!m.read_at });
    if (!mine && !m.read_at) t.unread += 1;
    map.set(pid, t);
  }
  return [...map.values()];
}

export function useMessages(me: Me | null) {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!me) return;
    try {
      setThreads(await fetchThreads(me.id));
      setError('');
    } catch (e) {
      console.error(e);
      setError('메시지를 불러오지 못했어요.');
    }
  }, [me]);

  useEffect(() => {
    if (!me || !supabase) return;
    const client = supabase;
    load();
    const channel = client
      .channel(`dm-${me.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient_id=eq.${me.id}` }, load)
      .subscribe();
    // 실시간 연결이 끊겨도 새 메시지를 놓치지 않게
    const timer = setInterval(load, 30000);
    return () => {
      clearInterval(timer);
      client.removeChannel(channel);
    };
  }, [me, load]);

  const send = useCallback(
    async (to: string, body: string, partner?: Owner) => {
      if (!me) return;
      // 서버 응답과 목록 새로고침을 기다리지 않고 먼저 화면에 보여 준다
      const tmp: Message = { id: `tmp-${Date.now()}`, mine: true, body, at: new Date().toISOString(), read: false };
      setThreads((p) => {
        const has = p.some((t) => t.partner.id === to);
        if (has) return p.map((t) => (t.partner.id === to ? { ...t, messages: [...t.messages, tmp] } : t));
        return partner ? [{ partner, messages: [tmp], unread: 0 }, ...p] : p;
      });
      try {
        check(await db().from('messages').insert({ sender_id: me.id, recipient_id: to, body }));
      } catch (e) {
        setThreads((p) => p.map((t) => ({ ...t, messages: t.messages.filter((m) => m.id !== tmp.id) })));
        throw e;
      }
      void load(); // 진짜 id 로 바꾸는 새로고침은 뒤에서
    },
    [me, load],
  );

  const markRead = useCallback(
    async (from: string) => {
      if (!me) return;
      try {
        check(
          await db()
            .from('messages')
            .update({ read_at: new Date().toISOString() })
            .eq('recipient_id', me.id)
            .eq('sender_id', from)
            .is('read_at', null),
        );
        await load();
      } catch (e) {
        console.error(e);
      }
    },
    [me, load],
  );

  /** 이 사람과의 대화를 내 화면에서 지운다. 새 메시지가 오면 그때부터 다시 보인다 */
  const remove = useCallback(
    async (partner: string) => {
      const last = threads.find((t) => t.partner.id === partner)?.messages.slice(-1)[0];
      if (!me || !last) return;
      check(await db().from('dm_clears').upsert({ user_id: me.id, partner_id: partner, cleared_at: last.at }, { onConflict: 'user_id,partner_id' }));
      setThreads((p) => p.filter((t) => t.partner.id !== partner));
      await load();
    },
    [me, threads, load],
  );

  const unread = useMemo(() => threads.reduce((s, t) => s + t.unread, 0), [threads]);

  return { threads, unread, error, send, markRead, load, remove };
}
