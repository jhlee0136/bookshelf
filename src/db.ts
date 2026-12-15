import { supabase } from './supabase';
import { isBlocked } from './blocks';
import type { Quote, Reading } from './types';

export interface Owner {
  id: string;
  handle: string;
  name: string;
  avatar?: string;
  bio?: string;
}

const QUOTES = 'quotes(*, quote_notes(body, is_public))';
const MINE = `*, books(*), ${QUOTES}`;
const OTHERS = `*, books(*), ${QUOTES}, profiles!readings_user_id_fkey(id, handle, display_name, avatar_url, bio)`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const db = () => {
  if (!supabase) throw new Error('supabase not configured');
  return supabase;
};
const check = ({ error }: { error: { message: string } | null }) => {
  if (error) throw new Error(error.message);
};

function toReading(row: Row): Reading {
  const b = row.books ?? {};
  const quotes: Quote[] = [...(row.quotes ?? [])]
    .sort((a: Row, z: Row) => String(a.created_at).localeCompare(String(z.created_at)))
    .map((q: Row) => {
      const n: Row | undefined = Array.isArray(q.quote_notes) ? q.quote_notes[0] : q.quote_notes ?? undefined;
      return {
        id: q.id,
        text: q.text,
        page: q.page ?? undefined,
        createdAt: String(q.created_at).slice(0, 10),
        isPublic: !!q.is_public,
        note: n?.body ?? undefined,
        notePublic: !!n?.is_public,
      };
    });
  return {
    id: row.id,
    isbn: row.isbn,
    title: b.title ?? '',
    author: b.author ?? '',
    pages: row.pages ?? b.pages ?? null, // 내가 적은 쪽수가 우선
    cover: b.cover_url ?? '',
    kdc: row.kdc ?? undefined,
    startDate: row.start_date ?? '',
    endDate: row.end_date ?? undefined,
    currentPage: row.current_page ?? undefined,
    rating: row.rating ? Number(row.rating) : undefined,
    review: row.review ?? undefined,
    visibility: row.visibility,
    quotes,
  };
}

// ---------- 내 기록 ----------
export async function fetchMine(uid: string): Promise<Reading[]> {
  const { data, error } = await db().from('readings').select(MINE).eq('user_id', uid).order('start_date');
  if (error) throw new Error(error.message);
  return (data ?? []).map(toReading);
}

export async function insertReading(uid: string, r: Reading) {
  // 책 정보는 ISBN 기준 공용 카탈로그. 이미 있으면 그대로 둔다.
  check(
    await db()
      .from('books')
      .upsert(
        { isbn: r.isbn, title: r.title, author: r.author, pages: r.pages, cover_url: r.cover },
        { onConflict: 'isbn', ignoreDuplicates: true },
      ),
  );
  check(
    await db().from('readings').insert({
      id: r.id,
      user_id: uid,
      isbn: r.isbn,
      start_date: r.startDate || null,
      end_date: r.endDate || null,
      rating: r.rating ?? null,
      review: r.review ?? null,
      kdc: r.kdc ?? null,
      visibility: r.visibility ?? 'private',
    }),
  );
  for (const q of r.quotes) await insertQuote(uid, r.id, q);
}

const COLS: Record<string, string> = {
  startDate: 'start_date',
  endDate: 'end_date',
  currentPage: 'current_page',
  pages: 'pages',
  rating: 'rating',
  review: 'review',
  kdc: 'kdc',
  visibility: 'visibility',
};

export async function updateReading(id: string, patch: Partial<Reading>) {
  const body: Row = {};
  // 지운 날짜('')는 DB 에 빈 값(null)으로
  for (const [k, v] of Object.entries(patch)) if (COLS[k]) body[COLS[k]] = v === '' ? null : v ?? null;
  if (!Object.keys(body).length) return;
  check(await db().from('readings').update(body).eq('id', id));
}

export async function deleteReading(id: string) {
  check(await db().from('readings').delete().eq('id', id));
}

