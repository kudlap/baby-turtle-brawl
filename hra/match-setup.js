import { playerName, nameBadge, editName } from "./player-names.js";
const pauseKeys = ["KeyP", "Escape"];

export function isPauseShortcut(event) {
  if (!pauseKeys.includes(event.code)) return false;
  // Escape belongs to the controls dialog while it is above the pause menu.
  return event.code !== "Escape" || !document.querySelector("#input-settings[open]");
}

export const compass = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
export const controls = {
  action: false,
  get title() { return this.action ? "Akce · 8 směrů" : "Klasika · 4 směry"; },
  select(action) {
    this.action = action;
    document.querySelector("#game").classList.toggle("aiming", action);
    document.querySelector("#mode-help").textContent = action
      ? "První hráč na klávesnici míří přímo na kurzor pohybem myši nebo držením levého tlačítka. Jinak míří chůzí. Levé tlačítko střílí, pravé uskakuje, kolečko mění zbraň. Na ovladači míří pravá páčka."
      : "Čtyři směry. Želva střílí ve směru posledního pohybu.";
  },
};

export function aimDirection(x, y, threshold) {
  if (Math.hypot(x, y) < threshold) return null;
  return compass[(Math.round(Math.atan2(y, x) * 4 / Math.PI) + 10) % 8];
}

// Send the target in arena coordinates independently of viewport size and zoom.
const pointerScale = 1_000_000;
export function encodeInput(mask, point) {
  if (!point) return String(mask);
  const encode = n => Math.round(Math.max(0, Math.min(1, n)) * pointerScale);
  return `${mask}:${encode(point.x)}:${encode(point.y)}`;
}

export function decodeInput(message) {
  if (!/^\d{1,4}(?::\d{1,7}:\d{1,7})?$/.test(message)) return null;
  const [mask, x, y] = message.split(":").map(Number);
  if (mask > 2047 || x > pointerScale || y > pointerScale) return null;
  return [mask, x === undefined ? null : { x: x / pointerScale, y: y / pointerScale }];
}

export function bindMouse(enabled, point, fire, dodge, cycle) {
  const canvas = document.querySelector("#game");
  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    point({
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
      until: performance.now() + 300,
    });
  }
  canvas.addEventListener("pointermove", e => { if (enabled() && (e.movementX || e.movementY)) aim(e); });
  canvas.addEventListener("pointerdown", e => {
    if (!enabled()) return;
    if (e.button === 0) { aim(e); fire(true); }
    if (e.button === 2) dodge();
  });
  window.addEventListener("mouseup", e => { if (enabled() && e.button === 0) fire(false); });
  window.addEventListener("pointercancel", () => { if (enabled()) fire(false); });
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("wheel", e => {
    if (enabled() && e.deltaY) {
      e.preventDefault();
      cycle();
    }
  }, { passive: false });
}

export const maxHumans = 4;
export const maxBots = 4;
const storageKey = "btb-local-match-v1";
const layouts = {
  wasd: ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyV", "KeyX"],
  arrows: ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight", "KeyJ", "KeyK", "KeyL"],
};
export const actions = ["up", "left", "down", "right", "fire", "dodge", "cycle"];
const otherLayout = layout => layout === "wasd" ? "arrows" : "wasd";
const buttonNames = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "−", "+", "L", "R", "↑", "↓", "←", "→"];
const actionLabels = {
  up: "Nahoru", left: "Vlevo", down: "Dolů", right: "Vpravo",
  fire: "Výstřel", dodge: "Úkrok", cycle: "Další zbraň",
};
const defaults = { fire: 7, dodge: 0, cycle: 5 };
const displayKeys = { Space: "Mezerník", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→",
  NumpadEnter: "Num ↵", NumpadDecimal: "Num ." };

export function readGamepads() {
  try { return Array.from(navigator.getGamepads?.() ?? []).filter(Boolean); }
  catch { return []; }
}

export function padPressed(pad, index) {
  const button = pad?.buttons[index];
  return Boolean(button && (button.pressed || button.value >= .55));
}

export function assignedPad(profile, pads) {
  return pads.find(pad => pad.index === profile.padIndex && pad.id === profile.padId);
}

