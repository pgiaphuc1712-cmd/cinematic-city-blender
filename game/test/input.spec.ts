/**
 * Input layer. Rebinding and gamepad support are brief requirements, and both are pure logic
 * that must be testable without a browser. Globals are stubbed here rather than mocked in a
 * jsdom dependency: the module only needs window/navigator/localStorage shapes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTIONS, DEFAULT_KEYS, DEFAULT_PAD, createInput } from '../src/game/input.ts';

const listeners = new Map<string, EventListener[]>();
const fire = (type: string, ev: Partial<KeyboardEvent> & Record<string, unknown>) => {
  for (const fn of listeners.get(type) ?? []) (fn as (e: unknown) => void)({ preventDefault: vi.fn(), ...ev });
};

let store: Record<string, string>;
let pads: GamepadLike[];
interface GamepadLike { id: string; axes: number[]; buttons: { value: number }[] }

beforeEach(() => {
  store = {};
  pads = [];
  const win = {
    addEventListener: (t: string, f: EventListener) => { listeners.set(t, [...(listeners.get(t) ?? []), f]); },
    removeEventListener: (t: string, f: EventListener) => { listeners.set(t, (listeners.get(t) ?? []).filter((x) => x !== f)); },
    localStorage: {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
    },
  };
  vi.stubGlobal('window', win);
  vi.stubGlobal('localStorage', win.localStorage);
  vi.stubGlobal('navigator', {
    getGamepads: () => pads,
  });
  listeners.clear();
});

afterEach(() => { vi.unstubAllGlobals(); });

const key = (code: string) => fire('keydown', { code, repeat: false });
const release = (code: string) => fire('keyup', { code });

describe('keyboard', () => {
  it('maps the default WASD set to the right axes', () => {
    const inp = createInput(window as unknown as EventTarget);
    key('KeyW');
    expect(inp.read().throttle).toBe(1);
    key('KeyD');
    expect(inp.read().steer).toBe(1);
    release('KeyW'); release('KeyD');
    const idle = inp.read();
    expect(idle.throttle).toBe(0);
    expect(idle.steer).toBe(0);
  });

  it('arrows work as a second, simultaneous binding', () => {
    const inp = createInput(window as unknown as EventTarget);
    key('ArrowLeft');
    expect(inp.read().steer).toBe(-1);
    key('Space');
    expect(inp.read().handbrake).toBe(1);
  });

  it('opposite steering keys cancel rather than fighting', () => {
    const inp = createInput(window as unknown as EventTarget);
    key('KeyA'); key('KeyD');
    expect(inp.read().steer).toBe(0);
  });

  it('releases every key when the window loses focus (no stuck throttle on alt-tab)', () => {
    const inp = createInput(window as unknown as EventTarget);
    key('KeyW');
    expect(inp.read().throttle).toBe(1);
    fire('blur', {});
    expect(inp.read().throttle).toBe(0);
  });

  it('reports an edge exactly once per press', () => {
    const inp = createInput(window as unknown as EventTarget);
    key('KeyC');
    expect(inp.pollEdges().has('camera')).toBe(true);
    expect(inp.pollEdges().size).toBe(0);
  });

  it('ignores key repeat for edges but keeps the hold state', () => {
    const inp = createInput(window as unknown as EventTarget);
    key('KeyC'); inp.pollEdges();
    fire('keydown', { code: 'KeyC', repeat: true });
    expect(inp.pollEdges().has('camera')).toBe(false);
  });
});

describe('rebinding', () => {
  it('moves a key out of its old action so no two actions share one key', () => {
    const inp = createInput(window as unknown as EventTarget);
    inp.rebind('boost', 'KeyW');
    const i = inp.read();
    key('KeyW');
    const after = inp.read();
    expect(after.boost).toBe(true);
    expect(after.throttle).toBe(0);          // throttle lost its binding — that is the point
    void i;
  });

  it('survives a reload through localStorage', () => {
    const a = createInput(window as unknown as EventTarget);
    a.rebind('timeCut', 'KeyJ');
    a.save();
    const b = createInput(window as unknown as EventTarget);
    key('KeyJ');
    expect(b.read().timeCut).toBe(true);
  });

  it('reset restores every default and clears the stolen keys', () => {
    const inp = createInput(window as unknown as EventTarget);
    inp.rebind('boost', 'KeyW');
    inp.resetBindings();
    key('KeyW');
    const i = inp.read();
    expect(i.throttle).toBe(1);
    expect(i.boost).toBe(false);
  });

  it('has a binding for every declared action', () => {
    for (const a of ACTIONS) expect(DEFAULT_KEYS[a].length).toBeGreaterThan(0);
  });
});

describe('gamepad', () => {
  const pad = (axes: number[], buttons: number[] = []): GamepadLike => ({
    id: 'Standard Gamepad', axes, buttons: buttons.map((v) => ({ value: v })),
  });

  it('applies a deadzone so a worn stick at rest does not creep', () => {
    pads = [pad([DEFAULT_PAD.deadzone * 0.6, 0, -1, -1, 0, -1])];
    const inp = createInput(window as unknown as EventTarget);
    expect(inp.read().steer).toBe(0);
  });

  it('renormalises past the deadzone so full tilt still reads as 1.0', () => {
    pads = [pad([1, 0, 1, -1, 0, -1])];
    const inp = createInput(window as unknown as EventTarget);
    expect(inp.read().steer).toBeCloseTo(1, 6);
  });

  it('curves the steer axis so small corrections are fine', () => {
    pads = [pad([0.55, 0, 1, -1, 0, -1])];
    const inp = createInput(window as unknown as EventTarget);
    const s = inp.read().steer;
    const linear = (0.55 - DEFAULT_PAD.deadzone) / (1 - DEFAULT_PAD.deadzone);
    expect(s).toBeLessThan(linear);        // exponent > 1 → less response mid-travel
    expect(s).toBeGreaterThan(0);
  });

  it('reads triggers as ANALOGUE pressure, not just a click', () => {
    const b = new Array(17).fill(0);
    b[DEFAULT_PAD.throttleButton] = 0.4; b[DEFAULT_PAD.brakeButton] = 0.9;
    pads = [pad([0, 0, -1, -1, 0, -1], b)];
    const inp = createInput(window as unknown as EventTarget);
    const i = inp.read();
    expect(i.throttle).toBeCloseTo(0.4, 5);
    expect(i.brake).toBeCloseTo(0.9, 5);
  });

  it('also accepts the xinput axis mirror, rest at -1', () => {
    pads = [pad([0, 0, 1, 1, 0, 1])];   // triggers fully in via the axis mirror, buttons absent
    const inp = createInput(window as unknown as EventTarget);
    const i = inp.read();
    expect(i.throttle).toBeCloseTo(1, 5);
    expect(i.brake).toBeCloseTo(1, 5);
  });

  it('reads zero throttle when the trigger axes are at rest', () => {
    pads = [pad([0, 0, -1, -1, 0, -1])];
    const inp = createInput(window as unknown as EventTarget);
    const i = inp.read();
    expect(i.throttle).toBe(0);
    expect(i.brake).toBe(0);
  });

  it('maps shoulder buttons to nitrous and Time Cut', () => {
    const b = new Array(17).fill(0);
    b[DEFAULT_PAD.boost] = 1; b[DEFAULT_PAD.timeCut] = 1;
    pads = [pad([0, 0, -1, -1, 0, -1], b)];
    const inp = createInput(window as unknown as EventTarget);
    const i = inp.read();
    expect(i.boost).toBe(true);
    expect(i.timeCut).toBe(true);
  });

  it('keyboard still works with a pad connected, and the pad cannot un-press it', () => {
    pads = [pad([0, 0, -1, -1, 0, -1])];
    const inp = createInput(window as unknown as EventTarget);
    key('KeyD');
    expect(inp.read().steer).toBe(1);
  });

  it('reports connection state', () => {
    const inp = createInput(window as unknown as EventTarget);
    pads = [pad([0, 0, -1, -1, 0, -1])];
    inp.read();
    expect(inp.padConnected).toBe(true);
    expect(inp.padName).toMatch(/Gamepad/i);
  });
});
