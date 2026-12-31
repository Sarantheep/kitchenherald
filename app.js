/* ==========================================================================
   KITCHEN HERALD — ENHANCED INTERACTIVE HOMEPAGE CONTROLLER
   Preserves all original design & links while adding:
   - Today's Culinary Briefing + Web Speech API Listen to Briefing
   - Smart Search (title, category, author, keywords) + quick chips
   - Bookmarks, Reading History, Continue Reading & Interest Preferences
   - Latest News filter + Sort + Load More pagination
   - Trending in Hospitality topic switcher
   - Industry Insights (real figures + live archive bar chart + interview)
   - Dedicated 2-Ad System (auto-hides if empty, zero ads elsewhere)
   - Digital Magazine Flipbook Reader (real 32/36/40 pages + Fullscreen)
   - Hospitality Event Calendar (Card / Calendar toggle)
   - Newsletter validation, topic prefs & success/error states
   ========================================================================== */

(function () {
  "use strict";

  const DATA = window.KH_DATA;
  const MAG_PAGES = window.KH_MAGAZINE_PAGES || {};
  if (!DATA) return;

  const STORAGE = {
    bookmarks: "kh-bookmarks",
    history: "kh-history",
    progress: "kh-progress",
    interests: "kh-interests",
    alertsEmail: "kh-alerts-email",
    jobAlerts: "kh-job-alerts",
    scheme: "kh-color-scheme",
    nlTopics: "kh-nl-topics",
  };

  const esc = (str = "") =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  const readJson = (k, fb) => {
    try { return JSON.parse(localStorage.getItem(k) || "null") ?? fb; } catch (_) { return fb; }
  };
  const writeJson = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  };

  const articleHref = (a) => `article.html?id=${encodeURIComponent(a.id)}`;
  const arrowSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;
  const bmSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`;
  const playSvg = (sm = false) =>
    `<svg width="${sm ? 16 : 24}" height="${sm ? 16 : 24}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;

  const byCat = (catKey) => DATA.articles.filter((a) => a.catKey === catKey);
  const byId = (id) => DATA.articles.find((a) => a.id === id);
  const imgTag = (a, cls = "", eager = false) => {
    const fallback = a.imageFallback ? ` data-fallback="${esc(a.imageFallback)}"` : "";
    const styles = [];
    if (a.pos) styles.push(`object-position:${esc(a.pos)}`);
    if (a.contain) styles.push("object-fit:contain");
    const styleAttr = styles.length ? ` style="${styles.join(";")}"` : "";
    const load = eager ? 'fetchpriority="high"' : 'loading="lazy"';
    return `<img src="${esc(a.image)}" alt="${esc(a.title)}" class="${cls}"${styleAttr}${fallback} ${load} decoding="async">`;
  };

  function showToast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("is-shown");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => t.classList.remove("is-shown"), 2200);
  }

  function isBookmarked(id) {
    return readJson(STORAGE.bookmarks, []).includes(id);
  }

  function toggleBookmark(id) {
    const list = readJson(STORAGE.bookmarks, []);
    const i = list.indexOf(id);
    if (i > -1) {
      list.splice(i, 1);
      showToast("Removed from saved reading list");
    } else {
      list.unshift(id);
      showToast("Saved to your reading list");
    }
    writeJson(STORAGE.bookmarks, list);
    syncAllBookmarkButtons();
  }

  function bmButton(id) {
    const saved = isBookmarked(id);
    return `<button type="button" class="card-bookmark-btn" data-bookmark-id="${esc(id)}" aria-pressed="${saved}" aria-label="${saved ? "Remove bookmark" : "Bookmark article"}">${bmSvg}</button>`;
  }

  function syncAllBookmarkButtons() {
    const saved = readJson(STORAGE.bookmarks, []);
    const badge = document.getElementById("bookmark-badge");
    if (badge) {
      badge.textContent = String(saved.length);
      badge.hidden = saved.length === 0;
    }
    document.querySelectorAll("[data-bookmark-id]").forEach((btn) => {
      const active = saved.includes(btn.dataset.bookmarkId);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.setAttribute("aria-label", active ? "Remove bookmark" : "Bookmark article");
    });
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-bookmark-id]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    toggleBookmark(btn.dataset.bookmarkId);
  });

  /* ------------------------------------------------------------------------
     1. LIVE UTILITY BAR DATE & CONTINUE READING BAR
     ------------------------------------------------------------------------ */
  const dateEl = document.getElementById("live-date");
  if (dateEl) {
    try {
      dateEl.textContent = new Intl.DateTimeFormat("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date());
    } catch (_) {}
  }

  function getHistoryObjects() {
    const raw = readJson(STORAGE.history, []);
    return raw
      .map((entry) => {
        if (typeof entry === "string") {
          const a = byId(entry);
          return a ? { id: a.id, title: a.title, image: a.image, lastVisited: a.date } : null;
        }
        return entry && entry.id ? entry : null;
      })
      .filter(Boolean);
  }

  function renderContinueReading() {
    const bar = document.getElementById("continue-reading-bar");
    const titleEl = document.getElementById("continue-reading-title");
    const linkEl = document.getElementById("continue-reading-link");
    if (!bar || !titleEl || !linkEl) return;
    const hist = getHistoryObjects();
    const progMap = readJson(STORAGE.progress, {});
    // Skip completed articles (>= 90% scrolled)
    const unfinished = hist.find((h) => {
      const p = progMap[h.id];
      return !p || (p.pct ?? 0) < 90;
    });
    if (!unfinished) {
      bar.hidden = true;
      return;
    }
    const art = byId(unfinished.id);
    if (!art) {
      bar.hidden = true;
      return;
    }
    const pct = progMap[art.id]?.pct || 0;
    titleEl.textContent = pct > 5 ? `${art.title} (${pct}% read)` : art.title;
    linkEl.href = articleHref(art);
    bar.hidden = false;
  }
  renderContinueReading();

  /* ------------------------------------------------------------------------
     2. SECTION 02 — HERO / FEATURED STORIES
     ------------------------------------------------------------------------ */
  const heroGrid = document.getElementById("hero-grid");
  if (heroGrid) {
    const lead = DATA.articles.find((a) => a.featured) || DATA.articles[0];
    const support = DATA.articles.filter((a) => a.id !== lead.id).slice(0, 3);
    const [supFirst, ...supRest] = support;

    heroGrid.innerHTML = `
      <article class="hero-lead">
        <a href="${esc(articleHref(lead))}" class="card-link">
          <div class="media-frame ratio-16-10">
            ${imgTag(lead, "", true)}
          </div>
          <div class="hero-lead-meta">
            <span class="kicker kicker-dot">${esc(lead.category)} · Cover Story</span>
            <div class="article-meta">
              <time datetime="${esc(lead.isoDate)}">${esc(lead.date)}</time>
              <span>· ${lead.readTimeMin || 2} min read</span>
            </div>
          </div>
          <h1 class="hero-lead-title">${esc(lead.title)}</h1>
          <p class="hero-lead-excerpt">${esc(lead.excerpt)}</p>
          <span class="hero-read-more">Read Cover Story ${arrowSvg}</span>
        </a>
      </article>

      <aside class="hero-rail" aria-label="Latest hot news">
        <div class="hero-rail-head">
          <h2 class="hero-rail-heading">Latest Hot News</h2>
          <a href="${esc(DATA.categories.news)}" class="kicker">See All →</a>
        </div>
        <div class="hero-support-list">
          <article class="hero-support-lead">
            <a href="${esc(articleHref(supFirst))}" class="card-link">
              <div class="media-frame ratio-16-9"${supFirst.bg ? ` style="background:${esc(supFirst.bg)}"` : ""}>
                ${imgTag(supFirst, "", true)}
              </div>
              <span class="kicker kicker-dot">${esc(supFirst.category)}</span>
              <h3 class="story-title">${esc(supFirst.title)}</h3>
              <p class="hero-support-lead-excerpt">${esc(supFirst.excerpt)}</p>
              <div class="article-meta"><time datetime="${esc(supFirst.isoDate)}">${esc(supFirst.date)}</time> · ${supFirst.readTimeMin || 2} min read</div>
            </a>
          </article>
          ${supRest
            .map(
              (a) => `
            <article class="hero-support-item">
              <div>
                <a href="${esc(articleHref(a))}" class="card-link">
                  <span class="kicker">${esc(a.category)}</span>
                  <h3 class="story-title">${esc(a.title)}</h3>
                  <div class="article-meta"><time datetime="${esc(a.isoDate)}">${esc(a.date)}</time> · ${a.readTimeMin || 2} min</div>
                </a>
              </div>
              <a href="${esc(articleHref(a))}" class="media-frame ratio-4-3" aria-hidden="true" tabindex="-1">
                ${imgTag(a)}
              </a>
            </article>`
            )
            .join("")}
        </div>
      </aside>
    `;
  }

  /* Industry Wire Strip — Continuous Seamless Infinite Marquee */
  const wireItems = document.getElementById("wire-items");

  if (wireItems) {
    const latestWire = [...DATA.articles]
      .sort((a, b) => (b.isoDate || "").localeCompare(a.isoDate || ""))
      .slice(0, 8);

    const buildWireSeq = (dup = false) =>
      `<div class="wire-sequence"${dup ? ' aria-hidden="true"' : ""}>` +
      latestWire
        .map(
          (a, i) => `
          <a href="${esc(articleHref(a))}" class="wire-item"${dup ? ' tabindex="-1"' : ""}>
            <span class="wire-item-idx">${String(i + 1).padStart(2, "0")}</span>
            <span>${esc(a.title)}</span>
          </a>`
        )
        .join("") +
      `</div>`;

    wireItems.className = "wire-track";
    wireItems.innerHTML = buildWireSeq(false) + buildWireSeq(true);
    wireItems.style.setProperty("--wire-duration", `${Math.max(36, latestWire.length * 9)}s`);
  }

  /* ------------------------------------------------------------------------
     3. TODAY'S CULINARY BRIEFING (5 STORIES + LISTEN TO BRIEFING TTS)
     ------------------------------------------------------------------------ */
  const briefingGrid = document.getElementById("briefing-grid");
  const briefingStories = [...DATA.articles]
    .sort((a, b) => (b.isoDate || "").localeCompare(a.isoDate || ""))
    .slice(0, 5);

  if (briefingGrid) {
    briefingGrid.innerHTML = briefingStories
      .map(
        (a, i) => `
      <article class="briefing-card" data-brief-idx="${i}">
        <span class="briefing-num">0${i + 1}</span>
        <span class="kicker">${esc(a.category)}</span>
        <h3 class="story-title"><a href="${esc(articleHref(a))}">${esc(a.title)}</a></h3>
        <p>${esc(a.excerpt)}</p>
        <div class="card-footer-row">
          <span class="read-time-tag">${a.readTimeMin || 2} min read</span>
          ${bmButton(a.id)}
        </div>
      </article>`
      )
      .join("");
  }

  const listenBriefBtn = document.getElementById("listen-briefing-btn");
  const briefBar = document.getElementById("briefing-player-bar");
  const briefStatus = document.getElementById("briefing-status-text");
  const briefPauseBtn = document.getElementById("briefing-pause-btn");
  const briefStopBtn = document.getElementById("briefing-stop-btn");
  const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
  let briefPlaying = false;
  let briefPaused = false;
  let briefIdx = 0;

  function highlightBriefCard(idx) {
    document.querySelectorAll(".briefing-card").forEach((c, i) => {
      c.classList.toggle("is-speaking", i === idx);
    });
  }

  function stopBriefing() {
    briefPlaying = false;
    briefPaused = false;
    briefIdx = 0;
    if (synth) synth.cancel();
    highlightBriefCard(-1);
    if (briefBar) briefBar.hidden = true;
    if (briefPauseBtn) briefPauseBtn.textContent = "Pause";
  }

  function readBriefAt(idx) {
    if (!synth || !briefingStories[idx]) {
      stopBriefing();
      return;
    }
    synth.cancel();
    briefIdx = idx;
    const s = briefingStories[idx];
    highlightBriefCard(idx);
    if (briefStatus) briefStatus.textContent = `Story ${idx + 1} of ${briefingStories.length}: ${s.title}`;
    const text = `Story ${idx + 1}. ${s.category}. ${s.title}. ${s.excerpt}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1;
    utter.onend = () => {
      if (!briefPlaying) return;
      if (idx + 1 < briefingStories.length) readBriefAt(idx + 1);
      else stopBriefing();
    };
    synth.speak(utter);
  }

  listenBriefBtn?.addEventListener("click", () => {
    if (!synth) {
      showToast("Speech audio is not supported in this browser");
      return;
    }
    briefPlaying = true;
    briefPaused = false;
    if (briefBar) briefBar.hidden = false;
    readBriefAt(0);
  });

  briefPauseBtn?.addEventListener("click", () => {
    if (!synth || !briefPlaying) return;
    if (briefPaused) {
      synth.resume();
      briefPaused = false;
      briefPauseBtn.textContent = "Pause";
    } else {
      synth.pause();
      briefPaused = true;
      briefPauseBtn.textContent = "Resume";
    }
  });
  briefStopBtn?.addEventListener("click", stopBriefing);

  /* ------------------------------------------------------------------------
     4. SECTION 03 — LATEST NEWS (FILTER + SORT + LOAD MORE PAGINATION)
     ------------------------------------------------------------------------ */
  const latestContainer = document.getElementById("latest-news-content");
  const filterBar = document.getElementById("news-filter-bar");
  const sortSelect = document.getElementById("news-sort-select");
  const loadMoreBtn = document.getElementById("load-more-btn");
  const loadMoreMeta = document.getElementById("load-more-meta");
  let activeFilter = "all";
  let activeSort = "latest";
  let visibleCount = 8;

  function getFilteredSortedNews() {
    let list =
      activeFilter === "all"
        ? DATA.articles.slice(4)
        : DATA.articles.filter((a) => a.catKey === activeFilter);
    list = [...list];
    if (activeSort === "updated") {
      list.sort((a, b) => (b.updatedDate || "").localeCompare(a.updatedDate || ""));
    } else if (activeSort === "longest") {
      list.sort((a, b) => (b.readTimeMin || 1) - (a.readTimeMin || 1));
    } else {
      list.sort((a, b) => (b.isoDate || "").localeCompare(a.isoDate || ""));
    }
    return list;
  }

  function renderLatestNews() {
    if (!latestContainer) return;
    const all = getFilteredSortedNews();
    const pool = all.slice(0, visibleCount);

    if (!pool.length) {
      latestContainer.innerHTML = `<p class="section-subtitle">No stories match this filter yet.</p>`;
      if (loadMoreBtn) loadMoreBtn.hidden = true;
      if (loadMoreMeta) loadMoreMeta.textContent = "";
      return;
    }

    const lead = pool[0];
    const side = pool.slice(1, 4);
    const grid = pool.slice(4);

    const topHtml =
      side.length > 0
        ? `
      <div class="latest-top-grid">
        <article class="latest-feature-card">
          <a href="${esc(articleHref(lead))}" class="media-frame ratio-4-3 card-link">${imgTag(lead)}</a>
          <div>
            <a href="${esc(articleHref(lead))}" class="card-link">
              <span class="kicker kicker-dot">${esc(lead.category)}</span>
              <h3 class="story-title">${esc(lead.title)}</h3>
              <p class="latest-feature-excerpt">${esc(lead.excerpt)}</p>
            </a>
            <div class="card-footer-row">
              <span class="article-meta"><time datetime="${esc(lead.isoDate)}">${esc(lead.date)}</time> · ${lead.readTimeMin || 2} min · ${esc(lead.author || "KH News Desk")}</span>
              ${bmButton(lead.id)}
            </div>
          </div>
        </article>
        <div class="latest-side-stack">
          ${side
            .map(
              (a) => `
            <article class="compact-article-row">
              <a href="${esc(articleHref(a))}" class="media-frame ratio-4-3" aria-hidden="true" tabindex="-1">${imgTag(a)}</a>
              <div>
                <a href="${esc(articleHref(a))}" class="card-link">
                  <span class="kicker">${esc(a.category)}</span>
                  <h3 class="story-title">${esc(a.title)}</h3>
                </a>
                <div class="card-footer-row" style="padding-top:0.35rem">
                  <span class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2} min</span>
                  ${bmButton(a.id)}
                </div>
              </div>
            </article>`
            )
            .join("")}
        </div>
      </div>`
        : `
      <div style="margin-bottom:2rem">
        <article class="latest-feature-card">
          <a href="${esc(articleHref(lead))}" class="media-frame ratio-16-10 card-link">${imgTag(lead)}</a>
          <div>
            <a href="${esc(articleHref(lead))}" class="card-link">
              <span class="kicker kicker-dot">${esc(lead.category)}</span>
              <h3 class="story-title">${esc(lead.title)}</h3>
              <p class="latest-feature-excerpt">${esc(lead.excerpt)}</p>
            </a>
            <div class="card-footer-row">
              <span class="article-meta"><time>${esc(lead.date)}</time> · ${lead.readTimeMin || 2} min</span>
              ${bmButton(lead.id)}
            </div>
          </div>
        </article>
      </div>`;

    const bottomHtml =
      grid.length > 0
        ? `
      <div class="latest-bottom-grid">
        ${grid
          .map(
            (a) => `
          <article class="editorial-card">
            <a href="${esc(articleHref(a))}" class="card-link">
              <div class="media-frame ratio-3-2">${imgTag(a)}</div>
              <span class="kicker">${esc(a.category)}</span>
              <h3 class="story-title">${esc(a.title)}</h3>
              <p class="editorial-card-excerpt">${esc(a.excerpt)}</p>
            </a>
            <div class="card-footer-row">
              <span class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2}m</span>
              ${bmButton(a.id)}
            </div>
          </article>`
          )
          .join("")}
      </div>`
        : "";

    latestContainer.innerHTML = topHtml + bottomHtml;
    if (loadMoreBtn) loadMoreBtn.hidden = pool.length >= all.length;
    if (loadMoreMeta) loadMoreMeta.textContent = `Showing ${pool.length} of ${all.length} published stories`;
    syncAllBookmarkButtons();
  }

  renderLatestNews();

  filterBar?.addEventListener("click", (e) => {
    const btn = e.target.closest(".filter-tab");
    if (!btn) return;
    activeFilter = btn.dataset.filter || "all";
    visibleCount = 8;
    filterBar.querySelectorAll(".filter-tab").forEach((t) => {
      t.setAttribute("aria-pressed", t === btn ? "true" : "false");
    });
    renderLatestNews();
  });

  sortSelect?.addEventListener("change", () => {
    activeSort = sortSelect.value;
    renderLatestNews();
  });

  loadMoreBtn?.addEventListener("click", () => {
    visibleCount += 8;
    renderLatestNews();
  });

  /* ------------------------------------------------------------------------
     5. SECTION 05 — RESTAURANTS, BAKERY & CAFES, ASSOCIATIONS
     ------------------------------------------------------------------------ */
  const restEl = document.getElementById("restaurants-content");
  if (restEl) {
    const restStories = [byId("golpoh-mumbai"), byId("benne-funding"), byId("ramee-street-food"), byId("ramee-black-friday")].filter(Boolean);
    const [lead, ...others] = restStories;
    // Genuine WordPress Restaurants category (ID 5029) articles not repeated above
    const moreRest = [byId("nrai-ownly-chennai"), byId("fssai-daily-compliance")].filter(Boolean);
    restEl.innerHTML = `
      <article class="cat-feature-large">
        <a href="${esc(articleHref(lead))}" class="card-link">
          <div class="media-frame ratio-16-10">${imgTag(lead)}</div>
          <span class="kicker">${esc(lead.category)} · Feature</span>
          <h3 class="story-title">${esc(lead.title)}</h3>
          <p class="cat-feature-excerpt">${esc(lead.excerpt)}</p>
        </a>
        <div class="card-footer-row">
          <span class="article-meta"><time>${esc(lead.date)}</time> · ${lead.readTimeMin || 3} min read</span>
          ${bmButton(lead.id)}
        </div>
      </article>
      <div class="restaurants-right-col">
        <div class="numbered-story-list">
          ${others
            .map(
              (a, i) => `
            <article class="numbered-story-item">
              <span class="story-num">0${i + 1}</span>
              <div>
                <a href="${esc(articleHref(a))}" class="card-link">
                  <span class="kicker">${esc(a.category)}</span>
                  <h3 class="story-title">${esc(a.title)}</h3>
                  <div class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2} min</div>
                </a>
              </div>
              <a href="${esc(articleHref(a))}" class="media-frame ratio-1-1" aria-hidden="true" tabindex="-1">${imgTag(a)}</a>
            </article>`
            )
            .join("")}
        </div>
        <div class="more-restaurants-block" aria-label="More from Restaurants">
          <div class="more-restaurants-head">
            <span class="kicker">More from Restaurants</span>
            <a href="${esc(DATA.categories.restaurants)}" class="view-all-link">View All ${arrowSvg}</a>
          </div>
          <div class="more-restaurants-list">
            ${moreRest
              .map(
                (a) => `
              <article class="more-rest-card">
                <a href="${esc(articleHref(a))}" class="media-frame ratio-4-3"${a.bg ? ` style="background:${esc(a.bg)}"` : ""} aria-hidden="true" tabindex="-1">${imgTag(a)}</a>
                <div>
                  <a href="${esc(articleHref(a))}" class="card-link">
                    <span class="kicker">Restaurants</span>
                    <h4 class="story-title">${esc(a.title)}</h4>
                    <div class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2} min read</div>
                  </a>
                </div>
              </article>`
              )
              .join("")}
          </div>
        </div>
      </div>`;
  }

  const bakeryEl = document.getElementById("bakery-content");
  if (bakeryEl) {
    const bakeryStories = [byId("sayaji-oktoberfest"), byId("unavu-expo-2026"), byId("luxury-chocolate-brands"), byId("anchor-food-sea")].filter(Boolean);
    const [lead, ...others] = bakeryStories;
    bakeryEl.innerHTML = `
      <div class="bakery-rail">
        ${others
          .map(
            (a) => `
          <article class="bakery-rail-item">
            <a href="${esc(articleHref(a))}" class="card-link">
              <span class="kicker">${esc(a.category)}</span>
              <h3 class="story-title">${esc(a.title)}</h3>
              <p>${esc(a.excerpt)}</p>
              <div class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 3} min</div>
            </a>
          </article>`
          )
          .join("")}
      </div>
      <article>
        <a href="${esc(articleHref(lead))}" class="bakery-lead-overlay">
          ${imgTag(lead)}
          <div class="bakery-lead-scrim">
            <span class="kicker kicker-dot" style="color:#F59AA1">Bakery &amp; Cafes · Spotlight</span>
            <h3 class="story-title">${esc(lead.title)}</h3>
            <div class="article-meta"><time>${esc(lead.date)}</time> · ${lead.readTimeMin || 2} min read</div>
          </div>
        </a>
      </article>`;
  }

  const assocEl = document.getElementById("associations-content");
  if (assocEl) {
    const [lead, ...briefs] = byCat("associations");
    assocEl.innerHTML = `
      <a href="${esc(articleHref(lead))}" class="assoc-lead-media media-frame ratio-16-10 card-link">
        ${imgTag(lead)}
      </a>
      <article class="assoc-lead-copy">
        <a href="${esc(articleHref(lead))}" class="card-link">
          <span class="kicker">${esc(lead.category)} · Featured</span>
          <h3 class="story-title">${esc(lead.title)}</h3>
          <p class="cat-feature-excerpt">${esc(lead.excerpt)}</p>
        </a>
        <div class="card-footer-row">
          <span class="article-meta"><time>${esc(lead.date)}</time> · ${lead.readTimeMin || 3} min · ${esc(lead.author || "KH News Desk")}</span>
          ${bmButton(lead.id)}
        </div>
        <a href="${esc(articleHref(lead))}" class="view-all-link" style="margin-top:0.85rem">Read Story ${arrowSvg}</a>
      </article>
      <div class="assoc-brief-list">
        ${briefs
          .map(
            (a) => `
          <article class="assoc-brief-item assoc-brief-with-thumb">
            <a href="${esc(articleHref(a))}" class="media-frame ratio-4-3" aria-hidden="true" tabindex="-1">${imgTag(a)}</a>
            <div>
              <a href="${esc(articleHref(a))}" class="card-link">
                <span class="kicker">${esc(a.category)}</span>
                <h3 class="story-title">${esc(a.title)}</h3>
                <div class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2} min</div>
              </a>
            </div>
          </article>`
          )
          .join("")}
      </div>`;
  }

  /* ------------------------------------------------------------------------
     6. SECTION 06 — INDUSTRY UPDATES (MANUFACTURERS, TECH, EXIM, JOBS)
     ------------------------------------------------------------------------ */
  function renderSectorColumn(elId, label, eyebrow, url, stories) {
    const el = document.getElementById(elId);
    if (!el || !stories.length) return;
    const [lead, ...subs] = stories;
    el.innerHTML = `
      <div class="sector-col-head">
        <div>
          <span class="eyebrow">${esc(eyebrow)}</span>
          <h3 class="sector-col-title">${esc(label)}</h3>
        </div>
        <a href="${esc(url)}" class="view-all-link">View All ${arrowSvg}</a>
      </div>
      <article class="sector-feature">
        <a href="${esc(articleHref(lead))}" class="card-link">
          <div class="media-frame ratio-16-10">${imgTag(lead)}</div>
          <span class="kicker kicker-dot">${esc(lead.category)}</span>
          <h4 class="story-title">${esc(lead.title)}</h4>
          <p class="editorial-card-excerpt">${esc(lead.excerpt)}</p>
          <div class="article-meta"><time>${esc(lead.date)}</time> · ${lead.readTimeMin || 3} min</div>
        </a>
      </article>
      <div class="sector-sub-list">
        ${subs
          .map(
            (a) => `
          <article class="sector-sub-item">
            <div>
              <a href="${esc(articleHref(a))}" class="card-link">
                <span class="kicker">${esc(a.category)}</span>
                <h4 class="story-title">${esc(a.title)}</h4>
                <div class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 3} min</div>
              </a>
            </div>
            <a href="${esc(articleHref(a))}" class="media-frame ratio-4-3" aria-hidden="true" tabindex="-1">${imgTag(a)}</a>
          </article>`
          )
          .join("")}
      </div>`;
  }

  renderSectorColumn("manufacturers-col", "Manufacturers", "Food, Beverage & Equipment", DATA.categories.manufacturers, [
    byId("kitchen-secret-funding"), byId("pune-gas-mangaluru"), byId("luxury-chocolate-brands"),
  ].filter(Boolean));
  renderSectorColumn("technology-col", "Technology", "Automation, AI & Operations", DATA.categories.technology, [
    byId("tech-enabled-menus"), byId("indias-lpg-plight"), byId("khyber-aquaculture"),
  ].filter(Boolean));

  const eximEl = document.getElementById("exim-content");
  if (eximEl) {
    eximEl.innerHTML = byCat("exim")
      .map(
        (a) => `
      <article class="exim-card">
        <a href="${esc(articleHref(a))}" class="card-link" style="display:flex;flex-direction:column;height:100%">
          <div class="media-frame ratio-16-10">${imgTag(a)}</div>
          <div class="exim-card-body">
            <span class="kicker kicker-dot">EXIM · Trade</span>
            <h4 class="story-title">${esc(a.title)}</h4>
            <p class="exim-card-excerpt">${esc(a.excerpt)}</p>
            <div class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 4} min</div>
          </div>
        </a>
      </article>`
      )
      .join("");
  }

  const jobsEl = document.getElementById("jobs-content");
  const jobLocFilter = document.getElementById("job-loc-filter");
  const jobCatFilter = document.getElementById("job-cat-filter");

  function renderJobs() {
    if (!jobsEl) return;
    const loc = jobLocFilter?.value || "all";
    const cat = jobCatFilter?.value || "all";
    const filtered = DATA.jobs.filter((j) => (loc === "all" || j.location === loc) && (cat === "all" || j.category === cat));
    if (!filtered.length) {
      jobsEl.innerHTML = `<div class="empty-state-box" style="grid-column:1/-1">No job openings match the selected location and role filters. Try resetting filters or saving a Job Alert below.</div>`;
      return;
    }
    jobsEl.innerHTML = filtered
      .map(
        (j) => `
      <a href="${esc(j.url)}" class="job-row card-link">
        <img src="${esc(j.image)}" alt="${esc(j.company)}" loading="lazy" decoding="async">
        <div>
          <div class="job-meta-tags">
            <span class="job-location-tag">${esc(j.location)}</span>
            <span class="article-meta">${esc(j.category || "Hospitality")} · <time>${esc(j.date)}</time></span>
          </div>
          <h4 class="story-title">${esc(j.title)}</h4>
          <span class="article-meta">${esc(j.company)}</span>
        </div>
        <span class="job-arrow" aria-hidden="true">${arrowSvg}</span>
      </a>`
      )
      .join("");
  }
  renderJobs();
  jobLocFilter?.addEventListener("change", renderJobs);
  jobCatFilter?.addEventListener("change", renderJobs);

  document.getElementById("job-alert-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("job-alert-email");
    const note = document.getElementById("job-alert-note");
    const email = (input?.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (note) { note.style.color = "var(--kh-red)"; note.textContent = "Please enter a valid email address for job alerts."; }
      return;
    }
    const alerts = readJson(STORAGE.jobAlerts, []);
    alerts.unshift({ email, location: jobLocFilter?.value || "all", category: jobCatFilter?.value || "all", savedAt: new Date().toISOString() });
    writeJson(STORAGE.jobAlerts, alerts.slice(0, 10));
    if (note) {
      note.style.color = "";
      note.textContent = `Job alert saved locally for ${email} (${jobLocFilter?.value || "all"} · ${jobCatFilter?.value || "all"}). Automated email delivery requires backend integration.`;
    }
    e.target.reset();
    showToast("Job alert preference saved");
  });

  /* ------------------------------------------------------------------------
     7. TRENDING IN HOSPITALITY
     ------------------------------------------------------------------------ */
  const trendingGrid = document.getElementById("trending-grid");
  const trendingBar = document.getElementById("trending-topics-bar");

  function renderTrending(topic = "Restaurant Business") {
    if (!trendingGrid) return;
    const matches = DATA.articles.filter((a) => (a.topics || []).includes(topic)).slice(0, 3);
    trendingGrid.innerHTML = matches
      .map(
        (a) => `
      <article class="trending-card">
        <a href="${esc(articleHref(a))}" class="card-link">
          <div class="media-frame ratio-16-10">${imgTag(a)}</div>
          <span class="kicker kicker-dot">${esc(topic)}</span>
          <h3 class="story-title">${esc(a.title)}</h3>
          <p>${esc(a.excerpt)}</p>
        </a>
        <div class="card-footer-row">
          <span class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2} min</span>
          ${bmButton(a.id)}
        </div>
      </article>`
      )
      .join("");
    syncAllBookmarkButtons();
  }
  renderTrending("Restaurant Business");

  trendingBar?.addEventListener("click", (e) => {
    const btn = e.target.closest(".trending-pill");
    if (!btn) return;
    trendingBar.querySelectorAll(".trending-pill").forEach((p) => {
      p.setAttribute("aria-pressed", p === btn ? "true" : "false");
    });
    renderTrending(btn.dataset.topic);
  });

  /* ------------------------------------------------------------------------
     8. INDUSTRY INSIGHTS (VERIFIED FIGURES + REAL ARCHIVE COUNTS + INTERVIEW)
     ------------------------------------------------------------------------ */
  const statsGrid = document.getElementById("insights-stats-grid");
  if (statsGrid && DATA.marketHighlights) {
    statsGrid.innerHTML = DATA.marketHighlights
      .map(
        (m) => `
      <article class="insight-stat-card">
        <div class="insight-figure">${esc(m.figure)}</div>
        <div class="insight-label">${esc(m.label)}</div>
        <p class="insight-detail">${esc(m.detail)}</p>
        <a href="article.html?id=${encodeURIComponent(m.articleId)}" class="insight-source-link">Read Source Report →</a>
      </article>`
      )
      .join("");
  }

  const barChart = document.getElementById("archive-bar-chart");
  if (barChart && DATA.categoryCounts) {
    const maxCount = Math.max(...DATA.categoryCounts.map((c) => c.count));
    barChart.innerHTML = DATA.categoryCounts
      .map((c) => {
        const pct = Math.max(4, Math.round((c.count / maxCount) * 100));
        return `
        <div class="bar-row">
          <a href="${esc(c.url)}">${esc(c.name)}</a>
          <div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width:${pct}%"></div></div>
          <span class="bar-count">${c.count.toLocaleString()}</span>
        </div>`;
      })
      .join("");
  }

  const interviewBox = document.getElementById("interview-spotlight-box");
  const fssai = byId("fssai-daily-compliance");
  if (interviewBox && fssai) {
    interviewBox.innerHTML = `
      <article class="interview-spotlight">
        <a href="${esc(articleHref(fssai))}" class="card-link">
          <div class="media-frame ratio-16-10">${imgTag(fssai)}</div>
          <div class="interview-spotlight-body">
            <span class="kicker kicker-dot">Expert Interview</span>
            <h3 class="story-title">${esc(fssai.title)}</h3>
            <p>${esc(fssai.excerpt)}</p>
            <span class="view-all-link">Read Interview ${arrowSvg}</span>
          </div>
        </a>
      </article>`;
  }

  /* ------------------------------------------------------------------------
     9. DEDICATED ADVERTISEMENT SYSTEM — SEAMLESS AUTO-SLIDING CAROUSEL
     Exactly 2 real cards in the DOM (zero duplicate cards at rest).
     Desktop/tablet: 2 visible cards | Mobile (<=680px): 1 visible card
     Auto-advances every 4.5s, pauses on hover/focus/hidden tab, swipe enabled,
     respects prefers-reduced-motion.
     ------------------------------------------------------------------------ */
  const adsSection = document.getElementById("industry-ads");
  const adsCarousel = document.getElementById("ads-carousel");
  const adsViewport = document.getElementById("ads-viewport");
  const adsGrid = document.getElementById("ads-grid");
  const adsDots = document.getElementById("ads-dots");
  const adsStatus = document.getElementById("ads-status");
  const adsPrevBtn = document.getElementById("ads-prev-btn");
  const adsNextBtn = document.getElementById("ads-next-btn");
  const ads = (DATA.advertisements || []).slice(0, 2);

  if (adsSection && adsGrid) {
    if (ads.length === 0) {
      adsSection.hidden = true;
    } else {
      adsSection.hidden = false;
      adsGrid.innerHTML = ads
        .map(
          (ad, idx) => `
        <article class="ad-card" role="group" aria-roledescription="slide" aria-label="${idx + 1} of ${ads.length}: ${esc(ad.advertiser)}" data-ad-idx="${idx}">
          <div class="ad-media">
            <img src="${esc(ad.image)}" alt="${esc(ad.advertiser)} — ${esc(ad.headline)}" loading="lazy" width="640" height="360">
            <span class="ad-label-badge">${esc(ad.label || "SPONSORED")}</span>
          </div>
          <div class="ad-body">
            <div class="ad-logo-row">
              <span class="ad-logo-box"><img src="${esc(ad.logo)}" alt="${esc(ad.advertiser)} logo" loading="lazy"></span>
              <span class="ad-advertiser-name">${esc(ad.advertiser)}</span>
            </div>
            <h3 class="ad-headline">${esc(ad.headline)}</h3>
            <p class="ad-desc">${esc(ad.description)}</p>
            <a href="${esc(ad.url)}" target="_blank" rel="noopener sponsored" class="btn btn-outline ad-cta">${esc(ad.ctaLabel || "Learn More")} →</a>
          </div>
        </article>`
        )
        .join("");

      if (ads.length > 1 && adsCarousel && adsViewport && adsDots) {
        const AUTO_MS = 4500;
        const SLIDE_MS = 650;
        const SLIDE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
        const reducedMQ = matchMedia("(prefers-reduced-motion: reduce)");
        const cards = Array.from(adsGrid.querySelectorAll(".ad-card"));
        let currentIndex = 0; // Index of the leading (leftmost) card
        let isAnimating = false;
        let isHovered = false;
        let isFocused = false;
        let timerId = null;

        // Pagination dots
        adsDots.innerHTML = ads
          .map(
            (ad, idx) =>
              `<button type="button" class="ads-carousel-dot" data-ad-dot="${idx}" aria-label="Show ${esc(ad.advertiser)} (${idx + 1} of ${ads.length})" aria-current="${idx === 0 ? "true" : "false"}"></button>`
          )
          .join("");

        const getGapPx = () => parseFloat(getComputedStyle(adsGrid).columnGap) || 24;
        const isMobileOne = () => window.matchMedia("(max-width: 680px)").matches;
        const getStride = () => {
          const w = cards[currentIndex]?.getBoundingClientRect().width || adsViewport.clientWidth;
          return w + getGapPx();
        };

        const applyOrder = (leadIdx) => {
          cards.forEach((card, i) => {
            card.style.order = String((i - leadIdx + cards.length) % cards.length);
          });
        };

        const syncDots = (leadIdx) => {
          adsDots.querySelectorAll(".ads-carousel-dot").forEach((dot, i) => {
            dot.setAttribute("aria-current", i === leadIdx ? "true" : "false");
          });
        };

        const announce = (leadIdx) => {
          if (!adsStatus) return;
          adsStatus.textContent = `Showing ${ads[leadIdx].advertiser} (${leadIdx + 1} of ${ads.length})`;
        };

        const clearAutoplay = () => {
          if (timerId !== null) {
            clearInterval(timerId);
            timerId = null;
          }
        };

        const startAutoplay = () => {
          clearAutoplay();
          if (reducedMQ.matches || isHovered || isFocused || document.hidden) return;
          timerId = setInterval(() => {
            slide(1, false);
          }, AUTO_MS);
        };

        const cleanupAfterSlide = (nextIdx, ghostEl, userInitiated) => {
          adsGrid.style.transition = "none";
          adsGrid.style.transform = "translate3d(0, 0, 0)";
          if (ghostEl && ghostEl.parentNode) ghostEl.remove();
          currentIndex = nextIdx;
          applyOrder(currentIndex);
          // Force reflow so transform reset commits with transition: none
          void adsGrid.offsetWidth;
          adsGrid.style.transition = "";
          isAnimating = false;
          if (userInitiated) announce(currentIndex);
        };

        const slide = (dir, userInitiated = false) => {
          if (isAnimating) return;
          const nextIdx = (currentIndex + dir + cards.length) % cards.length;
          syncDots(nextIdx);

          if (reducedMQ.matches) {
            currentIndex = nextIdx;
            applyOrder(currentIndex);
            if (userInitiated) announce(currentIndex);
            return;
          }

          isAnimating = true;
          const stride = getStride();
          const mobileSingle = isMobileOne();
          let ghost = null;

          if (dir === 1) {
            // Next: slide entire strip left by one card width + gap.
            // On desktop/tablet (2 visible), render a transient non-interactive wrap ghost
            // only for the 650ms slide so the trailing slot is never blank.
            if (!mobileSingle) {
              const outCard = cards[currentIndex];
              ghost = outCard.cloneNode(true);
              ghost.classList.add("is-ghost");
              ghost.setAttribute("aria-hidden", "true");
              ghost.removeAttribute("data-ad-idx");
              ghost.style.left = `${stride * 2}px`;
              ghost.querySelectorAll("a, button").forEach((el) => el.setAttribute("tabindex", "-1"));
              adsGrid.appendChild(ghost);
            }
            adsGrid.style.transition = `transform ${SLIDE_MS}ms ${SLIDE_EASE}`;
            adsGrid.style.transform = `translate3d(-${stride}px, 0, 0)`;
          } else {
            // Previous: place incoming card off-left via transient ghost on desktop/tablet
            // or order shift on mobile, then glide entire strip right by one stride.
            const inCard = cards[nextIdx];
            ghost = inCard.cloneNode(true);
            ghost.classList.add("is-ghost");
            ghost.setAttribute("aria-hidden", "true");
            ghost.removeAttribute("data-ad-idx");
            ghost.style.left = `-${stride}px`;
            ghost.querySelectorAll("a, button").forEach((el) => el.setAttribute("tabindex", "-1"));
            adsGrid.appendChild(ghost);
            adsGrid.style.transition = `transform ${SLIDE_MS}ms ${SLIDE_EASE}`;
            adsGrid.style.transform = `translate3d(${stride}px, 0, 0)`;
          }

          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            adsGrid.removeEventListener("transitionend", onEnd);
            cleanupAfterSlide(nextIdx, ghost, userInitiated);
          };
          const onEnd = (ev) => {
            if (ev.target === adsGrid && ev.propertyName === "transform") finish();
          };
          adsGrid.addEventListener("transitionend", onEnd);
          setTimeout(finish, SLIDE_MS + 120);
        };

        // Initial order
        applyOrder(0);
        syncDots(0);

        // Hover & keyboard focus pause / resume
        adsCarousel.addEventListener("mouseenter", () => {
          isHovered = true;
          clearAutoplay();
        });
        adsCarousel.addEventListener("mouseleave", () => {
          isHovered = false;
          startAutoplay();
        });
        adsCarousel.addEventListener("focusin", () => {
          isFocused = true;
          clearAutoplay();
        });
        adsCarousel.addEventListener("focusout", (e) => {
          if (!adsCarousel.contains(e.relatedTarget)) {
            isFocused = false;
            startAutoplay();
          }
        });

        // Navigation arrows
        adsPrevBtn?.addEventListener("click", () => {
          slide(-1, true);
          startAutoplay();
        });
        adsNextBtn?.addEventListener("click", () => {
          slide(1, true);
          startAutoplay();
        });

        // Pagination dots
        adsDots.addEventListener("click", (e) => {
          const btn = e.target.closest("[data-ad-dot]");
          if (!btn) return;
          const targetIdx = Number(btn.dataset.adDot);
          if (Number.isNaN(targetIdx) || targetIdx === currentIndex) return;
          slide(1, true);
          startAutoplay();
        });

        // Touch swipe support on mobile/tablet (never blocks vertical page scroll)
        let touchStartX = 0;
        let touchStartY = 0;
        let trackingSwipe = false;

        adsViewport.addEventListener("touchstart", (e) => {
          if (e.touches.length !== 1 || isAnimating) return;
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
          trackingSwipe = true;
          clearAutoplay();
        }, { passive: true });

        adsViewport.addEventListener("touchend", (e) => {
          if (!trackingSwipe) return;
          trackingSwipe = false;
          const touch = e.changedTouches[0];
          if (!touch) { startAutoplay(); return; }
          const dx = touch.clientX - touchStartX;
          const dy = touch.clientY - touchStartY;
          if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            slide(dx < 0 ? 1 : -1, true);
          }
          startAutoplay();
        }, { passive: true });

        adsViewport.addEventListener("touchcancel", () => {
          trackingSwipe = false;
          startAutoplay();
        }, { passive: true });

        // Pause when tab is hidden; react to reduced-motion preference changes
        document.addEventListener("visibilitychange", () => {
          if (document.hidden) clearAutoplay();
          else startAutoplay();
        });
        reducedMQ.addEventListener?.("change", () => {
          if (reducedMQ.matches) clearAutoplay();
          else startAutoplay();
        });

        // Begin autoplay (4.5s) unless reduced motion is requested
        startAutoplay();
      }
    }
  }

  /* ------------------------------------------------------------------------
     10. MAGAZINES CAROUSEL + FLIPBOOK READER DIALOG
     ------------------------------------------------------------------------ */
  const magTrack = document.getElementById("mag-track");
  const magMarkers = document.getElementById("mag-markers");
  const magStatus = document.getElementById("mag-status");
  const magCarousel = document.getElementById("mag-carousel");

  if (magTrack && magMarkers) {
    magTrack.innerHTML = DATA.magazines
      .map(
        (m, i) => `
      <article class="mag-slide" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${DATA.magazines.length}" data-marker-name="Go to ${esc(m.title)}">
        <button type="button" class="mag-cover-wrap card-link" data-open-mag="${esc(m.slug)}" aria-label="Preview ${esc(m.title)}" style="width:100%;text-align:left;cursor:pointer">
          <div class="media-frame ratio-3-4">
            <img src="${esc(m.cover)}" alt="Kitchen Herald ${esc(m.title)} cover" loading="lazy" decoding="async">
          </div>
        </button>
        <div class="mag-slide-body">
          <div class="mag-slide-kicker-row">
            <span class="kicker">${m.pageCount || 32} Pages</span>
            <span class="mag-badge-inline${m.badge === "Archive" ? " is-archive" : ""}">${esc(m.badge)}</span>
          </div>
          <h3 class="story-title"><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.title)}</a></h3>
          <p class="mag-slide-period">${esc(m.period)}</p>
          <div style="display:flex;align-items:center;gap:1rem;flex-wrap:wrap">
            <button type="button" class="btn btn-primary" data-open-mag="${esc(m.slug)}" style="padding:0.45rem 0.85rem;font-size:0.7rem">Preview Issue</button>
            <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer" class="view-all-link">Read Online ${arrowSvg}</a>
          </div>
        </div>
      </article>`
      )
      .join("");

    const slides = Array.from(magTrack.children);
    magMarkers.innerHTML = slides
      .map((s, i) => `<button type="button" class="carousel-marker" data-slide-index="${i}" aria-label="${esc(s.dataset.markerName)}"${i === 0 ? ' aria-current="true"' : ""}></button>`)
      .join("");

    const markerBtns = Array.from(magMarkers.querySelectorAll("button"));
    let settledIndex = 0;
    const getNearestIndex = () => {
      let best = 0, bestDist = Infinity;
      slides.forEach((sl, idx) => {
        const d = Math.abs(sl.offsetLeft - magTrack.offsetLeft - magTrack.scrollLeft);
        if (d < bestDist) { bestDist = d; best = idx; }
      });
      return best;
    };
    const setActiveMarker = (idx) => {
      markerBtns.forEach((b, i) => (i === idx ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")));
    };
    const scrollToSlide = (idx) => {
      const clamped = (idx + slides.length) % slides.length;
      setActiveMarker(clamped);
      magTrack.scrollTo({
        left: slides[clamped].offsetLeft - magTrack.offsetLeft,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    };

    magCarousel?.addEventListener("click", (e) => {
      const dir = e.target.closest("[data-direction]");
      if (dir) { scrollToSlide(getNearestIndex() + (dir.dataset.direction === "next" ? 1 : -1)); return; }
      const mk = e.target.closest("[data-slide-index]");
      if (mk) scrollToSlide(Number(mk.dataset.slideIndex));
    });

    magTrack.addEventListener("scroll", () => {
      requestAnimationFrame(() => setActiveMarker(getNearestIndex()));
    }, { passive: true });
    if ("onscrollend" in window) {
      magTrack.addEventListener("scrollend", () => {
        const idx = getNearestIndex();
        if (idx !== settledIndex && magStatus) {
          settledIndex = idx;
          magStatus.textContent = `Slide ${idx + 1} of ${slides.length}`;
        }
      }, { passive: true });
    }
  }

  /* Flipbook Reader Modal */
  const magDialog = document.getElementById("mag-reader-dialog");
  const magTitleEl = document.getElementById("mag-reader-title");
  const magImgEl = document.getElementById("mag-page-img");
  const magCounterEl = document.getElementById("mag-page-counter");
  const magExtLink = document.getElementById("mag-external-link");
  let activeMagPages = [];
  let activeMagPageIdx = 0;

  function showMagPage(idx) {
    if (!activeMagPages.length || !magImgEl) return;
    activeMagPageIdx = Math.max(0, Math.min(activeMagPages.length - 1, idx));
    const page = activeMagPages[activeMagPageIdx];
    magImgEl.src = page.src;
    magImgEl.alt = `Magazine page ${activeMagPageIdx + 1} of ${activeMagPages.length}`;
    if (magCounterEl) magCounterEl.textContent = `Page ${activeMagPageIdx + 1} of ${activeMagPages.length}`;
  }

  document.addEventListener("click", (e) => {
    const trig = e.target.closest("[data-open-mag]");
    if (!trig || !magDialog) return;
    const slug = trig.dataset.openMag;
    const mag = DATA.magazines.find((m) => m.slug === slug);
    const pagesData = MAG_PAGES[slug];
    if (!mag || !pagesData?.pages?.length) return;
    activeMagPages = pagesData.pages;
    if (magTitleEl) magTitleEl.textContent = `${mag.title} — ${mag.period}`;
    if (magExtLink) magExtLink.href = mag.url;
    showMagPage(0);
    magDialog.showModal();
  });

  document.getElementById("mag-page-prev")?.addEventListener("click", () => showMagPage(activeMagPageIdx - 1));
  document.getElementById("mag-page-next")?.addEventListener("click", () => showMagPage(activeMagPageIdx + 1));
  document.getElementById("mag-fullscreen-btn")?.addEventListener("click", () => {
    if (!magDialog) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else magDialog.requestFullscreen?.().catch(() => {});
  });
  magDialog?.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") showMagPage(activeMagPageIdx + 1);
    if (e.key === "ArrowLeft") showMagPage(activeMagPageIdx - 1);
  });

  /* ------------------------------------------------------------------------
     11. HOSPITALITY EVENT CALENDAR (CARDS / LIST / MONTH GRID + FILTER)
     ------------------------------------------------------------------------ */
  const eventsEl = document.getElementById("events-content");
  const eventCatFilter = document.getElementById("event-cat-filter");
  let activeEventView = "cards";
  let activeCalMonth = 8; // September 2026 (0-indexed) — latest event month
  const CAL_YEAR = 2026;
  const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function getFilteredEvents() {
    const type = eventCatFilter?.value || "all";
    return DATA.events.filter((ev) => type === "all" || ev.category === type);
  }

  function renderEvents(view = activeEventView) {
    activeEventView = view;
    if (!eventsEl) return;
    const list = getFilteredEvents();

    if (!list.length) {
      eventsEl.className = "";
      eventsEl.innerHTML = `<div class="empty-state-box">No events found for this category filter.</div>`;
      return;
    }

    if (view === "calendar") {
      eventsEl.className = "events-calendar-list";
      eventsEl.innerHTML = list
        .map(
          (ev) => `
        <div class="event-cal-row">
          <div class="event-cal-date">
            <strong>${esc(ev.monthTag || "")}</strong>
            <span>${esc(ev.date.replace(/,?\s*2026/, ""))}</span>
          </div>
          <div>
            <span class="kicker" style="font-size:0.65rem">${esc(ev.category || "Event")}</span>
            <h4 class="story-title" style="margin:0.15rem 0 0.2rem">${esc(ev.title)}</h4>
            <p class="event-venue">${esc(ev.venue)} — ${esc(ev.description || "")}</p>
          </div>
          <a href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline" style="padding:0.45rem 0.9rem;font-size:0.72rem">Register / Info →</a>
        </div>`
        )
        .join("");
    } else if (view === "month") {
      eventsEl.className = "";
      const firstDow = new Date(CAL_YEAR, activeCalMonth, 1).getDay();
      const daysInMonth = new Date(CAL_YEAR, activeCalMonth + 1, 0).getDate();
      const monthEvents = list.filter((ev) => {
        if (!ev.isoDate) return false;
        const d = new Date(ev.isoDate + "T00:00:00");
        return d.getFullYear() === CAL_YEAR && d.getMonth() === activeCalMonth;
      });
      const cells = [];
      for (let i = 0; i < firstDow; i++) cells.push(`<div class="cal-day is-empty" aria-hidden="true"></div>`);
      for (let day = 1; day <= daysInMonth; day++) {
        const iso = `${CAL_YEAR}-${String(activeCalMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const matches = monthEvents.filter((ev) => ev.isoDate === iso);
        cells.push(`
          <div class="cal-day">
            <span>${day}</span>
            ${matches.map((ev) => `<button type="button" class="cal-event-dot" data-cal-ev="${esc(ev.isoDate)}">${esc(ev.title.slice(0, 22))}${ev.title.length > 22 ? "…" : ""}</button>`).join("")}
          </div>`);
      }
      eventsEl.innerHTML = `
        <div class="cal-toolbar">
          <div style="display:flex;align-items:center;gap:0.5rem">
            <button type="button" class="ctrl-btn" id="cal-prev-month" aria-label="Previous month">←</button>
            <strong style="font-family:var(--font-serif);font-size:1.15rem;min-width:150px;text-align:center">${MONTH_NAMES[activeCalMonth]} ${CAL_YEAR}</strong>
            <button type="button" class="ctrl-btn" id="cal-next-month" aria-label="Next month">→</button>
          </div>
          <span style="font-size:0.78rem;color:var(--muted)">${monthEvents.length} event${monthEvents.length === 1 ? "" : "s"} in ${MONTH_NAMES[activeCalMonth]} · Event months: May, Jun, Jul, Sep</span>
        </div>
        <div class="cal-grid">
          ${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}
          ${cells.join("")}
        </div>
        <div id="cal-event-detail"></div>
      `;
    } else {
      eventsEl.className = "events-grid";
      eventsEl.innerHTML = list
        .map(
          (ev) => `
        <a href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer" class="event-card card-link">
          <div class="media-frame ratio-4-3"><img src="${esc(ev.image)}" alt="${esc(ev.title)}" loading="lazy" decoding="async"></div>
          <div class="event-card-body">
            <span class="event-date-chip">${esc(ev.date)} · ${esc(ev.category || "Event")}</span>
            <h4 class="story-title">${esc(ev.title)}</h4>
            <p class="event-venue">${esc(ev.venue)}</p>
          </div>
        </a>`
        )
        .join("");
    }
  }
  renderEvents("cards");

  eventsEl?.addEventListener("click", (e) => {
    if (e.target.closest("#cal-prev-month")) {
      activeCalMonth = (activeCalMonth + 11) % 12;
      renderEvents("month");
      return;
    }
    if (e.target.closest("#cal-next-month")) {
      activeCalMonth = (activeCalMonth + 1) % 12;
      renderEvents("month");
      return;
    }
    const evBtn = e.target.closest("[data-cal-ev]");
    if (evBtn) {
      const ev = DATA.events.find((x) => x.isoDate === evBtn.dataset.calEv);
      const box = document.getElementById("cal-event-detail");
      if (ev && box) {
        box.innerHTML = `
          <div class="cal-selected-detail">
            <span class="kicker">${esc(ev.date)} · ${esc(ev.category)}</span>
            <h4 style="font-family:var(--font-serif);margin:0.25rem 0 0.35rem">${esc(ev.title)}</h4>
            <p style="margin:0 0 0.7rem;font-size:0.86rem;color:var(--muted)">${esc(ev.venue)} — ${esc(ev.description)}</p>
            <a href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="padding:0.45rem 0.9rem;font-size:0.72rem">Register / Learn More →</a>
          </div>`;
      }
    }
  });

  eventCatFilter?.addEventListener("change", () => renderEvents(activeEventView));

  document.querySelectorAll("[data-ev-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-ev-view]").forEach((b) => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      renderEvents(btn.dataset.evView);
    });
  });

  /* ------------------------------------------------------------------------
     12. VIDEO / YOUTUBE SHOWCASE (NO AUTOPLAY UNTIL CLICKED)
     ------------------------------------------------------------------------ */
  const videoContent = document.getElementById("video-content");
  const videoDialog = document.getElementById("video-dialog");
  const videoPlayer = document.getElementById("video-dialog-player");
  const videoTitle = document.getElementById("video-dialog-title");
  const videoExternal = document.getElementById("video-dialog-external");

  if (videoContent && DATA.videos.length) {
    const [leadVid, ...playlist] = DATA.videos;
    videoContent.innerHTML = `
      <div>
        <button type="button" class="video-feature-btn" data-video-id="${esc(leadVid.id)}" data-video-title="${esc(leadVid.title)}" aria-label="Play video: ${esc(leadVid.title)}">
          <div class="video-thumb-wrap">
            <img src="https://i.ytimg.com/vi/${esc(leadVid.id)}/hqdefault.jpg" alt="${esc(leadVid.title)}" loading="lazy">
            <span class="play-badge" aria-hidden="true"><span class="play-circle">${playSvg(false)}</span></span>
          </div>
          <div class="video-feature-meta">
            <span class="kicker kicker-dot" style="color:#F28B93">${esc(leadVid.label)}</span>
            <h3 class="story-title">${esc(leadVid.title)}</h3>
            <p>${esc(leadVid.description || "")}</p>
          </div>
        </button>
      </div>
      <div class="video-playlist">
        ${playlist
          .map(
            (v) => `
          <button type="button" class="video-playlist-btn" data-video-id="${esc(v.id)}" data-video-title="${esc(v.title)}" aria-label="Play video: ${esc(v.title)}">
            <div class="video-thumb-wrap">
              <img src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="${esc(v.title)}" loading="lazy">
              <span class="play-badge" aria-hidden="true"><span class="play-circle play-circle-sm">${playSvg(true)}</span></span>
            </div>
            <div>
              <span class="kicker" style="color:#F28B93">${esc(v.label)}</span>
              <h4 class="story-title">${esc(v.title)}</h4>
              <span class="video-playlist-source">Play video · Kitchen Herald TV</span>
            </div>
          </button>`
          )
          .join("")}
      </div>`;

    videoContent.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-video-id]");
      if (!btn || !videoDialog) return;
      const vid = btn.dataset.videoId;
      videoTitle.textContent = btn.dataset.videoTitle;
      videoExternal.href = `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`;
      videoPlayer.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?rel=0" title="${esc(btn.dataset.videoTitle)}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
      videoDialog.showModal();
    });
    videoDialog?.addEventListener("close", () => { videoPlayer.innerHTML = ""; });
  }

  /* ------------------------------------------------------------------------
     13. 25 ADVERTISERS MARQUEE
     ------------------------------------------------------------------------ */
  const partnersTrack = document.getElementById("partners-track");
  if (partnersTrack) {
    const buildTiles = (dup = false) =>
      DATA.partners
        .map((p) => `<div class="partner-tile${dup ? " marquee-duplicate" : ""}"${dup ? ' aria-hidden="true"' : ""}><img src="${esc(p.url)}" alt="${dup ? "" : esc(p.name)}" loading="lazy" decoding="async"></div>`)
        .join("");
    partnersTrack.innerHTML = buildTiles(false) + buildTiles(true);
  }

  /* ------------------------------------------------------------------------
     14. SAVED READING DESK (BOOKMARKS, HISTORY, INTERESTS)
     ------------------------------------------------------------------------ */
  const libDialog = document.getElementById("library-dialog");
  const libBody = document.getElementById("library-body");
  let activeLibTab = "saved";

  function renderLibrary(tab = "saved") {
    activeLibTab = tab;
    if (!libBody) return;
    document.querySelectorAll("[data-lib-tab]").forEach((t) => {
      t.setAttribute("aria-selected", t.dataset.libTab === tab ? "true" : "false");
    });

    if (tab === "saved") {
      const ids = readJson(STORAGE.bookmarks, []);
      if (!ids.length) {
        libBody.innerHTML = `<p class="library-empty">Your reading list is empty. Tap the bookmark icon on any story to save it here.</p>`;
        return;
      }
      libBody.innerHTML = ids
        .map(byId)
        .filter(Boolean)
        .map(
          (a) => `
        <div class="library-item">
          <img src="${esc(a.image)}" alt="" loading="lazy">
          <div>
            <span class="kicker">${esc(a.category)}</span>
            <h3 class="story-title"><a href="${esc(articleHref(a))}">${esc(a.title)}</a></h3>
          </div>
          ${bmButton(a.id)}
        </div>`
        )
        .join("");
      syncAllBookmarkButtons();
    } else if (tab === "history") {
      const entries = getHistoryObjects();
      if (!entries.length) {
        libBody.innerHTML = `<p class="library-empty">No recently viewed articles yet. Open any story to begin building your reading history.</p>`;
        return;
      }
      const progMap = readJson(STORAGE.progress, {});
      libBody.innerHTML =
        `<div class="history-header-row"><span>${entries.length} recently viewed</span><button type="button" class="ctrl-btn" id="clear-history-btn">Clear History</button></div>` +
        entries
          .map((h) => {
            const pct = progMap[h.id]?.pct || 0;
            const status = pct >= 90 ? "Completed" : pct > 0 ? `${pct}% read` : h.lastVisited || "";
            return `
          <div class="library-item">
            <img src="${esc(h.image)}" alt="" loading="lazy">
            <div>
              <span class="kicker">${esc(status)}</span>
              <h3 class="story-title"><a href="article.html?id=${encodeURIComponent(h.id)}">${esc(h.title)}</a></h3>
            </div>
            <a href="article.html?id=${encodeURIComponent(h.id)}" class="view-all-link">Open →</a>
          </div>`;
          })
          .join("");
    } else {
      const allCats = ["Restaurants", "Bakery & Cafes", "Associations", "Manufacturers", "Technology", "EXIM"];
      const savedPrefs = readJson(STORAGE.interests, ["Restaurants", "Technology"]);
      const perm = "Notification" in window ? Notification.permission : "unsupported";
      const permLabel =
        perm === "granted"
          ? "Browser alerts allowed on this device"
          : perm === "denied"
            ? "Blocked in browser settings"
            : perm === "unsupported"
              ? "Notifications unsupported in this browser"
              : "Not enabled yet (explicit opt-in only)";
      const savedAlertEmail = localStorage.getItem(STORAGE.alertsEmail) || "";
      libBody.innerHTML = `
        <p style="margin:0 0 0.4rem;font-size:0.86rem;color:var(--muted)">Choose categories for your reading interests and news alerts.</p>
        <div class="pref-chip-grid" style="margin-bottom:1.25rem">
          ${allCats.map((c) => `<button type="button" class="pref-chip" data-pref-cat="${esc(c)}" aria-pressed="${savedPrefs.includes(c)}">${esc(c)}</button>`).join("")}
        </div>
        <div style="border-top:1px solid var(--line-secondary);padding-top:1rem;margin-bottom:1rem">
          <strong style="display:block;font-family:var(--font-sans);font-size:0.82rem;margin-bottom:0.25rem">Browser News Alerts</strong>
          <p style="margin:0 0 0.65rem;font-size:0.78rem;color:var(--muted)">Status: <strong id="notif-perm-status">${esc(permLabel)}</strong>. Background push delivery requires a backend push service &amp; service worker.</p>
          <button type="button" class="btn btn-outline" id="enable-notif-btn" style="padding:0.42rem 0.85rem;font-size:0.72rem" ${perm === "granted" || perm === "unsupported" ? "disabled" : ""}>${perm === "granted" ? "Alerts Enabled ✓" : "Enable Browser Permission"}</button>
        </div>
        <div style="border-top:1px solid var(--line-secondary);padding-top:1rem">
          <strong style="display:block;font-family:var(--font-sans);font-size:0.82rem;margin-bottom:0.35rem">Email Alert Preference</strong>
          <form id="desk-alert-form" style="display:flex;gap:0.5rem;flex-wrap:wrap">
            <input type="email" id="desk-alert-email" value="${esc(savedAlertEmail)}" placeholder="you@company.com" style="flex:1;min-width:180px;padding:0.45rem 0.65rem;border:1px solid var(--line-primary);background:var(--bg);color:var(--ink)">
            <button type="submit" class="btn btn-primary" style="padding:0.45rem 0.85rem;font-size:0.72rem">Save</button>
          </form>
        </div>`;
    }
  }

  libBody?.addEventListener("click", async (e) => {
    if (e.target.closest("#clear-history-btn")) {
      writeJson(STORAGE.history, []);
      writeJson(STORAGE.progress, {});
      renderContinueReading();
      renderLibrary("history");
      showToast("Reading history cleared");
      return;
    }
    if (e.target.closest("#enable-notif-btn") && "Notification" in window) {
      const res = await Notification.requestPermission();
      const st = document.getElementById("notif-perm-status");
      if (st) st.textContent = res === "granted" ? "Browser alerts allowed on this device" : "Permission not granted";
      if (res === "granted") {
        e.target.closest("#enable-notif-btn").disabled = true;
        e.target.closest("#enable-notif-btn").textContent = "Alerts Enabled ✓";
        showToast("Browser notification permission granted");
      }
      return;
    }
  });

  libBody?.addEventListener("submit", (e) => {
    if (e.target.id === "desk-alert-form") {
      e.preventDefault();
      const em = (document.getElementById("desk-alert-email")?.value || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
        showToast("Please enter a valid email address");
        return;
      }
      try { localStorage.setItem(STORAGE.alertsEmail, em); } catch (_) {}
      showToast("Email alert preference saved locally");
    }
  });

  /* ------------------------------------------------------------------------
     COMPARE STORIES MODAL (SIDE-BY-SIDE USING REAL ARTICLE DATA)
     ------------------------------------------------------------------------ */
  const compareDialog = document.getElementById("compare-dialog");
  const compareA = document.getElementById("compare-a");
  const compareB = document.getElementById("compare-b");
  const compareTable = document.getElementById("compare-table");
  const FULL_CONTENT = window.KH_FULL_ARTICLES || {};

  function renderComparison() {
    if (!compareTable || !compareA || !compareB) return;
    const a = byId(compareA.value) || DATA.articles[0];
    const b = byId(compareB.value) || DATA.articles[1];
    const colHtml = (art) => {
      const full = FULL_CONTENT[art.id] || {};
      const bullets = (full.summaryBullets || [art.excerpt]).slice(0, 3);
      const facts = full.keyFacts || [];
      return `
        <div class="compare-col">
          <span class="kicker">${esc(art.category)}</span>
          <h3><a href="${esc(articleHref(art))}">${esc(art.title)}</a></h3>
          <div class="compare-row"><strong>Published</strong>${esc(art.date)}</div>
          <div class="compare-row"><strong>Updated</strong>${esc(art.updatedDate || art.date)}</div>
          <div class="compare-row"><strong>Author</strong>${esc(full.authorName || art.author || "KH News Desk")}</div>
          <div class="compare-row"><strong>Reading Time</strong>${full.readTimeMin || art.readTimeMin || 2} min (${full.wordCount || "—"} words)</div>
          <div class="compare-row"><strong>Reported Figures</strong>${facts.length ? facts.map((f) => esc(f)).join(" · ") : "None cited"}</div>
          <div class="compare-row"><strong>Key Takeaways</strong><ul style="margin:0.25rem 0 0;padding-left:1rem">${bullets.map((x) => `<li style="margin-bottom:0.3rem">${esc(x)}</li>`).join("")}</ul></div>
        </div>`;
    };
    compareTable.innerHTML = colHtml(a) + colHtml(b);
  }

  document.getElementById("open-compare-btn")?.addEventListener("click", () => {
    if (!compareDialog || !compareA || !compareB) return;
    const opts = DATA.articles.map((a) => `<option value="${esc(a.id)}">${esc(a.category)} — ${esc(a.title.slice(0, 58))}</option>`).join("");
    compareA.innerHTML = opts;
    compareB.innerHTML = opts;
    compareA.value = DATA.articles[0].id;
    compareB.value = DATA.articles[1].id;
    renderComparison();
    compareDialog.showModal();
  });
  compareA?.addEventListener("change", renderComparison);
  compareB?.addEventListener("change", renderComparison);

  document.getElementById("open-library-btn")?.addEventListener("click", () => {
    renderLibrary(activeLibTab);
    libDialog?.showModal();
  });

  document.querySelectorAll("[data-lib-tab]").forEach((t) => {
    t.addEventListener("click", () => renderLibrary(t.dataset.libTab));
  });

  libBody?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-pref-cat]");
    if (!chip) return;
    const cat = chip.dataset.prefCat;
    const prefs = readJson(STORAGE.interests, ["Restaurants", "Technology"]);
    const i = prefs.indexOf(cat);
    if (i > -1) prefs.splice(i, 1);
    else prefs.push(cat);
    writeJson(STORAGE.interests, prefs);
    chip.setAttribute("aria-pressed", i === -1 ? "true" : "false");
    showToast("Reading preferences updated");
  });

  /* ------------------------------------------------------------------------
     15. SMART SEARCH (TITLE, CATEGORY, AUTHOR & KEYWORDS)
     ------------------------------------------------------------------------ */
  const searchDialog = document.getElementById("search-dialog");
  const searchInput = document.getElementById("search-input");
  const searchResults = document.getElementById("search-results");
  const searchHint = document.getElementById("search-hint");

  function renderSearchResults(query = "") {
    if (!searchResults) return;
    const q = query.trim().toLowerCase();
    const matches = q
      ? DATA.articles.filter((a) => {
          const hay = [a.title, a.category, a.author, a.excerpt, ...(a.keywords || []), ...(a.topics || [])]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        })
      : DATA.articles.slice(0, 5);

    if (searchHint) {
      searchHint.textContent = q
        ? `Found ${matches.length} matching stor${matches.length === 1 ? "y" : "ies"} by title, category, author, or keyword.`
        : "Showing latest stories. Type a topic, chef, brand, or author name to filter instantly.";
    }

    if (!matches.length) {
      searchResults.innerHTML = `<p style="padding:1rem 0;color:var(--muted);font-size:0.9rem">No instant matches found. Click <strong>Search Site</strong> to search the full Kitchen Herald archive.</p>`;
      return;
    }

    searchResults.innerHTML = matches
      .slice(0, 8)
      .map(
        (a) => `
      <a href="${esc(articleHref(a))}" class="search-result-item card-link">
        <img src="${esc(a.image)}" alt="" loading="lazy">
        <div>
          <span class="kicker">${esc(a.category)} · ${esc(a.author || "KH Desk")} · ${a.readTimeMin || 2} min</span>
          <h3 class="story-title">${esc(a.title)}</h3>
        </div>
      </a>`
      )
      .join("");
  }

  document.querySelectorAll("[data-open-search]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!searchDialog) return;
      renderSearchResults(searchInput?.value || "");
      searchDialog.showModal();
      searchInput?.focus();
    });
  });

  document.querySelectorAll("[data-quick-search]").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!searchInput) return;
      searchInput.value = chip.dataset.quickSearch;
      renderSearchResults(searchInput.value);
      searchInput.focus();
    });
  });

  searchInput?.addEventListener("input", () => renderSearchResults(searchInput.value));

  /* ------------------------------------------------------------------------
     16. NEWSLETTER VALIDATION, TOPIC PREFS & SUCCESS/ERROR STATES
     ------------------------------------------------------------------------ */
  const nlTopicsWrap = document.getElementById("newsletter-topics");
  nlTopicsWrap?.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-nl-topic]");
    if (!chip) return;
    const pressed = chip.getAttribute("aria-pressed") === "true";
    chip.setAttribute("aria-pressed", pressed ? "false" : "true");
    const selected = Array.from(nlTopicsWrap.querySelectorAll('[aria-pressed="true"]')).map((c) => c.dataset.nlTopic);
    writeJson(STORAGE.nlTopics, selected);
  });

  const nlForm = document.getElementById("newsletter-form");
  const nlEmail = document.getElementById("newsletter-email");
  const nlNote = document.getElementById("newsletter-note");
  nlForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = (nlEmail?.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      if (nlNote) {
        nlNote.className = "newsletter-note nl-state-err";
        nlNote.textContent = "Please enter a valid business email address to subscribe.";
      }
      nlEmail?.focus();
      return;
    }
    const topics = Array.from(document.querySelectorAll('[data-nl-topic][aria-pressed="true"]')).map((c) => c.dataset.nlTopic);
    writeJson(STORAGE.nlTopics, topics);
    if (nlNote) {
      nlNote.className = "newsletter-note nl-state-ok";
      nlNote.textContent = `Thank you — ${val} has been saved for Kitchen Herald’s weekly digest${topics.length ? ` (${topics.join(", ")})` : ""}.`;
    }
    nlForm.reset();
  });

  /* ------------------------------------------------------------------------
     17. IMAGE FALLBACK, THEME TOGGLE, DRAWER, LIGHT-DISMISS, HEADER & REVEAL
     ------------------------------------------------------------------------ */
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName !== "IMG") return;
    const fb = img.dataset.fallback;
    if (fb && img.src !== fb) {
      img.dataset.fallback = "";
      img.src = fb;
    }
  }, true);

  const themeBtn = document.getElementById("theme-toggle");
  const schemeMeta = document.querySelector('meta[name="color-scheme"]');
  const systemDarkMQ = matchMedia("(prefers-color-scheme: dark)");
  const getStoredScheme = () => {
    try { const v = localStorage.getItem(STORAGE.scheme); return v === "light" || v === "dark" ? v : null; } catch (_) { return null; }
  };
  const applySchemeMeta = (val) => { if (schemeMeta) schemeMeta.content = val ?? "light dark"; };

  themeBtn?.addEventListener("click", () => {
    const stored = getStoredScheme();
    const sys = systemDarkMQ.matches ? "dark" : "light";
    const target = (stored ?? sys) === "dark" ? "light" : "dark";
    if (target === sys) { try { localStorage.removeItem(STORAGE.scheme); } catch (_) {} applySchemeMeta(null); }
    else { try { localStorage.setItem(STORAGE.scheme, target); } catch (_) {} applySchemeMeta(target); }
  });
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE.scheme) applySchemeMeta(getStoredScheme());
    if (e.key === STORAGE.bookmarks) syncAllBookmarkButtons();
    if (e.key === STORAGE.history) renderContinueReading();
  });

  /* Mobile Drawer */
  const drawer = document.getElementById("drawer");
  const openBtn = document.getElementById("drawer-open");
  const closeBtn = document.getElementById("drawer-close");
  if (drawer && openBtn && closeBtn) {
    const scroller = drawer.querySelector(".Drawer-scroller");
    const sheet = drawer.querySelector(".Drawer-sheet");
    async function openDrawer() {
      drawer.showModal();
      if (!CSS.supports("scroll-initial-target", "nearest")) {
        scroller.scrollTo({ left: scroller.offsetWidth, behavior: "instant" });
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      scroller.scrollTo({ left: 0, behavior: "auto" });
    }
    const closeDrawer = () => scroller.scrollTo({ left: scroller.offsetWidth, behavior: "auto" });
    const thr = 1 / Math.max(window.innerWidth, 1);
    new IntersectionObserver((entries) => {
      const en = entries.at(-1);
      if (en.intersectionRatio < thr && drawer.open) { drawer.close(); openBtn.setAttribute("aria-expanded", "false"); }
      if (en.intersectionRatio === 1) openBtn.setAttribute("aria-expanded", "true");
    }, { root: drawer, threshold: [thr, 1] }).observe(sheet);
    openBtn.addEventListener("click", openDrawer);
    closeBtn.addEventListener("click", closeDrawer);
    drawer.addEventListener("click", (e) => { if (!sheet.contains(e.target)) closeDrawer(); });
    drawer.addEventListener("cancel", (e) => { if (e.cancelable) { e.preventDefault(); closeDrawer(); } });
    drawer.querySelectorAll("[data-open-search]").forEach((b) => b.addEventListener("click", () => { drawer.close(); openBtn.setAttribute("aria-expanded", "false"); }));
  }

  /* Light-dismiss fallback for <dialog closedby="any"> */
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((d) => {
      let downOut = false;
      d.addEventListener("pointerdown", (e) => { downOut = outside(e, d); });
      d.addEventListener("pointerup", (e) => { if (downOut && outside(e, d)) d.close(); });
    });
  }

  const header = document.getElementById("site-header");
  const backToTop = document.getElementById("back-to-top");
  const onScroll = () => {
    header?.classList.toggle("is-scrolled", window.scrollY > 48);
    backToTop?.classList.toggle("is-visible", window.scrollY > 520);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  backToTop?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  });

  if (!CSS.supports("(animation-timeline: view()) and (animation-range: entry)") && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    const els = document.querySelectorAll(".reveal-on-scroll");
    els.forEach((el) => el.classList.add("reveal-fallback"));
    const obs = new IntersectionObserver((entries, o) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("is-revealed"); o.unobserve(en.target); }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -40px 0px" });
    els.forEach((el) => obs.observe(el));
  }

  syncAllBookmarkButtons();
})();
