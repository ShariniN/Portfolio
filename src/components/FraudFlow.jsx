import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { DATA } from '../data/portfolioData';

// Figures come from results/final/ in the public project repository.
// joined / alone: average precision with the shared model, and training alone at the same privacy level.
const BANKS = [
  { name: "Bank A", rows: "11,048", frauds: "256", joined: 0.339, alone: 0.170, say: "A small bank. Joining doubled its score." },
  { name: "Bank B", rows: "43,314", frauds: "6,329", joined: 0.672, alone: 0.666, say: "It holds half of all the fraud, so it already had plenty to learn from. Joining changed little." },
  { name: "Bank C", rows: "29,444", frauds: "473", joined: 0.332, alone: 0.179, say: "A small bank. Joining nearly doubled its score." },
  { name: "Bank D", rows: "10,395", frauds: "76", joined: 0.394, alone: 0.067, say: "The smallest bank gained the most. 76 frauds are too few to learn from alone." },
  { name: "Bank E", rows: "277,839", frauds: "5,781", joined: 0.377, alone: 0.375, say: "It holds three quarters of the data. Joining changed almost nothing." },
];

const STAGES = ["Data stays home", "Train with noise", "Mask the updates", "Average and share", "Catch fraud"];
const [HOME, TRAIN, MASK, SHARE, DETECT] = STAGES.keys();

const WIDE = {
  view: "0 0 1100 420",
  bank: (i) => ({ x: 2, y: 34 + i * 76, w: 236, h: 62 }),
  wire: (i) => [[238, 65 + i * 76], [540, 171 + i * 23]],
  note: [389, 26],
  server: { x: 540, y: 142, w: 210, h: 150 },
  score: { x: 868, y: 110, w: 230, h: 76 },
  analyst: { x: 868, y: 248, w: 230, h: 76 },
  out: "M750 217 H809 V148 H862",
  down: "M983 186 V242",
};
const TALL = {
  view: "0 0 360 520",
  bank: (i) => ({ x: 1 + i * 73, y: 24, w: 66, h: 62 }),
  wire: (i) => [[34 + i * 73, 86], [120 + i * 30, 214]],
  note: [180, 14],
  server: { x: 70, y: 214, w: 220, h: 96 },
  score: { x: 70, y: 346, w: 220, h: 66 },
  analyst: { x: 70, y: 448, w: 220, h: 66 },
  out: "M180 310 V340",
  down: "M180 412 V442",
};