export async function insertQuote(uid: string, readingId: string, q: Quote) {
  check(
    await db()
      .from('quotes')
      .insert({ id: q.id, reading_id: readingId, user_id: uid, text: q.text, page: q.page ?? null, is_public: !!q.isPublic }),
  );
  if (q.note) await saveNote(uid, q);
}

async function saveNote(uid: string, q: Quote) {
  if (!q.note) {
    check(await db().from('quote_notes').delete().eq('quote_id', q.id));
    return;
  }
  check(
    await db()
      .from('quote_notes')
      .upsert({ quote_id: q.id, user_id: uid, body: q.note, is_public: !!q.notePublic }, { onConflict: 'quote_id' }),
  );
}

/** 이미 저장한 문장 고치기: 문장·쪽·공개 여부·내 생각 */
export async function updateQuote(uid: string, q: Quote) {
  check(await db().from('quotes').update({ text: q.text, page: q.page ?? null, is_public: !!q.isPublic }).eq('id', q.id));
  await saveNote(uid, q);
}

export async function deleteQuote(id: string) {
  check(await db().from('quotes').delete().eq('id', id));
}

// ---------- 다른 사람의 책장 ----------
// RLS 가 "공개" + "내가 팔로우한 사람의 팔로워 공개" 기록만 돌려준다.
export async function fetchOthers(uid: string): Promise<{ owner: Owner; reading: Reading }[]> {
  const { data, error } = await db()
    .from('readings')
    .select(OTHERS)
    .neq('user_id', uid)
    .order('start_date', { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).filter((row: Row) => !isBlocked(row.user_id)).map((row: Row) => {
    const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      owner: {
        id: row.user_id,
        handle: p?.handle ?? '',
        name: p?.display_name || '독서가',
        avatar: p?.avatar_url ?? undefined,
        bio: p?.bio ?? undefined,
      },
      reading: toReading(row),
    };
  });
}

/** 같은 책을 읽고 내가 볼 수 있게 공개된 다른 사람의 기록(감상 있는 것 먼저). RLS 가 공개 범위를 걸러 준다 */
export async function fetchSameBook(isbn: string, uid: string): Promise<{ owner: Owner; reading: Reading }[]> {
  const { data, error } = await db()
    .from('readings')
    .select(OTHERS)
    .eq('isbn', isbn)
    .neq('user_id', uid)
    .neq('visibility', 'private')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  const rows = (data ?? []).filter((row: Row) => !isBlocked(row.user_id)).map((row: Row) => {
    const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      owner: { id: row.user_id, handle: p?.handle ?? '', name: p?.display_name || '독서가', avatar: p?.avatar_url ?? undefined, bio: p?.bio ?? undefined },
      reading: asShown(toReading(row)),
    };
  });
  return rows.sort((a, z) => Number(!!z.reading.review) - Number(!!a.reading.review));
}

// ---------- 팔로우 ----------
export async function fetchFollowing(uid: string): Promise<string[]> {
  const { data, error } = await db().from('follows').select('followee_id').eq('follower_id', uid);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Row) => r.followee_id);
}

export async function setFollow(uid: string, target: string, on: boolean) {
  if (on) check(await db().from('follows').insert({ follower_id: uid, followee_id: target }));
  else check(await db().from('follows').delete().eq('follower_id', uid).eq('followee_id', target));
}

