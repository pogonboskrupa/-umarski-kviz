// Svaki rezultat se prvo upiše lokalno, pa se tek onda šalje u bazu. Tako se ništa ne gubi
// ako u sali nestane interneta. ID nastaje na uređaju, pa ponovno slanje ne pravi duplikat.
const RESULTS_KEY = "sumarski-kviz-rezultati";
const QUESTIONS_KEY = "sumarski-kviz-pitanja";
const EXPORT_FORMAT = "sumarski-kviz-rezultati-v1";

let memoryResults = null;
let syncing = false;

function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function normalizeResult(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name ?? "").trim().slice(0, 40);
  const score = Number(raw.score);
  const total = Number(raw.total);
  if (!name || !Number.isInteger(score) || !Number.isInteger(total) || total < 1 || score < 0 || score > total) return null;
  const known = CATEGORIES.some((c) => c.id === raw.category);
  const time = raw.finishedAt ? new Date(raw.finishedAt) : null;
  const legacy = typeof raw.id !== "string" || !/^[\w-]{1,64}$/.test(raw.id);
  return {
    id: legacy ? newId() : raw.id,
    name,
    category: known ? raw.category : "mix",
    score,
    total,
    percent: Math.round((score / total) * 100),
    finishedAt: time && !Number.isNaN(time.getTime()) ? time.toISOString() : null,
    // Zapisi iz starije verzije nemaju ID i već su poslani dok su nastajali.
    synced: legacy ? true : raw.synced === true,
  };
}

function loadResults() {
  if (memoryResults) return memoryResults;
  let stored = [];
  try {
    stored = JSON.parse(localStorage.getItem(RESULTS_KEY)) || [];
  } catch {
    // Pohrana nedostupna ili oštećena: nastavi s praznom listom u memoriji.
  }
  // Odmah se upisuje nazad da stari zapisi trajno zadrže dodijeljeni ID.
  persistResults(Array.isArray(stored) ? stored.map(normalizeResult).filter(Boolean) : []);
  return memoryResults;
}

// Vraća false ako browser ne dozvoljava trajnu pohranu.
function persistResults(results) {
  memoryResults = results;
  try {
    localStorage.setItem(RESULTS_KEY, JSON.stringify(results));
    return true;
  } catch {
    return false;
  }
}

function addResult(result) {
  const entry = { ...result, id: newId(), finishedAt: new Date().toISOString(), synced: false };
  const saved = persistResults([...loadResults(), entry]);
  return { entry, saved };
}

function clearResults() {
  persistResults([]);
}

function unsyncedResults() {
  return loadResults().filter((r) => !r.synced);
}

async function sendResult(result) {
  const ref = db.collection("results").doc(result.id);
  const when = result.finishedAt ? new Date(result.finishedAt) : new Date();
  try {
    await ref.set({
      name: result.name,
      category: result.category,
      categoryLabel: categoryLabel(result.category),
      score: result.score,
      total: result.total,
      percent: result.percent,
      createdAt: firebase.firestore.Timestamp.fromDate(when),
    });
  } catch (err) {
    // Pravila zabranjuju izmjenu, pa odbijen upis može značiti i da je rezultat već u bazi.
    if (err.code !== "permission-denied" || !(await ref.get()).exists) throw err;
  }
}

async function syncResults() {
  if (!db || syncing || !navigator.onLine) return;
  syncing = true;
  const tried = new Set();
  // Red se čita iznova u svakom krugu, jer novi rezultat može stići dok slanje traje.
  for (let result; (result = unsyncedResults().find((r) => !tried.has(r.id))); ) {
    tried.add(result.id);
    try {
      await sendResult(result);
      persistResults(loadResults().map((r) => (r.id === result.id ? { ...r, synced: true } : r)));
    } catch (err) {
      console.error("Slanje rezultata nije uspjelo, pokušat će se ponovo.", err);
    }
  }
  syncing = false;
}

function exportResults() {
  return JSON.stringify({ format: EXPORT_FORMAT, results: loadResults() }, null, 2);
}

// Spaja rezultate s drugog uređaja; isti ID se preskače, pa se fajl smije uvesti više puta.
function importResults(text) {
  const data = JSON.parse(text);
  if (data?.format !== EXPORT_FORMAT || !Array.isArray(data.results)) {
    throw new Error("Ovo nije fajl s rezultatima kviza.");
  }
  const seen = new Set(loadResults().map((r) => r.id));
  const added = [];
  data.results.map(normalizeResult).filter(Boolean).forEach((r) => {
    if (seen.has(r.id)) return;
    seen.add(r.id);
    added.push(r);
  });
  persistResults([...loadResults(), ...added]);
  return added.length;
}

// Najbolji rezultat po osobi (ime bez razlike velikih/malih slova), pa po postotku i bodovima.
function bestPerPlayer(results) {
  const best = new Map();
  results.forEach((r) => {
    const key = r.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("bs");
    const cur = best.get(key);
    if (!cur || r.percent > cur.percent || (r.percent === cur.percent && r.score > cur.score)) best.set(key, r);
  });
  return [...best.values()].sort((a, b) => b.percent - a.percent || b.score - a.score || a.name.localeCompare(b.name, "bs"));
}

function isValidQuestion(q) {
  return (
    q && typeof q.q === "string" && Array.isArray(q.a) && q.a.length === 4 &&
    q.a.every((a) => typeof a === "string") && Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4
  );
}

function cachedQuestions() {
  try {
    const list = JSON.parse(localStorage.getItem(QUESTIONS_KEY));
    return Array.isArray(list) ? list.filter(isValidQuestion) : [];
  } catch {
    return [];
  }
}

function cacheQuestions(questions) {
  try {
    localStorage.setItem(QUESTIONS_KEY, JSON.stringify(questions));
  } catch {
    // Bez pohrane kviz offline koristi ugrađena pitanja.
  }
}
