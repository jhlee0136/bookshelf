import { useBack } from '../back';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Reading } from '../types';
import { buildStats, yearsWithBooks, type YearStats } from '../stats';
import { fmtMin, type Session } from '../timer';

export interface SocialStats {
  shared: number; // 공개 범위가 비공개가 아닌 내 책
  followers: number;
  following: number;
}

interface Props {
  items: Reading[];
  sessions: Session[];
  social?: SocialStats | null; // 로그인 모드에서만
}

interface Slide {
  key: string;
  bg: string;
  ink: string;
  node: ReactNode;
}

const thisYear = new Date().getFullYear();
const MONTHS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

function slides(s: YearStats, social: SocialStats | null | undefined, copy: () => void, copied: boolean, close: () => void): Slide[] {
  const out: Slide[] = [];

  out.push({
    key: 'intro', bg: '#44505c', ink: '#f3f0ea',
    node: (
      <>
        <p className="s-eyebrow">책말 결산</p>
        <h2 className="s-title">{s.year}년,<br />당신이 읽은 한 해</h2>
        <p className="s-sub">{s.year === thisYear ? '지금까지의 기록을 돌아볼게요.' : '그해의 책장을 돌아볼게요.'}</p>
      </>
    ),
  });

  out.push({
    key: 'count', bg: '#7d9183', ink: '#fff',
    node: (
      <>
        <p className="s-eyebrow">읽은 책</p>
        <p className="s-big">{s.count}<small>권</small></p>
        <p className="s-sub">{s.count > 1 ? `한 권을 평균 ${s.avgDays}일 동안 읽었어요.` : '올해의 첫 책을 완독했어요.'}</p>
      </>
    ),
  });

  if (s.pages > 0) {
    out.push({
      key: 'pages', bg: '#dcc3a4', ink: '#26292b',
      node: (
        <>
          <p className="s-eyebrow">읽은 분량</p>
          <p className="s-big">{s.pages.toLocaleString()}<small>쪽</small></p>
          <p className="s-sub">하루 평균 {s.perDay.toFixed(1)}쪽씩 읽었어요.</p>
        </>
      ),
    });
  }

  if (s.time.minutes >= 10) {
    const t = s.time;
    out.push({
      key: 'time', bg: '#e8dbb2', ink: '#26292b',
      node: (
        <>
          <p className="s-eyebrow">타이머로 읽은 시간</p>
          <p className="s-big sm">{fmtMin(t.minutes)}</p>
          <p className="s-sub">{t.days}일 동안 앉아서 읽었어요.</p>
          <div className="s-facts">
            {t.top && <p><span>시간을 가장 많이 쓴 책</span><b>{t.top.r.title}</b><em>{fmtMin(t.top.min)}</em></p>}
            {t.topMonth >= 0 && <p><span>가장 많이 읽은 달</span><b>{t.topMonth + 1}월</b></p>}
          </div>
        </>
      ),
    });
  }

  if (s.topMonth >= 0) {
    const max = Math.max(...s.months);
    out.push({
      key: 'months', bg: '#31504b', ink: '#f3f0ea',
      node: (
        <>
          <p className="s-eyebrow">가장 많이 읽은 달</p>
          <p className="s-big">{s.topMonth + 1}<small>월</small></p>
          <div className="s-bars" role="img" aria-label="월별 읽은 권수">
            {s.months.map((n, i) => (
              <div key={i} className={`s-bar ${i === s.topMonth ? 'hi' : ''}`}>
                <i style={{ height: `${(n / max) * 100}%` }} />
                <span>{MONTHS[i]}</span>
              </div>
            ))}
          </div>
          <p className="s-sub">{s.months[s.topMonth]}권을 다 읽었어요.</p>
        </>
      ),
    });
  }

  if (s.kdc.length > 0) {
    const total = s.kdc.reduce((a, c) => a + c.count, 0);
    const top = s.kdc[0];
    out.push({
      key: 'kdc', bg: '#d6cec1', ink: '#26292b',
      node: (
        <>
          <p className="s-eyebrow">가장 많이 읽은 분야</p>
          <p className="s-big sm">{top.name}</p>
          <p className="s-sub">{Math.round((top.count / total) * 100)}%가 {top.code}번대 책이에요.</p>
          <ul className="s-list">
            {s.kdc.slice(0, 5).map((c) => (
              <li key={c.code}>
                <span>{c.code} {c.name}</span>
                <b style={{ width: `${(c.count / top.count) * 100}%` }} />
                <em>{c.count}권</em>
              </li>
            ))}
          </ul>
        </>
      ),
    });
  }

  if (s.thickest || s.fastest) {
    out.push({
      key: 'books', bg: '#b9674c', ink: '#fff',
      node: (
        <>
          <p className="s-eyebrow">기억에 남는 기록</p>
          <div className="s-facts">
            {s.thickest && <p><span>가장 두꺼운 책</span><b>{s.thickest.title}</b><em>{s.thickest.pages}쪽</em></p>}
            {s.fastest && s.count > 1 && <p><span>가장 빨리 읽은 책</span><b>{s.fastest.r.title}</b><em>{s.fastest.days}일</em></p>}
            {s.slowest && s.count > 1 && s.slowest.r.id !== s.fastest?.r.id && (
              <p><span>가장 오래 읽은 책</span><b>{s.slowest.r.title}</b><em>{s.slowest.days}일</em></p>
            )}
          </div>
        </>
      ),
    });
  }

  if (s.avgRating !== null) {
    out.push({
      key: 'rating', bg: '#a9bccb', ink: '#26292b',
      node: (
        <>
          <p className="s-eyebrow">평균 별점</p>
          <p className="s-big">{s.avgRating.toFixed(1)}<small>★</small></p>
          <div className="s-facts">
            <p><span>가장 높게 평가한 책</span>{s.topRated.map((r) => <b key={r.id}>{r.title}</b>)}</p>
          </div>
        </>
      ),
    });
  }

  if (s.featured) {
    out.push({
      key: 'quote', bg: '#f3f0ea', ink: '#26292b',
      node: (
        <>
          <p className="s-eyebrow">수집한 문장 {s.quoteCount}개 중에서</p>
          <blockquote className="s-quote">{s.featured.text}</blockquote>
          <p className="s-sub">— {s.featured.title}{s.featured.page ? `, ${s.featured.page}쪽` : ''}</p>
        </>
      ),
    });
  }

  if (social && (social.shared > 0 || social.followers > 0 || social.following > 0)) {
    out.push({
      key: 'social', bg: '#968aa3', ink: '#fff',
      node: (
        <>
          <p className="s-eyebrow">함께 나눈 책장</p>
          <div className="s-trio">
            <p><b>{social.shared}</b><span>공개한 책</span></p>
            <p><b>{social.followers}</b><span>팔로워</span></p>
            <p><b>{social.following}</b><span>팔로잉</span></p>
          </div>
          <p className="s-sub">책으로 이어진 사람들이에요.</p>
        </>
      ),
    });
  }

  out.push({
    key: 'outro', bg: '#44505c', ink: '#f3f0ea',
    node: (
      <>
        <p className="s-eyebrow">{s.year} 책말 결산</p>
        <ul className="s-sum">
          <li><b>{s.count}</b> 권</li>
          {s.pages > 0 && <li><b>{s.pages.toLocaleString()}</b> 쪽</li>}
          {s.time.minutes >= 10 && <li><b>{fmtMin(s.time.minutes)}</b> 동안 읽음</li>}
          {s.kdc[0] && <li><b>{s.kdc[0].name}</b> 분야</li>}
          {s.quoteCount > 0 && <li><b>{s.quoteCount}</b> 개의 수집한 문장</li>}
        </ul>
        <div className="s-actions">
          <button className="s-btn" onClick={copy}>{copied ? '복사했어요' : '요약 문구 복사'}</button>
          <button className="s-btn ghost" onClick={close}>닫기</button>
        </div>
      </>
    ),
  });

  return out;
}

