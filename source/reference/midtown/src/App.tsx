import { useCallback, useEffect, useRef, useState } from "react";
import { createEngine, DURATION, Engine, Look, Mode, Quality, Stats } from "./city/engine";
import { cn } from "./utils/cn";

const MODES: [Mode, string][] = [["film", "Film"], ["street", "Avenue"], ["roofs", "Rooftops"], ["plan", "Overhead"], ["free", "Free orbit"]];
const LOOKS: [Look, string][] = [["morning", "Morning"], ["golden", "Golden hour"], ["night", "Night"]];
const QUALITIES: [Quality, string][] = [["fast", "Fast"], ["high", "High"], ["ultra", "Ultra"]];

function Group<T extends string>({ label, items, value, onChange }: { label: string; items: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-white/10 bg-black/45 p-1 backdrop-blur-md" role="group" aria-label={label}>
      {items.map(([k, name]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          aria-pressed={value === k}
          className={cn(
            "cursor-pointer whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-medium tracking-wide sm:px-3 text-white/70 transition hover:text-white",
            value === k && "bg-white text-neutral-900 hover:text-neutral-900"
          )}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const scrub = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLSpanElement>(null);
  const [progress, setProgress] = useState({ p: 0, label: "Loading" });
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<Mode>("film");
  const [look, setLook] = useState<Look>("morning");
  const [quality, setQuality] = useState<Quality>("high");
  const [playing, setPlaying] = useState(true);
  const [ui, setUi] = useState(true);

  useEffect(() => {
    let dead = false;
    let mine: Engine | null = null;
    createEngine(host.current!, (p, label) => !dead && setProgress({ p, label }))
      .then((e) => {
        if (dead) return e.dispose();
        mine = engine.current = e;
        setStats(e.stats);
        e.onAutoQuality(setQuality);
        e.onTick((t) => {
          if (scrub.current) scrub.current.value = String(t);
          if (clock.current) clock.current.textContent = `00:${t.toFixed(1).padStart(4, "0")}`;
        });
        (window as unknown as { city: Engine }).city = e;
      })
      .catch((err) => {
        console.error(err);
        setError("This scene needs WebGL 2. Try a recent desktop browser with hardware acceleration turned on.");
      });
    return () => {
      dead = true;
      mine?.dispose();
      engine.current = null;
    };
  }, []);

  const changeMode = useCallback((m: Mode) => {
    setMode(m);
    engine.current?.setMode(m);
  }, []);
  const changeLook = useCallback((l: Look) => {
    setLook(l);
    engine.current?.setLook(l);
  }, []);
  const togglePlay = useCallback(() => {
    setPlaying((p) => {
      engine.current?.setPlaying(!p);
      return !p;
    });
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "h" || e.key === "H") setUi((v) => !v);
      else if (/^[1-5]$/.test(e.key)) changeMode(MODES[+e.key - 1][0]);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [togglePlay, changeMode]);

  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  const iconBtn = "cursor-pointer rounded-full border border-white/10 bg-black/45 px-3 py-2 text-xs font-medium text-white/80 backdrop-blur-md transition hover:bg-white hover:text-neutral-900";

  return (
    <main className="fixed inset-0 overflow-hidden bg-black font-sans text-white select-none">
      <div ref={host} className="absolute inset-0 touch-none" />

      {!stats && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-6 bg-[#0b0a09] px-8 text-center">
          <p className="text-3xl font-light tracking-[0.35em] sm:text-5xl">MIDTOWN</p>
          {error ? (
            <p className="max-w-md text-sm text-amber-200/90">{error}</p>
          ) : (
            <>
              <div className="h-px w-64 overflow-hidden bg-white/15">
                <div className="h-full bg-amber-200 transition-all duration-300" style={{ width: `${progress.p * 100}%` }} />
              </div>
              <p className="text-xs tracking-widest text-white/50 uppercase">{progress.label}…</p>
            </>
          )}
        </div>
      )}

      {stats && (
        <div className={cn("pointer-events-none absolute inset-0 z-10 flex flex-col justify-between transition-opacity duration-500", !ui && "invisible opacity-0")}>
          <header className="flex flex-wrap items-start justify-between gap-3 bg-gradient-to-b from-black/60 to-transparent p-4 pb-10 sm:p-6 sm:pb-12">
            <div>
              <h1 className="text-xl font-light tracking-[0.35em] sm:text-2xl">MIDTOWN</h1>
              <p className="mt-1 text-[11px] tracking-wider text-white/60">
                {(stats.tris / 1e6).toFixed(1)}M triangles · {stats.people.toLocaleString()} people · {stats.cars} vehicles · built entirely in code
              </p>
            </div>
            <div className="pointer-events-auto flex flex-wrap gap-2">
              <Group label="Time of day" items={LOOKS} value={look} onChange={changeLook} />
              <Group
                label="Quality"
                items={QUALITIES}
                value={quality}
                onChange={(q) => {
                  setQuality(q);
                  engine.current?.setQuality(q);
                }}
              />
            </div>
          </header>

          <footer className="flex flex-col items-center gap-3 bg-gradient-to-t from-black/70 to-transparent p-4 pt-12 sm:p-6 sm:pt-16">
            {mode === "film" ? (
              <div className="pointer-events-auto flex w-full max-w-xl items-center gap-3">
                <button onClick={togglePlay} className={cn(iconBtn, "w-20")}>{playing ? "Pause" : "Play"}</button>
                <input
                  ref={scrub}
                  type="range"
                  min={0}
                  max={DURATION}
                  step={0.01}
                  defaultValue={0}
                  aria-label="Shot timeline"
                  onChange={(e) => engine.current?.seek(+e.target.value)}
                  className="h-1 flex-1 cursor-pointer accent-amber-200"
                />
                <span ref={clock} className="w-14 text-right font-mono text-xs text-white/70">00:00.0</span>
              </div>
            ) : (
              <p className="text-[11px] tracking-wider text-white/60">Drag to orbit · scroll to zoom · right-drag to pan</p>
            )}
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2">
              <Group label="Camera" items={MODES} value={mode} onChange={changeMode} />
              {mode !== "film" && <button onClick={togglePlay} className={iconBtn}>{playing ? "Freeze" : "Resume"}</button>}
              <button onClick={() => engine.current?.snapshot()} className={iconBtn}>Save still</button>
              <button onClick={fullscreen} className={iconBtn}>Fullscreen</button>
              <button onClick={() => setUi(false)} className={iconBtn}>Hide UI (H)</button>
            </div>
            <p className="text-[10px] text-white/35">
              Shot after “Cinematic City” by Abrar Ahmed (@wired_sloth) · layout and camera from Prithvi-Web/cinematic-city-blender
            </p>
          </footer>
        </div>
      )}
      {!ui && (
        <button onClick={() => setUi(true)} className={cn(iconBtn, "absolute right-4 bottom-4 z-10 opacity-40 hover:opacity-100")}>Show UI</button>
      )}
    </main>
  );
}
