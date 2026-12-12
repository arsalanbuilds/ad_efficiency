"""Serve only the isolated renderer fixture and public static files on localhost."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
import mimetypes

ROOT = Path(__file__).resolve().parents[1]

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        route = unquote(urlsplit(self.path).path)
        if route == "/":
            path = ROOT / "tests" / "world-browser.html"
        elif route.startswith("/static/"):
            path = (ROOT / route.lstrip("/")).resolve()
            if not path.is_relative_to(ROOT / "static"):
                self.send_error(403)
                return
        else:
            self.send_error(404)
            return
        if not path.is_file():
            self.send_error(404)
            return
        data = path.read_bytes()
        self.send_response(200)
        mime = "text/javascript" if path.suffix in (".js", ".mjs") else mimetypes.guess_type(path.name)[0]
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

if __name__ == "__main__":
    print("Renderer checks: http://127.0.0.1:7861", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 7861), Handler).serve_forever()
