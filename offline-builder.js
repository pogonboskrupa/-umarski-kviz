// Slaže cijeli kviz u jedan HTML fajl koji radi dvoklikom, bez interneta i bez servera.
// U fajl ulaze pitanja koja su trenutno aktivna, dakle i ona izmijenjena u admin panelu.
async function fetchAsset(path, as) {
  const response = await fetch(path, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response[as]();
}

function toDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function inlineStyles(path) {
  let css = await fetchAsset(path, "text");
  const fonts = [...new Set([...css.matchAll(/url\((fonts\/[^)]+)\)/g)].map((m) => m[1]))];
  for (const font of fonts) {
    const dataUrl = await toDataUrl(await fetchAsset(font, "blob"));
    css = css.replaceAll(`url(${font})`, `url(${dataUrl})`);
  }
  return css;
}

async function buildOfflineHtml(questions) {
  const doc = new DOMParser().parseFromString(await fetchAsset("index.html", "text"), "text/html");
  doc.querySelectorAll("[data-online-only]").forEach((el) => el.remove());

  const link = doc.querySelector('link[rel="stylesheet"]');
  const style = doc.createElement("style");
  style.textContent = await inlineStyles(link.getAttribute("href"));
  link.replaceWith(style);

  const json = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
  const generated = {
    "firebase-config.js": "const OFFLINE_FILE = true; const FIREBASE_CONFIGURED = false;",
    "firebase-init.js": "let db = null; const connectFirebase = () => Promise.resolve(false);",
    "questions.js": `const CATEGORIES = ${json(CATEGORIES)}; const QUESTIONS = ${json(questions)};`,
    "offline-builder.js": "",
  };
  for (const el of doc.querySelectorAll("script[src]")) {
    const path = el.getAttribute("src");
    const inline = doc.createElement("script");
    inline.textContent = path in generated ? generated[path] : await fetchAsset(path, "text");
    el.replaceWith(inline);
  }
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}
