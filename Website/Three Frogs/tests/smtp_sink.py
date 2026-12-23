"""Minimal mail catcher for local testing.

Saves every message PHP's mail() sends as NNN.eml in the given folder instead of
delivering it, so tests (and you) can read reset links, verification links and
booking emails.

Usage: python tests/smtp_sink.py <port> <output-folder>       SMTP server (Windows)
       python tests/smtp_sink.py --stdin <output-folder>      one message from stdin,
                                                              for sendmail_path (Linux)
"""
import os
import socketserver
import sys


def save(folder, text):
    """Takes the next free number. Mode "x" fails if another message just took it."""
    os.makedirs(folder, exist_ok=True)
    n = len(os.listdir(folder)) + 1
    while True:
        try:
            with open(os.path.join(folder, f"{n:03d}.eml"), "x", encoding="utf-8") as f:
                f.write(text)
            return
        except FileExistsError:
            n += 1


class Handler(socketserver.StreamRequestHandler):
    def send(self, line):
        self.wfile.write((line + "\r\n").encode())

    def handle(self):
        self.send("220 sink ready")
        data_mode, buf = False, []
        while True:
            raw = self.rfile.readline()
            if not raw:
                return
            line = raw.decode("utf-8", "replace").rstrip("\r\n")
            if data_mode:
                if line == ".":
                    save(OUT, "\n".join(buf))
                    buf, data_mode = [], False
                    self.send("250 OK")
                else:
                    buf.append(line[1:] if line.startswith("..") else line)
                continue
            cmd = line[:4].upper()
            if cmd in ("HELO", "EHLO"):
                self.send("250 sink")
            elif cmd == "DATA":
                data_mode = True
                self.send("354 go ahead")
            elif cmd == "QUIT":
                self.send("221 bye")
                return
            else:
                self.send("250 OK")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    OUT = sys.argv[2]
    if sys.argv[1] == "--stdin":
        save(OUT, sys.stdin.buffer.read().decode("utf-8", "replace").replace("\r\n", "\n"))
    else:
        os.makedirs(OUT, exist_ok=True)
        socketserver.ThreadingTCPServer.allow_reuse_address = True
        with socketserver.ThreadingTCPServer(("127.0.0.1", int(sys.argv[1])), Handler) as srv:
            srv.serve_forever()
