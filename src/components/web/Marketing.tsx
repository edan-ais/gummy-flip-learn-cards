import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Apple, Play } from "lucide-react";
import { BrandLogo } from "@/components/study/BrandLogo";
import { APP_STORE_LIVE, APP_STORE_URL, GOOGLE_PLAY_URL } from "@/lib/stores";

/** Look of the website's front pages (welcome and download). Browser only: the installed apps never render these. */
export const MARKETING_CSS = `
html:not(.is-native) body{overflow-x:hidden}
.web-landing{--mk:#5b3fd0;--mk-deep:#432ba3;--mk-ink:#3c3c3c;--mk-soft:#6b6b6b;--mk-line:#e5e5e5;--mk-blue:#2f6cb3;width:100vw;margin-left:calc(50% - 50vw);background:#fff;color:var(--mk-ink);font-family:Lexend,system-ui,sans-serif;min-height:100vh}
.wl-wrap{max-width:1020px;margin:0 auto;padding:0 24px}
.wl-navbar{position:sticky;top:var(--banner-h,0px);z-index:40;background:#fff;border-bottom:2px solid transparent;transition:border-color .2s}
.wl-navbar[data-stuck="true"]{border-bottom-color:var(--mk-line)}
.wl-nav{display:flex;align-items:center;justify-content:space-between;height:70px}
.wl-brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:28px;letter-spacing:-.5px;color:var(--mk);text-decoration:none;text-transform:lowercase}
.wl-brand img{width:42px;height:42px;border-radius:50%}
.wl-navlinks{display:flex;align-items:center;gap:24px}
.wl-link{font-weight:700;font-size:15px;letter-spacing:.8px;text-transform:uppercase;color:#8a8a8a;text-decoration:none;min-height:44px;display:inline-flex;align-items:center;transition:color .15s}
.wl-link:hover{color:var(--mk)}
.wl-hero{display:grid;grid-template-columns:1fr 1fr;gap:56px;align-items:center;min-height:calc(100vh - 70px - 84px - var(--banner-h,0px));padding:40px 0}
.wl-hero-copy{display:flex;flex-direction:column;align-items:center;text-align:center}
.wl-hero-sub{font-size:17px;line-height:1.5;margin:0 0 28px;max-width:34ch;color:var(--mk-ink);opacity:.78}
.wl-hero h1{font-size:clamp(26px,3.2vw,34px);line-height:1.3;margin:0 0 16px;font-weight:700;color:var(--mk-ink);max-width:16ch}
.wl-cta{display:flex;flex-direction:column;gap:12px;width:100%;max-width:330px}
.wl-btn{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 24px;border-radius:16px;font-weight:700;font-size:15px;letter-spacing:.8px;text-transform:uppercase;text-decoration:none;transition:transform .08s,box-shadow .08s,filter .15s;cursor:pointer}
.wl-btn.primary{background:var(--mk);color:#fff;box-shadow:0 4px 0 var(--mk-deep)}
.wl-btn.ghost{background:#fff;color:var(--mk-blue);border:2px solid var(--mk-line);box-shadow:0 2px 0 var(--mk-line)}
.wl-btn.light{background:#fff;color:var(--mk);box-shadow:0 4px 0 #d9ccff}
.wl-btn:hover{filter:brightness(1.06)}
.wl-btn.ghost:hover{filter:none;background:#f7f7f7}
.wl-btn:active{transform:translateY(4px);box-shadow:none}
.wl-btn:focus-visible,.wl-link:focus-visible,.wl-store:focus-visible,.wl-pause:focus-visible{outline:3px solid var(--mk-blue);outline-offset:3px}
.wl-clip{display:flex;flex-direction:column;align-items:center;gap:14px}
.wl-clip video,.wl-clip img{width:100%;max-width:400px;aspect-ratio:1/1;border-radius:50%;object-fit:cover;background:#c3a8f5;display:block}
.wl-pause{min-height:44px;padding:0 16px;border-radius:12px;border:2px solid var(--mk-line);background:#fff;color:var(--mk-soft);font-weight:700;font-size:13px;letter-spacing:.6px;text-transform:uppercase;font-family:inherit;cursor:pointer}
.wl-strip{border-top:2px solid var(--mk-line);border-bottom:2px solid var(--mk-line)}
.wl-strip ul{list-style:none;margin:0;padding:0;display:flex;justify-content:space-between;gap:20px;height:80px;align-items:center;overflow-x:auto;scrollbar-width:none}
.wl-strip li{display:flex;align-items:center;gap:10px;font-weight:700;font-size:15px;letter-spacing:.8px;text-transform:uppercase;color:#8a8a8a;white-space:nowrap}
.wl-strip img{width:38px;height:38px;border-radius:50%;object-fit:cover}
.wl-row{display:grid;grid-template-columns:1fr 1fr;gap:56px;align-items:center;padding:72px 0}
.wl-row:nth-of-type(even) .wl-clip{order:-1}
.wl-row h2{font-size:clamp(32px,4.6vw,48px);line-height:1.15;margin:0 0 20px;font-weight:800;color:var(--mk);text-transform:lowercase;letter-spacing:-.5px}
.wl-row p{font-size:17px;line-height:1.6;margin:0;color:var(--mk-soft);max-width:44ch}
.wl-row .wl-clip video,.wl-row .wl-clip img{max-width:340px}
.wl-any{text-align:center;padding:80px 0;border-top:2px solid var(--mk-line)}
.wl-any h1,.wl-any h2{font-size:clamp(34px,5.4vw,64px);line-height:1.1;margin:0 0 16px;font-weight:800;color:var(--mk);text-transform:lowercase;letter-spacing:-1px}
.wl-any .wl-clip video{max-width:220px}
.wl-any p{font-size:17px;line-height:1.6;color:var(--mk-soft);max-width:48ch;margin:0 auto 32px}
.wl-stores{display:flex;flex-wrap:wrap;gap:16px;justify-content:center}
.wl-store{display:inline-flex;align-items:center;gap:14px;min-width:230px;min-height:68px;padding:0 24px;border-radius:16px;border:2px solid var(--mk-line);box-shadow:0 4px 0 var(--mk-line);background:#fff;color:var(--mk-ink);text-decoration:none;text-align:left;transition:transform .08s,box-shadow .08s,background .15s}
a.wl-store:hover{background:#f7f7f7}
a.wl-store:active{transform:translateY(4px);box-shadow:none}
.wl-store svg{color:var(--mk);flex:none}
.wl-store small{display:block;font-size:12px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:#8a8a8a}
.wl-store strong{display:block;font-size:19px;font-weight:800}
.wl-store[aria-disabled="true"]{box-shadow:none;background:#f7f7f7;color:#8a8a8a}
.wl-store[aria-disabled="true"] svg{color:#b0b0b0}
.wl-steps{list-style:none;margin:0;padding:0 0 80px;display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.wl-steps li{border:2px solid var(--mk-line);border-radius:16px;padding:24px}
.wl-steps b{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--mk);color:#fff;font-weight:800;margin-bottom:14px}
.wl-steps h3{margin:0 0 6px;font-size:19px;font-weight:800}
.wl-steps p{margin:0;font-size:16px;line-height:1.5;color:var(--mk-soft)}
.wl-final{background:var(--mk);color:#fff;text-align:center;padding:88px 24px}
.wl-final h2{font-size:clamp(34px,5.4vw,64px);line-height:1.1;margin:0 auto 32px;font-weight:800;text-transform:lowercase;letter-spacing:-1px;max-width:14ch}
.wl-final .wl-btn{min-width:260px}
.wl-foot{background:var(--mk-deep);color:#fff;padding:40px 24px 48px}
.wl-foot nav{max-width:1020px;margin:0 auto;display:flex;flex-wrap:wrap;gap:8px 28px;justify-content:center}
.wl-foot a{color:#fff;text-decoration:none;font-weight:600;font-size:15px;display:inline-flex;align-items:center;min-height:44px;opacity:.9}
.wl-foot a:hover{opacity:1;text-decoration:underline}
@media (max-width:760px){
.wl-brand{font-size:22px}.wl-brand img{width:36px;height:36px}
.wl-navlinks{gap:14px}.wl-link{font-size:13px}.wl-link.wl-wide{display:none}
.wl-hero{grid-template-columns:1fr;gap:24px;min-height:0;padding:24px 0 40px}
.wl-hero .wl-clip video{max-width:260px}
.wl-row{grid-template-columns:1fr;gap:24px;padding:48px 0;text-align:center}
.wl-row p{margin:0 auto}
.wl-row .wl-clip{order:-1}.wl-row .wl-clip video,.wl-row .wl-clip img{max-width:220px}
.wl-steps{grid-template-columns:1fr}
.wl-any{padding:56px 0}
}
@media (prefers-reduced-motion:reduce){.wl-btn,.wl-store{transition:none}}
`;