function keyboardKeys(profile, layout) {
  const values = actions.map((action, i) => {
    const custom = profile.bindings[layout][action];
    if (custom) return [custom];
    if (layout === "both") {
      return [layouts.wasd[i], layouts.arrows[i], ...(action === "fire" ? ["KeyZ"] : [])];
    }
    return [layouts[layout][i]];
  });
  return Object.fromEntries(actions.map((action, i) => [action, values[i]]));
}

function keyLabel(code) {
  return displayKeys[code] ?? code.replace(/^Key|^Digit/, "").replace(/^Numpad/, "Num ");
}

function padLabel(index, pad) {
  const sony = /sony|dualsense|dualshock|playstation/i.test(pad?.id ?? "");
  const symbols = sony ? ["×", "○", "□", "△", "L1", "R1", "L2", "R2"] : buttonNames;
  return symbols[index] ?? buttonNames[index] ?? String(index + 1);
}

function keycap(label) {
  const cap = document.createElement("kbd");
  cap.textContent = label;
  return cap;
}

function shortcutRow(label, items) {
  const line = document.createElement("div");
  line.className = "shortcut-row";
  const title = document.createElement("b");
  title.textContent = label;
  line.append(title, ...items);
  return line;
}

function button(text, title, className) {
  const node = document.createElement("button");
  node.type = "button";
  node.textContent = text;
  node.className = className;
  node.title = title;
  return node;
}

function load(storage) {
  try { return JSON.parse(storage?.getItem(storageKey)) ?? {}; }
  catch { return {}; }
}

