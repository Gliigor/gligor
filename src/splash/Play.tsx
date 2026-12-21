import { useEffect, useState } from "react";
import { ChevronRight, Flag, Lock, Zap, Crosshair } from "lucide-react";
import { playSfx } from "@/games/audio";
import { useStageVisible } from "@/games/stageContext";
import { CALL_BONUS, GOLD_BONUS, type Action, padLetter, type GameState, type Player, type Power } from "./types";
import { Fly, Frog } from "./Art";

const powers = [
  { id: "double", title: "Double", tip: "2× flies if alone", Icon: Zap },
  { id: "pounce", title: "Pounce", tip: "Steal a shared pad", Icon: Crosshair },
] as const;

export function Clock({ remaining }: { remaining: number }) {
  // Each snapshot carries the time left on the host, not its wall clock.
  const [seconds, setSeconds] = useState(Math.ceil(remaining / 1000));
  useEffect(() => {
    const end = Date.now() + remaining;
    const tick = () => setSeconds(t => Math.min(t, Math.max(0, Math.ceil((end - Date.now()) / 1000))));
    tick();
    const timer = window.setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [remaining]);
  return <time className={seconds <= 5 ? "sp-urgent" : ""}>{seconds}s</time>;
}

interface Props {
  v: GameState;
  me: Player;
  pad: number | null;
  choose: (pad: number) => void;
  act: (action: Action) => void;
}

export function Play({ v, me, pad, choose, act }: Props) {
  const [power, setPower] = useState<Power | null>(null);
  const visible = useStageVisible();
  const { token } = v;
  useEffect(() => {
    if (!visible || me.ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable], dialog")) return;
      const index = "abcdefghi".indexOf(e.key.toLowerCase());
      if (index >= 0 && index < v.pads.length) choose(index);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, me.ready, v.pads.length, choose]);

  if (me.pick) {
    const waiting = v.players.filter(p => !p.ready && !p.bot);
    return (
      <div className="sp-wait" role="status">
        <Lock size={24} />
        <h2>Locked on {padLetter(me.pick.pad)}</h2>
        <p>{me.pick.power === "pounce" ? "Pounce ready. " : me.pick.power === "double" ? "Double ready. " : ""}
          Waiting for {waiting.map(p => p.name).join(", ") || "the pond"}…</p>
      </div>
    );
  }
  const stake = pad === null ? 0 : v.pads[pad] * (power === "double" ? 2 : 1)
    + (v.golden === pad ? GOLD_BONUS : 0) + (me.claim === pad ? CALL_BONUS : 0);
  const signals = v.players.filter(p => p.claim !== null && p.id !== me.id);
  const contested = signals.filter(p => p.claim === pad);
  const title = pad === null ? "Pick a lily pad" : me.claim !== null && me.claim !== pad
    ? `Bluff! Aiming for ${padLetter(pad)}` : `Jump to ${padLetter(pad)}`;
  const hint = pad === null ? "Land alone to eat the flies. A collision pays nothing."
    : power === "pounce" ? "Win a collision unless another frog also pounces."
    : power === "double" ? "Double the flies if alone. Bonuses stay the same."
    : contested.length ? `${contested.length === 1 ? contested[0].name + " called" : contested.length + " frogs called"} ${padLetter(pad)}. Bluff or real?`
    : v.golden === pad ? "Catch the dragonfly for 3 extra flies." : "You can still switch pads before you jump.";

  return (
    <>
      <div className="sp-message" role="status"><h2>{title}</h2><p>{hint}</p></div>
      <div className="sp-powers">
        {powers.map(({ id, title, tip, Icon }) => {
          const spent = !me.powers.includes(id);
          return <button key={id} type="button" disabled={spent} aria-pressed={id === power} className={`sp-${id}`}
            onClick={() => { playSfx("pick"); setPower(id === power ? null : id); }}>
            <Icon size={21}/><b>{title}</b>
            <small>{spent ? "Used" : tip}</small>
          </button>;
        })}
      </div>
      <div className="sp-call">
        <button type="button" disabled={pad === null || me.claim !== null}
          onClick={() => {
            if (pad === null) return;
            playSfx("tock");
            act({ type: "claim", token, pad });
          }}>
          <Flag size={16}/>
          {me.claim !== null ? `Called ${padLetter(me.claim)}` : pad !== null ? `Call ${padLetter(pad)}` : "Call a pad"}
        </button>
        <span>{me.claim === null ? "Show your choice for +2 if you win, or switch to bluff."
          : "Everyone saw your call. Win there for +2 or switch pads."}</span>
      </div>
      <button className="sp-action" type="button" disabled={pad === null}
        onClick={() => pad !== null && act({ type: "lock", token, pad, power })}>
        {pad === null ? "Choose a pad" : <>Lock jump <b>+{stake} <Fly /></b><ChevronRight size={20}/></>}
      </button>
      <div className="sp-signals">
        {signals.length ? <>
          <span>Public calls</span>
          {signals.map(p => <span key={p.id} title={p.name}><Frog seat={v.players.indexOf(p)} />{padLetter(p.claim!)}</span>)}
        </> : <span>One Double and one Pounce per game</span>}
      </div>
    </>
  );
}