export function MktNav() {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const on = () => setStuck(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <div className="wl-navbar" data-stuck={stuck}>
      <div className="wl-wrap">
        <nav className="wl-nav" aria-label="Main">
          <Link to="/" className="wl-brand"><BrandLogo compact /> StudyLamb</Link>
          <div className="wl-navlinks">
            <Link to="/download" className="wl-link wl-wide">Get the app</Link>
            <Link to="/auth" className="wl-link">Sign in</Link>
          </div>
        </nav>
      </div>
    </div>
  );
}

export function MktFooter() {
  return (
    <footer className="wl-foot">
      <nav aria-label="Footer">
        <Link to="/download">Get the app</Link>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/support">Support</Link>
        <Link to="/accessibility">Accessibility</Link>
      </nav>
    </footer>
  );
}

/** Google Play and App Store badges. APP_STORE_LIVE switches the iPhone badge between a link and a "coming soon" label. */
export function StoreBadges() {
  return (
    <div className="wl-stores">
      <a className="wl-store" href={GOOGLE_PLAY_URL} target="_blank" rel="noopener noreferrer">
        <Play size={30} fill="currentColor" aria-hidden />
        <span><small>Get it on</small><strong>Google Play</strong></span>
      </a>
      {APP_STORE_LIVE ? (
        <a className="wl-store" href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">
          <Apple size={30} aria-hidden />
          <span><small>Download on the</small><strong>App Store</strong></span>
        </a>
      ) : (
        <div className="wl-store" aria-disabled="true">
          <Apple size={30} aria-hidden />
          <span><small>Coming soon</small><strong>iPhone and iPad</strong></span>
        </div>
      )}
    </div>
  );
}

/** A short looping Professor Lamby clip in a circle. It plays only while on screen, never for visitors who
 *  prefer reduced motion, and `controls` adds the visible pause button. */
export function LambyClip({ name, label, controls = false, eager = false }: { name: string; label: string; controls?: boolean; eager?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setPaused(true); return; }
    if (paused) { v.pause(); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) void v.play().catch(() => {}); else v.pause();
    }, { threshold: 0.3 });
    io.observe(v);
    return () => io.disconnect();
  }, [paused]);
  return (
    <div className="wl-clip">
      <video ref={ref} src={`/lamby/${name}.mp4`} poster={`/lamby/${name}.jpg`} width={700} height={700} muted loop playsInline preload={eager ? "auto" : "none"} aria-label={label} />
      {controls && (
        <button type="button" className="wl-pause" onClick={() => setPaused((p) => !p)} aria-pressed={paused}>{paused ? "Play animation" : "Pause animation"}</button>
      )}
    </div>
  );
}
