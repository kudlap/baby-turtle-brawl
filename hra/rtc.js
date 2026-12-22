// Only fixed messages, counters and browser state enums. Never log raw events,
// URL fragments, signal payloads, candidate addresses or player identifiers.
export function connectionLog(role, status) {
  const panel = document.createElement("details");
  panel.className = "connection-log";
  panel.innerHTML = "<summary>Průběh připojení</summary><pre></pre>";
  status.after(panel);
  const output = panel.querySelector("pre");
  const lines = [];
  const start = performance.now();
  function log(message, warning = false) {
    const line = `+${((performance.now() - start) / 1000).toFixed(1)} s  ${message}`;
    console[warning ? "warn" : "info"](`[BTB Online · ${role}] ${line}`);
    lines.push(line);
    if (lines.length > 60) lines.shift();
    output.textContent = lines.join("\n");
    output.scrollTop = output.scrollHeight;
  }
  panel.ontoggle = () => { output.scrollTop = output.scrollHeight; };
  log.panel = panel;
  return log;
}

export function tracePeer(peer, log) {
  const types = new Set();
  peer.addEventListener("icecandidate", ({candidate}) => {
    if (!candidate || !["host","srflx","prflx","relay"].includes(candidate.type) || types.has(candidate.type)) return;
    types.add(candidate.type);
    log("ICE kandidát " + candidate.type);
  });
  peer.addEventListener("icecandidateerror", e => log("STUN/TURN · chyba " + e.errorCode, true));
  peer.addEventListener("iceconnectionstatechange", () => log("ICE · " + peer.iceConnectionState));
  peer.addEventListener("connectionstatechange", () => log("WebRTC · " + peer.connectionState));
}

export async function post(url, data) {
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data), keepalive: true,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export async function description(peer, log) {
  await peer.setLocalDescription();
  if (peer.iceGatheringState !== "complete") {
    await new Promise(resolve => {
      const finish = () => {
        peer.removeEventListener("icegatheringstatechange", changed);
        clearTimeout(timer);
        resolve();
      };
      const changed = () => { if (peer.iceGatheringState === "complete") finish(); };
      const timer = setTimeout(finish, 3500);
      peer.addEventListener("icegatheringstatechange", changed);
    });
  }
  log?.(peer.iceGatheringState === "complete" ? "Sběr ICE dokončen" : "Sběr ICE · limit 3,5 s", peer.iceGatheringState !== "complete");
  return peer.localDescription.sdp;
}

// Independent complete snapshots: an old packet must never hold up a newer one.
export function stateChannel(peer) {
  return peer.createDataChannel("state", { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 });
}
