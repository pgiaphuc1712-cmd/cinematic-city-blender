/**
 * Spec-resolution invariants — the formulas in cars.ts `resolve()` are OUR derivation from
 * OUR estimated mass, so they must (a) reproduce their own definitions, (b) stay inside
 * physically plausible bounds, and (c) never silently overwrite SOURCED data.
 */
import { describe, expect, it } from 'vitest';
import { CARS, CAR_IDS } from '../src/core/cars.ts';
import { torqueAt } from '../src/core/physics.ts';

const ALL = CAR_IDS.map((id) => CARS[id]);

describe('roster integrity', () => {
  it('carries exactly the 11 user-authored cars, unique ids, no substitutes', () => {
    expect(CAR_IDS).toHaveLength(11);
    expect(new Set(CAR_IDS).size).toBe(11);
    // the brief's roster — asserted by name so a typo cannot quietly drop a car
    expect([...CAR_IDS].sort()).toEqual([
      'aeris', 'forma', 'lumen', 'noctis', 'regalia', 'sola', 'strata',
      'tamarack', 'tidewater', 'vane', 'vesper',
    ]);
  });

  it('gives every car a prototype row (archetypes filled in for the two that lack one)', () => {
    for (const car of ALL) expect(car.proto).not.toBeNull();
  });

  it('keeps the two prototype-absent cars flagged as ESTIMATE', () => {
    // tidewater + tamarack are the archetypes
    expect(CARS.tidewater.provenance.vmax).toBe('ESTIMATE');
    expect(CARS.tamarack.provenance.vmax).toBe('ESTIMATE');
    // the other nine came from the user's table
    for (const id of CAR_IDS.filter((i) => i !== 'tidewater' && i !== 'tamarack')) {
      expect(CARS[id].provenance.vmax).toBe('SOURCED');
    }
  });

  it('never claims a mass it did not measure', () => {
    for (const car of ALL) expect(car.provenance.massKg).toBe('ESTIMATE');
  });

  it('carries a note explaining every known data conflict instead of hiding it', () => {
    // CARS.md §5.3 flags these two conflicts; the machine-readable roster must too
    expect(CARS.regalia.notes.join(' ')).toMatch(/5,?29[59]/);
    expect(CARS.tamarack.notes.join(' ')).toMatch(/wheel|engine/i);
  });
});

describe('derived power', () => {
  it('peakPowerKw == pow[W/kg] * mass / 1000 (rounded)', () => {
    for (const car of ALL) {
      const exact = (car.proto!.pow * car.power.massKg) / 1000;
      expect(Math.abs(car.power.peakPowerKw - exact)).toBeLessThan(1);
    }
  });

  it('peakTorqueNm is the traction/power bound, never below what acc demands at launch', () => {
    for (const car of ALL) {
      const wheelR = car.gearing.wheelRadiusM;
      const launchForceAtAcc = (car.proto!.acc * car.power.massKg * wheelR) / car.gearing.first;
      // the traction-bound branch of the max() means torque must cover the acc launch
      expect(car.power.peakTorqueNm).toBeGreaterThanOrEqual(launchForceAtAcc * 0.995);
    }
  });

  it('peak torque lands below redline and above idle', () => {
    for (const car of ALL) {
      expect(car.power.rpmPeakPower).toBeLessThan(car.power.rpmRedline);
      expect(car.power.rpmPeakPower).toBeGreaterThan(car.power.rpmIdle);
    }
  });

  it('mass sits in a plausible band for the stated body type', () => {
    for (const car of ALL) {
      expect(car.power.massKg).toBeGreaterThan(950);
      expect(car.power.massKg).toBeLessThan(2100);
    }
  });

  it('the arcade ordering of the roster survives derivation (no car accidentally overtakes its class)', () => {
    // the user authored these relationships; we may not break them by estimating mass
    expect(CARS.forma.proto!.vmax).toBeGreaterThan(CARS.sola.proto!.vmax);
    expect(CARS.noctis.proto!.vmax).toBeGreaterThan(CARS.vesper.proto!.vmax);
    expect(CARS.strata.proto!.vmax).toBeLessThan(CARS.sola.proto!.vmax);   // the slow crossover
    expect(CARS.regalia.proto!.acc).toBeLessThan(CARS.lumen.proto!.acc);   // the heavy saloon
    expect(CARS.strata.proto!.off).toBeGreaterThan(CARS.forma.proto!.off); // off-road vs track
  });
});

