import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { X, Check, Bell, Flame, Sparkles } from "lucide-react";
import lamby from "@/assets/professor-lamby.png.asset.json";
import { supabase } from "@/integrations/supabase/client";
import { studySignUp } from "@/lib/hubl.functions";
import { WELCOME_GEMS } from "@/lib/gems";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Welcome · StudyLamb" },
      { name: "description", content: "Meet Professor Lamby and set up your study plan." },
    ],
  }),
  component: Onboarding,
});

type Step =
  | "hi" | "seven" | "clip" | "what" | "build" | "know" | "why" | "goal" | "cards" | "remind" | "widget" | "achieve"
  | "start" | "gauge" | "lesson" | "done" | "habit" | "ignite" | "born" | "streakgoal" | "bonus" | "age" | "profile" | "phone" | "friends" | "addfriend" | "welcome";

const FLOW: Step[] = ["hi", "seven", "clip", "what", "build", "know", "why", "goal", "cards", "remind", "widget", "achieve", "start", "gauge", "lesson", "done", "habit", "ignite", "born", "streakgoal", "bonus", "age", "profile", "phone", "friends", "addfriend", "welcome"];
const COUNTED: Step[] = ["what", "know", "why", "goal", "remind", "widget", "start"];

const WHAT = ["Psychology", "Biology", "History", "Math", "Nursing or medicine", "Language class", "Law or business", "Something else"];
const KNOW = [
  { t: "I'm brand new to it", n: 1 },
  { t: "I know a few basics", n: 2 },
  { t: "I can follow most of class", n: 3 },
  { t: "I know most of it", n: 4 },
  { t: "I'm cramming for an exam", n: 5 },
];
const WHY = [
  { t: "Pass an upcoming exam", e: "📝" },
  { t: "Raise my grade", e: "📈" },
  { t: "Remember more, forget less", e: "🧠" },
  { t: "Study with less stress", e: "😌" },
  { t: "Keep up with class", e: "🎒" },
  { t: "Just curious", e: "✨" },
];
const GOALS = [
  { m: 5, t: "Casual" },
  { m: 10, t: "Regular" },
  { m: 15, t: "Serious" },
  { m: 20, t: "Intense" },
];
const STREAKS = [7, 14, 30, 50];
const LESSON = [
  { q: "Which works better for remembering?", a: ["Re-reading your notes", "Testing yourself with flashcards"], c: 1, ok: "Yes! Recall beats re-reading." },
  { q: "The best time to review a card is...", a: ["Right when you're about to forget it", "Never, once is enough"], c: 0, ok: "Spot on. That's spaced review." },
  { q: "Studying 10 minutes a day vs. 70 minutes on Sunday?", a: ["10 minutes a day", "70 minutes on Sunday"], c: 0, ok: "Small and steady wins." },
  { q: "A card you got wrong should...", a: ["Be hidden forever", "Come back sooner"], c: 0 + 1, ok: "Right. Wrong answers are how you learn." },
];

function Lamby({ text, small }: { text: string; small?: boolean }) {
  return (
    <div className={`ob-lamby${small ? " small" : ""}`} role="status" aria-live="polite">
      <img key={text} className="ob-lamby-pic" src={lamby.url} alt="" aria-hidden />
      <div key={`${text}-b`} className="ob-bubble">{text}</div>
    </div>
  );
}

