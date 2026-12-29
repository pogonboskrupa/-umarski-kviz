const TIME_PER_QUESTION = 20;
const MAX_QUESTIONS = 20;
const QUESTIONS_TIMEOUT_MS = 6000;
const RETRY_MS = 30000;
const LETTERS = ["A", "B", "C", "D"];
const IS_OFFLINE_FILE = typeof OFFLINE_FILE !== "undefined";
const IS_SERVED = location.protocol.startsWith("http");

const $ = (id) => document.getElementById(id);
const screens = {
  start: $("screen-start"),
  quiz: $("screen-quiz"),
  result: $("screen-result"),
  leaderboard: $("screen-leaderboard"),
};

let activeQuestions = QUESTIONS;
let quiz = null; // { name, category, timed, questions, index, answered, log }
let lastResult = null;
let timerId = null;
let leaderboardReturn = "start";
let stopLeaderboard = null;
let sharedResults = null;

// ---------- Ekrani ----------

function plural(n, one, few, many) {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return one;
  return d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
}

function setStage(title, note, states, total) {
  $("stageTitle").textContent = title;
  $("stageNote").textContent = note;
  $("log").innerHTML = states ? drawRings(states, total) : "";
}

const correctStates = () => quiz.log.map((a) => a.isCorrect);

const stages = {
  start: () => {
    const n = activeQuestions.length;
    const note = `${n} ${plural(n, "pitanje", "pitanja", "pitanja")} iz struke. Svaki tačan odgovor je jedan god.`;
    setStage("Šumarski kviz", note, Array(18).fill(true).fill(false, 11, 12), 18);
  },
  quiz: () => {
    const correct = correctStates().filter(Boolean).length;
    setStage(`Pitanje ${quiz.index + 1} od ${quiz.questions.length}`, `Tačnih: ${correct}`, correctStates(), quiz.questions.length);
  },
  result: () => {
    const { name, score, total, percent } = lastResult;
    setStage(`${score} od ${total} tačno`, `${name}, ${percent}%. ${gradeFor(percent)}`, correctStates(), total);
  },
  leaderboard: () => setStage("Rang lista", "Računa se najbolji rezultat svakog učesnika."),
};

function showScreen(name) {
  Object.entries(screens).forEach(([id, el]) => el.classList.toggle("active", id === name));
  document.body.dataset.screen = name;
  stages[name]();
  window.scrollTo(0, 0);
}

function gradeFor(percent) {
  if (percent >= 90) return "Odlično znanje.";
  if (percent >= 70) return "Vrlo dobro znanje.";
  if (percent >= 50) return "Solidno, uz prostor za napredak.";
  return "Gradivo treba još jednom proći.";
}

// ---------- Početni ekran ----------

const questionsFor = (category) =>
  category === "mix" ? activeQuestions : activeQuestions.filter((q) => q.category === category);

function renderCategories() {
  const checked = document.querySelector('input[name="category"]:checked')?.value ?? "mix";
  const available = CATEGORIES.filter((c) => questionsFor(c.id).length > 0);
  const selected = available.some((c) => c.id === checked) ? checked : "mix";
  $("categoryList").innerHTML = available
    .map((c) => {
      const count = Math.min(MAX_QUESTIONS, questionsFor(c.id).length);
      return `<label class="category"><input type="radio" name="category" value="${escapeHtml(c.id)}" ${c.id === selected ? "checked" : ""} />
        <span>${escapeHtml(c.label)}</span><span class="count" aria-label="${count} pitanja u kvizu">${count}</span></label>`;
    })
    .join("");
}

function renderStatus() {
  const waiting = unsyncedResults().length;
  const queued = waiting ? ` Na slanje ${plural(waiting, "čeka", "čekaju", "čeka")}: ${waiting}.` : "";
  let text;
  if (!FIREBASE_CONFIGURED) text = "Rezultati se čuvaju na ovom uređaju.";
  else if (db && navigator.onLine) text = `Povezano: rezultati idu na zajedničku rang listu.${queued}`;
  else text = `Nema veze s bazom. Kviz radi, a rezultati se šalju kad se veza vrati.${queued}`;
  $("connectionStatus").textContent = text;
}

function useQuestions(questions) {
  activeQuestions = questions;
  renderCategories();
  if (document.body.dataset.screen === "start") stages.start();
}

const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("Isteklo vrijeme čekanja.")), ms))]);

