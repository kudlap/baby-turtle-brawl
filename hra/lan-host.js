import { openOnline } from "./online.js";
import { controls, decodeInput, maxBots } from "./match-setup.js";
import { playerName, cleanName, distinctNames, editName } from "./player-names.js";
import { drawRoster } from "./room.js";
import { post, description, stateChannel, connectionLog, tracePeer } from "./rtc.js";

export function createLan(start, input, setPaused, disconnected) {
  const dialog = document.querySelector("#lan");
  const open = document.querySelector("#open-room");
  const localStart = document.querySelector("#start-game");
  const play = document.querySelector("#play-room");
  const invite = document.querySelector("#invite");
  const link = invite.querySelector("code");
  const status = dialog.querySelector("[role=status]");
  let log, visitor = 0;
  const peers = new Map();
  let room, timer, playing = false, capacity, frameId = 0;
  async function call(op, data = {}) {
    if (!room?.code) return post("/lan", { op, host: room?.host, ...data });
    if (op === "close") room.close();
    if (op === "answer") await room.answer(data.id, data.answer);
    // Online admission is controlled locally by room.starting and peers.
  }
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
  let page, online = false, opening = false;
  const lanMode = document.querySelector("#lan-game");
  const onlineMode = document.querySelector("#online-game");
  lanMode.disabled = !["127.0.0.1", "localhost"].includes(location.hostname);
  function configure() {
    capacity = 4 - Number(people.value);
    open.disabled = opening || !capacity || localStart.disabled;
    status.textContent = !capacity ? "Nech aspoň jedno místo pro hosta." :
      online ? "Kód sdílej jen se spoluhráči. Při přímém spojení mohou vidět tvoji IP adresu." :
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
    const state = { action: controls.action, name: room?.name, names: rosterNames(guests), local: 4 - capacity, ready: guests.map(g => !!g.ready),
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
      room?.offline ? "Obnovuji spojení pro nové hosty…" :
      peers.size > guests.length ? "Připojování…" :
      !guests.length ? (room?.code ? "Pošli spoluhráčům kód nebo zkopíruj odkaz." : room?.discoveryFailed ? "Hledání není dostupné. Pošli spoluhráčům odkaz." :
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
    if (room) call("close").catch(() => {});
    room = null;
    const all = [...peers.values()];
    peers.clear();
    for (const p of all) p.peer.close();
  }
  async function accept(id, offer) {
    const peer = new RTCPeerConnection({ iceServers: room.servers ?? [] });
    const roomLog = room.code && log;
    const number = ++visitor;
    const trace = roomLog ? (message, warn) => roomLog("Host " + number + " · " + message, warn) : null;
    if (trace) tracePeer(peer, trace);
    const guest = { peer, id, updates: stateChannel(peer) };
    peers.set(id, guest);
    refresh();
    function drop() {
      if (peers.get(id) !== guest) return;
      peers.delete(id);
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
      channel.onopen = () => { trace?.("Datový kanál otevřen"); refresh(); };
      channel.onclose = drop;
      let windowStart = performance.now(), messages = 0;
      channel.onmessage = event => {
        if (peers.get(id) !== guest) return;
        const now = performance.now();
        if (now - windowStart >= 1000) { windowStart = now; messages = 0; }
        if (typeof event.data !== "string" || event.data.length > 80 ||
            ++messages > (playing ? 240 : 40) || channel.bufferedAmount > 131072) return drop();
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
        if (playing) {
          const packet = decodeInput(event.data);
          if (packet) input(id, ...packet);
        }
      };
      refresh();
    };
    setTimeout(() => {
      if (peers.get(id) === guest && guest.channel?.readyState !== "open") {
        trace?.("Kanál se neotevřel do 18 s", true);
        drop();
      }
    }, 18000);
    try {
      await peer.setRemoteDescription({ type: "offer", sdp: offer });
      const answer = await description(peer, trace);
      if (peers.get(id) === guest) await call("answer", { id, answer });
    } catch { trace?.("Chyba při vytváření nebo odesílání odpovědi", true); drop(); }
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
    // A backdrop click must not disconnect an open room.
    dialog.setAttribute("closedby", next === "room" ? "closerequest" : "any");
    if (log && next !== "room") {
      log.panel.remove();
      log = null;
    }
    opening = false;
    lanMode.hidden = onlineMode.hidden = next !== "mode";
    access.closest(".match-options").hidden = online;
    document.querySelector("#lan-context span").textContent = (online ? "Online" : "Hra po LAN") + " · " + controls.title;
    host.hidden = find.hidden = next !== "home";
    options.hidden = open.hidden = next !== "host";
    list.hidden = next !== "find";
    invite.hidden = next !== "room";
    title.textContent = {mode: "Multiplayer", home: online ? "Online" : "Hra po LAN", host: "Založit místnost", find: "Dostupné místnosti",
      room: room?.name}[next];
    leave.textContent = next === "room" ? "Zavřít místnost" : "Zpět";
    status.textContent = "";
    if (next === "mode") {
      if (lanMode.disabled) status.textContent = "LAN je dostupná v instalované hře.";
      (online || lanMode.disabled ? onlineMode : lanMode).focus();
    }
    if (next === "home") {
      if (online) status.textContent = "Hraj jen s lidmi, kterým důvěřuješ. Přímé spojení může odhalit IP adresu.";
      host.focus();
    }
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

  document.querySelector("#multiplayer").onclick = () => {
    online = false;
    showPage("mode");
    dialog.showModal();
  };
  lanMode.onclick = () => { online = false; showPage("home"); };
  onlineMode.onclick = () => { online = true; showPage("home"); };
  host.onclick = () => showPage("host");
  find.onclick = () => online ? location.assign("lan-guest.html?online") : showPage("find");
  function admit(current, id, offer) {
    if (room !== current || playing || room.starting || peers.size >= capacity || peers.has(id)) return false;
    accept(id, offer);
    return true;
  }
  function connectionChanged(current, offline) {
    if (room !== current) return;
    room.offline = offline;
    refresh();
  }
  open.onclick = async () => {
    if (opening) return;
    opening = open.disabled = true;
    const request = search;
    if (online) {
      log?.panel.remove();
      log = connectionLog("zakladatel", status);
      visitor = 0;
      status.textContent = "Zakládám online místnost…";
    }
    try {
      const created = online ? await openOnline(admit, connectionChanged, log) :
        await call("open", { limit: capacity, public: access.value === "public" });
      if (!dialog.open || request !== search) {
        if (created.code) return created.close();
        return post("/lan", { host: created.host, op: "close" });
      }
      room = created;
      const count = Number(document.querySelector("#bot-count").value);
      room.botNames = distinctNames(Array(count).fill(""), rosterNames([]));
      room.name ??= "Čekárna";
      if (!online && room.public === undefined) room.discoveryFailed = true;
      const address = new URL(room.url);
      link.textContent = room.code || address.host + address.hash;
      document.querySelector("#copy-room").textContent = online ? "Kopírovat odkaz" : "Kopírovat";
      showPage("room");
      refresh();
      document.querySelector("#copy-room").focus();
      if (!online) poll(room);
    } catch {
      if (request !== search) return;
      if (online) log?.("Místnost se nepodařilo otevřít", true);
      status.textContent = online ? "Online služba není dostupná. Zkus to později." : "Místnost nelze založit. Zkontroluj domácí síť a spusť nový server hry.";
      opening = open.disabled = false;
    }
  };
  document.querySelector("#copy-room").onclick = async () => {
    try { await navigator.clipboard.writeText(room.url);
      const copy = document.querySelector("#copy-room");
      copy.textContent = "Hotovo";
      setTimeout(() => { copy.textContent = online ? "Kopírovat odkaz" : "Kopírovat"; }, 1300); }
    catch { status.textContent = online ? "Pošli spoluhráčům zobrazený kód." : "Označ odkaz a zkopíruj ho pomocí Ctrl+C."; }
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
      for (const guest of guests) guest.channel.send(JSON.stringify({ start: names, botNames, action: controls.action }));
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
    if (page === "mode" || page === "room") dialog.close();
    else if (page === "home") showPage("mode");
    else showPage("home");
  };
  dialog.addEventListener("cancel", event => {
    if (page === "home") { event.preventDefault(); showPage("mode"); }
    else if (page === "host" || page === "find") {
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
    due(tick, remaining) {
      // Send every other simulation tick online. During catch-up skip obsolete states.
      const stride = online ? 2 : 1;
      return playing && tick % stride === 0 && remaining < stride;
    },
    frame(state, humans) {
      const packet = JSON.stringify({ seq: ++frameId, stride: online ? 2 : 1, ...state }, (_, v) =>
        typeof v === "number" ? Math.round(v * 1000) / 1000 : v);
      for (const { id, updates } of peers.values()) {
        if (updates.readyState !== "open" || updates.bufferedAmount >= 16384) continue;
        const player = humans.find(f => f.remote === id);
        if (!player) continue;
        // The shared snapshot never includes inventories. Append only this peer's loadout.
        const stock = JSON.stringify([player.weapon?.id, [...player.ammo], player.perkStatus]);
        updates.send(`[${packet},${stock}]`);
      }
    },
  };
}
