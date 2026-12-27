"""
Simple HTTP Development Server with COOP/COEP Headers
Enables WebAssembly multi-threading & SharedArrayBuffer for FFmpeg.wasm
"""

import http.server
import socketserver
import webbrowser
import os
import sys
import threading
import time

DEFAULT_PORT = 3000

class WasmHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Mandatory headers for WebAssembly SharedArrayBuffer / FFmpeg.wasm
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'require-corp')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        super().end_headers()

    def do_POST(self):
        if self.path == '/api/shutdown':
            self._handle_shutdown()
            return
        super().do_POST()

    def do_GET(self):
        if self.path == '/api/shutdown':
            self._handle_shutdown()
            return
        super().do_GET()

    def _handle_shutdown(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        self.wfile.write(b'{"status": "ok", "message": "Server shutting down"}')
        print("\n" + "=" * 50)
        print("  [INFO] Exit command received. Server is shutting down...")
        print("=" * 50)
        threading.Thread(target=self._delayed_exit).start()

    def _delayed_exit(self):
        time.sleep(0.5)
        os._exit(0)

    def log_message(self, format, *args):
        # Clean logging
        sys.stdout.write(f"[{self.log_date_time_string()}] {args[0]} - {args[1]}\n")

def find_available_port(start_port=3000):
    import socket
    port = start_port
    while port < start_port + 50:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(('localhost', port)) != 0:
                return port
        port += 1
    return start_port

def run_server():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = find_available_port(DEFAULT_PORT)
    server_address = ('', port)

    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(server_address, WasmHTTPRequestHandler) as httpd:
        url = f"http://localhost:{port}"
        print("=" * 60)
        print("  THEBESTPDF - MP4 TO GIF CONVERTER")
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
