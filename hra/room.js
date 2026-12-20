import { addBotIcon, nameBadge } from "./player-names.js";

export function drawRoster(list, state, rename) {
  const local = Array.from({length: state.local}, () => true);
  const focus = [...list.children].findIndex(row => row.contains(document.activeElement));
  list.replaceChildren(...local.concat(state.ready).map((ready, i) => {
    const row = document.createElement("li");
    const canEdit = state.me === 0 ? i < state.local : i === state.me;
    const badge = nameBadge(state.names[i], canEdit ? () => rename(i, [...state.names, ...(state.botNames ?? [])]) : null);
    const status = document.createElement("small");
    status.textContent = ready ? "✓ Připraven" : "Čeká";
    const role = i === 0 ? "Zakladatel" : i < state.local ? "Místní hráč" : "Host";
    row.classList.toggle("ready", ready);
    row.append(badge, i === state.me ? role + " · JÁ" : role, status);
    return row;
  }));
  if (state.botNames?.length) {
    const bots = document.createElement("li");
    bots.className = "bot-roster";
    for (const name of state.botNames) {
      const badge = nameBadge(name);
      addBotIcon(badge);
      bots.append(badge);
    }
    list.append(bots);
  }
  if (focus >= 0) list.children[focus]?.querySelector("button")?.focus();
}
