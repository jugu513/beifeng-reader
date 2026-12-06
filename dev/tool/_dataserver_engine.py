# -*- coding: utf-8 -*-
"""北风数据服务 · Python 引擎（内嵌进启动 bat，自包含，仅标准库）
用法: python bf_serve.py <port> <html-file> [app-dir]
路由: /api/boot、/api/data/*（GET/PUT/DELETE）、静态首页。只绑 127.0.0.1。
数据根: BEIFENG_DATA_DIR > <app-dir>/data-dir.txt > <app-dir>/data。
"""
import sys, os, re, json, tempfile, hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
HTML_FILE = sys.argv[2] if len(sys.argv) > 2 else 'index.html'
APP_DIR = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 else os.path.dirname(os.path.abspath(HTML_FILE))
KEY_RE = re.compile(r'^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$')
MAX_BODY = 256 * 1024 * 1024

def resolve_data_dir():
    env = os.environ.get('BEIFENG_DATA_DIR')
    if env and env.strip():
        p = env.strip()
        return p if os.path.isabs(p) else os.path.join(APP_DIR, p), 'env'
    cfg = os.path.join(APP_DIR, 'data-dir.txt')
    try:
        if os.path.exists(cfg):
            with open(cfg, 'r', encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#'):
                        p = line if os.path.isabs(line) else os.path.join(APP_DIR, line)
                        return p, 'file'
    except Exception:
        pass
    return os.path.join(APP_DIR, 'data'), 'default'

DATA_DIR, DATA_SOURCE = resolve_data_dir()
try:
    os.makedirs(DATA_DIR, exist_ok=True)
except Exception:
    pass

def list_keys():
    out = []
    try:
        for f in os.listdir(DATA_DIR):
            if f.endswith('.json') and KEY_RE.match(f[:-5]):
                out.append(f[:-5])
    except Exception:
        pass
    return sorted(out)

def etag_of(path):
    try:
        with open(path, 'rb') as f:
            return '"' + hashlib.sha1(f.read()).hexdigest()[:16] + '"'
    except Exception:
        return None

def atomic_write(path, text):
    d = os.path.dirname(path)
    tmp = None
    try:
        os.makedirs(d, exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix='.' + os.path.basename(path) + '.tmp-', dir=d)
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
        return True
    except Exception:
        try:
            if tmp: os.unlink(tmp)
        except Exception:
            pass
        return False

class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a):
        pass
    def _json(self, code, obj):
        b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('content-type', 'application/json; charset=utf-8')
        self.send_header('cache-control', 'no-store')
        self.send_header('content-length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def _static(self):
        try:
            with open(HTML_FILE, 'rb') as f:
                b = f.read()
        except Exception as e:
            self.send_response(500); self.end_headers(); return
        self.send_response(200)
        self.send_header('content-type', 'text/html; charset=utf-8')
        self.send_header('cache-control', 'no-store')
        self.send_header('content-length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)
    def do_GET(self):
        import urllib.parse
        url = urllib.parse.urlsplit(self.path).path
        try:
            if url == '/api/boot':
                return self._json(200, {'ok': True, 'version': 1, 'dataDir': DATA_DIR, 'source': DATA_SOURCE, 'mode': 'dir', 'keys': list_keys(), 'cap': MAX_BODY, 'snapshotEtag': etag_of(os.path.join(DATA_DIR, 'snapshot.json'))})
            if url in ('/api/data', '/api/data/'):
                return self._json(200, {'ok': True, 'keys': list_keys()})
            if url.startswith('/api/data/') and not re.match(r'^/api/data/[A-Za-z0-9][A-Za-z0-9_-]{0,63}$', url):
                return self._json(400, {'ok': False, 'error': 'bad key'})
            m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
            if m:
                key = m.group(1)
                fp = os.path.join(DATA_DIR, key + '.json')
                try:
                    with open(fp, 'r', encoding='utf-8') as f:
                        b = f.read().encode('utf-8')
                except Exception:
                    return self._json(404, {'ok': False, 'error': 'not found'})
                self.send_response(200)
                self.send_header('content-type', 'application/json; charset=utf-8')
                self.send_header('cache-control', 'no-store')
                et = etag_of(fp)
                if et: self.send_header('ETag', et)
                self.send_header('content-length', str(len(b)))
                self.end_headers()
                self.wfile.write(b)
                return
            return self._static()
        except Exception as e:
            self._json(500, {'ok': False, 'error': str(e)})
    def do_PUT(self):
        import urllib.parse
        url = urllib.parse.urlsplit(self.path).path
        m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
        if not m:
            return self._json(400, {'ok': False, 'error': 'bad key'})
        key = m.group(1)
        fp = os.path.join(DATA_DIR, key + '.json')
        if_match = self.headers.get('If-Match')
        if if_match:
            cur = etag_of(fp)
            if (cur and cur != if_match) or (not cur and if_match != '*'):
                return self._json(409, {'ok': False, 'error': 'conflict', 'etag': cur})
        try:
            n = int(self.headers.get('content-length', '0'))
        except Exception:
            return self._json(400, {'ok': False, 'error': 'bad length'})
        if n <= 0 or n > MAX_BODY:
            return self._json(413, {'ok': False, 'error': 'too large'})
        body = self.rfile.read(n).decode('utf-8', 'replace')
        try:
            json.loads(body)
        except Exception:
            return self._json(400, {'ok': False, 'error': 'invalid json'})
        if not atomic_write(fp, body):
            return self._json(500, {'ok': False, 'error': 'write failed'})
        return self._json(200, {'ok': True, 'key': key, 'etag': etag_of(fp)})
    def do_DELETE(self):
        import urllib.parse
        url = urllib.parse.urlsplit(self.path).path
        m = re.match(r'^/api/data/([A-Za-z0-9][A-Za-z0-9_-]{0,63})$', url)
        if not m:
            return self._json(400, {'ok': False, 'error': 'bad key'})
        key = m.group(1)
        try:
            os.unlink(os.path.join(DATA_DIR, key + '.json'))
        except Exception:
            pass
        return self._json(200, {'ok': True, 'key': key})

if __name__ == '__main__':
    srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    print('Beifeng (python) -> http://127.0.0.1:%d/  data=%s' % (PORT, DATA_DIR))
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
