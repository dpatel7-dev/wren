#!/usr/bin/env python3
"""Nerdium Cloud: keeps one sealed box for each person, and hands it to their computers. Python and nothing else.

The box is locked on your computer with a key made from your sync password (ui/cloud.js). What gets here can't be opened here.
For each account this keeps: a name, a scrambled proof of the password, the box, and which computers are signed in.

Caddy stands in front and does https (setup.sh). Settings live in $NERDIUM_DATA/config.json, and the dashboard changes them.
"""
import base64, hashlib, hmac, json, os, re, secrets, shutil, sqlite3, sys, threading, time, urllib.parse, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DATA = Path(os.environ.get('NERDIUM_DATA', '/var/lib/nerdium')); DATA.mkdir(parents=True, exist_ok=True)
HERE = Path(__file__).resolve().parent; PORT = int(os.environ.get('PORT', 8723)); BOX_MAX, BODY_MAX = 2_000_000, 2_900_000
STARTED, LOCK = time.time(), threading.RLock()
db = sqlite3.connect(DATA / 'cloud.db', check_same_thread=False, isolation_level=None); db.row_factory = sqlite3.Row
db.executescript('''PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, google TEXT UNIQUE, auth TEXT, salt TEXT, rev INTEGER NOT NULL DEFAULT 0, box TEXT, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS devices(id TEXT PRIMARY KEY, person INTEGER NOT NULL REFERENCES people(id) ON DELETE CASCADE, token TEXT UNIQUE NOT NULL, name TEXT NOT NULL, made INTEGER NOT NULL, seen INTEGER NOT NULL);''')

sha = lambda s: hashlib.sha256(s.encode()).hexdigest()
now = lambda: int(time.time())


def config():
    try:
        return json.loads((DATA / 'config.json').read_text())
    except (OSError, ValueError):
        return {}


def configure(**new):
    c = {**config(), **new}; p = DATA / 'config.new'; p.write_text(json.dumps(c, indent=1)); p.chmod(0o600); p.replace(DATA / 'config.json')


PEPPER = config().get('pepper') or secrets.token_hex(32)
configure(pepper=PEPPER)


class No(Exception):
    def __init__(self, status, text):
        self.status, self.text = status, text


# ── not too many tries ──
tries = {}


def slowly(who, what, most, every):
    """At most this many in this many seconds, for one address."""
    with LOCK:
        if len(tries) > 20000:
            tries.clear()
        k, t = (who, what), time.time(); l = [x for x in tries.get(k, []) if t - x < every]
        if len(l) >= most:
            raise No(429, 'Too many tries. Wait a few minutes')
        tries[k] = l + [t]


links = {}  # people on their way through Google: code -> {secret, device, token, user, at}


def text(m, k, most=200, shape=None):
    v = m.get(k)
    if not isinstance(v, str) or not v or len(v) > most or shape and not re.fullmatch(shape, v):
        raise No(400, 'That isn’t right: ' + k)
    return v


NAME, KEY = r'[a-z0-9_.-]{3,30}', r'[A-Za-z0-9+/=]{20,100}'


def sign_in(person, device):
    """A new computer: it gets a token, and only the token's fingerprint stays here."""
    token = secrets.token_urlsafe(32)
    db.execute('INSERT INTO devices VALUES(?,?,?,?,?,?)', (secrets.token_hex(6), person, sha(token), (device or 'A computer')[:60], now(), now()))
    db.execute('DELETE FROM devices WHERE person=? AND id NOT IN (SELECT id FROM devices WHERE person=? ORDER BY seen DESC LIMIT 20)', (person, person))
    return token


