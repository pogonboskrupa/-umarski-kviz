// Presjek stabla: svako pitanje je jedan god. Tačan odgovor daje širok svijetli god,
// netačan uzak taman (ožiljak), a neodgovorena pitanja su samo naznačena.
const RING_COLORS = ["#efca93", "#e6b978"];

function ringPath(radius, seed) {
  const steps = 72;
  const points = Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2;
    const wobble = 1 + 0.022 * Math.sin(2 * t + 0.6) + 0.014 * Math.sin(3 * t + 2) + 0.006 * Math.sin(7 * t + seed * 0.5);
    return `${(200 + Math.cos(t) * radius * wobble).toFixed(1)} ${(200 + Math.sin(t) * radius * wobble).toFixed(1)}`;
  });
  return `M${points.join("L")}Z`;
}

function drawRings(states, total) {
  const weight = (s) => (s === false ? 0.55 : 1);
  const all = Array.from({ length: total }, (_, i) => states[i]);
  const sum = all.reduce((acc, s) => acc + weight(s), 0);
  let r = 12;
  const rings = all.map((state, i) => {
    r += (weight(state) / sum) * 160;
    return { state, r, i };
  });
  const complete = states.length === total;
  const shapes = rings
    .slice()
    .reverse()
    .map(({ state, r: radius, i }) => {
      if (state === undefined) return `<path d="${ringPath(radius, i)}" class="ring-empty"/>`;
      const fill = state ? RING_COLORS[i % 2] : "#5b3218";
      const latest = i === states.length - 1 ? ' class="ring-new"' : "";
      return `<path d="${ringPath(radius, i)}" fill="${fill}" stroke="#a9713a" stroke-width="1.2"${latest}/>`;
    })
    .join("");
  const bark = complete
    ? `<path d="${ringPath(190, 3)}" fill="#3a2214"/><path d="${ringPath(180, 3)}" fill="#7a4b27"/>`
    : "";
  const crack = complete ? '<path d="M200 200 L318 116 L322 121Z" fill="#8a5527"/>' : "";
  return `<svg viewBox="0 0 400 400" aria-hidden="true">${bark}${shapes}<circle cx="200" cy="200" r="7" fill="#a9713a"/>${crack}</svg>`;
}
