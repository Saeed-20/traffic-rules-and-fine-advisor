import json
from http.server import BaseHTTPRequestHandler
from backend.server import RULES


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        body = json.dumps({"rules": [
            {"id": r, "body": b, "head": h} for r, b, h in RULES]}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)
        self.wfile.flush()