class Api(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version = 'nerdium', '', 'HTTP/1.1'
    def log_message(self, *_): pass

    # ── plumbing ──
    def ip(self):
        return (self.headers.get('X-Forwarded-For') or self.client_address[0]).split(',')[-1].strip()

    def reply(self, status, body, kind='application/json', **more):
        b = json.dumps(body).encode() if kind == 'application/json' else body.encode()
        self.send_response(status); self.send_header('Content-Type', kind + '; charset=utf-8'); self.send_header('Content-Length', str(len(b))); self.send_header('Cache-Control', 'no-store'); self.send_header('X-Content-Type-Options', 'nosniff')
        for k, v in more.items():
            self.send_header(k.replace('_', '-'), v)
        self.end_headers(); self.wfile.write(b)

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > BODY_MAX:
            self.close_connection = True; raise No(413, 'That’s too much to keep')
        try:
            m = json.loads(self.rfile.read(n) or b'{}')
        except ValueError:
            m = None
        if not isinstance(m, dict):
            raise No(400, 'That isn’t right')
        return m

    def me(self):
        t = (self.headers.get('Authorization') or '').removeprefix('Bearer ').strip(); r = t and db.execute('SELECT d.id AS device, d.seen, p.* FROM devices d JOIN people p ON p.id=d.person WHERE d.token=?', (sha(t),)).fetchone()
        if not r:
            raise No(401, 'Sign in again')
        if now() - r['seen'] > 60:
            db.execute('UPDATE devices SET seen=? WHERE id=?', (now(), r['device']))
        return r

    def boss(self):
        slowly(self.ip(), 'admin', 30, 300); want = config().get('admin', ''); got = sha(self.headers.get('X-Admin') or '')
        if not want or not hmac.compare_digest(want, got):
            raise No(403, 'That isn’t the admin key')

    def go(self, method):
        path = urllib.parse.urlparse(self.path)
        try:
            if method == 'GET' and path.path.startswith('/link/'):
                return self.link_page(path.path[6:])
            if method == 'GET' and path.path in ('/auth/start', '/auth/done'):
                return self.google(path)
            f = ROADS.get((method, path.path)) or (method == 'DELETE' and path.path.startswith('/v1/devices/') and Api.device_out)
            if not f:
                raise No(404, 'There’s nothing here')
            m = self.body() if method in ('POST', 'PUT') else {}
            with LOCK:
                r = f(self, m)
            self.reply(*r) if isinstance(r, tuple) else self.reply(200, r)
        except No as e:
            self.reply(e.status, {'error': e.text})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as e:  # one bad request shouldn't say more than it has to, or stop the others
            print('went wrong:', method, path.path, type(e).__name__, e, file=sys.stderr, flush=True); self.reply(500, {'error': 'Something went wrong here'})

    def do_GET(self): self.go('GET')
    def do_POST(self): self.go('POST')
    def do_PUT(self): self.go('PUT')
    def do_DELETE(self): self.go('DELETE')

    # ── people ──
    def hello(self, _):
        c = config(); return {'nerdium': True, 'version': version(), 'google': bool(c.get('google_id') and c.get('google_secret')), 'open': c.get('open', True)}

    def salt(self, m):
        """Somebody who isn't here gets an answer too, always the same one, so this can't be used to find out who is."""
        slowly(self.ip(), 'salt', 40, 600); name = text(m, 'user', 30); r = db.execute('SELECT salt FROM people WHERE name=? AND auth IS NOT NULL', (name,)).fetchone()
        return {'salt': r['salt'] if r else base64.b64encode(hmac.new(PEPPER.encode(), name.encode(), 'sha256').digest()[:16]).decode()}

    def signup(self, m):
        slowly(self.ip(), 'signup', 6, 3600); name, auth, salt = text(m, 'user', 30, NAME), text(m, 'auth', 100, KEY), text(m, 'salt', 100, KEY)
        if not config().get('open', True):
            raise No(403, 'New accounts are closed here')
        try:
            i = db.execute('INSERT INTO people(name,auth,salt,made) VALUES(?,?,?,?)', (name, sha(PEPPER + auth), salt, now())).lastrowid
        except sqlite3.IntegrityError:
            raise No(422, 'That name’s taken') from None
        return {'token': sign_in(i, m.get('device'))}

    def login(self, m):
        name, auth = text(m, 'user', 30), text(m, 'auth', 100, KEY); slowly(self.ip(), 'login', 20, 600); slowly(name, 'login', 30, 600); r = db.execute('SELECT id, auth FROM people WHERE name=?', (name,)).fetchone()
        if not hmac.compare_digest((r and r['auth']) or '0' * 64, sha(PEPPER + auth)):
            raise No(403, 'That name and password don’t go together')
        return {'token': sign_in(r['id'], m.get('device'))}

    def logout(self, _):
        db.execute('DELETE FROM devices WHERE id=?', (self.me()['device'],)); return {}

    def who(self, _):
        p = self.me(); return {'user': p['name'], 'sealed': bool(p['box']), 'salt': p['salt'], 'google': bool(p['google']), 'made': p['made'], 'rev': p['rev'], 'size': len(p['box'] or '')}

    def set_salt(self, m):
        p = self.me()
        if p['box']:
            raise No(400, 'There’s a sync password already')
        db.execute('UPDATE people SET salt=? WHERE id=?', (text(m, 'salt', 100, KEY), p['id'])); return {}

    def data(self, _):
        p = self.me(); return {'rev': p['rev'], 'box': p['box']}

    def keep(self, m):
        p = self.me(); box = text(m, 'box', BOX_MAX, r'[A-Za-z0-9+/=]+')
        if m.get('rev') != p['rev']:  # another computer got here first
            return 409, {'rev': p['rev']}
        db.execute('UPDATE people SET box=?, rev=rev+1 WHERE id=?', (box, p['id'])); return {'rev': p['rev'] + 1}

    def devices(self, _):
        p = self.me(); return {'devices': [{'id': d['id'], 'name': d['name'], 'seen': d['seen'], 'made': d['made'], 'here': d['id'] == p['device']} for d in db.execute('SELECT * FROM devices WHERE person=? ORDER BY seen DESC', (p['id'],))]}

    def device_out(self, _):
        db.execute('DELETE FROM devices WHERE person=? AND id=?', (self.me()['id'], self.path.rsplit('/', 1)[-1])); return {}

    def gone(self, _):
        db.execute('DELETE FROM people WHERE id=?', (self.me()['id'],)); return {}

    # ── Google: on its own page, in an ordinary browser, and then back to Nerdium ──
    def link(self, m):
        slowly(self.ip(), 'link', 20, 600); c = config()
        if not c.get('google_id'):
            raise No(404, 'Google isn’t set up here')
        for k in [k for k, v in links.items() if time.time() - v['at'] > 600]:
            del links[k]
        code = ''.join(secrets.choice('BCDFGHJKLMNPQRSTVWXZ') for _ in range(4)) + '-' + str(secrets.randbelow(9000) + 1000); secret = secrets.token_urlsafe(32)
        links[code] = {'secret': sha(secret), 'device': str(m.get('device') or 'A computer')[:60], 'at': time.time()}; return {'code': code, 'secret': secret, 'url': f'https://{self.headers.get("Host")}/link/{code}'}

    def poll(self, m):
        s = sha(text(m, 'secret', 100))
        for k, v in list(links.items()):
            if hmac.compare_digest(v['secret'], s):
                if v.get('token'):
                    del links[k]; return {'token': v['token'], 'user': v['user']}
                return {}
        raise No(404, 'That took too long. Try again')

    def page(self, title, inside, status=200):
        self.reply(status, f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>{title}</title><link rel="stylesheet" href="/style.css"><body class="small"><main class="card"><span class="logo"><i>{version()}</i>Nr</span><h1>{title}</h1>{inside}</main>', 'text/html', Content_Security_Policy="default-src 'none'; style-src 'self'; font-src 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'", Referrer_Policy='no-referrer')

    def link_page(self, code):
        v = links.get(code) if re.fullmatch(r'[A-Z]{4}-\d{4}', code) else None
        if not v or v.get('token'):
            return self.page('That link has run out', '<p>Go back to Nerdium and press “Continue with Google” again.</p>', 404)
        self.page('Sign in to Nerdium?', f'<p>Only carry on if you just asked for this, and Nerdium shows the same code:</p><p class="code">{code}</p><form action="/auth/start"><input type="hidden" name="code" value="{code}"><button class="main">It matches. Continue with Google</button></form>')

    def google(self, path):
        q, c = dict(urllib.parse.parse_qsl(path.query)), config(); back = f'https://{self.headers.get("Host")}/auth/done'
        if path.path == '/auth/start':
            v = links.get(q.get('code', ''))
            if not v:
                return self.page('That link has run out', '<p>Go back to Nerdium and try again.</p>', 404)
            v['state'], v['check'] = secrets.token_urlsafe(24), secrets.token_urlsafe(48); far = base64.urlsafe_b64encode(hashlib.sha256(v['check'].encode()).digest()).decode().rstrip('=')
            url = 'https://accounts.google.com/o/oauth2/v2/auth?' + urllib.parse.urlencode({'client_id': c['google_id'], 'redirect_uri': back, 'response_type': 'code', 'scope': 'openid email', 'state': v['state'], 'code_challenge': far, 'code_challenge_method': 'S256', 'prompt': 'select_account'})
            return self.reply(302, '', 'text/plain', Location=url, Set_Cookie=f'state={v["state"]}; Path=/auth; Max-Age=600; HttpOnly; Secure; SameSite=Lax')
        state = q.get('state', ''); v = next((x for x in links.values() if x.get('state') and hmac.compare_digest(x['state'], state)), None)
        if not v or f'state={state}' not in (self.headers.get('Cookie') or '') or not q.get('code'):
            return self.page('That didn’t work', '<p>Go back to Nerdium and try again.</p>', 400)
        v['state'] = None; form = urllib.parse.urlencode({'code': q['code'], 'client_id': c['google_id'], 'client_secret': c['google_secret'], 'redirect_uri': back, 'grant_type': 'authorization_code', 'code_verifier': v['check']}).encode()
        try:
            with urllib.request.urlopen('https://oauth2.googleapis.com/token', form, timeout=15) as r:  # straight from Google over https, so what it says is Google's
                part = json.load(r)['id_token'].split('.')[1]; who = json.loads(base64.urlsafe_b64decode(part + '=' * (-len(part) % 4)))
            assert who['aud'] == c['google_id'] and who['iss'] in ('https://accounts.google.com', 'accounts.google.com') and who['exp'] > time.time() and who['sub']
        except Exception as e:
            print('google said no:', type(e).__name__, file=sys.stderr, flush=True); return self.page('Google said no', '<p>Go back to Nerdium and try again.</p>', 502)
        with LOCK:
            r = db.execute('SELECT id, name FROM people WHERE google=?', (who['sub'],)).fetchone()
            if not r:
                if not config().get('open', True):
                    return self.page('New accounts are closed here', '<p>Ask whoever runs this server.</p>', 403)
                name = (who.get('email') or 'google')[:60]; name = name if not db.execute('SELECT 1 FROM people WHERE name=?', (name,)).fetchone() else f'{name} {secrets.token_hex(2)}'
                r = {'id': db.execute('INSERT INTO people(name,google,made) VALUES(?,?,?)', (name, who['sub'], now())).lastrowid, 'name': name}
            v['token'], v['user'] = sign_in(r['id'], v['device']), r['name']
        self.page('You’re in', '<p>You can close this, and go back to Nerdium.</p>')

    # ── looking after it ──
    def manage(self, _):
        self.boss(); c, d = config(), shutil.disk_usage(DATA); one = lambda q: db.execute(q).fetchone()[0]
        return {'version': version(), 'up': int(time.time() - STARTED), 'people': one('SELECT COUNT(*) FROM people'), 'devices': one('SELECT COUNT(*) FROM devices'), 'week': db.execute('SELECT COUNT(DISTINCT person) FROM devices WHERE seen>?', (now() - 604800,)).fetchone()[0], 'kept': one('SELECT COALESCE(SUM(LENGTH(box)),0) FROM people'), 'free': d.free, 'disk': d.total, 'domain': c.get('domain', ''), 'open': c.get('open', True), 'google_id': c.get('google_id', ''), 'google': bool(c.get('google_secret')), 'updated': int((DATA / 'updated').stat().st_mtime) if (DATA / 'updated').exists() else 0}

    def change(self, m):
        self.boss(); new = {}
        if isinstance(m.get('open'), bool):
            new['open'] = m['open']
        if 'google_id' in m:
            new['google_id'] = m['google_id'] and text(m, 'google_id', 120, r'[\w-]+\.apps\.googleusercontent\.com')
            if m.get('google_secret') or not m['google_id']:
                new['google_secret'] = m['google_id'] and text(m, 'google_secret', 120, r'[\w-]+')
        if 'domain' in m:
            new['domain'] = text(m, 'domain', 100, r'([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}')
        configure(**new)
        if 'domain' in new:
            (DATA / 'please').write_text('domain')  # setup.sh left something watching for this, which is allowed to change Caddy
        return {}

    def update(self, _):
        self.boss(); (DATA / 'please').write_text('update'); return {}


def version():
    try:
        return (HERE.parent / 'VERSION').read_text().strip()
    except OSError:
        return '0'


ROADS = {('GET', '/v1/hello'): Api.hello, ('POST', '/v1/salt'): Api.salt, ('POST', '/v1/signup'): Api.signup, ('POST', '/v1/login'): Api.login, ('POST', '/v1/logout'): Api.logout, ('GET', '/v1/me'): Api.who, ('POST', '/v1/salt/set'): Api.set_salt, ('GET', '/v1/data'): Api.data, ('PUT', '/v1/data'): Api.keep, ('GET', '/v1/devices'): Api.devices, ('DELETE', '/v1/account'): Api.gone, ('POST', '/v1/link'): Api.link, ('POST', '/v1/link/poll'): Api.poll, ('GET', '/v1/manage'): Api.manage, ('POST', '/v1/manage'): Api.change, ('POST', '/v1/manage/update'): Api.update}
if __name__ == '__main__':
    print(f'Nerdium Cloud {version()} on {PORT}', flush=True); ThreadingHTTPServer(('127.0.0.1', PORT), Api).serve_forever()
