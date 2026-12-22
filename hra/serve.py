from functools import partial
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from ipaddress import ip_address, ip_network
from threading import Lock, Thread
import re
import json
import secrets
import socket
import sys
import time
import webbrowser

root = Path(__file__).resolve().parent
private = [ip_network(n) for n in ("192.168.0.0/16", "10.0.0.0/8", "172.16.0.0/12")]
lock = Lock()
room = None


test_loopback = "--test-loopback" in sys.argv


class GameServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR can route requests to an older running game.
    allow_reuse_address = False
    # A menu-to-guest navigation can overlap an entire batch of atlas requests.
    request_queue_size = 128

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def local_address():
    if test_loopback:
        return "127.0.0.1"
    for addr in socket.gethostbyname_ex(socket.gethostname())[2]:
        if any(ip_address(addr) in net for net in private):
            return addr
    raise OSError("No private network")


def payload(handler):
    host = "%s:%d" % handler.server.server_address
    same = handler.headers.get("Origin") == "http://" + host
    if handler.headers.get("Host") != host or not (same or isinstance(handler, Guest) and handler.local_game()):
        return {}
    length = int(handler.headers.get("Content-Length", "0"))
    if not 0 < length <= 48000:
        return {}
    data = json.loads(handler.rfile.read(length))
    return data if isinstance(data, dict) else {}


def send(handler, value):
    body = json.dumps(value).encode()
    handler.send_response(200)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def invitation_code():
    syllables = "".join(secrets.choice("bdfghjklmnprstvz") + secrets.choice("aeiou") for _ in range(2))
    return syllables.capitalize() + f"{secrets.randbelow(100):02d}"


def guest_server():
    address = local_address()
    for port in (54545, 53535, 56565, 54547, 54548, 54549):
        try:
            return GameServer((address, port), Guest)
        except OSError:
            continue
    raise OSError("No available room port")


# Only open rooms advertise. Invitations and credentials never go into the beacon.
discovery_port = 54546
search_lock = Lock()
room_names = ("Laguna", "Ostrov", "Korál", "Útes", "Zátoka", "Mušle", "Palma", "Písek")


def room_name(number):
    return f"{room_names[number // 100]} {number % 100:02d}"


def announce(current):
    address, port = current["server"].server_address
    target = "127.0.0.1" if test_loopback else "255.255.255.255"
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sender:
            sender.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sender.bind((address, 0))
            while True:
                with lock:
                    if current is not room:
                        return
                    free = 0 if current["closed"] else current["limit"] - len(current["offers"])
                if free:
                    packet = f'BTB4 {port} {current["number"]} {free} {int(current["public"])}'
                    sender.sendto(packet.encode("ascii"), (target, discovery_port))
                time.sleep(.65)
    except OSError:
        current["discovery_failed"] = True


def discover():
    # Listen only while a player is looking for a game. No subnet scanning.
    found = {}
    with search_lock, socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as listener:
        listener.bind(("127.0.0.1" if test_loopback else "", discovery_port))
        until = time.monotonic() + 1.4
        while time.monotonic() < until:
            listener.settimeout(max(.001, until - time.monotonic()))
            try:
                packet, (address, _) = listener.recvfrom(128)
            except TimeoutError:
                break
            if not packet.startswith(b"BTB4 ") or len(found) >= 32:
                continue
            if not (test_loopback and address == "127.0.0.1") and not any(
                    ip_address(address) in net for net in private):
                continue
            try:
                port, number, free, public = map(int, packet[5:].split())
            except ValueError:
                continue
            if not (49152 <= port <= 65535 and 0 <= number < 100 * len(room_names)
                    and 1 <= free <= 3 and public in (0, 1)):
                continue
            url = f"http://{address}:{port}/"
            found[url] = dict(url=url, name=room_name(number), free=free, public=bool(public))
    return sorted(found.values(), key=lambda item: item["name"])


# Direct invites can also load the renderer without an installation. Only
# allow the client modules and artwork used by this game, never arbitrary paths.
guest_files = {"/", "/lan-guest.js", "/match-setup.js", "/rtc.js", "/menu-keys.js", "/room.js", "/lan-view.js", "/player-names.js",
               "/webgpu-renderer.js", "/sprite-contact.js", "/arena-wallpaper.js", "/arena-objects.js",
               "/arena-perks.js", "/portal-vfx.js", "/pistol-shots.js", "/edge-shot.js", "/arena-npc.js",
               "/fighter-ui.js", "/weapons.js", "/style.css", "/menus.css", "/assets/animations.json",
               "/assets/portal-contact.webp", "/assets/menu-turtle.webp", "/assets/impact-foundry.webp"}
