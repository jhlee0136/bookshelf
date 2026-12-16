// 책장과 소품 서랍. 책장을 길게 누르거나 '소품' 버튼으로 서랍을 열어 놓고, 놓인 소품은 길게 눌러 끌어 옮긴다.
import { useEffect, useRef, useState } from 'react';
import type { Reading } from '../types';
import { usePlaces } from '../trinkets';
import { useEscape } from '../useEscape';
import Shelf from './Shelf';
import { TRINKETS, TrinketArt, TrinketDrawer, trinketWidth } from './Habit';
import type { Place } from '../trinkets';

interface Props {
  items: Reading[];
  total: number; // 목표를 채운 날
  who: string | null;
  onOpen: (id: string) => void;
  onAdd: () => void;
}

const HOLD = 300; // 손가락으로는 이만큼 누르고 있어야 끌린다. 바로 쓸면 화면이 스크롤된다

interface Gesture {
  day: number; // 끄는 소품. 0 이면 책장의 자리를 길게 누르는 중
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  on: boolean; // 끌기 시작함
  timer: number;
}

export default function TrinketShelf({ items, total, who, onOpen, onAdd }: Props) {
  const { places, place } = usePlaces(who);
  const [held, setHeld] = useState<number | null>(null); // 눌러서 고른 소품
  const [drag, setDrag] = useState<{ day: number; x: number; y: number } | null>(null);
  const [drawer, setDrawer] = useState<{ at: Place | null } | null>(null); // at: 길게 누른 자리
  const root = useRef<HTMLDivElement>(null);
  const g = useRef<Gesture | null>(null);
  const dragged = useRef(false); // 끌거나 길게 누른 뒤에 따라오는 click 은 무시
  const stop = useRef<() => void>(() => {});

  // 지워진 책에 놓았던 소품은 다시 소품 칸으로
  const ids = new Set(items.map((r) => r.id));
  const placed = Object.fromEntries(Object.entries(places).filter(([day, p]) => ids.has(p.anchor) && Number(day) <= total));
  const name = (day: number) => TRINKETS.find((t) => t.days === day)?.name ?? '소품';

  useEscape(held !== null ? () => setHeld(null) : undefined);

  // 끄는 동안에는 화면이 스크롤되지 않게 한다
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const block = (e: TouchEvent) => {
      if (g.current?.on) e.preventDefault();
    };
    el.addEventListener('touchmove', block, { passive: false });
    return () => {
      el.removeEventListener('touchmove', block);
      stop.current();
    };
  }, []);

  /** 화면의 그 자리가 책장의 어디인지 (어느 책의 앞/뒤) */
  const spotAt = (x: number, y: number): Place | null => {
    const at = document.elementFromPoint(x, y);
    if (!at?.closest('.shelves.decoable')) return null;
    let slot = at.closest<HTMLElement>('[data-book]');
    if (!slot) {
      // 선반의 빈 곳이면 가장 가까운 책 옆
      const slots = [...(at.closest('.shelfrow')?.querySelectorAll<HTMLElement>('[data-book]') ?? [])];
      const far = (s: HTMLElement) => {
        const r = s.getBoundingClientRect();
        return Math.abs(x - (r.left + r.width / 2));
      };
      slot = slots.sort((a, z) => far(a) - far(z))[0] ?? null;
    }
    if (!slot) return null;
    const spine = (slot.querySelector('.spine') ?? slot).getBoundingClientRect();
    return { anchor: slot.dataset.book!, before: x < spine.left + spine.width / 2 };
  };

  /** 손을 뗀 곳에 놓는다 */
  const drop = (day: number, x: number, y: number) => {
    if (document.elementFromPoint(x, y)?.closest('.trkbin')) return place(day, null);
    const spot = spotAt(x, y);
    if (spot) place(day, spot);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const at = e.target as HTMLElement;
    const t = at.closest<HTMLElement>('[data-trinket]');
    stop.current();
    dragged.current = false;
    if (e.button !== 0 || (!t && !at.closest('.shelves.decoable .shelfrow'))) return;
    const touch = e.pointerType !== 'mouse';
    const now: Gesture = { day: t ? Number(t.dataset.trinket) : 0, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, on: false, timer: 0 };
    g.current = now;
    let frame = 0;

    const begin = () => {
      now.on = true;
      dragged.current = true;
      setHeld(null);
      setDrag({ day: now.day, x: now.lastX, y: now.lastY });
      if (touch) navigator.vibrate?.(20);
      // 화면 끝으로 끌면 책장이 따라 올라가거나 내려간다
      const roll = () => {
        // 치우기 칸 위에 있을 때는 멈춘다
        const onBox = document.elementFromPoint(now.lastX, now.lastY)?.closest('.trkbin');
        if (!onBox && Math.abs(now.lastY - now.y) > 30) {
          if (now.lastY < 90) window.scrollBy(0, -9);
          else if (now.lastY > window.innerHeight - 110) window.scrollBy(0, 9);
        }
        frame = requestAnimationFrame(roll);
      };
      frame = requestAnimationFrame(roll);
    };
    const move = (ev: PointerEvent) => {
      now.lastX = ev.clientX;
      now.lastY = ev.clientY;
      const far = Math.hypot(ev.clientX - now.x, ev.clientY - now.y);
      if (now.on) setDrag({ day: now.day, x: ev.clientX, y: ev.clientY });
      else if ((touch || !now.day) && far > 10) end(); // 쓸어 넘긴 것은 스크롤
      else if (now.day && far > 5) begin();
    };
    const up = (ev: PointerEvent) => {
      if (now.on && ev.type === 'pointerup') drop(now.day, ev.clientX, ev.clientY);
      end();
    };
    const end = () => {
      window.clearTimeout(now.timer);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      g.current = null;
      setDrag(null);
    };
    stop.current = end;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    if (!now.day) {
      // 책장을 길게 누르면 그 자리에 놓을 서랍을 연다
      now.timer = window.setTimeout(() => {
        const spot = spotAt(now.lastX, now.lastY);
        end();
        if (!spot) return;
        dragged.current = true;
        navigator.vibrate?.(20);
        setHeld(null);
        setDrawer({ at: spot });
      }, HOLD + 150);
    } else if (touch) now.timer = window.setTimeout(begin, HOLD);
  };

  const onClickCapture = (e: React.MouseEvent) => {
    const at = e.target as HTMLElement;
    const t = at.closest<HTMLElement>('[data-trinket]');
    if (dragged.current) {
      dragged.current = false;
      e.preventDefault();
      return e.stopPropagation(); // 길게 눌렀던 책이 펼쳐지지 않게
    }
    if (t) {
      const day = Number(t.dataset.trinket);
      setHeld((h) => (h === day ? null : day));
      return;
    }
    // 소품을 고른 상태에서 책을 누르면 책을 펼치지 않고 그 옆에 놓는다
    const slot = at.closest<HTMLElement>('.shelves.decoable [data-book]');
    if (held === null || !slot) return;
    e.preventDefault();
    e.stopPropagation();
    const r = slot.getBoundingClientRect();
    place(held, { anchor: slot.dataset.book!, before: e.detail > 0 && e.clientX < r.left + r.width / 2 });
    setHeld(null);
  };

  const closeDrawer = () => {
    dragged.current = false;
    setDrawer(null);
  };
  const pick = (day: number) => {
    if (drawer?.at) place(day, drawer.at);
    else setHeld(day);
    closeDrawer();
  };

  return (
    <>
      <div
        ref={root}
        className={`deco ${drag ? 'dragging' : ''}`}
        onPointerDown={onPointerDown}
        onClickCapture={onClickCapture}
        onContextMenu={(e) => (e.target as HTMLElement).closest('[data-trinket], .shelves.decoable') && e.preventDefault()}
      >
        <Shelf
          items={items}
          onOpen={onOpen}
          onAdd={onAdd}
          places={placed}
          held={drag?.day ?? held}
          tool={<div className="trktool"><button type="button" className="ghost sm" onClick={() => { setHeld(null); setDrawer({ at: null }); }}>소품 서랍</button></div>}
        />
      </div>
      {drawer && <TrinketDrawer total={total} placed={placed} here={!!drawer.at} onPick={pick} onClose={closeDrawer} />}
      {held !== null && (
        <div className="heldbar" role="status">
          <span>‘{name(held)}’ {placed[held] ? '옮길' : '놓을'} 자리의 책을 눌러 주세요.</span>
          {placed[held] && <button type="button" className="ghost sm" onClick={() => { place(held, null); setHeld(null); }}>치우기</button>}
          <button type="button" className="ghost sm" onClick={() => setHeld(null)}>취소</button>
        </div>
      )}
      {drag && <div className="trkbin">여기에 놓으면 치워져요</div>}
      {drag && (
        <div className="trkghost" style={{ width: trinketWidth(drag.day), transform: `translate(calc(${drag.x}px - 50%), calc(${drag.y}px - 90%))` }} aria-hidden="true">
          <TrinketArt day={drag.day} />
        </div>
      )}
    </>
  );
}