/** 나를 팔로우하는 사람(followers)과 내가 팔로우하는 사람(following) */
export async function fetchFollowList(uid: string): Promise<{ followers: Owner[]; following: Owner[] }> {
  const [a, b] = await Promise.all([
    db().from('follows').select('follower_id').eq('followee_id', uid),
    db().from('follows').select('followee_id').eq('follower_id', uid),
  ]);
  check(a);
  check(b);
  const followers: string[] = (a.data ?? []).map((r: Row) => r.follower_id).filter((id: string) => !isBlocked(id));
  const following: string[] = (b.data ?? []).map((r: Row) => r.followee_id).filter((id: string) => !isBlocked(id));
  const ids = [...new Set([...followers, ...following])];
  if (!ids.length) return { followers: [], following: [] };
  const p = await db().from('profiles').select('id, handle, display_name, avatar_url, bio').in('id', ids);
  check(p);
  const people = new Map((p.data ?? []).map((r: Row) => [r.id, toOwner(r)]));
  const pick = (list: string[]) =>
    list.flatMap((id) => people.get(id) ?? []).sort((x, z) => x.name.localeCompare(z.name, 'ko'));
  return { followers: pick(followers), following: pick(following) };
}

// ---------- 프로필 / 사용자 ID ----------
export interface Profile extends Owner {
  handleSet: boolean;
}

const toOwner = (p: Row): Owner => ({
  id: p.id,
  handle: p.handle,
  name: p.display_name || '독서가',
  avatar: p.avatar_url ?? undefined,
  bio: p.bio ?? undefined,
});

export async function fetchProfile(uid: string): Promise<Profile | null> {
  const { data, error } = await db().from('profiles').select('*').eq('id', uid).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { ...toOwner(data), handleSet: !!data.handle_set } : null;
}