manifest = json.loads((root / "assets/animations.json").read_text(encoding="utf-8"))
guest_files.update("/assets/" + manifest.get("atlases", {}).get(key, key + ".webp")
                   for key in manifest["clips"])
guest_files.update("/assets/" + path.name for path in (root / "assets").glob("*-pickup.*"))
guest_files.update("/assets/projectiles/" + path.name for path in (root / "assets/projectiles").glob("strela-*.png"))


class Guest(BaseHTTPRequestHandler):
    def local_game(self):
        return self.path in ("/join", "/answer") and re.fullmatch(
            r"http://127[.]0[.]0[.]1:[0-9]{1,5}", self.headers.get("Origin", ""))

    def end_headers(self):
        if self.local_game():
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Vary", "Origin")
        super().end_headers()

    def do_OPTIONS(self):
        if not self.local_game():
            return self.send_error(403)
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods", "POST")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "120")
        self.end_headers()

    def do_GET(self):
        if self.path not in guest_files:
            return self.send_error(404)
        body = (root / ("lan-guest.html" if self.path == "/" else self.path[1:])).read_bytes()
        self.send_response(200)
        kind = {".json": "application/json", ".png": "image/png", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp"}.get(
            Path(self.path).suffix, "text/html")
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "private, max-age=600" if self.path.startswith("/assets/") else "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        try:
            data = payload(self)
        except (ValueError, OSError):
            return self.send_error(400)
        with lock:
            if not room or self.server is not room["server"]:
                return self.send_error(403)
            now = time.monotonic()
            failures = room["failures"]
            failures[:] = [at for at in failures if now - at < 60]
            if len(failures) >= 10:
                return self.send_error(429)
            if not room["public"] and str(data.get("token", "")).lower() != room["token"].lower():
                failures.append(now)
                return self.send_error(403)
            if self.path == "/join" and not room["closed"] and len(room["offers"]) < room["limit"]:
                offer = data.get("offer")
                if not isinstance(offer, str):
                    return self.send_error(400)
                key = secrets.token_hex(16)
                room["offers"][key] = offer
                result = {"id": key}
            elif self.path == "/answer" and isinstance(data.get("id"), str):
                result = {"answer": room["answers"].get(data["id"])}
            else:
                return self.send_error(409)
        send(self, result)


def close_room():
    global room
    if room:
        server = room["server"]
        room = None
        server.shutdown()
        server.server_close()


def expire():
    while True:
        time.sleep(5)
        with lock:
            if room and time.monotonic() - room["seen"] > 45:
                close_room()


class Local(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if self.command != "POST":
            super().log_message(fmt, *args)

    def do_POST(self):
        global room
        data = payload(self)
        if self.path != "/lan" or not data:
            return self.send_error(403)
        op = data.get("op")
        if op == "discover":
            try:
                result = discover()
            except OSError:
                return self.send_error(503)
            return send(self, result)
        with lock:
            if op == "open" and not room:
                try:
                    server = guest_server()
                except OSError:
                    return self.send_error(503)
                Thread(target=server.serve_forever, daemon=True).start()
                room = dict(server=server, token=invitation_code(), failures=[], host=secrets.token_hex(16),
                            offers={}, answers={}, limit=max(1, min(3, int(data["limit"]))),
                            seen=time.monotonic(), closed=False, public=data.get("public") is True,
                            number=secrets.randbelow(100 * len(room_names)))
                Thread(target=announce, args=(room,), daemon=True).start()
                url = ("http://%s:%d/#" % server.server_address) + room["token"]
                if room["public"]:
                    url = url.split("#")[0] + "#join"
                result = dict(url=url, host=room["host"], name=room_name(room["number"]),
                              public=room["public"])
            elif room and data.get("host") == room["host"]:
                room["seen"] = time.monotonic()
                result = {}
                if op == "poll":
                    offers = {k: v for k, v in room["offers"].items() if k not in room["answers"]}
                    result = dict(offers=offers, discoveryFailed=room.get("discovery_failed", False))
                elif op == "answer":
                    room["answers"][data["id"]] = data["answer"]
                elif op == "lock":
                    room["closed"] = True
                elif op == "unlock":
                    room["closed"] = False
                elif op == "drop":
                    room["offers"].pop(data["id"], None)
                    room["answers"].pop(data["id"], None)
                elif op == "close":
                    close_room()
            else:
                return self.send_error(409)
        send(self, result)


def main():
    handler = partial(Local, directory=root)
    Thread(target=expire, daemon=True).start()
    try:
        # Keep the browser origin (and localStorage) stable across launches.
        local = GameServer(("127.0.0.1", 0 if test_loopback else 49761), handler)
    except OSError:
        local = GameServer(("127.0.0.1", 0), handler)
    with local as server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(url, flush=True)
        if "--no-browser" not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            close_room()


if __name__ == "__main__":
    main()
