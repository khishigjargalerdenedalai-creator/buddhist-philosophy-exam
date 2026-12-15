/*
 * Буддын гүн ухааны шалгалтын бэлтгэл
 * ------------------------------------
 * Материал: js/data.js
 * Явц: хөтчийн localStorage-д хадгалагдана.
 */
(function () {
  "use strict";

  const COURSES = Array.isArray(window.COURSE_DATA) ? window.COURSE_DATA : [];
  const STORAGE_KEY = "buddhist-exam-prep-v1";
  const TABS = [
    { id: "notes", label: "Тэмдэглэл" },
    { id: "cards", label: "Флаш карт" },
    { id: "quiz", label: "Тест" }
  ];
  const OPTION_LETTERS = ["А", "Б", "В", "Г", "Д", "Е", "Ж", "З", "И", "К"];

  const NOTE_EXAMPLE = [
    "{",
    '  id: "sedev-1",',
    '  title: "Сэдвийн нэр",',
    '  summary: "Товч тайлбар",',
    "  notes: [",
    '    "Эхний тэмдэглэл.",',
    '    "**Тодруулсан** текст, *налуу*, `код`.",',
    '    "- Жагсаалтын мөр"',
    "  ],",
    "  flashcards: [",
    '    { front: "Асуулт", back: "Хариулт" }',
    "  ],",
    "  quiz: [",
    "    {",
    '      question: "Асуулт?",',
    '      options: ["А", "Б", "В"],',
    "      answer: 1,",
    '      explanation: "Тайлбар."',
    "    }",
    "  ]",
    "}"
  ].join("\n");

  const mainEl = document.getElementById("main");
  const navEl = document.getElementById("course-nav");

  let progress = loadProgress();
  let deckState = null;
  let quizState = null;

  /* ---------------- Хадгалалт ---------------- */

  function loadProgress() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (error) {
      return {};
    }
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (error) {
      /* Хадгалах боломжгүй орчинд чимээгүй өнгөрнө. */
    }
  }

  function getCourseProgress(courseId) {
    if (!progress[courseId]) {
      progress[courseId] = { seenCards: {}, quizBest: null };
    }
    if (!progress[courseId].seenCards) {
      progress[courseId].seenCards = {};
    }
    return progress[courseId];
  }

  /* ---------------- Туслах функцууд ---------------- */

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatInline(text) {
    return escapeHtml(text)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function badgeFor(course) {
    const badge = course.badge || String(course.title || "").trim().charAt(0);
    return badge ? badge.toUpperCase() : "☸";
  }

  function courseHref(course, tab) {
    return "#/course/" + encodeURIComponent(course.id) + "/" + (tab || "notes");
  }

  function topicKey(topic, index) {
    return topic && topic.id ? topic.id : "topic-" + index;
  }

  function collectCards(course) {
    const cards = [];
    (course.topics || []).forEach(function (topic, topicIndex) {
      if (!topic) return;
      (topic.flashcards || []).forEach(function (card, cardIndex) {
        if (!card) return;
        cards.push({
          id: course.id + ":" + topicKey(topic, topicIndex) + ":card-" + cardIndex,
          topic: topic.title || "Сэдэв",
          front: card.front || "",
          back: card.back || ""
        });
      });
    });
    return cards;
  }

  function collectQuestions(course) {
    const questions = [];
    (course.topics || []).forEach(function (topic, topicIndex) {
      if (!topic) return;
      (topic.quiz || []).forEach(function (item, itemIndex) {
        if (!item || !Array.isArray(item.options) || item.options.length === 0) return;
        let answer = 0;
        if (Number.isInteger(item.answer) && item.answer >= 0 && item.answer < item.options.length) {
          answer = item.answer;
        }
        questions.push({
          id: course.id + ":" + topicKey(topic, topicIndex) + ":quiz-" + itemIndex,
          topic: topic.title || "Сэдэв",
          question: item.question || "",
          options: item.options.slice(),
          answer: answer,
          explanation: item.explanation || ""
        });
      });
    });
    return questions;
  }

  function courseStats(course) {
    const topicCount = (course.topics || []).filter(Boolean).length;
    const cardCount = collectCards(course).length;
    const questionCount = collectQuestions(course).length;
    const saved = progress[course.id];
    const seen = saved && saved.seenCards ? Object.keys(saved.seenCards).length : 0;
    return {
      topicCount: topicCount,
      cardCount: cardCount,
      questionCount: questionCount,
      seenCards: Math.min(seen, cardCount),
      quizBest: saved && saved.quizBest ? saved.quizBest : null
    };
  }

  /* ---------------- Зам (hash routing) ---------------- */

  function parseHash() {
    const parts = window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
    if (parts[0] === "course" && parts[1]) {
      const tab = TABS.some(function (item) { return item.id === parts[2]; }) ? parts[2] : "notes";
      return { view: "course", courseId: decodeURIComponent(parts[1]), tab: tab };
    }
    return { view: "home" };
  }

  function render() {
    const route = parseHash();
    renderNav(route);

    if (route.view === "course") {
      const course = COURSES.find(function (item) { return item.id === route.courseId; });
      if (course) {
        renderCourse(course, route.tab);
        document.title = course.title + " — Буддын гүн ухаан";
        return;
      }
    }

    renderHome();
    document.title = "Буддын гүн ухаан — Шалгалтын бэлтгэл";
  }

  /* ---------------- Цэс ---------------- */

  function renderNav(route) {
    const items = [
      '<a class="nav-item' + (route.view === "home" ? " is-active" : "") + '" href="#/">' +
        '<span class="nav-badge" aria-hidden="true">⌂</span>' +
        '<span class="nav-label">Нүүр</span>' +
      '</a>'
    ];

    COURSES.forEach(function (course) {
      const active = route.view === "course" && route.courseId === course.id;
      items.push(
        '<a class="nav-item' + (active ? " is-active" : "") + '" href="' + courseHref(course) + '"' +
          (active ? ' aria-current="page"' : "") + ">" +
          '<span class="nav-badge" aria-hidden="true">' + escapeHtml(badgeFor(course)) + "</span>" +
          '<span class="nav-label">' + escapeHtml(course.title) + "</span>" +
        "</a>"
      );
    });

    navEl.innerHTML = items.join("");
  }

  /* ---------------- Нүүр ---------------- */

  function renderHome() {
    const courseCards = COURSES.map(courseCardHtml).join("");

    mainEl.innerHTML =
      '<section class="hero">' +
        '<p class="eyebrow">Шалгалтын бэлтгэл</p>' +
        "<h1>Буддын гүн ухааны хичээлүүд</h1>" +
        '<p class="lede">Хичээлээ сонгоод тэмдэглэлээ уншиж, флаш картаар цээжилж, тестээр өөрийгөө шалгаарай.</p>' +
      "</section>" +
      (COURSES.length
        ? '<section class="course-grid">' + courseCards + "</section>"
        : '<div class="empty"><div class="empty-icon" aria-hidden="true">☸</div><h2>Хичээл байхгүй байна</h2><p>js/data.js файлд хичээлээ нэмнэ үү.</p></div>') +
      '<section class="how-to">' +
        "<h2>Хэрхэн бэлдэх вэ</h2>" +
        "<ol>" +
          "<li>Тэмдэглэл хэсгээр хичээлийн материалаа давтана.</li>" +
          "<li>Флаш картаар гол ойлголт, нэр томьёогоо цээжилнэ.</li>" +
          "<li>Тест өгч мэдлэгээ шалгаад, алдсан асуултаа дахин уншина.</li>" +
        "</ol>" +
      "</section>" +
      '<footer class="home-footer">' +
        "<p>Явц таны хөтчид хадгалагдана.</p>" +
        '<button class="link-btn" type="button" data-action="reset-progress">Хадгалсан явцыг цэвэрлэх</button>' +
      "</footer>";
  }

  function courseCardHtml(course) {
    const stats = courseStats(course);
    const hasMaterial = stats.topicCount > 0 || stats.cardCount > 0 || stats.questionCount > 0;
    const meta = hasMaterial
      ? stats.topicCount + " сэдэв · " + stats.cardCount + " карт · " + stats.questionCount + " асуулт"
      : "Материал удахгүй нэмэгдэнэ";
    const percent = stats.cardCount ? Math.round((stats.seenCards / stats.cardCount) * 100) : 0;

    return (
      '<a class="course-card" href="' + courseHref(course) + '">' +
        '<span class="course-card-badge" aria-hidden="true">' + escapeHtml(badgeFor(course)) + "</span>" +
        '<span class="course-card-body">' +
          "<h2>" + escapeHtml(course.title) + "</h2>" +
          '<p class="course-card-desc">' + escapeHtml(course.description || "Тэмдэглэл, флаш карт, тест") + "</p>" +
          '<p class="course-card-meta">' + meta + "</p>" +
          (stats.quizBest
            ? '<p class="course-card-best">Тестийн дээд дүн: ' + stats.quizBest.correct + "/" + stats.quizBest.total + "</p>"
            : "") +
          (stats.cardCount
            ? '<span class="mini-progress" aria-hidden="true"><span style="width:' + percent + '%"></span></span>'
            : "") +
        "</span>" +
        '<span class="course-card-arrow" aria-hidden="true">→</span>' +
      "</a>"
    );
  }

  /* ---------------- Хичээлийн хуудас ---------------- */

  function renderCourse(course, tab) {
    const tabs = TABS.map(function (item) {
      const active = item.id === tab;
      return '<a class="tab' + (active ? " is-active" : "") + '" href="' + courseHref(course, item.id) + '"' +
        (active ? ' aria-current="page"' : "") + ">" + item.label + "</a>";
    }).join("");

    mainEl.innerHTML =
      '<header class="course-head">' +
        '<a class="back-link" href="#/">← Бүх хичээл</a>' +
        '<div class="course-title-row">' +
          '<span class="course-badge" aria-hidden="true">' + escapeHtml(badgeFor(course)) + "</span>" +
          '<div class="course-title-text">' +
            "<h1>" + escapeHtml(course.title) + "</h1>" +
            "<p>" + escapeHtml(course.description || "Хичээлийн материал, тэмдэглэл, тест") + "</p>" +
          "</div>" +
        "</div>" +
        '<nav class="tabs" aria-label="Хичээлийн хэсгүүд">' + tabs + "</nav>" +
      "</header>" +
      '<section class="tab-panel" id="tab-panel"></section>';

    const panel = document.getElementById("tab-panel");
    if (tab === "cards") renderCardsTab(course, panel);
    else if (tab === "quiz") renderQuizTab(course, panel);
    else renderNotesTab(course, panel);
  }

  /* ---------------- Тэмдэглэл ---------------- */

  function renderNotesTab(course, panel) {
    const topics = (course.topics || []).filter(function (topic) {
      return topic && topic.title;
    });

    if (!topics.length) {
      panel.innerHTML = emptyState({
        icon: "✎",
        title: "Тэмдэглэл хараахан ороогүй",
        text: "Энэ хичээлийн тэмдэглэл удахгүй нэмэгдэнэ. js/data.js файлын topics массивт нэмж болно.",
        code: NOTE_EXAMPLE
      });
      return;
    }

    panel.innerHTML =
      '<div class="panel-toolbar">' +
        '<p class="panel-meta">' + topics.length + " сэдэв</p>" +
        '<button class="btn btn-ghost" type="button" data-action="print">Хэвлэх</button>' +
      "</div>" +
      topics.map(function (topic) {
        const hasNotes = topic.notes && topic.notes.length;
        return '<article class="topic-card">' +
          '<header class="topic-head">' +
            "<h2>" + escapeHtml(topic.title || "Сэдэв") + "</h2>" +
            (topic.summary ? "<p>" + escapeHtml(topic.summary) + "</p>" : "") +
          "</header>" +
          (hasNotes
            ? '<div class="notes">' + renderNotes(topic.notes) + "</div>"
            : '<p class="topic-pending">Энэ сэдвийн материал удахгүй нэмэгдэнэ.</p>') +
        "</article>";
      }).join("");
  }

  function renderNotes(notes) {
    const html = [];
    let listItems = [];

    function closeList() {
      if (listItems.length) {
        html.push("<ul>" + listItems.join("") + "</ul>");
        listItems = [];
      }
    }

    notes.forEach(function (note) {
      const line = String(note == null ? "" : note);
      if (/^-\s+/.test(line)) {
        listItems.push("<li>" + formatInline(line.replace(/^-\s+/, "")) + "</li>");
      } else {
        closeList();
        html.push("<p>" + formatInline(line) + "</p>");
      }
    });

    closeList();
    return html.join("");
  }

  function emptyState(options) {
    return '<div class="empty">' +
      '<div class="empty-icon" aria-hidden="true">' + escapeHtml(options.icon || "☸") + "</div>" +
      "<h2>" + escapeHtml(options.title) + "</h2>" +
      "<p>" + escapeHtml(options.text) + "</p>" +
      (options.code
        ? '<details class="empty-details"><summary>Материал хэрхэн нэмэх вэ?</summary>' +
          "<pre><code>" + escapeHtml(options.code) + "</code></pre></details>"
        : "") +
      "</div>";
  }

  /* ---------------- Флаш карт ---------------- */

  function renderCardsTab(course, panel) {
    const cards = collectCards(course);

    if (!cards.length) {
      panel.innerHTML = emptyState({
        icon: "❖",
        title: "Флаш карт байхгүй",
        text: "Энэ хичээлд флаш карт хараахан нэмэгдээгүй байна.",
        code: 'flashcards: [\n  { front: "Асуулт", back: "Хариулт" }\n]'
      });
      return;
    }

    ensureDeck(course, cards);

    panel.innerHTML =
      '<div class="deck">' +
        '<div class="deck-top">' +
          '<span class="chip" id="deck-topic"></span>' +
          '<span class="deck-counter" id="deck-counter"></span>' +
        "</div>" +
        '<button class="flashcard" id="deck-card" type="button" aria-pressed="false">' +
          '<span class="flashcard-label" id="deck-label"></span>' +
          '<span class="flashcard-text" id="deck-text"></span>' +
          '<span class="flashcard-hint" id="deck-hint"></span>' +
        "</button>" +
        '<div class="deck-controls">' +
          '<button class="btn" type="button" data-action="deck-prev">← Өмнөх</button>' +
          '<button class="btn btn-ghost" type="button" data-action="deck-shuffle">Холих</button>' +
          '<button class="btn btn-primary" type="button" data-action="deck-next">Дараах →</button>' +
        "</div>" +
        '<p class="deck-note">Гар: <kbd>←</kbd> <kbd>→</kbd> шилжих, <kbd>Space</kbd> картыг эргүүлэх.</p>' +
      "</div>";

    updateDeck();
  }

  function ensureDeck(course, cards) {
    if (!deckState || deckState.courseId !== course.id || deckState.cards.length !== cards.length) {
      deckState = {
        courseId: course.id,
        cards: cards,
        order: cards.map(function (_, index) { return index; }),
        index: 0,
        flipped: false
      };
    } else {
      deckState.cards = cards;
    }
  }

  function updateDeck() {
    if (!deckState) return;
    const cardEl = document.getElementById("deck-card");
    if (!cardEl) return;

    const card = deckState.cards[deckState.order[deckState.index]];
    if (!card) return;

    document.getElementById("deck-topic").textContent = card.topic;
    document.getElementById("deck-counter").textContent = (deckState.index + 1) + " / " + deckState.order.length;
    document.getElementById("deck-label").textContent = deckState.flipped ? "Хариулт" : "Асуулт";
    document.getElementById("deck-text").textContent = deckState.flipped ? card.back : card.front;
    document.getElementById("deck-hint").textContent = deckState.flipped
      ? "Дарж асуулт руу буцах"
      : "Дарж хариултыг харах";
    cardEl.classList.toggle("is-flipped", deckState.flipped);
    cardEl.setAttribute("aria-pressed", String(deckState.flipped));
  }

  function flipCard() {
    if (!deckState) return;
    deckState.flipped = !deckState.flipped;
    if (deckState.flipped) {
      const card = deckState.cards[deckState.order[deckState.index]];
      markCardSeen(deckState.courseId, card.id);
    }
    updateDeck();
  }

  function markCardSeen(courseId, cardId) {
    const saved = getCourseProgress(courseId);
    if (!saved.seenCards[cardId]) {
      saved.seenCards[cardId] = true;
      saveProgress();
    }
  }

  function moveDeck(delta) {
    if (!deckState || !deckState.order.length) return;
    const total = deckState.order.length;
    deckState.index = (deckState.index + delta + total) % total;
    deckState.flipped = false;
    updateDeck();
  }

  function shuffleDeck() {
    if (!deckState) return;
    const order = deckState.order;
    for (let i = order.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = order[i];
      order[i] = order[j];
      order[j] = tmp;
    }
    deckState.index = 0;
    deckState.flipped = false;
    updateDeck();
  }

  /* ---------------- Тест ---------------- */

  function renderQuizTab(course, panel) {
    const questions = collectQuestions(course);

    if (!questions.length) {
      panel.innerHTML = emptyState({
        icon: "✓",
        title: "Тест байхгүй",
        text: "Энэ хичээлд тестийн асуулт хараахан нэмэгдээгүй байна.",
        code: 'quiz: [\n  {\n    question: "Асуулт?",\n    options: ["А", "Б", "В"],\n    answer: 1,\n    explanation: "Тайлбар."\n  }\n]'
      });
      return;
    }

    ensureQuiz(course, questions);
    panel.innerHTML = '<div id="quiz-area"></div>';
    renderQuizArea();
  }

  function ensureQuiz(course, questions) {
    if (!quizState || quizState.courseId !== course.id || quizState.questions.length !== questions.length) {
      quizState = {
        courseId: course.id,
        questions: questions,
        index: 0,
        answers: [],
        done: false
      };
    } else {
      quizState.questions = questions;
    }
  }

  function renderQuizArea() {
    const area = document.getElementById("quiz-area");
    if (!area || !quizState) return;

    const total = quizState.questions.length;

    if (quizState.done) {
      const correct = quizState.answers.filter(function (answer, index) {
        return answer === quizState.questions[index].answer;
      }).length;
      const percent = total ? Math.round((correct / total) * 100) : 0;
      const message = percent >= 80
        ? "Маш сайн! Материалаа сайн эзэмшсэн байна."
        : percent >= 50
          ? "Дунд зэрэг. Тэмдэглэлээ дахин унших нь зүйтэй."
          : "Дахин давтвал илүү үр дүнтэй байх болно.";
      const best = getCourseProgress(quizState.courseId).quizBest;

      area.innerHTML =
        '<div class="quiz-result">' +
          '<p class="eyebrow">Тестийн дүн</p>' +
          "<h2>" + correct + " / " + total + "</h2>" +
          '<p class="quiz-result-pct">' + percent + "%</p>" +
          '<p class="quiz-result-text">' + message + "</p>" +
          (best ? '<p class="quiz-best">Дээд дүн: ' + best.correct + "/" + best.total + "</p>" : "") +
          '<button class="btn btn-primary" type="button" data-action="quiz-restart">Дахин эхлэх</button>' +
        "</div>";
      return;
    }

    const question = quizState.questions[quizState.index];
    const selected = quizState.answers[quizState.index];
    const answered = selected !== undefined;
    const progressPercent = total ? Math.round((quizState.index / total) * 100) : 0;
    const isLast = quizState.index === total - 1;

    const options = question.options.map(function (option, index) {
      let className = "option";
      if (answered) {
        if (index === question.answer) className += " is-correct";
        else if (index === selected) className += " is-wrong";
        else className += " is-dimmed";
      }
      return '<button class="' + className + '" type="button" data-action="quiz-answer" data-index="' + index + '"' +
        (answered ? " disabled" : "") + ">" +
        '<span class="option-letter">' + (OPTION_LETTERS[index] || String(index + 1)) + "</span>" +
        '<span class="option-text">' + escapeHtml(option) + "</span>" +
      "</button>";
    }).join("");

    area.innerHTML =
      '<div class="quiz">' +
        '<div class="quiz-top">' +
          '<span class="chip">' + escapeHtml(question.topic) + "</span>" +
          '<span class="quiz-counter">Асуулт ' + (quizState.index + 1) + " / " + total + "</span>" +
        "</div>" +
        '<div class="progress" aria-hidden="true"><span style="width:' + progressPercent + '%"></span></div>' +
        '<h2 class="quiz-question">' + escapeHtml(question.question) + "</h2>" +
        '<div class="quiz-options">' + options + "</div>" +
        (answered
          ? '<div class="quiz-feedback ' + (selected === question.answer ? "is-ok" : "is-bad") + '">' +
              "<strong>" + (selected === question.answer ? "Зөв хариулт!" : "Буруу хариулт.") + "</strong>" +
              (selected !== question.answer
                ? "<span>Зөв нь: " + escapeHtml(question.options[question.answer]) + "</span>"
                : "") +
              (question.explanation ? "<p>" + escapeHtml(question.explanation) + "</p>" : "") +
            "</div>" +
            '<button class="btn btn-primary" type="button" data-action="quiz-next">' +
              (isLast ? "Дүн харах" : "Дараах асуулт →") +
            "</button>"
          : "") +
      "</div>";
  }

  function answerQuestion(index) {
    if (!quizState || quizState.done) return;
    if (quizState.answers[quizState.index] !== undefined) return;
    if (!Number.isInteger(index)) return;
    quizState.answers[quizState.index] = index;
    renderQuizArea();
  }

  function nextQuestion() {
    if (!quizState) return;

    if (quizState.index < quizState.questions.length - 1) {
      quizState.index += 1;
      renderQuizArea();
      return;
    }

    quizState.done = true;
    const correct = quizState.answers.filter(function (answer, index) {
      return answer === quizState.questions[index].answer;
    }).length;
    saveQuizBest(quizState.courseId, correct, quizState.questions.length);
    renderQuizArea();
  }

  function saveQuizBest(courseId, correct, total) {
    if (!total) return;
    const saved = getCourseProgress(courseId);
    const percent = correct / total;
    const bestPercent = saved.quizBest && saved.quizBest.total
      ? saved.quizBest.correct / saved.quizBest.total
      : -1;
    if (percent >= bestPercent) {
      saved.quizBest = { correct: correct, total: total };
      saveProgress();
    }
  }

  function restartQuiz() {
    if (!quizState) return;
    quizState.index = 0;
    quizState.answers = [];
    quizState.done = false;
    renderQuizArea();
  }

  /* ---------------- Бусад үйлдэл ---------------- */

  function resetProgress() {
    if (!window.confirm("Хадгалсан явцыг бүрэн цэвэрлэх үү?")) return;
    progress = {};
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      /* ignore */
    }
    render();
  }

  mainEl.addEventListener("click", function (event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const actionEl = target.closest("[data-action]");
    if (actionEl) {
      const action = actionEl.getAttribute("data-action");
      if (action === "print") window.print();
      else if (action === "deck-prev") moveDeck(-1);
      else if (action === "deck-next") moveDeck(1);
      else if (action === "deck-shuffle") shuffleDeck();
      else if (action === "quiz-answer") answerQuestion(Number(actionEl.getAttribute("data-index")));
      else if (action === "quiz-next") nextQuestion();
      else if (action === "quiz-restart") restartQuiz();
      else if (action === "reset-progress") resetProgress();
      return;
    }

    if (target.closest("#deck-card")) flipCard();
  });

  document.addEventListener("keydown", function (event) {
    if (!document.getElementById("deck-card")) return;

    const active = document.activeElement;
    const tagName = active ? active.tagName : "";

    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveDeck(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveDeck(-1);
    } else if ((event.key === " " || event.key === "Spacebar") &&
      tagName !== "BUTTON" && tagName !== "A" &&
      tagName !== "INPUT" && tagName !== "TEXTAREA" && tagName !== "SELECT") {
      event.preventDefault();
      flipCard();
    }
  });

  window.addEventListener("hashchange", function () {
    render();
    mainEl.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });

  render();
})();
