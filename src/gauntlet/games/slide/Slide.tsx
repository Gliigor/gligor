import { useEffect, useMemo, useRef, useState } from "react";
import type { GameProps } from "../../contract";
import { useCompleteOnce, useGameKeys } from "../../kit";
import { GOAL, makePuzzle, move } from "./logic";
import { landscape } from "./landscape";
import "./slide.css";

const offsets: Record<string, number> = { ArrowUp: 3, ArrowDown: -3, ArrowLeft: 1, ArrowRight: -1 };

export default function Slide({ seed, onComplete, onProgress, reducedMotion }: GameProps) {
  const [board, setBoard] = useState(() => makePuzzle(seed).board);
  const [moves, setMoves] = useState(0);
  const image = useMemo(() => landscape(seed), [seed]);
  const start = useRef<{ x: number; y: number; index: number; id: number } | null>(null);
  const handledPointer = useRef(false);
  const boardEl = useRef<HTMLDivElement>(null);
  const focusAfter = useRef(-1);
  const complete = useCompleteOnce(onComplete);
  const gap = board.indexOf("0");
  const won = board === GOAL;

  useEffect(() => {
    if (focusAfter.current < 0) return;
    const el = boardEl.current?.children[focusAfter.current] as HTMLElement | undefined;
    focusAfter.current = -1;
    el?.focus();
  }, [board]);

  function slide(index: number, viaKeyboard = false) {
    const next = move(board, index);
    if (won || next === board) return;
    if (viaKeyboard) focusAfter.current = gap;
    setBoard(next);
    setMoves(moves + 1);
    onProgress?.([...next].filter((v, i) => v !== "0" && v === GOAL[i]).length / 8);
    if (next === GOAL) complete({ success: true }, reducedMotion ? 150 : 650);
  }

  useGameKeys(e => {
    if (!(e.key in offsets)) return;
    slide(gap + offsets[e.key], true);
    return true;
  }, !won);

  return <div className="gx-slide-wrap">
    <div className="gx-slide-caption">
      <span className="gx-eyebrow">Alpine lake</span>
      <span role="status">{won ? "Lake restored!" : `${moves} ${moves === 1 ? "move" : "moves"}`}</span>
    </div>
    <div className="gx-slide-board" ref={boardEl} role="group" aria-label="Sliding tiles" data-motion={reducedMotion ? "reduce" : "ok"}>
      {[...board].map((v, i) => {
        if (v === "0") return <div key={v} className="gx-slide-gap" aria-label="Empty space" />;
        const home = Number(v) - 1;
        return <button key={v} type="button" className="gx-slide-tile"
          aria-label={`Tile ${v}, row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}`}
          aria-disabled={won || move(board, i) === board}
          style={{ backgroundImage: image, backgroundPosition: `${home % 3 * 50}% ${Math.floor(home / 3) * 50}%` }}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            handledPointer.current = false;
            start.current = { x: e.clientX, y: e.clientY, index: i, id: e.pointerId };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => { start.current = null; }}
          onPointerUp={e => {
            const from = start.current;
            if (!from || from.id !== e.pointerId) return;
            start.current = null;
            const dx = e.clientX - from.x, dy = e.clientY - from.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) {
              if (e.pointerType === "touch") {
                handledPointer.current = true;
                slide(from.index);
              }
              return;
            }
            handledPointer.current = true;
            const delta = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 3 * Math.sign(dy);
            if (from.index + delta === gap) slide(from.index);
          }}
          onClick={e => { if (!handledPointer.current || e.detail === 0) slide(i); }}>
          <span>{v}</span>
        </button>;
      })}
    </div>
    <p className="gx-slide-help">Tap a tile, swipe it, or use the arrows to slide it.</p>
  </div>;
}