export async function isHandleTaken(handle: string, uid: string): Promise<boolean> {
  const { data, error } = await db().from('profiles').select('id').eq('handle', handle).neq('id', uid).limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

export interface ProfileInput {
  handle: string;
  name: string;
  bio: string;
  photo?: Blob | null; // 없으면 그대로, null 이면 사진 지우기
}

/** 저장하고, 사진을 바꿨으면 새 주소(지웠으면 null)를 돌려준다. ID 가 이미 쓰이면 Error('taken'), 형식이 틀리면 Error('invalid') */
export async function saveProfile(uid: string, v: ProfileInput): Promise<string | null | undefined> {
  const photos = () => db().storage.from('avatars');
  let file = '';
  let avatar: string | null | undefined = v.photo === null ? null : undefined;
  if (v.photo) {
    file = `${Date.now()}.jpg`;
    const up = await photos().upload(`${uid}/${file}`, v.photo, { contentType: 'image/jpeg' });
    if (up.error) throw new Error('photo');
    avatar = photos().getPublicUrl(`${uid}/${file}`).data.publicUrl;
  }
  const { error } = await db()
    .from('profiles')
    .update({ handle: v.handle, display_name: v.name || null, bio: v.bio || null, handle_set: true, ...(avatar !== undefined && { avatar_url: avatar }) })
    .eq('id', uid);
  if (error) {
    if (file) await photos().remove([`${uid}/${file}`]);
    if (error.code === '23505') throw new Error('taken');
    if (error.code === '23514') throw new Error('invalid');
    throw new Error(error.message);
  }
  // 이전 사진 파일은 지운다. 실패해도 프로필은 이미 저장됐다
  if (avatar !== undefined) {
    const { data } = await photos().list(uid);
    const old = (data ?? []).filter((f) => f.name !== file).map((f) => `${uid}/${f.name}`);
    if (old.length) await photos().remove(old);
  }
  return avatar;
}

export async function searchProfiles(q: string, uid: string): Promise<Owner[]> {
  // PostgREST 필터 문법에 쓰이는 문자는 제거
  const term = q.replace(/^@/, '').replace(/[%,()*\\]/g, ' ').trim().toLowerCase();
  if (!term) return [];
  const { data, error } = await db()
    .from('profiles')
    .select('id, handle, display_name, avatar_url, bio')
    .neq('id', uid)
    .or(`handle.ilike.%${term}%,display_name.ilike.%${term}%`)
    .limit(20);
  if (error) throw new Error(error.message);
  // ID 가 정확히 일치 > ID 가 그 글자로 시작 > 나머지
  const rank = (o: Owner) => (o.handle === term ? 0 : o.handle.startsWith(term) ? 1 : 2);
  return (data ?? []).map(toOwner).filter((o) => !isBlocked(o.id)).sort((a, z) => rank(a) - rank(z));
}

/** 팔로워 / 팔로잉 수 (책말 결산용) */
export async function fetchFollowCounts(uid: string): Promise<{ followers: number; following: number }> {
  const [a, b] = await Promise.all([
    db().from('follows').select('*', { count: 'exact', head: true }).eq('followee_id', uid),
    db().from('follows').select('*', { count: 'exact', head: true }).eq('follower_id', uid),
  ]);
  if (a.error) throw new Error(a.error.message);
  if (b.error) throw new Error(b.error.message);
  return { followers: a.count ?? 0, following: b.count ?? 0 };
}

// ---------- 피드 / 좋아요 / 댓글 ----------
export interface Comment {
  id: string;
  body: string;
  createdAt: string; // ISO
  author: Owner;
}

export interface FeedItem {
  owner: Owner;
  mine: boolean;
  reading: Reading;
  likes: number;
  liked: boolean;
  comments: Comment[];
  at: string; // 정렬 기준(ISO)
}

const FEED =
  `*, books(*), ${QUOTES}, profiles!readings_user_id_fkey(id, handle, display_name, avatar_url, bio),` +
  ' likes(user_id), comments(id, body, created_at, user_id, profiles!comments_user_id_fkey(id, handle, display_name, avatar_url))';

/** 남에게 보이는 모습. 피드에서는 내 기록도 공개한 글귀·생각만 보여 준다 */
const asShown = (r: Reading): Reading => ({
  ...r,
  quotes: r.quotes.filter((q) => q.isPublic).map((q) => (q.notePublic ? q : { ...q, note: undefined })),
});

/** 내가 팔로우한 사람(과 나)의 공개·팔로워 공개 기록을 최근 순으로. RLS 가 공개범위를 걸러준다. */
export async function fetchFeed(uid: string, following: string[]): Promise<FeedItem[]> {
  const ids = [...new Set([uid, ...following])];
  const { data, error } = await db()
    .from('readings')
    .select(FEED)
    .in('user_id', ids)
    .neq('visibility', 'private')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []).filter((row: Row) => !isBlocked(row.user_id)).map((row: Row) => {
    const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const comments: Comment[] = [...(row.comments ?? [])]
      .filter((c: Row) => !isBlocked(c.user_id))
      .sort((a: Row, z: Row) => String(a.created_at).localeCompare(String(z.created_at)))
      .map((c: Row) => {
        const cp = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
        return {
          id: c.id,
          body: c.body,
          createdAt: c.created_at,
          author: {
            id: c.user_id,
            handle: cp?.handle ?? '',
            name: cp?.display_name || '독서가',
            avatar: cp?.avatar_url ?? undefined,
          },
        };
      });
    const likes: Row[] = row.likes ?? [];
    return {
      owner: {
        id: row.user_id,
        handle: p?.handle ?? '',
        name: p?.display_name || '독서가',
        avatar: p?.avatar_url ?? undefined,
        bio: p?.bio ?? undefined,
      },
      mine: row.user_id === uid,
      reading: asShown(toReading(row)),
      likes: likes.length,
      liked: likes.some((l) => l.user_id === uid),
      comments,
      at: row.created_at,
    };
  });
}

export async function setLike(uid: string, readingId: string, on: boolean) {
  if (on) check(await db().from('likes').insert({ user_id: uid, reading_id: readingId }));
  else check(await db().from('likes').delete().eq('user_id', uid).eq('reading_id', readingId));
}

export async function addComment(uid: string, readingId: string, body: string): Promise<string> {
  const { data, error } = await db()
    .from('comments')
    .insert({ user_id: uid, reading_id: readingId, body })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return data.id as string;
}

export async function deleteComment(id: string) {
  check(await db().from('comments').delete().eq('id', id));
}
