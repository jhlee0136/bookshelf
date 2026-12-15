import type { Reading } from './types';
import { KDC_CLASSES, diffDays, todayStr } from './lib';
import type { Session } from './timer';

export interface YearStats {
  year: number;
  count: number;
  pages: number;
  months: number[]; // 1~12월 다 읽은 권수
  topMonth: number; // 0~11, 책이 없으면 -1
  kdc: { code: string; name: string; count: number }[];
  thickest?: Reading;
  fastest?: { r: Reading; days: number };
  slowest?: { r: Reading; days: number };
  avgDays: number;
  perDay: number; // 하루 평균 쪽수 (그 해 지나간 날 기준)
  avgRating: number | null;
  topRated: Reading[];
  quoteCount: number;
  time: { minutes: number; days: number; topMonth: number; top?: { r: Reading; min: number } }; // 타이머로 읽은 시간
  featured?: { text: string; title: string; page?: number };
}

const finishedIn = (r: Reading, year: number) => r.endDate?.startsWith(String(year));

/** 다 읽은 책이 있는 해 (최신순) */
export function yearsWithBooks(items: Reading[]): number[] {
  return [...new Set(items.filter((r) => r.endDate).map((r) => Number(r.endDate!.slice(0, 4))))].sort((a, b) => b - a);
}

export function buildStats(items: Reading[], year: number, sessions: Session[] = []): YearStats {
  const books = items.filter((r) => finishedIn(r, year));
  const pages = books.reduce((s, r) => s + (r.pages ?? 0), 0);

  const months = Array<number>(12).fill(0);
  books.forEach((r) => (months[Number(r.endDate!.slice(5, 7)) - 1] += 1));
  const max = Math.max(...months);
  const topMonth = max > 0 ? months.indexOf(max) : -1;

  const kdc = KDC_CLASSES.map((c) => ({ ...c, count: books.filter((r) => r.kdc === c.code).length }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);

  const withPages = books.filter((r) => (r.pages ?? 0) > 0);
  const thickest = withPages.sort((a, b) => (b.pages ?? 0) - (a.pages ?? 0))[0];

  // 걸린 날짜는 시작한 날을 아는 책만
  const timed = books.filter((r) => r.startDate).map((r) => ({ r, days: diffDays(r.startDate, r.endDate!) + 1 }));
  const fastest = [...timed].sort((a, b) => a.days - b.days || (b.r.pages ?? 0) - (a.r.pages ?? 0))[0];
  const slowest = [...timed].sort((a, b) => b.days - a.days)[0];
  const avgDays = timed.length ? Math.round(timed.reduce((s, t) => s + t.days, 0) / timed.length) : 0;

  const today = todayStr();
  const elapsed = Number(today.slice(0, 4)) === year ? diffDays(`${year}-01-01`, today) + 1 : 365;
  const perDay = pages / Math.max(1, elapsed);

  const rated = books.filter((r) => r.rating);
  const avgRating = rated.length ? rated.reduce((s, r) => s + (r.rating ?? 0), 0) / rated.length : null;
  const best = rated.length ? Math.max(...rated.map((r) => r.rating ?? 0)) : 0;
  const topRated = rated.filter((r) => r.rating === best).slice(0, 3);

  const quotes = items.flatMap((r) =>
    r.quotes.filter((q) => q.createdAt.startsWith(String(year))).map((q) => ({ q, r })),
  );
  // 소개할 글귀: 별점이 높은 책의 글귀 우선, 너무 길지 않은 것
  const pick = [...quotes]
    .filter((x) => x.q.text.length <= 140)
    .sort((a, b) => (b.r.rating ?? 0) - (a.r.rating ?? 0))[0] ?? quotes[0];

  const inYear = sessions.filter((s) => s.date.startsWith(String(year)));
  const byMonth = Array<number>(12).fill(0);
  inYear.forEach((s) => (byMonth[Number(s.date.slice(5, 7)) - 1] += s.min));
  const byBook = new Map<string, number>();
  inYear.forEach((s) => s.readingId && byBook.set(s.readingId, (byBook.get(s.readingId) ?? 0) + s.min));
  const topBook = [...byBook].sort((a, z) => z[1] - a[1]).map(([id, min]) => ({ r: items.find((x) => x.id === id), min })).find((x) => x.r);
  const time = {
    minutes: inYear.reduce((a, s) => a + s.min, 0),
    days: new Set(inYear.map((s) => s.date)).size,
    topMonth: Math.max(...byMonth) > 0 ? byMonth.indexOf(Math.max(...byMonth)) : -1,
    top: topBook ? { r: topBook.r!, min: topBook.min } : undefined,
  };

  return {
    time, year, count: books.length, pages, months, topMonth, kdc,
    thickest, fastest, slowest, avgDays, perDay, avgRating, topRated,
    quoteCount: quotes.length,
    featured: pick ? { text: pick.q.text, title: pick.r.title, page: pick.q.page } : undefined,
  };
}
