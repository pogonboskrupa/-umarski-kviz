const LEADERBOARD_KEY = "sumarski-kviz-rezultati";
const TIME_PER_QUESTION = 20;
const MAX_QUESTIONS = 20;

const firebaseBanner = document.getElementById("firebaseBanner");
let ACTIVE_QUESTIONS = QUESTIONS;

async function loadQuestionPool() {
  if (!db) {
    firebaseBanner.hidden = false;
    return;
  }
  try {
    const snapshot = await db.collection("questions").where("active", "==", true).get();
    if (!snapshot.empty) {
      ACTIVE_QUESTIONS = snapshot.docs.map((doc) => doc.data());
    }
  } catch (err) {
    console.error("Neuspjelo učitavanje pitanja iz baze, koriste se ugrađena pitanja.", err);
  }
}

function saveResultToFirestore(correctCount, total, percent) {
  if (!db) return;
  db.collection("results")
    .add({
      name: playerName,
      category: selectedCategory,
      categoryLabel: categoryLabel(selectedCategory),
      score: correctCount,
      total,
      percent,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    })
    .catch((err) => console.error("Neuspjelo slanje rezultata u bazu.", err));
}

let leaderboardUnsubscribe = null;

// Najbolji rezultat po osobi (ime bez razlike velikih/malih slova), rangirano po % pa poenima.
function bestPerPlayer(entries) {
  const best = new Map();
  entries.forEach((e) => {
    const key = String(e.name).trim().toLowerCase();
    const cur = best.get(key);
    if (!cur || e.percent > cur.percent || (e.percent === cur.percent && e.score > cur.score)) {
      best.set(key, e);
    }
  });
  return [...best.values()].sort((a, b) => b.percent - a.percent || b.score - a.score);
}

function fromFirestoreDoc(doc) {
  const d = doc.data();
  const date = d.createdAt && d.createdAt.toDate ? d.createdAt.toDate().toLocaleString("bs-BA") : "";
  return { name: d.name, score: d.score, total: d.total, percent: d.percent, category: d.categoryLabel || "", date };
}

function watchSharedLeaderboard() {
  stopWatchingLeaderboard();
  leaderboardList.innerHTML = '<p class="leaderboard-empty">Učitavanje...</p>';
  leaderboardUnsubscribe = db
    .collection("results")
    .orderBy("percent", "desc")
    .limit(500)
    .onSnapshot(
      (snapshot) => renderLeaderboard(bestPerPlayer(snapshot.docs.map(fromFirestoreDoc))),
      (err) => {
        console.error("Neuspjelo učitavanje rang liste.", err);
        renderLeaderboard(bestPerPlayer(loadLeaderboard()));
      }
    );
}

function stopWatchingLeaderboard() {
  if (leaderboardUnsubscribe) leaderboardUnsubscribe();
  leaderboardUnsubscribe = null;
}

const screens = {
  start: document.getElementById("screen-start"),
  quiz: document.getElementById("screen-quiz"),
  result: document.getElementById("screen-result"),
  leaderboard: document.getElementById("screen-leaderboard"),
};

const playerNameInput = document.getElementById("playerName");
const categoryGrid = document.getElementById("categoryGrid");
const categoryBadge = document.getElementById("categoryBadge");
const timerToggle = document.getElementById("timerToggle");
const startBtn = document.getElementById("startBtn");
const leaderboardBtn = document.getElementById("leaderboardBtn");
const nextBtn = document.getElementById("nextBtn");
const restartBtn = document.getElementById("restartBtn");
const shareBtn = document.getElementById("shareBtn");
const resultLeaderboardBtn = document.getElementById("resultLeaderboardBtn");
const progressText = document.getElementById("progressText");
const progressFill = document.getElementById("progressFill");
const timerWrap = document.getElementById("timerWrap");
const timerFill = document.getElementById("timerFill");
const timerText = document.getElementById("timerText");
const questionText = document.getElementById("questionText");
const answersEl = document.getElementById("answers");
const resultName = document.getElementById("resultName");
const resultScore = document.getElementById("resultScore");
const resultGrade = document.getElementById("resultGrade");
const reviewList = document.getElementById("reviewList");
const leaderboardList = document.getElementById("leaderboardList");
const clearLeaderboardBtn = document.getElementById("clearLeaderboardBtn");
const backFromLeaderboardBtn = document.getElementById("backFromLeaderboardBtn");

let quizQuestions = [];
let currentIndex = 0;
let selectedAnswer = null;
let answersLog = [];
let playerName = "";
let timerOn = true;
let timerInterval = null;
let timeLeft = TIME_PER_QUESTION;
let selectedCategory = "mix";
let leaderboardReturnScreen = "start";

function renderCategoryGrid() {
  categoryGrid.innerHTML = "";
  CATEGORIES.forEach((cat) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "category-option" + (cat.id === selectedCategory ? " selected" : "");
    btn.innerHTML = `<span class="cat-icon">${cat.icon}</span><span>${cat.label}</span>`;
    btn.addEventListener("click", () => {
      selectedCategory = cat.id;
      renderCategoryGrid();
    });
    categoryGrid.appendChild(btn);
  });
}

