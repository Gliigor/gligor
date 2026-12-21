import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CircleHelp, Minus, Plus, Users, X } from "lucide-react";
import { GamePage, Rules, type GameMeta } from "@/games/shell";
import { ChatPanel, CheerRain, Confetti, SoundControl } from "@/games/TableTalk";
import { useCheers } from "@/games/useCheers";
import { playSfx, unlockAudio, useMusic } from "@/games/audio";
import { useStageVisible } from "@/games/stageContext";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import type { Controller } from "@/games/net";
import type { SocialAction, WithSocial } from "@/games/social";
import { splash } from "@/splash/def";
import { Dragonfly, Frog, Lily, Shore } from "@/splash/Art";
import { Clock, Play } from "@/splash/Play";
import { Pond } from "@/splash/Pond";
import { Result } from "@/splash/Result";
import { JUMPS, MAX_PLAYERS, type Action, type GameState } from "@/splash/types";
import "@/splash/splash.css";

type View = WithSocial<GameState>;
type Control = Controller<View, Action | SocialAction>;

const tips = (
  <>
    <li><b>Pick in secret.</b> Everyone jumps together. Land alone to eat the flies. Most flies after seven jumps wins.</li>
    <li><b>Collide</b> and nobody eats. That pad grows by two. Empty pads gain one fly, up to eight. A winning pad resets to one.</li>
    <li><b>Call a pad</b> to put your frog on it in public. Win there for +2, or switch to another pad to bluff. Other frogs can bluff too.</li>
    <li><b>Double</b> the flies on a solo landing. <b>Pounce</b> to win a contested pad. Two or more pounces cancel out. Each power works once per game, even if you miss.</li>
    <li><b>Golden dragonfly</b> adds +3 to the winning frog on its pad on jumps 3, 5 and 7. Bonuses are added after doubling.</li>
    <li><b>With friends</b> you have 25 seconds. If time runs out, jump to your call or a random pad without spending a power.</li>
  </>
);

const meta: GameMeta = {
  name: "Pepe Splash",
  path: "/splash",
  tagline: "Call a pad, fool your friends and eat the most flies in seven jumps.",
  background: "radial-gradient(ellipse at 50% 35%, #0b5051, #072e38 62%, #061f2a)",
  rules: <Rules>{tips}</Rules>,
  wide: true,
  logo: <span className="sp-logo"><Frog seat={0}/></span>,
  toolbar: <SoundControl />,
};

function Setup({ c }: { c: Control }) {
  const [bots, setBots] = useState(3);
  const start = () => {
    unlockAudio();
    for (let i = 0; i < bots; i++) c.addBot?.();
    c.act({type:"start"});
  };
  return <div className="sp-root sp-setup">
    <div className="sp-cover">
      <Shore />
      <div className="sp-hero">
        {[1,2,0].map((seat, i) => <span key={seat}><Lily index={i}/><Frog seat={seat}/></span>)}
        <Dragonfly />
      </div>
      <div className="sp-wordmark">Pepe <span>Splash</span></div>
      <p>Bluff your rivals. Steal a lily pad.<br/>Catch the most flies in seven jumps.</p>
      <div className="sp-bots">
        <button aria-label="Fewer bots" disabled={bots === 1} onClick={() => setBots(bots - 1)}><Minus size={20}/></button>
        <b aria-live="polite">You + {bots} {bots === 1 ? "bot" : "bots"}</b>
        <button aria-label="More bots" disabled={bots === MAX_PLAYERS - 1} onClick={() => setBots(bots + 1)}><Plus size={20}/></button>
      </div>
      <button type="button" className="sp-action" onClick={start}>Play now <ArrowRight size={21}/></button>
      <Link to="/play"><Users size={17}/> Play with friends</Link>
    </div>
    {meta.rules}
  </div>;
}

