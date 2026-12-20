export function initMenuKeys() {
  const menu = document.querySelector("#menu");
  const local = document.querySelector("#local-game");
  if (local) {
    local.onclick = () => document.querySelector("#match").showModal();
    local.focus({ preventScroll: true });
  }
  for (const button of document.querySelectorAll("[data-back]")) {
    button.onclick = () => button.closest("dialog").close();
  }
  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const root = document.activeElement?.closest("dialog[open]") || document.querySelector("dialog[open]") || (!menu.hidden && menu);
    if (!root || root.id === "videos") return;
    const current = document.activeElement;
    const key = event.key;
    if (key === "Escape" || current.matches("input")) return;
    // Space is also the fire key. Resume only on an explicit pause/menu action.
    if (event.code === "Space" && (root.id === "pause" || root.id === "guest-pause")) {
      event.preventDefault();
      return;
    }
    const select = current instanceof HTMLSelectElement;
    if (key === "Enter") {
      event.preventDefault();
      if (event.repeat) return;
      if (select) {
        current.selectedIndex = (current.selectedIndex + 1) % current.options.length;
        current.dispatchEvent(new Event("change"));
      } else if (root.contains(current) && current.matches("button,summary")) current.click();
      return;
    }
    if (!key.startsWith("Arrow")) return;
    event.preventDefault();
    const step = key === "ArrowDown" || key === "ArrowRight" ? 1 : -1;
    if (select && (key === "ArrowLeft" || key === "ArrowRight")) {
      current.selectedIndex = Math.max(0, Math.min(current.options.length - 1, current.selectedIndex + step));
      current.dispatchEvent(new Event("change"));
      return;
    }
    const items = [...root.querySelectorAll("button:enabled,select:enabled,summary")].filter(el => el.checkVisibility());
    const i = items.indexOf(current);
    items[i < 0 ? 0 : (i + step + items.length) % items.length]?.focus();
  });
}
