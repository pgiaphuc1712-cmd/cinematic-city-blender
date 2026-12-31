/**
 * HUD. DOM, not canvas: it costs nothing to re-render, it stays crisp at any resolution, and
 * it is the only layer that can be debugged in the inspector.
 *
 * HUD discipline is subtraction (RESEARCH.md §2) — so the default readout is speed, gear, the
 * nitrous meter and the Time Cut meter. Everything else appears when it is relevant, or when
 * the dev overlay is on.
 */

import { CAR_IDS } from '../core/cars.ts';
import { WEATHER, WEATHER_IDS, type WeatherId } from '../game/weather.ts';
import { CAMERA_VIEWS } from '../game/camera.ts';
import { SETTING_ROWS, clonePreset, sanitize, type QualityPreset, type SettingRow, TIERS } from '../render/quality.ts';

import type { LapRecord } from '../game/records.ts';

export interface HudData {
  kmh: number; rpm: number; redline: number; gear: number;
  nitrous: number; timeCut: number; timeCutCharge: number;
  drift: number; slip: number; offTrack: boolean;
  lap: number; lapProgress: number; fps: number;
  camera: string; car: string; weather: string; padName?: string;
  pad: boolean; backend: string; tris: number; calls: number; drawn?: number;
  /** race standing, when there is a field on the circuit */
  position?: { p: number; n: number };
  /** metres back to the leader */
  gapTo?: number;
  lapNumber?: number;
  totalLaps?: number;
  /** seconds on the lap in progress */
  lapTime?: number;
  /** 3/2/1 red lights, 0 = GO, -1 = not starting */
  lights?: number;
  phase?: 'grid' | 'countdown' | 'racing' | 'finished';
  /** a car-to-car hit happened this frame */
  contact?: boolean;
  /** seconds lost against the stored best lap; null when no record exists yet */
  toPb?: number | null;
  results?: { entry: { name: string; lap: number; best: number | null }; pos: number; gap: string }[] | null;
}

