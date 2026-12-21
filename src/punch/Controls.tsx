import { useRef, type PointerEvent } from "react";
import { ArrowBigUpDash, Move } from "lucide-react";
import { Glove } from "./Fighter";
import type { Pad } from "./useFight";
import { HOP_COOLDOWN, PUNCH_COOLDOWN } from "./sim";
import type { Battle } from "./model";

function Stick({ pad }: { pad: Pad }) {
  const pointer = useRef<number | null>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left - box.width / 2) / (box.width * .32);
    const y = (e.clientY - box.top - box.height / 2) / (box.height * .32);
    const len = Math.max(1, Math.hypot(x,y));
    pad.current.stick = Math.hypot(x,y) < .1 ? { x: 0, y: 0 } : { x: x / len, y: y / len };
    e.currentTarget.style.setProperty("--x", 32 * x / len + "%");
    e.currentTarget.style.setProperty("--y", 32 * y / len + "%");
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    pad.current.stick = { x: 0, y: 0 };
    e.currentTarget.style.removeProperty("--x");
    e.currentTarget.style.removeProperty("--y");
  };
  return <div className="pp-stick" aria-label="Move with the stick or arrow keys" role="group"
    onPointerDown={e => {
      if (pointer.current !== null || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pointer.current = e.pointerId;
      move(e);
    }} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <span><Move aria-hidden/></span>
  </div>;
}

export function Controls({ pad, battle, me }: { pad: Pad; battle: Battle; me: number }) {
  const b = battle.bodies[me];
  const release = () => { pad.current.punch = false; };
  return <div className="pp-controls" onContextMenu={e => e.preventDefault()}>
    <Stick pad={pad}/>
    <button className="pp-hop" type="button" aria-label="Hop" aria-keyshortcuts="Shift"
      onPointerDown={e => { if (!e.button) pad.current.hop = true; }}
      onClick={e => { if (e.detail === 0) pad.current.hop = true; }}>
      <ArrowBigUpDash size={31} strokeWidth={2.8}/><b>Hop</b>
      <i style={{ transform: `scaleX(${Math.min((battle.t - b.hopAt) / HOP_COOLDOWN,1)})` }}/>
    </button>
    <button className="pp-punch" type="button" aria-label="Punch" aria-keyshortcuts="Space"
      onPointerDown={e => {
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pad.current.tap = pad.current.punch = true;
      }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onClick={e => { if (e.detail === 0) pad.current.tap = true; }}>
      <Glove seat={me}/><b>Punch</b>
      <i style={{ transform: `scaleX(${Math.min((battle.t - b.swingAt) / PUNCH_COOLDOWN,1)})` }}/>
    </button>
  </div>;
}