function shuffle(array) {
  const arr = array.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuizQuestions(categoryId) {
  const pool = categoryId === "mix" ? ACTIVE_QUESTIONS : ACTIVE_QUESTIONS.filter((q) => q.category === categoryId);
  return shuffle(pool)
    .slice(0, MAX_QUESTIONS)
    .map((q) => {
      const correctText = q.a[q.correct];
      const shuffledAnswers = shuffle(q.a);
      return {
        q: q.q,
        a: shuffledAnswers,
        correct: shuffledAnswers.indexOf(correctText),
      };
    });
}

function categoryLabel(id) {
  const cat = CATEGORIES.find((c) => c.id === id);
  return cat ? `${cat.icon} ${cat.label}` : "";
}

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
}

function startQuiz() {
  const name = playerNameInput.value.trim();
  if (!name) {
    playerNameInput.focus();
    playerNameInput.style.borderColor = "#d64545";
    return;
  }
  playerName = name;
  timerOn = timerToggle.checked;
  quizQuestions = buildQuizQuestions(selectedCategory);
  categoryBadge.textContent = categoryLabel(selectedCategory);
  currentIndex = 0;
  answersLog = [];
  showScreen("quiz");
  renderQuestion();
}

function renderQuestion() {
  const question = quizQuestions[currentIndex];
  selectedAnswer = null;
  nextBtn.disabled = true;
  nextBtn.textContent = currentIndex === quizQuestions.length - 1 ? "Prikaži rezultat" : "Sljedeće pitanje";

  progressText.textContent = `Pitanje ${currentIndex + 1} / ${quizQuestions.length}`;
  progressFill.style.width = `${(currentIndex / quizQuestions.length) * 100}%`;

  questionText.textContent = question.q;
  answersEl.innerHTML = "";

  question.a.forEach((answerText, idx) => {
    const btn = document.createElement("button");
    btn.className = "answer-btn";
    btn.textContent = answerText;
    btn.addEventListener("click", () => selectAnswer(idx));
    answersEl.appendChild(btn);
  });

  startTimer();
}

function startTimer() {
  clearInterval(timerInterval);
  if (!timerOn) {
    timerWrap.classList.remove("active");
    return;
  }
  timerWrap.classList.add("active");
  timeLeft = TIME_PER_QUESTION;
  updateTimerUI();
  timerInterval = setInterval(() => {
    timeLeft--;
    updateTimerUI();
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      timeUp();
    }
  }, 1000);
}

function updateTimerUI() {
  timerText.textContent = timeLeft;
  const percent = (timeLeft / TIME_PER_QUESTION) * 100;
  timerFill.style.width = `${percent}%`;
  timerFill.classList.toggle("warn", percent <= 50 && percent > 20);
  timerFill.classList.toggle("danger", percent <= 20);
}

function timeUp() {
  if (selectedAnswer !== null) return;
  selectAnswer(null);
}

function selectAnswer(idx) {
  if (selectedAnswer !== null) return;
  selectedAnswer = idx === null ? -1 : idx;
  clearInterval(timerInterval);

  const question = quizQuestions[currentIndex];
  const buttons = Array.from(answersEl.children);
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (i === question.correct) b.classList.add("correct");
    else if (i === idx) b.classList.add("wrong");
  });

  answersLog.push({
    question: question.q,
    chosen: idx === null ? "(nema odgovora — isteklo vrijeme)" : question.a[idx],
    correctAnswer: question.a[question.correct],
    isCorrect: idx === question.correct,
  });

  nextBtn.disabled = false;
}

function nextQuestion() {
  if (currentIndex < quizQuestions.length - 1) {
    currentIndex++;
    renderQuestion();
  } else {
    clearInterval(timerInterval);
    showResult();
  }
}

function showResult() {
  progressFill.style.width = "100%";
  const correctCount = answersLog.filter((a) => a.isCorrect).length;
  const total = quizQuestions.length;
  const percent = Math.round((correctCount / total) * 100);

  resultName.textContent = playerName;
  resultScore.textContent = `${correctCount} / ${total} (${percent}%)`;
  resultGrade.textContent = gradeFor(percent);

  reviewList.innerHTML = "";
  answersLog.forEach((entry, idx) => {
    const item = document.createElement("div");
    item.className = `review-item ${entry.isCorrect ? "ok" : "bad"}`;
    item.innerHTML = `
      <div class="review-q">${idx + 1}. ${escapeHtml(entry.question)}</div>
      <div class="review-a">Vaš odgovor: ${escapeHtml(entry.chosen)}</div>
      ${entry.isCorrect ? "" : `<div class="review-a correct-answer">Tačan odgovor: ${escapeHtml(entry.correctAnswer)}</div>`}
    `;
    reviewList.appendChild(item);
  });

  saveToLeaderboard(correctCount, total, percent);
  saveResultToFirestore(correctCount, total, percent);
  showScreen("result");
}

