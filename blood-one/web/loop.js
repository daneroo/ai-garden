// The steady ten-second loop, and what it shows when something is wrong.
import { createStage, makeRing, calm, LOOP_MS } from "./ring.js";

const stage = createStage(document.getElementById("ring"));
const ring = makeRing();
stage.scene.add(ring.group);

let state = "calm";
const buttons = document.getElementById("states");
buttons.addEventListener("click", (event) => {
  const picked = event.target.closest("button");
  if (!picked) return;
  state = picked.dataset.state;
  for (const b of buttons.children) b.setAttribute("aria-pressed", String(b === picked));
});

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let clock = LOOP_MS / 8; // start partway into the first lean, not face-on
let before = performance.now();
let speed = 1, alert = 0, unknown = 0;
stage.play((now) => {
  const ms = Math.min(now - before, 100);
  before = now;
  const ease = 1 - Math.exp(-ms / 400);
  speed += ((state === "unverifiable" || still ? 0 : 1) - speed) * ease;
  alert += ((state === "alert" ? 1 : 0) - alert) * ease;
  unknown += ((state === "unverifiable" ? 1 : 0) - unknown) * ease;
  clock = (clock + ms * speed) % LOOP_MS;
  ring.pose({ ...calm(clock / LOOP_MS), alert, unknown });
});
