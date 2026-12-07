#!/usr/bin/env python3
"""Run Saucer locally, with "Save as default" writing to the project.

usage: python3 tools/serve.py [port]     (default 8000), then open http://localhost:8000

Serves the project folder on this computer only (127.0.0.1) and never lets the browser
cache game files. One write route: POST /__look updates assets/look-defaults.json.
"""
import json, os, sys, tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOOK_FILE = os.path.join(ROOT, 'assets', 'look-defaults.json')
MODES = {'real', 'comic', 'comicbook'}
MAX_BODY = 64 * 1024


def read_looks():
    try:
        with open(LOOK_FILE, encoding='utf-8') as f:
            data = json.load(f)
        if isinstance(data, dict) and isinstance(data.get('looks'), dict):
            return data
    except (OSError, ValueError):
        pass
    return {'mode': None, 'looks': {}}


def write_looks(data):
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(LOOK_FILE), suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.write('\n')
        os.chmod(tmp, 0o644)
        os.replace(tmp, LOOK_FILE)
    except BaseException:
        if os.path.exists(tmp):
            os.unlink(tmp)
        raise


def valid_snapshot(s):
    return (isinstance(s, list) and len(s) == 5 and all(isinstance(x, dict) for x in s)
            and s[4].get('art') == 1 and isinstance(s[4].get('grade'), dict)
            and isinstance(s[4].get('at'), (int, float)))


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, code, body):
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def same_origin(self):
        origin = urlsplit(self.headers.get('Origin') or '')
        return (origin.scheme == 'http' and origin.hostname in ('localhost', '127.0.0.1')
                and origin.port == self.server.server_address[1])

    def do_POST(self):
        if urlsplit(self.path).path != '/__look':
            return self.reply(404, {'error': 'not found'})
        if not self.same_origin() or (self.headers.get('Content-Type') or '').split(';')[0] != 'application/json':
            return self.reply(403, {'error': 'refused'})
        try:
            size = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            size = -1
        if size <= 0 or size > MAX_BODY:
            return self.reply(413, {'error': 'bad size'})
        try:
            msg = json.loads(self.rfile.read(size))
        except ValueError:
            return self.reply(400, {'error': 'bad json'})
        if not isinstance(msg, dict):
            return self.reply(400, {'error': 'bad message'})
        data = read_looks()
        if msg.get('clear') in MODES:
            data['looks'].pop(msg['clear'], None)
            if data.get('mode') == msg['clear']:
                data['mode'] = next(iter(data['looks']), None)
        elif msg.get('mode') in MODES and valid_snapshot(msg.get('snapshot')):
            data['mode'] = msg['mode']
            data['looks'][msg['mode']] = msg['snapshot']
        else:
            return self.reply(400, {'error': 'bad look'})
        write_looks(data)
        self.reply(200, data)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    server = ThreadingHTTPServer(('127.0.0.1', port), partial(Handler, directory=ROOT))
    print(f'Saucer: http://localhost:{port}  (Ctrl+C stops it)', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
