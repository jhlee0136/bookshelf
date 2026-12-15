// 함께 읽기: 모임, 참여, 글, 댓글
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
});

export interface Club {
  id: string;
  host: Owner;
  isbn: string;
  title: string;
  author: string;
  cover: string;
  name: string;
  intro: string;
  start?: string;
  end?: string;
  isPrivate: boolean; // 비밀번호를 넣어야 참여하고 글을 볼 수 있다
  needsApproval: boolean; // 모임장이 승인해야 참여
  requests: Owner[]; // 승인 대기. 모임장에게는 전부, 나머지에게는 내 신청만 보인다
  members: string[]; // 참여자 id
  posts: number;
}

export type PostKind = 'topic' | 'question' | 'feeling' | 'quote';
export const KINDS: { value: PostKind; label: string; hint: string }[] = [
  { value: 'topic', label: '발제', hint: '함께 이야기할 주제를 던져 보세요' },
  { value: 'question', label: '질문', hint: '읽다가 궁금했던 것을 물어보세요' },
  { value: 'feeling', label: '느낌', hint: '읽으며 든 느낌을 나눠 보세요' },
  { value: 'quote', label: '문장', hint: '책에서 마음에 든 문장을 옮겨 적어 보세요' },
];

export interface Reply extends Comment {
  parentId?: string; // 있으면 그 댓글의 답글
}

export interface Post {
  id: string;
  author: Owner;
  kind: PostKind;
  body: string;
  spoiler: boolean;
  page?: number; // 수집한 문장의 쪽
  at: string;
  replies: Reply[];
}

// club_members 때문에 clubs → profiles 길이 여러 개라 어떤 관계인지 (!...) 적어야 한다
const CLUB =
  '*, host:profiles!clubs_host_id_fkey(handle, display_name, avatar_url), club_members(user_id), club_posts(count),' +
  ' club_requests(user_id, profiles!club_requests_user_id_fkey(handle, display_name, avatar_url))';
const POST =
  '*, profiles!club_posts_user_id_fkey(handle, display_name, avatar_url),' +
  ' club_replies(id, parent_id, body, created_at, user_id, profiles!club_replies_user_id_fkey(handle, display_name, avatar_url))';

export async function fetchClubs(): Promise<Club[]> {
  const { data, error } = await db().from('clubs').select(CLUB).order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).map((c) => ({
    id: c.id,
    host: toOwner(c.host_id, one(c.host)),
    isbn: c.isbn,
    title: c.title,
    author: c.author,
    cover: c.cover_url,
    name: c.name,
    intro: c.intro,
    start: c.start_date ?? undefined,
    end: c.end_date ?? undefined,
    isPrivate: !!c.is_private,
    needsApproval: !!c.needs_approval,
    requests: (c.club_requests ?? []).map((r: Row) => toOwner(r.user_id, one(r.profiles))),
    members: (c.club_members ?? []).map((m: Row) => m.user_id),
    posts: one(c.club_posts)?.count ?? 0,
  }));
}

export interface NewClub {
  isbn: string;
  title: string;
  author: string;
  cover: string;
  name: string;
  intro: string;
  start: string;
  end: string;
  isPrivate: boolean;
  password: string; // 비공개 모임만
  needsApproval: boolean;
}

export async function createClub(uid: string, v: NewClub): Promise<string> {
  const { data, error } = await db()
    .from('clubs')
    .insert({
      host_id: uid,
      isbn: v.isbn,
      title: v.title,
      author: v.author,
      cover_url: v.cover,
      name: v.name,
      intro: v.intro,
      start_date: v.start || null,
      end_date: v.end || null,
      is_private: v.isPrivate,
      needs_approval: v.needsApproval,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const id = data.id as string;
  if (v.isPrivate) {
    const set = await db().rpc('set_club_password', { p_club: id, p_password: v.password });
    if (set.error) {
      await deleteClub(id); // 비밀번호 없는 비공개 모임은 아무도 못 들어오므로 남기지 않는다
      throw new Error(set.error.message);
    }
  }
  return id;
}

export type ClubInfo = Omit<NewClub, 'isbn' | 'title' | 'author' | 'cover'>;

/** 모임 정보 수정 (모임장). 비밀번호를 비워 두면 그대로 */
export async function updateClub(id: string, v: ClubInfo) {
  check(
    await db()
      .from('clubs')
      .update({
        name: v.name,
        intro: v.intro,
        start_date: v.start || null,
        end_date: v.end || null,
        is_private: v.isPrivate,
        needs_approval: v.needsApproval,
      })
      .eq('id', id),
  );
  if (v.isPrivate && v.password) check(await db().rpc('set_club_password', { p_club: id, p_password: v.password }));
}

/** 승인이 필요한 오픈 모임에 참여 신청 / 취소 */
export async function setRequest(uid: string, clubId: string, on: boolean) {
  if (on) check(await db().from('club_requests').insert({ club_id: clubId, user_id: uid }));
  else check(await db().from('club_requests').delete().eq('club_id', clubId).eq('user_id', uid));
}

export async function approveMember(clubId: string, userId: string) {
  check(await db().rpc('approve_member', { p_club: clubId, p_user: userId }));
}

/** 비공개 모임 참여. 비밀번호가 틀리면 false */
export async function joinWithPassword(clubId: string, password: string): Promise<boolean> {
  const { data, error } = await db().rpc('join_club', { p_club: clubId, p_password: password });
  if (error) throw new Error(error.message);
  return data === true;
}

export async function deleteClub(id: string) {
  check(await db().from('clubs').delete().eq('id', id));
}

export async function setMember(uid: string, clubId: string, on: boolean) {
  if (on) check(await db().from('club_members').insert({ club_id: clubId, user_id: uid }));
  else check(await db().from('club_members').delete().eq('club_id', clubId).eq('user_id', uid));
}

export async function fetchPosts(clubId: string): Promise<Post[]> {
  const { data, error } = await db()
    .from('club_posts')
    .select(POST)
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).filter((p) => !isBlocked(p.user_id)).map((p) => ({
    id: p.id,
    author: toOwner(p.user_id, one(p.profiles)),
    kind: p.kind,
    body: p.body,
    spoiler: p.spoiler,
    page: p.page ?? undefined,
    at: p.created_at,
    replies: [...(p.club_replies ?? [])]
      .filter((r: Row) => !isBlocked(r.user_id))
      .sort((a: Row, z: Row) => String(a.created_at).localeCompare(String(z.created_at)))
      .map((r: Row) => ({
        id: r.id,
        parentId: r.parent_id ?? undefined,
        body: r.body,
        createdAt: r.created_at,
        author: toOwner(r.user_id, one(r.profiles)),
      })),
  }));
}

export async function addPost(uid: string, clubId: string, v: { kind: PostKind; body: string; spoiler: boolean; page?: number }) {
  check(await db().from('club_posts').insert({ club_id: clubId, user_id: uid, ...v }));
}

export async function deletePost(id: string) {
  check(await db().from('club_posts').delete().eq('id', id));
}

export async function addReply(uid: string, postId: string, body: string, parentId?: string) {
  check(
    await db()
      .from('club_replies')
      .insert({ post_id: postId, user_id: uid, body: body.trim().slice(0, 500), parent_id: parentId ?? null }),
  );
}

export async function deleteReply(id: string) {
  check(await db().from('club_replies').delete().eq('id', id));
}
