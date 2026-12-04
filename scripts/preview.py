"""Serve a production build at a Pages-style subpath using only the Python standard library."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

PREFIX = "/TravelAtlas/"
BUILD = Path(__file__).resolve().parents[1] / "src/dist/atlas/browser"


class PagesHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = urlsplit(self.path).path
        if path in ("/", PREFIX.rstrip("/")):
            self.send_response(302)
            self.send_header("Location", PREFIX)
            self.end_headers()
            return None
        if not path.startswith(PREFIX):
            self.send_error(404)
            return None
        self.path = self.path[len(PREFIX) - 1:]
        return super().send_head()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()
    if not (BUILD / "index.html").is_file():
        parser.exit(1, "Run npm run build:atlas in src first.\n")
    server = ThreadingHTTPServer((args.bind, args.port), partial(PagesHandler, directory=BUILD))
    print(f"http://{args.bind}:{args.port}{PREFIX}", flush=True)
    server.serve_forever()