const useMedia = (query) => useSyncExternalStore(
  (cb) => { const m = matchMedia(query); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
  () => matchMedia(query).matches,
);

function describe(stage, noise, masked) {
  const readable = noise ? "5 noisy updates" : "5 exact updates";
  switch (stage) {
    case HOME: return { wire: "nothing is sent", server: "waiting", text: "Each bank keeps its own transactions. Raw records never leave the bank." };
    case TRAIN: return {
      wire: masked ? "scrambled updates" : noise ? "noisy updates" : "exact updates", server: masked ? "only the total" : readable,
      text: noise
        ? "Each bank trains the model on its own data. Every transaction's influence is capped and random noise is added before an update leaves."
        : "Without noise, someone could probe the finished model to find out whether a transaction was used. The real system never runs this way.",
    };
    case MASK: return {
      wire: masked ? "scrambled updates" : noise ? "noisy updates" : "exact updates", server: masked ? "only the total" : readable,
      text: masked
        ? "Banks scramble their updates with keys they share. The scrambles cancel out when all five are added, so the server learns the total and nothing about one bank."
        : "Without masking, the server can study each bank's update separately.",
    };
    case SHARE: return { wire: "shared model", server: "averages by size", text: "The server averages the updates and sends one shared model back to every bank. This repeats for 20 rounds." };
    default: return { wire: "training finished", server: "model ready", text: "Banks score new transactions and send the riskiest 2% to an analyst. In the final test, about 6 in 10 of those alerts were real fraud." };
  }
}

function Box({ at, title, sub, hot }) {
  const x = at.x + at.w / 2, y = at.y + at.h / 2;
  return (
    <g>
      <rect className={"flbox" + (hot ? " hot" : "")} x={at.x} y={at.y} width={at.w} height={at.h} rx="6" />
      <text className="flt" x={x} y={y - 5} textAnchor="middle">{title}</text>
      <text className="fls" x={x} y={y + 16} textAnchor="middle">{sub}</text>
    </g>
  );
}

function Score({ label, value, muted }) {
  return (
    <div className="flscore">
      <span>{label}</span>
      <div className={"flbar" + (muted ? " muted" : "")} aria-hidden="true"><i style={{ transform: `scaleX(${value})` }} /></div>
      <b>{value.toFixed(2)}</b>
    </div>
  );
}

export default function FraudFlow() {
  const [stage, setStage] = useState(HOME);
  const [noise, setNoise] = useState(true);
  const [masked, setMasked] = useState(false);
  const [picked, setPicked] = useState(3);
  const [playing, setPlaying] = useState(false);
  const root = useRef(null);
  const touched = useRef(false);
  const tall = useMedia("(max-width: 900px)");
  const calm = useMedia("(prefers-reduced-motion: reduce)");
  const at = tall ? TALL : WIDE;

  const show = (s) => {
    setStage(s);
    if (s === HOME || s === TRAIN) setMasked(false);
    if (s === MASK) setMasked(true);
  };
  const pickStage = (s) => { touched.current = true; setPlaying(false); show(s); };
  const toggle = (set) => (e) => {
    touched.current = true;
    setPlaying(false);
    set(e.target.checked);
    // The switches only change anything while updates are travelling.
    if (stage !== TRAIN && stage !== MASK) setStage(TRAIN);
  };
  const play = () => {
    touched.current = true;
    if (playing) return setPlaying(false);
    if (stage === DETECT) { setNoise(true); show(HOME); }
    setPlaying(true);
  };

  // Plays through once, the first time the diagram scrolls into view.
  useEffect(() => {
    if (calm) return;
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      if (!touched.current) setPlaying(true);
    }, { threshold: 0.6 });
    seen.observe(root.current.querySelector("svg"));
    return () => seen.disconnect();
  }, [calm]);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      show(stage + 1);
      if (stage + 1 === DETECT) setPlaying(false);
    }, stage === HOME ? 2200 : 4800);
    return () => clearTimeout(t);
  }, [playing, stage]);

  const { wire, server, text } = describe(stage, noise, masked);
  const moving = stage === TRAIN || stage === MASK || stage === SHARE;
  const back = stage === SHARE;
  const bank = BANKS[picked];
  const project = DATA.projects.find(p => p.featured);

  return (
    <div className="fl" id="fraud-flow" ref={root}>
      <h2>Five banks, one fraud detector, no shared data</h2>
      <p className="flintro">My final-year project. Follow what travels between the banks and the server, and switch the protections on and off.</p>

      <div className="flsteps" role="group" aria-label="Stages">
        {STAGES.map((s, i) => <button key={s} aria-pressed={i === stage} onClick={() => pickStage(i)}>{i + 1}. {s}</button>)}
        <button className="flplay" onClick={play}>{playing ? "Pause" : stage === DETECT ? "Play again" : "Play"}</button>
      </div>

      <svg className="flsvg" viewBox={at.view} role="group" aria-label="Five banks connected to one server, which produces a shared model that sends risky transactions to an analyst">
        <defs>
          <marker id="flarrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="var(--muted2)" /></marker>
        </defs>
        <text className="fls" x={at.note[0]} y={at.note[1]} textAnchor="middle">{tall ? `transactions per bank, ${wire}` : wire}</text>
        {BANKS.map((b, i) => {
          const [[x1, y1], [x2, y2]] = at.wire(i);
          const path = back ? `M${x2} ${y2} L${x1} ${y1}` : `M${x1} ${y1} L${x2} ${y2}`;
          const mid = `translate(${(x1 + x2) / 2} ${(y1 + y2) / 2})`;
          const scrambled = masked && !back;
          return (
            <g key={b.name}>
              <line className="flwire" x1={x1} y1={y1} x2={x2} y2={y2} />
              {moving && (
                <g key={`${stage}${tall}`} transform={calm ? mid : undefined}>
                  {!calm && <animateMotion dur="2.6s" begin={`${i * -0.45}s`} repeatCount="indefinite" path={path} />}
                  {scrambled ? <rect className="flmask" x="-7" y="-7" width="14" height="14" rx="2" /> : <circle className="fldot" r="6" />}
                  {!scrambled && !back && noise && <circle className="flring" r="12" />}
                </g>
              )}
            </g>
          );
        })}
        {BANKS.map((b, i) => {
          const r = at.bank(i);
          const pick = () => setPicked(i);
          return (
            <g key={b.name} className="flbank" role="button" tabIndex="0" aria-pressed={i === picked} aria-label={`${b.name}, ${b.rows} transactions, ${b.frauds} frauds`}
              onClick={pick} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}>
              <rect className={"flbox" + (i === picked ? " hot" : "")} x={r.x} y={r.y} width={r.w} height={r.h} rx="6" />
              {tall ? <>
                <text className="flt" x={r.x + r.w / 2} y={r.y + 27} textAnchor="middle">{b.name}</text>
                <text className="fls" x={r.x + r.w / 2} y={r.y + 47} textAnchor="middle">{b.rows}</text>
              </> : <>
                <text className="flt" x={r.x + 18} y={r.y + 26}>{b.name}</text>
                <text className="fls" x={r.x + 18} y={r.y + 47}>{b.rows} transactions</text>
              </>}
            </g>
          );
        })}
        <path className="flout" d={at.out} markerEnd="url(#flarrow)" />
        <path className="flout" d={at.down} markerEnd="url(#flarrow)" />
        <Box at={at.server} title="Server" sub={stage === TRAIN || stage === MASK ? `sees ${server}` : server} hot={stage === SHARE} />
        <Box at={at.score} title="Shared model" sub="scores transactions" hot={stage === DETECT} />
        <Box at={at.analyst} title="Analyst" sub="checks the top 2%" hot={stage === DETECT} />
      </svg>

      <div className="flinfo">
        <div>
          <p className="flcap" aria-live={playing ? "off" : "polite"}><b>{STAGES[stage]}.</b> {text}</p>
          <div className="flswitches">
            <label><input type="checkbox" checked={noise} onChange={toggle(setNoise)} /> Privacy noise</label>
            <label><input type="checkbox" checked={masked} onChange={toggle(setMasked)} /> Masked updates</label>
          </div>
        </div>
        <div aria-live="polite">
          <p className="flcap"><b>Did joining help {bank.name}?</b> {bank.say}</p>
          <Score label="Shared model" value={bank.joined} />
          <Score label="Training alone" value={bank.alone} muted />
          <p className="flhint">Fraud detection score from 0 to 1, both at the same privacy level. Select another bank to compare.</p>
        </div>
      </div>
      <p className="flnote">Results from my experiments with five simulated banks on the public IEEE-CIS dataset. Without any privacy noise, most banks score higher on their own. <a href={project.github} target="_blank" rel="noreferrer">See the code and results</a></p>
    </div>
  );
}
