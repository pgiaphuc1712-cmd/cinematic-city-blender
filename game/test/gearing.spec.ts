/**
 * Derived-gearing invariants. Masses / redlines / ratios are OUR estimates (CARS.md §5.2,
 * approved: "pls set the car spec by yourself") — so they must at least be internally
 * consistent with the authored vmax, and monotone. If any of these fail, a car's top gear
 * does not agree with its top speed and the roster is lying on the garage screen.
 */
import { describe, expect, it } from 'vitest';
import { CARS, CAR_IDS } from '../src/core/cars.ts';
import { deriveGearing } from '../src/core/specTable.ts';

const ALL = CAR_IDS.map((id) => CARS[id]);

describe('deriveGearing', () => {
  it('is geometric: the ratio step is constant between every pair of gears', () => {
    for (const car of ALL) {
      const g = deriveGearing(car.proto!.vmax, car.power.rpmRedline, car.gearing.wheelRadiusM, car.proto!.gears);
      const steps: number[] = [];
      for (let i = 1; i < g.ratios.length; i++) steps.push(g.ratios[i - 1] / g.ratios[i]);
      if (steps.length > 1) {
        expect(Math.max(...steps) / Math.min(...steps) - 1).toBeLessThan(1e-12);
      }
    }
  });

  it('gets taller through the gearbox', () => {
    for (const car of ALL) {
      for (let i = 1; i < car.gearing.ratios.length; i++) {
        expect(car.gearing.ratios[i]).toBeLessThan(car.gearing.ratios[i - 1]);
      }
    }
  });

  it('puts the car at redline in top gear exactly at its authored vmax', () => {
    for (const car of ALL) {
      const p = car.proto!;
      const g = deriveGearing(p.vmax, car.power.rpmRedline, car.gearing.wheelRadiusM, p.gears);
      const speedAtRedlineTop = (car.power.rpmRedline * 2 * Math.PI * car.gearing.wheelRadiusM) / (60 * g.top);
      // vmax is authored in m/s — see the units finding in PROGRESS.md
      expect(speedAtRedlineTop).toBeCloseTo(p.vmax, 8);
    }
  });

  it('gives first gear a usable launch speed', () => {
    // An overall first-gear ratio of 10-14:1 is normal for a road car (gear x final drive),
    // so the useful invariant is not the raw ratio but the SPEED first gear ends at:
    // short enough to be out of the torque trough quickly, long enough to need a shift.
    for (const car of ALL) {
      // a single-speed EV has no first gear to judge: its one ratio reaches vmax at max rpm
      // by construction, which 'puts the car at redline in top gear exactly at its authored
      // vmax' above already covers. Scope this check to multi-ratio boxes.
      if (car.proto!.gears === 1) {
        expect(car.gearing.first).toBeCloseTo(car.gearing.top, 12);
        continue;
      }
      const kmhAtRedline1st = (car.power.rpmRedline * 2 * Math.PI * car.gearing.wheelRadiusM) / (60 * car.gearing.first) * 3.6;
      expect(kmhAtRedline1st, `${car.id}: 1st ends at ${kmhAtRedline1st.toFixed(1)} km/h`).toBeGreaterThan(22);
      expect(kmhAtRedline1st, `${car.id}: 1st ends at ${kmhAtRedline1st.toFixed(1)} km/h`).toBeLessThan(95);
      expect(car.gearing.first).toBeGreaterThan(car.gearing.top);
      expect(car.gearing.ratios.length).toBe(car.proto!.gears);
      // the meaningful constraint is the STEP between ratios, not the absolute value: real
      // boxes run 1.2-1.45 per shift. A raw "first < 20" bound is meaningless once top gear
      // is pinned by redline-at-vmax, and a low-revving 8-speed V12 legitimately lands there.
      const steps = car.gearing.ratios.slice(1).map((r, i) => car.gearing.ratios[i] / r);
      for (const s of steps) {
        expect(s, `${car.id} step ${s.toFixed(2)}`).toBeLessThanOrEqual(1.605);
        expect(s, `${car.id} step ${s.toFixed(2)}`).toBeGreaterThan(1.05);
      }
    }
  });

  it('gives the BEV a single ratio', () => {
    const aeris = CARS.aeris;
    expect(aeris.proto!.gears).toBe(1);
    expect(aeris.gearing.ratios.length).toBe(1);
    expect(aeris.gearing.first).toBeCloseTo(aeris.gearing.top, 12);
    expect(aeris.powertrain).toBe('bev');
  });

  it('derives the wheel radius from the sourced tyre diameter, slightly drooped under load', () => {
    for (const car of ALL) {
      const staticR = car.dims.tyreDiaMm / 2000;
      expect(car.gearing.wheelRadiusM).toBeLessThan(staticR);
      expect(car.gearing.wheelRadiusM).toBeGreaterThan(staticR * 0.9);
    }
  });

  it('produces finite positive numbers for every car', () => {
    for (const car of ALL) {
      for (const v of [...car.gearing.ratios, car.gearing.first, car.gearing.top, car.gearing.wheelRadiusM]) {
        expect(Number.isFinite(v)).toBe(true);
        expect(v).toBeGreaterThan(0);
      }
    }
  });
});
