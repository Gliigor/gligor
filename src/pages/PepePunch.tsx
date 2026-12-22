import { useEffect, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Crown, Pause, Play, RotateCcw, Settings2, Users, Zap } from "lucide-react";
import { GamePage, Rules, type GameMeta } from "@/games/shell";
import { SoundControl, Confetti } from "@/games/TableTalk";
import { playSfx, unlockAudio, useMusic } from "@/games/audio";
import { useStageVisible } from "@/games/stageContext";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { punch, type Game, type Skill } from "@/punch/def";
import { Arena } from "@/punch/Arena";
import { Controls } from "@/punch/Controls";
import { Fighter, Glove } from "@/punch/Fighter";
import { Water } from "@/punch/Island";
import { COLORS } from "@/punch/palette";
import { RADIUS } from "@/punch/model";
import { useFight, useFightAudio, type Room } from "@/punch/useFight";
import "@/punch/punch.css";

const meta: GameMeta = {
  name: "Pepe Punch",
  path: "/punch",
  tagline: "Knock your rivals into the water. Last frog on the lily pad wins!",
  background: "radial-gradient(ellipse at 50% 28%, #174374, #0a2444 58%, #091632)",
  wide: true,
  logo: <span className="pp-logo"><Fighter seat={0}/></span>,
  toolbar: <SoundControl/>,
  rules: <Rules>
    <li><b>Stay on the pad.</b> Move with the stick, WASD or arrow keys. Step off the edge and you’re out.</li>
    <li><b>Punch</b> with Space or the glove button. Hold to keep swinging. Move to aim, or stand still to target the nearest frog.</li>
    <li><b>Hop</b> with Shift or the blue button to dodge a punch. Hop without moving to jump toward safety.</li>
    <li><b>Last frog standing wins.</b> Punches get stronger and the pad shrinks in the final 12 seconds. If several frogs survive the 35 seconds, it’s a draw.</li>
  </Rules>,
};

function Setup({ c, initial }: { c: Room; initial: Skill }) {
  const [count, setCount] = useState(3);
  const [skill, setSkill] = useState(initial);
  const start = () => {
    unlockAudio();
    for (let i = 0; i < count; i++) c.addBot?.();
    c.act({ type: "start", skill });
  };
  return <div className="pp-root pp-setup">
    <div className="pp-poster">
      <Water/>
      <div className="pp-banner" aria-hidden>
        <div className="pp-title">Pepe <span>Punch</span></div>
        <div className="pp-duel">
          <Fighter seat={0} mood="ready"/><b>VS</b><Fighter seat={1} mood="ready"/>
        </div>
      </div>
      <div className="pp-options">
        <h2>Last frog standing wins!</h2>
        <p>Punch your rivals off the lily pad.</p>
        <fieldset><legend>Opponents</legend>
          {[1,2,3].map(n => <button type="button" aria-pressed={count === n} key={n}
            onClick={() => setCount(n)}>{n} {n === 1 ? "bot" : "bots"}</button>)}
        </fieldset>
        <fieldset><legend>Difficulty</legend>
          {(["easy","normal","hard"] as const).map(value => <button key={value} type="button"
            aria-pressed={skill === value} onClick={() => setSkill(value)}>{value}</button>)}
        </fieldset>
        <button className="pp-main" onClick={start}><Glove seat={0}/> Fight now</button>
        <Link to="/play"><Users size={17}/>Play with friends</Link>
      </div>
    </div>
    {meta.rules}
  </div>;
}

