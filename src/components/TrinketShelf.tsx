// 책장과 소품 칸. 소품을 끌어다 책 사이에 놓거나, 소품을 누른 뒤 책을 눌러 놓는다.
import { useEffect, useRef, useState } from 'react';
import type { Reading } from '../types';
import { usePlaces } from '../trinkets';
import { useEscape } from '../useEscape';
import Shelf from './Shelf';
import { TRINKETS, Trinkets, TrinketArt, trinketWidth } from './Habit';

interface Props {
  items: Reading[];
  total: number; // 목표를 채운 날
  who: string | null;
  onOpen: (id: string) => void;
  onAdd: () => void;
}

const HOLD = 300; // 손가락으로는 이만큼 누르고 있어야 끌린다. 바로 쓸면 화면이 스크롤된다

interface Gesture {
  day: number;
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
  const root = useRef<HTMLDivElement>(null);
  const g = useRef<Gesture | null>(null);
  const dragged = useRef(false); // 끌고 난 뒤에 따라오는 click 은 무시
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

  /** 손을 뗀 곳에 놓는다 */
  const drop = (day: number, x: number, y: number) => {
    const at = document.elementFromPoint(x, y);
    if (!at) return;
    if (at.closest('.trinkets')) return place(day, null);
    if (!at.closest('.shelves.decoable')) return;
    let slot = at.closest<HTMLElement>('[data-book]');
    if (!slot) {
      // 선반의 빈 곳에 놓으면 가장 가까운 책 옆에
      const slots = [...(at.closest('.shelfrow')?.querySelectorAll<HTMLElement>('[data-book]') ?? [])];
      const far = (s: HTMLElement) => {
        const r = s.getBoundingClientRect();
        return Math.abs(x - (r.left + r.width / 2));
      };
      slot = slots.sort((a, z) => far(a) - far(z))[0] ?? null;
    }
    if (!slot) return;
    const spine = (slot.querySelector('.spine') ?? slot).getBoundingClientRect();
    place(day, { anchor: slot.dataset.book!, before: x < spine.left + spine.width / 2 });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-trinket]');
    if (!t || e.button !== 0) return;
    stop.current();
    dragged.current = false;
    const touch = e.pointerType !== 'mouse';
    const now: Gesture = { day: Number(t.dataset.trinket), x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, on: false, timer: 0 };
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
        // 소품 칸 위에 있을 때는 멈춘다. 칸이 손가락 밑에서 밀려나면 놓을 수가 없다
        const onBox = document.elementFromPoint(now.lastX, now.lastY)?.closest('.trinkets');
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
      else if (touch && far > 10) end(); // 쓸어 넘긴 것은 스크롤
      else if (!touch && far > 5) begin();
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
    if (touch) now.timer = window.setTimeout(begin, HOLD);
  };

  const onClickCapture = (e: React.MouseEvent) => {
    const at = e.target as HTMLElement;
    const t = at.closest<HTMLElement>('[data-trinket]');
    if (dragged.current) {
      dragged.current = false;
      if (t) return e.stopPropagation();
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

  return (
    <div ref={root} className={`deco ${drag ? 'dragging' : ''}`} onPointerDown={onPointerDown} onClickCapture={onClickCapture} onContextMenu={(e) => (e.target as HTMLElement).closest('[data-trinket]') && e.preventDefault()}>
      <Shelf items={items} onOpen={onOpen} onAdd={onAdd} places={placed} held={drag?.day ?? held} />
      <Trinkets total={total} placed={placed} held={held} />
      {held !== null && (
        <div className="heldbar" role="status">
          <span>‘{name(held)}’ 놓을 자리의 책을 눌러 주세요.</span>
          {placed[held] && <button type="button" className="ghost sm" onClick={() => { place(held, null); setHeld(null); }}>치우기</button>}
          <button type="button" className="ghost sm" onClick={() => setHeld(null)}>취소</button>
        </div>
      )}
      {drag && (
        <div className="trkghost" style={{ width: trinketWidth(drag.day), transform: `translate(calc(${drag.x}px - 50%), calc(${drag.y}px - 90%))` }} aria-hidden="true">
          <TrinketArt day={drag.day} />
        </div>
      )}
    </div>
  );
}
