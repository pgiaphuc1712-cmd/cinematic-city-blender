#!/usr/bin/env python3
"""
Build the stub shared libraries that let the `bpy` wheel import in a container with no X server.

    python3 tools/make_xstub.py /tmp/xstub
    LD_LIBRARY_PATH=/tmp/xstub ~/blendenv/bin/python -c "import bpy; print(bpy.app.version_string)"

Why this is needed: the PyPI `bpy` wheel links against libXrender, libXfixes, libxkbcommon, libXi,
libSM, libICE and libGL, and its USD plugin references glX* symbols. A headless sandbox usually has
none of them, and `apt` is not reachable on this one, so `import bpy` dies on the first missing .so.
None of it is ever CALLED in background mode — the loader only needs the files to exist and to export
the symbol names. So: compile an empty function for every undefined symbol, name the .so after each
missing library, and iterate until the import stops complaining.

This is a deliberate hack for an asset-baking step, not something to ship: the game never touches it.
"""

import os
import re
import subprocess
import sys


def undefined_symbols(bpy_init_so):
    out = subprocess.run(['nm', '-D', '--undefined-only', bpy_init_so], capture_output=True, text=True).stdout
    syms = {l.split()[-1].split('@')[0] for l in out.splitlines() if len(l.split()) >= 2}
    return sorted(s for s in syms if re.match(r'^(X|xkb|glX|gl|_X|Sm|Ice)', s))


def refresh(dst, syms, lib_names):
    compile_stubs(dst, syms)
    blob = open(os.path.join(dst, 'stubs.so'), 'rb').read()
    for name in lib_names:
        with open(os.path.join(dst, name), 'wb') as f:
            f.write(blob)


def compile_stubs(dst, syms):
    c = os.path.join(dst, 'stub.c')
    with open(c, 'w') as f:
        f.write('#include <stddef.h>\n')
        f.write(''.join('void %s(void){}\n' % s for s in syms))
    so = os.path.join(dst, 'stubs.so')
    subprocess.run(['gcc', '-shared', '-fPIC', '-o', so, c], check=True)
    return so


def main():
    dst = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '/tmp/xstub')
    os.makedirs(dst, exist_ok=True)
    # Locate the wheel WITHOUT importing it — importing is the thing that currently fails.
    bpy_init = os.path.join(sys.prefix, 'lib', 'python%d.%d' % sys.version_info[:2],
                            'site-packages', 'bpy', '__init__.so')
    if not os.path.exists(bpy_init):
        import glob
        hits = glob.glob(os.path.join(sys.prefix, 'lib', 'python*', 'site-packages', 'bpy', '__init__.so'))
        if not hits:
            sys.exit('no bpy wheel found in ' + sys.prefix + ' — pip install bpy==<matching version>')
        bpy_init = hits[0]
    syms = undefined_symbols(bpy_init)
    extra = []
    compile_stubs(dst, syms + extra)

    lib_stub_names = []       # every .so we faked; refreshed after each recompile, because a copy
                              # made before a symbol was added still lacks it (this looped at first)
    env = dict(os.environ, LD_LIBRARY_PATH=dst)
    for _ in range(80):
        p = subprocess.run([sys.executable, '-c', 'import bpy; print(bpy.app.version_string)'],
                           capture_output=True, text=True, env=env)
        if p.returncode == 0:
            print('bpy imports:', p.stdout.strip())
            print('stub dir:', dst, '— extra symbols added:', len(extra))
            return
        m = re.search(r'undefined symbol: (\w+)', p.stderr)
        if m:
            s = m.group(1)
            if s in extra:
                sys.exit('looped on symbol ' + s)
            extra.append(s)
            refresh(dst, syms + extra, lib_stub_names)
            print('stubbed symbol', s)
            continue
        m = re.search(r'ImportError: ([\w./-]+): cannot open shared object file', p.stderr)
        if m:
            name = m.group(1).split('/')[-1]
            if name not in lib_stub_names:
                lib_stub_names.append(name)
            refresh(dst, syms + extra, lib_stub_names)
            print('stubbed library', name)
            continue
        sys.exit(p.stderr[-400:])
    sys.exit('did not converge')


if __name__ == '__main__':
    main()