async function loadQuestionPool() {
  try {
    const snapshot = await withTimeout(db.collection("questions").where("active", "==", true).get(), QUESTIONS_TIMEOUT_MS);
    const questions = snapshot.docs.map((doc) => doc.data()).filter(isValidQuestion);
    if (questions.length === 0) return;
    cacheQuestions(questions);
    useQuestions(questions);
  } catch (err) {
    console.error("Pitanja iz baze nisu učitana, koriste se posljednja poznata.", err);
  }
}

async function connect() {
  if (await connectFirebase()) {
    await loadQuestionPool();
    syncAndRefresh();
  }
  renderStatus();
}

async function syncAndRefresh() {
  await syncResults();
  renderStatus();
  if (document.body.dataset.screen === "result") renderSaveNote();
  if (document.body.dataset.screen === "leaderboard") renderLeaderboard();
}

// ---------- Tok kviza ----------

function shuffle(array) {
  const arr = array.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuestions(category) {
  return shuffle(questionsFor(category))
    .slice(0, MAX_QUESTIONS)
    .map((q) => {
      const order = shuffle([0, 1, 2, 3]);
      return { q: q.q, a: order.map((i) => q.a[i]), correct: order.indexOf(q.correct) };
    });
}

function startQuiz(name, category, timed) {
  quiz = { name, category, timed, questions: buildQuestions(category), index: 0, answered: false, log: [] };
  $("categoryName").textContent = categoryLabel(category);
  showScreen("quiz");
  renderQuestion();
}

function submitStart(event) {
  event.preventDefault();
  const input = $("playerName");
  const name = input.value.trim();
  $("nameError").hidden = Boolean(name);
  input.setAttribute("aria-invalid", String(!name));
  if (!name) {
    input.focus();
    return;
  }
  startQuiz(name, document.querySelector('input[name="category"]:checked').value, $("timerToggle").checked);
}

function renderQuestion() {
  const question = quiz.questions[quiz.index];
  quiz.answered = false;
  stages.quiz();
  $("questionText").textContent = question.q;
  $("answers").innerHTML = question.a
    .map((text, i) => `<button class="answer" type="button" data-index="${i}"><span class="letter">${LETTERS[i]}</span><span>${escapeHtml(text)}</span><span class="mark"></span></button>`)
    .join("");
  $("feedback").textContent = "";
  $("nextBtn").disabled = true;
  $("nextBtn").textContent = quiz.index === quiz.questions.length - 1 ? "Prikaži rezultat" : "Sljedeće pitanje";
  $("questionText").focus({ preventScroll: true });
  window.scrollTo(0, 0);
  startTimer();
}

// Računa se prema satu, jer browser usporava intervale kad je kartica u pozadini.
function startTimer() {
  clearInterval(timerId);
  $("timer").hidden = !quiz.timed;
  if (!quiz.timed) return;
  const deadline = Date.now() + TIME_PER_QUESTION * 1000;
  const tick = () => {
    const left = Math.max(0, (deadline - Date.now()) / 1000);
    $("timerText").textContent = Math.ceil(left);
    $("timerFill").style.transform = `scaleX(${left / TIME_PER_QUESTION})`;
    $("timer").classList.toggle("low", left <= 5);
    if (left === 0) answer(null);
  };
  timerId = setInterval(tick, 100);
  tick();
}

function answer(index) {
  if (quiz.answered) return;
  quiz.answered = true;
  clearInterval(timerId);
  const question = quiz.questions[quiz.index];
  const isCorrect = index === question.correct;

  [...$("answers").children].forEach((button, i) => {
    button.disabled = true;
    if (i !== question.correct && i !== index) return;
    button.classList.add(i === question.correct ? "correct" : "wrong");
    button.querySelector(".mark").textContent = i === question.correct ? "Tačno" : "Netačno";
  });

  quiz.log.push({
    question: question.q,
    chosen: index === null ? null : question.a[index],
    correctAnswer: question.a[question.correct],
    isCorrect,
  });
  stages.quiz();
  if (index === null) $("feedback").textContent = "Vrijeme je isteklo.";
  else $("feedback").textContent = isCorrect ? "Tačan odgovor." : "Netačan odgovor.";
  $("nextBtn").disabled = false;
  $("nextBtn").focus();
}

function next() {
  if (!quiz.answered) return;
  if (quiz.index === quiz.questions.length - 1) {
    finishQuiz();
    return;
  }
  quiz.index += 1;
  renderQuestion();
}

function quitQuiz() {
  if (!confirm("Prekinuti kviz? Dosadašnji odgovori se neće sačuvati.")) return;
  clearInterval(timerId);
  quiz = null;
  showScreen("start");
}

// ---------- Rezultat ----------

function finishQuiz() {
  const score = correctStates().filter(Boolean).length;
  const total = quiz.questions.length;
  const { entry, saved } = addResult({
    name: quiz.name,
    category: quiz.category,
    score,
    total,
    percent: Math.round((score / total) * 100),
  });
  lastResult = { ...entry, saved };
  renderReview();
  showScreen("result");
  renderSaveNote();
  syncAndRefresh();
}

function renderSaveNote() {
  const synced = loadResults().find((r) => r.id === lastResult.id)?.synced;
  let text = "Rezultat je sačuvan na ovom uređaju.";
  if (synced) text = "Rezultat je poslan na zajedničku rang listu.";
  else if (!lastResult.saved) text = "Browser ne dozvoljava pohranu. Ne zatvarajte stranicu dok organizator ne zapiše rezultat.";
  else if (FIREBASE_CONFIGURED) text = "Rezultat je sačuvan na ovom uređaju i bit će poslan kad bude veze.";
  $("saveNote").textContent = text;
}

function renderReview() {
  $("reviewList").innerHTML = quiz.log
    .map(({ question, chosen, correctAnswer, isCorrect }) => {
      const given = chosen === null ? "Bez odgovora, vrijeme je isteklo." : `${isCorrect ? "Tačno" : "Vaš odgovor"}: ${chosen}`;
      return `<li><p class="q">${escapeHtml(question)}</p>
        <p class="${isCorrect ? "ok" : "bad"}">${escapeHtml(given)}</p>
        ${isCorrect ? "" : `<p class="ok">Tačan odgovor: ${escapeHtml(correctAnswer)}</p>`}</li>`;
    })
    .join("");
}

async function shareResult() {
  const { name, score, total, percent } = lastResult;
  const text = `Šumarski kviz, ${name}: ${score}/${total} (${percent}%)`;
  try {
    await navigator.clipboard.writeText(text);
    $("shareBtn").textContent = "Kopirano";
    setTimeout(() => ($("shareBtn").textContent = "Kopiraj rezultat"), 1800);
  } catch {
    prompt("Kopirajte rezultat:", text);
  }
}

function nextPlayer() {
  $("playerName").value = "";
  showScreen("start");
  $("playerName").focus();
}

// ---------- Rang lista ----------

function fromFirestore(doc) {
  const data = doc.data();
  const finishedAt = data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : null;
  return normalizeResult({ ...data, id: doc.id, finishedAt, synced: true });
}

// Zajednička lista uključuje i rezultate s ovog uređaja koji još čekaju slanje.
function visibleResults() {
  return sharedResults ? [...sharedResults, ...unsyncedResults()] : loadResults();
}

function renderLeaderboard() {
  $("leaderboardSource").textContent = sharedResults
    ? "Rezultati sa svih uređaja, osvježava se uživo."
    : "Rezultati sačuvani na ovom uređaju.";
  const ranked = bestPerPlayer(visibleResults());
  if (ranked.length === 0) {
    $("leaderboardList").innerHTML = '<li class="empty">Još nema rezultata. Prvi se pojavi čim neko završi kviz.</li>';
    return;
  }
  // Isti rezultat dijeli isto mjesto.
  const sameScore = (a, b) => a.percent === b.percent && a.score === b.score;
  const rankOf = (entry) => ranked.findIndex((r) => sameScore(r, entry)) + 1;
  $("leaderboardList").innerHTML = ranked
    .map((entry) => {
      const rank = rankOf(entry);
      const meta = [categoryLabel(entry.category), formatDate(entry.finishedAt)].filter(Boolean).join(", ");
      return `<li class="${rank <= 3 ? "top" : ""}"><span class="rank">${rank}.</span>
        <div><div class="name">${escapeHtml(entry.name)}</div><div class="meta">${escapeHtml(meta)}</div></div>
        <div class="result"><div class="percent">${entry.percent}%</div><div class="meta">${entry.score} od ${entry.total}</div></div></li>`;
    })
    .join("");
}

function watchShared() {
  if (!db || stopLeaderboard) return;
  stopLeaderboard = db
    .collection("results")
    .orderBy("percent", "desc")
    .limit(500)
    .onSnapshot(
      (snapshot) => {
        // Prazan odgovor iz keša znači "nema veze", a ne "nema rezultata".
        if (snapshot.metadata.fromCache && snapshot.empty) return;
        sharedResults = snapshot.docs.map(fromFirestore).filter(Boolean);
        renderLeaderboard();
      },
      (err) => {
        console.error("Zajednička rang lista nije dostupna.", err);
        stopLeaderboard = null;
        sharedResults = null;
        renderLeaderboard();
      }
    );
}

function openLeaderboard(from) {
  leaderboardReturn = from;
  $("organizerMessage").textContent = "";
  showScreen("leaderboard");
  renderLeaderboard();
  watchShared();
}

function closeLeaderboard() {
  if (stopLeaderboard) stopLeaderboard();
  stopLeaderboard = null;
  sharedResults = null;
  showScreen(leaderboardReturn);
}

// ---------- Alati za organizatora ----------

function fileStamp() {
  return formatDate(new Date()).replace(/\D+/g, "-");
}

async function importFiles(event) {
  const files = [...event.target.files];
  event.target.value = "";
  const failed = [];
  let added = 0;
  for (const file of files) {
    try {
      added += importResults(await file.text());
    } catch (err) {
      console.error(file.name, err);
      failed.push(file.name);
    }
  }
  $("organizerMessage").textContent =
    `Dodano novih rezultata: ${added}.` + (failed.length ? ` Nisu ispravni fajlovi: ${failed.join(", ")}.` : "");
  renderLeaderboard();
  syncAndRefresh();
}

function clearDevice() {
  const waiting = FIREBASE_CONFIGURED ? unsyncedResults().length : 0;
  const warning = waiting ? ` Od toga nije poslano u bazu: ${waiting}.` : "";
  if (!confirm(`Obrisati rezultate s ovog uređaja (${loadResults().length})?${warning}`)) return;
  clearResults();
  renderLeaderboard();
  renderStatus();
}

async function downloadOffline() {
  const button = $("downloadOfflineBtn");
  button.disabled = true;
  button.textContent = "Pripremam fajl...";
  try {
    downloadFile("sumarski-kviz-offline.html", await buildOfflineHtml(activeQuestions), "text/html;charset=utf-8");
    button.textContent = "Preuzmi offline verziju";
  } catch (err) {
    console.error(err);
    button.textContent = "Preuzimanje nije uspjelo, pokušajte ponovo";
  }
  button.disabled = false;
}

// ---------- Događaji ----------

$("startForm").addEventListener("submit", submitStart);
$("leaderboardBtn").addEventListener("click", () => openLeaderboard("start"));
$("answers").addEventListener("click", (e) => {
  const button = e.target.closest(".answer");
  if (button && !button.disabled) answer(Number(button.dataset.index));
});
$("nextBtn").addEventListener("click", next);
$("quitBtn").addEventListener("click", quitQuiz);
$("nextPlayerBtn").addEventListener("click", nextPlayer);
$("retryBtn").addEventListener("click", () => startQuiz(quiz.name, quiz.category, quiz.timed));
$("shareBtn").addEventListener("click", shareResult);
$("resultLeaderboardBtn").addEventListener("click", () => openLeaderboard("result"));
$("backBtn").addEventListener("click", closeLeaderboard);
$("exportBtn").addEventListener("click", () => downloadFile(`kviz-rezultati-${fileStamp()}.json`, exportResults(), "application/json"));
$("csvBtn").addEventListener("click", () => downloadFile(`kviz-rezultati-${fileStamp()}.csv`, resultsToCsv(visibleResults()), "text/csv;charset=utf-8"));
$("importBtn").addEventListener("click", () => $("importInput").click());
$("importInput").addEventListener("change", importFiles);
$("clearBtn").addEventListener("click", clearDevice);

document.addEventListener("keydown", (e) => {
  if (document.body.dataset.screen !== "quiz" || quiz.answered || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.toUpperCase();
  const index = LETTERS.includes(key) ? LETTERS.indexOf(key) : ["1", "2", "3", "4"].indexOf(key);
  if (index >= 0) answer(index);
});

window.addEventListener("beforeunload", (e) => {
  if (document.body.dataset.screen === "quiz") e.preventDefault();
});
window.addEventListener("online", connect);
window.addEventListener("offline", renderStatus);
if (FIREBASE_CONFIGURED) {
  setInterval(() => {
    if (!db) connect();
    else if (unsyncedResults().length > 0) syncAndRefresh();
  }, RETRY_MS);
}

// ---------- Pokretanje ----------

const cached = IS_OFFLINE_FILE || !FIREBASE_CONFIGURED ? [] : cachedQuestions();
if (cached.length > 0) activeQuestions = cached;
renderCategories();
showScreen("start");
renderStatus();
connect();

if (!IS_OFFLINE_FILE && IS_SERVED) {
  $("downloadOfflineBtn").hidden = false;
  $("downloadOfflineBtn").addEventListener("click", downloadOffline);
  navigator.serviceWorker?.register("sw.js").catch((err) => console.error("Offline rad nije uključen.", err));
}
