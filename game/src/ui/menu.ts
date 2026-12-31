/**
 * The garage and the pause menu.
 *
 * Before this, every option — car, weather, laps, quality, time of day — existed only as a URL
 * query parameter. The work was there and unreachable: nobody is going to type `?car=noctis&laps=5`.
 *
 * Two design decisions worth stating:
 *
 * • The garage shows the REAL spec data from `cars.ts`, including which numbers are sourced and
 *   which are our estimates. That is the entire point of the project being built on the user's own
 *   car data — hiding it behind a fake "PERFORMANCE 87" bar would throw the interesting part away.
 * • Changing a car reloads the page. That is deliberate: model loading, the collider set and the
 *   audio voice all key off the car, and an in-place swap has five ways to leak memory. A reload is
 *   honest and costs one boot.
 */

import { CARS, CAR_IDS } from '../core/cars.ts';
import type { CarId } from '../core/types.ts';
import { WEATHER, WEATHER_IDS, type WeatherId } from '../game/weather.ts';
import { TIERS } from '../render/quality.ts';

export interface RaceConfig {
  car: CarId;
  weather: WeatherId | string;
  laps: number;
  tier: string;
  /** 0..1, 0.82 = night */
  tod: number;
}

export const DEFAULT_CONFIG: RaceConfig = {
  car: 'vesper', weather: 'nightRain', laps: 3, tier: 'high', tod: 0.82,
};

/** Read the current URL into a config, clamping anything a hand-edited URL could get wrong. */
export function configFromSearch(search: string, fallback = DEFAULT_CONFIG): RaceConfig {
  const p = new URLSearchParams(search);
  const car = (p.get('car') as CarId) ?? fallback.car;
  const weather = p.get('weather') ?? fallback.weather;
  const laps = Number(p.get('laps') ?? fallback.laps);
  const tier = p.get('q') ?? fallback.tier;
  const tod = Number(p.get('tod') ?? fallback.tod);
  return {
    car: CAR_IDS.includes(car) ? car : fallback.car,
    weather: WEATHER_IDS.includes(weather as (typeof WEATHER_IDS)[number]) ? weather : fallback.weather,
    laps: Number.isFinite(laps) ? Math.min(20, Math.max(1, Math.round(laps))) : fallback.laps,
    tier: (TIERS as readonly string[]).includes(tier) ? tier : fallback.tier,
    tod: Number.isFinite(tod) ? Math.min(1, Math.max(0, tod)) : fallback.tod,
  };
}

export function configToSearch(c: RaceConfig): string {
  const p = new URLSearchParams();
  p.set('car', c.car); p.set('weather', c.weather); p.set('laps', String(c.laps));
  p.set('q', c.tier); p.set('tod', c.tod.toFixed(2));
  return `?${p.toString()}`;
}

/**
 * Display rows for the garage card. Every value names its provenance, because a spec sheet that
 * silently mixes the user's real figures with our estimates is worse than no spec sheet.
 */
export function specRows(id: CarId): { label: string; value: string; est?: boolean }[] {
  const s = CARS[id];
  const prov = (s as unknown as { provenance?: Record<string, string> }).provenance ?? {};
  const est = (key: string, fallback = true) => (prov[key] ? prov[key] === 'ESTIMATE' : fallback);
  const topSpeedKmh = Math.round(s.proto!.vmax * 3.6);
  return [
    { label: 'Configuration', value: `${s.engineConfig}${s.aspiration !== 'none' ? ` · ${s.aspiration}` : ''}` },
    { label: 'Cylinders', value: s.powertrain === 'bev' ? '— electric' : String(s.cylinders) },
    { label: 'Drive', value: s.drivetrain.toUpperCase() },
    { label: 'Kerb mass', value: `${s.power.massKg.toLocaleString('en-GB')} kg`, est: est('massKg') },
    { label: 'Power', value: `${Math.round(s.power.peakPowerKw)} kW`, est: est('peakPowerKw') },
    { label: 'Torque', value: `${Math.round(s.power.peakTorqueNm)} N·m`, est: est('peakTorqueNm') },
    // rpmRedline is one of the five ESTIMATE provenance keys, so it has to carry the marker:
    // the redline you read in the garage came from our gearing solve, not from your files.
    { label: 'Redline', value: `${s.power.rpmRedline.toLocaleString('en-GB')} rpm`, est: est('rpmRedline') },
    { label: 'Top speed', value: `${topSpeedKmh} km/h`, est: est('vmax', false) },
    { label: 'Gears', value: String(s.proto!.gears) },
    { label: 'Length', value: `${(s.dims.lengthMm / 1000).toFixed(2)} m` },
    { label: 'Wheelbase', value: `${(s.dims.wheelbaseMm / 1000).toFixed(2)} m` },
  ];
}

export interface Garage {
  root: HTMLElement;
  show(): void;
  hide(): void;
  readonly visible: boolean;
  onStart(cb: (c: RaceConfig) => void): void;
  config(): RaceConfig;
  dispose(): void;
}

