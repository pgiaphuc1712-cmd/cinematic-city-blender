/**
 * On-screen failure surface.
 *
 * A driving game that fails on someone's machine and shows a black rectangle tells them nothing
 * and tells me nothing. Every fatal path here ends in readable text plus the numbers that
 * actually distinguish the causes: draw calls (did the backend initialise?) and a frame counter
 * (did the loop survive?).
 */

export interface Diag {
  /** a hard failure: shows the panel and stops the loop */
  fatal(err: unknown): void;
  /** a non-fatal warning line */
  warn(msg: string): void;
  /** called every frame with the renderer's own stats */
  tick(calls: number, tris: number): void;
  /** report the active backend once the renderer is constructed */
  backend(name: string): void;
  dispose(): void;
}

export function createDiag(): Diag {
  const panel = document.createElement('div');
  panel.id = 'diag';
  panel.hidden = true;
  const title = document.createElement('b');
  const body = document.createElement('pre');
  const stats = document.createElement('span');
  stats.className = 'diag-stats';
  panel.append(title, body, stats);
  document.body.append(panel);

  let dead = false;
  let frames = 0;
  let lastCalls = -1;
  let lastTris = -1;
  let backendName = '?';
  let checkedInit = false;
  const t0 = performance.now();

  const show = (kind: string, msg: string, detail = '') => {
    panel.hidden = false;
    panel.classList.add(kind);
    title.textContent = kind === 'fatal' ? 'MIDNIGHT CIRCUIT — failed to run' : 'MIDNIGHT CIRCUIT — warning';
    body.textContent = detail ? `${msg}\n\n${detail}` : msg;
  };

  const onError = (e: ErrorEvent) => {
    if (dead) return;
    api.fatal(e.error ?? e.message);
  };
  const onRejection = (e: PromiseRejectionEvent) => {
    if (dead) return;
    api.fatal(e.reason);
  };
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  const api: Diag = {
    fatal(err) {
      if (dead) return;
      dead = true;
      const e = err as Error;
      const msg = e?.message ? String(e.message) : String(err);
      // The stack's first frames are the useful part; the rest is bundler noise.
      const stack = (e?.stack ?? '').split('\n').slice(1, 6).join('\n');
      show('fatal', msg, stack);
      console.error('[MidnightCircuit] fatal', err);
    },

    warn(msg) {
      if (dead) return;
      show('warn', msg, `backend: ${backendName} · frames: ${frames} · draw calls: ${lastCalls} · triangles: ${lastTris}`);
    },

    backend(name) { backendName = name; },

    tick(calls, tris) {
      frames++;
      lastCalls = calls; lastTris = tris;
      if (dead || checkedInit) return;
      // A WebGPU/WebGL context that never initialised renders nothing but throws nothing, so
      // the only tell is that the frame counter climbs while the draw calls stay at zero.
      if (performance.now() - t0 > 2500 && frames > 30) {
        checkedInit = true;
        if (calls === 0) {
          show('warn', 'The renderer is running but drawing nothing.',
            `backend: ${backendName} · frames: ${frames} · draw calls: 0\n\n`
            + 'This usually means the WebGPU device or the WebGL2 fallback did not initialise. '
            + 'Try chrome://gpu, or launch with --use-angle=d3d11.');
        } else if (tris === 0) {
          show('warn', 'The renderer drew zero triangles.', `backend: ${backendName} · draw calls: ${calls}`);
        }
      }
    },

    dispose() {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      panel.remove();
    },
  };

  return api;
}
