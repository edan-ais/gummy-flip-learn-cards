import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { DateField } from "@/components/study/DateField";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { shrinkImage } from "@/lib/shrink-image";
import { X, Check, Bell, Flame, Sparkles, Upload, Layers, Headphones, ClipboardCheck } from "lucide-react";
import { persistPendingUpload } from "@/lib/pending-upload";
import { isStoreApp } from "@/lib/iap";
import { supabase } from "@/integrations/supabase/client";
import { studySignUp } from "@/lib/hubl.functions";
import { isUnder13, markUnder13, markedUnder13 } from "@/lib/consent";
import { useAskParent } from "@/components/study/AskParent";
import { quickSession } from "@/lib/quick-session.functions";
import { WELCOME_GEMS, GEM_COST } from "@/lib/gems";
import { askForReminders, markRemindersAsked } from "@/lib/reminders";
import { RemindDialog } from "@/components/study/RemindDialog";
import { lambyClipUrl, warmAllLambyClips } from "@/lib/lamby-clips";
import { BrainBucksPacks, OfferPacks } from "@/components/study/BrainBucksPacks";

export const Route = createFileRoute("/onboarding")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Welcome · StudyLamb" }, { property: "og:title", content: "Welcome · StudyLamb" }, { property: "og:description", content: "Meet Professor Lamby and set up your study plan." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "description", content: "Meet Professor Lamby and set up your study plan." },
    ],
    links: [{ rel: "preload", as: "image", href: "/lamby/wave.jpg" }, { rel: "preload", as: "image", href: "/lamby/idle.jpg" }, { rel: "preload", as: "image", href: "/lamby/thumbsup.jpg" }],
  }),
  component: Onboarding,
});

type Step =
  | "hi" | "big" | "clip" | "what" | "when" | "know" | "grade" | "time" | "opps" | "format" | "upload" | "build" | "roadmap"
  | "start" | "lesson" | "done" | "ready" | "ignite" | "born" | "commit" | "bonus" | "age" | "profile" | "mistakes"
  | "remind" | "widget" | "widgethow" | "welcome" | "boost" | "pay1" | "pay2";

const FLOW: Step[] = ["hi", "big", "clip", "what", "when", "know", "grade", "time", "opps", "format", "upload", "build", "roadmap", "start", "age", "profile", "boost", "pay1", "lesson", "done", "ready", "ignite", "born", "commit", "bonus", "mistakes", "remind", "widget", "widgethow", "pay2", "welcome"];
const COUNTED: Step[] = ["what", "when", "know", "grade", "time", "format", "upload"];

const WHAT = ["Psychology", "Biology", "History", "Math", "Nursing or medicine", "Language class", "Law or business", "Something else"];
const WHEN = [
  { t: "This week", d: 7 },
  { t: "In about 2 weeks", d: 14 },
  { t: "In about a month", d: 30 },
  { t: "More than a month away", d: 60 },
];
const KNOW = [
  { t: "Not at all", n: 1 },
  { t: "A little", n: 2 },
  { t: "Somewhat", n: 3 },
  { t: "Pretty well", n: 4 },
  { t: "Very prepared", n: 5 },
];
const GRADES = ["Just pass", "C", "B", "A", "A+"];
const TIMES = [5, 10, 15, 30, 60];
const FORMATS = ["Multiple choice", "Written answers", "Essays", "Problem solving", "A combination", "Not sure yet"];
const LESSON = [
  { q: "You just read a chapter. What helps you remember it longest?", a: ["Read it through a second time", "Close the book and recall what you can"], c: 1, ok: "Pulling it from memory beats re-reading.", s: { t: "Roediger & Karpicke, 2006", u: "https://pubmed.ncbi.nlm.nih.gov/16507066/" } },
  { q: "You have 4 hours to study this week. To remember it weeks later, it's best to...", a: ["Do one 4-hour session the night before", "Do four 1-hour sessions on different days"], c: 1, ok: "Spreading study out beats cramming for lasting memory.", s: { t: "Cepeda et al., 2006", u: "https://pubmed.ncbi.nlm.nih.gov/16719566/" } },
  { q: "Practicing math. Which order teaches you more?", a: ["Mix different problem types together", "Finish one type, then move to the next"], c: 0, ok: "Mixing types trains you to pick the right method.", s: { t: "Rohrer & Taylor, 2007", u: "https://link.springer.com/article/10.1007/s11251-007-9015-8" } },
  { q: "The night before your exam, it's best to...", a: ["Study until 3 AM", "Review, then get a full night's sleep"], c: 1, ok: "Sleep helps your brain lock in what you learned.", s: { t: "Stickgold, 2005", u: "https://www.nature.com/articles/nature04286" } },
];

