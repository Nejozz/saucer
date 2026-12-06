#!/usr/bin/env python3
"""Capture paused, settled frames of Saucer.

usage: python3 tools/shot.py OUT_DIR "view=pilot&t=12" ["view=front&t=4&off=hatch" ...]
       options: --size 960x540  --base http://localhost:8765/index.html  --local-three /path/node_modules

Each spec is URL options (see src/testmode.js); `paused` is added for you. The tool waits
for <html data-ready="1">, never for a fixed time, then writes OUT_DIR/<spec>.png.
--local-three serves three.js and lil-gui from a local node_modules (for offline machines).
Needs: pip install playwright && playwright install chromium (or set CHROME to a Chrome binary).
"""
import asyncio, os, re, sys
from playwright.async_api import async_playwright

def args():
    a = sys.argv[1:]; opt = {'size': '960x540', 'base': 'http://localhost:8765/index.html', 'local-three': None}
    rest = []
    while a:
        x = a.pop(0)
        if x.startswith('--'): opt[x[2:]] = a.pop(0)
        else: rest.append(x)
    if len(rest) < 2: print(__doc__); sys.exit(2)
    return opt, rest[0], rest[1:]

async def main():
    opt, out, specs = args()
    os.makedirs(out, exist_ok=True)
    w, h = map(int, opt['size'].split('x'))
    chrome = os.environ.get('CHROME')
    gl = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] if os.environ.get('SOFTWARE_GL') else []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=chrome, args=gl) if chrome else await p.chromium.launch(args=gl)
        errors = 0
        for spec in specs:
            pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
            pg.on('pageerror', lambda e: print('  page error:', e))
            seen = set()
            def on_console(msg):
                if msg.type in ('warning', 'error') and 'GPU stall' not in msg.text and msg.text not in seen:
                    seen.add(msg.text); print(f'  console {msg.type}:', msg.text[:200])
            pg.on('console', on_console)
            if opt['local-three']:
                nm = opt['local-three'].rstrip('/') + '/'
                async def route(r):
                    u = r.request.url
                    tv = os.environ.get('THEATRE_VENDOR')      # local ESM builds of @theatre/core and studio
                    if tv and '/npm/@theatre/' in u:
                        name = ('theatre-dataverse.js' if 'dataverse' in u else u.rsplit('/', 1)[-1] if u.endswith('inner.js')
                                else 'theatre-studio.js' if 'studio' in u else 'theatre-core.js')
                        return await r.fulfill(path=os.path.join(tv, name), content_type='application/javascript')
                    for pkg in ('three', 'lil-gui'):
                        m = re.search(r'npm/' + pkg + r'@[^/]+/(.*)', u)
                        if m: return await r.fulfill(path=nm + pkg + '/' + m.group(1), content_type='application/javascript')
                    await r.continue_()
                await pg.route('**/cdn.jsdelivr.net/**', route)
            await pg.goto(opt['base'] + '?paused&' + spec)
            try:
                await pg.wait_for_selector('html[data-ready="1"]', timeout=180000)
            except Exception:
                print('  NOT READY:', spec); errors += 1; await pg.close(); continue
            name = re.sub(r'[^a-z0-9=,.-]+', '_', spec.lower())
            await pg.screenshot(path=f'{out}/{name}.png')
            print('  ok', f'{out}/{name}.png')
            await pg.close()
        await b.close()
        sys.exit(1 if errors else 0)

asyncio.run(main())
