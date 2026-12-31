/**
 * Input: keyboard + gamepad + rebinding.
 *
 * Rebinding is a requirement, not a nicety (the brief), so bindings are data (`KEYMAP`)
 * rather than a wall of `if (e.code === 'KeyW')`, and they round-trip through localStorage.
 * Gamepad uses the Standard Gamepad layout only — no vendor APIs.
 *
 * Deadzone note (RESEARCH.md §6): analogue steer/throttle must be deadzoned *and* curved, or a
 * worn controller creeps. A trigger half-pressed should feel like a half-pressed pedal.
 */

import type { DriveInput } from '../core/types.ts';
import { idleInput } from '../core/types.ts';

export type Action =
  | 'throttle' | 'brake' | 'left' | 'right' | 'handbrake'
  | 'boost' | 'timeCut' | 'camera' | 'restart' | 'pause';

export const ACTIONS: Action[] = [
  'throttle', 'brake', 'left', 'right', 'handbrake', 'boost', 'timeCut', 'camera', 'restart', 'pause',
];

export const ACTION_LABELS: Record<Action, string> = {
  throttle: 'Accelerate', brake: 'Brake / Reverse', left: 'Steer left', right: 'Steer right',
  handbrake: 'Handbrake', boost: 'Nitrous', timeCut: 'Time Cut', camera: 'Change camera',
  restart: 'Restart', pause: 'Pause',
};

export type KeyBinding = Record<Action, string[]>;

/** US layout `KeyboardEvent.code` values — layout independent, so AZERTI users are not broken */
export const DEFAULT_KEYS: KeyBinding = {
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'],
  boost: ['ShiftLeft', 'ShiftRight'],
  timeCut: ['KeyE', 'KeyQ'],
  camera: ['KeyC'],
  restart: ['KeyR'],
  pause: ['Escape', 'KeyP'],
};

/** Standard Gamepad: axes 0/2, buttons 0=A 1=B 2=X 3=Y 5/7=right shoulder/trigger 6/8=left */
export interface PadBinding {
  steerAxis: number;
  /** Standard Gamepad: buttons 6/7 are the LEFT/RIGHT triggers and report ANALOGUE 0..1.
   *  Some xinput pads also mirror them onto axes 2/5 with rest at -1; both are read. */
  throttleButton: number;
  brakeButton: number;
  throttleAxis: number;
  brakeAxis: number;
  handbrake: number;
  boost: number;
  timeCut: number;
  camera: number;
  restart: number;
  pause: number;
  deadzone: number;
  /** analogue response curve exponent: 1 = linear, >1 = finer near centre */
  steerExponent: number;
}

export const DEFAULT_PAD: PadBinding = {
  steerAxis: 0, throttleButton: 7, brakeButton: 6, throttleAxis: 2, brakeAxis: 5,
  handbrake: 0, boost: 5, timeCut: 7, camera: 3, restart: 9, pause: 10,
  deadzone: 0.14, steerExponent: 1.5,
};

const LS_KEY = 'midnight-circuit.bindings.v1';

export interface InputState {
  readonly padConnected: boolean;
  padName: string;
  read(): DriveInput;
  /** pressed-this-frame edges, consumed once per render frame by the game loop */
  pollEdges(): Set<Action>;
  rebind(action: Action, code: string): void;
  resetBindings(): void;
  get keys(): KeyBinding;
  save(): void;
  dispose(): void;
}

const loadBindings = (): KeyBinding => {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return structuredClone(DEFAULT_KEYS);
    const parsed = JSON.parse(raw) as Partial<KeyBinding>;
    const out = structuredClone(DEFAULT_KEYS);
    for (const a of ACTIONS) if (Array.isArray(parsed[a]) && parsed[a]!.length) out[a] = [...parsed[a]!];
    return out;
  } catch { return structuredClone(DEFAULT_KEYS); }
};

