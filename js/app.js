/*
 * Шалгалт — Буддын гүн ухааны бэлтгэл
 * -------------------------
 * Офлайн, хувийн хэрэглээнд зориулсан нэг хуудаст вэб апп.
 * Асуултын материал: js/data.js
 * Хадгалалт: хөтчийн localStorage
 */
(function () {
  "use strict";

  /* =========================================================
     1. Тогтмол утга ба туслах функцууд
     ========================================================= */

  const COURSES = Array.isArray(window.COURSE_DATA) ? window.COURSE_DATA : [];
  const STORAGE_KEY = "buddhist-exam-app-v2";
  const USER_STORAGE_KEY = "exam-user-v1";
  const FIREBASE_OVERRIDE_KEY = "exam-firebase-config-v1";
  const AI_PROVIDER_KEY = "exam-ai-provider-v1";
  const AI_KEY_KEY = "exam-ai-key-v1";
  const HIDDEN_COURSES = new Set(["zod"]);
  const DETAIL_FROM_INDEX = {
    "gem-5": 1,
    "horon-8": 1,
    "huch-6": 1,
    "zorilgo-4": 1,
    "zalhuu-3": 1,
    "ijod-shi": 1,
    "samsug-8": 3,
    "sems-niwa": 2,
    "orbuud-18": 0
  };
  const NAMES = [
    "Алтансүх", "Амгалан", "Баясгалан", "Бороон", "Жамсранжав", "Занабазар",
    "Лхамдаш", "Солонго", "Хишигдэлгэр", "Хишигжаргал", "Цогт-Очир", "Цырен",
    "Чимэг", "Эрдэнэмандал", "Эрхэсболд", "Янжинцэцэг"
  ];
  const VERSION = 2;

  const NAV = [
    { id: "home", label: "Нүүр хуудас", hash: "#/" },
    { id: "bank", label: "Асуулт, хариулт", hash: "#/bank" },
    { id: "study", label: "Суралцах", hash: "#/study" },
    { id: "cards", label: "Флаш карт", hash: "#/cards" },
    { id: "exam", label: "Шалгалт өгөх", hash: "#/exam" },
    { id: "mistakes", label: "Алдааны сан", hash: "#/mistakes" },
    { id: "stats", label: "Явц", hash: "#/stats" }
  ];

  const mainEl = document.getElementById("main");
  const navEl = document.getElementById("nav");
  const topbarTitle = document.getElementById("topbarTitle");
  const toastEl = document.getElementById("toast");
  const sidebarEl = document.getElementById("sidebar");

  let route = "home";
  let studyState = null;
  let flashState = null;
  let examState = null;
  let customFormOpen = false;
  let editingCustomId = null;
  let editingStudentAnswer = null;
  let studyPickCourseId = "all";
  let remoteDoc = null;
  let remoteTimer = null;
  let lastPushedJson = "";
  let syncMode = "local";
  let oralState = null;
  let oralRecognition = null;
  let oralListening = false;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchMoved = false;
  let currentUser = null;
  let examTimer = null;
  let bankFilter = { course: "all", topic: "all", type: "all", creator: "all", search: "" };
  let clockStart = Date.now();
  let toastTimer = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = array[i];
      array[i] = array[j];
      array[j] = tmp;
    }
    return array;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function formatInline(text) {
    return escapeHtml(text)
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function renderNoteLines(notes) {
    const html = [];
    let listItems = [];

    function closeList() {
      if (listItems.length) {
        html.push("<ul>" + listItems.join("") + "</ul>");
        listItems = [];
      }
    }

    (notes || []).forEach(function (note) {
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

  function formatClock(ms) {
    if (ms == null) return "∞";
    const total = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = function (n) { return String(n).padStart(2, "0"); };
    return h > 0 ? h + ":" + pad(m) + ":" + pad(s) : pad(m) + ":" + pad(s);
  }

  function formatDuration(seconds) {
    const total = Math.max(0, Math.round(seconds || 0));
    if (total < 60) return total + " сек";
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    if (h > 0) return h + " цаг " + m + " мин";
    return m + " мин";
  }

  function timeAgo(timestamp) {
    if (!timestamp) return "";
    const diff = Math.max(1, Math.round((Date.now() - timestamp) / 1000));
    if (diff < 60) return "саяхан";
    const minutes = Math.round(diff / 60);
    if (minutes < 60) return minutes + " мин өмнө";
    const hours = Math.round(minutes / 60);
    if (hours < 24) return hours + " цаг өмнө";
    const days = Math.round(hours / 24);
    if (days < 30) return days + " өдөр өмнө";
    return new Date(timestamp).toLocaleDateString("mn-MN");
  }

  function normalizeText(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[.,;:!?()[\]{}«»"'`–—\-_/\\|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function autoGradeShort(userAnswer, reference) {
    const user = normalizeText(userAnswer);
    const ref = normalizeText(reference);
    if (!user) return false;
    if (!ref) return null;
    if (user === ref) return true;
    if (user.length >= 5 && ref.includes(user)) return true;
    const tokens = user.split(" ").filter(function (token) { return token.length > 1; });
    if (tokens.length >= 2) {
      const matched = tokens.filter(function (token) { return ref.includes(token); }).length;
      if (matched / tokens.length >= 0.75) return true;
    }
    return null;
  }

  /* Аман хариултын локал шинжилгээ: түлхүүр үг/зүйлсийн таарсан байдлаар дүгнэнэ */

  const GRADE_STOPWORDS = ["болон", "ба", "нь", "юм", "тэр", "энэ", "дээр", "гэж", "байх", "байна", "юу", "вэ", "бол", "учраас", "хэмээн"];

  function gradeTokens(text) {
    return normalizeText(text).split(" ").filter(function (token) {
      return token.length >= 2 && GRADE_STOPWORDS.indexOf(token) === -1;
    });
  }

  function gradeTokenMatches(refToken, userNorm, userTokens) {
    if (!refToken) return false;
    if (userNorm.includes(refToken)) return true;
    if (refToken.length >= 4) {
      const stem = refToken.slice(0, refToken.length >= 6 ? 5 : 4);
      return userTokens.some(function (token) {
        return token.length >= 4 && (token.includes(stem) || stem.includes(token.slice(0, stem.length)));
      });
    }
    return false;
  }

  function gradeRefItems(answer) {
    const lines = String(answer || "").split(/\n/).map(function (line) {
      return line.replace(/^\d+\)\s*/, "").trim();
    }).filter(Boolean);
    const items = [];
    lines.forEach(function (line) {
      const parts = line.split(/,\s+/).map(function (part) { return part.trim(); }).filter(Boolean);
      if (parts.length >= 3 && parts.every(function (part) { return part.length <= 80; })) {
        parts.forEach(function (part) { items.push(part); });
      } else {
        items.push(line);
      }
    });
    return items.length ? items : [String(answer || "")];
  }

  function analyzeOral(question, text) {
    const userText = String(text || "");

    if (question.type === "choice") {
      const norm = normalizeText(userText);
      const tokens = norm.split(" ").filter(Boolean);
      let chosen = -1;
      if (tokens.length === 1 && tokens[0].length === 1) {
        const idx = tokens[0].codePointAt(0) - 0x430;
        if (idx >= 0 && idx < question.options.length) chosen = idx;
      }
      if (chosen < 0) {
        question.options.forEach(function (option, index) {
          const optNorm = normalizeText(option);
          if (chosen < 0 && optNorm.length >= 2 && norm.includes(optNorm)) chosen = index;
        });
      }
      const correct = chosen === question.correctIndex;
      return {
        status: correct ? "correct" : "wrong",
        score: correct ? 100 : 0,
        matchedItems: correct ? [question.answer] : [],
        missingItems: correct ? [] : [question.answer],
        extraWords: [],
        chosenIndex: chosen,
        isChoice: true
      };
    }

    const userNorm = normalizeText(userText);
    const userTokens = gradeTokens(userText);
    const refTokens = gradeTokens(question.answer);
    let matchedCount = 0;
    refTokens.forEach(function (token) {
      if (gradeTokenMatches(token, userNorm, userTokens)) matchedCount += 1;
    });
    const score = refTokens.length ? Math.round((matchedCount / refTokens.length) * 100) : 0;

    const matchedItems = [];
    const missingItems = [];
    gradeRefItems(question.answer).forEach(function (item) {
      const toks = gradeTokens(item);
      if (!toks.length) { matchedItems.push(item); return; }
      const hits = toks.filter(function (token) {
        return gradeTokenMatches(token, userNorm, userTokens);
      }).length;
      if (hits / toks.length >= 0.6) matchedItems.push(item);
      else missingItems.push(item);
    });

    const refNorm = normalizeText(question.answer);
    const extraWords = [];
    userTokens.forEach(function (token) {
      if (!gradeTokenMatches(token, refNorm, refTokens) && extraWords.indexOf(token) === -1 && extraWords.length < 12) {
        extraWords.push(token);
      }
    });

    let status = "wrong";
    if (!missingItems.length || score >= 80) status = "correct";
    else if (score >= 45) status = "partial";

    return {
      status: status,
      score: score,
      matchedItems: matchedItems,
      missingItems: missingItems,
      extraWords: extraWords,
      chosenIndex: -1,
      isChoice: false
    };
  }

  function getAiSettings() {
    let provider = "pollinations";
    let key = "";
    try {
      provider = window.localStorage.getItem(AI_PROVIDER_KEY) === "gemini" ? "gemini" : "pollinations";
      key = window.localStorage.getItem(AI_KEY_KEY) || "";
    } catch (error) { /* ignore */ }
    return { provider: provider, key: key };
  }

  async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = window.setTimeout(function () { controller.abort(); }, timeoutMs || 20000);
    try {
      return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
    } finally {
      window.clearTimeout(timer);
    }
  }

  function parseAiGradeJson(content, question) {
    if (!content) return null;
    let obj = null;
    try {
      obj = JSON.parse(content);
    } catch (error) {
      const match = String(content).match(/\{[\s\S]*\}/);
      if (!match) return null;
      try { obj = JSON.parse(match[0]); } catch (error2) { return null; }
    }
    if (!obj || typeof obj !== "object") return null;

    const cleanList = function (value) {
      return Array.isArray(value)
        ? value.map(function (item) { return String(item).trim(); }).filter(Boolean).slice(0, 12)
        : [];
    };
    let status = ["correct", "partial", "wrong"].indexOf(obj.status) !== -1 ? obj.status : "wrong";
    let score = clamp(Math.round(Number(obj.score) || 0), 0, 100);
    if (status === "correct" && score < 80) score = 80;
    if (status === "partial" && score >= 80) score = 79;
    if (status === "wrong" && score >= 80) score = 40;

    return {
      status: status,
      score: score,
      matchedItems: cleanList(obj.matched),
      missingItems: cleanList(obj.missing),
      extraWords: cleanList(obj.wrongParts),
      comment: obj.comment ? String(obj.comment).slice(0, 300) : "",
      chosenIndex: -1,
      isChoice: question.type === "choice",
      source: "ai"
    };
  }

  function buildOralGradePrompt(question, text) {
    const optionsText = question.type === "choice"
      ? "\nСонголтууд:\n" + question.options.map(function (option, index) {
          return String.fromCharCode(0x410 + index) + ") " + option;
        }).join("\n")
      : "";
    return "Чи бол Монгол хэл дээр шалгалт авдаг багш. Оюутны аман хариултыг лавлагаа хариулттай утгын хувьд харьцуулж дүгнэ.\n" +
      "Зөвхөн JSON буцаа: {\"status\":\"correct|partial|wrong\",\"score\":0-100,\"matched\":[\"таарсан гол зүйлс\"],\"missing\":[\"дутуу эсвэл буруу хэсгүүд\"],\"wrongParts\":[\"алдаатай хэлсэн хэсгүүд\"],\"comment\":\"богино тайлбар\"}\n" +
      "Дүрэм: Бүх гол зүйл бүрэн байгаа бол correct. Зарим зүйл дутуу бол partial. Үндсэн утга буруу бол wrong. Утга нь ижил боловч өөр үгээр хэлбэл зөв гэж үз.\n\n" +
      "Асуулт: " + question.prompt + optionsText +
      "\nЛавлагаа (зөв) хариулт: " + question.answer +
      "\nОюутны аман хариулт: " + text;
  }

  async function gradeWithPollinations(question, text) {
    const compact = ("Grade Mongolian oral answer. Reply only JSON with keys status score missing comment. Full correct, part missing partial, wrong meaning wrong, synonym correct. " +
      "Q: " + question.prompt + " Correct: " + question.answer + " Student: " + text)
      .replace(/\s+/g, " ")
      .slice(0, 1200);
    const url = "https://text.pollinations.ai/" + encodeURIComponent(compact);
    const res = await fetchWithTimeout(url, { method: "GET" }, 25000);
    if (!res.ok) throw new Error("pollinations " + res.status);
    return await res.text();
  }

  async function gradeWithGemini(key, prompt) {
    const res = await fetchWithTimeout(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0, maxOutputTokens: 600, responseMimeType: "application/json" }
        })
      },
      25000
    );
    if (!res.ok) throw new Error("gemini " + res.status);
    const data = await res.json();
    const parts = data && data.candidates && data.candidates[0] && data.candidates[0].content
      ? data.candidates[0].content.parts || []
      : [];
    return parts.map(function (part) { return part.text || ""; }).join("");
  }

  async function gradeOralWithAI(question, text) {
    const settings = getAiSettings();
    const prompt = buildOralGradePrompt(question, text);

    if (settings.provider === "gemini" && settings.key) {
      const content = await gradeWithGemini(settings.key, prompt);
      return parseAiGradeJson(content, question);
    }

    const content = await gradeWithPollinations(question, text);
    return parseAiGradeJson(content, question);
  }

  function icon(name) {
    const paths = {
      home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
      study: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
      exam: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m9 12 2 2 4-4"/>',
      cards: '<rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',
      mistakes: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><path d="M12 16h.01"/>',
      bank: '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/>',
      stats: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
      star: '<path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.8 6.2 20.9l1.1-6.5L2.6 9.8l6.5-.9L12 3z"/>',
      check: '<path d="m5 12 5 5L20 7"/>',
      x: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
      left: '<path d="m15 18-6-6 6-6"/>',
      right: '<path d="m9 18 6-6-6-6"/>',
      shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="m4 4 5 5"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
      download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
      upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
      trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 15H6L5 6"/>',
      play: '<path d="m7 4 13 8-13 8V4z"/>',
      plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
      flip: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
      mic: '<path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1"/><path d="M12 18v4"/>'
    };
    return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || "") + "</svg>";
  }

  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove("is-visible");
    }, 2200);
  }

  /* =========================================================
     2. Асуултын сан
     ========================================================= */

  function buildBank(customItems) {
    const items = [];

    COURSES.forEach(function (course) {
      if (HIDDEN_COURSES.has(course.id)) return;
      const defaultCreator = course.id === "samsug" ? "Хишигжаргал" : "";
      (course.topics || []).forEach(function (topic, topicIndex) {
        if (!topic) return;
        const topicId = topic.id || "topic-" + topicIndex;
        const topicTitle = topic.title || "Сэдэв";

        (topic.quiz || []).forEach(function (item, index) {
          if (!item || !Array.isArray(item.options) || !item.options.length) return;
          let answer = 0;
          if (Number.isInteger(item.answer) && item.answer >= 0 && item.answer < item.options.length) {
            answer = item.answer;
          }
          items.push({
            id: course.id + ":" + topicId + ":quiz-" + index,
            courseId: course.id,
            course: course.title,
            topicId: topicId,
            topic: topicTitle,
            type: "choice",
            prompt: item.question || "",
            answer: item.options[answer] || "",
            options: item.options.slice(),
            correctIndex: answer,
            explanation: item.explanation || "",
            createdBy: defaultCreator,
            detail: false
          });
        });

        (topic.qa || []).forEach(function (item, index) {
          if (!item || !item.q) return;
          const detailFrom = DETAIL_FROM_INDEX[topicId];
          const isDetail = typeof detailFrom === "number" && index >= detailFrom;
          items.push({
            id: course.id + ":" + topicId + ":qa-" + index,
            courseId: course.id,
            course: course.title,
            topicId: topicId,
            topic: topicTitle,
            type: "short",
            prompt: item.q,
            answer: item.a || "",
            options: [],
            correctIndex: -1,
            explanation: "",
            createdBy: defaultCreator,
            detail: isDetail
          });
        });

        (topic.flashcards || []).forEach(function (item, index) {
          if (!item || !item.front) return;
          items.push({
            id: course.id + ":" + topicId + ":card-" + index,
            courseId: course.id,
            course: course.title,
            topicId: topicId,
            topic: topicTitle,
            type: "short",
            prompt: item.front,
            answer: item.back || "",
            options: [],
            correctIndex: -1,
            explanation: "",
            createdBy: defaultCreator,
            detail: false
          });
        });
      });
    });

    (customItems || []).forEach(function (item) {
      if (!item || !item.prompt || !item.courseId) return;
      const course = COURSES.find(function (c) { return c.id === item.courseId; });
      if (!course || HIDDEN_COURSES.has(course.id)) return;
      const isChoice = item.type === "choice";
      const options = isChoice && Array.isArray(item.options) ? item.options.slice() : [];
      let correctIndex = -1;
      if (isChoice && options.length) {
        correctIndex = Number.isInteger(item.correctIndex) && item.correctIndex >= 0 && item.correctIndex < options.length ? item.correctIndex : 0;
      }
      items.push({
        id: item.id,
        courseId: item.courseId,
        course: course.title,
        topicId: item.topicId || "custom",
        topic: item.topic || "Өөрийн асуулт",
        type: isChoice ? "choice" : "short",
        prompt: item.prompt,
        answer: isChoice ? (options[correctIndex] || "") : (item.answer || ""),
        options: options,
        correctIndex: correctIndex,
        explanation: item.explanation || "",
        createdBy: item.createdBy || "",
        custom: true,
        detail: false
      });
    });

    items.forEach(function (item, index) { item.number = index + 1; });
    return items;
  }

  let BANK = [];
  let BY_ID = new Map();

  function rebuildBank(customItems) {
    BANK = buildBank(customItems || []);
    BY_ID = new Map(BANK.map(function (q) { return [q.id, q]; }));
  }
  const COURSE_TITLES = new Map(COURSES.map(function (c) { return [c.id, c.title]; }));

  const TOPIC_NOTES = [];
  COURSES.forEach(function (course) {
    if (HIDDEN_COURSES.has(course.id)) return;
    (course.topics || []).forEach(function (topic, topicIndex) {
      if (!topic) return;
      const topicId = topic.id || "topic-" + topicIndex;
      const hasNotes = (topic.notes && topic.notes.length) || topic.summary;
      if (!hasNotes) return;
      TOPIC_NOTES.push({
        courseId: course.id,
        course: course.title,
        topicId: topicId,
        title: topic.title || "Сэдэв",
        summary: topic.summary || "",
        notes: topic.notes || []
      });
    });
  });

  function findQuestion(id) {
    return BY_ID.get(id) || null;
  }

  function mainQuestions() {
    return BANK.filter(function (q) { return !q.detail; });
  }

  /* =========================================================
     3. Хадгалалт ба явц
     ========================================================= */

  function defaultState() {
    return {
      version: VERSION,
      progress: {},
      progressByUser: {},
      totalsByUser: {},
      studentAnswers: {},
      legacyMigratedTo: null,
      custom: [],
      exams: [],
      activity: [],
      totals: { seconds: 0 },
      settings: { examCount: 10, examMinutes: 20, studySize: 10 }
    };
  }

  function loadState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        version: VERSION,
        progress: parsed.progress || {},
        progressByUser: parsed.progressByUser && typeof parsed.progressByUser === "object" ? parsed.progressByUser : {},
        totalsByUser: parsed.totalsByUser && typeof parsed.totalsByUser === "object" ? parsed.totalsByUser : {},
        studentAnswers: parsed.studentAnswers && typeof parsed.studentAnswers === "object" ? parsed.studentAnswers : {},
        legacyMigratedTo: parsed.legacyMigratedTo || null,
        custom: Array.isArray(parsed.custom) ? parsed.custom : [],
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
        activity: Array.isArray(parsed.activity) ? parsed.activity : [],
        totals: Object.assign({}, base.totals, parsed.totals || {}),
        settings: Object.assign({}, base.settings, parsed.settings || {})
      };
    } catch (error) {
      return defaultState();
    }
  }

  let state = loadState();
  rebuildBank(state.custom);
  currentUser = loadCurrentUser();

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      toast("Хадгалах боломжгүй байна");
    }
    pushRemoteSoon();
  }

  /* ---------- Firebase хамтын горим ---------- */

  function syncStatusText(mode) {
    if (mode === "online") return "Хамтын горим · өөрчлөлт бүгдэд харагдана";
    if (mode === "connecting") return "Хамтын горим · холбогдож байна…";
    if (mode === "error") return "Локал горим · холбогдож чадсангүй";
    return "Локал горим · зөвхөн энэ хөтөч";
  }

  function updateSyncStatus(mode) {
    syncMode = mode;
    const statusEl = document.getElementById("syncStatus");
    if (statusEl) statusEl.textContent = syncStatusText(mode);
    const infoEl = document.getElementById("syncInfo");
    if (infoEl) infoEl.textContent = syncStatusText(mode) + (mode === "online" ? ". Асуулт нэмэх, засах, явц бүгдэд шинэчлэгдэнэ." : ". Бүгдэд харагдахын тулд js/firebase-config.js-т Firebase тохиргоог оруулна уу.");
    const dotEl = document.getElementById("syncDot");
    if (dotEl) dotEl.classList.toggle("is-error", mode === "error");
  }

  function pushRemoteNow() {
    if (!remoteDoc) return;
    try {
      const json = JSON.stringify(state);
      if (json === lastPushedJson) return;
      lastPushedJson = json;
      remoteDoc.set({
        stateJson: json,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }).catch(function (error) {
        console.warn("Firebase sync failed", error);
        lastPushedJson = "";
        updateSyncStatus("error");
      });
    } catch (error) {
      console.warn("Firebase sync failed", error);
      updateSyncStatus("error");
    }
  }

  function pushRemoteSoon() {
    if (!remoteDoc) return;
    if (remoteTimer) window.clearTimeout(remoteTimer);
    remoteTimer = window.setTimeout(pushRemoteNow, 700);
  }

  function applyRemoteState(parsed, json) {
    const base = defaultState();
    state = {
      version: VERSION,
      progress: parsed.progress || {},
      progressByUser: parsed.progressByUser && typeof parsed.progressByUser === "object" ? parsed.progressByUser : {},
      totalsByUser: parsed.totalsByUser && typeof parsed.totalsByUser === "object" ? parsed.totalsByUser : {},
        studentAnswers: parsed.studentAnswers && typeof parsed.studentAnswers === "object" ? parsed.studentAnswers : {},
      legacyMigratedTo: parsed.legacyMigratedTo || null,
      custom: Array.isArray(parsed.custom) ? parsed.custom : [],
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      activity: Array.isArray(parsed.activity) ? parsed.activity : [],
      totals: Object.assign({}, base.totals, parsed.totals || {}),
      settings: Object.assign({}, base.settings, parsed.settings || {})
    };
    lastPushedJson = json;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) { /* ignore */ }
    rebuildBank(state.custom);

    const pruneSession = function (session) {
      if (!session || !Array.isArray(session.items)) return session;
      session.items = session.items.filter(function (i) { return findQuestion(i.qid); });
      if (!session.items.length) return null;
      session.index = clamp(session.index || 0, 0, session.items.length - 1);
      return session;
    };
    studyState = pruneSession(studyState);
    flashState = pruneSession(flashState);
    oralState = pruneSession(oralState);

    const activeTag = document.activeElement ? document.activeElement.tagName : "";
    const interacting =
      activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT" ||
      oralListening ||
      (route === "exam" && examState && !examState.finished) ||
      (route === "oral" && oralState && !oralState.finished) ||
      (route === "study" && studyState && !studyState.finished) ||
      (route === "cards" && flashState && !flashState.finished) ||
      document.querySelector(".bank-item[open]");
    if (interacting) return;
    render();
  }

  function getFirebaseConfig() {
    try {
      const raw = window.localStorage.getItem(FIREBASE_OVERRIDE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.apiKey && parsed.projectId && parsed.appId) return parsed;
      }
    } catch (error) { /* ignore */ }
    return window.FIREBASE_CONFIG || null;
  }

  function initRemoteSync() {
    const cfg = getFirebaseConfig();
    if (!cfg || !cfg.apiKey || !cfg.projectId || !cfg.appId || typeof firebase === "undefined") {
      updateSyncStatus("local");
      return;
    }

    try {
      if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(cfg);
      remoteDoc = firebase.firestore().collection("examApp").doc("main");
      updateSyncStatus("connecting");

      remoteDoc.onSnapshot(function (snap) {
        if (!snap.exists) {
          pushRemoteNow();
          return;
        }
        const data = snap.data() || {};
        const json = typeof data.stateJson === "string" ? data.stateJson : "";
        if (!json) return;
        if (json === lastPushedJson || json === JSON.stringify(state)) {
          lastPushedJson = json;
          updateSyncStatus("online");
          return;
        }
        let parsed = null;
        try { parsed = JSON.parse(json); } catch (error) { return; }
        if (!parsed || typeof parsed !== "object" || !parsed.progress) return;
        applyRemoteState(parsed, json);
        updateSyncStatus("online");
      }, function (error) {
        console.warn("Firebase sync failed", error);
        updateSyncStatus("error");
      });
    } catch (error) {
      console.warn("Firebase init failed", error);
      remoteDoc = null;
      updateSyncStatus("error");
    }
  }

  function loadCurrentUser() {
    try {
      const value = window.localStorage.getItem(USER_STORAGE_KEY);
      return NAMES.includes(value) ? value : null;
    } catch (error) {
      return null;
    }
  }

  function userProgressMap(create) {
    if (!state.progressByUser || typeof state.progressByUser !== "object") state.progressByUser = {};
    if (!currentUser) return {};
    if (create && !state.progressByUser[currentUser]) state.progressByUser[currentUser] = {};
    return state.progressByUser[currentUser] || {};
  }

  function migrateLegacyForUser(name) {
    if (!name) return;
    if (!state.progressByUser || typeof state.progressByUser !== "object") state.progressByUser = {};
    if (!state.totalsByUser || typeof state.totalsByUser !== "object") state.totalsByUser = {};
    if (state.legacyMigratedTo) return;

    const legacy = state.progress || {};
    const hasUserMap = state.progressByUser[name] && Object.keys(state.progressByUser[name]).length > 0;
    if (Object.keys(legacy).length && !hasUserMap) {
      try {
        state.progressByUser[name] = JSON.parse(JSON.stringify(legacy));
      } catch (error) {
        state.progressByUser[name] = legacy;
      }
    }
    (state.exams || []).forEach(function (exam) {
      if (!exam.user) exam.user = name;
    });
    if (state.totals && state.totals.seconds && !state.totalsByUser[name]) {
      state.totalsByUser[name] = { seconds: state.totals.seconds };
    }
    state.legacyMigratedTo = name;
  }

  function updateUserLabel() {
    const labelEl = document.getElementById("currentUserLabel");
    if (labelEl) labelEl.textContent = currentUser || "Нэр сонгоогүй";
    const avatarEl = document.getElementById("currentUserAvatar");
    if (avatarEl) avatarEl.textContent = currentUser ? currentUser.charAt(0) : "?";
  }

  function selectUser(name) {
    if (!NAMES.includes(name)) return;
    currentUser = name;
    try {
      window.localStorage.setItem(USER_STORAGE_KEY, name);
    } catch (error) { /* ignore */ }
    migrateLegacyForUser(name);
    studyState = null;
    flashState = null;
    if (examState && !examState.finished) {
      stopExamTimer();
      examState = null;
    }
    save();
    updateUserLabel();
    render();
    toast("Сайн байна уу, " + name);
  }

  function switchUser() {
    if (examState && !examState.finished &&
        !window.confirm("Шалгалт дуусаагүй байна. Нэрээ солих уу?")) {
      return;
    }
    if (examState && !examState.finished) {
      stopExamTimer();
      examState = null;
    }
    currentUser = null;
    studyState = null;
    flashState = null;
    try {
      window.localStorage.removeItem(USER_STORAGE_KEY);
    } catch (error) { /* ignore */ }
    updateUserLabel();
    render();
  }

  function userExams() {
    return (state.exams || []).filter(function (exam) {
      return exam.user === currentUser;
    });
  }

  function userSeconds() {
    if (!currentUser || !state.totalsByUser) return 0;
    const entry = state.totalsByUser[currentUser];
    return entry ? entry.seconds || 0 : 0;
  }

  function addStudySeconds(seconds) {
    if (!currentUser || !seconds) return;
    if (!state.totalsByUser || typeof state.totalsByUser !== "object") state.totalsByUser = {};
    if (!state.totalsByUser[currentUser]) state.totalsByUser[currentUser] = { seconds: 0 };
    state.totalsByUser[currentUser].seconds = (state.totalsByUser[currentUser].seconds || 0) + seconds;
    if (!state.totals) state.totals = { seconds: 0 };
    state.totals.seconds = (state.totals.seconds || 0) + seconds;
  }

  function getProgress(id) {
    if (!currentUser) {
      return {
        strength: 0,
        correct: 0,
        wrong: 0,
        mistake: false,
        favorite: false,
        lastReviewed: null,
        lastResult: null
      };
    }
    const map = userProgressMap(true);
    if (!map[id]) {
      map[id] = {
        strength: 0,
        correct: 0,
        wrong: 0,
        mistake: false,
        favorite: false,
        lastReviewed: null,
        lastResult: null
      };
    }
    return map[id];
  }

  function peekProgress(id) {
    if (!currentUser) return null;
    const map = userProgressMap(false);
    return map[id] || null;
  }

  function strengthOf(question) {
    const p = peekProgress(question.id);
    return p ? p.strength || 0 : 0;
  }

  function isMastered(question) {
    return strengthOf(question) >= 4;
  }

  function isDue(question) {
    const p = peekProgress(question.id);
    return !p || (p.strength || 0) <= 2;
  }

  function isMistake(question) {
    const p = peekProgress(question.id);
    return !!(p && p.mistake);
  }

  function isFavorite(question) {
    const p = peekProgress(question.id);
    return !!(p && p.favorite);
  }

  function overallPercent() {
    if (!BANK.length) return 0;
    const sum = BANK.reduce(function (total, q) { return total + strengthOf(q); }, 0);
    return Math.round((sum / (BANK.length * 5)) * 100);
  }

  function masteryCount() {
    return BANK.filter(isMastered).length;
  }

  function dueCount() {
    return BANK.filter(isDue).length;
  }

  function mistakeQuestions() {
    return BANK.filter(isMistake);
  }

  function statsSnapshot() {
    let correct = 0;
    let wrong = 0;
    let favorites = 0;
    let seen = 0;
    BANK.forEach(function (q) {
      const p = peekProgress(q.id);
      if (!p) return;
      correct += p.correct || 0;
      wrong += p.wrong || 0;
      if (p.favorite) favorites += 1;
      if (p.lastReviewed) seen += 1;
    });
    return {
      correct: correct,
      wrong: wrong,
      accuracy: correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0,
      favorites: favorites,
      seen: seen
    };
  }

  function averageExamPercent() {
    const exams = userExams();
    if (!exams.length) return null;
    const sum = exams.reduce(function (total, exam) { return total + (exam.percent || 0); }, 0);
    return Math.round(sum / exams.length);
  }

  function addActivity(entry) {
    state.activity.unshift(Object.assign({ at: Date.now(), user: currentUser || "" }, entry));
    state.activity = state.activity.slice(0, 60);
  }

  function reviewWeight(question) {
    const p = peekProgress(question.id);
    const strength = p ? p.strength || 0 : 0;
    let weight = 1 + (5 - strength);
    if (p && p.mistake) weight += 3;
    if (p && p.favorite) weight += 1;
    return weight;
  }

  function pickSmart(pool, count) {
    const items = pool.slice();
    const picked = [];
    const target = Math.min(count, items.length);
    while (picked.length < target && items.length) {
      let total = 0;
      items.forEach(function (q) { total += reviewWeight(q); });
      let roll = Math.random() * total;
      let index = 0;
      for (; index < items.length; index += 1) {
        roll -= reviewWeight(items[index]);
        if (roll <= 0) break;
      }
      if (index >= items.length) index = items.length - 1;
      picked.push(items.splice(index, 1)[0]);
    }
    return picked;
  }

  function applyResult(question, correct, source) {
    if (!question) return;
    const p = getProgress(question.id);
    if (correct) {
      p.correct = (p.correct || 0) + 1;
      p.strength = Math.min(5, (p.strength || 0) + 1);
      p.lastResult = "correct";
      if (source === "mistakes") p.mistake = false;
    } else {
      p.wrong = (p.wrong || 0) + 1;
      p.strength = Math.max(0, (p.strength || 0) - 1);
      p.lastResult = "wrong";
      p.mistake = true;
    }
    p.lastReviewed = Date.now();
    p.lastSource = source;
  }

  function applyRating(question, rating, source) {
    if (!question || !currentUser) return;
    const value = clamp(Math.round(Number(rating) || 0), 1, 5);
    const p = getProgress(question.id);
    p.strength = value;
    if (value >= 4) {
      p.correct = (p.correct || 0) + 1;
      p.lastResult = "correct";
      p.mistake = false;
    } else if (value <= 2) {
      p.wrong = (p.wrong || 0) + 1;
      p.lastResult = "wrong";
      p.mistake = true;
    } else {
      p.lastResult = "partial";
    }
    p.lastReviewed = Date.now();
    p.lastSource = source;
  }

  function toggleFavorite(id) {
    const p = getProgress(id);
    p.favorite = !p.favorite;
    save();
    return p.favorite;
  }

  function flushStudyTime() {
    const now = Date.now();
    const delta = Math.min(now - clockStart, 10 * 60 * 1000);
    if (delta > 1500) {
      addStudySeconds(Math.round(delta / 1000));
    }
    clockStart = now;
  }

  function lastStudiedQuestion() {
    let best = null;
    BANK.forEach(function (q) {
      const p = peekProgress(q.id);
      if (p && p.lastReviewed && (!best || p.lastReviewed > best.at)) {
        best = { question: q, at: p.lastReviewed };
      }
    });
    return best;
  }

  /* =========================================================
     4. Ерөнхий загвар ба навигац
     ========================================================= */

  function parseRoute() {
    const raw = window.location.hash.replace(/^#\/?/, "");
    const id = raw.split("/")[0] || "home";
    return NAV.some(function (item) { return item.id === id; }) ? id : "home";
  }

  function renderNav() {
    navEl.innerHTML = NAV.map(function (item) {
      const active = route === item.id;
      return '<a class="nav-item' + (active ? " is-active" : "") + '" href="' + item.hash + '"' +
        (active ? ' aria-current="page"' : "") + ">" +
        icon(item.id) +
        "<span>" + item.label + "</span>" +
      "</a>";
    }).join("");
  }

  function pageHead(eyebrow, title, lead, actions) {
    return '<header class="page-head">' +
      "<div>" +
        '<p class="eyebrow">' + escapeHtml(eyebrow) + "</p>" +
        "<h1>" + escapeHtml(title) + "</h1>" +
        (lead ? '<p class="lead">' + escapeHtml(lead) + "</p>" : "") +
      "</div>" +
      (actions ? '<div class="page-actions">' + actions + "</div>" : "") +
    "</header>";
  }

  function chip(text, tone) {
    return '<span class="chip' + (tone ? " chip-" + tone : "") + '">' + escapeHtml(text) + "</span>";
  }

  function emptyState(iconName, title, text, action) {
    return '<div class="empty">' +
      '<div class="empty-icon">' + icon(iconName) + "</div>" +
      "<h2>" + escapeHtml(title) + "</h2>" +
      "<p>" + escapeHtml(text) + "</p>" +
      (action || "") +
    "</div>";
  }

  function renderUserGate() {
    document.title = "Нэр сонгох — Шалгалт";
    if (topbarTitle) topbarTitle.textContent = "Нэр сонгох";
    mainEl.innerHTML =
      '<section class="user-gate">' +
        "<h1>Нэрээ сонгоно уу</h1>" +
        '<div class="name-grid">' +
          NAMES.map(function (name) {
            return '<button class="name-btn" type="button" data-action="select-user" data-name="' + escapeHtml(name) + '">' +
              '<span class="name-avatar" aria-hidden="true">' + escapeHtml(name.charAt(0)) + "</span>" +
              "<span>" + escapeHtml(name) + "</span>" +
            "</button>";
          }).join("") +
        "</div>" +
      "</section>";
  }

  function render() {
    flushStudyTime();
    document.body.classList.toggle("no-user", !currentUser);
    if (!currentUser) {
      renderUserGate();
      return;
    }
    updateUserLabel();
    route = parseRoute();
    if (route !== "oral") stopOralListening();
    renderNav();
    closeMobileNav();

    NAV.forEach(function (item) {
      if (item.id === route) {
        topbarTitle.textContent = item.label;
        document.title = item.label + " — Шалгалт";
      }
    });

    if (route === "home") renderHome();
    else if (route === "study") renderStudy();
    else if (route === "oral") renderOral();
    else if (route === "exam") renderExam();
    else if (route === "cards") renderCards();
    else if (route === "mistakes") renderMistakes();
    else if (route === "bank") renderBank();
    else if (route === "stats") renderStats();
    else renderSettings();
  }

  function closeMobileNav() {
    if (!sidebarEl) return;
    sidebarEl.classList.remove("is-open");
    const button = document.querySelector('[data-action="menu-toggle"]');
    if (button) button.setAttribute("aria-expanded", "false");
  }

  function toggleMobileNav() {
    if (!sidebarEl) return;
    const open = sidebarEl.classList.toggle("is-open");
    const button = document.querySelector('[data-action="menu-toggle"]');
    if (button) button.setAttribute("aria-expanded", String(open));
  }

  /* =========================================================
     5. Нүүр хуудас
     ========================================================= */

  function statCard(label, value, note) {
    return '<div class="stat-card">' +
      '<span class="stat-label">' + escapeHtml(label) + "</span>" +
      '<strong class="stat-value">' + escapeHtml(String(value)) + "</strong>" +
      '<span class="stat-note">' + escapeHtml(note) + "</span>" +
    "</div>";
  }

  function activityIcon(type) {
    if (type === "custom") return icon("plus");
    if (type === "exam") return icon("exam");
    if (type === "flash") return icon("cards");
    if (type === "mistake") return icon("mistakes");
    return icon("study");
  }

  function renderHome() {
    const total = BANK.length;
    const mastered = masteryCount();
    const due = dueCount();
    const percent = overallPercent();
    const average = averageExamPercent();
    const snapshot = statsSnapshot();
    const recent = state.activity.slice(0, 6);
    const last = lastStudiedQuestion();

    mainEl.innerHTML =
      pageHead("Хувийн бэлтгэл", "Нүүр хуудас", "Өнөөдрийн давтлагаа үргэлжлүүлээд, мэдлэгээ шалгаарай.",
        '<a class="btn btn-primary" href="#/exam">' + icon("play") + " Шалгалт өгөх</a>") +

      '<section class="stat-grid">' +
        statCard("Нийт асуулт", total, "асуултын санд") +
        statCard("Цээжилсэн", mastered, "4+ түвшинтэй") +
        statCard("Давтах шаардлагатай", due, "сул эсвэл үзээгүй") +
        statCard("Зөв хариултын хувь", snapshot.correct + snapshot.wrong ? snapshot.accuracy + "%" : "—", snapshot.correct + " зөв · " + snapshot.wrong + " буруу") +
      "</section>" +

      '<section class="dash-grid">' +
        '<div class="card progress-card">' +
          '<div class="ring" style="--p:' + percent + '">' +
            '<div class="ring-inner"><strong>' + percent + '%</strong><span>бэлтгэл</span></div>' +
          "</div>" +
          '<div class="progress-copy">' +
            '<p class="eyebrow">Ерөнхий ахиц</p>' +
            "<h2>Бэлтгэлийн түвшин</h2>" +
            "<p>" + mastered + " / " + total + " асуултыг цээжсэн. " + due + " асуулт давталт хүлээж байна.</p>" +
            '<div class="progress-actions">' +
              '<a class="btn btn-primary" href="#/study">' + icon("study") + " Үргэлжлүүлэх</a>" +
              '<a class="btn btn-secondary" href="#/cards">' + icon("cards") + " Флаш карт</a>" +
            "</div>" +
            (last ? '<p class="fineprint">Сүүлд: ' + escapeHtml(last.question.prompt.slice(0, 70)) + (last.question.prompt.length > 70 ? "…" : "") + "</p>" : "") +
          "</div>" +
        "</div>" +

        '<div class="card">' +
          '<div class="card-head"><h2>Шалгалтын дундаж</h2><a class="link" href="#/stats">Дэлгэрэнгүй →</a></div>' +
          (average === null
            ? '<p class="muted">Одоогоор шалгалт өгөөгүй байна.</p>'
            : '<div class="average-score"><strong>' + average + '%</strong><span>' + userExams().length + " шалгалтын дундаж</span></div>") +
          '<div class="mini-stats">' +
            "<div><strong>" + snapshot.favorites + "</strong><span>дуртай</span></div>" +
            "<div><strong>" + mistakeQuestions().length + "</strong><span>алдааны санд</span></div>" +
            "<div><strong>" + formatDuration(userSeconds()) + "</strong><span>суралцсан</span></div>" +
          "</div>" +
        "</div>" +
      "</section>";
  }

  /* =========================================================
     6. Суралцах
     ========================================================= */

  function buildRoundPool(pool, size, round) {
    const target = Math.min(size || pool.length, pool.length);
    if (!round || round <= 1 || target >= pool.length) {
      return target >= pool.length ? shuffle(pool.slice()) : pickSmart(pool, target);
    }

    const effectiveStrength = function (q) {
      const p = peekProgress(q.id);
      return p ? (p.strength || 0) : 2.5;
    };
    const sorted = pool.slice().sort(function (a, b) {
      const sa = effectiveStrength(a);
      const sb = effectiveStrength(b);
      if (sa !== sb) return sa - sb;
      const ma = isMistake(a) ? 0 : 1;
      const mb = isMistake(b) ? 0 : 1;
      if (ma !== mb) return ma - mb;
      const ta = (peekProgress(a.id) || {}).lastReviewed || 0;
      const tb = (peekProgress(b.id) || {}).lastReviewed || 0;
      return ta - tb;
    });

    const weakCount = Math.min(target, Math.ceil(target * 0.7));
    const weak = sorted.slice(0, weakCount);
    const rest = sorted.slice(weakCount);
    const extra = pickSmart(rest, Math.min(target - weak.length, rest.length));
    return weak.concat(extra);
  }

  function startStudySession(courseOrPool, size, round) {
    let picked;
    let courseId = "all";
    let sessionSize = size;

    if (Array.isArray(courseOrPool)) {
      picked = shuffle(courseOrPool.slice());
      courseId = "mistakes";
      sessionSize = picked.length;
      round = 1;
    } else {
      courseId = courseOrPool || "all";
      const pool = BANK.filter(function (q) {
        return courseId === "all" || q.courseId === courseId;
      });
      picked = buildRoundPool(pool, sessionSize, round || 1);
    }

    studyState = {
      courseId: courseId,
      round: round || 1,
      size: sessionSize,
      items: picked.map(function (q) { return { qid: q.id, revealed: false, result: null, rating: null }; }),
      index: 0,
      finished: false
    };
  }

  function renderStudySetup() {
    const courses = COURSES.filter(function (c) {
      return !HIDDEN_COURSES.has(c.id) && BANK.some(function (q) { return q.courseId === c.id; });
    });
    const options = [{ id: "all", title: "Бүх хичээл", count: BANK.length }].concat(courses.map(function (c) {
      return {
        id: c.id,
        title: c.title,
        count: BANK.filter(function (q) { return q.courseId === c.id; }).length
      };
    }));
    if (!options.some(function (o) { return o.id === studyPickCourseId; })) studyPickCourseId = "all";

    const savedSize = Number(state.settings.studySize) || 10;
    const selectedSize = [5, 10, 20].indexOf(savedSize) !== -1 ? savedSize : 10;

    mainEl.innerHTML =
      pageHead("Суралцах", "Хичээлээ сонгоно уу", "Хичээл болон асуултын тоогоо сонгоод эхлэнэ үү.") +
      '<section class="card study-setup">' +
        "<h2>Хичээл</h2>" +
        '<div class="course-pick-list">' +
          options.map(function (o) {
            return '<button class="course-pick' + (o.id === studyPickCourseId ? " is-selected" : "") + '" type="button" data-action="study-pick-course" data-course="' + escapeHtml(o.id) + '">' +
              "<span>" + escapeHtml(o.title) + "</span>" +
              "<small>" + o.count + " асуулт</small>" +
            "</button>";
          }).join("") +
        "</div>" +
        '<div class="form-grid">' +
          '<label class="field"><span>Асуултын тоо</span><select id="studySizeSelect" class="select">' +
            [5, 10, 20].map(function (n) {
              return '<option value="' + n + '"' + (selectedSize === n ? " selected" : "") + ">" + n + " асуулт</option>";
            }).join("") +
            '<option value="all">Бүгд</option>' +
          "</select></label>" +
        "</div>" +
        '<button class="btn btn-primary btn-lg" type="button" data-action="study-start">' + icon("play") + " Эхлэх</button>" +
      "</section>";
  }

  function renderStudy() {
    if (studyState && studyState.items && studyState.items.length) {
      renderStudyView();
      return;
    }
    renderStudySetup();
  }

  function studyAnswerBlock(q) {
    return '<div class="answer-box">' +
      '<p class="answer-label">Хариулт</p>' +
      '<div class="answer-text">' + escapeHtml(q.answer).replace(/\n/g, "<br>") + "</div>" +
      (q.explanation ? '<p class="answer-note">' + escapeHtml(q.explanation) + "</p>" : "") +
    "</div>";
  }

  function renderStudyView() {
    if (!studyState) return;

    if (studyState.finished) {
      const good = studyState.items.filter(function (i) { return i.rating != null && i.rating >= 4; }).length;
      const mid = studyState.items.filter(function (i) { return i.rating === 3; }).length;
      const weak = studyState.items.filter(function (i) { return i.rating != null && i.rating <= 2; }).length;
      const unrated = studyState.items.length - good - mid - weak;
      mainEl.innerHTML = pageHead("Суралцах", "Сесс дууслаа", (studyState.round > 1 ? studyState.round + " дахь давталт дууслаа. " : "") + "Дараагийн давталтад сул асуултуудыг эхэнд тавина.") +
        '<div class="card session-result">' +
          '<div class="result-big"><strong>' + good + " / " + studyState.items.length + "</strong><span>сайн мэдсэн</span></div>" +
          '<div class="mini-stats">' +
            "<div><strong>" + good + "</strong><span>сайн (4–5)</span></div>" +
            "<div><strong>" + mid + "</strong><span>дунд (3)</span></div>" +
            "<div><strong>" + weak + "</strong><span>сул (1–2)</span></div>" +
            "<div><strong>" + unrated + "</strong><span>үнэлээгүй</span></div>" +
          "</div>" +
          '<div class="progress-actions">' +
            '<button class="btn btn-primary" type="button" data-action="study-again-round">Дахин суралцах</button>' +
            '<button class="btn btn-secondary" type="button" data-action="study-setup">Хичээл сонгох</button>' +
          "</div>" +
        "</div>";
      return;
    }

    const item = studyState.items[studyState.index];
    const q = findQuestion(item.qid);
    if (!q) return;
    const p = peekProgress(q.id);
    const favorite = !!(p && p.favorite);
    const marked = item.rating != null;
    const percent = Math.round((studyState.index / studyState.items.length) * 100);

    mainEl.innerHTML =
      pageHead("Суралцах", "Асуулт давтах", "Эхлээд хариултаа бодоод, дараа нь хариултыг нээж өөрийгөө үнэлээрэй.",
        '<button class="btn btn-ghost" type="button" data-action="study-shuffle">' + icon("shuffle") + " Холих</button>" +
        '<button class="btn btn-ghost" type="button" data-action="study-setup">' + icon("study") + " Хичээл сонгох</button>") +

      '<div class="session-meta"><span>Асуулт ' + (studyState.index + 1) + " / " + studyState.items.length + "</span><span>" + percent + "%</span></div>" +
      '<div class="bar"><span style="width:' + percent + '%"></span></div>' +

      '<article class="card q-card">' +
        '<div class="q-meta">' +
          "<span>№" + q.number + "</span>" +
          chip(q.course) +
          chip(q.topic, "soft") +
          (marked ? '<span class="badge ' + (item.rating >= 4 ? "badge-ok" : item.rating === 3 ? "badge-pending" : "badge-bad") + '">' + item.rating + "/5</span>" : "") +
        "</div>" +
        '<h2 class="q-prompt">' + escapeHtml(q.prompt) + "</h2>" +
        (q.type === "choice" && item.revealed ? staticOptions(q, null) : "") +
        (item.revealed ? studyAnswerBlock(q) : '<p class="hint">Хариултаа бодсоны дараа «Хариулт харах» дарна уу.</p>') +
        '<div class="q-toolbar">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="favorite" data-qid="' + escapeHtml(q.id) + '" aria-pressed="' + favorite + '">' +
            '<span class="' + (favorite ? "is-fav" : "") + '">' + icon("star") + "</span> " + (favorite ? "Дуртай" : "Дуртайд") +
          "</button>" +
          '<span class="spacer"></span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="study-prev" ' + (studyState.index === 0 ? "disabled" : "") + ">" + icon("left") + " Өмнөх</button>" +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="study-next" ' + (studyState.index >= studyState.items.length - 1 ? "disabled" : "") + ">Дараах " + icon("right") + "</button>" +
        "</div>" +
        '<div class="q-actions">' +
          (marked
            ? '<button class="btn btn-primary" type="button" data-action="study-next">Дараах асуулт ' + icon("right") + "</button>"
            : item.revealed
              ? '<div class="study-ratings" role="group" aria-label="Хэр сайн мэдэж байгаагаа 1-5 үнэлэх">' +
                  [1, 2, 3, 4, 5].map(function (v) {
                    const labels = { 1: "Муу", 2: "Сул", 3: "Дунд", 4: "Сайн", 5: "Маш сайн" };
                    return '<button class="rating-btn rating-' + v + '" type="button" data-action="study-rate" data-rating="' + v + '" aria-label="' + v + " - " + labels[v] + '">' +
                      "<b>" + v + "</b><span>" + labels[v] + "</span>" +
                    "</button>";
                  }).join("") +
                "</div>" +
                '<p class="study-rate-hint">Хэр сайн мэдэж байгаагаа сонгоно уу</p>'
              : '<button class="btn btn-primary btn-lg" type="button" data-action="study-reveal">Хариулт харах</button>') +
        "</div>" +
      "</article>";
  }

  function staticOptions(q, selected) {
    return '<div class="option-list static">' + q.options.map(function (option, index) {
      let className = "option";
      if (index === q.correctIndex) className += " is-correct";
      else if (index === selected) className += " is-wrong";
      else className += " is-dimmed";
      return '<div class="' + className + '">' +
        '<span class="option-letter">' + String.fromCharCode(0x410 + index) + "</span>" +
        '<span class="option-text">' + escapeHtml(option) + "</span>" +
      "</div>";
    }).join("") + "</div>";
  }

  function rateStudy(rating) {
    if (!studyState || studyState.finished) return;
    const value = clamp(Math.round(Number(rating) || 0), 1, 5);
    const item = studyState.items[studyState.index];
    if (!item || item.rating != null) return;
    const q = findQuestion(item.qid);
    if (!q) return;

    item.rating = value;
    item.result = value >= 4 ? "correct" : value === 3 ? "partial" : "wrong";
    item.revealed = true;
    applyRating(q, value, "study");
    addActivity({
      type: value >= 4 ? "study" : "mistake",
      title: "Суралцах · үнэлгээ " + value + "/5",
      detail: q.course + " · " + q.prompt.slice(0, 50)
    });
    flushStudyTime();
    save();

    if (studyState.index < studyState.items.length - 1) {
      studyState.index += 1;
      renderStudyView();
    } else {
      studyState.finished = true;
      renderStudyView();
    }
  }

  function moveStudy(delta) {
    if (!studyState) return;
    studyState.index = clamp(studyState.index + delta, 0, studyState.items.length - 1);
    renderStudyView();
  }

  function shuffleStudyRemaining() {
    if (!studyState) return;
    const rest = studyState.items.slice(studyState.index);
    shuffle(rest);
    studyState.items = studyState.items.slice(0, studyState.index).concat(rest);
    renderStudyView();
  }

  /* =========================================================
     6Б. Аман шалгалт
     ========================================================= */

  function startOralSession() {
    const size = Math.max(1, Number(state.settings.studySize) || 10);
    const pool = mainQuestions();
    const picked = pickSmart(pool, Math.min(size, pool.length));
    oralState = {
      items: picked.map(function (q) {
        return { qid: q.id, transcript: "", analysis: null, applied: false, grade: null };
      }),
      index: 0,
      finished: false
    };
  }

  function renderOral() {
    if (!oralState || oralState.finished) startOralSession();
    renderOralView();
  }

  function oralFeedbackHtml(q, analysis) {
    if (!analysis) return "";
    const kind = analysis.status;
    const title = kind === "correct" ? "Зөв байна!" : kind === "partial" ? "Дутуу байна" : "Буруу байна";
    let html = '<div class="oral-feedback is-' + kind + '">' +
      '<div class="oral-feedback-head"><strong>' + title + "</strong>" +
      (analysis.isChoice ? "" : "<span>Таарсан хувь: " + analysis.score + "%</span>") +
      "</div>";
    if (analysis.comment) html += "<p>" + escapeHtml(analysis.comment) + "</p>";
    html += '<p class="muted">' + (analysis.source === "ai" ? "AI шинжилгээ (үнэгүй API)" : "Локал шинжилгээ") + "</p>";

    if (kind !== "correct" && analysis.missingItems && analysis.missingItems.length) {
      html += "<p>" + (kind === "partial" ? "Дутуу хэсгүүд:" : "Дутуу / буруу хэсгүүд:") + "</p><ul>" +
        analysis.missingItems.map(function (item) { return "<li>" + escapeHtml(item) + "</li>"; }).join("") +
      "</ul>";
    }
    if (kind === "wrong" && analysis.isChoice && analysis.chosenIndex >= 0) {
      html += '<p class="muted">Таны хэлсэн сонголт: ' + escapeHtml(q.options[analysis.chosenIndex]) + "</p>";
    } else if (kind === "wrong" && analysis.extraWords && analysis.extraWords.length) {
      html += '<p class="muted">Хариултад таарсангүй: ' + escapeHtml(analysis.extraWords.join(", ")) + "</p>";
    }
    html += "</div>";
    html += studyAnswerBlock(q);
    return html;
  }

  function renderOralView() {
    if (!oralState) return;

    if (oralState.finished) {
      const known = oralState.items.filter(function (i) { return i.grade === "correct"; }).length;
      const again = oralState.items.filter(function (i) { return i.grade === "wrong"; }).length;
      mainEl.innerHTML = pageHead("Аман шалгалт", "Сесс дууслаа", "Амаар хариулж шалгуулсан дүнг доор харна уу.") +
        '<div class="card session-result">' +
          '<div class="result-big"><strong>' + known + " / " + oralState.items.length + "</strong><span>зөв</span></div>" +
          '<div class="mini-stats">' +
            "<div><strong>" + known + "</strong><span>зөв</span></div>" +
            "<div><strong>" + again + "</strong><span>буруу / дутуу</span></div>" +
            "<div><strong>" + (oralState.items.length - known - again) + "</strong><span>шалгаагүй</span></div>" +
          "</div>" +
          '<div class="progress-actions">' +
            '<button class="btn btn-primary" type="button" data-action="oral-new">Шинэ сесс</button>' +
            '<a class="btn btn-secondary" href="#/mistakes">Алдааны сан</a>' +
          "</div>" +
        "</div>";
      return;
    }

    const item = oralState.items[oralState.index];
    const q = findQuestion(item.qid);
    if (!q) return;
    const p = peekProgress(q.id);
    const favorite = !!(p && p.favorite);
    const percent = Math.round((oralState.index / oralState.items.length) * 100);
    const isLast = oralState.index >= oralState.items.length - 1;

    mainEl.innerHTML =
      pageHead("Аман шалгалт", "Амаар хариулах", "Микрофон дарж хариулна уу. Текстэд буулгасны дараа «Шалгах» дарж дүнгээ үзнэ.",
        '<button class="btn btn-ghost" type="button" data-action="oral-new">' + icon("shuffle") + " Шинэ сесс</button>") +

      '<div class="session-meta"><span>Асуулт ' + (oralState.index + 1) + " / " + oralState.items.length + "</span><span>" + percent + "%</span></div>" +
      '<div class="bar"><span style="width:' + percent + '%"></span></div>' +

      '<article class="card q-card">' +
        '<div class="q-meta">' +
          "<span>№" + q.number + "</span>" +
          chip(q.course) +
          chip(q.topic, "soft") +
          (item.grade ? '<span class="badge ' + (item.grade === "correct" ? "badge-ok" : "badge-bad") + '">' + (item.grade === "correct" ? "Зөв" : "Дахин") + "</span>" : "") +
        "</div>" +
        '<h2 class="q-prompt">' + escapeHtml(q.prompt) + "</h2>" +
        (q.type === "choice" ? staticOptions(q, null) : "") +

        '<div class="oral-mic-wrap">' +
          '<button class="mic-btn" id="oralMicBtn" type="button" data-action="oral-mic" aria-pressed="false" aria-label="Микрофон асаах/унтраах">' + icon("mic") + "</button>" +
          '<p class="oral-status" id="oralStatus">Микрофоныг дараад хариулна уу</p>' +
        "</div>" +

        '<label class="field"><span>Хариулт (текст)</span><textarea id="oralText" class="textarea" rows="5" placeholder="Микрофоноор хэлэх эсвэл энд бичнэ үү…">' + escapeHtml(item.transcript) + "</textarea></label>" +

        '<div class="q-actions">' +
          (item.analysis
            ? '<button class="btn btn-secondary" type="button" data-action="oral-retry">↻ Дахин хэлэх</button>' +
              '<button class="btn btn-primary" type="button" data-action="oral-next">' + (isLast ? "Дүн харах" : "Дараах асуулт →") + "</button>"
            : (item.checking
              ? '<button class="btn btn-primary btn-lg" type="button" disabled>Шалгаж байна…</button>'
              : '<button class="btn btn-primary btn-lg" type="button" data-action="oral-check">' + icon("check") + " Шалгах</button>")) +
        "</div>" +

        oralFeedbackHtml(q, item.analysis) +

        '<div class="q-toolbar">' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="favorite" data-qid="' + escapeHtml(q.id) + '" aria-pressed="' + favorite + '">' +
            '<span class="' + (favorite ? "is-fav" : "") + '">' + icon("star") + "</span> " + (favorite ? "Дуртай" : "Дуртайд") +
          "</button>" +
          '<span class="spacer"></span>' +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="oral-prev" ' + (oralState.index === 0 ? "disabled" : "") + ">" + icon("left") + " Өмнөх</button>" +
          '<button class="btn btn-ghost btn-sm" type="button" data-action="oral-next" ' + (isLast ? "disabled" : "") + ">Дараах " + icon("right") + "</button>" +
        "</div>" +
      "</article>";
  }

  function updateOralMicUI() {
    const btn = document.getElementById("oralMicBtn");
    if (btn) {
      btn.classList.toggle("is-listening", oralListening);
      btn.setAttribute("aria-pressed", String(oralListening));
    }
    const statusEl = document.getElementById("oralStatus");
    if (statusEl) {
      statusEl.textContent = oralListening
        ? "Сонсож байна… яриарай. Дуусгахын тулд микрофон дахин дарна уу."
        : "Микрофоныг дараад хариулна уу";
    }
  }

  function stopOralListening() {
    if (oralRecognition) {
      try { oralRecognition.stop(); } catch (error) { /* ignore */ }
    }
    oralListening = false;
    updateOralMicUI();
  }

  function toggleOralMic() {
    if (oralListening) {
      stopOralListening();
      return;
    }
    if (!oralState || oralState.finished) return;

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast("Энэ хөтөч дуу хоолойн танихыг дэмждэггүй. Текстээр бичиж шалгаарай.");
      const ta = document.getElementById("oralText");
      if (ta) ta.focus();
      return;
    }

    const item = oralState.items[oralState.index];
    let finalText = item.transcript ? item.transcript.trim() : "";

    try {
      const rec = new SR();
      rec.lang = "mn-MN";
      rec.interimResults = true;
      rec.continuous = true;
      rec.maxAlternatives = 1;

      rec.onresult = function (event) {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const txt = res[0] ? res[0].transcript : "";
          if (res.isFinal) {
            finalText = (finalText ? finalText + " " : "") + txt.trim();
          } else {
            interim += txt;
          }
        }
        const display = (finalText + (interim ? (finalText ? " " : "") + interim : "")).trim();
        item.transcript = display;
        const ta = document.getElementById("oralText");
        if (ta) ta.value = display;
      };

      rec.onerror = function (event) {
        oralListening = false;
        updateOralMicUI();
        const err = event && event.error ? event.error : "";
        if (err === "not-allowed" || err === "service-not-allowed") {
          toast("Микрофон ашиглах зөвшөөрөл хэрэгтэй байна");
        } else if (err === "no-speech") {
          toast("Дуу хоолой сонсогдоогүй байна. Дахин оролдоно уу.");
        } else if (err === "network") {
          toast("Дуу хоолой таних үйлчилгээ ажилласангүй. Текстээр бичиж шалгаарай.");
        } else if (err) {
          toast("Дуу хоолойн таних алдаа гарлаа. Текстээр бичиж шалгаарай.");
        }
      };

      rec.onend = function () {
        oralListening = false;
        updateOralMicUI();
      };

      oralRecognition = rec;
      rec.start();
      oralListening = true;
      updateOralMicUI();
    } catch (error) {
      oralListening = false;
      updateOralMicUI();
      toast("Микрофон эхлүүлж чадсангүй. Текстээр бичиж шалгаарай.");
    }
  }

  async function checkOral() {
    if (!oralState || oralState.finished) return;
    stopOralListening();
    const sessionRef = oralState;
    const item = oralState.items[oralState.index];
    if (item.checking) return;
    const ta = document.getElementById("oralText");
    if (ta) item.transcript = ta.value;
    const text = (item.transcript || "").trim();
    if (!text) {
      toast("Эхлээд хариулна уу");
      if (ta) ta.focus();
      return;
    }
    const q = findQuestion(item.qid);
    if (!q) return;

    item.checking = true;
    item.analysis = null;
    renderOralView();

    let analysis = null;
    try {
      analysis = await gradeOralWithAI(q, text);
    } catch (error) {
      analysis = null;
    }
    if (!analysis) {
      analysis = analyzeOral(q, text);
      analysis.source = "local";
    }
    item.checking = false;
    if (oralState !== sessionRef) return;

    item.analysis = analysis;

    if (!item.applied) {
      item.applied = true;
      item.grade = analysis.status === "correct" ? "correct" : "wrong";
      applyResult(q, item.grade === "correct", "oral");
      addActivity({
        type: item.grade === "correct" ? "study" : "mistake",
        title: item.grade === "correct" ? "Аман шалгалт · зөв" : "Аман шалгалт · буруу",
        detail: q.course + " · " + q.prompt.slice(0, 50)
      });
      flushStudyTime();
      save();
    }
    renderOralView();
  }

  function retryOralAnswer() {
    if (!oralState) return;
    stopOralListening();
    const item = oralState.items[oralState.index];
    item.transcript = "";
    item.analysis = null;
    item.checking = false;
    renderOralView();
    const ta = document.getElementById("oralText");
    if (ta) ta.focus();
  }

  function moveOral(delta) {
    if (!oralState) return;
    stopOralListening();
    if (delta > 0 && oralState.index >= oralState.items.length - 1) {
      oralState.finished = true;
    } else {
      oralState.index = clamp(oralState.index + delta, 0, oralState.items.length - 1);
    }
    renderOralView();
  }

  /* =========================================================
     7. Флаш карт
     ========================================================= */

  function startFlashSession() {
    const pool = mainQuestions();
    const size = Math.min(Math.max(1, Number(state.settings.studySize) || 10), pool.length);
    const picked = pickSmart(pool, size);
    flashState = {
      items: picked.map(function (q) { return { qid: q.id, flipped: false, result: null }; }),
      index: 0,
      finished: false
    };
  }

  function renderCards() {
    if (!flashState || flashState.finished) startFlashSession();
    renderFlashView();
  }

  function renderFlashView() {
    if (!flashState) return;

    if (flashState.finished) {
      const known = flashState.items.filter(function (i) { return i.result === "correct"; }).length;
      const again = flashState.items.filter(function (i) { return i.result === "wrong"; }).length;
      mainEl.innerHTML = pageHead("Флаш карт", "Эргэлт дууслаа", "Мэдсэн эсэхээ тэмдэглэснээр дараагийн давтлагад тохирно.") +
        '<div class="card session-result">' +
          '<div class="result-big"><strong>' + known + " / " + flashState.items.length + "</strong><span>мэдсэн</span></div>" +
          '<div class="mini-stats">' +
            "<div><strong>" + known + "</strong><span>мэдсэн</span></div>" +
            "<div><strong>" + again + "</strong><span>дахин</span></div>" +
            "<div><strong>" + (flashState.items.length - known - again) + "</strong><span>тэмдэглээгүй</span></div>" +
          "</div>" +
          '<div class="progress-actions"><button class="btn btn-primary" type="button" data-action="flash-new">Шинэ эргэлт</button><a class="btn btn-secondary" href="#/mistakes">Алдааны сан</a></div>' +
        "</div>";
      return;
    }

    const item = flashState.items[flashState.index];
    const q = findQuestion(item.qid);
    if (!q) return;
    const p = peekProgress(q.id);
    const favorite = !!(p && p.favorite);
    const text = item.flipped ? q.answer : q.prompt;
    const long = text.length > 120;

    mainEl.innerHTML =
      pageHead("Флаш карт", "Идэвхтэй цээжлэлт", "Картыг дарж эргүүлээд, мэдсэн эсэхээ тэмдэглээрэй.",
        '<button class="btn btn-ghost" type="button" data-action="flash-new">' + icon("shuffle") + " Шинэ эргэлт</button>") +

      '<div class="session-meta"><span>Карт ' + (flashState.index + 1) + " / " + flashState.items.length + "</span><span>" + chip(q.course) + "</span></div>" +

      '<button class="flashcard-big' + (item.flipped ? " is-flipped" : "") + '" type="button" data-action="flash-flip" aria-pressed="' + item.flipped + '">' +
        '<span class="flash-side">' + (item.flipped ? "Хариулт" : "Асуулт") + "</span>" +
        '<span class="flash-text' + (long ? " is-long" : "") + '">' + escapeHtml(text) + "</span>" +
        '<span class="flash-hint">' + (item.flipped ? "Дарж асуулт руу буцах" : "Дарж хариултыг харах") + "</span>" +
      "</button>" +

      '<div class="q-toolbar center">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="favorite" data-qid="' + escapeHtml(q.id) + '" aria-pressed="' + favorite + '">' +
          '<span class="' + (favorite ? "is-fav" : "") + '">' + icon("star") + "</span> " + (favorite ? "Дуртай" : "Дуртайд") +
        "</button>" +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="flash-prev" ' + (flashState.index === 0 ? "disabled" : "") + ">" + icon("left") + " Өмнөх</button>" +
        '<button class="btn btn-ghost btn-sm" type="button" data-action="flash-next" ' + (flashState.index >= flashState.items.length - 1 ? "disabled" : "") + ">Дараах " + icon("right") + "</button>" +
      "</div>" +

      (item.flipped
        ? '<div class="q-actions">' +
            '<button class="btn btn-secondary" type="button" data-action="flash-again">↻ Дахин</button>' +
            '<button class="btn btn-primary" type="button" data-action="flash-known">✓ Мэдсэн</button>' +
          "</div>"
        : "");
  }

  function markFlash(correct) {
    if (!flashState || flashState.finished) return;
    const item = flashState.items[flashState.index];
    if (item.result) return;
    const q = findQuestion(item.qid);
    if (!q) return;
    item.result = correct ? "correct" : "wrong";
    applyResult(q, correct, "flash");
    addActivity({
      type: correct ? "flash" : "mistake",
      title: correct ? "Флаш карт мэдсэн" : "Флаш карт дахин",
      detail: q.course + " · " + q.prompt.slice(0, 50)
    });
    flushStudyTime();
    save();
    if (flashState.index < flashState.items.length - 1) {
      flashState.index += 1;
      renderFlashView();
    } else {
      flashState.finished = true;
      renderFlashView();
    }
  }

  function moveFlash(delta) {
    if (!flashState) return;
    flashState.index = clamp(flashState.index + delta, 0, flashState.items.length - 1);
    renderFlashView();
  }

  /* =========================================================
     8. Шалгалт
     ========================================================= */

  function examPool(scope, type) {
    return BANK.filter(function (q) {
      if (q.detail) return false;
      if (scope !== "all" && q.courseId !== scope) return false;
      if (type === "choice" && q.type !== "choice") return false;
      if (type === "short" && q.type !== "short") return false;
      return true;
    });
  }

  function renderExam() {
    if (examState && examState.finished) { renderExamResult(); return; }
    if (examState) { renderExamRun(); return; }
    renderExamSetup();
  }

  function renderExamSetup() {
    const settings = state.settings;
    const courseOptions = [{ id: "all", title: "Бүх хичээл" }].concat(COURSES.filter(function (c) { return !HIDDEN_COURSES.has(c.id); }).map(function (c) { return { id: c.id, title: c.title }; }));
    const countValues = [5, 10, 20, 30];
    const currentCount = settings.examCount === "all" ? "all" : Number(settings.examCount);
    if (currentCount !== "all" && currentCount > 0 && !countValues.includes(currentCount)) countValues.push(currentCount);
    countValues.sort(function (a, b) { return a - b; });
    const minuteValues = [0, 10, 20, 30, 45, 60];
    const currentMinutes = Number(settings.examMinutes);
    if (!minuteValues.includes(currentMinutes)) minuteValues.push(currentMinutes);
    minuteValues.sort(function (a, b) { return a - b; });

    mainEl.innerHTML =
      pageHead("Шалгалт", "Шалгалт өгөх", "Бодит шалгалтын орчныг дуурайлган, цагтайгаар өөрийгөө сорьё.") +
      '<div class="exam-layout">' +
        '<section class="card exam-setup">' +
          "<h2>Тохиргоо</h2>" +
          '<div class="form-grid">' +
            '<label class="field"><span>Хичээл</span><select id="examScope">' +
              courseOptions.map(function (c) { return '<option value="' + escapeHtml(c.id) + '">' + escapeHtml(c.title) + "</option>"; }).join("") +
            "</select></label>" +
            '<label class="field"><span>Асуултын тоо</span><select id="examCount">' +
              countValues.map(function (n) { return '<option value="' + n + '"' + (currentCount === n ? " selected" : "") + ">" + n + " асуулт</option>"; }).join("") +
              '<option value="all"' + (currentCount === "all" ? " selected" : "") + ">Бүгд</option>" +
            "</select></label>" +
            '<label class="field"><span>Хугацаа</span><select id="examMinutes">' +
              minuteValues.map(function (n) { return '<option value="' + n + '"' + (currentMinutes === n ? " selected" : "") + ">" + (n === 0 ? "Хугацаагүй" : n + " минут") + "</option>"; }).join("") +
            "</select></label>" +
            '<label class="field"><span>Асуултын төрөл</span><select id="examType">' +
              '<option value="all">Бүгд</option><option value="choice">Сонголттой</option><option value="short">Богино хариулт</option>' +
            "</select></label>" +
          "</div>" +
          '<p class="hint">' + BANK.length + " асуултаас санамсаргүй сонгоно. Богино хариултыг шалгалтын дараа өөрөө үнэлэх боломжтой.</p>" +
          '<button class="btn btn-primary btn-lg" type="button" data-action="exam-start">' + icon("play") + " Шалгалт эхлэх</button>" +
        "</section>" +
        '<aside class="card">' +
          '<div class="card-head"><h2>Бэлэн байдал</h2></div>' +
          '<div class="mini-stats vertical">' +
            "<div><strong>" + masteryCount() + " / " + BANK.length + "</strong><span>цээжилсэн</span></div>" +
            "<div><strong>" + dueCount() + "</strong><span>давтах шаардлагатай</span></div>" +
            "<div><strong>" + (averageExamPercent() === null ? "—" : averageExamPercent() + "%") + "</strong><span>шалгалтын дундаж</span></div>" +
          "</div>" +
        "</aside>" +
      "</div>";
  }

  function startExam() {
    const scopeEl = document.getElementById("examScope");
    const countEl = document.getElementById("examCount");
    const minutesEl = document.getElementById("examMinutes");
    const typeEl = document.getElementById("examType");
    const scope = scopeEl ? scopeEl.value : "all";
    const countValue = countEl ? countEl.value : "10";
    const minutes = minutesEl ? Number(minutesEl.value) : 20;
    const type = typeEl ? typeEl.value : "all";

    const pool = examPool(scope, type);
    if (!pool.length) {
      toast("Энэ тохиргоонд асуулт байхгүй");
      return;
    }
    const count = countValue === "all" ? pool.length : Math.min(Number(countValue) || 10, pool.length);
    const questions = shuffle(pool.slice()).slice(0, count);

    state.settings.examCount = countValue === "all" ? "all" : Number(countValue);
    state.settings.examMinutes = minutes;
    save();

    examState = {
      questions: questions,
      answers: {},
      index: 0,
      startedAt: Date.now(),
      endsAt: minutes > 0 ? Date.now() + minutes * 60000 : null,
      minutes: minutes,
      scopeLabel: scope === "all" ? "Бүх хичээл" : (COURSE_TITLES.get(scope) || "Хичээл"),
      finished: false,
      results: null,
      historyId: null,
      seconds: 0
    };

    startExamTimer();
    renderExamRun();
  }

  function startExamTimer() {
    stopExamTimer();
    updateTimerDisplay();
    if (!examState || !examState.endsAt) return;
    examTimer = window.setInterval(function () {
      if (!examState || examState.finished) { stopExamTimer(); return; }
      const left = examState.endsAt - Date.now();
      if (left <= 0) {
        stopExamTimer();
        updateTimerDisplay();
        finishExam(true);
        return;
      }
      updateTimerDisplay();
    }, 1000);
  }

  function stopExamTimer() {
    if (examTimer) {
      window.clearInterval(examTimer);
      examTimer = null;
    }
  }

  function updateTimerDisplay() {
    const el = document.getElementById("examTimer");
    if (!el || !examState) return;
    el.textContent = examState.endsAt ? formatClock(examState.endsAt - Date.now()) : "∞";
    el.classList.toggle("is-low", !!(examState.endsAt && examState.endsAt - Date.now() < 60000));
  }

  function examHasAnswer(q) {
    if (!examState) return false;
    const answer = examState.answers[q.id];
    if (q.type === "choice") return Number.isInteger(answer);
    return typeof answer === "string" && answer.trim().length > 0;
  }

  function renderExamRun() {
    if (!examState || examState.finished) return;
    const total = examState.questions.length;
    const q = examState.questions[examState.index];
    const answered = examState.questions.filter(examHasAnswer).length;
    const progress = Math.round(((examState.index + 1) / total) * 100);
    const userAnswer = examState.answers[q.id];

    mainEl.innerHTML =
      '<div class="exam-top card">' +
        '<div class="exam-timer"><span class="muted">Үлдсэн хугацаа</span><strong id="examTimer">' + (examState.endsAt ? formatClock(examState.endsAt - Date.now()) : "∞") + "</strong></div>" +
        '<div class="exam-progress"><span class="muted">Хариулсан</span><strong id="examAnswered">' + answered + " / " + total + "</strong></div>" +
        '<button class="btn btn-danger" type="button" data-action="exam-finish">Дуусгах</button>' +
      "</div>" +

      '<div class="session-meta"><span>Асуулт ' + (examState.index + 1) + " / " + total + "</span><span>" + escapeHtml(examState.scopeLabel) + "</span></div>" +
      '<div class="bar"><span style="width:' + progress + '%"></span></div>' +

      '<article class="card q-card">' +
        '<div class="q-meta">' +
          "<span>№" + q.number + "</span>" +
          chip(q.course) +
          chip(q.topic, "soft") +
          '<span class="badge">' + (q.type === "choice" ? "Сонголттой" : "Богино хариулт") + "</span>" +
        "</div>" +
        '<h2 class="q-prompt">' + escapeHtml(q.prompt) + "</h2>" +
        (q.type === "choice"
          ? '<div class="option-list">' + q.options.map(function (option, index) {
              let className = "option";
              if (Number.isInteger(userAnswer)) {
                if (index === userAnswer) className += " is-selected";
              }
              return '<button class="' + className + '" type="button" data-action="exam-answer" data-index="' + index + '">' +
                '<span class="option-letter">' + String.fromCharCode(0x410 + index) + "</span>" +
                '<span class="option-text">' + escapeHtml(option) + "</span>" +
              "</button>";
            }).join("") + "</div>"
          : '<label class="field"><span>Таны хариулт</span><textarea id="examAnswerInput" class="textarea" rows="5" placeholder="Хариултаа энд бичнэ үү…">' + escapeHtml(typeof userAnswer === "string" ? userAnswer : "") + "</textarea></label>") +
        '<div class="exam-controls">' +
          '<button class="btn btn-ghost" type="button" data-action="exam-prev" ' + (examState.index === 0 ? "disabled" : "") + ">" + icon("left") + " Өмнөх</button>" +
          '<button class="btn btn-ghost" type="button" data-action="exam-skip">Алгасах</button>' +
          '<button class="btn btn-secondary" type="button" data-action="exam-next" ' + (examState.index >= total - 1 ? "disabled" : "") + ">Дараах " + icon("right") + "</button>" +
        "</div>" +
      "</article>" +

      '<div class="card exam-grid-card">' +
        '<div class="card-head"><h2>Асуултууд</h2><span class="muted">' + answered + " / " + total + " хариулсан</span></div>" +
        '<div class="exam-grid">' + examState.questions.map(function (item, index) {
          const cls = (examHasAnswer(item) ? " is-answered" : "") + (index === examState.index ? " is-current" : "");
          return '<button class="exam-cell' + cls + '" type="button" data-action="exam-jump" data-index="' + index + '">' + (index + 1) + "</button>";
        }).join("") + "</div>" +
      "</div>";
  }

  function refreshExamProgress() {
    if (!examState || examState.finished) return;
    const total = examState.questions.length;
    const answered = examState.questions.filter(examHasAnswer).length;
    const counter = document.getElementById("examAnswered");
    if (counter) counter.textContent = answered + " / " + total;
    const q = examState.questions[examState.index];
    const cell = document.querySelector('.exam-cell[data-index="' + examState.index + '"]');
    if (cell) cell.classList.toggle("is-answered", examHasAnswer(q));
    const gridCount = document.querySelector(".exam-grid-card .muted");
    if (gridCount) gridCount.textContent = answered + " / " + total + " хариулсан";
  }

  function examCounts() {
    const results = (examState && examState.results) || [];
    return {
      total: results.length,
      correct: results.filter(function (r) { return r.correct === true; }).length,
      wrong: results.filter(function (r) { return r.correct === false; }).length,
      pending: results.filter(function (r) { return r.correct === null; }).length
    };
  }

  function finishExam(auto) {
    if (!examState || examState.finished) return;
    const unanswered = examState.questions.filter(function (q) { return !examHasAnswer(q); }).length;
    if (!auto && unanswered > 0 && !window.confirm(unanswered + " асуулт хариулаагүй байна. Шалгалтыг дуусгах уу?")) {
      return;
    }
    stopExamTimer();
    examState.seconds = Math.round((Date.now() - examState.startedAt) / 1000);
    examState.results = examState.questions.map(function (q) {
      const userAnswer = examState.answers[q.id];
      let correct;
      if (q.type === "choice") {
        correct = userAnswer === q.correctIndex;
      } else if (userAnswer == null || !String(userAnswer).trim()) {
        correct = false;
      } else {
        correct = autoGradeShort(String(userAnswer), q.answer);
      }
      return {
        qid: q.id,
        userAnswer: userAnswer == null ? "" : userAnswer,
        correct: correct
      };
    });
    examState.finished = true;

    examState.results.forEach(function (result) {
      if (result.correct === true || result.correct === false) {
        applyResult(findQuestion(result.qid), result.correct, "exam");
      }
    });

    addStudySeconds(examState.seconds);
    const counts = examCounts();
    const entry = {
      id: "exam-" + Date.now(),
      at: Date.now(),
      total: counts.total,
      correct: counts.correct,
      wrong: counts.wrong,
      pending: counts.pending,
      percent: counts.total ? Math.round((counts.correct / counts.total) * 100) : 0,
      seconds: examState.seconds,
      scope: examState.scopeLabel,
      user: currentUser || ""
    };
    state.exams.unshift(entry);
    state.exams = state.exams.slice(0, 200);
    examState.historyId = entry.id;

    addActivity({
      type: "exam",
      title: "Шалгалт өгсөн",
      detail: entry.percent + "% · " + entry.correct + "/" + entry.total
    });
    save();
    if (route === "exam") renderExamResult();
  }

  function syncExamHistory() {
    if (!examState || !examState.historyId) return;
    const entry = state.exams.find(function (item) { return item.id === examState.historyId; });
    if (!entry) return;
    const counts = examCounts();
    entry.correct = counts.correct;
    entry.wrong = counts.wrong;
    entry.pending = counts.pending;
    entry.percent = counts.total ? Math.round((counts.correct / counts.total) * 100) : 0;
    save();
  }

  function gradePending(qid, correct) {
    if (!examState || !examState.results) return;
    const result = examState.results.find(function (item) { return item.qid === qid; });
    if (!result || result.correct !== null) return;
    result.correct = correct;
    applyResult(findQuestion(qid), correct, "exam");
    syncExamHistory();
    renderExamResult();
  }

  function answerLabel(q, value) {
    if (q.type === "choice") {
      return Number.isInteger(value) && q.options[value] != null ? q.options[value] : "Хариулаагүй";
    }
    return value && String(value).trim() ? String(value) : "Хариулаагүй";
  }

  function renderExamResult() {
    if (!examState || !examState.results) return;
    const counts = examCounts();
    const percent = counts.total ? Math.round((counts.correct / counts.total) * 100) : 0;
    const totalQuestions = examState.questions.length;

    mainEl.innerHTML =
      pageHead("Шалгалтын дүн", "Шалгалт дууслаа", "Хариултаа хянаж, богино хариултыг өөрөө үнэлээрэй.",
        '<button class="btn btn-primary" type="button" data-action="exam-new">Шинэ шалгалт</button>') +

      '<section class="card result-hero">' +
        '<div class="result-score"><strong>' + percent + "%</strong><span>" + counts.correct + " / " + totalQuestions + " зөв</span></div>" +
        '<div class="result-metrics">' +
          '<div><strong>' + counts.correct + "</strong><span>зөв</span></div>" +
          '<div><strong>' + counts.wrong + "</strong><span>буруу</span></div>" +
          '<div><strong>' + counts.pending + "</strong><span>хянах</span></div>" +
          '<div><strong>' + formatDuration(examState.seconds) + "</strong><span>хугацаа</span></div>" +
        "</div>" +
        (counts.pending
          ? '<p class="notice">' + counts.pending + " богино хариултыг доор «Зөв / Буруу» товчоор үнэлнэ үү. Оноо шууд шинэчлэгдэнэ.</p>"
          : "") +
      "</section>" +

      '<section class="result-list">' +
        examState.results.map(function (result, index) {
          const q = findQuestion(result.qid);
          if (!q) return "";
          const status = result.correct === true ? "ok" : result.correct === false ? "bad" : "pending";
          const badge = status === "ok" ? "Зөв" : status === "bad" ? "Буруу" : "Хянах";
          return '<details class="card result-item" ' + (status === "pending" ? "open" : "") + ">" +
            "<summary>" +
              '<span class="result-num">' + (index + 1) + "</span>" +
              '<span class="result-prompt">' + escapeHtml(q.prompt) + "</span>" +
              '<span class="badge badge-' + status + '">' + badge + "</span>" +
            "</summary>" +
            '<div class="result-body">' +
              '<p class="muted">№' + q.number + " · " + escapeHtml(q.course) + " · " + escapeHtml(q.topic) + "</p>" +
              "<p><strong>Таны хариулт:</strong> " + escapeHtml(answerLabel(q, result.userAnswer)) + "</p>" +
              "<p><strong>Зөв хариулт:</strong> " + escapeHtml(q.answer) + "</p>" +
              (q.explanation ? '<p class="answer-note">' + escapeHtml(q.explanation) + "</p>" : "") +
              (status === "pending"
                ? '<div class="q-actions">' +
                    '<button class="btn btn-secondary" type="button" data-action="exam-grade" data-qid="' + escapeHtml(q.id) + '" data-grade="wrong">Буруу байсан</button>' +
                    '<button class="btn btn-primary" type="button" data-action="exam-grade" data-qid="' + escapeHtml(q.id) + '" data-grade="correct">Зөв байсан</button>' +
                  "</div>"
                : "") +
            "</div>" +
          "</details>";
        }).join("") +
      "</section>" +

      '<div class="progress-actions">' +
        '<button class="btn btn-primary" type="button" data-action="exam-new">Шинэ шалгалт</button>' +
        '<a class="btn btn-secondary" href="#/mistakes">Алдааны сан</a>' +
      "</div>";
  }

  /* =========================================================
     9. Алдааны сан
     ========================================================= */

  function renderMistakes() {
    const items = mistakeQuestions();
    mainEl.innerHTML =
      pageHead("Алдааны сан", "Давтах асуултууд", "Буруу хариулсан эсвэл «Дахин» гэж тэмдэглэсэн асуултууд энд автоматаар хадгалагдана.",
        items.length ? '<button class="btn btn-primary" type="button" data-action="mistakes-review">Бүгдийг давтах</button>' : "") +
      (items.length
        ? '<div class="mistake-list">' + items.map(function (q) {
            const p = peekProgress(q.id);
            return '<details class="card mistake-item">' +
              "<summary>" +
                '<span class="result-num">№' + q.number + "</span>" +
                '<span class="result-prompt">' + escapeHtml(q.prompt) + "</span>" +
                '<span class="badge badge-bad">' + (p && p.wrong ? p.wrong + " алдаа" : "Дахин") + "</span>" +
              "</summary>" +
              '<div class="result-body">' +
                '<p class="muted">' + escapeHtml(q.course) + " · " + escapeHtml(q.topic) + "</p>" +
                '<div class="answer-box"><p class="answer-label">Хариулт</p><div class="answer-text">' + escapeHtml(q.answer).replace(/\n/g, "<br>") + "</div></div>" +
                '<div class="q-actions">' +
                  '<button class="btn btn-secondary" type="button" data-action="mistake-clear" data-qid="' + escapeHtml(q.id) + '">Мэдсэн гэж тэмдэглэх</button>' +
                  '<button class="btn btn-ghost" type="button" data-action="mistake-single" data-qid="' + escapeHtml(q.id) + '">Энэ асуултыг давтах</button>' +
                "</div>" +
              "</div>" +
            "</details>";
          }).join("") + "</div>"
        : emptyState("check", "Алдааны сан хоосон", "Шалгалт өгөх эсвэл суралцах үед алдсан асуултууд энд автоматаар цуглана."));
  }

  /* =========================================================
     10. Асуултын сан
     ========================================================= */

  function topicOptions(courseId) {
    const seen = new Map();
    BANK.forEach(function (q) {
      if (courseId !== "all" && q.courseId !== courseId) return;
      seen.set(q.courseId + ":" + q.topicId, { id: q.topicId, title: q.topic });
    });
    return Array.from(seen.values());
  }

  function customTopicId(topic) {
    const slug = String(topic || "").trim().toLowerCase()
      .replace(/[\s\/]+/g, "-")
      .replace(/[:#?%"]/g, "")
      .replace(/-+/g, "-");
    return "custom-" + (slug || "topic");
  }

  function populateCorrectOptions(keepIndex) {
    const optionsEl = document.getElementById("cfOptions");
    const correctEl = document.getElementById("cfCorrect");
    if (!optionsEl || !correctEl) return;
    const lines = optionsEl.value.split("\n").map(function (line) { return line.trim(); }).filter(Boolean);
    const previous = keepIndex != null ? keepIndex : Number(correctEl.value);
    correctEl.innerHTML = lines.length
      ? lines.map(function (line, index) {
          return '<option value="' + index + '"' + (index === previous ? " selected" : "") + ">" +
            String.fromCharCode(0x410 + index) + ". " + escapeHtml(line) + "</option>";
        }).join("")
      : '<option value="">Сонголтуудыг эхлээд оруулна уу</option>';
  }

  function syncCustomTypeFields() {
    const typeEl = document.getElementById("cfType");
    if (!typeEl) return;
    const isChoice = typeEl.value === "choice";
    const shortWrap = document.getElementById("cfShortWrap");
    const choiceWrap = document.getElementById("cfChoiceWrap");
    const correctWrap = document.getElementById("cfCorrectWrap");
    if (shortWrap) shortWrap.hidden = isChoice;
    if (choiceWrap) choiceWrap.hidden = !isChoice;
    if (correctWrap) correctWrap.hidden = !isChoice;
  }

  function renderCustomForm() {
    const item = editingCustomId
      ? (state.custom || []).find(function (c) { return c.id === editingCustomId; }) || null
      : null;
    const defaultCourse = COURSES.some(function (c) { return c.id === "samsug"; })
      ? "samsug"
      : (COURSES[0] ? COURSES[0].id : "");
    const selectedCourse = item ? item.courseId : defaultCourse;
    const type = item && item.type === "choice" ? "choice" : "short";
    const options = item && Array.isArray(item.options) ? item.options : [];
    const courseOptionsHtml = COURSES.filter(function (c) { return !HIDDEN_COURSES.has(c.id); }).map(function (c) {
      return '<option value="' + escapeHtml(c.id) + '"' + (c.id === selectedCourse ? " selected" : "") + ">" + escapeHtml(c.title) + "</option>";
    }).join("");
    const correctOptionsHtml = options.length
      ? options.map(function (line, index) {
          return '<option value="' + index + '"' + (item && index === item.correctIndex ? " selected" : "") + ">" +
            String.fromCharCode(0x410 + index) + ". " + escapeHtml(line) + "</option>";
        }).join("")
      : '<option value="">Сонголтуудыг эхлээд оруулна уу</option>';

    return '<section class="card custom-form" id="customFormWrap">' +
      '<div class="card-head"><h2>' + (item ? "Асуултыг засах" : "Шинэ асуулт нэмэх") + "</h2></div>" +
      '<div class="form-grid">' +
        '<label class="field"><span>Хичээл</span><select id="cfCourse" class="select">' + courseOptionsHtml + "</select></label>" +
        '<label class="field"><span>Сэдэв</span><input id="cfTopic" type="text" placeholder="Жишээ: 5 гэм" value="' + escapeHtml(item ? item.topic : "") + '"></label>' +
        '<label class="field"><span>Төрөл</span><select id="cfType" class="select">' +
          '<option value="short"' + (type === "short" ? " selected" : "") + ">Богино хариулт</option>" +
          '<option value="choice"' + (type === "choice" ? " selected" : "") + ">Сонголттой</option>" +
        "</select></label>" +
        '<label class="field" id="cfCorrectWrap"' + (type === "choice" ? "" : " hidden") + '><span>Зөв хариулт</span><select id="cfCorrect" class="select">' + correctOptionsHtml + "</select></label>" +
      "</div>" +
      '<label class="field"><span>Асуулт</span><textarea id="cfPrompt" rows="3" placeholder="Асуултыг энд бичнэ үү…">' + escapeHtml(item ? item.prompt : "") + "</textarea></label>" +
      '<label class="field" id="cfShortWrap"' + (type === "short" ? "" : " hidden") + '><span>Хариулт</span><textarea id="cfAnswer" rows="4" placeholder="Хариултыг энд бичнэ үү…">' + escapeHtml(item ? item.answer : "") + "</textarea></label>" +
      '<label class="field" id="cfChoiceWrap"' + (type === "choice" ? "" : " hidden") + '><span>Сонголтууд (мөр бүрт нэг)</span><textarea id="cfOptions" rows="4" placeholder="Эхний сонголт&#10;Хоёр дахь сонголт&#10;Гурав дахь сонголт">' + escapeHtml(options.join("\n")) + "</textarea></label>" +
      '<label class="field"><span>Тайлбар (сонголтоор)</span><input id="cfExplanation" type="text" placeholder="Нэмэлт тайлбар" value="' + escapeHtml(item ? (item.explanation || "") : "") + '"></label>' +
      '<div class="settings-actions">' +
        '<button class="btn btn-primary" type="button" data-action="custom-save">' + (item ? "Засах" : "Нэмэх") + "</button>" +
        '<button class="btn btn-ghost" type="button" data-action="custom-cancel">Болих</button>' +
      "</div>" +
    "</section>";
  }

  function saveCustomQuestion() {
    if (!Array.isArray(state.custom)) state.custom = [];

    const courseEl = document.getElementById("cfCourse");
    const topicEl = document.getElementById("cfTopic");
    const typeEl = document.getElementById("cfType");
    const promptEl = document.getElementById("cfPrompt");
    const answerEl = document.getElementById("cfAnswer");
    const optionsEl = document.getElementById("cfOptions");
    const correctEl = document.getElementById("cfCorrect");
    const explanationEl = document.getElementById("cfExplanation");
    if (!courseEl || !promptEl) return;

    const prompt = promptEl.value.trim();
    if (!prompt) { toast("Асуултыг оруулна уу"); promptEl.focus(); return; }

    const courseId = courseEl.value;
    const topic = (topicEl && topicEl.value.trim()) || "Өөрийн асуулт";
    const type = typeEl && typeEl.value === "choice" ? "choice" : "short";
    let answer = "";
    let options = [];
    let correctIndex = -1;

    if (type === "choice") {
      options = optionsEl ? optionsEl.value.split("\n").map(function (line) { return line.trim(); }).filter(Boolean) : [];
      if (options.length < 2) { toast("Сонголттой асуултад дор хаяж 2 сонголт оруулна уу"); return; }
      correctIndex = correctEl ? Number(correctEl.value) : -1;
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
        toast("Зөв хариултыг сонгоно уу");
        return;
      }
      answer = options[correctIndex];
    } else {
      answer = answerEl ? answerEl.value.trim() : "";
      if (!answer) { toast("Хариултыг оруулна уу"); if (answerEl) answerEl.focus(); return; }
    }

    const payload = {
      courseId: courseId,
      topicId: customTopicId(topic),
      topic: topic,
      type: type,
      prompt: prompt,
      answer: answer,
      options: options,
      correctIndex: correctIndex,
      explanation: explanationEl ? explanationEl.value.trim() : "",
      createdBy: currentUser || ""
    };

    const existingIndex = editingCustomId
      ? state.custom.findIndex(function (item) { return item.id === editingCustomId; })
      : -1;

    if (existingIndex >= 0) {
      payload.createdBy = state.custom[existingIndex].createdBy || payload.createdBy;
      state.custom[existingIndex] = Object.assign({}, state.custom[existingIndex], payload);
    } else {
      state.custom.push(Object.assign({
        id: "custom-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1000000).toString(36),
        createdAt: Date.now()
      }, payload));
    }

    addActivity({
      type: "custom",
      title: existingIndex >= 0 ? "Асуултыг засчээ" : "Асуулт нэмсэн",
      detail: (COURSE_TITLES.get(courseId) || "") + " · " + prompt.slice(0, 50)
    });
    rebuildBank(state.custom);
    save();
    customFormOpen = false;
    editingCustomId = null;
    bankFilter = { course: "all", topic: "all", type: "all", creator: "all", search: "" };
    render();
    toast(existingIndex >= 0 ? "Асуулт засагдлаа" : "Асуулт нэмлээ");
  }

  function startEditCustom(id) {
    const item = (state.custom || []).find(function (c) { return c.id === id; });
    if (!item) return;
    editingCustomId = id;
    customFormOpen = true;
    renderBank();
    const wrap = document.getElementById("customFormWrap");
    if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "start" });
    const promptEl = document.getElementById("cfPrompt");
    if (promptEl) promptEl.focus({ preventScroll: true });
  }

  function deleteCustomQuestion(id) {
    const item = (state.custom || []).find(function (c) { return c.id === id; });
    if (!item) return;
    if (!window.confirm("Энэ асуултыг устгах уу?")) return;
    state.custom = state.custom.filter(function (c) { return c.id !== id; });
    addActivity({
      type: "custom",
      title: "Асуулт устгалаа",
      detail: item.prompt.slice(0, 50)
    });
    if (editingCustomId === id) {
      editingCustomId = null;
      customFormOpen = false;
    }
    studyState = null;
    flashState = null;
    rebuildBank(state.custom);
    save();
    render();
    toast("Асуулт устгагдлаа");
  }

  function studentAnswersFor(qid) {
    if (!state.studentAnswers || typeof state.studentAnswers !== "object") state.studentAnswers = {};
    const list = state.studentAnswers[qid];
    return Array.isArray(list) ? list : [];
  }

  function addStudentAnswer(qid, text) {
    const clean = String(text || "").trim();
    if (!clean || !currentUser || !qid) return false;
    if (!state.studentAnswers || typeof state.studentAnswers !== "object") state.studentAnswers = {};
    if (!Array.isArray(state.studentAnswers[qid])) state.studentAnswers[qid] = [];
    state.studentAnswers[qid].unshift({
      id: "sa-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1000000).toString(36),
      user: currentUser,
      text: clean,
      at: Date.now()
    });
    save();
    return true;
  }

  function deleteStudentAnswer(qid, id) {
    const list = studentAnswersFor(qid);
    const item = list.find(function (a) { return a.id === id; });
    if (!item || item.user !== currentUser) return;
    if (!window.confirm("Энэ хариултыг устгах уу?")) return;
    state.studentAnswers[qid] = list.filter(function (a) { return a.id !== id; });
    if (editingStudentAnswer && editingStudentAnswer.id === id) editingStudentAnswer = null;
    save();
  }

  function updateStudentAnswer(qid, id, text) {
    const clean = String(text || "").trim();
    if (!clean) return false;
    const list = studentAnswersFor(qid);
    const item = list.find(function (a) { return a.id === id; });
    if (!item || item.user !== currentUser) return false;
    item.text = clean;
    item.at = Date.now();
    save();
    return true;
  }

  function reopenBankItem(qid) {
    document.querySelectorAll(".bank-item").forEach(function (det) {
      if (det.getAttribute("data-qid") === qid) det.open = true;
    });
  }

  function renderBank() {
    const courseOptions = [{ id: "all", title: "Бүх хичээл" }].concat(COURSES.filter(function (c) { return !HIDDEN_COURSES.has(c.id); }).map(function (c) { return { id: c.id, title: c.title }; }));

    const creators = NAMES.slice();

    mainEl.innerHTML =
      pageHead("Хичээлүүдийн асуултууд", "Асуулт, хариулт", "Асуултыг сонгоод өөрийн хариултаа нэмнэ үү.",
        '<button class="btn btn-primary" type="button" data-action="custom-toggle">' + icon("plus") + " Асуулт нэмэх</button>") +
      (customFormOpen ? renderCustomForm() : "") +
      '<div class="card toolbar">' +
        '<label class="search">' + icon("search") +
          '<input id="bankSearch" type="search" placeholder="Асуулт, хариулт хайх…" value="' + escapeHtml(bankFilter.search) + '" autocomplete="off">' +
        "</label>" +
        '<select id="bankCourse" class="select" aria-label="Хичээлээр шүүх">' +
          courseOptions.map(function (c) { return '<option value="' + escapeHtml(c.id) + '"' + (bankFilter.course === c.id ? " selected" : "") + ">" + escapeHtml(c.title) + "</option>"; }).join("") +
        "</select>" +
        '<select id="bankTopic" class="select" aria-label="Сэдвээр шүүх"><option value="all">Бүх сэдэв</option>' +
          topicOptions(bankFilter.course).map(function (t) { return '<option value="' + escapeHtml(t.id) + '"' + (bankFilter.topic === t.id ? " selected" : "") + ">" + escapeHtml(t.title) + "</option>"; }).join("") +
        "</select>" +
        '<select id="bankType" class="select" aria-label="Төрлөөр шүүх">' +
          '<option value="all"' + (bankFilter.type === "all" ? " selected" : "") + ">Бүх төрөл</option>" +
          '<option value="choice"' + (bankFilter.type === "choice" ? " selected" : "") + ">Сонголттой</option>" +
          '<option value="short"' + (bankFilter.type === "short" ? " selected" : "") + ">Богино хариулт</option>" +
        "</select>" +
        '<select id="bankCreator" class="select" aria-label="Нэмсэн хүнээр шүүх">' +
          '<option value="all"' + (bankFilter.creator === "all" ? " selected" : "") + ">Нэмсэн хүн: бүгд</option>" +
          '<option value="mine"' + (bankFilter.creator === "mine" ? " selected" : "") + ">Миний нэмсэн</option>" +
          creators.map(function (name) { return '<option value="' + escapeHtml(name) + '"' + (bankFilter.creator === name ? " selected" : "") + ">" + escapeHtml(name) + "</option>"; }).join("") +
        "</select>" +
      "</div>" +
      '<div id="bankList"></div>';

    renderBankList();
  }

  function bankMatches(q) {
    if (bankFilter.course !== "all" && q.courseId !== bankFilter.course) return false;
    if (bankFilter.topic !== "all" && q.topicId !== bankFilter.topic) return false;
    if (bankFilter.type !== "all" && q.type !== bankFilter.type) return false;
    if (bankFilter.creator === "mine" && q.createdBy !== currentUser) return false;
    if (bankFilter.creator && bankFilter.creator !== "all" && bankFilter.creator !== "mine" && q.createdBy !== bankFilter.creator) return false;
    const term = bankFilter.search.trim().toLowerCase();
    if (!term) return true;
    const haystack = [q.number, q.prompt, q.answer, q.course, q.topic, q.explanation].join(" ").toLowerCase();
    return haystack.includes(term);
  }

  function renderBankList() {
    const listEl = document.getElementById("bankList");
    if (!listEl) return;
    const items = BANK.filter(function (q) { return !q.detail && bankMatches(q); });

    if (!items.length) {
      listEl.innerHTML = emptyState("search", "Илэрц олдсонгүй", "Хайлт эсвэл шүүлтээ өөрчилж үзээрэй.");
      return;
    }

    listEl.innerHTML =
      '<div class="bank-count">' + items.length + " асуулт олдлоо</div>" +
      '<div class="bank-list">' + items.map(function (q) {
        const p = peekProgress(q.id);
        const favorite = !!(p && p.favorite);
        const answers = studentAnswersFor(q.id);
        const showBuiltIn = !!(q.createdBy || q.custom);
        const creatorName = q.createdBy || "Өөрийн";
        const statusChips = (q.custom || q.createdBy) ? chip(creatorName) : "";
        return '<details class="card bank-item" data-qid="' + escapeHtml(q.id) + '">' +
          "<summary>" +
            '<span class="result-num">№' + q.number + "</span>" +
            '<span class="result-prompt">' + escapeHtml(q.prompt) + "</span>" +
            '<span class="bank-tags">' + chip(q.course) + statusChips + "</span>" +
          "</summary>" +
          '<div class="result-body">' +
            (q.type === "choice" ? staticOptions(q, null) : "") +
            '<div class="student-answers">' +
              '<p class="answer-label">Сурагчдын хариулт (' + (answers.length + (showBuiltIn ? 1 : 0)) + ")</p>" +
              (showBuiltIn
                ? '<div class="student-answer">' +
                    '<div class="sa-head"><span class="chip">' + escapeHtml(creatorName) + "</span></div>" +
                    '<div class="sa-text">' + escapeHtml(q.answer).replace(/\n/g, "<br>") + "</div>" +
                    (q.explanation ? '<p class="answer-note">' + escapeHtml(q.explanation) + "</p>" : "") +
                  "</div>"
                : "") +
              (answers.length
                ? answers.map(function (a) {
                    const isEditing = editingStudentAnswer && editingStudentAnswer.qid === q.id && editingStudentAnswer.id === a.id;
                    return '<div class="student-answer">' +
                      '<div class="sa-head"><span class="chip">' + escapeHtml(a.user) + "</span>" +
                      '<span class="muted">' + timeAgo(a.at) + "</span>" +
                      (a.user === currentUser && !isEditing
                        ? '<button class="link-btn" type="button" data-action="student-answer-edit" data-qid="' + escapeHtml(q.id) + '" data-aid="' + escapeHtml(a.id) + '">Засах</button>' +
                          '<button class="link-btn" type="button" data-action="student-answer-delete" data-qid="' + escapeHtml(q.id) + '" data-aid="' + escapeHtml(a.id) + '">Устгах</button>'
                        : "") +
                      "</div>" +
                      (isEditing
                        ? '<textarea class="sa-edit-input textarea" rows="3">' + escapeHtml(a.text) + "</textarea>" +
                          '<div class="q-actions">' +
                            '<button class="btn btn-ghost btn-sm" type="button" data-action="student-answer-cancel-edit" data-qid="' + escapeHtml(q.id) + '">Болих</button>' +
                            '<button class="btn btn-primary btn-sm" type="button" data-action="student-answer-save" data-qid="' + escapeHtml(q.id) + '" data-aid="' + escapeHtml(a.id) + '">Хадгалах</button>' +
                          "</div>"
                        : '<div class="sa-text">' + escapeHtml(a.text).replace(/\n/g, "<br>") + "</div>") +
                    "</div>";
                  }).join("")
                : (showBuiltIn ? "" : '<p class="muted">Одоогоор сурагчийн хариулт байхгүй.</p>')) +
              '<label class="field"><span>Хариулт нэмэх</span><textarea class="sa-input textarea" rows="3" placeholder="Хариултаа энд бичнэ үү…"></textarea></label>' +
              '<div class="q-actions"><button class="btn btn-primary btn-sm" type="button" data-action="student-answer-add" data-qid="' + escapeHtml(q.id) + '">Хариулт нэмэх</button></div>' +
            "</div>" +
            (showBuiltIn ? "" :
            '<div class="answer-box"><p class="answer-label">Хариулт</p><div class="answer-text">' + escapeHtml(q.answer).replace(/\n/g, "<br>") + "</div>" +
              (q.explanation ? '<p class="answer-note">' + escapeHtml(q.explanation) + "</p>" : "") +
            "</div>") +
            '<div class="q-actions">' +
              '<button class="btn btn-ghost btn-sm" type="button" data-action="favorite" data-qid="' + escapeHtml(q.id) + '" aria-pressed="' + favorite + '">' +
                icon("star") + " " + (favorite ? "Дуртайгаас хасах" : "Дуртайд хадгалах") +
              "</button>" +
              (q.custom
                ? '<button class="btn btn-secondary btn-sm" type="button" data-action="custom-edit" data-qid="' + escapeHtml(q.id) + '">Засах</button>' +
                  '<button class="btn btn-danger btn-sm" type="button" data-action="custom-delete" data-qid="' + escapeHtml(q.id) + '">Устгах</button>'
                : "") +
            "</div>" +
          "</div>" +
        "</details>";
      }).join("") + "</div>";
  }

  /* =========================================================
     11. Статистик
     ========================================================= */

  function sparkline(values) {
    if (!values.length) return "";
    const width = 560;
    const height = 140;
    const pad = 12;

    if (values.length === 1) {
      const y = height - pad - (clamp(values[0], 0, 100) / 100) * (height - pad * 2);
      return '<svg class="sparkline" viewBox="0 0 ' + width + " " + height + '" preserveAspectRatio="none" role="img" aria-label="Шалгалтын оноо">' +
        '<line x1="' + pad + '" y1="' + y.toFixed(1) + '" x2="' + (width - pad) + '" y2="' + y.toFixed(1) + '" stroke="rgba(20,33,61,.15)" stroke-dasharray="6 6"/>' +
        '<circle cx="' + width / 2 + '" cy="' + y.toFixed(1) + '" r="7" fill="var(--navy)"/>' +
        '<text x="' + width / 2 + '" y="' + (y - 18).toFixed(1) + '" text-anchor="middle" font-size="20" font-weight="700" fill="var(--navy)">' + values[0] + "%</text>" +
      "</svg>";
    }

    const step = (width - pad * 2) / (values.length - 1);
    const points = values.map(function (value, index) {
      const x = pad + index * step;
      const y = height - pad - (clamp(value, 0, 100) / 100) * (height - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    const area = points + " " + (width - pad) + "," + (height - pad) + " " + pad + "," + (height - pad);
    return '<svg class="sparkline" viewBox="0 0 ' + width + " " + height + '" preserveAspectRatio="none" role="img" aria-label="Шалгалтын онооны түүх">' +
      '<polygon points="' + area + '" fill="rgba(20,33,61,.06)"/>' +
      '<polyline points="' + points.join(" ") + '" fill="none" stroke="var(--navy)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      values.map(function (value, index) {
        const x = pad + index * step;
        const y = height - pad - (clamp(value, 0, 100) / 100) * (height - pad * 2);
        return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="#fff" stroke="var(--navy)" stroke-width="2.5"/>';
      }).join("") +
    "</svg>";
  }

  function renderStats() {
    const snapshot = statsSnapshot();
    const average = averageExamPercent();
    const mastered = masteryCount();
    const percent = overallPercent();
    const recentExams = userExams().slice(0, 8);
    const chartValues = userExams().slice(0, 12).map(function (e) { return e.percent || 0; }).reverse();

    const courseRows = COURSES.map(function (course) {
      const questions = BANK.filter(function (q) { return q.courseId === course.id; });
      const sum = questions.reduce(function (total, q) { return total + strengthOf(q); }, 0);
      const pct = questions.length ? Math.round((sum / (questions.length * 5)) * 100) : 0;
      return { title: course.title, total: questions.length, pct: pct };
    }).filter(function (row) { return row.total > 0; });

    const topicMap = new Map();
    BANK.forEach(function (q) {
      const key = q.courseId + ":" + q.topicId;
      if (!topicMap.has(key)) topicMap.set(key, { title: q.topic, course: q.course, total: 0, sum: 0 });
      const row = topicMap.get(key);
      row.total += 1;
      row.sum += strengthOf(q);
    });
    const weakTopics = Array.from(topicMap.values())
      .map(function (row) { return { title: row.title, course: row.course, pct: Math.round((row.sum / (row.total * 5)) * 100) }; })
      .sort(function (a, b) { return a.pct - b.pct; })
      .slice(0, 5);

    mainEl.innerHTML =
      pageHead("Статистик", "Явц", "Суралцсан хугацаа, оноо, сэдэв тус бүрийн түвшингээ хянаарай.") +

      '<section class="stat-grid">' +
        statCard("Суралцсан хугацаа", formatDuration(userSeconds()), "нийт") +
        statCard("Цээжилсэн", mastered + " / " + BANK.length, "4+ түвшин") +
        statCard("Зөв хариултын хувь", snapshot.correct + snapshot.wrong ? snapshot.accuracy + "%" : "—", snapshot.correct + " зөв · " + snapshot.wrong + " буруу") +
        statCard("Шалгалтын дундаж", average === null ? "—" : average + "%", userExams().length + " шалгалт") +
      "</section>" +

      '<section class="dash-grid">' +
        '<div class="card">' +
          '<div class="card-head"><h2>Шалгалтын онооны түүх</h2><span class="muted">' + (average === null ? "—" : average + "% дундаж") + "</span></div>" +
          (userExams().length
            ? sparkline(chartValues) +
              '<ul class="history-list">' + recentExams.map(function (e) {
                return "<li><span>" + new Date(e.at).toLocaleDateString("mn-MN") + " · " + escapeHtml(e.scope || "") + "</span><strong>" + (e.percent || 0) + "%</strong></li>";
              }).join("") + "</ul>"
            : '<p class="muted">Шалгалт өгсний дараа онооны түүх энд харагдана.</p>') +
        "</div>" +

        '<div class="card">' +
          '<div class="card-head"><h2>Ерөнхий ахиц</h2><span class="muted">' + percent + "%</span></div>" +
          '<div class="overall-bar"><span style="width:' + percent + '%"></span></div>' +
          '<p class="muted">' + mastered + " асуулт цээжилсэн, " + (BANK.length - mastered) + " асуулт үлдсэн.</p>" +
          '<div class="card-head spaced"><h3>Хичээл тус бүр</h3></div>' +
          courseRows.map(function (row) {
            return '<div class="bar-row">' +
              '<div class="bar-row-head"><span>' + escapeHtml(row.title) + "</span><strong>" + row.pct + "%</strong></div>" +
              '<div class="bar"><span style="width:' + row.pct + '%"></span></div>' +
            "</div>";
          }).join("") +
          '<div class="card-head spaced"><h3>Хамгийн сул сэдвүүд</h3></div>' +
          weakTopics.map(function (row) {
            return '<div class="bar-row">' +
              '<div class="bar-row-head"><span>' + escapeHtml(row.title) + ' <span class="muted">· ' + escapeHtml(row.course) + "</span></span><strong>" + row.pct + "%</strong></div>" +
              '<div class="bar"><span style="width:' + row.pct + '%"></span></div>' +
            "</div>";
          }).join("") +
        "</div>" +
      "</section>";
  }

  /* =========================================================
     12. Тохиргоо
     ========================================================= */

  function renderSettings() {
    const settings = state.settings;
    const bytes = new Blob([JSON.stringify(state)]).size;

    mainEl.innerHTML =
      pageHead("Тохиргоо", "Тохиргоо", "Аппын үндсэн утга, өгөгдлийн нөөц хуулбарыг удирдана.") +
      '<div class="settings-grid">' +
        '<section class="card">' +
          "<h2>Хэрэглэгч</h2>" +
          '<p class="muted">Одоогийн нэр: <strong>' + escapeHtml(currentUser || "") + "</strong></p>" +
          '<p class="muted">Явц, шалгалтын түүх, алдааны сан нэр тус бүрээр хадгалагдана.</p>' +
          '<div class="settings-actions"><button class="btn btn-secondary" type="button" data-action="switch-user">Өөр нэр сонгох</button></div>' +
        "</section>" +
        '<section class="card">' +
          "<h2>Суралцах</h2>" +
          '<div class="form-grid">' +
            '<label class="field"><span>Суралцах сессийн урт</span><input type="number" min="1" max="100" value="' + escapeHtml(settings.studySize) + '" data-setting="studySize"></label>' +
            '<label class="field"><span>Шалгалтын асуултын тоо</span><select data-setting="examCount">' +
              [5, 10, 20, 30, 50].map(function (n) { return '<option value="' + n + '"' + (Number(settings.examCount) === n ? " selected" : "") + ">" + n + "</option>"; }).join("") +
              '<option value="all"' + (settings.examCount === "all" ? " selected" : "") + ">Бүгд</option>" +
            "</select></label>" +
            '<label class="field"><span>Шалгалтын хугацаа (минут)</span><input type="number" min="0" max="180" value="' + escapeHtml(settings.examMinutes) + '" data-setting="examMinutes"></label>' +
          "</div>" +
          '<p class="hint">0 минут гэдэг нь хугацаагүй шалгалт гэсэн үг.</p>' +
        "</section>" +

        '<section class="card">' +
          "<h2>AI шалгалт (үнэгүй API)</h2>" +
          '<p class="muted">Өгөгдмөл: Pollinations — түлхүүр хэрэггүй, хязгаарлалттай (ойролцоогоор 45 секундэд 1). Илүү тогтвортой ажиллуулах бол <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a>-оос үнэгүй Gemini түлхүүр авч доор оруулна уу. Түлхүүр зөвхөн энэ хөтчид хадгалагдана, Firebase-д синхрончлогдохгүй.</p>' +
          '<div class="form-grid">' +
            '<label class="field"><span>Хангагч</span><select id="aiProvider" class="select">' +
              '<option value="pollinations"' + (getAiSettings().provider === "pollinations" ? " selected" : "") + ">Pollinations (түлхүүргүй)</option>" +
              '<option value="gemini"' + (getAiSettings().provider === "gemini" ? " selected" : "") + ">Google Gemini (үнэгүй түлхүүр)</option>" +
            "</select></label>" +
            '<label class="field"><span>API түлхүүр (Gemini)</span><input id="aiApiKey" type="password" autocomplete="off" placeholder="' + (getAiSettings().key ? "Хадгалагдсан түлхүүр байна" : "Gemini API түлхүүрээ энд оруулна уу") + '"></label>' +
          "</div>" +
          '<div class="settings-actions">' +
            '<button class="btn btn-primary" type="button" data-action="ai-save">Хадгалах</button>' +
            '<button class="btn btn-ghost" type="button" data-action="ai-clear">Устгах</button>' +
          "</div>" +
        "</section>" +
        '<section class="card">' +
          "<h2>Firebase (хамтын горим)</h2>" +
          '<p class="muted">Firebase төслийн <strong>firebaseConfig</strong> обьектыг бүтнээр нь буулгаж «Холбох» дарна уу. Тохиргоо энэ хөтчид хадгалагдана. Бүх зочлогчдод автоматаар холбогдохын тулд тохиргоог <strong>js/firebase-config.js</strong> файлд оруулах шаардлагатай.</p>' +
          '<label class="field"><span>firebaseConfig</span><textarea id="fbConfigText" rows="6" placeholder="firebaseConfig обьектыг энд бүтнээр нь буулгана уу…"></textarea></label>' +
          '<div class="settings-actions">' +
            '<button class="btn btn-primary" type="button" data-action="fb-connect">Холбох</button>' +
            '<button class="btn btn-ghost" type="button" data-action="fb-disconnect">Салгах</button>' +
          "</div>" +
        "</section>" +
        '<section class="card">' +
          "<h2>Өгөгдөл</h2>" +
          '<p class="muted" id="syncInfo">' + escapeHtml(syncStatusText(syncMode)) + "</p>" +
          '<p class="muted">Бүх явц, шалгалтын түүх, дуртай асуултууд болон өөрийн асуултууд хадгалагдана. Одоогийн хэмжээ: ' + Math.max(1, Math.round(bytes / 1024)) + " KB.</p>" +
          '<div class="settings-actions">' +
            '<button class="btn btn-secondary" type="button" data-action="settings-export">' + icon("download") + " Нөөц хуулбар татах</button>" +
            '<button class="btn btn-secondary" type="button" data-action="settings-import">' + icon("upload") + " Нөөц хуулбар оруулах</button>" +
            '<input type="file" id="importFile" accept=".json,application/json" hidden>' +
            '<button class="btn btn-danger" type="button" data-action="settings-reset">' + icon("trash") + " Бүх явцыг устгах</button>" +
          "</div>" +
        "</section>" +

        '<section class="card">' +
          "<h2>Тухай</h2>" +
          '<p class="muted">Шалгалт нь шалгалтын бэлтгэлийн апп. Тохиргооноос хамааран энэ хөтчид (локал) эсвэл Firebase-ээр бүгдэд хамтран ажиллаж болно.</p>' +
          '<ul class="plain-list">' +
            "<li>" + BANK.length + " асуулт, " + TOPIC_NOTES.length + " сэдвийн тэмдэглэл</li>" +
            "<li>Ухаалаг давталт: сул асуултыг илүү олон санал болгодог</li>" +
            "<li>Өгөгдөл хөтчийн localStorage-д хадгалагдана</li>" +
          "</ul>" +
        "</section>" +
      "</div>";
  }

  function parseFirebaseConfig(text) {
    const raw = String(text || "").trim();
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.apiKey && parsed.projectId && parsed.appId) return parsed;
    } catch (error) { /* fall through to regex extraction */ }
    const grab = function (key) {
      const match = raw.match(new RegExp("['\"]?" + key + "['\"]?\\s*[:=]\\s*['\"]([^'\"]+)['\"]"));
      return match ? match[1] : "";
    };
    const cfg = {
      apiKey: grab("apiKey"),
      authDomain: grab("authDomain"),
      projectId: grab("projectId"),
      storageBucket: grab("storageBucket"),
      messagingSenderId: grab("messagingSenderId"),
      appId: grab("appId")
    };
    return cfg.apiKey && cfg.projectId && cfg.appId ? cfg : null;
  }

  function connectFirebaseFromSettings() {
    const el = document.getElementById("fbConfigText");
    const cfg = parseFirebaseConfig(el ? el.value : "");
    if (!cfg) {
      toast("Тохиргоог олж чадсангүй. Консол дахь firebaseConfig обьектыг бүтнээр нь буулгана уу.");
      return;
    }
    try {
      window.localStorage.setItem(FIREBASE_OVERRIDE_KEY, JSON.stringify(cfg));
    } catch (error) {
      toast("Хадгалж чадсангүй");
      return;
    }
    toast("Firebase тохиргоо хадгалагдлаа. Дахин ачаалж байна…");
    window.setTimeout(function () { window.location.reload(); }, 500);
  }

  function disconnectFirebase() {
    try {
      window.localStorage.removeItem(FIREBASE_OVERRIDE_KEY);
    } catch (error) { /* ignore */ }
    toast("Firebase холболт салгагдлаа. Дахин ачаалж байна…");
    window.setTimeout(function () { window.location.reload(); }, 500);
  }

  function saveAiSettings() {
    const providerEl = document.getElementById("aiProvider");
    const keyEl = document.getElementById("aiApiKey");
    const provider = providerEl && providerEl.value === "gemini" ? "gemini" : "pollinations";
    try {
      window.localStorage.setItem(AI_PROVIDER_KEY, provider);
      const typed = keyEl ? keyEl.value.trim() : "";
      if (typed) window.localStorage.setItem(AI_KEY_KEY, typed);
    } catch (error) {
      toast("Хадгалж чадсангүй");
      return;
    }
    toast("AI тохиргоо хадгалагдлаа");
    renderSettings();
  }

  function clearAiSettings() {
    try {
      window.localStorage.removeItem(AI_PROVIDER_KEY);
      window.localStorage.removeItem(AI_KEY_KEY);
    } catch (error) { /* ignore */ }
    toast("AI тохиргоо устгагдлаа");
    renderSettings();
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "шалгалт-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast("Нөөц хуулбар татагдлаа");
  }

  function importData(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object" || !parsed.progress) throw new Error("bad");
        if (!window.confirm("Одоогийн явцыг оруулсан хуулбараар солих уу?")) return;
        const base = defaultState();
        state = {
          version: VERSION,
          progress: parsed.progress || {},
          progressByUser: parsed.progressByUser && typeof parsed.progressByUser === "object" ? parsed.progressByUser : {},
          totalsByUser: parsed.totalsByUser && typeof parsed.totalsByUser === "object" ? parsed.totalsByUser : {},
        studentAnswers: parsed.studentAnswers && typeof parsed.studentAnswers === "object" ? parsed.studentAnswers : {},
          legacyMigratedTo: parsed.legacyMigratedTo || null,
          custom: Array.isArray(parsed.custom) ? parsed.custom : [],
          exams: Array.isArray(parsed.exams) ? parsed.exams : [],
          activity: Array.isArray(parsed.activity) ? parsed.activity : [],
          totals: Object.assign({}, base.totals, parsed.totals || {}),
          settings: Object.assign({}, base.settings, parsed.settings || {})
        };
        rebuildBank(state.custom);
        save();
        render();
        toast("Өгөгдөл орууллаа");
      } catch (error) {
        toast("Файл уншихад алдаа гарлаа");
      }
    };
    reader.readAsText(file);
  }

  function resetData() {
    if (!window.confirm("Бүх явц, шалгалтын түүх, тэмдэглэл устах болно. Итгэлтэй байна уу?")) return;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) { /* ignore */ }
    state = defaultState();
    rebuildBank(state.custom);
    customFormOpen = false;
    editingCustomId = null;
    pushRemoteSoon();
    studyState = null;
    flashState = null;
    examState = null;
    stopExamTimer();
    render();
    toast("Өгөгдөл устгагдлаа");
  }

  /* =========================================================
     13. Үйл явдлын зохицуулалт
     ========================================================= */

  function onAction(action, element) {
    if (action === "menu-toggle") { toggleMobileNav(); return; }
    if (action === "select-user") { selectUser(element.getAttribute("data-name")); return; }
    if (action === "switch-user") { switchUser(); return; }
    if (action === "ai-save") { saveAiSettings(); return; }
    if (action === "ai-clear") { clearAiSettings(); return; }
    if (action === "fb-connect") { connectFirebaseFromSettings(); return; }
    if (action === "fb-disconnect") { disconnectFirebase(); return; }
    if (action === "student-answer-edit") {
      editingStudentAnswer = { qid: element.getAttribute("data-qid"), id: element.getAttribute("data-aid") };
      renderBankList();
      reopenBankItem(editingStudentAnswer.qid);
      const editInput = document.querySelector(".sa-edit-input");
      if (editInput) {
        editInput.focus();
        editInput.setSelectionRange(editInput.value.length, editInput.value.length);
      }
      return;
    }
    if (action === "student-answer-save") {
      const qid = element.getAttribute("data-qid");
      const aid = element.getAttribute("data-aid");
      const wrap = element.closest(".student-answer");
      const input = wrap ? wrap.querySelector(".sa-edit-input") : null;
      const text = input ? input.value : "";
      if (!String(text).trim()) {
        toast("Хариултыг бичнэ үү");
        if (input) input.focus();
        return;
      }
      if (updateStudentAnswer(qid, aid, text)) {
        editingStudentAnswer = null;
        toast("Хариулт засагдлаа");
      }
      renderBankList();
      reopenBankItem(qid);
      return;
    }
    if (action === "student-answer-cancel-edit") {
      const qid = editingStudentAnswer ? editingStudentAnswer.qid : element.getAttribute("data-qid");
      editingStudentAnswer = null;
      renderBankList();
      if (qid) reopenBankItem(qid);
      return;
    }
    if (action === "student-answer-add") {
      const qid = element.getAttribute("data-qid");
      const wrap = element.closest(".bank-item");
      const input = wrap ? wrap.querySelector(".sa-input") : null;
      const text = input ? input.value : "";
      if (!String(text).trim()) {
        toast("Хариултыг бичнэ үү");
        if (input) input.focus();
        return;
      }
      if (addStudentAnswer(qid, text)) {
        toast("Таны хариулт нэмэгдлээ");
        renderBankList();
        reopenBankItem(qid);
      }
      return;
    }
    if (action === "student-answer-delete") {
      const qid = element.getAttribute("data-qid");
      deleteStudentAnswer(qid, element.getAttribute("data-aid"));
      renderBankList();
      reopenBankItem(qid);
      return;
    }
    if (action === "custom-toggle") {
      customFormOpen = !customFormOpen;
      if (!customFormOpen) editingCustomId = null;
      renderBank();
      return;
    }
    if (action === "custom-cancel") {
      customFormOpen = false;
      editingCustomId = null;
      renderBank();
      return;
    }
    if (action === "custom-save") { saveCustomQuestion(); return; }
    if (action === "custom-edit") { startEditCustom(element.getAttribute("data-qid")); return; }
    if (action === "custom-delete") { deleteCustomQuestion(element.getAttribute("data-qid")); return; }
    if (action === "favorite") {
      const qid = element.getAttribute("data-qid");
      const favorite = toggleFavorite(qid);
      if (route === "study") renderStudyView();
      else if (route === "oral") renderOralView();
      else if (route === "cards") renderFlashView();
      else if (route === "bank") renderBankList();
      toast(favorite ? "Дуртай асуултад нэмлээ" : "Дуртайгаас хаслаа");
      return;
    }

    if (action === "study-reveal") {
      const item = studyState.items[studyState.index];
      item.revealed = true;
      renderStudyView();
    } else if (action === "study-rate") rateStudy(Number(element.getAttribute("data-rating")));
    else if (action === "study-prev") moveStudy(-1);
    else if (action === "study-next") moveStudy(1);
    else if (action === "study-shuffle") shuffleStudyRemaining();
    else if (action === "study-pick-course") {
      studyPickCourseId = element.getAttribute("data-course") || "all";
      renderStudySetup();
    } else if (action === "study-start") {
      const sizeSel = document.getElementById("studySizeSelect");
      const rawSize = sizeSel ? sizeSel.value : "10";
      const size = rawSize === "all" ? Infinity : Math.max(1, Number(rawSize) || 10);
      startStudySession(studyPickCourseId, size, 1);
      renderStudyView();
    } else if (action === "study-again-round") {
      if (studyState) {
        startStudySession(studyState.courseId, studyState.size, (studyState.round || 1) + 1);
        renderStudyView();
      }
    } else if (action === "study-setup") {
      studyState = null;
      renderStudy();
      window.scrollTo(0, 0);
    }
    else if (action === "oral-mic") toggleOralMic();
    else if (action === "oral-check") checkOral();
    else if (action === "oral-retry") retryOralAnswer();
    else if (action === "oral-prev") moveOral(-1);
    else if (action === "oral-next") moveOral(1);
    else if (action === "oral-new") { stopOralListening(); startOralSession(); renderOralView(); }

    else if (action === "flash-flip") {
      const item = flashState.items[flashState.index];
      item.flipped = !item.flipped;
      renderFlashView();
    } else if (action === "flash-known") markFlash(true);
    else if (action === "flash-again") markFlash(false);
    else if (action === "flash-prev") moveFlash(-1);
    else if (action === "flash-next") moveFlash(1);
    else if (action === "flash-new") { startFlashSession(); renderFlashView(); }

    else if (action === "exam-start") startExam();
    else if (action === "exam-finish") finishExam(false);
    else if (action === "exam-answer") {
      if (!examState) return;
      examState.answers[examState.questions[examState.index].id] = Number(element.getAttribute("data-index"));
      renderExamRun();
      updateTimerDisplay();
    } else if (action === "exam-jump") {
      examState.index = Number(element.getAttribute("data-index"));
      renderExamRun();
      updateTimerDisplay();
    } else if (action === "exam-prev") {
      examState.index = clamp(examState.index - 1, 0, examState.questions.length - 1);
      renderExamRun();
      updateTimerDisplay();
    } else if (action === "exam-next") {
      examState.index = clamp(examState.index + 1, 0, examState.questions.length - 1);
      renderExamRun();
      updateTimerDisplay();
    } else if (action === "exam-skip") {
      examState.index = clamp(examState.index + 1, 0, examState.questions.length - 1);
      renderExamRun();
      updateTimerDisplay();
    } else if (action === "exam-new") {
      examState = null;
      stopExamTimer();
      renderExamSetup();
    } else if (action === "exam-grade") {
      gradePending(element.getAttribute("data-qid"), element.getAttribute("data-grade") === "correct");
    }

    else if (action === "mistakes-review") {
      startStudySession(mistakeQuestions());
      window.location.hash = "#/study";
    } else if (action === "mistake-clear") {
      const p = getProgress(element.getAttribute("data-qid"));
      p.mistake = false;
      save();
      renderMistakes();
      toast("Алдааны сангаас хаслаа");
    } else if (action === "mistake-single") {
      const q = findQuestion(element.getAttribute("data-qid"));
      startStudySession(q ? [q] : []);
      window.location.hash = "#/study";
    }

    else if (action === "settings-export") exportData();
    else if (action === "settings-import") {
      const input = document.getElementById("importFile");
      if (input) input.click();
    } else if (action === "settings-reset") resetData();
  }

  document.addEventListener("touchstart", function (event) {
    const t = event.touches && event.touches[0];
    if (!t) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    touchMoved = false;
  }, { passive: true });

  document.addEventListener("touchmove", function (event) {
    const t = event.touches && event.touches[0];
    if (!t) return;
    if (Math.abs(t.clientX - touchStartX) > 24 || Math.abs(t.clientY - touchStartY) > 24) touchMoved = true;
  }, { passive: true });

  window.addEventListener("pagehide", function () { save(); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") save();
  });

  document.addEventListener("click", function (event) {
    if (touchMoved) {
      touchMoved = false;
      event.preventDefault();
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (event.pointerType === "touch" && target instanceof HTMLElement) target.blur();

    const actionEl = target.closest("[data-action]");
    if (actionEl) {
      onAction(actionEl.getAttribute("data-action"), actionEl);
      return;
    }

    if (sidebarEl && sidebarEl.classList.contains("is-open") &&
        !target.closest("#sidebar") && !target.closest('[data-action="menu-toggle"]')) {
      closeMobileNav();
    }
  });

  document.addEventListener("input", function (event) {
    const target = event.target;
    if (!target) return;

    if (target.id === "bankSearch") {
      bankFilter.search = target.value;
      renderBankList();
      return;
    }

    if (target.id === "cfOptions") {
      populateCorrectOptions();
      return;
    }

    if (target.id === "oralText" && oralState && !oralState.finished) {
      oralState.items[oralState.index].transcript = target.value;
      return;
    }

    if (target.id === "examAnswerInput" && examState) {
      examState.answers[examState.questions[examState.index].id] = target.value;
      refreshExamProgress();
    }
  });

  document.addEventListener("change", function (event) {
    const target = event.target;
    if (!target) return;

    if (target.id === "cfType") {
      syncCustomTypeFields();
      return;
    }
    if (target.id === "bankCreator") {
      bankFilter.creator = target.value;
      renderBankList();
      return;
    }
    if (target.id === "bankCourse") {
      bankFilter.course = target.value;
      bankFilter.topic = "all";
      renderBank();
      return;
    }
    if (target.id === "bankTopic") {
      bankFilter.topic = target.value;
      renderBankList();
      return;
    }
    if (target.id === "bankType") {
      bankFilter.type = target.value;
      renderBankList();
      return;
    }
    if (target.id === "importFile") {
      importData(target.files && target.files[0]);
      target.value = "";
      return;
    }
    if (target.hasAttribute("data-setting")) {
      const key = target.getAttribute("data-setting");
      const raw = target.value;
      const value = key === "examCount" && raw === "all" ? "all" : Number(raw);
      if (value === "all" || !Number.isNaN(value)) {
        state.settings[key] = value;
        save();
        toast("Хадгалагдлаа");
      }
    }
  });

  window.addEventListener("hashchange", function () {
    render();
    mainEl.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeMobileNav();
  });

  /* =========================================================
     14. Эхлэл
     ========================================================= */

  initRemoteSync();
  render();
})();
