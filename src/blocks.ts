// 차단한 사람 목록. 앱이 열릴 때 한 번 읽어 두고, 각 목록을 가져올 때 이 사람들을 걸러 낸다.
// 차단하거나 풀면 version 이 바뀌어 App 이 화면을 새로 시작한다(그래야 모든 목록이 다시 걸러진다).
import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import type { Owner } from './db';

let blocked = new Map<string, Owner>();
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version += 1;
  listeners.forEach((l) => l());
};

export const isBlocked = (id: string | undefined | null) => !!id && blocked.has(id);
export const blockedPeople = () => [...blocked.values()];

/** 로그인할 때 한 번. 표가 아직 없거나 읽지 못해도 앱은 그대로 동작한다 */
export async function loadBlocks(uid: string | null): Promise<void> {
  blocked = new Map();
  if (!supabase || !uid) return;
  const { data, error } = await supabase
    .from('blocks')
    .select('blocked_id, profiles!blocks_blocked_id_fkey(handle, display_name, avatar_url)')
    .eq('blocker_id', uid);
  if (error) {
    console.error(error.message);
    return;
  }
  for (const r of (data ?? []) as unknown as Record<string, any>[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const p = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
    blocked.set(r.blocked_id, { id: r.blocked_id, handle: p?.handle ?? '', name: p?.display_name || '독서가', avatar: p?.avatar_url ?? undefined });
  }
}

export async function blockUser(target: Owner) {
  if (!supabase) throw new Error('supabase not configured');
  const { error } = await supabase.rpc('block_user', { p_user: target.id });
  if (error) throw new Error(error.message);
  blocked.set(target.id, target);
  emit();
}

export async function unblockUser(id: string) {
  if (!supabase) throw new Error('supabase not configured');
  const { error } = await supabase.from('blocks').delete().eq('blocked_id', id);
  if (error) throw new Error(error.message);
  blocked.delete(id);
  emit();
}

export const useBlockVersion = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
  );

// ---------- 신고 ----------
export type ReportType = 'user' | 'reading' | 'quote' | 'comment' | 'quote_comment' | 'message' | 'club_post' | 'club_reply';
export type ReportReason = 'spam' | 'abuse' | 'sexual' | 'privacy' | 'other';

export const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'spam', label: '광고·도배' },
  { value: 'abuse', label: '욕설·괴롭힘' },
  { value: 'sexual', label: '선정적이거나 불쾌한 내용' },
  { value: 'privacy', label: '개인정보 노출' },
  { value: 'other', label: '그 밖의 이유' },
];

export async function sendReport(v: { user: string; type: ReportType; target?: string; reason: ReportReason; detail?: string }) {
  if (!supabase) throw new Error('supabase not configured');
  const { error } = await supabase.from('reports').insert({
    target_user_id: v.user,
    target_type: v.type,
    target_id: v.target ?? null,
    reason: v.reason,
    detail: v.detail?.trim() || null,
  });
  if (error) throw new Error(error.message);
}
