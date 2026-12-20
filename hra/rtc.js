export async function post(url, data) {
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data), keepalive: true,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export async function description(peer) {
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
  return peer.localDescription.sdp;
}

// Independent complete snapshots: an old packet must never hold up a newer one.
export function stateChannel(peer) {
  return peer.createDataChannel("state", { negotiated: true, id: 2, ordered: false, maxRetransmits: 0 });
}
