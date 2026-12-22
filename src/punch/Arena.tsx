import type { CSSProperties, ReactNode } from "react";
import type { BasePlayer } from "@/games/net";
import { Island } from "./Island";
import { Fighter, Glove } from "./Fighter";
import { COLORS } from "./palette";
import { DURATION, HZ, RADIUS, type Battle, type Body } from "./model";
import { HOP_TIME, REACH, STUN_TIME, WINDUP } from "./sim";

function Fist({ b, seat, age }: { b: Body; seat: number; age: number }) {
  // Snap out just before contact and let the spring pull the glove back.
  const extension = age <= WINDUP
    ? Math.max(0, (age - WINDUP + 6) / 6) ** 2
    : Math.max(0, 1 - (age - WINDUP) / 12);
  const distance = (45 + (REACH - 60) * extension) * Math.hypot(b.ax, b.ay * .76);
  const angle = Math.atan2(b.ay * .76, b.ax) * 180 / Math.PI;
  return <svg className="pp-arm" aria-hidden viewBox="-230 -230 460 460">
    <g transform={`rotate(${angle})`} strokeLinecap="round">
      {age < WINDUP - 3 && <path d={`M55 0H${REACH}`} stroke="white" strokeDasharray="2 15" strokeWidth={7}/>}
      {extension > 0 && <>
        <path d={`M44 0H${distance}`} stroke="#161743" strokeWidth={23}/>
        <path d={`M44 0H${distance}`} stroke="#98bcee" strokeWidth={16} strokeDasharray="2 13"/>
        <g transform={`translate(${distance - 49} -38) scale(.96)`}>
          <svg width="100" height="80"><Glove seat={seat}/></svg>
        </g>
      </>}
    </g>
  </svg>;
}

function Pawn({ t, b, seat, name, mine, win, radius }: {
  t: number; b: Body; seat: number; name: string; mine: boolean; win: boolean; radius: number;
}) {
  const hit = t - b.hitAt;
  const swing = t - b.swingAt;
  const hop = (t - b.hopAt) / HOP_TIME;
  const out = b.outAt !== null;
  const hurt = hit < STUN_TIME;
  const striking = swing < WINDUP + 12 && !(b.hitAt >= b.swingAt && b.hitAt < b.swingAt + WINDUP);
  const mood = out ? "out" : win ? "win" : hurt ? "hurt" : hop < 1 ? "guard"
    : striking ? (swing < WINDUP - 3 ? "ready" : "strike") : "idle";
  const speed = Math.hypot(b.vx, b.vy);
  const lift = hop < 1 ? Math.sin(Math.PI * hop) * 58
    : hurt ? Math.sin(hit / STUN_TIME * Math.PI) * 19 : Math.abs(Math.sin(t / 5)) * Math.min(speed, 5) * 1.5;
  const danger = Math.hypot(b.x, b.y) > radius - 58;
  const style = {
    "--team": COLORS[seat], left: (50 + b.x / 10) + "%", top: (50 + b.y * .76 / 7.4) + "%",
    zIndex: 1000 + Math.round(b.y) + (hop < 1 ? 900 : 0),
  } as CSSProperties;
  const angle = Math.atan2(b.fy * .76, b.fx);
  return <div className={`pp-actor ${mine ? "pp-me" : ""} ${out ? "pp-dunk" : ""}`} style={style}>
    {!out && <>
      <i className={`pp-shadow ${danger ? "pp-danger" : ""}`}/>
      {mine && !hurt && !win && <i className="pp-facing" style={{transform: `rotate(${angle}rad)`}}/>}
    </>}
    <div className="pp-sprite" style={{ transform: `translate(-50%, ${-65 - lift / 1.15}%) rotate(${b.vx * .9}deg)` }}>
      <Fighter seat={seat} mood={mood}/>
    </div>
    {!out && <span className="pp-tag">{mine ? "YOU" : name}</span>}
    {!out && striking && !win && <Fist b={b} seat={seat} age={swing}/>}
    {!out && hit < 20 && <span className="pp-impact" key={b.hitAt} aria-hidden>POW!</span>}
    {out && <><span className="pp-wave"/><span className="pp-impact">OUT!</span></>}
  </div>;
}

export function Arena({ battle, players, me, guest, children }: {
  battle: Battle; players: BasePlayer[]; me: number; guest: boolean; children?: ReactNode;
}) {
  const { t, radius, bodies, winners } = battle;
  const countdown = t <= 0 ? Math.max(1, Math.ceil(-t / HZ)) : t < 35 ? "GO!" : null;
  const shrinking = radius < RADIUS;
  const seconds = Math.ceil((DURATION - Math.max(0,t)) / HZ);
  return <div className={`pp-arena ${guest ? "pp-guest" : ""}`} aria-label="Boxing ring">
    <Island radius={radius}/>
    {bodies.map((b, i) => <Pawn key={players[i].id} b={b} t={t} seat={i} radius={radius}
      win={!!winners?.includes(i)} mine={i === me} name={players[i].name}/>)}
    <div className={`pp-timer ${shrinking ? "pp-red" : ""}`}>
      <time aria-label={`${seconds} seconds remaining`}>{seconds}</time>
      {shrinking && !winners && <b>Shrinking!</b>}
    </div>
    {countdown !== null && <div className="pp-count" key={countdown}>{countdown}</div>}
    {children}
  </div>;
}
