const dialog = document.querySelector("#videos");
const video = dialog.querySelector("video");
const set = dialog.querySelector("#video-set");
const direction = dialog.querySelector("#video-direction");
const error = dialog.querySelector("p");

function playSelection() {
  const name = set.value;
  direction.disabled = name === "vsechny-pozy";
  if (direction.disabled) direction.value = "";
  const clip = direction.value ? `${name}/${name}-${direction.value}` : name;
  error.hidden = true;
  video.src = `assets/videos/${clip}.mp4`;
  video.play().catch(reason => {
    if (reason.name !== "AbortError" && reason.name !== "NotAllowedError") error.hidden = false;
  });
}

document.querySelector("#show-videos").addEventListener("click", () => {
  dialog.showModal();
  playSelection();
});
set.addEventListener("change", playSelection);
direction.addEventListener("change", playSelection);
dialog.addEventListener("close", () => {
  video.removeAttribute("src");
  video.load();
});
