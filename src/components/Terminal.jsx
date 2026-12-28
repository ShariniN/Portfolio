import { useEffect, useRef, useState } from 'react';
import { DATA } from '../data/portfolioData';

const strip = (s) => s.replace(/<[^>]+>/g, "");
const Out = ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>;
const goTo = (id) => document.getElementById(id)?.scrollIntoView();
const open = (url) => window.open(url, "_blank", "noopener,noreferrer");

// Every command returns what to print. `close` shuts the terminal.
const COMMANDS = {
  help: {
    about: "list the commands",
    run: () => Object.entries(COMMANDS).filter(([, c]) => c.about).map(([n, c]) => `${n.padEnd(12)}${c.about}`).join("\n"),
  },
  whoami: { about: "who I am", run: () => DATA.bio.join("\n\n") },
  projects: {
    about: "what I've built",
    run: () => DATA.projects.map((p, i) => `${i + 1}  ${p.title}`).join("\n") + "\n\nType open 1 to read about a project.",
  },
  open: {
    about: "read about a project, e.g. open 2",
    run: ([n]) => {
      const p = DATA.projects[Number(n) - 1];
      if (!p) return `Pick a number from 1 to ${DATA.projects.length}, e.g. open 2`;
      return <>{p.title}{"\n\n"}{p.description}{"\n\n"}{p.tags.join(", ")}{p.github && <>{"\n"}<Out href={p.github}>{p.github}</Out></>}</>;
    },
  },
  skills: { about: "languages, cloud, testing, security", run: () => DATA.skills.map(s => `${s.category}\n  ${s.items.join(", ")}`).join("\n") },
  experience: {
    about: "where I've worked",
    run: () => DATA.experience.map(e => `${e.role}, ${e.company}\n${e.period}\n${e.points.map(p => "- " + strip(p)).join("\n")}`).join("\n\n"),
  },
  education: { about: "my degree and school", run: () => DATA.education.map(e => `${e.degree}\n${e.institution}\n${e.period}, ${e.grade}`).join("\n\n") },
  certs: { about: "courses and certificates", run: () => DATA.certifications.map(c => `${c.year}  ${c.title} (${c.issuer})${c.status ? `, ${c.status.toLowerCase()}` : ""}`).join("\n") },
  fyp: { about: "see my final-year project working", run: (_, close) => { close(); setTimeout(() => goTo("fraud-flow")); } },
  awards: { about: "awards and activities", run: () => [...DATA.awards, ...DATA.activities].map(a => `${a.title} (${a.org})`).join("\n") },
  cv: { about: "open my CV", run: () => { open(DATA.cvUrl); return <>Opening my CV. <Out href={DATA.cvUrl}>Open it here</Out> if nothing happened.</>; } },
  contact: {
    about: "email, LinkedIn, GitHub",
    run: () => <>
      <a href={`mailto:${DATA.contact.email}`}>{DATA.contact.email}</a>{"\n"}
      <Out href={DATA.contact.linkedin}>{DATA.contact.linkedinLabel}</Out>{"\n"}
      <Out href={DATA.contact.github}>{DATA.contact.githubLabel}</Out>
    </>,
  },
  clear: { about: "clear the screen" },
  exit: { about: "close the terminal", run: (_, close) => close() },
  // Not listed in help.
  ls: { run: () => "whoami  projects  skills  experience  education  certs  cv" },
  sudo: {
    run: (args) => args.join(" ").toLowerCase() === "hire sharini"
      ? <>Permission granted. Next step: <a href={`mailto:${DATA.contact.email}?subject=${encodeURIComponent("Let's talk")}`}>email me</a>.</>
      : "Nice try. This incident will be reported.",
  },
  rm: { run: () => "Blocked. Least privilege applies here too." },
};

const CHIPS = ["help", "whoami", "projects", "skills", "experience", "cv", "contact"];
const WELCOME = { id: 0, out: "Hi, I'm Sharini. Type a command or tap one below. Start with help." };

export default function Terminal({ onClose }) {
  const [lines, setLines] = useState([WELCOME]);
  const [text, setText] = useState("");
  const dialog = useRef(null);
  const input = useRef(null);
  const last = useRef(null);
  const nextId = useRef(1);
  const past = useRef([]);
  const pos = useRef(0);

  useEffect(() => {
    const el = dialog.current;
    if (!el.open) el.showModal();
    input.current.focus();
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = ""; };
  }, []);

  // Show the start of the newest answer, so long output reads from the top.
  useEffect(() => { if (lines.length > 1) last.current?.scrollIntoView({ block: "start", behavior: "auto" }); }, [lines]);

  const close = () => dialog.current.close();

  const run = (raw) => {
    const line = raw.trim();
    setText("");
    if (!line) return;
    past.current.push(line);
    pos.current = past.current.length;
    const [name, ...args] = line.split(/\s+/);
    const key = name.toLowerCase();
    if (key === "clear") return setLines([]);
    const command = Object.hasOwn(COMMANDS, key) ? COMMANDS[key] : null;
    const out = command ? command.run(args, close) : `${name}: command not found. Type help to see the list.`;
    setLines(l => [...l, { id: nextId.current++, cmd: line, out }]);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      pos.current = Math.max(0, Math.min(past.current.length, pos.current + (e.key === "ArrowUp" ? -1 : 1)));
      setText(past.current[pos.current] ?? "");
    } else if (e.key === "Tab" && !e.shiftKey && text) {
      const match = Object.keys(COMMANDS).find(c => COMMANDS[c].about && c.startsWith(text.toLowerCase()) && c !== text);
      if (match) { e.preventDefault(); setText(match); }
    }
  };

  return (
    <dialog ref={dialog} className="term" aria-label="Terminal" onClose={onClose}
      onClick={e => { if (e.target === dialog.current) close(); }}>
      <div className="termin">
        <div className="termbar"><span>sharini@portfolio</span><button onClick={close}>Close</button></div>
        <div className="termout" role="log" tabIndex={0}>
          {lines.map((l, i) => (
            <div key={l.id} ref={i === lines.length - 1 ? last : null}>
              {l.cmd && <span className="cmd">{"$ " + l.cmd + "\n"}</span>}{l.out}
            </div>
          ))}
        </div>
        <form className="termform" onSubmit={e => { e.preventDefault(); run(text); }}>
          <label htmlFor="termin">$</label>
          <input id="termin" ref={input} value={text} onChange={e => setText(e.target.value)} onKeyDown={onKeyDown}
            aria-label="Command" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </form>
        <div className="termchips">{CHIPS.map(c => <button key={c} onClick={() => run(c)}>{c}</button>)}</div>
      </div>
    </dialog>
  );
}
