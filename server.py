"""
Simple HTTP Development Server with COOP/COEP Headers
Enables WebAssembly multi-threading & SharedArrayBuffer for FFmpeg.wasm
"""

import http.server
import webbrowser
import os
import sys
import threading
import urllib.parse

DEFAULT_PORT = 3000

_shutdown_lock = threading.Lock()
_shutdown_initiated = False


class WasmHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Mandatory headers for WebAssembly SharedArrayBuffer / FFmpeg.wasm
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        super().end_headers()

    def do_POST(self):
        if self.path == '/api/shutdown':
            self._handle_shutdown()
            return
        super().do_POST()

    def _is_same_origin(self):
        origin = self.headers.get('Origin')
        if not origin:
            return True
        parsed = urllib.parse.urlparse(origin)
        port = self.server.server_address[1]
        allowed_hosts = {f'127.0.0.1:{port}', f'localhost:{port}'}
        return parsed.netloc in allowed_hosts

    def _handle_shutdown(self):
        global _shutdown_initiated
        if not self._is_same_origin():
            self.send_response(403)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(b'{"status": "error", "message": "Forbidden origin"}')
            return

        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        self.wfile.write(b'{"status": "ok", "message": "Server shutting down"}')
        self.wfile.flush()

        with _shutdown_lock:
            if _shutdown_initiated:
                return
            _shutdown_initiated = True

        print("\n" + "=" * 50)
        print("  [INFO] Exit command received. Server is shutting down...")
        print("=" * 50)
        threading.Thread(target=self.server.shutdown, daemon=True).start()

    def log_message(self, format, *args):
        # Clean logging with safe arg check
        if len(args) >= 2:
            sys.stdout.write(f"[{self.log_date_time_string()}] {args[0]} - {args[1]}\n")
        else:
            sys.stdout.write(f"[{self.log_date_time_string()}] {format % args}\n")


def find_available_port(start_port=3000):
    import socket
    port = start_port
    while port < start_port + 50:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(('127.0.0.1', port)) != 0:
                return port
        port += 1
    return start_port


def run_server():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = find_available_port(DEFAULT_PORT)
    server_address = ('127.0.0.1', port)

    http.server.ThreadingHTTPServer.allow_reuse_address = True
    with http.server.ThreadingHTTPServer(server_address, WasmHTTPRequestHandler) as httpd:
        url = f"http://localhost:{port}"
        print("=" * 60)
        print("  UNITOOLS STUDIO - LOCAL DEV SERVER")
        print(f"  Local Server: {url}")
        print("  Headers injected: Cross-Origin-Opener-Policy & Cross-Origin-Embedder-Policy")
        print("  Press Ctrl+C to stop the server.")
        print("=" * 60)

        try:
            if '--no-browser' not in sys.argv:
                webbrowser.open(url)
        except Exception:
            pass
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")


if __name__ == '__main__':
    run_server()