export function createMatchSetup(storage, guest = null) {
  document.body.insertAdjacentHTML("beforeend", `
  <dialog closedby="any" id="input-settings" class="panel" aria-label="Ovládání">
    <h2>Ovládání</h2>
          <div class="input-panel">
            <div class="player-tabs" id="player-tabs" aria-label="Nastavení hráče"></div>
            <div class="device-tabs" aria-label="Zařízení">
              <button type="button" id="use-keyboard">Klávesnice</button>
              <button type="button" id="use-gamepad">Ovladač</button>
            </div>
            <div id="input-diagram"></div>
            <p id="mode-help"></p>
            <small>Enter a nová klávesa · Esc zruší změnu</small>
            <p id="input-feedback" role="status" hidden></p>
          </div>
    <button class="back" data-back>Hotovo</button>
  </dialog>
  `);
  const displayName = i => guest?.name ?? playerName(i);
  const people = document.querySelector("#human-count");
  const bots = document.querySelector("#bot-count");
  const settings = document.querySelector("#input-settings");
  const tabs = document.querySelector("#player-tabs");
  const panel = document.querySelector("#input-diagram");
  const feedback = document.querySelector("#input-feedback");
  const keyboard = document.querySelector("#use-keyboard");
  const controller = document.querySelector("#use-gamepad");
  const play = document.querySelector("#start-game");
  const stored = load(storage);
  let firstLayout = stored.firstLayout === "arrows" ? "arrows" : "wasd";
  if (!guest) people.value = [1, 2, 3, 4].includes(stored.people) ? stored.people : 1;
  if (!guest) bots.value = [0, 1, 2, 3, 4].includes(stored.bots) ? stored.bots : 1;
  let solo = ["wasd", "arrows"].includes(stored.solo) ? stored.solo : "both";
  const profiles = Array.from({ length: maxHumans }, (_, index) => {
    const saved = stored.profiles?.[index];
    const validKeys = source => Object.fromEntries(actions.filter(action =>
      typeof source?.[action] === "string" && !pauseKeys.includes(source[action]))
      .map(action => [action, source[action]]));
    const bindings = {};
    for (const layout of ["both", "wasd", "arrows"]) {
      const legacy = layout === "both" ? saved?.custom : { ...saved?.custom, ...saved?.motion?.[layout] };
      bindings[layout] = validKeys(saved?.bindings?.[layout] ?? legacy);
    }
    return {
      device: index >= 2 || saved?.device === "pad" ? "pad" : "keyboard",
      bindings,
      buttons: Object.fromEntries(Object.entries(defaults).map(([action, fallback]) => [
        action, Number.isInteger(saved?.buttons?.[action]) && saved.buttons[action] >= 0 ? saved.buttons[action] : fallback,
      ])),
      padIndex: saved?.padIndex, padId: saved?.padId,
    };
  });
  let active = 0;
  let capture;
  let pads = [];
  let previousPads = new Set();
  let devices = "";
  let padIndicators = [];
  let padArrows = [];
  let padStick;
  const editor = settings.querySelector(".input-panel");
  const inPause = () => document.querySelector(guest ? "#guest-pause" : "#pause").open;
  const count = () => guest ? 1 : +people.value;
  const keyboardCount = () => profiles.slice(0, count()).filter(p => p.device === "keyboard").length;
  const layoutFor = index => keyboardCount() === 1 ? solo : index === 0 ? firstLayout : otherLayout(firstLayout);
  const keysFor = index => keyboardKeys(profiles[index], layoutFor(index));
  const assignments = keys => actions.map(action => keys[action]);
  function conflict() {
    const used = new Map();
    for (let i = 0; i < count(); i++) {
      if (profiles[i].device !== "keyboard") continue;
      for (const group of assignments(keysFor(i))) for (const code of group) {
        if (used.has(code)) return `Klávesu ${keyLabel(code)} má více akcí. Změň přiřazení nebo obnov předvolbu.`;
        used.set(code, i);
      }
    }
    return "";
  }

  function save() {
    try { storage?.setItem(storageKey, JSON.stringify({ people: guest ? stored.people : +people.value, bots: guest ? stored.bots : +bots.value, profiles, firstLayout, solo })); }
    catch { /* Settings remain available for the current page. */ }
  }
  function inform(text = "") {
    feedback.textContent = text;
    feedback.hidden = !text;
  }
  function ready() {
    const missing = profiles.slice(0, count()).findIndex(profile => profile.device === "pad" && !assignedPad(profile, pads));
    const ids = profiles.slice(0, count()).filter(p => p.device === "pad" && assignedPad(p, pads)).map(p => p.padIndex);
    const duplicate = new Set(ids).size < ids.length;
    const problem = conflict() || (duplicate ? "Přiřaď každému hráči jiný ovladač" : "") || (missing >= 0 ? `${displayName(missing)} · Přiřaď ovladač v Ovládání` : "");
    if (guest) {
      guest.validate(problem);
      if (!capture) inform(problem);
      return;
    }
    play.disabled = !!problem;
    document.querySelector("#open-room").disabled = !!problem || count() >= maxHumans;
    document.querySelector("#setup-status").textContent = problem;
    if (!capture && conflict()) inform(conflict());
  }
  function use(device) {
    if (inPause() || (active >= 2 && device === "keyboard")) return;
    profiles[active].device = device;
    capture = null;
    inform();
    save();
    render();
  }
  keyboard.onclick = () => use("keyboard");
  controller.onclick = () => use("pad");
  function begin(action) {
    capture = capture === action ? null : action;
    inform(capture ? (profiles[active].device === "pad" ? "Stiskni tlačítko na ovladači" : "Stiskni klávesu") : "");
    render();
    if (capture) panel.querySelector("[data-capture]")?.focus();
  }

  function renderNames() {
    const group = document.querySelector("#player-names");
    const labels = profiles.slice(0, count()).map((_, i) => playerName(i));
    group.replaceChildren(...labels.map((name, i) => {
      const row = document.createElement("span");
      row.append(`P${i + 1}`, nameBadge(name, () => {
        editName(i, name, labels.filter((_, n) => n !== i), () => {
          render();
          group.children[i]?.querySelector("button").focus();
        });
      }));
      return row;
    }));
  }
  function render() {
    if (!guest) renderNames();
    const profile = profiles[active];
    const gamepad = profile.device === "pad";
    const pad = assignedPad(profile, pads);
    tabs.replaceChildren(...profiles.slice(0, count()).map((_, i) => {
      const tab = button(`${guest?.id ?? `P${i + 1}`} · ${displayName(i)}`, `Hráč ${i + 1}`, "setup-tab");
      tab.setAttribute("aria-pressed", i === active);
      tab.onclick = () => { active = i; capture = null; inform(); render(); tabs.children[i].focus(); };
      return tab;
    }));
    keyboard.disabled = active >= 2;
    keyboard.setAttribute("aria-pressed", !gamepad);
    controller.setAttribute("aria-pressed", gamepad);
    panel.replaceChildren();
    padIndicators = [];
    padArrows = [];
    padStick = null;
    const keys = keysFor(active);
    const renderBinding = (action, names, movement = false) => {
      const key = button("", actionLabels[action], movement ? `binding movement ${action}` : "binding");
      key.dataset.action = action;
      key.setAttribute("aria-label", `${actionLabels[action]}: ${names.join(", ")}`);
      if (gamepad) key.dataset.bound = action;
      if (capture === action) key.dataset.capture = "";
      if (!movement) {
        const label = document.createElement("span");
        label.textContent = actionLabels[action];
        key.append(label);
      }
      for (const name of names) {
        const cap = document.createElement("kbd");
        cap.textContent = name;
        key.append(cap);
      }
      key.onclick = () => begin(action);
      return key;
    };
    const diagram = document.createElement("div");
    diagram.className = gamepad ? "bindings controller-bindings" : "bindings";
    const actionRow = document.createElement("div");
    actionRow.className = "action-bindings";
    if (gamepad) {
      const pair = button(pad ? `✓ Ovladač ${pad.index + 1}` : "Přiřadit ovladač", "Přiřadit stiskem tlačítka", "pair-button");
      pair.setAttribute("aria-pressed", capture === "pair");
      if (capture === "pair") pair.dataset.capture = "";
      pair.onclick = () => begin("pair");
      if (!inPause()) panel.append(pair);
      const shape = document.createElement("div");
      shape.className = "controller-diagram";
      shape.setAttribute("aria-hidden", "true");
      for (const index of [6, 7, 4, 5, 12, 14, 13, 15, 3, 2, 0, 1]) {
        const cap = document.createElement("span");
        cap.className = `pad-cap pad-${index}`;
        cap.textContent = padLabel(index, pad);
        const bound = Object.keys(defaults).find(action => profile.buttons[action] === index);
        if (bound) cap.dataset.bound = bound;
        shape.append(cap);
        padIndicators.push([cap, index]);
        if (index >= 12) padArrows.push([cap, index]);
      }
      const stick = document.createElement("i");
      stick.className = "pad-stick";
      shape.append(stick);
      padStick = stick;
      diagram.append(shape);
    } else {
      const layout = layoutFor(active);
      if (layout) {
        const presetsRow = document.createElement("div");
        presetsRow.className = "movement-presets";
        presetsRow.setAttribute("aria-label", "Rozložení pohybu");
        const options = [["wasd", "Levá · WASD"], ["arrows", "Pravá · šipky"]];
        if (keyboardCount() === 1) options.unshift(["both", "Obě strany"]);
        for (const [option, label] of options) {
          const toggle = button(label, label, "setup-tab");
          toggle.setAttribute("aria-pressed", layout === option);
          toggle.onclick = () => {
            if (keyboardCount() === 1) solo = option;
            else firstLayout = active === 0 ? option : otherLayout(option);
            if (inPause() && conflict()) {
              if (keyboardCount() === 1) solo = layout;
              else firstLayout = active === 0 ? layout : otherLayout(layout);
              inform("Rozložení má konflikt kláves");
              return;
            }
            capture = null;
            inform();
            save();
            render();
            panel.querySelector(".movement-presets [aria-pressed='true']")?.focus();
          };
          presetsRow.append(toggle);
        }
        const reset = button("Obnovit", "Obnovit klávesy této předvolby", "setup-tab");
        reset.onclick = () => {
          const previous = profile.bindings[layout];
          profile.bindings[layout] = {};
          if (inPause() && conflict()) {
            profile.bindings[layout] = previous;
            inform("Rozložení má konflikt kláves");
            return;
          }
          capture = null;
          inform();
          save();
          render();
          panel.querySelector(".movement-presets [aria-pressed=true]").focus();
        };
        presetsRow.append(reset);
        panel.append(presetsRow);
      }
      const cross = document.createElement("div");
      cross.className = "key-cross";
      for (const action of actions.slice(0, 4)) {
        const visible = keys[action].filter(code => !keys[action === "up" ? "left" : "up"].includes(code));
        cross.append(renderBinding(action, (visible.length ? visible : keys[action]).map(keyLabel), true));
      }
      diagram.append(cross);
    }
    for (const action of actions.slice(4)) {
      const binding = renderBinding(action, gamepad ? [padLabel(profile.buttons[action], pad)] : keys[action].map(keyLabel));
      if (gamepad) padIndicators.push([binding, profile.buttons[action]]);
      actionRow.append(binding);
    }
    diagram.append(actionRow);
    panel.append(diagram);
    panel.append(shortcutRow("Pauza", [keycap("P"), keycap("Esc")]));
    ready();
  }

  if (!guest) {
    document.querySelector("#local-game").addEventListener("click", renderNames);
    document.querySelector("#host-game").addEventListener("click", renderNames);
    people.onchange = () => {
      active = Math.min(active, +people.value - 1);
      if (count() > 2) { active = count() - 1; }
      capture = null;
      inform();
      save();
      render();
    };
    bots.onchange = save;
  }
  settings.addEventListener("close", () => { capture = null; inform(); });
  for (const trigger of document.querySelectorAll("[data-controls]")) {
    trigger.onclick = () => {
      editor.querySelector(".device-tabs").hidden = inPause();
      render();
      settings.showModal();
    };
  }

  function finishCapture() {
    const action = capture;
    capture = null;
    inform();
    render();
    panel.querySelector(action === "pair" ? ".pair-button" : `[data-action="${action}"]`)?.focus();
  }
  window.addEventListener("keydown", event => {
    if (!capture || !editor.checkVisibility()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (event.code === "Escape") return finishCapture();
    const profile = profiles[active];
    const code = event.code;
    if (profile.device !== "keyboard" || !code || event.altKey || event.ctrlKey || event.metaKey) return;
    if (["KeyP", "Tab", "AltLeft", "AltRight", "MetaLeft", "MetaRight"].includes(code)) {
      inform("Tato klávesa je vyhrazená");
      return;
    }
    for (let i = 0; i < count(); i++) {
      if (profiles[i].device !== "keyboard") continue;
      if (assignments(keysFor(i)).some((group, j) => !(i === active && actions[j] === capture) && group.includes(code))) {
        inform(`Klávesu ${keyLabel(code)} už používá ${displayName(i)}`);
        return;
      }
    }
    profile.bindings[layoutFor(active)][capture] = code;
    save();
    finishCapture();
  }, true);

  function poll(nextPads) {
    pads = nextPads;
    const signature = JSON.stringify(pads.map(pad => [pad.index, pad.id]));
    if (devices !== signature) {
      devices = signature;
      render();
    }
    const pressed = new Set();
    for (const pad of pads) {
      for (let index = 0; index < pad.buttons.length; index++) {
        if (!padPressed(pad, index)) continue;
        const key = `${pad.index}:${index}`;
        pressed.add(key);
        if (!capture || profiles[active].device !== "pad" || previousPads.has(key)) continue;
        const profile = profiles[active];
        if (capture === "pair") {
          if (profiles.slice(0, count()).some(other => other !== profile && other.device === "pad" &&
              other.padIndex === pad.index && other.padId === pad.id)) {
            inform("Tento ovladač už má jiný hráč");
            continue;
          }
          Object.assign(profile, { padId: pad.id, padIndex: pad.index });
        } else {
          if (assignedPad(profile, pads) !== pad) continue;
          if (index >= 12 && index <= 15) {
            inform("Směrový kříž slouží k pohybu");
            continue;
          }
          const other = Object.keys(defaults).find(action => profile.buttons[action] === index);
          if (other) profile.buttons[other] = profile.buttons[capture];
          profile.buttons[capture] = index;
        }
        save();
        finishCapture();
      }
    }
    previousPads = pressed;
    const pad = assignedPad(profiles[active], pads);
    for (const [cap, index] of padIndicators) cap.classList.toggle("lit", padPressed(pad, index));
    const [x = 0, y = 0] = pad?.axes ?? [];
    const axis = { 12: y < -.45, 13: y > .45, 14: x < -.45, 15: x > .45 };
    for (const [cap, index] of padArrows) cap.classList.toggle("lit", padPressed(pad, index) || axis[index]);
    if (padStick) {
      padStick.style.setProperty("--stick-x", `${x * 4}px`);
      padStick.style.setProperty("--stick-y", `${y * 4}px`);
      padStick.classList.toggle("lit", Math.hypot(x, y) >= .45);
    }
  }

  render();
  return {
    poll,
    refresh: render,
    profile: () => ({ ...profiles[0], keys: keysFor(0) }),
    match() {
      capture = null;
      inform();
      render();
      return {
        bots: +bots.value,
        players: profiles.slice(0, count()).map((profile, index) => ({
          ...profile, name: playerName(index), keys: keysFor(index),
        })),
      };
    },
  };
}
