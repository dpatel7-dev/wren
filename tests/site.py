#!/usr/bin/env python3
"""The test site, for Linux: the same pages as site.ps1, on this computer only."""
import json, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PAGES = json.loads((Path(__file__).parent / 'site' / 'pages.json').read_text('utf-8'))


class Site(BaseHTTPRequestHandler):
    def go(self, to):
        self.send_response(302); self.send_header('Location', to); self.send_header('Content-Length', '0'); self.end_headers()

    def do_GET(self):
        p = PAGES.get(self.path.split('?')[0]); b = ('<!doctype html><meta charset=utf-8>' + (p or '<title>No</title>')).encode()
        self.send_response(200 if p else 404); self.send_header('Content-Type', 'text/html'); self.send_header('Cache-Control', 'no-store'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_POST(self):
        form = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode()
        self.go('/welcome' if self.path == '/joined' or 'right-horse-9' in form else '/login')

    def log_message(self, *_): pass


ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 9380), Site).serve_forever()
