// UI for table talk and sound: the chat drawer, the volume panel and the clap rain.
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { MessageCircle, Music, Send, Volume2, VolumeX, X } from "lucide-react";
import { CHAT_MAX, ChatMsg, Cheer, Social } from "./social";
import { playApplause, playSfx, setVolume, useVolumes } from "./audio";

// ------------------------------------------------------------------ sound

/** A speaker button that opens two sliders: music and effects. */
export function SoundControl({ music = true }: { music?: boolean }) {
  const v = useVolumes();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  const silent = v.sfx === 0 && (!music || v.music === 0);
  const slider = (kind: "music" | "sfx", label: string, icon: JSX.Element) => (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs text-[#cfe0c4]">
        <span className="flex items-center gap-1.5">
          {icon} {label}
        </span>
        <span className="font-mono text-[#f5d37a]">{Math.round(v[kind] * 100)}%</span>
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(v[kind] * 100)}
        onChange={(e) => setVolume(kind, Number(e.target.value) / 100)}
        onPointerUp={() => kind === "sfx" && playSfx("card")}
        className="frog-range w-full"
        aria-label={`${label} volume`}
      />
    </label>
  );
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/30 text-[#f5d37a] transition hover:bg-black/50"
        aria-label="Sound settings"
        aria-expanded={open}
      >
        {silent ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-40 w-56 space-y-3 rounded-2xl border border-[#f5d37a]/25 bg-[#071815]/95 p-4 shadow-2xl backdrop-blur">
          {music && slider("music", "Music", <Music size={13} />)}
          {slider("sfx", "Effects", <Volume2 size={13} />)}
          {music && <p className="text-[10px] leading-snug text-[#8fae95]">Now playing: “Lily Pad Lounge”</p>}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ chat

const QUICK = ["gg 🐸", "nice!", "oof 😅", "hurry up ⏰", "🙈", "👑"];

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** A floating chat button with an unread badge; opens a drawer with the messages. */
export function ChatPanel({
  social,
  me,
  send,
}: {
  social: Social | undefined;
  me: string;
  send: (text: string) => void;
}) {
  const chat: ChatMsg[] = useMemo(() => social?.chat ?? [], [social?.chat]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [seen, setSeen] = useState(() => chat[chat.length - 1]?.id ?? 0);
  const [peek, setPeek] = useState<ChatMsg | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const lastId = chat[chat.length - 1]?.id ?? 0;
  const unread = open ? 0 : chat.filter((m) => m.id > seen && m.by !== me).length;

  // New message from someone else: a soft pop, and a little bubble when the drawer is shut.
  const prevLast = useRef(lastId);
  useEffect(() => {
    if (lastId <= prevLast.current) return;
    const fresh = chat.filter((m) => m.id > prevLast.current && m.by !== me);
    prevLast.current = lastId;
    if (!fresh.length) return;
    playSfx("chat");
    if (!open) setPeek(fresh[fresh.length - 1]);
  }, [lastId, chat, me, open]);

  // Guest snapshots recreate the chat array. Only a new preview resets its timer.
  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => setPeek(null), 3500);
    return () => clearTimeout(t);
  }, [peek]);

  useEffect(() => {
    if (open) {
      setPeek(null);
      setSeen(lastId);
      list.current?.scrollTo({ top: list.current.scrollHeight });
    }
  }, [open, lastId]);

  const submit = (e?: FormEvent, quick?: string) => {
    e?.preventDefault();
    const line = (quick ?? text).trim();
    if (!line) return;
    send(line);
    if (!quick) setText("");
  };

  return (
    <>
      {peek && !open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="frog-pop fixed bottom-20 right-4 z-40 max-w-[16rem] rounded-2xl rounded-br-sm border border-[#f5d37a]/30 bg-[#0b221e]/95 px-3 py-2 text-left text-sm shadow-xl"
        >
          <b className="text-[#f5d37a]">{peek.name}</b> <span className="text-[#e7efe0]">{peek.text}</span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-4 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full border border-[#f5d37a]/40 bg-[#0d2a24] text-[#f5d37a] shadow-[0_0_24px_rgba(245,211,122,0.25)] transition hover:scale-105"
        aria-label={open ? "Close chat" : `Open chat${unread ? `, ${unread} new` : ""}`}
      >
        {open ? <X size={22} /> : <MessageCircle size={24} />}
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 min-w-[22px] rounded-full bg-[#e2574c] px-1.5 text-center text-xs font-bold leading-[22px] text-white">
            {unread}
          </span>
        )}
      </button>
      {open && (
        <div className="frog-pop fixed bottom-20 right-4 z-40 flex h-[min(26rem,65vh)] w-[min(20rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#f5d37a]/25 bg-[#071815]/95 shadow-2xl backdrop-blur">
          <div className="border-b border-white/10 px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-[#f5d37a]">
            Table chat
          </div>
          <div ref={list} className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
            {chat.length === 0 && <p className="pt-6 text-center text-sm text-[#8fae95]">Say hi to the table 👋</p>}
            {chat.map((m) => {
              const mine = m.by === me;
              return (
                <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                  {!mine && <span className="mb-0.5 px-1 text-[10px] font-bold text-[#f5d37a]">{m.name}</span>}
                  <span
                    className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 text-sm ${
                      mine ? "rounded-br-sm bg-[#f5d37a] text-[#1b1604]" : "rounded-bl-sm bg-white/10 text-[#eef3e6]"
                    }`}
                    title={time(m.at)}
                  >
                    {m.text}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex gap-1 overflow-x-auto px-3 pb-2">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => submit(undefined, q)}
                className="shrink-0 rounded-full border border-white/15 px-2.5 py-1 text-xs text-[#cfe0c4] hover:border-[#f5d37a]/60"
              >
                {q}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2 border-t border-white/10 p-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={CHAT_MAX}
              placeholder="Message…"
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm outline-none focus:border-[#f5d37a]"
              aria-label="Chat message"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="rounded-xl bg-[#f5d37a] px-3 text-[#1b1604] disabled:opacity-40"
              aria-label="Send"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------------------ cheers

/**
 * Plays a round of applause for every new clap at the table and returns the
 * newest ones for the rain. Each person has one round at a time: clapping again
 * starts theirs over, and four people clapping make four rounds at once.
 */
export function useCheers(social: Social | undefined): Cheer[] {
  const cheers = useMemo(() => social?.cheers ?? [], [social?.cheers]);
  const last = cheers[cheers.length - 1]?.id ?? 0;
  const seen = useRef(last);
  const [fresh, setFresh] = useState<Cheer[]>([]);
  useEffect(() => {
    if (last <= seen.current) return;
    const added = cheers.filter((c) => c.id > seen.current);
    seen.current = last;
    added.forEach((c) => playApplause(c.by));
    setFresh((f) => [...f, ...added].slice(-24));
    const t = setTimeout(() => setFresh((f) => f.filter((c) => !added.includes(c))), 2200);
    return () => clearTimeout(t);
  }, [last, cheers]);
  return fresh;
}

/** Clapping hands floating up from the bottom of the screen, one per clap. */
export function CheerRain({ cheers }: { cheers: Cheer[] }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {cheers.map((c) => {
        const x = ((c.id * 37) % 80) + 10;
        return (
          <span key={c.id} className="frog-clap absolute bottom-0 flex flex-col items-center" style={{ left: `${x}%` }}>
            <span className="text-4xl">👏</span>
            <span className="rounded-full bg-black/50 px-2 text-[10px] font-bold text-[#f5d37a]">{c.name}</span>
          </span>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ confetti

const CONFETTI_COLORS = ["#f5d37a", "#9be86c", "#78e6dc", "#f39aa4", "#ffffff", "#b48cf2", "#ff8a4c"];

interface Piece {
  id: number;
  left: number;
  delay: number;
  dur: number;
  w: number;
  h: number;
  color: string;
  drift: number;
  spin: number;
  round: boolean;
}

const makePieces = (n: number, wave: number): Piece[] =>
  Array.from({ length: n }, (_, i) => ({
    id: wave * 1000 + i,
    left: Math.random() * 100,
    delay: Math.random() * 1.4,
    dur: 2.6 + Math.random() * 1.8,
    w: 6 + Math.random() * 6,
    h: 8 + Math.random() * 10,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    drift: (Math.random() - 0.5) * 160,
    spin: (Math.random() < 0.5 ? -1 : 1) * (300 + Math.random() * 500),
    round: Math.random() < 0.25,
  }));

/**
 * Confetti falling over the whole screen, for the winner. Each new `shot` value
 * (say, the winner's id) throws a fresh round; `shower` rounds go off a second apart.
 */
export function Confetti({ shot, shower = 3, pieces = 70 }: { shot: string | null; shower?: number; pieces?: number }) {
  const [live, setLive] = useState<Piece[]>([]);
  useEffect(() => {
    if (!shot) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let w = 0; w < shower; w++) {
      timers.push(setTimeout(() => setLive((p) => [...p, ...makePieces(pieces, w)].slice(-pieces * 2)), w * 1000));
    }
    timers.push(setTimeout(() => setLive([]), shower * 1000 + 5000));
    return () => {
      timers.forEach(clearTimeout);
      setLive([]);
    };
  }, [shot, shower, pieces]);
  if (!live.length) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 overflow-hidden">
      {live.map((p) => (
        <span
          key={p.id}
          className="frog-confetti absolute top-0"
          style={
            {
              left: `${p.left}%`,
              width: p.w,
              height: p.round ? p.w : p.h,
              background: p.color,
              borderRadius: p.round ? "50%" : 2,
              animationDelay: `${p.delay}s`,
              animationDuration: `${p.dur}s`,
              opacity: 0,
              animationFillMode: "both",
              "--drift": `${p.drift}px`,
              "--spin": `${p.spin}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
