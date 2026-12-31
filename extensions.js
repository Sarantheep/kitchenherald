/* ==========================================================================
   KITCHEN HERALD — PHASE 1–3 EXTENSIONS CONTROLLER
   - Trending #Hashtag chips mapped to real articles
   - Most Read This Week (honest local-read tracker, zero fake views)
   - Rising Stories (real updated/newest dispatches, zero fake %)
   - Industry Trend Radar (configurable editorial cards)
   - Editor's Picks (3 curated selections)
   - Event Reminders + Add to Google Calendar + .ics export
   - Industry Business Directory (search + category + location filter)
   - Grounded AI News Assistant (client-side retrieval from full articles)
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

  const readJson = (k, fb) => {
    try { return JSON.parse(localStorage.getItem(k) || "null") ?? fb; } catch (_) { return fb; }
  };
  const writeJson = (k, v) => {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {}
  };
  const byId = (id) => DATA.articles.find((a) => a.id === id);
  const articleHref = (a) => `article.html?id=${encodeURIComponent(a.id)}`;

  /* ------------------------------------------------------------------------
     1. TRENDING #HASHTAG CHIPS (inside Trending section)
     ------------------------------------------------------------------------ */
  const hashBar = document.getElementById("trending-hashtag-bar");
  const hashResults = document.getElementById("trending-hashtag-results");
  if (hashBar && hashResults && DATA.trendingHashtags) {
    hashBar.innerHTML = DATA.trendingHashtags
      .map((h) => `<button type="button" class="hashtag-chip" data-hashtag="${esc(h.tag)}" aria-pressed="false">${esc(h.tag)}</button>`)
      .join("");

    hashBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-hashtag]");
      if (!btn) return;
      const wasActive = btn.getAttribute("aria-pressed") === "true";
      hashBar.querySelectorAll(".hashtag-chip").forEach((b) => b.setAttribute("aria-pressed", "false"));
      if (wasActive) {
        hashResults.hidden = true;
        return;
      }
      btn.setAttribute("aria-pressed", "true");
      const def = DATA.trendingHashtags.find((h) => h.tag === btn.dataset.hashtag);
      const matches = DATA.articles.filter((a) => {
        const hay = [a.title, a.excerpt, a.category, ...(a.keywords || []), ...(a.topics || [])].join(" ").toLowerCase();
        return (def?.match || []).some((kw) => hay.includes(kw.toLowerCase()));
      });
      hashResults.hidden = false;
      hashResults.innerHTML = matches.length
        ? matches.slice(0, 6).map((a) => `
          <article class="hashtag-card">
            <a href="${esc(articleHref(a))}" class="media-frame ratio-4-3"${a.bg ? ` style="background:${esc(a.bg)}"` : ""}>
              <img src="${esc(a.image)}" alt="${esc(a.title)}" loading="lazy">
            </a>
            <div>
              <span class="kicker">${esc(def.tag)}</span>
              <h4 class="story-title"><a href="${esc(articleHref(a))}">${esc(a.title)}</a></h4>
              <div class="article-meta"><time>${esc(a.date)}</time> · ${a.readTimeMin || 2} min</div>
            </div>
          </article>`).join("")
        : `<p style="color:var(--muted);font-size:0.88rem">No published stories matched ${esc(def.tag)}.</p>`;
    });
  }

  /* ------------------------------------------------------------------------
     2. MOST READ THIS WEEK & RISING STORIES (Honest, Zero Fabricated Stats)
     ------------------------------------------------------------------------ */
  const mostReadList = document.getElementById("most-read-list");
  if (mostReadList) {
    const localReads = readJson("kh-local-reads", {});
    const hasLocal = Object.keys(localReads).length > 0;
    const noteEl = document.getElementById("most-read-note");
    if (noteEl) {
      noteEl.textContent = hasLocal
        ? "Ordered using your real reading activity on this device. Site-wide analytics require a GA4 / CMS analytics backend."
        : "Showing recent editorial reports (no view counts invented). Opens on this device automatically rank stories here.";
    }
    const ranked = [...DATA.articles]
      .sort((a, b) => (localReads[b.id] || 0) - (localReads[a.id] || 0) || (b.isoDate || "").localeCompare(a.isoDate || ""))
      .slice(0, 5);

    mostReadList.innerHTML = ranked
      .map(
        (a, i) => `
      <article class="rank-row">
        <span class="rank-num">0${i + 1}</span>
        <div>
          <span class="kicker">${esc(a.category)}</span>
          <h4 class="story-title"><a href="${esc(articleHref(a))}">${esc(a.title)}</a></h4>
          <div class="article-meta rank-meta"><time>${esc(a.date)}</time><span aria-hidden="true">·</span><span>${a.readTimeMin || 2} min read</span>${localReads[a.id] ? `<span aria-hidden="true">·</span><span>Opened ${localReads[a.id]}×</span>` : ""}</div>
        </div>
        <button type="button" class="card-bookmark-btn" data-bookmark-id="${esc(a.id)}" aria-pressed="${readJson("kh-bookmarks", []).includes(a.id)}" aria-label="Bookmark article">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
        </button>
      </article>`
      )
      .join("");
  }

  const risingList = document.getElementById("rising-stories-list");
  if (risingList) {
    const rising = [...DATA.articles]
      .filter((a) => (a.updatedDate && a.updatedDate !== a.date) || (a.isoDate || "") >= "2026-11-01")
      .slice(0, 5);
    risingList.innerHTML = rising
      .map((a) => {
        const updated = a.updatedDate && a.updatedDate !== a.date;
        return `
      <article class="rank-row" style="grid-template-columns:minmax(0,1fr) auto">
        <div>
          <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.2rem">
            <span class="rising-badge">↗ ${updated ? "Recently Updated" : "Active Dispatch"}</span>
            <span class="kicker">${esc(a.category)}</span>
          </div>
          <h4 class="story-title"><a href="${esc(articleHref(a))}">${esc(a.title)}</a></h4>
          <div class="article-meta"><time>${esc(updated ? a.updatedDate : a.date)}</time> · ${a.readTimeMin || 2} min read</div>
        </div>
        <a href="${esc(articleHref(a))}" class="view-all-link" style="font-size:0.72rem;padding-top:0.25rem">Read →</a>
      </article>`;
      })
      .join("");
  }

  /* ------------------------------------------------------------------------
     3. INDUSTRY TREND RADAR
     ------------------------------------------------------------------------ */
  const radarGrid = document.getElementById("trend-radar-grid");
  if (radarGrid && DATA.trendRadar) {
    radarGrid.innerHTML = DATA.trendRadar
      .map(
        (t) => `
      <article class="radar-card">
        <span class="kicker">${esc(t.tag)}</span>
        <h3>${esc(t.title)}</h3>
        <p>${esc(t.summary)}</p>
        <div class="radar-links">
          ${t.articleIds.map(byId).filter(Boolean).map((a) => `<a href="${esc(articleHref(a))}"><span class="radar-link-title">${esc(a.title)}</span><span aria-hidden="true">→</span></a>`).join("")}
        </div>
      </article>`
      )
      .join("");
  }

  /* ------------------------------------------------------------------------
     4. EDITOR'S PICKS (3 Curated Selections)
     ------------------------------------------------------------------------ */
  const picksGrid = document.getElementById("editors-picks-grid");
  if (picksGrid && DATA.editorsPicks) {
    picksGrid.innerHTML = DATA.editorsPicks
      .map(byId)
      .filter(Boolean)
      .map((a) => {
        const isInfographic = a.id === "fssai-daily-compliance";
        const frameStyle = isInfographic ? ' style="background:#F5F5F3"' : a.bg ? ` style="background:${esc(a.bg)}"` : "";
        const imgStyle = isInfographic
          ? ' style="object-fit:contain;object-position:center"'
          : ` style="object-position:${esc(a.id === "luxury-chocolate-brands" ? "center 18%" : a.pos || "center 20%")}"`;
        return `
      <article class="pick-card">
        <a href="${esc(articleHref(a))}" class="media-frame ratio-16-10"${frameStyle}><img src="${esc(a.image)}" alt="${esc(a.title)}" loading="lazy"${imgStyle}></a>
        <div class="pick-card-body">
          <span class="pick-badge">Editor’s Pick</span>
          <h3 class="story-title"><a href="${esc(articleHref(a))}">${esc(a.title)}</a></h3>
          <p>${esc(a.excerpt)}</p>
          <div class="card-footer-row">
            <span class="article-meta">${esc(a.category)} · ${a.readTimeMin || 3} min read</span>
            <button type="button" class="card-bookmark-btn" data-bookmark-id="${esc(a.id)}" aria-pressed="${readJson("kh-bookmarks", []).includes(a.id)}" aria-label="Bookmark article">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            </button>
          </div>
        </div>
      </article>`;
      })
      .join("");
  }

  /* ------------------------------------------------------------------------
     5. EVENT REMINDERS + ADD TO GOOGLE CALENDAR + .ICS DOWNLOAD
     ------------------------------------------------------------------------ */
  function buildGCalUrl(ev) {
    const d = (ev.isoDate || "2026-09-16").replace(/-/g, "");
    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: ev.title,
      dates: `${d}/${d}`,
      details: `${ev.description || ""} — ${ev.url}`,
      location: ev.venue || "",
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  function downloadIcs(ev) {
    const d = (ev.isoDate || "2026-09-16").replace(/-/g, "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Kitchen Herald//Events//EN",
      "BEGIN:VEVENT",
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${d}`,
      `SUMMARY:${ev.title}`,
      `DESCRIPTION:${(ev.description || "").replace(/\n/g, " ")} ${ev.url}`,
      `LOCATION:${ev.venue || ""}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${ev.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const remindersBar = document.getElementById("event-reminders-strip");
  function renderEventReminderStrip() {
    if (!remindersBar) return;
    const saved = readJson("kh-event-reminders", []);
    remindersBar.innerHTML = DATA.events
      .map((ev) => {
        const isRem = saved.includes(ev.isoDate);
        return `
        <div class="event-cal-row" style="padding-block:0.85rem">
          <div class="event-cal-date">
            <strong>${esc(ev.monthTag)}</strong>
            <span>${esc(ev.date.replace(/,?\s*2026/, ""))}</span>
          </div>
          <div>
            <strong style="font-family:var(--font-serif);font-size:1rem">${esc(ev.title)}</strong>
            <div class="event-venue">${esc(ev.venue)}</div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.45rem;align-items:center">
            <button type="button" class="event-mini-btn" data-remind-iso="${esc(ev.isoDate)}" aria-pressed="${isRem}">${isRem ? "✓ Reminded" : "Set Reminder"}</button>
            <a class="event-mini-btn" href="${esc(buildGCalUrl(ev))}" target="_blank" rel="noopener noreferrer">+ Google Calendar</a>
            <button type="button" class="event-mini-btn" data-ics-iso="${esc(ev.isoDate)}">.ICS</button>
          </div>
        </div>`;
      })
      .join("");
  }
  renderEventReminderStrip();

  remindersBar?.addEventListener("click", (e) => {
    const remBtn = e.target.closest("[data-remind-iso]");
    if (remBtn) {
      const iso = remBtn.dataset.remindIso;
      const list = readJson("kh-event-reminders", []);
      const i = list.indexOf(iso);
      if (i > -1) list.splice(i, 1);
      else list.push(iso);
      writeJson("kh-event-reminders", list);
      renderEventReminderStrip();
      return;
    }
    const icsBtn = e.target.closest("[data-ics-iso]");
    if (icsBtn) {
      const ev = DATA.events.find((x) => x.isoDate === icsBtn.dataset.icsIso);
      if (ev) downloadIcs(ev);
    }
  });

  /* ------------------------------------------------------------------------
     6. INDUSTRY BUSINESS DIRECTORY (Real Verified Partners Only)
     ------------------------------------------------------------------------ */
  const dirGrid = document.getElementById("directory-grid");
  const dirSearch = document.getElementById("dir-search");
  const dirCat = document.getElementById("dir-cat-filter");
  const dirLoc = document.getElementById("dir-loc-filter");

  function renderDirectory() {
    if (!dirGrid || !DATA.directory) return;
    const q = (dirSearch?.value || "").trim().toLowerCase();
    const cat = dirCat?.value || "all";
    const loc = dirLoc?.value || "all";
    const list = DATA.directory.filter((d) => {
      const matchQ = !q || [d.name, d.category, d.location, d.description].join(" ").toLowerCase().includes(q);
      const matchCat = cat === "all" || d.category === cat;
      const matchLoc = loc === "all" || d.location.includes(loc);
      return matchQ && matchCat && matchLoc;
    });
    if (!list.length) {
      dirGrid.innerHTML = `<div class="empty-state-box" style="grid-column:1/-1">No verified directory listings matched your search or filters.</div>`;
      return;
    }
    dirGrid.innerHTML = list
      .map(
        (d) => `
      <article class="dir-card">
        <div class="dir-card-head">
          <img src="${esc(d.logo)}" alt="${esc(d.name)} logo" class="dir-logo" loading="lazy">
          <div>
            <h3>${esc(d.name)}</h3>
            <span class="dir-loc">${esc(d.category)} · ${esc(d.location)}</span>
          </div>
        </div>
        <p>${esc(d.description)}</p>
        <div class="dir-contact">
          <span style="color:var(--muted)">${esc(d.contact)}</span>
          <a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer" class="view-all-link" style="font-size:0.7rem">View →</a>
        </div>
      </article>`
      )
      .join("");
  }
  renderDirectory();
  dirSearch?.addEventListener("input", renderDirectory);
  dirCat?.addEventListener("change", renderDirectory);
  dirLoc?.addEventListener("change", renderDirectory);

  /* ------------------------------------------------------------------------
     7. ASK KITCHEN HERALD — GROUNDED AI NEWS ASSISTANT
     Retrieves strictly from real published Kitchen Herald articles + full text.
     Zero invented facts, clear source citations on every response.
     ------------------------------------------------------------------------ */
  const aiDialog = document.getElementById("ai-dialog");
  const aiOpen = document.getElementById("ai-fab");
  const aiForm = document.getElementById("ai-form");
  const aiInput = document.getElementById("ai-input");
  const aiMessages = document.getElementById("ai-messages");

  const STOP_WORDS = new Set(["what", "are", "the", "is", "in", "of", "to", "a", "an", "for", "and", "or", "on", "about", "latest", "tell", "me", "show", "any", "with", "from", "how", "why", "news", "industry"]);

  function answerFromArticles(question) {
    const tokens = question
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1 && !STOP_WORDS.has(t));

    const scored = DATA.articles
      .map((a) => {
        const full = FULL[a.id] || {};
        const hay = [a.title, a.category, a.excerpt, ...(a.keywords || []), ...(a.topics || []), ...(full.summaryBullets || [])]
          .join(" ")
          .toLowerCase();
        let score = 0;
        if (!tokens.length) score = 1;
        else tokens.forEach((tk) => { if (hay.includes(tk)) score += a.title.toLowerCase().includes(tk) ? 3 : 1; });
        return { article: a, full, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (b.article.isoDate || "").localeCompare(a.article.isoDate || ""))
      .slice(0, 3);

    if (!scored.length) {
      return {
        text: "I couldn’t find any published Kitchen Herald articles matching that query. Try asking about restaurants, FSSAI food safety, LPG efficiency, funding rounds, bakery & cafes, or EXIM trade.",
        sources: [],
      };
    }

    const summaryLines = scored.map((s) => {
      const bullet = (s.full.summaryBullets && s.full.summaryBullets[0]) || s.article.excerpt;
      return `• ${s.article.title} (${s.article.date}): ${bullet}`;
    });

    return {
      text: `Based on ${scored.length} published Kitchen Herald report${scored.length === 1 ? "" : "s"}:\n\n${summaryLines.join("\n\n")}`,
      sources: scored.map((s) => s.article),
    };
  }

  function appendAiMsg(text, isUser = false, sources = []) {
    if (!aiMessages) return;
    const div = document.createElement("div");
    div.className = `ai-msg${isUser ? " is-user" : ""}`;
    div.innerHTML = `<div style="white-space:pre-line">${esc(text)}</div>` +
      (sources.length
        ? `<div class="ai-sources"><span class="kicker" style="font-size:0.65rem">Sources</span>${sources.map((s) => `<a href="${esc(articleHref(s))}">${esc(s.title)} →</a>`).join("")}</div>`
        : "");
    aiMessages.appendChild(div);
    aiMessages.scrollTop = aiMessages.scrollHeight;
  }

  aiOpen?.addEventListener("click", () => {
    if (!aiDialog) return;
    if (aiMessages && !aiMessages.children.length) {
      appendAiMsg("Ask me anything about Kitchen Herald’s published culinary & hospitality news. Every answer is retrieved strictly from real articles with source links. Example: “What are the latest restaurant developments?”");
    }
    aiDialog.showModal();
    aiInput?.focus();
  });

  aiForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = (aiInput?.value || "").trim();
    if (!q) return;
    appendAiMsg(q, true);
    aiInput.value = "";
    const res = answerFromArticles(q);
    appendAiMsg(res.text, false, res.sources);
  });
})();
