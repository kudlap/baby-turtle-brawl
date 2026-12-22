import { isPauseShortcut, controls, encodeInput, bindMouse, compass, aimDirection, actions, assignedPad, createMatchSetup, padPressed, readGamepads } from "./match-setup.js";
import { cleanName, editName, playerName } from "./player-names.js";
import { createView } from "./lan-view.js";
import { post, description, stateChannel, connectionLog, tracePeer } from "./rtc.js";
import { drawRoster } from "./room.js";
import { initMenuKeys } from "./menu-keys.js";

const menu = document.querySelector("#menu");
const status = document.querySelector("[role=status]");
const context = document.querySelector("#context");
const arena = document.querySelector("#arena");
const address = new URLSearchParams(location.search).get("room");
const online = !address && location.pathname.endsWith("/lan-guest.html") && new URLSearchParams(location.search).has("online");
const log = online ? connectionLog("host", status) : null;
let joinTimer;
const host = address ? new URL(address) : new URL(location.origin);
if (address && (host.protocol !== "http:" || !/^(127[.]0[.]0[.]1|192[.]168[.]\d+[.]\d+|10[.]\d+[.]\d+[.]\d+|172[.](1[6-9]|2\d|3[01])[.]\d+[.]\d+)$/.test(host.hostname) ||
    Number(host.port) < 49152)) throw new Error("Neplatná adresa místnosti.");
let view, loading, player;
function preload() {
  loading ??= createView(weapon => {
    if (playing && channel?.readyState === "open") channel.send("weapon:" + weapon.id);
  });
  return loading;
}
const ready = document.querySelector("#ready");
const form = document.querySelector("form");
const leave = document.querySelector("#leave");
let peer, channel, playing = false;
const held = new Set();
const pause = document.querySelector("#guest-pause");
const guest = {
  id: "P1",
  validate(problem) {
    ready.disabled = !!problem;
    if (problem && !playing && ready.dataset.ready === "yes" && channel?.readyState === "open") {
      channel.send("wait");
    }
  },
};
let storage;
try { storage = localStorage; } catch { /* Session only */ }
const setup = createMatchSetup(storage, guest);
const keys = document.querySelector("#input-settings");
let profile, lastInput = "0", pointer, mouseDown = false;
function resetInput() {
  held.clear();
  pointer = null;
  mouseDown = false;
}
function keyboardInput(pulse) {
  if (pointer && !mouseDown && performance.now() >= pointer.until) pointer = null;
  const offset = pointer && view?.aimOffset(pointer);
  const flags = actions.map(action => action === pulse || (action === "fire" && mouseDown) ||
    profile.keys[action].some(key => held.has(key)));
  transmit(flags, offset && aimDirection(...offset, 6), pointer);
}
bindMouse(
  () => controls.action && playing && !pause.open && profile.device === "keyboard",
  point => { pointer = point; },
  down => { mouseDown = down; keyboardInput(); },
  () => { keyboardInput("dodge"); keyboardInput(); },
  () => { keyboardInput("cycle"); keyboardInput(); },
);
function pollInputs() {
  if (!playing || pause.open) setup.poll(readGamepads());
  else if (profile.device === "pad" && !document.hidden) {
    const pad = assignedPad(profile, readGamepads());
    const [x, y] = pad?.axes ?? [0, 0];
    const down = index => padPressed(pad, index);
    const digital = [12, 14, 13, 15].map(down);
    const directions = digital.some(Boolean) ? digital :
      [y < -.4, x < -.4, y > .4, x > .4];
    transmit([...directions, down(profile.buttons.fire), down(profile.buttons.dodge), down(profile.buttons.cycle)], aimDirection(pad?.axes[2] ?? 0, pad?.axes[3] ?? 0, .45));
  } else if (pointer && !document.hidden) keyboardInput();
  requestAnimationFrame(pollInputs);
}
requestAnimationFrame(pollInputs);

function requestPause(value) {
  if (playing && channel?.readyState === "open") channel.send(value ? "pause" : "resume");
}
document.querySelector("#pause-game").onclick = () => requestPause(true);
document.querySelector("#resume-game").onclick = () => requestPause(false);
pause.oncancel = event => {
  event.preventDefault();
  requestPause(false);
};