function gradeFor(percent) {
  if (percent >= 90) return "🏆 Odličan poznavalac šuma!";
  if (percent >= 70) return "🌲 Vrlo dobro znanje!";
  if (percent >= 50) return "🌿 Solidno, ima prostora za napredak.";
  return "🍂 Vrijeme za malo dodatnog učenja o šumarstvu.";
}

function loadLeaderboard() {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveToLeaderboard(correctCount, total, percent) {
  try {
    const entries = loadLeaderboard();
    entries.push({
      name: playerName,
      score: correctCount,
      total,
      percent,
      category: categoryLabel(selectedCategory),
      date: new Date().toLocaleString("bs-BA"),
    });
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries));
  } catch {
    // localStorage nedostupan (privatni mod i sl.) — nastavi bez pohrane
  }
}

const MEDALS = ["🥇", "🥈", "🥉"];

function renderLeaderboard(entries) {
  leaderboardList.innerHTML = "";

  if (entries.length === 0) {
    leaderboardList.innerHTML = '<p class="leaderboard-empty">Još nema rezultata.</p>';
    return;
  }

  const top3 = entries.slice(0, 3);
  const rest = entries.slice(3);

  const podium = document.createElement("div");
  podium.className = "podium";
  top3.forEach((entry, idx) => {
    const item = document.createElement("div");
    item.className = `podium-item rank-${idx + 1}`;
    item.innerHTML = `
      <div class="podium-medal">${MEDALS[idx]}</div>
      <div class="podium-place">${idx + 1}. mjesto</div>
      <div class="podium-name">${escapeHtml(entry.name)}</div>
      <div class="podium-points">${entry.score}/${entry.total} poena (${entry.percent}%)</div>
      <div class="leaderboard-date">${escapeHtml(entry.category ? entry.category + " · " : "")}${escapeHtml(entry.date)}</div>
    `;
    podium.appendChild(item);
  });
  leaderboardList.appendChild(podium);

  if (rest.length > 0) {
    const table = document.createElement("table");
    table.className = "results-table leaderboard-rest-table";
    table.innerHTML = `
      <thead><tr><th>#</th><th>Ime</th><th>Kategorija</th><th>Poeni</th><th>Datum</th></tr></thead>
      <tbody>
        ${rest
          .map(
            (entry, idx) => `
          <tr>
            <td>${idx + 4}.</td>
            <td>${escapeHtml(entry.name)}</td>
            <td>${escapeHtml(entry.category || "—")}</td>
            <td>${entry.score}/${entry.total} (${entry.percent}%)</td>
            <td>${escapeHtml(entry.date)}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    `;
    leaderboardList.appendChild(table);
  }
}

function openLeaderboard(returnTo) {
  leaderboardReturnScreen = returnTo;
  if (db) watchSharedLeaderboard();
  else renderLeaderboard(bestPerPlayer(loadLeaderboard()));
  showScreen("leaderboard");
}

function closeLeaderboard() {
  stopWatchingLeaderboard();
  showScreen(leaderboardReturnScreen);
}

function clearLeaderboard() {
  if (!confirm("Obrisati sve rezultate sa ovog uređaja?")) return;
  localStorage.removeItem(LEADERBOARD_KEY);
  if (!db) renderLeaderboard([]);
}

function shareResult() {
  const correctCount = answersLog.filter((a) => a.isCorrect).length;
  const total = quizQuestions.length;
  const percent = Math.round((correctCount / total) * 100);
  const text = `Šumarski kviz — ${playerName}: ${correctCount}/${total} (${percent}%)`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      shareBtn.textContent = "✅ Kopirano!";
      setTimeout(() => (shareBtn.textContent = "📋 Kopiraj rezultat"), 1800);
    });
  } else {
    prompt("Kopirajte rezultat:", text);
  }
}

function restartQuiz() {
  playerNameInput.value = "";
  playerNameInput.style.borderColor = "";
  showScreen("start");
  playerNameInput.focus();
}

startBtn.addEventListener("click", startQuiz);
playerNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") startQuiz();
});
nextBtn.addEventListener("click", nextQuestion);
restartBtn.addEventListener("click", restartQuiz);
leaderboardBtn.addEventListener("click", () => openLeaderboard("start"));
resultLeaderboardBtn.addEventListener("click", () => openLeaderboard("result"));
backFromLeaderboardBtn.addEventListener("click", closeLeaderboard);
clearLeaderboardBtn.addEventListener("click", clearLeaderboard);
shareBtn.addEventListener("click", shareResult);

renderCategoryGrid();
if (db) {
  clearLeaderboardBtn.hidden = true;
  leaderboardBtn.textContent = "🏆 Rang lista (svi učesnici)";
}

startBtn.disabled = true;
startBtn.textContent = "Učitavanje pitanja...";
loadQuestionPool().finally(() => {
  startBtn.disabled = false;
  startBtn.textContent = "Započni kviz";
});

document.addEventListener("keydown", (e) => {
  if (!screens.quiz.classList.contains("active")) return;
  if (["1", "2", "3", "4"].includes(e.key)) {
    const idx = Number(e.key) - 1;
    if (idx < answersEl.children.length) selectAnswer(idx);
  } else if (e.key === "Enter" && !nextBtn.disabled) {
    nextQuestion();
  }
});