function Jump({ v, c }: { v: View; c: Control }) {
  const me = v.players.find(p => p.id === c.me)!;
  const help = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [watch, setWatch] = useState({ jump: v.jump, replay: 0 });
  const visible = useStageVisible();
  const reduced = useReducedMotion();
  const [finished, setFinished] = useState(-1);
  const played = useRef(-1);
  const round = v.history[watch.jump - 1];
  const over = v.phase === "over";
  const moving = !!round && !reduced && finished !== watch.replay;
  const landed = !!round && !moving;
  const won = v.winners.includes(c.me);
  const gain = round?.landings.find(r => r.id === c.me)?.gain;
  const humans = v.players.filter(p => !p.bot);

  // Use jump/replay identity, so refreshes and chat don't restart the flight.
  useEffect(() => {
    if (!visible || gain === undefined || played.current === watch.replay) return;
    if (reduced) {
      played.current = watch.replay;
      setFinished(watch.replay);
      return;
    }
    playSfx("leap");
    const touchdown = window.setTimeout(() => {
      played.current = watch.replay;
      playSfx("splash");
      setFinished(watch.replay);
    }, 700);
    const score = window.setTimeout(() => {
      if (over && !watch.replay) playSfx(won ? "win" : "applause");
      else if (gain) playSfx(gain >= 8 ? "brilliant" : "great");
    }, 950);
    return () => { window.clearTimeout(touchdown); window.clearTimeout(score); };
  }, [visible, reduced, gain, over, won, watch.replay]);

  useEffect(() => {
    if (!visible) help.current?.close();
  }, [visible]);

  const choose = (pad: number) => {
    playSfx("pick");
    setSelected(pad);
  };
  const advance = () => c.act({ type: over ? "rematch" : "next", token: v.token });

  return <div className={`sp-root sp-table ${c.code ? "sp-online" : ""}`}>
    <div className="sp-top">
      <div className="sp-meter">
        <b>{watch.replay ? "Replay" : "Jump"} {watch.jump} <span>/ {JUMPS}</span></b>
        <div aria-hidden>{Array.from({length:JUMPS}, (_, i) =>
          <i key={i} className={i + 1 === watch.jump ? "sp-now" : i < watch.jump ? "sp-done" : ""} />)}</div>
      </div>
      {v.remainingMs != null && <>
        <span className="sp-count">{humans.filter(p => p.ready).length}/{humans.length} ready</span>
        <Clock remaining={v.remainingMs}/>
      </>}
      <button aria-label="How to play" onClick={() => help.current?.showModal()}><CircleHelp size={19}/><span>How to play</span></button>
    </div>
    <Pond key={watch.replay} v={v} me={me.id} selected={me.pick?.pad ?? selected} choose={choose}
      round={round} moving={moving} landed={landed}/>
    <section className="sp-panel">
      {!round ? <Play v={v} me={me} pad={selected} choose={choose} act={c.act}/>
        : moving ? <div className="sp-wait"><h2>Here we go!</h2></div>
        : <Result v={v} me={me.id} round={round} advance={c.isHost ? advance : undefined}
          clap={c.code ? () => c.act({ type:"cheer", kind:"clap" }) : undefined}
          replay={jump => setWatch({jump, replay:watch.replay + 1})}/>}
    </section>
    <dialog className="sp-guide" ref={help} aria-label="How to play">
      <button aria-label="Close rules" onClick={() => help.current?.close()}><X/></button>
      <h2>How to play</h2><ul>{tips}</ul>
    </dialog>
    {visible && !reduced && over && landed && !watch.replay && <Confetti shot={String(v.token)} />}
  </div>;
}

function Table({ c, v }: { c: Control; v: View }) {
  useMusic();
  const cheers = useCheers(v.social);
  return <>
    <Jump key={v.token} c={c} v={v}/>
    {c.code && <>
      <ChatPanel me={c.me} social={v.social} send={text => c.act({ type:"chat", text })}/>
      <CheerRain cheers={cheers}/>
    </>}
  </>;
}

export default function PepeSplash() {
  return (
    <GamePage def={splash} meta={meta} soloLobby={c => <Setup c={c}/>}>
      {(c,v) => <Table c={c} v={v}/>}
    </GamePage>
  );
}
