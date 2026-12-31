/**
 * The pure half of the menu layer: URL ↔ config, and the garage's spec rows. The DOM parts need a
 * browser, but these are the functions that decide what you actually race with, and a URL that
 * silently produces `laps: NaN` is exactly the kind of thing a menu invents.
 */
import { describe, expect, it } from 'vitest';
import { CARS, CAR_IDS } from '../src/core/cars.ts';
import { WEATHER_IDS } from '../src/game/weather.ts';
import { TIERS } from '../src/render/quality.ts';
import { DEFAULT_CONFIG, configFromSearch, configToSearch, specRows, type RaceConfig } from '../src/ui/menu.ts';

describe('url ⇄ config', () => {
  it('a bare URL falls back to the defaults', () => {
    expect(configFromSearch('')).toEqual(DEFAULT_CONFIG);
  });

  it('round-trips through configToSearch', () => {
    for (const car of CAR_IDS) {
      const c = { ...DEFAULT_CONFIG, car };
      expect(configFromSearch(configToSearch(c)).car).toBe(car);
    }
    const full: RaceConfig = { car: 'noctis', weather: WEATHER_IDS[2], laps: 7, tier: TIERS[3], tod: 0.44 };
    expect(configFromSearch(configToSearch(full))).toEqual(full);
  });

  it('repairs garbage from a hand-edited address bar instead of driving with it', () => {
    const c = configFromSearch('?car=notacar&weather=notweather&laps=-4&q=nope&tod=99');
    expect(c.car).toBe(DEFAULT_CONFIG.car);
    expect(c.weather).toBe(DEFAULT_CONFIG.weather);
    expect(c.laps).toBe(1);                 // clamped into range, not negative
    expect(c.tier).toBe(DEFAULT_CONFIG.tier);
    expect(c.tod).toBeLessThanOrEqual(1);
    expect(c.tod).toBeGreaterThanOrEqual(0);
  });

  it('survives the values that actually break things: empty, NaN and Infinity', () => {
    for (const q of ['?laps=', '?laps=abc', '?laps=Infinity', '?laps=1e999', '?tod=NaN', '?tod=']) {
      const c = configFromSearch(q);
      expect(Number.isFinite(c.laps), q).toBe(true);
      expect(c.laps, q).toBeGreaterThanOrEqual(1);
      expect(c.laps, q).toBeLessThanOrEqual(20);
      expect(Number.isFinite(c.tod), q).toBe(true);
    }
  });

  it('keeps a deep link to a car working, since that is how the garage reloads', () => {
    const c = configFromSearch('?car=aeris&q=ultra');
    expect(c.car).toBe('aeris');
    expect(c.tier).toBe('ultra');
    expect(new URLSearchParams(configToSearch(c)).get('car')).toBe('aeris');
  });
});

describe('the garage spec sheet', () => {
  it('shows the sourced identity of every car', () => {
    for (const id of CAR_IDS) {
      const rows = specRows(id);
      expect(rows.length, id).toBeGreaterThan(8);
      for (const r of rows) {
        expect(typeof r.label, id).toBe('string');
        expect(r.value, `${id}/${r.label}`).toBeTruthy();
        expect(r.value, `${id}/${r.label}`).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it('marks exactly the fields that are our estimates — and none that are yours', () => {
    const rows = specRows('vesper');
    const marked = rows.filter((r) => r.est).map((r) => r.label);
    // provenance says massKg / peakPowerKw / peakTorqueNm / rpmRedline / displacementL are ours
    expect(marked.sort()).toEqual(['Kerb mass', 'Power', 'Redline', 'Torque']);
    // top speed comes straight out of your files, so it must NOT carry the estimate marker
    expect(rows.find((r) => r.label === 'Top speed')!.est).toBeFalsy();
    expect(rows.find((r) => r.label === 'Wheelbase')!.est).toBeFalsy();
  });

  it('says electric instead of quoting cylinders it does not have', () => {
    const ev = specRows('aeris').find((r) => r.label === 'Cylinders')!;
    expect(ev.value).toMatch(/electric/);
    const ice = specRows('vesper').find((r) => r.label === 'Cylinders')!;
    expect(ice.value).toBe('8');
  });

  it('derives a top speed in km/h from the authored m/s, not a separate made-up number', () => {
    for (const id of CAR_IDS) {
      const mps = CARS[id].proto!.vmax;
      const row = specRows(id).find((r) => r.label === 'Top speed')!;
      expect(row.value).toBe(`${Math.round(mps * 3.6)} km/h`);
    }
  });
});
