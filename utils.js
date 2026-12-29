const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

function categoryLabel(id) {
  const cat = CATEGORIES.find((c) => c.id === id);
  return cat ? cat.label : "";
}

function formatDate(value) {
  if (!value) return "";
  const date = value.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}. ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function downloadFile(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
  const text = String(value ?? "");
  // Ćelija koja počinje s = + - @ u Excelu bi se izvršila kao formula.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function resultsToCsv(results) {
  const header = ["Ime", "Oblast", "Tačnih", "Ukupno", "Postotak", "Datum"];
  const rows = results.map((r) => [
    r.name,
    categoryLabel(r.category) || r.categoryLabel,
    r.score,
    r.total,
    r.percent,
    formatDate(r.finishedAt || r.createdAt),
  ]);
  // BOM + tačka-zarez: Excel s bosanskim postavkama tako ispravno otvori kolone i slova.
  return "\ufeff" + [header, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
}