export function createInput(target: EventTarget = window): InputState {
  let keys = loadBindings();
  const pad = { ...DEFAULT_PAD };
  const down = new Set<string>();
  const edges = new Set<Action>();
  let padConnected = false;
  let padName = '';

  // action -> set of codes, rebuilt on every rebind so lookup is O(1) while driving
  let codeToAction = new Map<string, Action>();
  const rebuild = () => {
    codeToAction = new Map();
    for (const a of ACTIONS) for (const c of keys[a]) if (!codeToAction.has(c)) codeToAction.set(c, a);
  };
  rebuild();

  const onKeyDown = (e: KeyboardEvent) => {
    const a = codeToAction.get(e.code);
    // let the browser keep its own shortcuts unless the key is actually bound
    if (a) {
      if (e.repeat) return;
      if (a !== 'pause') e.preventDefault();
      down.add(e.code);
      edges.add(a);
    }
  };
  const onKeyUp = (e: KeyboardEvent) => { down.delete(e.code); };
  const onBlur = () => down.clear();

  target.addEventListener('keydown', onKeyDown as EventListener);
  target.addEventListener('keyup', onKeyUp as EventListener);
  window.addEventListener('blur', onBlur);
  window.addEventListener('gamepadconnected', ((e: GamepadEvent) => {
    padConnected = true; padName = e.gamepad.id;
  }) as EventListener);
  window.addEventListener('gamepaddisconnected', () => {
    const any = navigator.getGamepads?.().some((g) => !!g);
    padConnected = !!any;
    if (!padConnected) padName = '';
  });

  const held = (a: Action) => keys[a].some((c) => down.has(c));

  /** axis with a radial-style deadzone and a power curve, renormalised so full tilt is 1 */
  const shape = (v: number, dz: number, exp: number) => {
    const m = Math.abs(v);
    if (m <= dz) return 0;
    const n = (m - dz) / (1 - dz);
    return Math.sign(v) * Math.pow(n, exp);
  };

  const readPad = () => {
    const pads = navigator.getGamepads?.() ?? [];
    const g = Array.from(pads).find((p): p is Gamepad => !!p);
    if (!g) return null;
    padConnected = true;
    // the connect event only fires for pads plugged in after the page loaded, so the name has
    // to come from the poll as well or "connected" shows with a blank device
    if (padName !== g.id) padName = g.id;
    const steer = shape(g.axes[pad.steerAxis] ?? 0, pad.deadzone, pad.steerExponent);
    // trigger axes sit at -1 when released on the mappings that expose them, so a raw read
    // would mean "throttle at rest". Map the axis through its rest point.
    const trigAxis = (i: number) => {
      const a = g.axes[i];
      if (a === undefined) return 0;
      return Math.min(1, Math.max(0, (a + 1) / 2));
    };
    const btn = (i: number) => !!g.buttons[i]?.value;
    // buttons[6]/[7].value is the analogue trigger read (0..1); take whichever source is more
    // pressed so both the xinput axis mirror and a plain d-pad-only pad work
    const throttle = Math.max(g.buttons[pad.throttleButton]?.value ?? 0, trigAxis(pad.throttleAxis));
    const brake = Math.max(g.buttons[pad.brakeButton]?.value ?? 0, trigAxis(pad.brakeAxis));
    return { steer, throttle, brake, hb: btn(pad.handbrake), boost: btn(pad.boost), cut: btn(pad.timeCut) };
  };

  return {
    get keys() { return keys; },
    get padConnected() { return padConnected; },
    get padName() { return padName; },
    pollEdges() { const s = new Set(edges); edges.clear(); return s; },
    read(): DriveInput {
      const p = readPad();
      const i = idleInput();
      i.throttle = held('throttle') ? 1 : (p?.throttle ?? 0);
      // brake is analogue from the pad but binary on the keyboard; braking to a stop and
      // then holding selects reverse, which the physics owns
      const kb = held('brake');
      i.brake = kb ? 1 : (p?.brake ?? 0);
      if (kb && p && p.brake > 0) i.brake = Math.max(1, p.brake);
      const kbSteer = (held('left') ? -1 : 0) + (held('right') ? 1 : 0);
      i.steer = kbSteer !== 0 ? kbSteer : (p?.steer ?? 0);
      i.handbrake = (held('handbrake') || p?.hb) ? 1 : 0;
      i.boost = held('boost') || !!p?.boost;
      i.timeCut = held('timeCut') || !!p?.cut;
      return i;
    },
    rebind(action, code) {
      // a key may not belong to two actions: steal it from wherever it lives
      for (const a of ACTIONS) keys[a] = keys[a].filter((c) => c !== code);
      keys[action].push(code);
      rebuild();
      this.save();
    },
    resetBindings() { keys = structuredClone(DEFAULT_KEYS); rebuild(); this.save(); },
    save() { try { localStorage.setItem(LS_KEY, JSON.stringify(keys)); } catch { /* private mode */ } },
    dispose() {
      target.removeEventListener('keydown', onKeyDown as EventListener);
      target.removeEventListener('keyup', onKeyUp as EventListener);
      window.removeEventListener('blur', onBlur);
    },
  };
}
