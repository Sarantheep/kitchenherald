/* ==========================================================================
   KITCHEN HERALD — ARTICLE READER CONTROLLER
   Full editorial reading UX: Text-to-Speech audio player (Web Speech API),
   Accessibility controls (font scale, light/dark/high-contrast, spacing),
   Quick Summary, TOC, Share, Bookmarks, History, Prev/Next & Related.
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.KH_DATA;
  const FULL = window.KH_FULL_ARTICLES || {};
  if (!DATA) return;

  const esc = (s = "") =>
    String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const STORAGE = {
    bookmarks: "kh-bookmarks",
    history: "kh-history",
    progress: "kh-progress",
    scheme: "kh-color-scheme",
    readingMode: "kh-reading-mode",
    fontSize: "kh-reader-font-size",
    spacing: "kh-reader-spacing",
  };

  function readJson(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
    } catch (_) {
      return fallback;
    }
  }
  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function showToast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("is-shown");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => t.classList.remove("is-shown"), 2400);
  }

  /* 1. RESOLVE ARTICLE */
  const params = new URLSearchParams(window.location.search);
  const reqId = params.get("id");
  const articleIndex = Math.max(0, DATA.articles.findIndex((a) => a.id === reqId));
  const article = DATA.articles[articleIndex] || DATA.articles[0];
  const fullData = FULL[article.id] || {};

  document.title = `${article.title} — Kitchen Herald`;

  /* Record structured Reading History entry */
  const rawHist = readJson(STORAGE.history, []);
  const normHist = rawHist
    .map((x) => (typeof x === "string" ? { id: x } : x))
    .filter((x) => x && x.id && x.id !== article.id);
  normHist.unshift({
    id: article.id,
    title: article.title,
    image: article.image,
    lastVisited: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
  });
  writeJson(STORAGE.history, normHist.slice(0, 15));

  /* Track genuine local article opens for honest Most Read ranking */
  try {
    const reads = readJson("kh-local-reads", {});
    reads[article.id] = (reads[article.id] || 0) + 1;
    writeJson("kh-local-reads", reads);
  } catch (_) {}

  /* Breadcrumbs */
  const bcEl = document.getElementById("article-breadcrumbs");
  if (bcEl) {
    bcEl.innerHTML = `
      <a href="index.html">Home</a>
      <span aria-hidden="true">/</span>
      <a href="${esc(DATA.categories[article.catKey] || DATA.categories.news)}">${esc(article.category)}</a>
      <span aria-hidden="true">/</span>
      <span aria-current="page" style="color:var(--ink)">${esc(article.title.slice(0, 56))}${article.title.length > 56 ? "…" : ""}</span>
    `;
  }

  /* Author / Dates / Reading Time */
  const authorName = fullData.authorName || article.author || "KH News Desk";
  const authorRole = fullData.authorRole || "Kitchen Herald Editorial";
  const initials = authorName
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const readTimeMin = fullData.readTimeMin || article.readTimeMin || 2;
  const publishedDisplay = article.date;
  const updatedDisplay = article.updatedDate || article.date;
  const showUpdated = updatedDisplay && updatedDisplay !== publishedDisplay;

  /* Quick Summary (strictly derived from real article content) */
  const summaryBullets = fullData.summaryBullets && fullData.summaryBullets.length
    ? fullData.summaryBullets
    : [article.excerpt];
  const keyFacts = fullData.keyFacts || [];

  const summaryHtml = `
    <section class="quick-summary-card" aria-labelledby="quick-summary-heading">
      <div class="quick-summary-head">
        <span class="kicker">Quick Read · Summary</span>
        <div style="display:flex;align-items:center;gap:0.6rem">
          <span class="read-time-tag">${readTimeMin} min read · Key Takeaways</span>
          <button type="button" class="ctrl-btn" id="quick-read-toggle" aria-expanded="true" aria-controls="quick-read-body">Collapse</button>
        </div>
      </div>
      <div id="quick-read-body">
        <h2 id="quick-summary-heading" style="margin:0 0 0.7rem;font-family:var(--font-serif);font-size:1.25rem">At a Glance</h2>
        <ul class="quick-summary-list">
          ${summaryBullets.map((b) => `<li>${esc(b)}</li>`).join("")}
        </ul>
        ${
          keyFacts.length
            ? `<div class="summary-facts-row" aria-label="Key figures mentioned in article">
                ${keyFacts.map((f) => `<span class="summary-fact-pill">${esc(f)}</span>`).join("")}
              </div>`
            : ""
        }
        <p class="summary-impact"><strong>Category Focus:</strong> ${esc((article.topics || [article.category]).join(" · "))} — sourced directly from Kitchen Herald’s published report.</p>
        <a href="#article-prose" class="btn btn-outline" style="padding:0.5rem 1rem;font-size:0.74rem">Read Full Article ↓</a>
      </div>
    </section>
  `;

  /* Body HTML (real article body or graceful fallback) */
  const bodyHtml = fullData.bodyHtml
    ? fullData.bodyHtml
    : `<p>${esc(article.excerpt)}</p><p>Read the complete published report on <a href="${esc(article.url)}" target="_blank" rel="noopener noreferrer">Kitchen Herald</a>.</p>`;

  /* Prev / Next */
  const prevArticle = DATA.articles[(articleIndex - 1 + DATA.articles.length) % DATA.articles.length];
  const nextArticle = DATA.articles[(articleIndex + 1) % DATA.articles.length];

  /* Render Main Article */
  const root = document.getElementById("article-root");
  if (root) {
    root.innerHTML = `
      <header class="article-header">
        <span class="kicker kicker-dot">${esc(article.category)}</span>
        <h1 class="article-headline">${esc(article.title)}</h1>
        <p class="article-deck">${esc(article.excerpt)}</p>
        <div class="article-byline-bar">
          <div class="author-block">
            <span class="author-avatar" aria-hidden="true">${esc(initials)}</span>
            <div>
              <strong>${esc(authorName)}</strong>
              <span>${esc(authorRole)}</span>
            </div>
          </div>
          <div class="article-dates-meta">
            <span><strong>Published:</strong> <time datetime="${esc(article.isoDate)}">${esc(publishedDisplay)}</time></span>
            ${showUpdated ? `<span><strong>Updated:</strong> ${esc(updatedDisplay)}</span>` : ""}
            <span><strong>Reading time:</strong> ${readTimeMin} min</span>
          </div>
        </div>
      </header>

      <!-- Accessibility & Reading Controls -->
      <div class="reader-toolbar" role="region" aria-label="Reading and accessibility preferences">
        <div class="reader-ctrl-group">
          <span class="reader-ctrl-label">Text Size</span>
          <button type="button" class="ctrl-btn" id="font-dec" aria-label="Decrease font size">A−</button>
          <button type="button" class="ctrl-btn" id="font-reset" aria-label="Reset font size">Reset</button>
          <button type="button" class="ctrl-btn" id="font-inc" aria-label="Increase font size">A+</button>
        </div>
        <div class="reader-ctrl-group">
          <span class="reader-ctrl-label">Mode</span>
          <button type="button" class="ctrl-btn" data-mode="light" aria-pressed="false">Light</button>
          <button type="button" class="ctrl-btn" data-mode="dark" aria-pressed="false">Dark</button>
          <button type="button" class="ctrl-btn" data-mode="high-contrast" aria-pressed="false">High Contrast</button>
        </div>
        <div class="reader-ctrl-group">
          <span class="reader-ctrl-label">Spacing</span>
          <button type="button" class="ctrl-btn" id="spacing-toggle" aria-pressed="false">Comfortable</button>
        </div>
        <div class="reader-ctrl-group">
          <label for="article-lang-select" class="reader-ctrl-label">Translate</label>
          <select id="article-lang-select" class="ctrl-btn" aria-label="Article language">
            <option value="en">English (Original)</option>
            <option value="ta">தமிழ் (Tamil)</option>
          </select>
        </div>
      </div>
      <div class="translate-banner" id="translate-banner" hidden role="status" aria-live="polite">
        <span id="translate-banner-text"></span>
        <button type="button" class="ctrl-btn" id="translate-revert-btn">Show Original English</button>
      </div>

      <!-- Listen to Article — Real Text-to-Speech Player -->
      <section class="tts-player" id="tts-player" aria-label="Listen to this article">
        <div class="tts-top-row">
          <div class="tts-title-row">
            <span class="tts-pulse-dot" aria-hidden="true"></span>
            <strong>Listen to Article</strong>
            <span id="tts-state-label" class="read-time-tag" style="color:rgba(255,255,255,0.72)">Ready · ${readTimeMin} min audio</span>
          </div>
          <div class="tts-controls-row">
            <button type="button" class="tts-btn" id="tts-prev" aria-label="Previous paragraph">⏮ Back</button>
            <button type="button" class="tts-btn tts-btn-primary" id="tts-play" aria-label="Play article audio">▶ Listen</button>
            <button type="button" class="tts-btn" id="tts-next" aria-label="Next paragraph">Forward ⏭</button>
            <button type="button" class="tts-btn" id="tts-stop" aria-label="Stop audio playback">■ Stop</button>
          </div>
        </div>

        <div class="tts-progress-wrap">
          <span class="tts-time" id="tts-elapsed">0:00</span>
          <div class="tts-progress-bar" id="tts-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="Audio progress" tabindex="0">
            <div class="tts-progress-fill" id="tts-progress-fill"></div>
          </div>
          <span class="tts-time" id="tts-remaining">-${readTimeMin}:00</span>
        </div>

        <div class="tts-settings-row">
          <div class="reader-ctrl-group" role="group" aria-label="Playback speed">
            <span class="reader-ctrl-label" style="color:rgba(255,255,255,0.7)">Speed</span>
            ${[0.75, 1, 1.25, 1.5, 2]
              .map((spd) => `<button type="button" class="tts-speed-btn" data-speed="${spd}" aria-pressed="${spd === 1}">${spd}x</button>`)
              .join("")}
          </div>
          <div class="reader-ctrl-group">
            <label for="tts-lang" class="visually-hidden">Audio language</label>
            <select id="tts-lang" class="tts-select" aria-label="Language selection">
              <option value="all">All Languages</option>
            </select>
            <label for="tts-voice" class="visually-hidden">Audio voice</label>
            <select id="tts-voice" class="tts-select" aria-label="Voice selection">
              <option value="">Default System Voice</option>
            </select>
          </div>
        </div>
      </section>

      <!-- Main Editorial Reading Column + Sticky TOC Sidebar -->
      <div class="article-layout-grid">
        <div>
          <figure class="article-hero-figure">
            <img src="${esc(article.image)}" alt="${esc(article.title)}"${article.pos ? ` style="object-position:${esc(article.pos)}"` : ""}>
            <figcaption>${esc(article.category)} · Published on Kitchen Herald · <a href="${esc(article.url)}" target="_blank" rel="noopener noreferrer" style="text-decoration:underline">Original Source ↗</a></figcaption>
          </figure>

          ${summaryHtml}

          <div class="article-prose" id="article-prose" data-line-spacing="standard">
            ${bodyHtml}
          </div>

          <div class="prev-next-nav" aria-label="Article navigation">
            <a href="article.html?id=${encodeURIComponent(prevArticle.id)}" class="prev-next-card card-link">
              <span class="kicker">← Previous Article</span>
              <h3 class="story-title">${esc(prevArticle.title)}</h3>
            </a>
            <a href="article.html?id=${encodeURIComponent(nextArticle.id)}" class="prev-next-card is-next card-link">
              <span class="kicker">Next Article →</span>
              <h3 class="story-title">${esc(nextArticle.title)}</h3>
            </a>
          </div>
        </div>

        <aside class="article-sidebar-sticky" aria-label="Article navigation and actions">
          <div class="toc-box">
            <h3>Table of Contents</h3>
            <ul class="toc-list" id="toc-list"></ul>
          </div>

          <div class="toc-box">
            <h3>Save &amp; Share</h3>
            <div class="share-box">
              <button type="button" class="share-btn" id="article-bookmark-side" aria-pressed="false">Bookmark</button>
              <button type="button" class="share-btn" id="share-as-image-btn">Share as Image</button>
              <button type="button" class="share-btn" id="share-copy">Copy Link</button>
              <button type="button" class="share-btn" id="share-native">Share…</button>
              <a class="share-btn" href="https://x.com/intent/tweet?text=${encodeURIComponent(article.title)}&url=${encodeURIComponent(article.url)}" target="_blank" rel="noopener noreferrer">X</a>
              <a class="share-btn" href="https://www.linkedin.com/shareArticle?mini=true&title=${encodeURIComponent(article.title)}&url=${encodeURIComponent(article.url)}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
              <a class="share-btn" href="https://api.whatsapp.com/send?text=${encodeURIComponent(article.title + " — " + article.url)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </div>
          </div>

          <div class="toc-box">
            <h3>Original Publication</h3>
            <a href="${esc(article.url)}" target="_blank" rel="noopener noreferrer" class="view-all-link">View on kitchenherald.com ↗</a>
          </div>
        </aside>
      </div>
    `;
  }

  /* 2. AUTO-GENERATED TABLE OF CONTENTS */
  const prose = document.getElementById("article-prose");
  const tocList = document.getElementById("toc-list");
  if (prose && tocList) {
    const headings = Array.from(prose.querySelectorAll("h2, h3")).filter((h) => h.textContent.trim().length > 2);
    const items = [
      { id: "quick-summary-heading", text: "Quick Article Summary" },
    ];
    headings.forEach((h, i) => {
      if (!h.id) h.id = `section-${i + 1}`;
      items.push({ id: h.id, text: h.textContent.trim() });
    });
    items.push({ id: "related-heading", text: "Related Articles" });
    tocList.innerHTML = items
      .map((item) => `<li><a href="#${esc(item.id)}">${esc(item.text)}</a></li>`)
      .join("");
  }

  /* 3. RELATED ARTICLES */
  const relatedGrid = document.getElementById("related-grid");
  if (relatedGrid) {
    const related = DATA.articles
      .filter((a) => a.id !== article.id)
      .sort((a, b) => {
        const aScore = (a.catKey === article.catKey ? 2 : 0) + (a.topics || []).filter((t) => (article.topics || []).includes(t)).length;
        const bScore = (b.catKey === article.catKey ? 2 : 0) + (b.topics || []).filter((t) => (article.topics || []).includes(t)).length;
        return bScore - aScore;
      })
      .slice(0, 3);

    relatedGrid.innerHTML = related
      .map(
        (a) => `
      <article class="editorial-card">
        <a href="article.html?id=${encodeURIComponent(a.id)}" class="card-link" style="display:flex;flex-direction:column;height:100%">
          <div class="media-frame ratio-3-2"><img src="${esc(a.image)}" alt="${esc(a.title)}" loading="lazy" style="object-position:${esc(a.pos || "center")}"></div>
          <span class="kicker">${esc(a.category)}</span>
          <h3 class="story-title">${esc(a.title)}</h3>
          <div class="article-meta" style="margin-top:auto"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2} min read</div>
        </a>
      </article>`
      )
      .join("");
  }

  /* 4. BOOKMARKS & SHARE */
  const bmBtns = [document.getElementById("article-bookmark-top"), document.getElementById("article-bookmark-side")].filter(Boolean);
  function syncBookmarkUI() {
    const saved = readJson(STORAGE.bookmarks, []).includes(article.id);
    bmBtns.forEach((btn) => {
      btn.setAttribute("aria-pressed", saved ? "true" : "false");
      if (btn.id === "article-bookmark-side") {
        btn.textContent = saved ? "✓ Saved" : "Bookmark";
      } else {
        btn.style.color = saved ? "var(--kh-red)" : "";
      }
    });
  }
  syncBookmarkUI();
  bmBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const list = readJson(STORAGE.bookmarks, []);
      const idx = list.indexOf(article.id);
      if (idx > -1) {
        list.splice(idx, 1);
        showToast("Removed from saved reading list");
      } else {
        list.unshift(article.id);
        showToast("Saved to your reading list");
      }
      writeJson(STORAGE.bookmarks, list);
      syncBookmarkUI();
    });
  });

  document.getElementById("share-copy")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast("Article link copied to clipboard");
    } catch (_) {
      showToast("Copy link unavailable in this browser");
    }
  });
  document.getElementById("share-native")?.addEventListener("click", async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: article.title, text: article.excerpt, url: window.location.href });
      } catch (_) {}
    } else {
      showToast("Use X, LinkedIn, WhatsApp or Copy Link to share");
    }
  });

  /* 5. ACCESSIBILITY & READING CONTROLS */
  const schemeMeta = document.querySelector('meta[name="color-scheme"]');
  let currentSize = Number(localStorage.getItem(STORAGE.fontSize)) || 1.07;
  function applyFontSize(sz) {
    currentSize = Math.max(0.9, Math.min(1.45, Math.round(sz * 100) / 100));
    document.documentElement.style.setProperty("--reader-font-size", `${currentSize}rem`);
    try { localStorage.setItem(STORAGE.fontSize, String(currentSize)); } catch (_) {}
  }
  applyFontSize(currentSize);

  document.getElementById("font-dec")?.addEventListener("click", () => applyFontSize(currentSize - 0.08));
  document.getElementById("font-inc")?.addEventListener("click", () => applyFontSize(currentSize + 0.08));
  document.getElementById("font-reset")?.addEventListener("click", () => applyFontSize(1.07));

  const spacingBtn = document.getElementById("spacing-toggle");
  function applySpacing(val) {
    if (!prose || !spacingBtn) return;
    prose.setAttribute("data-line-spacing", val);
    spacingBtn.setAttribute("aria-pressed", val === "relaxed" ? "true" : "false");
    try { localStorage.setItem(STORAGE.spacing, val); } catch (_) {}
  }
  applySpacing(localStorage.getItem(STORAGE.spacing) === "relaxed" ? "relaxed" : "standard");
  spacingBtn?.addEventListener("click", () => {
    const next = prose.getAttribute("data-line-spacing") === "relaxed" ? "standard" : "relaxed";
    applySpacing(next);
  });

  const modeBtns = Array.from(document.querySelectorAll("[data-mode]"));
  function applyReadingMode(mode) {
    if (mode === "high-contrast") {
      document.documentElement.setAttribute("data-reading-mode", "high-contrast");
      try { localStorage.setItem(STORAGE.readingMode, "high-contrast"); } catch (_) {}
    } else {
      document.documentElement.removeAttribute("data-reading-mode");
      try { localStorage.removeItem(STORAGE.readingMode); } catch (_) {}
      if (schemeMeta) schemeMeta.content = mode;
      try { localStorage.setItem(STORAGE.scheme, mode); } catch (_) {}
    }
    modeBtns.forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === mode ? "true" : "false"));
  }

  const initMode =
    localStorage.getItem(STORAGE.readingMode) === "high-contrast"
      ? "high-contrast"
      : localStorage.getItem(STORAGE.scheme) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  modeBtns.forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === initMode ? "true" : "false"));
  modeBtns.forEach((btn) => btn.addEventListener("click", () => applyReadingMode(btn.dataset.mode)));

  document.getElementById("theme-toggle")?.addEventListener("click", () => {
    const curDark =
      document.documentElement.getAttribute("data-reading-mode") === "high-contrast" ||
      schemeMeta?.content === "dark" ||
      (schemeMeta?.content === "light dark" && matchMedia("(prefers-color-scheme: dark)").matches);
    applyReadingMode(curDark ? "light" : "dark");
  });

  /* 6. REAL TEXT-TO-SPEECH ENGINE (Web Speech API) */
  const ttsPlayer = document.getElementById("tts-player");
  const playBtn = document.getElementById("tts-play");
  const stopBtn = document.getElementById("tts-stop");
  const prevBtn = document.getElementById("tts-prev");
  const nextBtn = document.getElementById("tts-next");
  const stateLabel = document.getElementById("tts-state-label");
  const elapsedEl = document.getElementById("tts-elapsed");
  const remainingEl = document.getElementById("tts-remaining");
  const progressBar = document.getElementById("tts-progress-bar");
  const progressFill = document.getElementById("tts-progress-fill");
  const langSel = document.getElementById("tts-lang");
  const voiceSel = document.getElementById("tts-voice");
  const speedBtns = Array.from(document.querySelectorAll(".tts-speed-btn"));

  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  const blocks = prose
    ? Array.from(prose.querySelectorAll("p, h2, h3, li")).filter((el) => el.textContent.trim().length > 2)
    : [];
  const totalWords = blocks.reduce((acc, el) => acc + el.textContent.trim().split(/\s+/).length, 0);

  let rate = 1;
  let currentIdx = 0;
  let isSpeaking = false;
  let isPaused = false;
  let allVoices = [];

  const fmtTime = (sec) => {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    return `${m}:${String(s % 60).padStart(2, "0")}`;
  };

  function wordsUpTo(idx) {
    return blocks.slice(0, idx).reduce((acc, el) => acc + el.textContent.trim().split(/\s+/).length, 0);
  }

  function updateTtsProgress(idx) {
    const spoken = wordsUpTo(idx);
    const pct = totalWords ? Math.round((spoken / totalWords) * 100) : 0;
    const totalSec = (totalWords / (175 * rate)) * 60;
    const elapsedSec = (spoken / (175 * rate)) * 60;
    if (progressFill) progressFill.style.width = `${pct}%`;
    if (progressBar) progressBar.setAttribute("aria-valuenow", String(pct));
    if (elapsedEl) elapsedEl.textContent = fmtTime(elapsedSec);
    if (remainingEl) remainingEl.textContent = `-${fmtTime(totalSec - elapsedSec)}`;
  }

  function clearHighlight() {
    blocks.forEach((b) => b.classList.remove("tts-active-para"));
  }

  function populateVoices() {
    if (!synth || !voiceSel || !langSel) return;
    allVoices = synth.getVoices();
    const langs = [...new Set(allVoices.map((v) => v.lang).filter(Boolean))].sort();
    const prevLang = langSel.value || "all";
    langSel.innerHTML = `<option value="all">All Languages (${langs.length})</option>` + langs.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join("");
    if (langs.includes(prevLang)) langSel.value = prevLang;
    filterVoicesByLang();
  }

  function filterVoicesByLang() {
    if (!voiceSel) return;
    const lang = langSel?.value || "all";
    const list = lang === "all" ? allVoices : allVoices.filter((v) => v.lang === lang);
    voiceSel.innerHTML =
      `<option value="">Default Voice</option>` +
      list.map((v) => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join("");
  }

  if (!synth) {
    if (stateLabel) stateLabel.textContent = "Text-to-Speech unavailable in this browser";
    [playBtn, stopBtn, prevBtn, nextBtn].forEach((b) => { if (b) b.disabled = true; });
  } else {
    populateVoices();
    if ("onvoiceschanged" in synth) synth.onvoiceschanged = populateVoices;
    langSel?.addEventListener("change", filterVoicesByLang);
    updateTtsProgress(0);

    function speakFrom(idx) {
      if (!blocks.length) return;
      synth.cancel();
      clearHighlight();
      currentIdx = Math.max(0, Math.min(blocks.length - 1, idx));
      const el = blocks[currentIdx];
      el.classList.add("tts-active-para");
      el.scrollIntoView({ behavior: "smooth", block: "center" });

      const utter = new SpeechSynthesisUtterance(el.textContent.trim());
      utter.rate = rate;
      const chosenVoice = allVoices.find((v) => v.name === voiceSel?.value);
      if (chosenVoice) {
        utter.voice = chosenVoice;
        utter.lang = chosenVoice.lang;
      }

      isSpeaking = true;
      isPaused = false;
      ttsPlayer?.classList.add("is-playing");
      if (playBtn) playBtn.textContent = "⏸ Pause";
      if (stateLabel) stateLabel.textContent = `Reading paragraph ${currentIdx + 1} of ${blocks.length} (${rate}x)`;
      updateTtsProgress(currentIdx);

      utter.onend = () => {
        if (!isSpeaking) return;
        if (currentIdx + 1 < blocks.length) {
          speakFrom(currentIdx + 1);
        } else {
          stopTts(true);
        }
      };
      utter.onerror = () => {
        if (stateLabel) stateLabel.textContent = "Playback interrupted";
      };

      synth.speak(utter);
    }

    function stopTts(completed = false) {
      isSpeaking = false;
      isPaused = false;
      synth.cancel();
      clearHighlight();
      ttsPlayer?.classList.remove("is-playing");
      if (playBtn) playBtn.textContent = "▶ Listen";
      if (completed) {
        currentIdx = 0;
        if (stateLabel) stateLabel.textContent = "Finished listening";
        updateTtsProgress(blocks.length);
      } else {
        currentIdx = 0;
        if (stateLabel) stateLabel.textContent = `Ready · ${readTimeMin} min audio`;
        updateTtsProgress(0);
      }
    }

    playBtn?.addEventListener("click", () => {
      if (!isSpeaking) {
        speakFrom(currentIdx);
      } else if (isPaused) {
        synth.resume();
        isPaused = false;
        ttsPlayer?.classList.add("is-playing");
        playBtn.textContent = "⏸ Pause";
        if (stateLabel) stateLabel.textContent = `Reading paragraph ${currentIdx + 1} of ${blocks.length} (${rate}x)`;
      } else {
        synth.pause();
        isPaused = true;
        ttsPlayer?.classList.remove("is-playing");
        playBtn.textContent = "▶ Resume";
        if (stateLabel) stateLabel.textContent = "Paused";
      }
    });

    stopBtn?.addEventListener("click", () => stopTts(false));
    prevBtn?.addEventListener("click", () => speakFrom(currentIdx - 1));
    nextBtn?.addEventListener("click", () => speakFrom(currentIdx + 1));

    progressBar?.addEventListener("click", (e) => {
      const r = progressBar.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const targetIdx = Math.floor(frac * blocks.length);
      speakFrom(targetIdx);
    });

    speedBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        rate = Number(btn.dataset.speed) || 1;
        speedBtns.forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
        updateTtsProgress(currentIdx);
        if (isSpeaking && !isPaused) speakFrom(currentIdx);
      });
    });

    window.addEventListener("beforeunload", () => synth.cancel());
  }

  /* 7. READING PROGRESS BAR + SAVE & RESTORE POSITION */
  const rp = document.getElementById("article-reading-progress");
  const savedProgMap = readJson(STORAGE.progress, {});
  const prevSaved = savedProgMap[article.id];
  if (prevSaved && prevSaved.scrollY > 280 && prevSaved.pct < 90) {
    setTimeout(() => {
      window.scrollTo({ top: prevSaved.scrollY, behavior: "smooth" });
      showToast(`Resumed at ${prevSaved.pct}% of article`);
    }, 350);
  }
  let progTimer = null;
  window.addEventListener(
    "scroll",
    () => {
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      const frac = docH > 0 ? Math.min(1, Math.max(0, window.scrollY / docH)) : 0;
      if (rp) rp.style.transform = `scaleX(${frac})`;
      clearTimeout(progTimer);
      progTimer = setTimeout(() => {
        const map = readJson(STORAGE.progress, {});
        map[article.id] = { pct: Math.round(frac * 100), scrollY: Math.round(window.scrollY) };
        writeJson(STORAGE.progress, map);
      }, 300);
    },
    { passive: true }
  );

  /* 8. QUICK READ EXPAND / COLLAPSE */
  const qrToggle = document.getElementById("quick-read-toggle");
  const qrBody = document.getElementById("quick-read-body");
  qrToggle?.addEventListener("click", () => {
    const expanded = qrToggle.getAttribute("aria-expanded") === "true";
    qrToggle.setAttribute("aria-expanded", expanded ? "false" : "true");
    qrToggle.textContent = expanded ? "Expand" : "Collapse";
    if (qrBody) qrBody.hidden = expanded;
  });

  /* 9. REAL ENGLISH ↔ TAMIL TRANSLATION (Live Google Translate API + Honest Fallback) */
  const langSelect = document.getElementById("article-lang-select");
  const trBanner = document.getElementById("translate-banner");
  const trBannerText = document.getElementById("translate-banner-text");
  const trRevert = document.getElementById("translate-revert-btn");
  const origHeadline = document.querySelector(".article-headline")?.textContent || "";
  const origDeck = document.querySelector(".article-deck")?.textContent || "";
  const origProseHtml = prose ? prose.innerHTML : "";
  const taCache = {};

  async function translateText(text, targetLang) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Translation service unavailable");
    const json = await res.json();
    return (json[0] || []).map((chunk) => chunk[0]).join("");
  }

  function revertEnglish() {
    if (langSelect) langSelect.value = "en";
    const h = document.querySelector(".article-headline");
    const d = document.querySelector(".article-deck");
    if (h) h.textContent = origHeadline;
    if (d) d.textContent = origDeck;
    if (prose) prose.innerHTML = origProseHtml;
    if (trBanner) trBanner.hidden = true;
  }

  trRevert?.addEventListener("click", revertEnglish);
  langSelect?.addEventListener("change", async () => {
    const target = langSelect.value;
    if (target === "en") { revertEnglish(); return; }
    if (!trBanner || !trBannerText || !prose) return;
    trBanner.hidden = false;
    trBannerText.textContent = "Translating article into Tamil via Google Translate…";
    try {
      if (!taCache.done) {
        const hEl = document.querySelector(".article-headline");
        const dEl = document.querySelector(".article-deck");
        const ps = Array.from(prose.querySelectorAll("p")).slice(0, 14);
        const [th, td] = await Promise.all([translateText(origHeadline, "ta"), translateText(origDeck, "ta")]);
        const tps = await Promise.all(ps.map((p) => (p.textContent.trim() ? translateText(p.textContent.trim(), "ta") : Promise.resolve(""))));
        taCache.headline = th;
        taCache.deck = td;
        taCache.paras = tps;
        taCache.done = true;
      }
      const hEl = document.querySelector(".article-headline");
      const dEl = document.querySelector(".article-deck");
      if (hEl) hEl.textContent = taCache.headline;
      if (dEl) dEl.textContent = taCache.deck;
      Array.from(prose.querySelectorAll("p")).slice(0, 14).forEach((p, i) => {
        if (taCache.paras[i]) p.textContent = taCache.paras[i];
      });
      trBannerText.innerHTML = `Automated Tamil translation (Google Translate). Refer to the English original or visit <a href="https://tamil.kitchenherald.com/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:var(--kh-red)">Kitchen Herald Tamil ↗</a>.`;
    } catch (_) {
      trBannerText.innerHTML = `Live translation requires an active network connection or translation API backend. Browse official Tamil reporting at <a href="https://tamil.kitchenherald.com/" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;color:var(--kh-red)">tamil.kitchenherald.com ↗</a>.`;
      langSelect.value = "en";
    }
  });

  /* 10. SHARE AS IMAGE (1200x630 PNG via HTML5 Canvas) */
  const shareImgDialog = document.getElementById("share-img-dialog");
  const shareCanvas = document.getElementById("share-card-canvas");

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = text.split(" ");
    let line = "";
    let lines = 0;
    for (let i = 0; i < words.length; i++) {
      const test = line + words[i] + " ";
      if (ctx.measureText(test).width > maxWidth && i > 0) {
        ctx.fillText(line.trim(), x, y);
        line = words[i] + " ";
        y += lineHeight;
        lines++;
        if (lines >= maxLines - 1) break;
      } else {
        line = test;
      }
    }
    ctx.fillText(line.trim() + (lines >= maxLines - 1 ? "…" : ""), x, y);
  }

  function drawShareCard(imgEl = null) {
    if (!shareCanvas) return;
    const ctx = shareCanvas.getContext("2d");
    const W = 1200, H = 630;
    ctx.fillStyle = "#171717";
    ctx.fillRect(0, 0, W, H);

    // Optional right-side cover photo (CORS-safe)
    if (imgEl) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(730, 0, 470, H);
      ctx.clip();
      const ratio = Math.max(470 / imgEl.naturalWidth, H / imgEl.naturalHeight);
      const dw = imgEl.naturalWidth * ratio;
      const dh = imgEl.naturalHeight * ratio;
      ctx.drawImage(imgEl, 730 + (470 - dw) / 2, (H - dh) / 2, dw, dh);
      const grad = ctx.createLinearGradient(730, 0, 920, 0);
      grad.addColorStop(0, "#171717");
      grad.addColorStop(1, "rgba(23,23,23,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(730, 0, 190, H);
      ctx.restore();
    } else {
      ctx.fillStyle = "#222224";
      ctx.fillRect(760, 40, 400, 550);
      ctx.fillStyle = "#D93642";
      ctx.fillRect(760, 40, 400, 6);
    }

    // Crimson top accent strip
    ctx.fillStyle = "#D93642";
    ctx.fillRect(0, 0, 740, 8);

    // Brand wordmark
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 30px Georgia, serif";
    ctx.fillText("KITCHEN ", 64, 86);
    const kw = ctx.measureText("KITCHEN ").width;
    ctx.fillStyle = "#D93642";
    ctx.fillText("HERALD", 64 + kw, 86);
    ctx.fillStyle = "#BBBBBB";
    ctx.font = "600 14px sans-serif";
    ctx.fillText("B2B MEDIA FOR THE CULINARY INDUSTRY", 64, 114);

    // Category
    ctx.fillStyle = "#D93642";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText(article.category.toUpperCase(), 64, 196);

    // Headline
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 46px Georgia, serif";
    wrapText(ctx, article.title, 64, 256, 630, 58, 4);

    // Meta footer
    ctx.fillStyle = "#3A3A3A";
    ctx.fillRect(64, 520, 620, 1);
    ctx.fillStyle = "#BBBBBB";
    ctx.font = "500 18px sans-serif";
    ctx.fillText(`${publishedDisplay}  ·  ${readTimeMin} min read`, 64, 560);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("kitchenherald.com", 64, 592);
  }

  document.getElementById("share-as-image-btn")?.addEventListener("click", () => {
    if (!shareImgDialog || !shareCanvas) return;
    drawShareCard(null);
    const probe = new Image();
    probe.crossOrigin = "anonymous";
    probe.onload = () => {
      try {
        drawShareCard(probe);
        shareCanvas.toDataURL("image/png"); // Verify untainted canvas
      } catch (_) {
        drawShareCard(null);
      }
    };
    probe.onerror = () => drawShareCard(null);
    probe.src = article.image;
    shareImgDialog.showModal();
  });

  document.getElementById("share-img-download")?.addEventListener("click", () => {
    if (!shareCanvas) return;
    try {
      const a = document.createElement("a");
      a.download = `kitchen-herald-${article.id}.png`;
      a.href = shareCanvas.toDataURL("image/png");
      a.click();
      showToast("Shareable PNG downloaded");
    } catch (_) {
      showToast("Could not export image due to browser CORS policy");
    }
  });

  document.getElementById("share-img-native")?.addEventListener("click", () => {
    if (!shareCanvas) return;
    shareCanvas.toBlob(async (blob) => {
      if (blob && navigator.canShare?.({ files: [new File([blob], `kh-${article.id}.png`, { type: "image/png" })] })) {
        try {
          await navigator.share({
            files: [new File([blob], `kh-${article.id}.png`, { type: "image/png" })],
            title: article.title,
            url: window.location.href,
          });
          return;
        } catch (_) {}
      }
      showToast("Use Download PNG to share on WhatsApp or LinkedIn");
    }, "image/png");
  });
})();
