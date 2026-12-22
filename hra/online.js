// PeerServer wire protocol. Only authenticated SDP offers and answers go through the broker.
// Change the namespace when the game's wire format becomes incompatible.
const namespace = "btb1-";
const broker = "wss://0.peerjs.com/peerjs";
const invite = "https://kudlap.github.io/baby-turtle-brawl/hra/lan-guest.html?online#";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const encoder = new TextEncoder();
const random = n => crypto.getRandomValues(new Uint8Array(n));
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
const base64 = bytes => btoa(String.fromCharCode(...bytes));
const decode = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));

export function roomCode(value) {
  const code = value.toUpperCase().replace(/[\s-]/g, "");
  return code.length === 10 && [...code].every(c => alphabet.includes(c)) ? code : null;
}

async function credentials(code) {
  const password = await crypto.subtle.importKey("raw", encoder.encode(code), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({
    name: "PBKDF2", salt: encoder.encode(namespace), iterations: 250000, hash: "SHA-256",
  }, password, 256));
  const key = await crypto.subtle.importKey("raw", bits.slice(16), {name:"HMAC", hash:"SHA-256"}, false, ["sign","verify"]);
  return { id: namespace + hex(bits.slice(0, 16)), key };
}

// Optional HTTPS backend issues short-lived credentials. Never embed TURN secrets here.
const turnEndpoint = null;
async function iceServers() {
  const servers = [{ urls: "stun:stun.cloudflare.com:3478" }];
  if (turnEndpoint && new URL(turnEndpoint).protocol === "https:") {
    try {
      const response = await fetch(turnEndpoint, { method: "POST", credentials: "omit",
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500) });
      if (!response.ok) throw new Error();
      const { iceServers } = await response.json();
      for (const { urls, username, credential } of iceServers) {
        const relay = [urls].flat().filter(url => /^turns?:turn\.cloudflare\.com:\d+(\?transport=(tcp|udp))?$/.test(url));
        if (relay.length && username && credential) servers.push({ urls: relay, username, credential });
      }
    } catch { /* Direct connections remain available. */ }
  }
  return servers;
}

function connect(id, key, receive, lost) {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({ key: "peerjs", id, version: "1.5.5", token: hex(random(24)) });
    const socket = new WebSocket(broker + "?" + params);
    let heartbeat, opened = false, closed = false;
    const deadline = setTimeout(failed, 12000);
    function close() {
      closed = true;
      clearTimeout(deadline);
      clearInterval(heartbeat);
      socket.close();
    }
    function failed() {
      if (closed) return;
      close();
      if (opened) lost();
      else reject(new Error("signaling"));
    }
    const aad = (type, src, dst) => encoder.encode([type, src, dst].join(":"));
    async function send(type, dst, message) {
      const data = await crypto.subtle.sign("HMAC", key, aad(type, id, dst + ":" + message));
      if (closed) throw new Error("closed");
      const payload = {
        type: "data", connectionId: "dc_" + (type === "OFFER" ? id : dst),
        label: "input", serialization: "none", reliable: true,
        sdp: { type: type.toLowerCase(), sdp: message }, metadata: base64(new Uint8Array(data)),
      };
      socket.send(JSON.stringify({ type, dst, payload }));
    }
    socket.onclose = socket.onerror = failed;
    socket.onmessage = async event => {
      if (closed || typeof event.data !== "string" || event.data.length > 48000) return;
      try {
        const { type, src, payload } = JSON.parse(event.data);
        if (type === "OPEN" && !opened) {
          opened = true;
          clearTimeout(deadline);
          heartbeat = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) socket.send('{"type":"HEARTBEAT"}');
          }, 5000);
          resolve({ send, close });
          return;
        }
        if (["ERROR","ID-TAKEN","INVALID-KEY"].includes(type)) return failed();
        if (!opened || !["OFFER","ANSWER"].includes(type) || typeof src !== "string" ||
            !src.startsWith(namespace) || src.length !== id.length) return;
        const message = payload.sdp.sdp;
        if (await crypto.subtle.verify("HMAC", key, decode(payload.metadata), aad(type, src, id + ":" + message))
            && !closed) receive(type, src, message);
      } catch { /* Ignore malformed or unauthenticated signals. */ }
    };
  });
}

// Reject the data channel using a standard SDP answer with port zero (RFC 3264).
// PeerServer only forwards SDP in OFFER/ANSWER packets.
async function rejectOffer(socket, src, sdp) {
  const peer = new RTCPeerConnection();
  try {
    await peer.setRemoteDescription({ type: "offer", sdp });
    const answer = await peer.createAnswer();
    await socket.send("ANSWER", src, answer.sdp.replace(/^m=application \d+/m, "m=application 0"));
  } finally { peer.close(); }
}

export async function openOnline(offer, offline) {
  const raw = Array.from(random(10), n => alphabet[n & 31]).join("");
  const code = raw.slice(0, 5) + "-" + raw.slice(5);
  const [{ id, key }, servers] = await Promise.all([credentials(raw), iceServers()]);
  let stopped = false, socket, delay = 2000;
  const seen = new Set();
  function receive(type, src, sdp) {
    if (type !== "OFFER" || seen.has(src) || seen.size >= 256) return;
    seen.add(src);
    if (!offer(room, src, sdp)) rejectOffer(socket, src, sdp).catch(() => {});
  }
  const room = {
    name: "Čekárna", url: invite + code, code, servers,
    answer: (dst, sdp) => socket.send("ANSWER", dst, sdp),
    close() { stopped = true; socket.close(); },
  };
  async function reconnect() {
    if (stopped) return;
    offline(room, true);
    await new Promise(resolve => setTimeout(resolve, delay));
    if (stopped) return;
    try {
      socket = await connect(id, key, receive, reconnect);
      if (stopped) socket.close();
      else { delay = 2000; offline(room, false); }
    } catch {
      delay = Math.min(30000, delay * 2);
      reconnect();
    }
  }
  socket = await connect(id, key, receive, reconnect);
  return room;
}

export async function joinOnline(peer, code, description) {
  const [{ id, key }, servers] = await Promise.all([credentials(code), iceServers()]);
  if (peer.signalingState === "closed") return;
  peer.setConfiguration({ iceServers: servers });
  const sdp = await description(peer);
  if (peer.signalingState === "closed") return;
  let accept, fail;
  const answer = new Promise((resolve, reject) => { accept = resolve; fail = reject; });
  const socket = await connect(namespace + hex(random(16)), key, (type, src, data) => {
    if (type === "ANSWER" && src === id) accept(data);
  }, () => fail(new Error("signaling")));
  const timer = setTimeout(() => fail(new Error("timeout")), 18000);
  try {
    if (peer.signalingState === "closed") return;
    await socket.send("OFFER", id, sdp);
    const result = await answer;
    if (/^m=application 0 /m.test(result)) throw new Error("full");
    await peer.setRemoteDescription({ type: "answer", sdp: result });
  } finally {
    clearTimeout(timer);
    socket.close();
  }
}
