/* AWS Cloud Practitioner Practice Quiz
   Loads questions.json, manages quiz state, scoring, and review. */

(() => {
  "use strict";

  // ---------- State ----------
  const state = {
    allQuestions: [],
    quiz: [],            // active question list for this run
    current: 0,
    score: 0,
    mode: "practice",    // "practice" | "exam"
    shuffleOptions: true,
    answers: [],         // { qid, selected: [letters], correct: [letters], isCorrect }
    answered: false      // for current question (practice mode)
  };

  // ---------- Element refs ----------
  const el = {
    startScreen: document.getElementById("start-screen"),
    quizScreen: document.getElementById("quiz-screen"),
    resultsScreen: document.getElementById("results-screen"),

    modeSelect: document.getElementById("mode-select"),
    countSelect: document.getElementById("count-select"),
    shuffleCheckbox: document.getElementById("shuffle-checkbox"),
    shuffleOptionsCheckbox: document.getElementById("shuffle-options-checkbox"),
    startBtn: document.getElementById("start-btn"),

    headerStats: document.getElementById("header-stats"),
    statScore: document.getElementById("stat-score").querySelector("strong"),
    statProgress: document.getElementById("stat-progress").querySelector("strong"),

    progressFill: document.getElementById("progress-fill"),
    questionCounter: document.getElementById("question-counter"),
    multiHint: document.getElementById("multi-hint"),
    questionText: document.getElementById("question-text"),
    optionsList: document.getElementById("options-list"),

    explanationBox: document.getElementById("explanation-box"),
    explanationText: document.getElementById("explanation-text"),
    correctAnswerText: document.getElementById("correct-answer-text"),

    submitBtn: document.getElementById("submit-btn"),
    explainBtn: document.getElementById("explain-btn"),
    nextBtn: document.getElementById("next-btn"),
    quitBtn: document.getElementById("quit-btn"),

    resultPercent: document.getElementById("result-percent"),
    resultDetail: document.getElementById("result-detail"),
    resultMessage: document.getElementById("result-message"),
    reviewList: document.getElementById("review-list"),
    retryBtn: document.getElementById("retry-btn"),
    retryWrongBtn: document.getElementById("retry-wrong-btn"),
  };

  // ---------- Utilities ----------
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const showScreen = (which) => {
    el.startScreen.hidden = which !== "start";
    el.quizScreen.hidden = which !== "quiz";
    el.resultsScreen.hidden = which !== "results";
    el.headerStats.hidden = which === "start";
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const arraysEqual = (a, b) => {
    if (a.length !== b.length) return false;
    const sa = [...a].sort();
    const sb = [...b].sort();
    return sa.every((v, i) => v === sb[i]);
  };

  // ---------- Loading data ----------
  async function loadQuestions() {
    try {
      const res = await fetch("questions.json", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      state.allQuestions = data;
    } catch (err) {
      console.error("Failed to load questions:", err);
      el.startScreen.innerHTML =
        `<h2>Couldn't load questions</h2>
         <p>Open this page through a web server (or GitHub Pages). Opening
         <code>index.html</code> directly with <code>file://</code> blocks
         <code>fetch()</code> in most browsers.</p>
         <p>For local testing run: <code>python -m http.server</code> inside the
         <code>aws-quiz-4</code> folder and visit
         <code>http://localhost:8000</code>.</p>`;
    }
  }

  // ---------- Start ----------
  function startQuiz() {
    const count = el.countSelect.value;
    const doShuffle = el.shuffleCheckbox.checked;
    state.shuffleOptions = el.shuffleOptionsCheckbox.checked;
    state.mode = el.modeSelect.value;

    let pool = state.allQuestions.slice();
    if (doShuffle) pool = shuffle(pool);
    if (count !== "all") pool = pool.slice(0, parseInt(count, 10));

    state.quiz = pool;
    state.current = 0;
    state.score = 0;
    state.answers = [];

    showScreen("quiz");
    renderQuestion();
  }

  // ---------- Render question ----------
  function renderQuestion() {
    const q = state.quiz[state.current];
    state.answered = false;

    const total = state.quiz.length;
    const pos = state.current + 1;
    el.questionCounter.textContent = `Question ${pos} / ${total}`;
    el.statProgress.textContent = `${pos} / ${total}`;
    el.statScore.textContent = String(state.score);
    el.progressFill.style.width = ((pos - 1) / total * 100) + "%";

    el.questionText.textContent = q.question;

    const isMulti = q.correctAnswer.length > 1;
    el.multiHint.hidden = !isMulti;

    el.optionsList.innerHTML = "";
    let letters = Object.keys(q.options);
    if (state.shuffleOptions) letters = shuffle(letters);

    letters.forEach((letter) => {
      const li = document.createElement("li");
      li.className = "option";
      li.dataset.letter = letter;
      li.tabIndex = 0;

      const input = document.createElement("input");
      input.type = isMulti ? "checkbox" : "radio";
      input.name = "answer";
      input.value = letter;

      const letterSpan = document.createElement("span");
      letterSpan.className = "option-letter";
      letterSpan.textContent = letter;

      const textSpan = document.createElement("span");
      textSpan.className = "option-text";
      textSpan.textContent = q.options[letter];

      li.append(input, letterSpan, textSpan);

      li.addEventListener("click", (e) => {
        if (state.answered) return;
        if (e.target !== input) {
          input.checked = isMulti ? !input.checked : true;
        }
        if (!isMulti) {
          el.optionsList
            .querySelectorAll(".option")
            .forEach((o) => o.classList.remove("selected"));
        }
        li.classList.toggle("selected", input.checked);
        if (!isMulti) {
          el.optionsList.querySelectorAll(".option").forEach((o) => {
            if (o !== li) o.classList.remove("selected");
          });
        }
        updateSubmitState();
      });

      li.addEventListener("keydown", (e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          li.click();
        }
      });

      el.optionsList.appendChild(li);
    });

    el.explanationBox.hidden = true;
    el.submitBtn.hidden = false;
    el.submitBtn.disabled = true;
    el.explainBtn.hidden = true;
    el.nextBtn.hidden = true;
  }

  function updateSubmitState() {
    const anySelected = !!el.optionsList.querySelector("input:checked");
    el.submitBtn.disabled = !anySelected;
  }

  // ---------- Submit / grade ----------
  function submitAnswer() {
    if (state.answered) return;
    const q = state.quiz[state.current];

    const selected = Array.from(
      el.optionsList.querySelectorAll("input:checked")
    ).map((i) => i.value);

    const isCorrect = arraysEqual(selected, q.correctAnswer);
    if (isCorrect) state.score += 1;

    state.answers.push({
      qid: q.id,
      question: q.question,
      options: q.options,
      selected,
      correct: q.correctAnswer,
      explanation: q.explanation,
      isCorrect
    });

    state.answered = true;
    el.statScore.textContent = String(state.score);

    if (state.mode === "practice") {
      revealAnswerInUI(q, selected);
      showExplanation(q);
    }

    el.submitBtn.hidden = true;
    el.nextBtn.hidden = false;
    el.nextBtn.textContent =
      state.current === state.quiz.length - 1 ? "See results" : "Next";
  }

  function revealAnswerInUI(q, selected) {
    el.optionsList.querySelectorAll(".option").forEach((li) => {
      const letter = li.dataset.letter;
      const input = li.querySelector("input");
      input.disabled = true;
      li.classList.add("disabled");
      li.classList.remove("selected");

      const isCorrect = q.correctAnswer.includes(letter);
      const wasSelected = selected.includes(letter);

      if (isCorrect) li.classList.add("correct");
      else if (wasSelected) li.classList.add("incorrect");
    });
  }

  function showExplanation(q) {
    el.explanationText.textContent = q.explanation;
    el.correctAnswerText.textContent = q.correctAnswer.join(", ");
    el.explanationBox.hidden = false;
  }

  // ---------- Next ----------
  function nextQuestion() {
    if (state.current < state.quiz.length - 1) {
      state.current += 1;
      renderQuestion();
    } else {
      showResults();
    }
  }

  // ---------- Results ----------
  function showResults() {
    const total = state.quiz.length;
    const correct = state.score;
    const percent = Math.round((correct / total) * 100);

    el.resultPercent.textContent = percent + "%";
    el.resultDetail.textContent = `${correct} / ${total} correct`;
    el.resultMessage.textContent = messageFor(percent);
    el.progressFill.style.width = "100%";

    el.reviewList.innerHTML = "";
    state.answers.forEach((a, idx) => {
      const li = document.createElement("li");
      li.className = "review-item " + (a.isCorrect ? "right" : "wrong");

      const selectedReadable = a.selected.length
        ? a.selected.map((l) => `${l}. ${a.options[l]}`).join(" | ")
        : "(no answer)";
      const correctReadable = a.correct
        .map((l) => `${l}. ${a.options[l]}`)
        .join(" | ");

      li.innerHTML = `
        <div class="review-q">${idx + 1}. ${escapeHtml(a.question)}</div>
        <div class="review-meta">
          Your answer:
          <span class="${a.isCorrect ? "ok" : "bad"}">${escapeHtml(selectedReadable)}</span>
        </div>
        <div class="review-meta">
          Correct answer:
          <span class="ok">${escapeHtml(correctReadable)}</span>
        </div>
        <div class="review-expl">${escapeHtml(a.explanation)}</div>
      `;
      el.reviewList.appendChild(li);
    });

    const wrong = state.answers.filter((a) => !a.isCorrect);
    el.retryWrongBtn.hidden = wrong.length === 0;

    showScreen("results");
  }

  function messageFor(pct) {
    if (pct >= 90) return "Outstanding! You're ready for exam day.";
    if (pct >= 75) return "Great work — keep practicing the missed topics.";
    if (pct >= 60) return "Solid progress. Review the explanations and try again.";
    if (pct >= 40) return "Getting there. Focus on the topics you missed.";
    return "Keep going — review the AWS Cloud Practitioner essentials and retry.";
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll("\"", "&quot;")
      .replaceAll("'", "&#039;");
  }

  // ---------- Retry ----------
  function retry() {
    showScreen("start");
  }

  function retryWrong() {
    const wrongIds = new Set(
      state.answers.filter((a) => !a.isCorrect).map((a) => a.qid)
    );
    const pool = state.allQuestions.filter((q) => wrongIds.has(q.id));
    state.quiz = shuffle(pool);
    state.current = 0;
    state.score = 0;
    state.answers = [];
    showScreen("quiz");
    renderQuestion();
  }

  function quitToStart() {
    if (state.answered || state.answers.length > 0) {
      if (!confirm("Quit this quiz? Progress will be lost.")) return;
    }
    showScreen("start");
  }

  // ---------- Init ----------
  function init() {
    el.startBtn.addEventListener("click", startQuiz);
    el.submitBtn.addEventListener("click", submitAnswer);
    el.nextBtn.addEventListener("click", () => {
      if (state.mode === "exam") {
        nextQuestion();
      } else {
        nextQuestion();
      }
    });
    el.explainBtn.addEventListener("click", () => {
      const q = state.quiz[state.current];
      showExplanation(q);
    });
    el.quitBtn.addEventListener("click", quitToStart);
    el.retryBtn.addEventListener("click", retry);
    el.retryWrongBtn.addEventListener("click", retryWrong);

    document.addEventListener("keydown", (e) => {
      if (el.quizScreen.hidden) return;
      if (e.key === "Enter") {
        if (!el.submitBtn.hidden && !el.submitBtn.disabled) {
          el.submitBtn.click();
        } else if (!el.nextBtn.hidden) {
          el.nextBtn.click();
        }
      }
    });

    loadQuestions();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