describe('torque curve shape', () => {
  it('is zero-ish at no throttle and rises monotonically to the peak region on an ICE car', () => {
    for (const car of ALL.filter((c) => c.powertrain === 'ice')) {
      const { rpmIdle, rpmPeakPower, rpmRedline } = car.power;
      expect(torqueAt(car, rpmIdle, 0)).toBeLessThan(torqueAt(car, rpmIdle, 1) + 1e-6);
      const a = torqueAt(car, rpmIdle * 1.4, 1);
      const b = torqueAt(car, (rpmIdle + rpmPeakPower) / 2, 1);
      const c = torqueAt(car, rpmPeakPower, 1);
      expect(b).toBeGreaterThan(a);
      expect(c).toBeGreaterThanOrEqual(b * 0.9);
      // and it falls away past peak toward the limiter
      expect(torqueAt(car, rpmRedline * 1.01, 1)).toBeLessThan(c);
    }
  });

  it('gives the BEV flat torque from zero rpm, then a CONSTANT-POWER hyperbolic tail', () => {
    const aeris = CARS.aeris;
    const peak = aeris.power.peakTorqueNm;
    // rpm at which the flat plateau hands over to the power limit: P = T * omega
    const base = (9550 * aeris.power.peakPowerKw) / peak;
    expect(torqueAt(aeris, 100, 1)).toBeCloseTo(peak, 6);
    expect(torqueAt(aeris, base * 0.98, 1)).toBeCloseTo(peak, 6);   // still flat
    // above base, torque * rpm must hold the peak-power figure constant (that IS constant power)
    for (const rpm of [base * 1.3, base * 1.8, aeris.power.rpmPeakPower, aeris.power.rpmRedline]) {
      const kw = (torqueAt(aeris, rpm, 1) * rpm) / 9550;
      expect(kw).toBeCloseTo(aeris.power.peakPowerKw, 0);
    }
    // and its advertised zero-rpm torque is what the garage shows
    expect(aeris.power.instantTorqueNm).toBe(peak);
  });

  it('hybrid fill gives a flat torque plateau from low rpm, never above its own stated peak', () => {
    const forma = CARS.forma;
    expect(forma.powertrain).toBe('hybrid');
    expect(forma.power.instantTorqueNm).toBeGreaterThan(0);
    const peak = forma.power.peakTorqueNm;
    // the e-axle should fill the torque trough a pure ICE leaves below ~1500 rpm
    expect(torqueAt(forma, 1500, 1)).toBeGreaterThan(peak * 0.9);
    // and the curve must plateau AT the advertised figure, not overshoot it
    for (const rpm of [800, 1500, 3000, 5000, forma.power.rpmPeakPower, forma.power.rpmRedline]) {
      expect(torqueAt(forma, rpm, 1)).toBeLessThanOrEqual(peak + 1e-6);
    }
    // same rule for the BEV
    const aeris = CARS.aeris;
    for (const rpm of [100, 3000, aeris.power.rpmPeakPower, aeris.power.rpmRedline]) {
      expect(torqueAt(aeris, rpm, 1)).toBeLessThanOrEqual(aeris.power.peakTorqueNm + 1e-6);
    }
  });

  it('never returns NaN or negative torque for any rpm/throttle', () => {
    for (const car of ALL) {
      for (const rpm of [0, 1, 500, 3000, 9000, 20000, 1e6]) {
        for (const thr of [0, 0.5, 1]) {
          const t = torqueAt(car, rpm, thr);
          expect(Number.isFinite(t)).toBe(true);
          expect(t).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });
});