function Roster({ game, me }: { game: Game; me: number }) {
  const battle = game.battle!;
  return <ul className="pp-roster" aria-label="Fighters">
    {game.players.map((p, i) => {
      const b = battle.bodies[i];
      const out = b.outAt !== null;
      const won = battle.winners?.length === 1 && battle.winners[0] === i;
      return <li key={p.id} className={out ? "pp-gone" : ""} style={{ "--team": COLORS[i] } as CSSProperties}>
        <Fighter seat={i} mood={out ? "out" : won ? "win" : "idle"}/>
        <div><strong>{me === i ? "You" : p.name}</strong>
          <span>{out ? "OUT · " : ""}{b.kos} KO · {b.hits} {b.hits === 1 ? "hit" : "hits"}</span></div>
        <b aria-label={`${game.wins[i]} wins`}><Crown size={16} fill="currentColor"/>{game.wins[i]}</b>
      </li>;
    })}
  </ul>;
}

function Fight({ c, game }: { c: Room; game: Game }) {
  const { me, paused, setPaused, out, solo, pad } = useFight(c,game);
  const battle = game.battle!;
  const { winners } = battle;
  const [result, setResult] = useState(false);
  const visible = useStageVisible();
  const reduced = useReducedMotion();
  const winningSeat = winners?.length === 1 ? winners[0] : null;
  const won = winningSeat === me;
  const winner = winningSeat === null ? "Draw!" : won ? "You win!" : game.players[winningSeat].name + " wins!";
  const finished = !!winners;
  const mine = battle.bodies[me];
  useFightAudio(battle);
  useMusic(!paused && !finished);
  useEffect(() => {
    if (!finished || result) return;
    const t = window.setTimeout(() => {
      setResult(true);
      if (visible) playSfx(won ? "win" : "punchBell");
    }, reduced ? 0 : 850);
    return () => clearTimeout(t);
  }, [finished, result, visible, reduced, won]);

  return <div className="pp-root pp-fight">
    <Arena battle={battle} players={game.players} me={me} guest={!c.isHost}>
      {out && !finished && <div className="pp-spectate" role="status">You’re out · Spectating</div>}
      {paused && <div className="pp-curtain">
        <div><h2>Paused</h2><button className="pp-main" onClick={() => setPaused(false)}><Play/> Resume</button></div>
      </div>}
      {result && <div className="pp-curtain">
        <div className="pp-result">
          {winningSeat !== null && <Fighter seat={winningSeat} mood="win"/>}
          <h2 role="status">{winner}</h2>
          <p>You · {mine.kos} KO · {mine.hits} {mine.hits === 1 ? "hit" : "hits"}</p>
          {c.isHost
            ? <button className="pp-main" onClick={() => c.act({ type: "rematch", token: game.token })}>
              <RotateCcw size={20}/> Rematch
            </button> : <p>Waiting for the host…</p>}
          {solo && <button className="pp-change" onClick={() => c.act({ type: "setup", token: game.token })}>
            <Settings2 size={16}/> Change opponents
          </button>}
        </div>
      </div>}
    </Arena>
    <div className="pp-board">
      <div className="pp-subhead">
        <b><Zap size={17} fill="currentColor"/>{finished ? "Final score" : battle.radius < RADIUS ? "Sudden squeeze" : "Ring out"}</b>
        {solo && !finished && <button type="button" aria-label={paused ? "Resume fight" : "Pause fight"}
          onClick={() => setPaused(!paused)}>{paused ? <Play size={15}/> : <Pause size={15}/>}</button>}
      </div>
      <Roster game={game} me={me}/>
      {!finished && !out && !paused && <Controls pad={pad} battle={battle} me={me}/>}
      <div className="pp-tips">
        <span><kbd>WASD</kbd> or <kbd>↑↓←→</kbd> Move</span>
        <span><kbd>Space</kbd> Punch <kbd>Shift</kbd> Hop</span>
        <p>Hold to punch. Stand still to aim at the nearest frog. Hop to dodge!</p>
      </div>
    </div>
    {visible && result && won && !reduced && <Confetti shot={String(game.token)}/>}
  </div>;
}

export default function PepePunch() {
  return <GamePage def={punch} meta={meta} soloLobby={(c,v) => <Setup c={c} initial={v.skill}/>}>
    {(c,v) => <Fight key={v.token} c={c} game={v}/>}
  </GamePage>;
}
