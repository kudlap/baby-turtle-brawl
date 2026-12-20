import { maxBots } from "./match-setup.js";
import { playerName, cleanName, distinctNames, editName } from "./player-names.js";
import { drawRoster } from "./room.js";
import { post, description, stateChannel } from "./rtc.js";

export function createLan(start, input, setPaused, disconnected) {
  const dialog = document.querySelector("#lan");
  const open = document.querySelector("#open-room");
  const localStart = document.querySelector("#start-game");
  const play = document.querySelector("#play-room");
  const invite = document.querySelector("#invite");
  const link = invite.querySelector("code");
  const status = dialog.querySelector("[role=status]");
  const peers = new Map();
  let room, timer, playing = false, capacity, frameId = 0, lastFrame = -Infinity;
  const call = (op, data = {}) => post("/lan", { op, host: room?.host, ...data });
  const connected = () => [...peers.values()].filter(p => p.channel?.readyState === "open");
  const participants = document.querySelector("#participants");
  const options = document.querySelector("#lan-options");
  const leave = document.querySelector("#leave-room");
  const title = document.querySelector("#lan-title");
  const people = document.querySelector("#human-count");
  const host = document.querySelector("#host-game");
  const find = document.querySelector("#find-game");
  const list = document.querySelector("#room-list");
  const access = document.querySelector("#room-access");
  let search = 0;
  let page;
  function configure() {
    capacity = 4 - Number(people.value);
    open.disabled = !capacity || localStart.disabled;
    status.textContent = !capacity ? "Nech aspoň jedno místo pro hosta." :
      access.value === "public" ? "Připojit se může kdokoli ve stejné síti." : "Hosté místnost najdou a zadají krátký kód.";
  }
  access.onchange = configure;
  people.addEventListener("change", () => { if (page === "host" && !room) configure(); });
  function rosterNames(guests) {
    const locals = Array.from({length: 4 - capacity}, (_, i) => playerName(i));
    const names = distinctNames([...locals, ...guests.map(g => g.name)], room?.botNames);
    guests.forEach((g, i) => { g.name = names[locals.length + i]; });
    return names;
  }
  const addBot = invite.querySelector("#add-bot");
  const removeBot = invite.querySelector("#remove-bot");
  const botCount = invite.querySelector("#room-bots");
  function changeBots(delta) {
    if (!room || playing || room.starting) return;
    const bots = room.botNames;
    if (delta > 0 && bots.length < maxBots) {
      const taken = [...rosterNames(connected()), ...bots];
      bots.push(distinctNames([""], taken)[0]);
    } else if (delta < 0 && bots.length) bots.pop();
    refresh();
    if (addBot.disabled) removeBot.focus();
    if (removeBot.disabled) addBot.focus();
  }
  addBot.onclick = () => changeBots(1);
  removeBot.onclick = () => changeBots(-1);

  function refresh() {
    if (playing) return;
    const guests = connected();
    const state = { name: room?.name, names: rosterNames(guests), local: 4 - capacity, ready: guests.map(g => !!g.ready),
      bots: room?.botNames.length ?? 0, botNames: room?.botNames, me: 0 };
    botCount.textContent = `Boti ${state.bots}`;
    removeBot.disabled = !state.bots || !!room?.starting;
    addBot.disabled = state.bots >= maxBots || !!room?.starting;
    drawRoster(dialog.querySelector(".roster"), state, (i, names) => {
      editName(i, names[i], names.filter((_, n) => n !== i), refresh);
    });
    guests.forEach((g, i) => g.channel.send(JSON.stringify({ ...state, me: state.local + i })));
    play.disabled = !!room?.starting || localStart.disabled || !guests.length || guests.length !== peers.size || !state.ready.every(Boolean);
    status.textContent = localStart.disabled ? document.querySelector("#setup-status").textContent :
      peers.size > guests.length ? "Připojování…" :
      !guests.length ? (room?.discoveryFailed ? "Hledání není dostupné. Pošli spoluhráčům odkaz." :
        room?.public ? "Hosté tě najdou v nabídce Připojit se." : "Hostům stačí kód za znakem #.") :
      play.disabled ? "Čeká se na potvrzení hostů." : "Všichni jsou připraveni.";
  }
  new MutationObserver(() => {
    if (room && !playing && page === "room") refresh();
  }).observe(localStart, { attributes: true, attributeFilter: ["disabled"] });

  function stop() {
    playing = false;
    clearTimeout(timer);
    frameId = 0;
    lastFrame = -Infinity;
    if (room) call("close").catch(() => {});
    room = null;
    const all = [...peers.values()];
    peers.clear();
    for (const p of all) p.peer.close();
  }
  async function accept(id, offer) {
    const peer = new RTCPeerConnection({ iceServers: [] });
    const guest = { peer, id, updates: stateChannel(peer) };
    peers.set(id, guest);
    refresh();
    function drop() {
      if (!peers.delete(id)) return;
      peer.close();
      if (playing) {
        input(id, 0);
        disconnected();
      } else {
        call("drop", { id }).catch(() => {});
        refresh();
      }
    }
    peer.onconnectionstatechange = () => {
      if (["failed", "closed"].includes(peer.connectionState)) drop();
    };
    peer.ondatachannel = ({ channel }) => {
      if (guest.channel || channel.label !== "input") return channel.close();
      guest.channel = channel;
      channel.onopen = refresh;
      channel.onclose = drop;
      channel.onmessage = event => {
        if (!playing && typeof event.data === "string" && event.data.startsWith("name:")) {
          guest.name = cleanName(event.data.slice(5, 29));
          refresh();
        }
        if (!playing && (event.data === "ready" || event.data === "wait")) {
          guest.ready = event.data === "ready";
          refresh();
        }
        if (!playing && event.data === "leave") drop();
        if (playing && (event.data === "pause" || event.data === "resume")) setPaused(event.data === "pause");
        if (playing && typeof event.data === "string" && event.data.startsWith("weapon:")) input(id, event.data.slice(7));
        if (playing && typeof event.data === "string" && /^\d{1,4}$/.test(event.data)) input(id, Number(event.data) & 127);
      };
      refresh();
    };
    setTimeout(() => { if (guest.channel?.readyState !== "open") drop(); }, 18000);
    try {
      await peer.setRemoteDescription({ type: "offer", sdp: offer });
      const answer = await description(peer);
      if (peers.has(id)) await call("answer", { id, answer });
    } catch { drop(); }
  }
  async function poll(current) {
    if (!room || current !== room || playing) return;
    try {
      const result = await call("poll");
      const { offers = result, discoveryFailed } = result;
      if (current !== room || playing) return;
      if (discoveryFailed && !room.discoveryFailed) {
        room.discoveryFailed = true;
        refresh();
      }
      for (const [id, offer] of Object.entries(offers)) {
        if (!peers.has(id) && peers.size < capacity) accept(id, offer);
      }
      timer = setTimeout(() => poll(current), 450);
    } catch {
      if (room === current) {
        stop();
        status.textContent = "Místnost vypršela. Vrať se a otevři novou.";
      }
    }
  }
  function showPage(next) {
    search++;
    page = next;
    host.hidden = find.hidden = next !== "home";
    options.hidden = open.hidden = next !== "host";
    list.hidden = next !== "find";
    invite.hidden = next !== "room";
    title.textContent = {home: "Hra po LAN", host: "Založit místnost", find: "Dostupné místnosti",
      room: room?.name}[next];
    leave.textContent = next === "room" ? "Zavřít místnost" : "Zpět";
    status.textContent = "";
    if (next === "home") host.focus();
    if (next === "host") {
      access.value = "code";
      options.prepend(participants);
      configure();
      (open.disabled ? people : open).focus();
    }
    if (next === "find") {
      list.replaceChildren();
      status.textContent = "Hledám místnosti v místní síti…";
      leave.focus();
      searchRooms(search);
    }
  }

  async function searchRooms(request) {
    let rooms;
    try {
      rooms = await call("discover");
      if (!Array.isArray(rooms)) throw new Error("discovery");
    } catch {
      if (request === search) {
        status.textContent = "Hledání není dostupné. Otevři odkaz od zakladatele v prohlížeči.";
        setTimeout(() => { if (request === search) searchRooms(request); }, 2500);
      }
      return;
    }
    if (request !== search || !dialog.open) return;
    const wasEmpty = !list.children.length;
    const focused = list.contains(document.activeElement);
    const previous = new Map([...list.children].map(button => [button.dataset.url, button]));
    for (const entry of rooms) {
      let button = previous.get(entry.url);
      if (!button) {
        button = document.createElement("button");
        button.dataset.url = entry.url;
        button.append(document.createElement("b"), document.createElement("small"));
        list.append(button);
      }
      previous.delete(entry.url);
      button.firstChild.textContent = entry.name;
      button.lastChild.textContent = `Volno ${entry.free} · ${entry.public ? "Bez kódu" : "S kódem"}`;
      button.onclick = () => {
        const target = new URL("lan-guest.html", location.href);
        target.searchParams.set("room", entry.url);
        target.hash = entry.public ? "join" : "code";
        location.assign(target);
      };
    }
    for (const button of previous.values()) button.remove();
    if ((wasEmpty && rooms.length) || (focused && !list.contains(document.activeElement))) {
      (list.firstElementChild || leave).focus();
    }
    status.textContent = rooms.length ? "" : "Zatím žádná volná místnost. Hledám dál. Můžeš také otevřít odkaz od zakladatele.";
    setTimeout(() => { if (request === search) searchRooms(request); }, 450);
  }

  document.querySelector("#lan-game").onclick = () => {
    showPage("home");
    dialog.showModal();
  };
  host.onclick = () => showPage("host");
  find.onclick = () => showPage("find");
  open.onclick = async () => {
    open.disabled = true;
    try {
      const request = search;
      const created = await call("open", { limit: capacity, public: access.value === "public" });
      if (!dialog.open || request !== search) return post("/lan", { host: created.host, op: "close" });
      room = created;
      const count = Number(document.querySelector("#bot-count").value);
      room.botNames = distinctNames(Array(count).fill(""), rosterNames([]));
      room.name ??= "Čekárna";
      if (room.public === undefined) room.discoveryFailed = true;
      const address = new URL(room.url);
      link.textContent = address.host + address.hash;
      showPage("room");
      refresh();
      document.querySelector("#copy-room").focus();
      poll(room);
    } catch {
      status.textContent = "Místnost nelze založit. Zkontroluj domácí síť a spusť nový server hry.";
      open.disabled = false;
    }
  };
  document.querySelector("#copy-room").onclick = async () => {
    try { await navigator.clipboard.writeText(room.url);
      const copy = document.querySelector("#copy-room");
      copy.textContent = "Hotovo";
      setTimeout(() => { copy.textContent = "Kopírovat"; }, 1300); }
    catch { status.textContent = "Označ odkaz a zkopíruj ho pomocí Ctrl+C."; }
  };
  play.onclick = async () => {
    const current = room;
    const guests = connected();
    if (localStart.disabled || play.disabled || !guests.length) return;
    current.starting = true;
    play.disabled = addBot.disabled = removeBot.disabled = true;
    try {
      await call("lock");
      if (current !== room || !dialog.open) return;
      if (guests.length !== peers.size || guests.some(g => !g.ready || g.channel.readyState !== "open")) {
        await call("unlock");
        current.starting = false;
        refresh();
        return;
      }
      playing = true;
      dialog.close();
      const names = rosterNames(guests);
      const { botNames } = room;
      start(guests.map(g => g.id), names, botNames);
      for (const guest of guests) guest.channel.send(JSON.stringify({ start: names, botNames }));
      await call("close");
      room = null;
    } catch {
      if (playing) { stop(); disconnected(); }
      else if (room === current) { current.starting = false; refresh(); }
      status.textContent = "Spuštění se nezdařilo. Založ novou místnost.";
    }
  };
  dialog.addEventListener("close", () => {
    search++;
    page = null;
    document.querySelector("#local-options").append(participants);
    if (!playing) stop();
  });
  leave.onclick = () => {
    if (page === "home" || page === "room") dialog.close();
    else showPage("home");
  };
  dialog.addEventListener("cancel", event => {
    if (page === "host" || page === "find") {
      event.preventDefault();
      showPage("home");
    }
  });
  window.addEventListener("pagehide", stop);
  function broadcast(message) {
    if (!playing) return;
    const packet = JSON.stringify(message);
    for (const g of connected()) g.channel.send(packet);
  }
  return {
    stop,
    scene(width, height, size, wallpaper) { broadcast({ width, height, size, wallpaper }); },
    pause(paused) { broadcast({ paused }); },
    due(timestamp) {
      if (!playing || timestamp - lastFrame < 15) return false;
      lastFrame = timestamp;
      return true;
    },
    frame(state, humans) {
      const packet = JSON.stringify({ seq: ++frameId, ...state }, (_, v) =>
        typeof v === "number" ? Math.round(v * 1000) / 1000 : v);
      for (const { id, updates } of peers.values()) {
        if (updates.readyState !== "open" || updates.bufferedAmount >= 16384) continue;
        const player = humans.find(f => f.remote === id);
        if (!player) continue;
        // The shared snapshot never includes inventories. Append only this peer's loadout.
        const stock = JSON.stringify([player.weapon?.id, [...player.ammo]]);
        updates.send(`[${packet},${stock}]`);
      }
    },
  };
}