function Onboarding() {
  const nav = useNavigate();
  const [i, setI] = useState(0);
  const step = FLOW[i];
  const [what, setWhat] = useState("");
  const [know, setKnow] = useState(0);
  const [why, setWhy] = useState<string[]>([]);
  const [goal, setGoal] = useState(10);
  const [streak, setStreak] = useState(7);
  const [qi, setQi] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSigned(!!data.session));
  }, []);
  useEffect(() => {
    if (step !== "clip" && step !== "build") return;
    const t = setTimeout(() => setI((n) => n + 1), step === "clip" ? 2400 : 2200);
    return () => clearTimeout(t);
  }, [step]);
  useEffect(() => {
    if (step === "habit" || step === "ignite") return;
  }, [step]);

  const next = () => setI((n) => Math.min(n + 1, FLOW.length - 1));
  const back = () => setI((n) => Math.max(n - 1, 0));
  const counted = COUNTED.indexOf(step);
  const pct = counted >= 0 ? ((counted + 1) / (COUNTED.length + 1)) * 100 : 0;
  const showBar = counted >= 0 || step === "lesson";
  const lessonPct = ((qi + (pick !== null ? 1 : 0)) / LESSON.length) * 100;
  const cards = goal * 5;
  const startScore = know <= 1 ? 20 : know === 2 ? 40 : know === 3 ? 60 : 80;
  const savePhone = async () => {
    const digits = phone.replace(/[^0-9+]/g, "");
    if (digits.replace(/\D/g, "").length < 7) return toast("Enter a phone number, or tap Skip.");
    await supabase.auth.updateUser({ data: { phone_contact: digits } }).catch(() => null);
    next();
  };
  const invite = async () => {
    const text = "Study with me on StudyLamb! https://studylamb.waiwiser.com";
    try {
      if (navigator.share) await navigator.share({ title: "StudyLamb", text, url: "https://studylamb.waiwiser.com" });
      else { await navigator.clipboard.writeText(text); toast("Invite link copied. Paste it to a friend."); }
    } catch { /* cancelled */ }
    next();
  };
  const finishAuth = () => nav({ to: "/start", replace: true });

  const createProfile = async () => {
    if (!name.trim() || !email.includes("@") || pw.length < 6) return toast("Add your name, a real email, and a password with 6+ characters.");
    setBusy(true);
    await studySignUp({ data: { email, password: pw } }).catch(() => null);
    const r = await supabase.auth.signInWithPassword({ email, password: pw });
    setBusy(false);
    if (r.error) return toast.error("That email may already have an account. Try signing in.");
    await supabase.auth.updateUser({ data: { name: name.trim(), age: age ? Number(age) : null } }).catch(() => null);
    try { localStorage.setItem("studylamb.onboarding", JSON.stringify({ name, what, know, why, goal, streak })); } catch { /* ignore */ }
    next();
  };

  const Btn = ({ label, onClick, disabled, ghost }: { label: string; onClick: () => void; disabled?: boolean; ghost?: boolean }) => (
    <button type="button" className={`ob-btn${ghost ? " ghost" : ""}`} onClick={onClick} disabled={disabled}>{label}</button>
  );

  let body: React.ReactNode = null;
  let foot: React.ReactNode = null;

  switch (step) {
    case "hi":
      body = <div className="ob-center"><div className="ob-bubble big">Hi there! I'm Professor Lamby!</div><img className="ob-hero" src={lamby.url} alt="Professor Lamby" /></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "seven":
      body = <div className="ob-center"><div className="ob-bubble big">Just 7 quick questions, then your first lesson!</div><img className="ob-hero" src={lamby.url} alt="" aria-hidden /></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "clip":
      body = <div className="ob-center"><img className="ob-hero wiggle" src={lamby.url} alt="" aria-hidden /><div className="ob-sub">Lamby is getting a clipboard...</div></div>;
      foot = <Btn label="CONTINUE" onClick={next} disabled />;
      break;
    case "what":
      body = (<><Lamby text="What are you studying?" /><div className="ob-list">{WHAT.map((w) => <button type="button" key={w} className={`ob-opt${what === w ? " on" : ""}`} onClick={() => { setWhat(w); setTimeout(next, 220); }}>{w}</button>)}</div></>);
      break;
    case "build":
      body = <div className="ob-center"><img className="ob-hero wiggle" src={lamby.url} alt="" aria-hidden /><div className="ob-sub">Building your {what || "study"} plan...</div><div className="ob-spin" aria-hidden /></div>;
      break;
    case "know":
      body = (<><Lamby text={`How much ${what && what !== "Something else" ? what : "of it"} do you know?`} /><div className="ob-list">{KNOW.map((k) => <button type="button" key={k.t} className={`ob-opt bars${know === k.n ? " on" : ""}`} onClick={() => { setKnow(k.n); setTimeout(next, 220); }}><span className="ob-sig" aria-hidden>{[1, 2, 3, 4, 5].map((b) => <i key={b} className={b <= k.n ? "f" : ""} style={{ height: 6 + b * 3 }} />)}</span>{k.t}</button>)}</div></>);
      break;
    case "why":
      body = (<><Lamby text={why.length ? "Yay! I can help with that." : "Why are you studying?"} /><div className="ob-list">{WHY.map((w) => { const on = why.includes(w.t); return <button type="button" key={w.t} className={`ob-opt${on ? " on" : ""}`} onClick={() => setWhy(on ? why.filter((x) => x !== w.t) : [...why, w.t])}><span className="ob-emo" aria-hidden>{w.e}</span>{w.t}</button>; })}</div></>);
      foot = <Btn label="CONTINUE" onClick={next} disabled={!why.length} />;
      break;
    case "goal":
      body = (<><Lamby text="What's your daily study goal?" /><div className="ob-list">{GOALS.map((g) => <button type="button" key={g.m} className={`ob-opt split${goal === g.m ? " on" : ""}`} onClick={() => setGoal(g.m)}><b>{g.t}</b><span>{g.m} min / day</span></button>)}</div></>);
      foot = <Btn label="I'M COMMITTED" onClick={next} />;
      break;
    case "cards":
      body = <div className="ob-center"><Lamby text={`That's ${cards} cards in your first week!`} /><div className="ob-bignum">{cards}</div><div className="ob-sub">cards, one calm session a day</div></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "remind":
      body = <div className="ob-center"><Lamby text="I'll remind you to study." /><div className="ob-notif"><Bell size={22} /><div><b>StudyLamb</b><br />Time for today's {goal} minutes!</div></div></div>;
      foot = (<><Btn label="REMIND ME TO STUDY" onClick={async () => { try { if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission(); } catch { /* ignore */ } next(); }} /><Btn ghost label="NOT NOW" onClick={next} /></>);
      break;
    case "widget":
      body = <div className="ob-center"><Lamby text="I'll cheer you on from your home screen!" /><div className="ob-phone" aria-hidden><div className="ob-wgt"><img src={lamby.url} alt="" /><div><b>3 cards due</b><br />7 day streak</div></div></div></div>;
      foot = (<><Btn label="I'M IN" onClick={next} /><Btn ghost label="NOT NOW" onClick={next} /></>);
      break;
    case "achieve":
      body = <div className="ob-center"><Lamby text="Here's what you can do in 3 months!" /><ul className="ob-ach"><li><Check size={20} /> Remember what you study</li><li><Check size={20} /> Walk into exams calm</li><li><Check size={20} /> Make studying a habit</li></ul></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "start":
      body = (<><Lamby text="Where would you like to start?" /><div className="ob-list"><button type="button" className="ob-opt tall" onClick={next}><b>Start from scratch</b><span>Learn the basics with me</span></button><button type="button" className="ob-opt tall" onClick={next}><b>Find my level</b><span>Recommended</span></button></div></>);
      break;
    case "gauge":
      body = <div className="ob-center"><Lamby text={`Since you know ${know >= 3 ? "a lot" : "a little"}, let's start at Score ${startScore}.`} /><div className="ob-gauge" style={{ ["--p" as string]: `${startScore}%` }}><div><b>{startScore}</b><span>START SCORE</span></div></div></div>;
      foot = <Btn label="START LESSON 1" onClick={() => { setQi(0); setPick(null); setRight(0); next(); }} />;
      break;
    case "lesson": {
      const L = LESSON[qi];
      body = (<><Lamby small text={pick === null ? "Tap your answer." : pick === L.c ? L.ok : "Not quite. Now you know!"} /><div className="ob-q">{L.q}</div><div className="ob-list">{L.a.map((a, n) => <button type="button" key={a} disabled={pick !== null} className={`ob-opt${pick === n ? (n === L.c ? " right" : " wrong") : pick !== null && n === L.c ? " right" : ""}`} onClick={() => { setPick(n); if (n === L.c) setRight((r) => r + 1); }}>{a}</button>)}</div></>);
      foot = <Btn label={qi === LESSON.length - 1 ? "FINISH" : "CONTINUE"} disabled={pick === null} onClick={() => { if (qi === LESSON.length - 1) next(); else { setQi(qi + 1); setPick(null); } }} />;
      break;
    }
    case "done":
      body = <div className="ob-center"><Lamby text="You're a StudyLamb!" /><div className="ob-stats"><div><b>+{10 + right * 5}</b><span>TOTAL XP</span></div><div><b>{Math.round((right / LESSON.length) * 100)}%</b><span>ACCURACY</span></div></div></div>;
      foot = <Btn label="CLAIM XP" onClick={next} />;
      break;
    case "habit":
      body = <div className="ob-center"><Lamby text="Nice job! Now let's build a habit of studying every day." /><Flame size={96} className="ob-flame" /></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "ignite":
      body = <div className="ob-center"><Lamby text="Tap to ignite your streak!" /><button type="button" className="ob-ignite" onClick={next} aria-label="Ignite streak"><Flame size={90} /></button></div>;
      break;
    case "born":
      body = <div className="ob-center"><div className="ob-bignum fire">1</div><div className="ob-sub big">day streak. A streak is born!</div><div className="ob-week" aria-hidden>{["M", "T", "W", "T", "F", "S", "S"].map((d, n) => <span key={n} className={n === 0 ? "on" : ""}>{d}</span>)}</div></div>;
      foot = <Btn label="CONTINUE" onClick={next} />;
      break;
    case "streakgoal":
      body = (<><Lamby text="Let's set a streak goal!" /><div className="ob-list">{STREAKS.map((d) => <button type="button" key={d} className={`ob-opt split${streak === d ? " on" : ""}`} onClick={() => setStreak(d)}><b>{d} days</b><span>{d === 7 ? "Good start" : d === 14 ? "Solid" : d === 30 ? "Strong" : "Legend"}</span></button>)}</div></>);
      foot = <Btn label="COMMIT" onClick={next} />;
      break;
    case "bonus":
      body = <div className="ob-center"><Lamby text={`Here are ${WELCOME_GEMS} BrainBucks to start you off!`} /><Sparkles size={88} className="ob-flame" /><div className="ob-bignum">{WELCOME_GEMS}</div></div>;
      foot = <Btn label="CLAIM" onClick={() => (signed ? setI(FLOW.indexOf("friends")) : next())} />;
      break;
    case "age":
      body = (<><Lamby text="How old are you?" /><div className="ob-form"><input aria-label="Age" placeholder="Age" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, "").slice(0, 3))} /></div><div className="ob-fine">Only used to tailor tips. It is never shown to anyone.</div></>);
      foot = <Btn label="CONTINUE" onClick={next} disabled={!age || Number(age) < 5} />;
      break;
    case "phone":
      body = (<><Lamby text="Want study reminders and help finding friends by phone number?" /><div className="ob-form"><input aria-label="Phone number" placeholder="Phone number" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div><div className="ob-fine">Optional. We only use it to help friends find you. We never text marketing.</div></>);
      foot = (<><Btn label="CONTINUE" onClick={savePhone} /><Btn ghost label="SKIP" onClick={next} /></>);
      break;
    case "friends":
      body = <div className="ob-center"><Lamby text="Studying is better with friends. Let's find some!" /><div className="ob-bignum">👯</div><div className="ob-sub">Send a friend an invite link</div></div>;
      foot = (<><Btn label="FIND FRIENDS" onClick={next} /><Btn ghost label="NOT NOW" onClick={next} /></>);
      break;
    case "addfriend":
      body = <div className="ob-center"><Lamby text="Share StudyLamb with your first friend." /><div className="ob-notif"><div><b>studylamb.waiwiser.com</b><br />Tap below to text, message or copy it.</div></div></div>;
      foot = (<><Btn label="SHARE LINK" onClick={invite} /><Btn ghost label="SKIP" onClick={next} /></>);
      break;
    case "profile":
      body = (<><Lamby text="Don't lose your progress! Let's create a profile." /><div className="ob-form"><input aria-label="Name" placeholder="First name" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} /><input aria-label="Email" placeholder="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /><input aria-label="Password" placeholder="Create a password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></div></>);
      foot = (<><Btn label={busy ? "CREATING..." : "CREATE PROFILE"} onClick={createProfile} disabled={busy} /><div className="ob-fine">By continuing you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>. <Link to="/auth">I already have an account</Link></div></>);
      break;
    case "welcome":
      body = <div className="ob-center"><Lamby text={`Welcome${name ? `, ${name}` : ""}! Your profile is ready.`} /><img className="ob-hero" src={lamby.url} alt="" aria-hidden /></div>;
      foot = <Btn label="CONTINUE" onClick={finishAuth} />;
      break;
  }

  const showBack = i > 2 && step !== "welcome" && step !== "phone" && step !== "friends" && step !== "addfriend" && step !== "build" && step !== "profile";

  return (
    <div className="ob-root" data-step={step}>
      <div className="ob-top">
        {showBack ? <button type="button" className="ob-x" aria-label="Back" onClick={back}>‹</button> : <span className="ob-x" />}
        {showBar ? <div className="ob-bar" role="progressbar" aria-valuenow={Math.round(step === "lesson" ? lessonPct : pct)}><i style={{ width: `${step === "lesson" ? lessonPct : pct}%` }} /></div> : <div className="ob-bar ghost" />}
        {step === "profile" ? <button type="button" className="ob-x" aria-label="Close" onClick={back}><X size={20} /></button> : <span className="ob-x" />}
      </div>
      <div className="ob-body">{body}</div>
      <div className="ob-foot">{foot}</div>
    </div>
  );
}