/** 0:09.500 style, and a fixed width so the digits do not shuffle as they tick */
const fmtClock = (s: number | null): string => {
  if (s === null || !Number.isFinite(s) || s <= 0) return '--:--.---';
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(3)}`;
};

export interface Hud {
  update(d: HudData): void;
  onSelectWeather(cb: (w: WeatherId) => void): void;
  onSelectCar(cb: (id: string) => void): void;
  onQuality(cb: (q: (typeof TIERS)[number]) => void): void;
  /** show the tier the app actually booted with, so the select never lies */
  setTier(t: (typeof TIERS)[number]): void;
  onTimeOfDay(cb: (v: number) => void): void;
  /** Build the per-feature graphics rows. Call once. */
  mountSettings(preset: QualityPreset): void;
  /** Push a tier's values into the widgets after the player changes tier. */
  syncSettings(preset: QualityPreset): void;
  /** Fires with a full mutated preset whenever the player touches any graphics row. */
  onSettings(cb: (p: QualityPreset) => void): void;
  onAudio(cb: (on: boolean) => void): void;
  /** collapse the settings rail for a clean screen; returns the new state */
  toggleRail(): boolean;
  /**
   * Show the stored best lap for the selected car. `isNew` flashes the row — a lap time on its own
   * never tells the player that a lap mattered, and without this the record would be invisible
   * until the results screen, by which point the lap that set it is forgotten.
   */
  setBestLap(rec: LapRecord | null, isNew: boolean): void;
  setDev(on: boolean): void;
  toast(msg: string, ms?: number): void;
}

const fmt = (s: number) => {
  if (!s) return '--:--.---';
  const m = Math.floor(s / 60);
  const r = s - m * 60;
  return `${m}:${r.toFixed(3).padStart(6, '0')}`;
};

export function createHud(root = document.body): Hud {
  const el = (id: string, cls: string, html = '') => {
    const d = document.createElement('div');
    d.id = id;
    d.className = cls;
    d.innerHTML = html;
    root.appendChild(d);
    return d;
  };

  // ── bottom-right speed cluster
  el('hud-cluster', 'cluster', `
    <div class="drift" id="hud-drift"><span class="dl">DRIFT</span><b id="hud-drift-v"></b></div>
    <div class="row">
      <div class="speed"><span id="hud-kmh">0</span><i>km/h</i></div>
      <div class="gear" id="hud-gear">N</div>
    </div>
    <div class="rpm"><i id="hud-rpm"></i><em id="hud-redline"></em></div>
    <div class="meters">
      <div class="meter nit"><label>NITROUS</label><span id="hud-nit"></span></div>
      <div class="meter cut"><label>TIME CUT</label><span id="hud-cut"></span><u id="hud-cut-c"></u></div>
    </div>`);

  // ── top-left lap / condition
  el('hud-lapbox', 'lap', `
    <div class="lapline"><b id="hud-lap">--:--.---</b><small id="hud-prog"></small></div>
    <div class="posline"><b id="hud-pos">P1</b><small id="hud-gap"></small></div>
    <div class="lapcount"><span id="hud-lapno">LAP 1/3</span><small id="hud-cur">--:--.---</small></div>
    <div class="pbline" id="hud-pbline"><span>PB</span><b id="hud-pb">--:--.---</b><small id="hud-pbnote"></small></div>
    <div class="cond" id="hud-cond"></div>
    <div class="warn" id="hud-warn"></div>`);

  // ── bottom-left control legend
  el('hud-keys', 'keys', `
    <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive · <kbd>Space</kbd> handbrake</div>
    <div><kbd>Shift</kbd> nitrous · <kbd>E</kbd> Time Cut · <kbd>C</kbd> camera · <kbd>R</kbd> restart · <kbd>Esc</kbd> pause · <kbd>Tab</kbd> settings rail</div>
    <div class="padoff" id="hud-pad">gamepad: not detected</div>`);

  // ── dev overlay (toggle with backtick)
  const dev = el('hud-dev', 'dev', `
    <span id="hud-fps"></span>
    <span id="hud-backend"></span>
    <span id="hud-draw"></span>
    <span id="hud-cam"></span>`);

  // ── settings rail
  el('hud-rail', 'rail', `
    <label>Car <select id="sel-car">${CAR_IDS.map((c) => `<option value="${c}">${c}</option>`).join('')}</select></label>
    <label>Weather <select id="sel-weather">${WEATHER_IDS.map((w) => `<option value="${w}">${WEATHER[w].label}</option>`).join('')}</select></label>
    <label>Graphics <select id="sel-q">${TIERS.map((q) => `<option value="${q}">${q}</option>`).join('')}</select></label>
    <label>Time of day <input id="rng-tod" type="range" min="0" max="1" step="0.01" value="0.82"></label>
    <label class="chk"><input id="chk-audio" type="checkbox" checked> audio</label>
    <label class="chk"><input id="chk-dev" type="checkbox"> dev overlay</label>
    <div class="sec">Graphics detail</div>
    <div id="gfx-rows" class="gfx-rows"></div>
    <div class="whhint" id="hud-whhint"></div>`);

  const q = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const kmhEl = q('hud-kmh'), gearEl = q('hud-gear'), rpmEl = q('hud-rpm'), redEl = q('hud-redline');
  const nitEl = q('hud-nit'), cutEl = q('hud-cut'), cutCEl = q('hud-cut-c');
  const driftEl = q('hud-drift'), driftV = q('hud-drift-v');
  const resultEl = document.createElement('div');
  resultEl.className = 'results';
  root.appendChild(resultEl);
  // Re-triggered by removing the class and forcing a reflow: a state flag alone would only fire the
  // animation the first time and then sit silent on every later hit.
  const flashEl = document.createElement('div');
  flashEl.className = 'flash';
  root.appendChild(flashEl);
  const lightsEl = document.createElement('div');
  lightsEl.className = 'lights';
  root.appendChild(lightsEl);
  const lapEl = q('hud-lap'), progEl = q('hud-prog'), condEl = q('hud-cond'), warnEl = q('hud-warn');
  const posEl = q('hud-pos'), gapEl = q('hud-gap');
  const lapNoEl = q('hud-lapno'), curEl = q('hud-cur');
  const padEl = q('hud-pad'), fpsEl = q('hud-fps'), beEl = q('hud-backend'), drawEl = q('hud-draw'), camEl = q('hud-cam');
  const whHint = q('hud-whhint');
  const speedEl = kmhEl.parentElement as HTMLElement;

  let devOn = false;
  let lastToast = 0;

  // ── graphics rows ───────────────────────────────────────────────────────────────────
  // The preset the player is editing. Every tier loads into it, so picking Ultra and then
  // moving one slider keeps Ultra as the starting point and just detaches the label.
  let editing: QualityPreset = clonePreset('high');
  let settingsCb: ((p: QualityPreset) => void) | null = null;
  const widgets: Array<{ row: SettingRow; set: (v: number | boolean) => void }> = [];

  const mountSettings2 = (preset: QualityPreset) => {
    editing = { ...preset };
    const host = q('gfx-rows');
    host.innerHTML = '';
    widgets.length = 0;
    for (const row of SETTING_ROWS) {
      const label = document.createElement('label');
      label.className = `srow ${row.kind}${row.native ? '' : ' approx'}`;

      const head = document.createElement('span');
      head.className = 'slabel';
      // "≈" is the honesty marker: an approximated feature says so in the UI, not only in a doc
      head.textContent = row.native ? row.label : `${row.label} ≈`;
      head.title = row.native ? row.hint : `${row.hint}\n\nApproximation — ${row.note ?? ''}`;

      let set: (v: number | boolean) => void;
      if (row.kind === 'toggle') {
        const i = document.createElement('input');
        i.type = 'checkbox';
        i.checked = Boolean(editing[row.key]);
        i.addEventListener('change', () => { set(i.checked); });
        set = (v) => { i.checked = Boolean(v); commit(row, Boolean(v)); };
        head.append(i);
      } else if (row.kind === 'choice') {
        const s = document.createElement('select');
        for (const o of row.options ?? []) {
          const opt = document.createElement('option');
          opt.value = String(o);
          opt.textContent = String(o);
          s.append(opt);
        }
        s.value = String(editing[row.key]);
        s.addEventListener('change', () => { set(Number(s.value)); });
        set = (v) => { s.value = String(v); commit(row, Number(v)); };
        head.append(s);
      } else {
        const r = document.createElement('input');
        r.type = 'range';
        r.min = String(row.min ?? 0); r.max = String(row.max ?? 1); r.step = String(row.step ?? 0.01);
        r.value = String(editing[row.key]);
        const out = document.createElement('b');
        const show = () => { out.textContent = Number(r.value).toFixed(r.step.includes('.') ? 2 : 0); };
        r.addEventListener('input', () => { show(); set(Number(r.value)); });
        show();
        set = (v) => { r.value = String(v); show(); commit(row, Number(v)); };
        head.append(r, out);
      }

      const hint = document.createElement('small');
      hint.textContent = row.hint;
      label.append(head, hint);
      host.append(label);
      widgets.push({ row, set });
    }
  };

  const commit = (row: SettingRow, v: number | boolean) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (editing as unknown as Record<string, any>)[row.key] = v;
    settingsCb?.(sanitize(editing));
  };


  return {
    update(d) {
      kmhEl.textContent = String(Math.round(d.kmh));
      gearEl.textContent = d.gear === 0 ? 'R' : String(d.gear);
      const rev = Math.min(1, d.rpm / d.redline);
      rpmEl.style.width = `${rev * 100}%`;
      redEl.style.left = `${(d.rpm / d.redline) * 100}%`;
      rpmEl.classList.toggle('limiter', rev > 0.965);
      nitEl.style.width = `${d.nitrous * 100}%`;
      cutEl.style.width = `${d.timeCut * 100}%`;
      cutCEl.style.width = `${d.timeCutCharge * 100}%`;
      driftEl.classList.toggle('on', d.drift > 0.05);
      driftV.textContent = d.drift > 0.05 ? `×${(1 + d.drift * 2.4).toFixed(2)}` : '';
      lapEl.textContent = fmt(d.lap);
      progEl.textContent = `${Math.round(d.lapProgress * 100)}%`;
      warnEl.textContent = d.offTrack ? 'OFF TRACK' : '';
      if (d.lapNumber) lapNoEl.textContent = `LAP ${d.lapNumber}/${d.totalLaps ?? '?'}`;
      if (d.lapTime !== undefined) {
        // the live gap to the record, so a lap is never just a number ticking — you can see at a
        // glance whether this lap is the one, which is the whole reason to keep chasing it
        const d2 = d.toPb;
        curEl.textContent = fmtClock(d.lapTime)
          + (d2 === undefined || d2 === null || !Number.isFinite(d2) ? '' : `  ${d2 < 0 ? '-' : '+'}${(Math.abs(d2)).toFixed(2)}`);
        curEl.classList.toggle('ahead', d2 !== undefined && d2 !== null && d2 < 0);
      }
      if (d.contact) { flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add('on'); }
      lightsEl.classList.toggle('on', (d.lights ?? -1) >= 0 && d.phase === 'countdown');
      lightsEl.textContent = (d.lights ?? -1) >= 0 && d.phase === 'countdown' ? String(d.lights) : '';
      if (d.results) {
        if (!resultEl.classList.contains('on')) {
          resultEl.innerHTML = `<h2>CHEQUERED FLAG</h2><table>${d.results.map((r) =>
            `<tr><td class="rp">${r.pos}</td><td>${r.entry.name}</td><td class="rg">${r.gap}</td><td class="rb">${fmtClock(r.entry.best)}</td></tr>`).join('')}</table><p>press <kbd>R</kbd> to race again</p>`;
          resultEl.classList.add('on');
        }
      } else if (resultEl.classList.contains('on')) resultEl.classList.remove('on');
      if (d.position) {
        posEl.textContent = `P${d.position.p}`;
        posEl.title = `${d.position.n} cars on the circuit`;
        gapEl.textContent = d.gapTo !== undefined && d.gapTo > 0.5
          ? `+${(d.gapTo / 1000).toFixed(2)} km to leader`
          : 'LEADER';
      }
      condEl.textContent = WEATHER[d.weather as WeatherId]?.label ?? d.weather;
      // Keyboard is always live; a missing pad is not an error, so it must not read like one.
      padEl.textContent = d.pad ? `gamepad: connected (${d.padName ?? 'standard gamepad'})` : 'keyboard · WASD ready · no pad';
      padEl.classList.toggle('on', d.pad);
      // the whole cluster leans with speed — an unreadable dial is a worse dial
      speedEl.style.transform = `scale(${1 + Math.min(0.22, d.kmh / 1400)})`;
      if (devOn) {
        fpsEl.textContent = `${d.fps.toFixed(0)} fps`;
        beEl.textContent = d.backend;
        drawEl.textContent = `${(d.tris / 1000).toFixed(0)}k tris · ${d.calls} calls`
          + (d.drawn !== undefined ? ` · ${d.drawn} blocks` : '');
        camEl.textContent = CAMERA_VIEWS.find((c) => c.id === d.camera)?.label ?? d.camera;
      }
    },
    setDev(on) { devOn = on; dev.classList.toggle('show', on); },
    toast(msg, ms = 2600) {
      warnEl.textContent = msg;
      lastToast = performance.now() + ms;
      setTimeout(() => { if (performance.now() > lastToast) warnEl.textContent = ''; }, ms);
    },
    onSelectWeather(cb) {
      const s = q<HTMLSelectElement>('sel-weather');
      const apply = () => { cb(s.value as WeatherId); whHint.textContent = WEATHER[s.value as WeatherId].hint; };
      s.addEventListener('change', apply);
      apply();
    },
    onSelectCar(cb) { q<HTMLSelectElement>('sel-car').addEventListener('change', (e) => cb((e.target as HTMLSelectElement).value)); },
    setBestLap(rec, isNew) {
      q<HTMLElement>('hud-pb').textContent = rec ? fmtClock(rec.ms / 1000) : '--:--.---';
      // the conditions the record was set in, because a wet-line PB is a different number and the
      // player chasing it deserves to know which one they are chasing
      q<HTMLElement>('hud-pbnote').textContent = rec ? (isNew ? 'NEW' : rec.weather === 'clear' ? '' : rec.weather) : '';
      q<HTMLElement>('hud-pbline').classList.toggle('new', isNew);
    },
    toggleRail() {
      const rail = q('hud-rail');
      const hidden = rail.classList.toggle('collapsed');
      return !hidden;
    },
    onAudio(cb) { q<HTMLInputElement>('chk-audio').addEventListener('change', (e) => cb((e.target as HTMLInputElement).checked)); },
    setTier(t) { q<HTMLSelectElement>('sel-q').value = t; },
    onQuality(cb) { q<HTMLSelectElement>('sel-q').addEventListener('change', (e) => cb((e.target as HTMLSelectElement).value as (typeof TIERS)[number])); },
    onTimeOfDay(cb) { q<HTMLInputElement>('rng-tod').addEventListener('input', (e) => cb(Number((e.target as HTMLInputElement).value))); },
    mountSettings(preset) { editing = clonePreset(preset.name === 'Photo Mode' ? 'photo' : 'custom'); mountSettings2(preset); },
    syncSettings(preset) {
      editing = { ...preset };
      for (const w of widgets) w.set(preset[w.row.key] as number | boolean);
    },
    onSettings(cb) { settingsCb = cb; },
  };
}