function LambyClip({ name, loop = true, sm = false, still = false }: { name: string; loop?: boolean; sm?: boolean; still?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  // Pick the source once: a warmed blob URL when the clip is already in memory,
  // otherwise the plain path. Never swapped later, so a playing clip never restarts.
  const [src] = useState(() => lambyClipUrl(name));
  useEffect(() => {
    const v = ref.current;
    if (still) {
      // No idle motion: match the page color to the still picture and stop.
      const cv = document.createElement("canvas"); cv.width = 24; cv.height = 24;
      const cx = cv.getContext("2d", { willReadFrequently: true });
      const im = new Image();
      im.onload = () => { try { if (!cx) return; cx.drawImage(im, 0, 0, 24, 24); const d = cx.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0, n = 0; for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) { if (!((x < 3 || x > 20) && (y < 3 || y > 20))) continue; const k = (y * 24 + x) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; } document.querySelector<HTMLElement>(".ob-root")?.style.setProperty("--ob-bg", `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})`); } catch { /* ignore */ } };
      im.src = `/lamby/${name}.jpg`;
      return;
    }
    if (!v) return;
    const cv = document.createElement("canvas");
    cv.width = 24; cv.height = 24;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    if (!cx) return;
    const apply = (src: CanvasImageSource) => {
      try {
        cx.drawImage(src, 0, 0, 24, 24);
        const d = cx.getImageData(0, 0, 24, 24).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
          if (!((x < 3 || x > 20) && (y < 3 || y > 20))) continue;
          const i = (y * 24 + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        }
        document.querySelector<HTMLElement>(".ob-root")?.style.setProperty("--ob-bg", `rgb(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)})`);
      } catch { /* ignore */ }
    };
    const img = new Image();
    img.onload = () => { if (v.readyState < 2) apply(img); };
    img.src = `/lamby/${name}.jpg`;
    let alive = true, last = 0;
    const tick = (t: number) => {
      if (!alive) return;
      if (t - last > 100 && v.readyState >= 2) { last = t; apply(v); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => { alive = false; };
  }, [name, still]);
  if (still) return <img className={`ob-wave${sm ? " sm" : ""}`} src={`/lamby/${name}.jpg`} alt="" aria-hidden />;
  return <video ref={ref} className={`ob-wave${sm ? " sm" : ""}`} src={src} poster={`/lamby/${name}.jpg`} autoPlay muted loop={loop} playsInline disablePictureInPicture disableRemotePlayback preload="auto" aria-hidden />;
}

function WaveClip() {
  // Same pick-once rule as LambyClip: the warmed blob when ready, never swapped after.
  const [src] = useState(() => lambyClipUrl("wave"));
  return <video className="ob-wave" src={src} poster="/lamby/wave.jpg" autoPlay muted playsInline disablePictureInPicture disableRemotePlayback preload="auto" aria-label="Professor Lamby waving" />;
}

function Lamby({ text, small }: { text: string; small?: boolean }) {
  return (
    <div className={`ob-lamby${small ? " small" : ""}`} role="status" aria-live="polite">
      <img key={text} className="ob-lamby-pic" src="/lamby/professor-512.webp" alt="" aria-hidden />
      <div key={`${text}-b`} className="ob-bubble">{text}</div>
    </div>
  );
}

async function makeQuestions(files: File[], topic: string): Promise<typeof LESSON | null> {
  try {
    for (const f of files) {
      if (f.size > 3_500_000) continue;
      const lower = f.name.toLowerCase();
      let input: { name: string; mime: string; b64?: string; text?: string } | null = null;
      const pdf = f.type === "application/pdf" ? await (await import("@/lib/pdf-text")).splitPdfForReading(f) : null;
      if (pdf && !pdf.readFile) {
        input = { name: f.name, mime: "text/plain", text: pdf.text.slice(0, 60_000) };
      } else if (f.type === "application/pdf" || f.type.startsWith("image/")) {
        const buf = new Uint8Array(await (pdf?.readFile ?? f).arrayBuffer());
        let bin = "";
        for (let k = 0; k < buf.length; k += 0x8000) bin += String.fromCharCode(...buf.subarray(k, k + 0x8000));
        input = { name: f.name, mime: f.type, b64: btoa(bin), ...(pdf?.pages ? { text: pdf.pages.filter(p => p !== null).join("\n\n").slice(0, 60_000) } : {}) };
      } else if (lower.endsWith(".docx")) {
        const mammoth = await import("mammoth");
        input = { name: f.name, mime: "text/plain", text: (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value };
      } else if (f.type.startsWith("text/") || /\.(txt|md)$/i.test(lower)) {
        input = { name: f.name, mime: "text/plain", text: await f.text() };
      }
      if (!input) continue;
      const r = await quickSession({ data: input });
      if (r.ok && r.questions.length >= 3) return r.questions as unknown as typeof LESSON;
    }
  } catch { /* fall back to the general questions */ }
  return null;
}

function Onboarding() {
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const step = FLOW[i];
  const [what, setWhat] = useState<string[]>([]);
  const [whenIdx, setWhenIdx] = useState<number | null>(null);
  const [whenDate, setWhenDate] = useState("");
  const [know, setKnow] = useState(0);
  const [grade, setGrade] = useState<string[]>([]);
  const [minutes, setMinutes] = useState(15);
  const [format, setFormat] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [commit, setCommit] = useState(0);
  const [qi, setQi] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [age, setAge] = useState("");
  const parent = useAskParent(age);
  const under13 = isUnder13(age) || (typeof window !== "undefined" && step === "profile" && markedUnder13());
  const [busy, setBusy] = useState(false);
  const [lit, setLit] = useState(false);
  const [heat, setHeat] = useState(0);
  const [qs, setQs] = useState<typeof LESSON | null>(null);
  const [personal, setPersonal] = useState(false);
  const genRef = useRef<Promise<typeof LESSON | null> | null>(null);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSigned(!!data.session));
  }, []);
  // Warm every Lamby clip into memory right away so each screen's animation starts
  // the moment it appears instead of sitting on the poster while the video downloads.
  const [, clipsReady] = useState(0);
  useEffect(() => warmAllLambyClips(() => clipsReady((n) => n + 1)), []);
  useEffect(() => {
    if (step !== "clip") return;
    const t = setTimeout(() => setI((n) => n + 1), 4500);
    return () => clearTimeout(t);
  }, [step]);
  // Warm-up screen before the first paywall: about 3 seconds, then on to "Power up Lamby!". Tap the button to skip ahead.
  useEffect(() => {
    if (step !== "boost") return;
    const t = setTimeout(() => setI((n) => n + 1), 3200);
    return () => clearTimeout(t);
  }, [step]);
  // "Building your personalized study plan": write the first session's questions from the uploaded notes (up to ~35s), then move on.
  useEffect(() => {
    if (step !== "build") return;
    let alive = true;
    const minWait = new Promise((r) => setTimeout(r, 4500));
    const gen = (genRef.current ??= makeQuestions(files, ""));
    Promise.race([Promise.all([gen, minWait]), new Promise((r) => setTimeout(r, 38000))]).then(async () => {
      const got = await Promise.race([gen, Promise.resolve(null)]);
      if (!alive) return;
      if (got) { setQs(got); setPersonal(true); }
      setI((n) => n + 1);
    });
    return () => { alive = false; };
  }, [step]);

  // Navigation is tied to the screen it was triggered from, so double taps, mashing and late timers can never skip a screen.
  const at = i;
  const paid = useRef(false);
  const target = (from: number) => {
    let t = from + 1;
    if (FLOW[t] === "age" && signed) t = FLOW.indexOf("boost");
    // The website sells nothing, so it has no paywall screens.
    if (!isStoreApp()) while (["boost", "pay1", "pay2"].includes(FLOW[t])) t += 1;
    // The second deal is skipped once the first was bought, and only ever shown one time.
    if (FLOW[t] === "pay2") { let seen = false; try { seen = localStorage.getItem("studylamb.offer2") === "1"; } catch { /* ignore */ } if (paid.current || seen) t += 1; }
    return Math.min(t, FLOW.length - 1);
  };
  // Let the screen's entrance animation finish before a tap moves on. A tap during the settle window is queued (only the latest one) and runs the moment the animation ends.
  const settleAt = useRef(0);
  const queued = useRef<(() => void) | null>(null);
  const queueTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { settleAt.current = Date.now() + 480; }, [i]);
  useEffect(() => () => { if (queueTimer.current) clearTimeout(queueTimer.current); }, []);
  const settled = (fn: () => void) => () => {
    const wait = settleAt.current - Date.now();
    if (wait <= 0) return fn();
    queued.current = fn;
    if (queueTimer.current) return;
    queueTimer.current = setTimeout(() => { queueTimer.current = null; const f = queued.current; queued.current = null; f?.(); }, wait);
  };
  const next = settled(() => setI((n) => (n === at ? target(n) : n)));
  const skipTwo = settled(() => setI((n) => (n === at ? target(target(n)) : n)));
  const back = settled(() => setI((n) => (n === at ? Math.max(n - 1, 0) : n)));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current = []; }, [step]);
  useEffect(() => { if (step === "pay2") { try { localStorage.setItem("studylamb.offer2", "1"); } catch { /* ignore */ } } }, [step]);
  const locked = useRef(false);
  useEffect(() => { locked.current = false; }, [step, qi]);
  const counted = COUNTED.indexOf(step);
  const pct = counted >= 0 ? ((counted + 1) / (COUNTED.length + 1)) * 100 : 0;
  const showBar = counted >= 0 || step === "lesson";
  const LQ: { q: string; a: string[]; c: number; ok: string; s?: { t: string; u: string } }[] = qs ?? LESSON;
  const lessonPct = ((qi + (pick !== null ? 1 : 0)) / LQ.length) * 100;

  const days = (() => {
    if (whenDate) {
      const d = Math.ceil((new Date(`${whenDate}T00:00:00`).getTime() - Date.now()) / 86400000);
      if (Number.isFinite(d)) return Math.min(365, Math.max(1, d));
    }
    return whenIdx !== null ? WHEN[whenIdx].d : 14;
  })();
  const courseName = what.filter((w) => w !== "Something else").join(", ");
  const score = Math.min(60, 10 + know * 6 + right * 5);
  const goalDays = commit || days;

  const toggle = (list: string[], v: string, set: (x: string[]) => void) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const [prepping, setPrepping] = useState(0);
  const [fileErr, setFileErr] = useState("");
  // Copy the picked files first: clearing the input empties the live FileList, which used to drop every upload.
  const addFiles = async (list: FileList | null) => {
    const picked = list ? Array.from(list) : [];
    if (!picked.length) return;
    setFileErr("");
    setPrepping((n) => n + picked.length);
    const out: File[] = [];
    for (const f of picked) {
      try { out.push(await shrinkImage(f)); } catch { setFileErr(`Couldn't read ${f.name}. Try a different file.`); }
      setPrepping((n) => Math.max(0, n - 1));
    }
    setFiles((cur) => [...cur, ...out].slice(0, 12));
  };

  const createProfile = async () => {
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email.trim()) || pw.length < 6) return toast("Add your name, a real email, and a password with 6+ characters.");
    if (under13 || locked.current) return;
    locked.current = true;
    setBusy(true);
    const em = email.trim().toLowerCase();
    await studySignUp({ data: { email: em, password: pw, age: Number(age) } }).catch(() => null);
    let r = await supabase.auth.signInWithPassword({ email: em, password: pw });
    if (r.error) { await new Promise((ok) => setTimeout(ok, 1200)); r = await supabase.auth.signInWithPassword({ email: em, password: pw }); }
    setBusy(false);
    if (r.error) { locked.current = false; return toast.error("That email may already have an account. Try signing in."); }
    await supabase.auth.updateUser({ data: { name: name.trim(), age: age ? Number(age) : null, final_days: days, target_grade: [...grade].sort((a, b) => GRADES.indexOf(b) - GRADES.indexOf(a))[0] ?? "" } }).catch(() => null);
    try { localStorage.setItem("studylamb.onboarding", JSON.stringify({ name, what, days, know, grade, minutes, format })); } catch { /* ignore */ }
    next();
  };
  const finishAuth = async () => {
    if (locked.current) return;
    locked.current = true;
    try { localStorage.setItem("studylamb-onboarded", "1"); } catch { /* private browsing */ }
    if (files.length) {
      try {
        await persistPendingUpload({ files, courseName: courseName || undefined });
        const course = courseName ? `&course=${encodeURIComponent(courseName)}` : "";
        return nav({ to: "/start", search: { next: `/exams/new?pending=1${course}` }, replace: true });
      } catch { /* fall through to the plain handoff */ }
    }
    nav({ to: "/start", replace: true });
  };

  const Btn = ({ label, onClick, disabled, ghost }: { label: string; onClick: () => void; disabled?: boolean; ghost?: boolean }) => (
    <button type="button" className={`ob-btn${ghost ? " ghost" : ""}`} onClick={onClick} disabled={disabled}>{label}</button>
  );
  const Opt = ({ label, on, onClick, sub }: { label: string; on?: boolean; onClick: () => void; sub?: string }) => (
    <button type="button" className={`ob-opt${sub ? " split" : ""}${on ? " on" : ""}`} onClick={onClick}>{sub ? <><b>{label}</b><span>{sub}</span></> : label}</button>
  );

  let body: React.ReactNode = null;
  let foot: React.ReactNode = null;

  switch (step) {
    case "hi":
      body = <div className="ob-center"><div className="ob-bubble big">I'm Professor Lamby! Your new study buddy.</div><WaveClip /></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "big":
      body = <div className="ob-center"><div className="ob-bubble big">Big exams ahead? Let's hatch a plan to get you ready!</div><LambyClip name="idle" /></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "clip":
      body = <div className="ob-center"><LambyClip name="thumbsup" loop={false} /><div className="ob-sub">Let's get to know you!</div></div>;
      foot = <Btn label="CONTINUE" onClick={next} disabled />;
      break;
    case "what":
      body = (<><Lamby text="What are you studying? Pick all that apply." /><div className="ob-list">{WHAT.map((w) => <Opt key={w} label={w} on={what.includes(w)} onClick={() => toggle(what, w, setWhat)} />)}</div></>);
      foot = <Btn label="CONTINUE" onClick={next} disabled={!what.length} />;
      break;
    case "when":
      body = (<><Lamby text="When is your final?" /><div className="ob-list">{WHEN.map((w, n) => <Opt key={w.t} label={w.t} on={whenIdx === n && !whenDate} onClick={() => { setWhenIdx(n); setWhenDate(""); }} />)}</div><div className="ob-form"><DateField label="Exact date of your final" min={new Date().toISOString().slice(0, 10)} value={whenDate} onChange={setWhenDate} /></div><div className="ob-fine">Or pick the exact date.</div></>);
      foot = <Btn label="CONTINUE" onClick={next} disabled={whenIdx === null && !whenDate} />;
      break;
    case "know":
      body = (<><Lamby text="How prepared do you feel?" /><div className="ob-list">{KNOW.map((k) => <button type="button" key={k.t} className={`ob-opt bars${know === k.n ? " on" : ""}`} onClick={() => { setKnow(k.n); later(next, 700); }}><span className="ob-sig" aria-hidden>{[1, 2, 3, 4, 5].map((b) => <i key={b} className={b <= k.n ? "f" : ""} style={{ height: 6 + b * 3 }} />)}</span>{k.t}</button>)}</div></>);
      break;
    case "grade":
      body = (<><Lamby text="What grade are you aiming for?" /><div className="ob-list">{GRADES.map((g) => <Opt key={g} label={g} on={grade.includes(g)} onClick={() => setGrade([g])} />)}</div></>);
      foot = <Btn label="CONTINUE" onClick={next} disabled={!grade.length} />;
      break;
    case "time":
      body = (<><Lamby text="How much time can we study together each day?" /><div className="ob-list">{TIMES.map((m) => <Opt key={m} label={`${m} minutes`} on={minutes === m} onClick={() => setMinutes(m)} />)}</div></>);
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "opps":
      body = <div className="ob-center"><Lamby text={`That's ${days} ${days === 1 ? "opportunity" : "opportunities"} to get better before your final!`} /><div className="ob-bignum">{days}</div><div className="ob-sub">chances to practice, {minutes} minutes at a time</div></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "format":
      body = (<><Lamby text="What does your final look like?" /><div className="ob-list">{FORMATS.map((f) => <Opt key={f} label={f} on={format.includes(f)} onClick={() => toggle(format, f, setFormat)} />)}</div><div className="ob-fine">Pick all that apply</div></>);
      foot = <Btn label="CONTINUE" onClick={next} disabled={!format.length} />;
      break;
    case "upload":
      body = (<><Lamby text="Show me what you're studying!" /><div className="ob-drop" role="button" tabIndex={0} aria-label="Choose files to upload" onClick={() => fileRef.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current?.click(); } }}><Upload size={28} aria-hidden /><b>Upload notes, photos, PDFs, slides or study guides</b></div><input ref={fileRef} type="file" hidden multiple accept=".pdf,image/*,.docx,.txt,.md,text/plain,.pptx" onChange={(e) => { const l = e.target.files; void addFiles(l); e.target.value = ""; }} />{prepping > 0 && <div className="ob-fine" role="status">Getting your {prepping === 1 ? "file" : "files"} ready…</div>}{fileErr && <div className="ob-fine" role="alert">{fileErr}</div>}{files.length > 0 && <div className="ob-fine"><b>{files.length} {files.length === 1 ? "file" : "files"} added</b>: {files.slice(0, 2).map((f) => f.name).join(", ")}{files.length > 2 ? ` and ${files.length - 2} more` : ""}</div>}</>);
      foot = (<><Btn label="CONTINUE" onClick={next} disabled={!files.length || prepping > 0} /><Btn ghost label="SKIP FOR NOW" onClick={next} /></>);
      break;
    case "build":
      body = <div className="ob-center"><LambyClip name="think" /><div className="ob-sub big">Building your personalized study plan</div><div className="ob-sub">A little Lamby magic is happening!</div><div className="ob-spin" aria-hidden /></div>;
      break;
    case "roadmap": {
      const mid = Math.max(2, Math.round(days / 2));
      body = (<><Lamby text="Your personalized roadmap to finals day" /><ol className="ob-road"><li><b>Today</b><span>First study session and a baseline score</span></li><li><b>Day 2 to {Math.max(2, mid)}</b><span>{minutes} minutes a day on your weak spots</span></li><li><b>Day {mid + 1} to {Math.max(mid + 1, days - 1)}</b><span>Practice questions{format.length ? ` in your ${format.join(" and ").toLowerCase()} style` : ""}</span></li><li><b>Finals day{days > 1 ? `, day ${days}` : ""}</b><span>You're ready{grade ? `. Goal: ${grade}` : ""}</span></li></ol></>);
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    }
    case "start":
      body = (<><Lamby text="Let's see what you already know!" /><div className="ob-list"><button type="button" className="ob-opt tall" onClick={next}><b>Start from scratch</b><span>Learn the basics with me</span></button><button type="button" className="ob-opt tall" onClick={next}><b>Test my knowledge</b><span>Recommended</span></button></div></>);
      break;
    case "lesson": {
      const L = LQ[qi];
      body = (<><Lamby small text={pick === null ? personal ? "Questions from YOUR notes. Tap your answer." : "First study session. Tap your answer." : pick === L.c ? L.ok : "Not quite. Now you know!"} /><div className="ob-q">{L.q}</div><div className="ob-cite">{L.s ? <a href={L.s.u} target="_blank" rel="noopener noreferrer">Source: {L.s.t} ↗</a> : <span>From your own notes</span>}</div><div className="ob-list">{L.a.map((a, n) => <button type="button" key={a} disabled={pick !== null} className={`ob-opt${pick === n ? (n === L.c ? " right" : " wrong") : pick !== null && n === L.c ? " right" : ""}`} onClick={() => { if (locked.current || pick !== null) return; locked.current = true; setPick(n); if (n === L.c) setRight((r) => r + 1); }}>{a}</button>)}</div></>);
      foot = <Btn label={qi === LQ.length - 1 ? "FINISH" : "CONTINUE"} disabled={pick === null} onClick={() => { if (qi === LQ.length - 1) next(); else { setQi(qi + 1); setPick(null); } }} />;
      break;
    }
    case "done":
      body = <div className="ob-center"><Lamby text="You're officially a StudyLamb!" /><LambyClip name="cheer" sm /><div className="ob-stats"><div><b>+{10 + right * 5}</b><span>TOTAL XP</span></div><div><b>{Math.round((right / LQ.length) * 100)}%</b><span>ACCURACY</span></div></div></div>;
      foot = <Btn label="CLAIM XP" onClick={next} />;
      break;
    case "ready":
      body = <div className="ob-center"><Lamby text="Your initial exam readiness score. Look how much room we have to grow!" /><div className="ob-gauge" style={{ ["--p" as string]: `${score}%` }}><div><b>{score}</b><span>READINESS</span></div></div></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "ignite":
      body = <div className="ob-center"><Lamby text={lit ? "WHOOSH! Look at that!" : heat ? "More! More!" : "Let's get fired up!"} /><div className={`ob-igwrap${lit ? " lit" : ""}`}><button type="button" className="ob-ignite" disabled={lit} onClick={() => { if (locked.current) return; if (heat + 1 < 7) return setHeat(heat + 1); locked.current = true; setHeat(7); setLit(true); later(() => { setLit(false); setHeat(0); next(); }, 1500); }} aria-label="Tap to grow your streak flame"><span className="ob-flamegrow" key={heat} style={{ ["--s" as string]: String(1 + heat * 0.16) }}><Flame size={90} /></span></button>{lit && [0, 1, 2, 3, 4, 5, 6, 7].map((n) => <i key={n} className="ob-ember" style={{ ["--a" as string]: `${n * 45}deg`, animationDelay: `${n * 40}ms` }} />)}</div><div className="ob-sub">{lit ? "Your streak is on fire!" : heat ? "Keep tapping! Make it grow!" : "Tap the flame to grow your streak"}</div></div>;
      break;
    case "born":
      body = <div className="ob-center"><div className="ob-flamebig" aria-hidden><Flame size={64} /></div><div className="ob-bignum fire pop">1</div><div className="ob-sub big">day streak</div><div className="ob-sub">Every great achievement starts with day one!</div><div className="ob-week" aria-hidden>{["M", "T", "W", "T", "F", "S", "S"].map((d, n) => <span key={n} className={n === 0 ? "on" : ""} style={n === 0 ? { animationDelay: "700ms" } : undefined}>{d}</span>)}</div></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "commit":
      body = (<><Lamby text="Commit to studying until finals day!" /><div className="ob-list"><Opt label="Until my final" sub={`${days} ${days === 1 ? "day" : "days"}`} on={commit === 0 || commit === days} onClick={() => setCommit(0)} /><Opt label="Two weeks first" sub="14 days" on={commit === 14 && days !== 14} onClick={() => setCommit(14)} /><Opt label="One week first" sub="7 days" on={commit === 7 && days !== 7} onClick={() => setCommit(7)} /></div></>);
      foot = <Btn label="I'M COMMITTED" onClick={() => next()} />;
      break;
    case "bonus":
      body = <div className="ob-center"><Lamby text="A little something from my woolly wallet!" /><LambyClip name="celebrating" sm /><div className="ob-bignum">{WELCOME_GEMS}</div><div className="ob-sub">free BrainBucks</div></div>;
      foot = <Btn label="CLAIM" onClick={() => next()} />;
      break;
    case "age":
      body = (<><Lamby text="How old are you?" /><div className="ob-form"><input aria-label="Age" placeholder="Age" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} /></div><div className="ob-fine">We'll use this to tune your study plan to your level. It's never shown to other users.</div></>);
      foot = <Btn label="CONTINUE" onClick={() => { if (isUnder13(age)) markUnder13(); next(); }} disabled={!age || Number(age) < 5} />;
      break;
    case "profile":
      if (under13) {
        const sent = parent.state === "sent";
        body = sent
          ? <div className="ob-center"><Lamby text="Go get your grown-up!" /><div className="ob-sub">We emailed them. When they say yes, they'll make your account.</div></div>
          : (<><Lamby text="Ask a grown-up to help!" /><div className="ob-form"><input aria-label="Parent's email" placeholder="Parent's email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={parent.email} onChange={(e) => parent.setEmail(e.target.value)} /></div><div className="ob-fine">{parent.state === "failed" ? "We couldn't send the email. Please try again later." : "You're under 13, so a parent or guardian has to say yes first. We'll only use this email to ask them."}</div></>);
        foot = (<>{!sent && <Btn label={parent.state === "sending" ? "SENDING..." : "ASK MY PARENT"} onClick={parent.send} disabled={!parent.valid || parent.state === "sending"} />}<div className="ob-fine"><Link to="/privacy">Privacy Policy</Link>. <Link to="/auth">I already have an account</Link></div></>);
        break;
      }
      body = (<><Lamby text="Let's make it official!" /><div className="ob-form"><input aria-label="Name" placeholder="First name" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} /><input aria-label="Email" placeholder="Email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /><input aria-label="Password" placeholder="Create a password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div></>);
      foot = (<><Btn label={busy ? "CREATING..." : "CREATE PROFILE"} onClick={createProfile} disabled={busy} /><div className="ob-fine">By continuing you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>. <Link to="/auth">I already have an account</Link></div></>);
      break;
    case "boost":
      body = (
        <div className="ob-center ob-boost">
          <Lamby text="Your study boost is ready!" />
          <ul className="ob-boost-list" aria-label="What BrainBucks unlock">
            <li style={{ animationDelay: "0.3s" }}><Layers size={22} aria-hidden />Flashcards from your notes</li>
            <li style={{ animationDelay: "1.0s" }}><Headphones size={22} aria-hidden />Podcasts you can hear</li>
            <li style={{ animationDelay: "1.7s" }}><ClipboardCheck size={22} aria-hidden />Practice exams that adapt</li>
          </ul>
        </div>
      );
      foot = <Btn label="SEE MY BOOST" onClick={next} />;
      break;
    case "pay1":
      body = <div className="ob-center ob-pay"><Lamby text="Power up Lamby!" /><div className="ob-sub">You start with {WELCOME_GEMS} free BrainBucks. Get more any time for new study sets, podcasts and read-aloud.</div><BrainBucksPacks onPurchased={() => { paid.current = true; next(); }} /></div>;
      foot = <Btn ghost label="MAYBE LATER" onClick={next} />;
      break;
    case "pay2":
      body = <div className="ob-center ob-pay"><Lamby text="Two first-timer offers!" /><div className="ob-sub">Bonus BrainBucks, once, at the same price. Never shown again.</div><OfferPacks onPurchased={() => { paid.current = true; next(); }} /></div>;
      foot = <Btn ghost label="NO THANKS" onClick={next} />;
      break;
    case "mistakes":
      body = <div className="ob-center"><Lamby text="Even the smartest lambs make mistakes!" /><LambyClip name="read" sm /><ul className="ob-ach"><li><Check size={20} /> Every wrong answer shows me a weak spot</li><li><Check size={20} /> I bring those cards back sooner</li><li><Check size={20} /> Your plan gets smarter with every session</li></ul></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "remind": {
      // The reminder ask is a pop-up over the flow, not another screen to tap past.
      const pick = async (yes: boolean) => {
        markRemindersAsked();
        if (yes) {
          const r = await askForReminders(Number(minutes) || 15);
          if (r === "on") toast.success("Reminders are on. Lamby will nudge you gently.");
          else if (r === "denied") toast("Notifications are blocked by this phone. You can turn them on later in Settings.");
          else if (r === "unavailable") toast("This app version can't send reminders yet. Update StudyLamb to get them.");
        }
        next();
      };
      body = (<><div className="ob-center"><Lamby text="Almost ready!" /></div><RemindDialog open minutes={Number(minutes) || 15} onPick={(yes) => { void pick(yes); }} /></>);
      foot = <></>;
      break;
    }
    case "widget":
      body = <div className="ob-center"><Lamby text="Keep your finals countdown right on your home screen!" /><div className="ob-phone" aria-hidden><div className="ob-wgt"><img src="/lamby/professor-512.webp" alt="" /><div><b>{days} {days === 1 ? "day" : "days"} to finals</b><br />{goalDays} day streak goal</div></div></div></div>;
      foot = (<><Btn label="I'M IN" onClick={next} /><Btn ghost label="NOT NOW" onClick={skipTwo} /></>);
      break;
    case "widgethow":
      body = <div className="ob-center"><Lamby text="Here's how to add it. It takes 30 seconds!" /><ol className="ob-howto">{["Touch and hold an empty spot on your Home Screen until the apps wiggle.", "Tap the + button in the top left corner.", "Search for StudyLamb, or scroll down the list and tap it.", "Pick Cards due or Study streak, then tap Add Widget.", "Tap Done. Your finals countdown is now on your Home Screen."].map((t, n) => <li key={n}><span>{n + 1}</span><p>{t}</p></li>)}</ol><div className="ob-fine">Widgets show up after the app has been opened once.</div></div>;
      foot = <Btn label="GOT IT" onClick={next} />;
      break;
    case "welcome":
      body = <div className="ob-center"><Lamby text="Your plan is ready. Your goals are set. Let's do this!" /><LambyClip name="celebrating" /></div>;
      foot = <Btn label="LET'S GO" onClick={finishAuth} />;
      break;
  }

  const showBack = i > 2 && !["welcome", "build", "profile", "mistakes", "ignite", "born", "bonus", "boost", "pay1", "pay2", "lesson"].includes(step);

  return (
    <main id="main-content" className="ob-root" data-step={step}>
      <h1 className="sr-only">StudyLamb setup</h1>
      <div className="ob-top">
        {showBack ? <button type="button" className="ob-x" aria-label="Back" onClick={back}>‹</button> : <span className="ob-x" />}
        {showBar ? <div className="ob-bar" role="progressbar" aria-valuenow={Math.round(step === "lesson" ? lessonPct : pct)}><i style={{ width: `${step === "lesson" ? lessonPct : pct}%` }} /></div> : <div className="ob-bar ghost" />}
        {step === "profile" ? <button type="button" className="ob-x" aria-label="Close" onClick={back}><X size={20} /></button> : <span className="ob-x" />}
      </div>
      <div className="ob-body">{body}</div>
      <div className="ob-foot">{foot}</div>
    </main>
  );
}
