// 내 기록 내려받기. 서버를 거치지 않고 이 기기에서 파일을 만든다
import type { Reading } from './types';

const when = (r: Reading) => {
  if (r.startDate && r.endDate) return `${r.startDate} ~ ${r.endDate}`;
  if (r.startDate) return `${r.startDate} ~ 읽는 중`;
  return '날짜 모름';
};

export function toText(items: Reading[]): string {
  const sorted = [...items].sort((a, z) => (z.endDate || z.startDate || '').localeCompare(a.endDate || a.startDate || ''));
  const out: string[] = [`읽은 책장 기록 (${new Date().toISOString().slice(0, 10)} 내려받음, 책 ${items.length}권)`, ''];
  for (const r of sorted) {
    out.push(`■ ${r.title}${r.author ? ` / ${r.author}` : ''}`);
    out.push(`읽은 기간: ${when(r)}${r.pages ? `, ${r.pages}쪽` : ''}${r.rating ? `, 별점 ${r.rating}` : ''}`);
    if (r.review) out.push('', '감상', r.review);
    if (r.quotes.length) {
      out.push('', '문장');
      r.quotes.forEach((q, i) => {
        out.push(`${i + 1}. ${q.text}${q.page ? ` (${q.page}쪽)` : ''}`);
        if (q.note) out.push(`   내 생각: ${q.note}`);
      });
    }
    out.push('', '');
  }
  return out.join('\n');
}

export function toJson(items: Reading[]): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), books: items }, null, 2);
}

export function download(name: string, text: string, mime: string) {
  // 앞의 BOM 은 윈도 메모장 등에서 한글이 깨지지 않게 한다
  const blob = new Blob(['\uFEFF', text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
