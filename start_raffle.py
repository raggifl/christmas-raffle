#!/usr/bin/env python3
"""
Company Party Raffle - Local Standalone Server & Launcher
Starts a lightweight local HTTP server and opens the raffle in your default browser.
"""

import http.server
import socketserver
import webbrowser
import os
import sys

PORT = 8080
DIRECTORY = os.path.dirname(os.path.abspath(__file__))

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def log_message(self, format, *args):
        # Clean logging
        pass

def main():
    os.chdir(DIRECTORY)
    
    # Try preferred port, or fall back to an available one
    port = PORT
    for attempt in range(10):
        try:
            with socketserver.TCPServer(("", port), Handler) as httpd:
                url = f"http://localhost:{port}"
                print("\n" + "=" * 60)
                print(f"  🎄  GRANDE GRANDE Christmas Raffle is running at:")
                print(f"      {url}")
                print("=" * 60)
                print("  Press Ctrl+C to stop the server when finished.\n")
                
                # Open browser
                webbrowser.open(url)
                
                try:
                    httpd.serve_forever()
                except KeyboardInterrupt:
                    print("\nStopping raffle server. Have a great party! 🎉")
                    sys.exit(0)
                break
        except OSError:
            port += 1

if __name__ == "__main__":
    main()
