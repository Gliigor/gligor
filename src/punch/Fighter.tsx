import { memo } from "react";
import { kits } from "./palette";
import "./fighter.css";

type Kit = (typeof kits)[number];
type Art = { seat: number; className?: string };
type Mood = "idle" | "ready" | "strike" | "hurt" | "win" | "out" | "guard";

const ink = "#131a3e";
const white = "#fffcec";
const pencil = { stroke: ink, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const icon = { width: "100%", height: "100%", "aria-hidden": true, focusable: false } as const;

export const Glove = memo(function Glove({ seat, className }: Art) {
  const { mitt, seam, dark } = kits[seat % kits.length];
  return (
    <svg {...icon} {...pencil} className={className} viewBox="0 0 100 80" strokeWidth="5">
      <path d="M29 21Q37 6 57 5C86 1 98 19 96 40Q95 64 76 70Q56 81 29 63L17 54V25Z" fill={mitt} />
      <path d="M33 34Q43 66 76 54Q89 50 94 33Q96 58 75 68Q49 81 26 56Z" fill={seam} stroke="none"/>
      <path d="M42 17Q54 9 70 13M80 18L82 20" stroke="white" strokeWidth="5" fill="none"/>
      <path d="M19 59L27 43C32 29 52 30 57 44Q61 57 42 61" fill={mitt} strokeWidth="4"/>
      <path d="M36 40Q43 37 47 41" fill="none" stroke="white" strokeWidth="4"/>
      <path d="M8 19H24Q34 21 32 32L29 58Q28 65 22 65H8Q4 65 4 59V25Q4 19 8 19Z" fill={dark}/>
      <path d="M7 26H30L28 51H7Z" stroke="none" fill={white}/>
      <path d="M23 30L17 37H24L12 48L15 41H10L16 30Z" fill={ink} stroke="none"/>
    </svg>
  );
});

// Both hands use the same local origin, centered on the knuckles.
function Fist({ kit: k }: { kit: Kit }) {
  return <>
    <rect x="-20" y="15" width="42" height="25" rx="7" fill={white}/>
    <path d="M-18 31H20V35H-18Z" fill={k.seam} stroke="none"/>
    <path d="M-4 28C-24 26-33 10-30-9C-27-29-10-35 7-31Q30-29 27-5Q33-6 35 4Q39 18 19 26Q12 30-4 28Z" fill={k.mitt}/>
    <path d="M-26-12Q-22 12-4 11Q18 11 25-5L23 14C12 34-32 30-26-12" fill={k.seam} stroke="none"/>
    <path d="M9 15C-1 9 7-7 23-7Q40-7 35 10Q30 24 14 26" strokeWidth="4" fill={k.mitt}/>
    <path d="M9 17Q25 20 33 6Q32 21 14 24Z" stroke="none" fill={k.seam}/>
    <path d="M-19-14Q-15-24-2-24M7-23L8-23M16 1L22-1" strokeWidth="5.7" stroke="white" opacity=".88" fill="none"/>
  </>;
}

function Headband({ seat, kit: k }: { seat: number; kit: Kit }) {
  return <>
    <path d="M42 31Q62-4 111 18Q163-5 182 31L181 51Q126 32 108 40Q76 33 43 50Z" fill={k.band}/>
    <path d="M44 40Q71 23 112 32Q147 23 179 40L179 48Q142 31 111 41Q81 33 45 47Z" stroke="none" fill={k.trim}/>
    <path d="M55 27Q65 17 83 18M143 18Q159 18 169 27" strokeWidth="4" stroke={white} opacity=".7" fill="none"/>
    <g fill={white} stroke="none">
      {seat === 0 && <path d="M111 20L100 32H109L105 40L124 26H115L121 20Z"/>}
      {seat === 1 && <path d="M112 27C102 14 92 30 112 38C132 30 122 14 112 27Z"/>}
      {seat === 2 && <path d="M98 22L108 31L98 37H106L116 31L106 22ZM111 22L121 31L111 37H119L129 31L119 22Z" fill={ink}/>}
      {seat === 3 && <path d="M112 18L116 24L126 25L119 31L121 40L112 35L103 40L105 31L98 25L108 24Z" fill="#ffdb55"/>}
    </g>
  </>;
}

function Eye({ mood }: { mood: Mood }) {
  return <>
    <path d="M52 64Q53 37 73 37Q96 36 100 66Q101 88 76 88Q51 88 52 64Z" fill={white} strokeWidth="4.5"/>
    {mood === "out" ? (
      <path d="M67 54L85 73M85 54L67 73" strokeWidth="7"/>
    ) : mood === "hurt" ? (
      <path d="M64 54L89 65L64 73" strokeWidth="7" fill="none"/>
    ) : mood === "win" ? (
      <path d="M76 43L82 56L96 58L85 68L88 81L76 74L63 81L66 68L55 58L70 56Z" strokeWidth="3" fill="#ffd52b"/>
    ) : (
      <g stroke="none">
        <ellipse cx="81" cy="65" rx="15.5" ry="19.5" fill={ink}/>
        <path d="M73 77Q80 81 89 76Q82 86 73 77" fill="#5f6bcf"/>
        <circle cx="76" cy="58" r="5.8" fill="white"/>
        <circle cx="88" cy="71" r="3" fill="white"/>
      </g>
    )}
  </>;
}

function Face({ seat, kit: k, mood }: { seat: number; kit: Kit; mood: Mood }) {
  const down = mood === "hurt" || mood === "out";
  const tense = mood === "ready" || mood === "strike" || mood === "guard";
  return <>
    <g transform={seat % 2 ? "translate(224) scale(-1 1)" : undefined} fill={k.band}>
      <path d="M49 40Q26 22 10 37L21 47L14 57Q31 58 49 47Z"/>
      <path d="M50 44Q20 48 26 81L39 71L45 76Q39 62 55 54Z"/>
    </g>
    <path d="M39 72C30 28 60 17 111 32C164 14 192 32 185 72C223 116 167 141 113 140C55 142 1 115 39 72Z" fill={k.body}/>
    <path d="M44 64Q39 24 108 43Q172 24 179 67Q165 49 139 51Q112 56 83 52Q54 50 44 64Z" fill={k.light} stroke="none"/>
    <path d="M32 93Q42 120 110 120Q172 123 192 94Q191 133 112 137Q35 135 32 93Z" stroke="none" fill={k.shade}/>
    <path d="M54 102Q112 84 170 102Q167 130 113 132Q61 130 54 102Z" fill={k.light} stroke="none"/>
    <Headband seat={seat} kit={k}/>
    <g className="pp-art-eyes" style={{ animationDelay: `${-seat * 1.1}s` }}>
      <Eye mood={mood}/>
      <g transform="translate(224) scale(-1 1)"><Eye mood={mood}/></g>
    </g>
    {!down && mood !== "win" && <path
      d={tense ? "M45 42Q66 37 99 58M179 42Q158 37 125 58" : "M48 42Q71 32 97 50M176 42Q151 31 126 48"}
      strokeWidth="7.5" fill="none"/>}
    <path d="M106 84L107 86M118 84L117 86" strokeWidth="4.5"/>
    <path d="M47 92L60 91M177 92L164 91" stroke="#ff6652" strokeWidth="8"/>
    {down ? <path d="M82 111Q91 98 103 106T122 106Q134 98 142 111" fill="none"/> :
      mood === "win" || mood === "strike" ? <>
        <path d="M75 99Q113 105 149 99Q144 127 112 127Q80 127 75 99Z" fill="#631943" strokeWidth="4.5"/>
        <path d="M91 118Q110 107 134 118Q111 132 91 118" fill="#ff707e" stroke="none"/>
      </> : tense ? <path d="M82 102Q113 109 142 102Q135 119 112 119Q89 119 82 102Z" fill={white} strokeWidth="4.5"/> :
      <path d="M78 102Q105 122 144 99Q139 119 107 118Q88 118 78 102Z" strokeWidth="4.5" fill={white}/>}
  </>;
}

export const Fighter = memo(function Fighter({ seat, mood = "idle", className }: Art & { mood?: Mood }) {
  const i = seat % kits.length;
  const k = kits[i];
  const guard = mood === "guard";
  const win = mood === "win";
  const fallen = mood === "out";
  const strike = mood === "strike";
  return (
    <svg {...icon} {...pencil} viewBox="0 0 224 200" strokeWidth="5.5" className={className}>
      <g className={`pp-art pp-art-${mood}`} style={{ animationDelay: mood === "idle" ? `${-i * .3}s` : undefined }}>
        <path d="M76 143C48 140 42 163 58 170C22 197 72 198 91 187L112 173L135 187C157 198 202 197 166 170C182 163 176 140 148 143Z" fill={k.body}/>
        <path d="M55 191L62 184M72 192L76 185M169 191L162 184M152 192L148 185" fill="none" strokeWidth="4"/>
        <path d="M71 118Q44 117 38 144Q48 167 71 154L79 171H145L153 154Q176 167 186 144Q180 117 153 118Z" fill={k.shade}/>
        <path d="M80 126H144V162H80Z" fill={k.light}/>
        <path d="M72 153Q113 160 152 153L147 177L128 185L112 178L96 185L77 177Z" fill={k.band}/>
        <path d="M78 164Q112 169 146 164" stroke={white} fill="none" strokeWidth="4.5"/>
        <rect x="99" y="155" width="26" height="19" rx="5" fill="#ffda48" strokeWidth="4"/>
        <g transform={fallen ? "translate(0 15) rotate(-9 112 85)" : undefined}>
          <Face seat={i} kit={k} mood={mood}/>
        </g>
        {win && <path d="M21 91Q14 139 63 149L70 128Q47 121 44 91ZM203 91Q210 139 161 149L154 128Q177 121 180 91Z" fill={k.shade}/>}
        <g transform={guard ? "translate(145 110) scale(-1.05 1.05)" : win ? "translate(195 73) scale(-.8 .8) rotate(-14)" :
          fallen ? "translate(168 154) scale(-1 1) rotate(-60)" : "translate(171 122) scale(-1 1) rotate(15)"}>
          <g className="pp-art-right"><Fist kit={k}/></g>
        </g>
        <g transform={guard ? "translate(79 110) scale(1.05)" : win ? "translate(29 73) scale(.8) rotate(-14)" :
          strike ? "translate(69 127) rotate(17) scale(1.5)" : fallen ? "translate(56 154) rotate(-60)" : "translate(53 122) rotate(15)"}>
          <g className="pp-art-left"><Fist kit={k}/></g>
        </g>
      </g>
      {mood === "hurt" && <path className="pp-art-flash" d="M173 43L187 29L183 6L199 20L221 14L210 35L218 51L198 46L185 59L184 44Z" fill="#ffe24c" strokeWidth="4"/>}
    </svg>
  );
});