export function createGarage(start: RaceConfig, opts: { busy?: boolean } = {}): Garage {
  const root = document.createElement('div');
  root.className = 'garage';
  const current = { ...start };
  let selected = start.car;
  let visible = false;
  let startCb: ((c: RaceConfig) => void) | null = null;

  const carCards = CAR_IDS.map((id) => {
    const s = CARS[id];
    return `<button class="car${id === selected ? ' sel' : ''}" data-car="${id}">
      <b>${s.name}</b><span>${s.code} · No.${s.collectionNo}</span>
      <em>${s.tag}</em>
    </button>`;
  }).join('');

  root.innerHTML = `
    <div class="g-head">
      <h1>MIDNIGHT&nbsp;CIRCUIT</h1>
      <p>Eleven original cars · night city · wet asphalt</p>
      ${opts.busy ? '<p class="g-busy">building the city…</p>' : ''}
    </div>
    <div class="g-body">
      <div class="g-cars">${carCards}</div>
      <div class="g-spec" id="g-spec"></div>
      <div class="g-race">
        <label>Weather <select id="g-weather">${WEATHER_IDS.map((w: WeatherId) =>
          `<option value="${w}"${w === current.weather ? ' selected' : ''}>${WEATHER[w].label}</option>`).join('')}</select></label>
        <label>Laps <input id="g-laps" type="number" min="1" max="20" step="1" value="${current.laps}"></label>
        <label>Time of day <input id="g-tod" type="range" min="0" max="1" step="0.01" value="${current.tod}"></label>
        <label>Graphics <select id="g-q">${TIERS.map((q) =>
          `<option value="${q}"${q === current.tier ? ' selected' : ''}>${q}</option>`).join('')}</select></label>
        <p class="g-note">Graphics changes the look on reload; the per-feature rows are in the
          in-race rail (<kbd>Tab</kbd>).</p>
        <button class="g-start" id="g-start">START RACE</button>
        <button class="g-close" id="g-close">RESUME</button>
      </div>
    </div>`;
  document.body.appendChild(root);

  const specBox = root.querySelector('#g-spec') as HTMLElement;
  const drawSpec = (id: CarId) => {
    const s = CARS[id];
    specBox.innerHTML = `
      <h2>${s.name} <small>${s.code}</small></h2>
      <p class="g-role">${s.role}</p>
      <table>${specRows(id).map((r) =>
        `<tr><td>${r.label}</td><td>${r.value}${r.est ? '<i title="estimated by us, not from your files">≈</i>' : ''}</td></tr>`).join('')}</table>
      <p class="g-legend"><i>≈</i> estimated by us — everything else is read from your design files.</p>
      ${s.features.length ? `<ul class="g-feats">${s.features.map((f) => `<li>${f}</li>`).join('')}</ul>` : ''}`;
  };
  drawSpec(selected);

  const onCars = (e: Event) => {
    const btn = (e.target as HTMLElement).closest('[data-car]') as HTMLElement | null;
    if (!btn) return;
    selected = btn.dataset.car as CarId;
    root.querySelectorAll('[data-car]').forEach((n) => n.classList.toggle('sel', n === btn));
    drawSpec(selected);
  };
  root.querySelector('.g-cars')!.addEventListener('click', onCars);

  const readOut = (): RaceConfig => ({
    car: selected,
    weather: (root.querySelector('#g-weather') as HTMLSelectElement).value as WeatherId,
    laps: Math.min(20, Math.max(1, Number((root.querySelector('#g-laps') as HTMLInputElement).value) || 1)),
    tier: (root.querySelector('#g-q') as HTMLSelectElement).value,
    tod: Number((root.querySelector('#g-tod') as HTMLInputElement).value),
  });

  const close = () => { garage.hide(); };
  root.querySelector('#g-start')!.addEventListener('click', () => {
    const c = readOut();
    if (startCb) startCb(c);
    else location.search = configToSearch(c);        // reload: one place owns the boot path
  });
  root.querySelector('#g-close')!.addEventListener('click', close);

  const garage: Garage = {
    root,
    get visible() { return visible; },
    show() { visible = true; root.classList.add('on'); },
    hide() { visible = false; root.classList.remove('on'); },
    onStart(cb) { startCb = cb; },
    config: readOut,
    dispose() { root.remove(); },
  };
  return garage;
}

export interface PauseMenu {
  root: HTMLElement;
  show(info: { lap: number; laps: number; pos: number; field: number; best: number | null }): void;
  hide(): void;
  readonly visible: boolean;
  onResume(cb: () => void): void;
  onRestart(cb: () => void): void;
  onGarage(cb: () => void): void;
  dispose(): void;
}

export function createPauseMenu(): PauseMenu {
  const root = document.createElement('div');
  root.className = 'pause';
  root.innerHTML = `
    <div class="p-card">
      <h2>PAUSED</h2>
      <p id="p-info"></p>
      <button id="p-resume">RESUME <kbd>Esc</kbd></button>
      <button id="p-restart">RESTART RACE <kbd>R</kbd></button>
      <button id="p-garage">CHANGE CAR / SETTINGS</button>
      <p class="p-hint"><kbd>Tab</kbd> graphics rail · <kbd>C</kbd> camera · <kbd>\`</kbd> dev overlay</p>
    </div>`;
  document.body.appendChild(root);

  let visible = false;
  const click = (id: string, cb: (() => void) | null) => {
    if (cb) (root.querySelector(id) as HTMLElement).onclick = () => cb();
  };
  let onResume: (() => void) | null = null, onRestart: (() => void) | null = null, onGarage: (() => void) | null = null;

  return {
    root,
    get visible() { return visible; },
    show(info) {
      visible = true;
      root.classList.add('on');
      const best = info.best ? `${Math.floor(info.best / 60)}:${(info.best % 60).toFixed(3).padStart(6, '0')}` : '—';
      (root.querySelector('#p-info') as HTMLElement).textContent =
        `Lap ${Math.max(1, info.lap + 1)} of ${info.laps} · P${info.pos} of ${info.field} · best ${best}`;
    },
    hide() { visible = false; root.classList.remove('on'); },
    onResume(cb) { onResume = cb; click('#p-resume', onResume); },
    onRestart(cb) { onRestart = cb; click('#p-restart', onRestart); },
    onGarage(cb) { onGarage = cb; click('#p-garage', onGarage); },
    dispose() { root.remove(); },
  };
}