function Story({ stats, social, onClose }: { stats: YearStats; social?: SocialStats | null; onClose: () => void }) {
  useBack(true, onClose);
  const [i, setI] = useState(0);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const text =
      `${stats.year}년 책말 결산 📚 ${stats.count}권` +
      (stats.pages > 0 ? `, ${stats.pages.toLocaleString()}쪽` : '') +
      (stats.kdc[0] ? ` · 가장 많이 읽은 분야는 ${stats.kdc[0].name}` : '') +
      ' #읽은책장';
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt('아래 문구를 복사해 주세요', text);
    }
  };

  const list = useMemo(() => slides(stats, social, copy, copied, onClose), [stats, social, copied, onClose]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = list.length;
  const go = (d: number) => setI((v) => Math.min(n - 1, Math.max(0, v + d)));

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setI((v) => Math.min(n - 1, v + 1));
      } else if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1));
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [n, onClose]);

  const s = list[i];
  return (
    <div className="story" style={{ background: s.bg, color: s.ink }} role="dialog" aria-label={`${stats.year} 책말 결산`}>
      <div className="s-progress">
        {list.map((x, k) => <i key={x.key} className={k <= i ? 'on' : ''} />)}
      </div>
      <button className="s-close" onClick={onClose} aria-label="닫기">×</button>
      <button className="s-zone left" onClick={() => go(-1)} aria-label="이전" tabIndex={-1} />
      <button className="s-zone right" onClick={() => go(1)} aria-label="다음" tabIndex={-1} />
      <div className="s-content" key={s.key}>{s.node}</div>
      <p className="s-hint">{i + 1} / {n} · 화면을 눌러 넘겨요<span className="s-keys"> (← → 키도 돼요)</span></p>
    </div>
  );
}

export default function Wrapped({ items, sessions, social }: Props) {
  const years = useMemo(() => yearsWithBooks(items), [items]);
  const [year, setYear] = useState<number | null>(null);
  const stats = useMemo(() => (year ? buildStats(items, year, sessions) : null), [items, sessions, year]);

  if (years.length === 0) {
    return (
      <div className="empty">
        <p>아직 결산할 기록이 없어요.</p>
        <p className="muted">책을 다 읽고 종료일을 기록하면, 그해의 책말 결산을 볼 수 있어요.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="exh">한 해의 독서를 돌아보세요.</h2>
      <div className="wlist">
        {years.map((y) => {
          const t = buildStats(items, y);
          return (
            <button key={y} className="wcard" onClick={() => setYear(y)}>
              <span className="wy">{y}</span>
              <span className="wt">{t.count}권{t.pages > 0 && ` · ${t.pages.toLocaleString()}쪽`}</span>
              <span className="wgo">{y === thisYear ? '지금까지 보기 →' : '결산 보기 →'}</span>
            </button>
          );
        })}
      </div>
      {stats && <Story stats={stats} social={social} onClose={() => setYear(null)} />}
    </div>
  );
}
