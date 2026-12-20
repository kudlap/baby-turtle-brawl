// Only these curated nicknames may exceed the six-character custom name limit.
const aliases = new Map([
  ["Přicházíme v míru", "MÍR"], ["Mistr Takayoshi", "Mistr"],
  ["Nebojím", "Neboj"], ["Kryju tě", "Kryju"],
  ["Střílím nerad", "Nerad"], ["Pachatel neznámý", "Viník"],
  ["Náhodný kolemjdoucí", "Chodec"], ["Svatý Klid", "Klid"],
  ["Kapitán Zpátečka", "Zpět"], ["Generál Omyl", "Omyl"],
  ["Profesor Úhyb", "Úhyb"], ["Velký Neznámý", "Kdosi"],
  ["Nic osobního", "Nic"], ["Já to nebyl", "Nevím"],
  ["Jen procházím", "Projdu"], ["Bez obav", "Klídek"],
  ["Máš mé slovo", "Slib"], ["Nechci potíže", "Potíž"],
  ["Jsem tu nový", "Nový"], ["Máme dohodu", "Platí"],
  ["Nestřílejte", "Au"], ["Tak pojď", "Pojď"],
]);
const nicknames = [
  "Marod", "Pařez", "Nečum", "Uhni", "ZkusTo", "CoJe", "Čumíš", "Vedle",
  "Pozdě", "Zkrat", "Malér", "Svědek", "Alibi", "Bacha", "Smolař", "Výpad",
  ...aliases.keys(),
];
export const shortName = name => aliases.get(name) ?? name;
const key = name => shortName(name).toLowerCase();

export function cleanName(value) {
  const name = String(value ?? "").normalize("NFC").replace(/[^\p{L}\p{N}_ -]/gu, "").trim().replace(/ +/g, " ");
  return aliases.has(name) ? name : name.slice(0, 6).trim();
}

function generate(used) {
  const choices = nicknames.filter(name => !used.has(key(name)));
  return choices[Math.floor(Math.random() * choices.length)] ?? "Želva";
}

// Identical nicknames remain distinguishable even with different casing.
export function distinctNames(values, reserved = []) {
  const used = new Set(["ai1", "ai2", "ai3", "ai4", ...reserved.map(key)]);
  return values.map(value => {
    const base = cleanName(value) || generate(used);
    let name = base;
    for (let i = 2; used.has(key(name)); i++) name = shortName(base).slice(0, 5) + i;
    used.add(key(name));
    return name;
  });
}

const saved = Array.from({length: 4}, (_, i) => {
  try { return localStorage.getItem("btb-name-" + i); } catch { return ""; }
});
const names = distinctNames(saved);
export const playerName = index => names[index];

export function editName(index, current, taken, onSave) {
  const dialog = document.createElement("dialog");
  dialog.className = "panel name-editor";
  dialog.setAttribute("aria-label", "Jméno hráče");
  dialog.innerHTML = `
    <h2>Jméno hráče</h2>
    <label>Nejvýš 6 znaků<input maxlength="6" autocomplete="off" spellcheck="false" autofocus></label>
    <small class="nickname-preview" aria-live="polite" hidden></small>
    <button class="roll">⚄ Vylosovat</button>
    <button class="primary">Uložit</button>
    <button class="back">Zrušit</button>`;
  const input = dialog.querySelector("input");
  const preview = dialog.querySelector(".nickname-preview");
  let rolled;
  function showName(name) {
    rolled = name;
    input.value = shortName(name);
    preview.hidden = !aliases.has(name);
    preview.textContent = preview.hidden ? "" : name + " · ve hře " + input.value;
  }
  showName(current);
  input.oninput = () => { rolled = null; preview.hidden = true; };
  const others = [...new Set([...taken, ...names.filter((_, n) => n !== index)])];
  const used = new Set(others.map(key));
  function roll() {
    showName(generate(new Set([...used, key(current), key(input.value)])));
    input.focus();
    input.select();
  }
  function save() {
    const value = rolled || cleanName(input.value) || generate(used);
    const result = distinctNames([...others, value]).at(-1);
    names[index] = result;
    try { localStorage.setItem("btb-name-" + index, result); } catch { /* Session only. */ }
    dialog.close();
    onSave(result);
  }
  input.onkeydown = event => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) save();
    }
  };
  dialog.querySelector(".roll").onclick = roll;
  dialog.querySelector(".primary").onclick = save;
  dialog.querySelector(".back").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  input.select();
}

export function nameBadge(name, edit) {
  const badge = document.createElement(edit ? "button" : "b");
  badge.className = "player-name";
  badge.textContent = name;
  if (edit) {
    badge.title = "Změnit jméno";
    badge.setAttribute("aria-label", "Změnit jméno " + name);
    badge.onclick = edit;
  }
  return badge;
}

export function addBotIcon(node) {
  node.insertAdjacentHTML("afterbegin", `<svg width="14" height="14" viewBox="0 0 16 16" role="img" aria-label="Bot"
    fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 2v3M7 2h2M1 8v3m14-3v3"/><rect x="3" y="5" width="10" height="9" rx="2.5"/><path d="M6 9v1m4-1v1"/></svg>`);
}
