import json
from http.server import BaseHTTPRequestHandler
from backend.server import advise


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(length) or b"{}")
            body = json.dumps(advise(data)).encode()
            code = 200
        except Exception as exc:
            body = json.dumps({"error": str(exc)}).encode()
            code = 400
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)
        self.wfile.flush()