initMenuKeys();
document.querySelector("#full").onclick = () => document.documentElement.requestFullscreen();
ready.onclick = () => {
  if (channel?.readyState === "open") channel.send(ready.dataset.ready === "yes" ? "wait" : "ready");
};
function finish(message) {
  clearTimeout(joinTimer);
  if (peer) log?.(message, true);
  playing = false;
  resetInput();
  player = undefined;
  const old = peer;
  peer = channel = null;
  old?.close();
  document.querySelector(".name-editor")?.close();
  view?.stop();
  pause.close();
  keys.close();
  menu.hidden = false;
  arena.hidden = true;
  ready.hidden = true;
  leave.hidden = !fromList;
  leave.textContent = "Zpět";
  context.textContent = "";
  document.querySelector(".roster").replaceChildren();
  status.textContent = message;
  form.hidden = false;
  form.querySelector("input").focus();
}
leave.onclick = () => {
  if (channel?.readyState === "open") channel.send("leave");
  finish("Místnost jsi opustil.");
  if (online) location.replace("./");
  else if (fromList) history.back();
};
function transmit(flags = [], direction, point) {
  const mask = flags.reduce((value, pressed, index) => pressed ? value | (1 << index) : value, controls.action ? (compass.indexOf(direction) + 1) << 7 : 0);
  const message = encodeInput(mask, point);
  if (playing && message !== lastInput && channel?.readyState === "open") {
    channel.send(message);
    lastInput = message;
  }
}
function handle(event) {
  if (!playing || event.ctrlKey || event.altKey || event.metaKey) return;
  if (isPauseShortcut(event)) {
    event.preventDefault();
    if (event.type === "keydown" && !event.repeat) requestPause(!pause.open);
    return;
  }
  if (pause.open || profile.device !== "keyboard" ||
      !actions.some(action => profile.keys[action].includes(event.code))) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.type === "keydown") held.add(event.code);
  else held.delete(event.code);
  keyboardInput();
}
window.addEventListener("keydown", handle);
window.addEventListener("keyup", handle);
window.addEventListener("blur", () => { resetInput(); transmit(); });

async function join(token) {
  if (peer) return;
  try {
    await startConnection(token);
  } catch {
    if (!peer) log?.("WebRTC se nespustilo", true);
    finish("WebRTC se nespustilo. Otevři odkaz v aktuálním prohlížeči.");
  }
}

