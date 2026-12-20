const roots = ["Bubl", "Žab", "Krun", "Písk", "Plav", "Fík", "Žel", "Špl", "Káp", "Puk", "Mok", "Šum", "Vln", "Perl", "Zub", "Lun", "Ňuf", "Šup", "Tik", "Ryb"];
const endings = ["ík", "ka", "ča", "ko", "ek", "an", "oš", "ák", "is", "ík"];
const pick = values => values[Math.floor(Math.random() * values.length)];

export function cleanName(value) {
  return String(value ?? "").normalize("NFC").replace(/[^\p{L}\p{N}_ -]/gu, "").trim().replace(/ +/g, " ").slice(0, 6).trim();
}

function generate(used) {
  for (let i = 0; i < 50; i++) {
    const name = pick(roots) + pick(endings);
    if (!used.has(name.toLowerCase())) return name;
  }
  return "Želva";
}

// Identical nicknames remain distinguishable even with different casing.
export function distinctNames(values, reserved = []) {
  const used = new Set(["ai1", "ai2", "ai3", "ai4", ...reserved.map(name => name.toLowerCase())]);
  return values.map(value => {
    const base = cleanName(value) || generate(used);
    let name = base;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = base.slice(0, 5) + i;
    used.add(name.toLowerCase());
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
    <button class="roll">⚄ Vylosovat</button>
    <button class="primary">Uložit</button>
    <button class="back">Zrušit</button>`;
  const input = dialog.querySelector("input");
  input.value = current;
  const others = [...new Set([...taken, ...names.filter((_, n) => n !== index)])];
  const used = new Set(others.map(name => name.toLowerCase()));
  function roll() {
    input.value = generate(new Set([...used, current.toLowerCase(), input.value.toLowerCase()]));
    input.focus();
    input.select();
  }
  function save() {
    const value = cleanName(input.value) || generate(used);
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
