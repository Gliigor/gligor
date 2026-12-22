import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/games/audio";
import type { Controller } from "@/games/net";
import { useStageVisible } from "@/games/stageContext";
import { IDLE, type Game, type Action } from "./def";
import { HZ, type Battle, type Input } from "./model";

export type Room = Controller<Game, Action>;

const keys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD",
  "Space", "ShiftLeft", "ShiftRight"];

function fresh() {
  return { keys: new Set<string>(), stick: { x: 0, y: 0 }, punch: false, tap: false, hop: false };
}

type Controls = ReturnType<typeof fresh>;
export type Pad = { current: Controls };

function sample(c: Controls): Input {
  const held = (...codes: string[]) => Number(codes.some(code => c.keys.has(code)));
  const input = {
    x: c.stick.x || held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft"),
    y: c.stick.y || held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp"),
    punch: c.tap || c.punch || c.keys.has("Space"),
    hop: c.hop,
  };
  c.tap = c.hop = false;
  return input;
}

export function useFight(c: Room, game: Game) {
  const visible = useStageVisible();
  const solo = !c.code && c.isHost;
  const pad = useRef(fresh());
  const [paused, setPaused] = useState(false);
  const { phase, token } = game;
  const fighting = phase === "fight";
  const playing = fighting && !paused && (visible || !solo);
  const act = c.act;
  const connected = c.status === "open";
  const me = game.players.findIndex(p => p.id === c.me);
  const out = game.battle?.bodies[me]?.outAt != null;

  useEffect(() => {
    const clear = () => { pad.current = fresh(); };
    const leave = () => {
      clear();
      if (solo && fighting) setPaused(true);
    };
    const onVisibility = () => { if (document.hidden) leave(); };
    if (!visible) {
      leave();
      return;
    }
    if (!fighting) return;
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      const down = e.type === "keydown";
      if (solo && (e.code === "KeyP" || e.code === "Escape") && down && !e.repeat) {
        setPaused(p => !p);
        return;
      }
      if (!keys.includes(e.code) || paused || out) return;
      if (e.target instanceof HTMLElement && e.target.closest("input,textarea,select,dialog,[contenteditable]")) return;
      e.preventDefault();
      const ctl = pad.current;
      if (!down) return void ctl.keys.delete(e.code);
      if (e.repeat) return;
      if (e.code === "Space") ctl.tap = true;
      if (e.code.startsWith("Shift")) ctl.hop = true;
      ctl.keys.add(e.code);
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", leave);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clear();
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", leave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [visible, paused, solo, fighting, out]);

  useEffect(() => {
    if (!playing || (!c.isHost && !connected)) return;
    let last = performance.now();
    let credit = 0;
    let lastSent = 0;
    let previous = IDLE;
    let frame = 0;
    const run = (now: number) => {
      const dt = Math.max(0, now - last);
      last = now;
      if (c.isHost) {
        // Never advance a whole background tab's worth of physics in one paint.
        credit = Math.min(8, credit + dt * HZ / 1000);
        const steps = Math.floor(credit);
        if (steps > 0) {
          credit -= steps;
          act({ type: "tick", token, steps, input: sample(pad.current) });
        }
      } else if (!out) {
        const input = sample(pad.current);
        const age = now - lastSent;
        const moving = !!(input.x || input.y);
        const changed = previous.x !== input.x || previous.y !== input.y;
        const pressed = input.punch && !previous.punch;
        // Prompt button presses and releases, periodic refresh for held movement.
        if (pressed || input.hop || (changed && (!moving || age >= 45)) ||
            (age >= 90 && (moving || input.punch || previous.punch))) {
          act({ type: "input", token, input });
          lastSent = now;
          previous = input;
        }
      }
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
  }, [act, playing, c.isHost, connected, out, token]);

  return { pad, paused, setPaused, solo, out, me };
}

// Snapshots may skip ticks. Play each event once on every screen, even on a trade.
export function useFightAudio(battle: Battle) {
  const visible = useStageVisible();
  const last = useRef(battle.t);
  useEffect(() => {
    const { t, bodies } = battle;
    const before = last.current;
    last.current = t;
    if (!visible || before >= t) return;
    if (t < 0 && Math.ceil(-before / HZ) !== Math.ceil(-t / HZ)) playSfx("tock");
    if (t >= 0 && before < 0) playSfx("punchBell");
    if (bodies.some(b => b.hopAt > before)) playSfx("punchBlock");
    if (bodies.some(b => b.swingAt > before)) playSfx("punchWind");
    if (bodies.some(b => b.hitAt > before)) playSfx("punchHit");
    if (bodies.some(b => b.outAt !== null && b.outAt > before)) playSfx("punchOut");
  }, [battle, visible]);
}