async function startConnection(token) {
  form.hidden = true;
  leave.hidden = false;
  leave.textContent = "Opustit místnost";
  status.textContent = "Připojuji…";
  const current = new RTCPeerConnection({ iceServers: [] });
  peer = current;
  function progress(message) {
    if (peer !== current || player) return;
    log(message);
    status.textContent = message;
  }
  function deadline(ms, message) {
    clearTimeout(joinTimer);
    joinTimer = setTimeout(() => {
      if (peer === current && !player) finish(message);
    }, ms);
  }
  if (online) {
    tracePeer(current, log);
    deadline(50000, "Připojení překročilo časový limit. Zkus to znovu.");
    current.addEventListener("connectionstatechange", () => {
      if (peer === current && !player && current.connectionState === "failed")
        finish("Přímé spojení WebRTC selhalo. Síť může vyžadovat TURN.");
    });
  }
  const updates = stateChannel(current);
  updates.onmessage = event => {
    if (peer !== current || !playing) return;
    try {
      if (typeof event.data !== "string" || event.data.length > 65536) throw new Error();
      view.receive(JSON.parse(event.data));
    } catch { finish("Neplatná data zápasu."); }
  };
  channel = current.createDataChannel("input");
  channel.onopen = () => {
    if (peer !== current) return;
    if (online && !player) {
      progress("Datový kanál otevřen. Čekám na čekárnu…");
      deadline(10000, "Spojení funguje, ale zakladatel neposlal údaje čekárny.");
    }
    channel.send("name:" + playerName(0));
  };
  channel.onmessage = event => {
    if (peer !== current) return;
    let state;
    try {
      if (typeof event.data !== "string" || event.data.length > 32768) throw new Error();
      state = JSON.parse(event.data);
      if (!state || typeof state !== "object") throw new Error();
      if (!playing) {
        const names = state.start || state.names;
        if (!Array.isArray(names) || names.length < 2 || names.length > 4 ||
            !Array.isArray(state.botNames ?? []) || state.botNames?.length > 4 ||
            [...names, ...(state.botNames ?? [])].some(n => typeof n !== "string" || !n || cleanName(n) !== n)) throw new Error();
        if (state.start ? !player : !Number.isInteger(state.local) || state.local < 1 ||
            !Number.isInteger(state.me) || state.me < state.local || state.me >= names.length ||
            !Array.isArray(state.ready) || state.ready.length !== names.length - state.local) throw new Error();
      }
    } catch { return finish("Nekompatibilní data místnosti."); }
    if (!playing) controls.select(state.action === true);
    if (state.start) {
      document.querySelector(".name-editor")?.close();
      profile = setup.profile();
      lastInput = "0";
      playing = true;
      keys.close();
      menu.hidden = true;
      arena.hidden = false;
      view.start(player, state.start, state.botNames);
      return;
    }
    if (playing) {
      if ("paused" in state) {
        view.pause(state.paused);
        resetInput();
        if (state.paused) {
          if (!pause.open) pause.showModal();
        } else {
          profile = setup.profile();
          keys.close();
          pause.close();
          document.querySelector("#game").focus();
          transmit();
        }
      } else if (state.wallpaper) view.scene(state);
      return;
    }
    if (!player) {
      clearTimeout(joinTimer);
      log?.("Přijata čekárna");
    }
    player = "P" + (state.me + 1);
    if (guest.name !== state.names[state.me] || guest.id !== player) {
      guest.name = state.names[state.me];
      guest.id = player;
      setup.refresh();
    }
    document.querySelector(".room-card h2").textContent = state.name;
    drawRoster(document.querySelector(".roster"), state, (i, names) => {
      editName(0, names[i], names.filter((_, n) => i !== n), name => {
        if (peer === current && !playing) channel.send("name:" + name);
      });
    });
    context.textContent = `${online ? "Online" : "Hra po LAN"} · ${controls.title} · Boti ${state.bots}`;
    const confirmed = state.ready[state.me - state.local];
    ready.dataset.ready = confirmed ? "yes" : "no";
    ready.textContent = confirmed ? "Zrušit připravenost" : "Jsem připraven";
    status.textContent = confirmed ? "Čekáš na start zápasu." : "Potvrď, až budeš připraven.";
    if (!view) {
      if (!loading) log?.("Načítám grafiku");
      status.textContent = "Načítám místní grafiku…";
      preload().then(result => {
        if (peer !== current) return;
        if (!view) log?.("Grafika připravena");
        view = result;
        ready.hidden = false;
        status.textContent = "Potvrď, až budeš připraven.";
        ready.focus();
      }).catch(() => finish("Grafiku se nepodařilo načíst. Spusť aktuální verzi hry."));
      return;
    }
    if (ready.hidden) {
      ready.hidden = false;
      ready.focus();
    }
  };
  channel.onclose = () => {
    if (peer === current) finish("Spojení skončilo. Pro další zápas otevři novou pozvánku.");
  };
  try {
    if (online) {
      const { joinOnline } = await import("./online.js");
      await joinOnline(current, token, description, log, progress);
      if (peer === current && !player && channel.readyState !== "open")
        deadline(15000, "Přímé spojení se nezdařilo do 15 s. Síť může vyžadovat TURN.");
      return;
    }
    const { id } = await post(host.origin + "/join", { token, offer: await description(current) });
    for (let i = 0; i < 80; i++) {
      await new Promise(resolve => setTimeout(resolve, 350));
      if (current !== peer) return;
      const { answer } = await post(host.origin + "/answer", { token, id });
      if (answer) {
        await current.setRemoteDescription({ type: "answer", sdp: answer });
        setTimeout(() => {
          if (peer === current && channel.readyState !== "open") finish("Přímé spojení se nezdařilo.");
        }, 12000);
        return;
      }
    }
    throw new Error("timeout");
  } catch (error) {
    if (peer === current && online) {
      if (error.message === "timeout") log("Bez odpovědi zakladatele po 18 s", true);
      finish(error.message === "full" ? "Místnost je plná." :
        error.message === "signaling" ? "Online služba není dostupná." : "Místnost neodpovídá. Zkontroluj kód a verzi hry.");
      return;
    }
    if (peer === current) finish(error.message === "429" ? "Příliš mnoho pokusů. Počkej minutu." :
      error.message === "403" ? "Zkontroluj kód místnosti." : "Místnost je plná nebo nedostupná.");
  }
}
form.onsubmit = event => {
  event.preventDefault();
  const value = field.value.trim();
  if (!online) return join(value);
  const token = roomCode(value);
  if (!token) {
    status.textContent = "Zadej deset znaků kódu od zakladatele.";
    field.focus();
    return;
  }
  join(token);
};
const field = form.querySelector("input");
const fromList = online || ["#join", "#code"].includes(location.hash);
let roomCode;
if (online) {
  window.addEventListener("keydown", event => {
    if (!playing && event.key === "Escape" && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      leave.click();
    }
  });
  menu.classList.add("online");
  document.querySelector(".room-card h2").textContent = "Online";
  field.maxLength = 12;
  field.placeholder = "ABCDE-23456";
  field.spellcheck = false;
  const code = location.hash.slice(1);
  history.replaceState(null, "", location.pathname + location.search);
  try { ({roomCode} = await import("./online.js")); }
  catch {
    log("Chyba načtení online modulu", true);
    finish("Online modul se nenačetl. Obnov stránku.");
    form.hidden = true;
    leave.focus();
  }
  if (roomCode) {
    if (roomCode(code)) {
      field.value = code;
      log("Pozvánka načtena. Čekám na potvrzení tlačítkem Připojit.");
    } else log(code ? "Neplatný formát pozvánky" : "Čekám na zadání kódu", !!code);
    finish("Připoj se jen k lidem, kterým důvěřuješ. Zakladatel může vidět tvoji IP adresu.");
    if (field.value) form.querySelector("button").focus();
  }
} else if (location.hash === "#join") join("");
else if (!fromList && location.hash.length > 1) join(location.hash.slice(1));
else finish("Zadej kód od zakladatele.");
