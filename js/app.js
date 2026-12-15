/* ==========================================================================
   未解決事件アーカイブ — メインアプリケーションロジック
   - 検索 / 地域・状況・種別・報奨金・考察リスト（ブックマーク）フィルタリング
   - ソート / 案件詳細モーダル（URLハッシュ連携・キーボード操作・個人考察メモ保存）
   - 年代別時系列年表（歴史的節目マイルストーン統合）
   - テーマ切替（日中資料室 / 夜間資料室）
   ========================================================================== */
(function () {
  "use strict";

  const ALL_CASES = [
    ...(window.UNSOLVED_CASES_JAPAN || []),
    ...(window.UNSOLVED_CASES_WORLD || [])
  ];

  const STORAGE_THEME = "unsolved_cases_theme_v1";
  const STORAGE_BOOKMARKS = "unsolved_cases_bookmarks_v1";
  const STORAGE_NOTES = "unsolved_cases_notes_v1";

  const CURRENT_YEAR = new Date().getFullYear();

  const TIMELINE_MILESTONES = [
    {
      year: 1975,
      region: "japan",
      title: "三億円事件の刑事公訴時効が成立",
      sub: "1975年12月10日 — 延べ約17万人の捜査員を投入したが、窃盗罪の時効（7年）を迎える"
    },
    {
      year: 2000,
      region: "japan",
      title: "グリコ・森永事件の全事件が時効成立",
      sub: "2000年2月13日 — 1985年2月の事件の時効で、一連の事件すべてが時効に"
    },
    {
      year: 2007,
      region: "japan",
      title: "警察庁「捜査特別報奨金制度」創設",
      sub: "2007年 — 重要未解決事件の有力な情報の提供者に、公費で報奨金を支払う制度を開始"
    },
    {
      year: 2010,
      region: "japan",
      title: "殺人罪など重大凶悪事件の公訴時効廃止（改正刑事訴訟法施行）",
      sub: "2010年4月27日 — 未だ時効を迎えていなかった世田谷・八王子・柴又等の事件が時効撤廃に"
    },
    {
      year: 2020,
      region: "world",
      title: "ゾディアック事件の難関暗号「Z340」を51年ぶりに解読",
      sub: "2020年12月 — 民間研究チームが解読に成功しFBIが確認。科学・解析技術の進歩を示す節目に"
    }
  ];

  const state = {
    query: "",
    region: "all",
    status: "all",
    category: "all",
    sort: "featured",
    bookmarkOnly: false,
    timelineRegion: "all",
    activeModalCaseId: null,
    bookmarks: new Set(),
    notes: {}
  };

  /* ---------- Safe Storage Helpers ---------- */

  function loadPersistence() {
    try {
      const savedBm = JSON.parse(localStorage.getItem(STORAGE_BOOKMARKS) || "[]");
      if (Array.isArray(savedBm)) {
        state.bookmarks = new Set(savedBm);
      }
    } catch (_) {}

    try {
      const savedNotes = JSON.parse(localStorage.getItem(STORAGE_NOTES) || "{}");
      if (savedNotes && typeof savedNotes === "object") {
        state.notes = savedNotes;
      }
    } catch (_) {}
  }

  function saveBookmarks() {
    try {
      localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify([...state.bookmarks]));
    } catch (_) {}
  }

  function saveNotes() {
    try {
      localStorage.setItem(STORAGE_NOTES, JSON.stringify(state.notes));
    } catch (_) {}
  }

  /* ---------- Utilities ---------- */

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function statusClass(status) {
    if (status === "active") return "is-active";
    if (status === "expired") return "is-expired";
    return "is-historical";
  }

  function cardStatusClass(status) {
    if (status === "active") return "status-active";
    if (status === "expired") return "status-expired";
    return "status-historical";
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("is-visible");
    }, 2400);
  }

  function bookmarkSvg(isSaved) {
    if (isSaved) {
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';
    }
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>';
  }

  /* ---------- Theme Toggle ---------- */

  function initTheme() {
    const btn = document.getElementById("theme-toggle-btn");
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_THEME);
    } catch (_) {}

    const initial =
      saved ||
      (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light");

    applyTheme(initial);

    if (btn) {
      btn.addEventListener("click", () => {
        const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
        applyTheme(next);
        try {
          localStorage.setItem(STORAGE_THEME, next);
        } catch (_) {}
        showToast(next === "dark" ? "夜間資料室モードに切り替えました" : "日中ペーパーモードに切り替えました");
      });
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = document.getElementById("theme-toggle-btn");
    if (!btn) return;
    const isDark = theme === "dark";
    btn.setAttribute("aria-label", isDark ? "ライトテーマに切り替え" : "ダークテーマに切り替え");
    btn.title = isDark ? "日中ペーパーモードに切替" : "夜間資料室モードに切替";
    btn.innerHTML = isDark
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  }

  /* ---------- Filtering & Sorting ---------- */

  function getFilteredCases() {
    const q = state.query.trim().toLowerCase();

    const filtered = ALL_CASES.filter((c) => {
      if (state.region !== "all" && c.region !== state.region) return false;

      if (state.status === "reward") {
        if (!c.reward) return false;
      } else if (state.status !== "all" && c.status !== state.status) {
        return false;
      }

      if (state.category !== "all" && c.category !== state.category) return false;
      if (state.bookmarkOnly && !state.bookmarks.has(c.id)) return false;

      if (q) {
        const haystack = [
          c.code,
          c.title,
          c.officialTitle,
          c.location,
          c.country,
          String(c.year),
          c.categoryLabel,
          c.statusLabel,
          c.summary,
          c.overview,
          ...(c.keywords || []),
          ...(c.evidence || []),
          ...(c.mysteries || [])
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (state.sort === "newest") return b.year - a.year;
      if (state.sort === "oldest") return a.year - b.year;
      if (state.sort === "reward-first") {
        if (a.reward !== b.reward) return a.reward ? -1 : 1;
        return a.featuredRank - b.featuredRank;
      }
      return a.featuredRank - b.featuredRank;
    });

    return filtered;
  }

  /* ---------- Render Hero Summary Stats ---------- */

  function renderHeroStats() {
    const totalEl = document.getElementById("hero-total-cases");
    const activeEl = document.getElementById("hero-active-cases");
    const rewardEl = document.getElementById("hero-reward-cases");

    const activeCount = ALL_CASES.filter((c) => c.status === "active").length;
    const jpRewardCount = ALL_CASES.filter((c) => c.region === "japan" && c.reward).length;

    if (totalEl) totalEl.textContent = `${ALL_CASES.length}件`;
    if (activeEl) activeEl.textContent = `${activeCount}件`;
    if (rewardEl) rewardEl.textContent = `${jpRewardCount}件`;
  }

  /* ---------- Render Catalog Grid ---------- */

  function updateBookmarkBadge() {
    const badge = document.getElementById("bookmark-count-badge");
    if (badge) badge.textContent = String(state.bookmarks.size);
  }

  function renderCatalog() {
    const grid = document.getElementById("case-grid");
    const countEl = document.getElementById("catalog-result-count");
    const resetBtn = document.getElementById("reset-filters-btn");
    if (!grid) return;

    const list = getFilteredCases();
    const isFiltered =
      state.query.trim() !== "" ||
      state.region !== "all" ||
      state.status !== "all" ||
      state.category !== "all" ||
      state.bookmarkOnly;

    if (countEl) {
      countEl.innerHTML = `全 ${ALL_CASES.length} 件中 <strong>${list.length}</strong> 件を表示`;
    }
    if (resetBtn) {
      resetBtn.hidden = !isFiltered;
    }

    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>条件に一致する事件ファイルが見つかりませんでした</h3>
          <p>検索キーワードや絞り込み条件を変更して再度お試しください。</p>
          <button type="button" class="btn btn-secondary" id="empty-reset-btn">すべての絞り込みを解除</button>
        </div>
      `;
      const emptyBtn = document.getElementById("empty-reset-btn");
      if (emptyBtn) emptyBtn.addEventListener("click", resetFilters);
      return;
    }

    grid.innerHTML = list
      .map((c) => {
        const elapsed = Math.max(1, CURRENT_YEAR - c.year);
        const saved = state.bookmarks.has(c.id);
        const hasNote = Boolean(state.notes[c.id] && state.notes[c.id].trim());
        const cluesHtml = (c.keywords || [])
          .slice(0, 3)
          .map((kw) => `<span class="clue-tag">${escapeHtml(kw)}</span>`)
          .join("");

        return `
          <article class="case-card ${cardStatusClass(c.status)}" data-case-id="${escapeHtml(c.id)}" tabindex="0" role="button" aria-label="${escapeHtml(c.title)} の詳細ファイルを開く">
            <div class="card-top">
              <span class="case-code">${escapeHtml(c.code)}</span>
              <div class="card-top-right">
                <span class="status-stamp ${statusClass(c.status)}">${escapeHtml(c.statusLabel)}</span>
                <button
                  type="button"
                  class="card-bookmark-btn ${saved ? "is-saved" : ""}"
                  data-bookmark-id="${escapeHtml(c.id)}"
                  aria-label="${saved ? "考察リストから外す" : "考察リストに保存"}"
                  title="${saved ? "考察リストから外す" : "考察リストに保存"}"
                >
                  ${bookmarkSvg(saved)}
                </button>
              </div>
            </div>

            <div class="card-meta-line">
              <span class="card-meta-year">${c.year}年</span>
              <span class="card-meta-sep">/</span>
              <span>${escapeHtml(c.region === "japan" ? c.location.split("（")[0] : c.country)}</span>
              <span class="card-meta-sep">/</span>
              <span>${escapeHtml(c.categoryLabel)}</span>
            </div>

            <h3 class="card-title">${escapeHtml(c.title)}</h3>
            <p class="card-summary">${escapeHtml(c.summary)}</p>

            <div class="card-clues">
              ${cluesHtml}
              ${hasNote ? '<span class="clue-tag">メモあり</span>' : ""}
            </div>

            <div class="card-footer">
              ${
                c.reward
                  ? `<span class="reward-pill">${c.region === "japan" ? "捜査特別報奨金対象" : "懸賞金対象"}</span>`
                  : `<span class="elapsed-label">発生から約${elapsed}年</span>`
              }
              <div class="card-footer-actions">
                <button
                  type="button"
                  class="card-video-btn"
                  data-play-video="case-${escapeHtml(c.id)}"
                  aria-label="${escapeHtml(c.title)} の解説動画を再生"
                  title="${escapeHtml(c.title)} の解説動画を再生"
                >
                  ▶ 動画${window.CaseArchiveVideos && window.CaseArchiveVideos.getCaseVideoCount(c.id) > 1 ? " (2)" : ""}
                </button>
                <span class="card-open-cue">詳細 →</span>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function resetFilters() {
    state.query = "";
    state.region = "all";
    state.status = "all";
    state.category = "all";
    state.bookmarkOnly = false;

    const searchInput = document.getElementById("search-input");
    const clearBtn = document.getElementById("search-clear-btn");
    const bmBtn = document.getElementById("bookmark-only-btn");

    if (searchInput) searchInput.value = "";
    if (clearBtn) clearBtn.hidden = true;
    if (bmBtn) bmBtn.setAttribute("aria-pressed", "false");

    syncFilterChipStates();
    renderCatalog();
  }

  function syncFilterChipStates() {
    document.querySelectorAll("[data-filter-region]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-filter-region") === state.region);
    });
    document.querySelectorAll("[data-filter-status]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-filter-status") === state.status);
    });
    document.querySelectorAll("[data-filter-category]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-filter-category") === state.category);
    });
  }

  /* ---------- Render Chronological Timeline ---------- */

  function getEraGroup(year) {
    if (year < 1945) return { key: "prewar", label: "19世紀末〜戦前（1872–1944）" };
    if (year < 1976) return { key: "showa-postwar", label: "戦後〜高度成長期（1945–1975）" };
    if (year < 1990) return { key: "showa-late", label: "昭和後期〜1980年代（1976–1989）" };
    if (year < 2000) return { key: "heisei-early", label: "1990年代・平成前期（1990–1999）" };
    return { key: "heisei-mid", label: "2000年代〜現在（2000–）" };
  }

  function renderTimeline() {
    const container = document.getElementById("timeline-list");
    if (!container) return;

    const items = [];

    ALL_CASES.forEach((c) => {
      if (state.timelineRegion !== "all" && c.region !== state.timelineRegion) return;
      items.push({ type: "case", year: c.year, data: c });
    });

    TIMELINE_MILESTONES.forEach((m) => {
      if (state.timelineRegion !== "all" && m.region !== state.timelineRegion) return;
      items.push({ type: "milestone", year: m.year, data: m });
    });

    items.sort((a, b) => a.year - b.year);

    let lastEraKey = "";
    const htmlParts = [];

    items.forEach((item) => {
      const era = getEraGroup(item.year);
      if (era.key !== lastEraKey) {
        lastEraKey = era.key;
        htmlParts.push(`
          <div class="timeline-era-row">
            <div class="timeline-era-heading">${escapeHtml(era.label)}</div>
            <button type="button" class="inline-video-chip" data-play-video="era-${escapeHtml(era.key)}">
              ▶ この時代の解説動画
            </button>
          </div>
        `);
      }

      if (item.type === "milestone") {
        htmlParts.push(`
          <div class="timeline-row is-milestone">
            <span class="timeline-year">${item.year}年</span>
            <div>
              <p class="timeline-info-title">${escapeHtml(item.data.title)}</p>
              <p class="timeline-info-sub">${escapeHtml(item.data.sub)}</p>
            </div>
            <div class="timeline-row-actions">
              <span class="pr-tag">制度・節目</span>
              <button type="button" class="timeline-video-btn" data-play-video="milestone-${item.year}" aria-label="${item.year}年の節目の解説動画を再生">▶ 動画</button>
            </div>
          </div>
        `);
      } else {
        const c = item.data;
        htmlParts.push(`
          <div class="timeline-row" data-open-case="${escapeHtml(c.id)}" tabindex="0" role="button" aria-label="${escapeHtml(c.title)} の詳細を開く">
            <span class="timeline-year">${c.year}年</span>
            <div>
              <p class="timeline-info-title">${escapeHtml(c.title)}</p>
              <p class="timeline-info-sub">${escapeHtml(c.location)} · ${escapeHtml(c.categoryLabel)}</p>
            </div>
            <div class="timeline-row-actions">
              <span class="status-stamp ${statusClass(c.status)}">${escapeHtml(c.statusLabel)}</span>
              <button type="button" class="timeline-video-btn" data-play-video="case-${escapeHtml(c.id)}" aria-label="${escapeHtml(c.title)} の解説動画を再生">▶ 動画</button>
            </div>
          </div>
        `);
      }
    });

    container.innerHTML = htmlParts.join("");
  }

  /* ---------- Dossier Detail Modal ---------- */

  function openCaseModal(caseId, pushHash = true) {
    const item = ALL_CASES.find((c) => c.id === caseId);
    const modal = document.getElementById("case-modal");
    const body = document.getElementById("case-modal-body");
    const codeEl = document.getElementById("case-modal-code");
    const statusEl = document.getElementById("case-modal-status");
    const bmBtn = document.getElementById("case-modal-bookmark");
    const prevBtn = document.getElementById("case-modal-prev");
    const nextBtn = document.getElementById("case-modal-next");

    if (!item || !modal || !body) return;

    state.activeModalCaseId = item.id;
    const elapsed = Math.max(1, CURRENT_YEAR - item.year);
    const saved = state.bookmarks.has(item.id);

    if (codeEl) codeEl.textContent = item.code;
    if (statusEl) {
      statusEl.className = `status-stamp ${statusClass(item.status)}`;
      statusEl.textContent = item.statusLabel;
    }
    if (bmBtn) {
      bmBtn.classList.toggle("is-saved", saved);
      bmBtn.innerHTML = `${bookmarkSvg(saved)} <span>${saved ? "保存済み" : "考察リスト"}</span>`;
    }

    const timelineHtml = (item.timeline || [])
      .map(
        (t) => `
          <li>
            <span class="dt-date">${escapeHtml(t.date)}</span>
            <span class="dt-text">${escapeHtml(t.text)}</span>
          </li>
        `
      )
      .join("");

    const evidenceHtml = (item.evidence || []).map((ev) => `<li>${escapeHtml(ev)}</li>`).join("");
    const mysteriesHtml = (item.mysteries || []).map((m) => `<li>${escapeHtml(m)}</li>`).join("");
    const theoriesHtml = (item.theories || [])
      .map(
        (th) => `
          <div class="theory-card">
            <h4>${escapeHtml(th.title)}</h4>
            <p>${escapeHtml(th.text)}</p>
          </div>
        `
      )
      .join("");

    const officialLinksHtml =
      item.officialLinks && item.officialLinks.length
        ? `
          <section class="dossier-block">
            <h3 class="dossier-block-title"><span class="dossier-block-code">SEC-06</span>公式情報提供窓口・公的アーカイブ</h3>
            <div class="tips-links">
              ${item.officialLinks
                .map(
                  (lk) =>
                    `<a class="tips-link" href="${escapeHtml(lk.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(
                      lk.label
                    )} ↗</a>`
                )
                .join("")}
            </div>
          </section>
        `
        : "";

    if (window.CaseArchiveVideos) {
      window.CaseArchiveVideos.pauseAllVideos(null);
    }

    const existingNote = state.notes[item.id] || "";
    const inlineVideoHtml = window.CaseArchiveVideos
      ? window.CaseArchiveVideos.buildInlineDossierVideoHtml(item.id)
      : "";
    const clueVideoHtml = window.CaseArchiveVideos
      ? window.CaseArchiveVideos.buildClueVideoCalloutHtml(item.id)
      : "";

    body.innerHTML = `
      <header class="dossier-header">
        <h2 class="dossier-title" id="case-modal-title" tabindex="-1">${escapeHtml(item.title)}</h2>
        <p class="dossier-subtitle">正式・関連名称：${escapeHtml(item.officialTitle)}</p>
        <p class="dossier-asof" style="margin:6px 0 0;font-size:0.8em;opacity:0.75;">2026年12月時点の公開情報による</p>
        <div class="dossier-facts-grid">
          <div class="fact-item">
            <span class="fact-label">発生時期</span>
            <span class="fact-val">${escapeHtml(item.dateDisplay)}</span>
          </div>
          <div class="fact-item">
            <span class="fact-label">発生場所</span>
            <span class="fact-val">${escapeHtml(item.location)}</span>
          </div>
          <div class="fact-item">
            <span class="fact-label">事件種別 / 経過</span>
            <span class="fact-val">${escapeHtml(item.categoryLabel)}（約${elapsed}年経過）</span>
          </div>
          <div class="fact-item">
            <span class="fact-label">時効・法的状況</span>
            <span class="fact-val">${escapeHtml(item.statuteNote)}</span>
          </div>
        </div>
        ${
          item.reward && item.rewardText
            ? `<p style="margin:12px 0 0;"><span class="reward-pill">${escapeHtml(item.rewardText)}</span></p>`
            : ""
        }
      </header>

      ${inlineVideoHtml}

      <section class="dossier-block">
        <h3 class="dossier-block-title"><span class="dossier-block-code">SEC-01</span>事件の概要（確認されている事実関係）</h3>
        <p class="dossier-prose">${escapeHtml(item.overview)}</p>
      </section>

      <section class="dossier-block">
        <h3 class="dossier-block-title"><span class="dossier-block-code">SEC-02</span>時系列タイムライン</h3>
        <ol class="dossier-timeline">${timelineHtml}</ol>
      </section>

      <section class="dossier-block">
        <h3 class="dossier-block-title"><span class="dossier-block-code">SEC-03</span>主な遺留品・物的証拠・公開情報</h3>
        <ul class="dossier-list">${evidenceHtml}</ul>
        ${clueVideoHtml}
      </section>

      <section class="dossier-block">
        <h3 class="dossier-block-title"><span class="dossier-block-code">SEC-04</span>なぜ未解決なのか — 残された核心的な謎</h3>
        <ul class="dossier-list">${mysteriesHtml}</ul>
      </section>

      ${
        theoriesHtml
          ? `<section class="dossier-block">
        <h3 class="dossier-block-title"><span class="dossier-block-code">SEC-05</span>捜査機関・研究者の見方</h3>
        <div class="theory-cards">${theoriesHtml}</div>
      </section>`
          : ""
      }

      ${officialLinksHtml}

      <section class="dossier-block">
        <h3 class="dossier-block-title"><span class="dossier-block-code">MEMO</span>あなたの個人考察メモ（このブラウザに自動保存）</h3>
        <div class="dossier-note-box">
          <div class="dossier-note-header">
            <label for="case-personal-note" class="fact-label">気づいた点や調べたい資料をメモできます</label>
            <span class="dossier-note-status" id="case-note-status">${existingNote ? "保存済み" : "未記入"}</span>
          </div>
          <textarea
            id="case-personal-note"
            class="dossier-note-textarea"
            placeholder="例：時系列の空白時間、遺留品の流通ルート、関連書籍のメモなど…"
          >${escapeHtml(existingNote)}</textarea>
        </div>
      </section>
    `;

    if (window.CaseArchiveVideos) {
      window.CaseArchiveVideos.wireInlineDossierVideo(item.id);
    }

    // Wire personal memo autosave
    const noteArea = document.getElementById("case-personal-note");
    const noteStatus = document.getElementById("case-note-status");
    if (noteArea) {
      noteArea.addEventListener("input", () => {
        const val = noteArea.value;
        if (val.trim()) {
          state.notes[item.id] = val;
        } else {
          delete state.notes[item.id];
        }
        saveNotes();
        if (noteStatus) noteStatus.textContent = val.trim() ? "自動保存しました" : "未記入";
        renderCatalog();
      });
    }

    // Wire prev/next navigation across currently filtered list (or all cases)
    const navList = getFilteredCases();
    const listToUse = navList.some((c) => c.id === item.id) ? navList : ALL_CASES;
    const idx = listToUse.findIndex((c) => c.id === item.id);
    const prevItem = listToUse[(idx - 1 + listToUse.length) % listToUse.length];
    const nextItem = listToUse[(idx + 1) % listToUse.length];

    if (prevBtn) {
      prevBtn.dataset.targetCase = prevItem.id;
      prevBtn.textContent = `← ${prevItem.title}`;
    }
    if (nextBtn) {
      nextBtn.dataset.targetCase = nextItem.id;
      nextBtn.textContent = `${nextItem.title} →`;
    }

    modal.hidden = false;
    modal.scrollTop = 0;
    document.body.style.overflow = "hidden";

    const titleFocus = document.getElementById("case-modal-title");
    if (titleFocus) titleFocus.focus();

    if (pushHash) {
      try {
        history.replaceState(null, "", `#case=${encodeURIComponent(item.id)}`);
      } catch (_) {}
    }
  }

  function closeCaseModal() {
    const modal = document.getElementById("case-modal");
    if (!modal || modal.hidden) return;
    if (window.CaseArchiveVideos) {
      window.CaseArchiveVideos.pauseAllVideos(null);
    }
    modal.hidden = true;
    state.activeModalCaseId = null;
    document.body.style.overflow = "";
    try {
      if (window.location.hash.startsWith("#case=")) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    } catch (_) {}
  }

  function toggleBookmark(caseId) {
    if (state.bookmarks.has(caseId)) {
      state.bookmarks.delete(caseId);
      showToast("考察リストから外しました");
    } else {
      state.bookmarks.add(caseId);
      showToast("考察リストに保存しました");
    }
    saveBookmarks();
    updateBookmarkBadge();
    renderCatalog();

    if (state.activeModalCaseId === caseId) {
      const bmBtn = document.getElementById("case-modal-bookmark");
      const saved = state.bookmarks.has(caseId);
      if (bmBtn) {
        bmBtn.classList.toggle("is-saved", saved);
        bmBtn.innerHTML = `${bookmarkSvg(saved)} <span>${saved ? "保存済み" : "考察リスト"}</span>`;
      }
    }
  }

  /* ---------- Event Wiring ---------- */

  function initEvents() {
    // Mobile nav drawer
    const mobileBtn = document.getElementById("mobile-menu-btn");
    const mobileDrawer = document.getElementById("mobile-nav-drawer");
    if (mobileBtn && mobileDrawer) {
      mobileBtn.addEventListener("click", () => {
        const open = mobileDrawer.classList.toggle("is-open");
        mobileBtn.setAttribute("aria-expanded", String(open));
      });
      mobileDrawer.querySelectorAll("a").forEach((a) => {
        a.addEventListener("click", () => {
          mobileDrawer.classList.remove("is-open");
          mobileBtn.setAttribute("aria-expanded", "false");
        });
      });
    }

    // Search
    const searchInput = document.getElementById("search-input");
    const clearBtn = document.getElementById("search-clear-btn");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        state.query = searchInput.value;
        if (clearBtn) clearBtn.hidden = !state.query;
        renderCatalog();
      });
    }
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.query = "";
        if (searchInput) {
          searchInput.value = "";
          searchInput.focus();
        }
        clearBtn.hidden = true;
        renderCatalog();
      });
    }

    // Sort
    const sortSelect = document.getElementById("sort-select");
    if (sortSelect) {
      sortSelect.addEventListener("change", () => {
        state.sort = sortSelect.value;
        renderCatalog();
      });
    }

    // Bookmark filter toggle
    const bmFilterBtn = document.getElementById("bookmark-only-btn");
    if (bmFilterBtn) {
      bmFilterBtn.addEventListener("click", () => {
        state.bookmarkOnly = !state.bookmarkOnly;
        bmFilterBtn.setAttribute("aria-pressed", String(state.bookmarkOnly));
        renderCatalog();
      });
    }

    // Filter chips
    document.querySelectorAll("[data-filter-region]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.region = btn.getAttribute("data-filter-region");
        syncFilterChipStates();
        renderCatalog();
      });
    });

    document.querySelectorAll("[data-filter-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.status = btn.getAttribute("data-filter-status");
        syncFilterChipStates();
        renderCatalog();
      });
    });

    document.querySelectorAll("[data-filter-category]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.category = btn.getAttribute("data-filter-category");
        syncFilterChipStates();
        renderCatalog();
      });
    });

    const resetBtn = document.getElementById("reset-filters-btn");
    if (resetBtn) resetBtn.addEventListener("click", resetFilters);

    // Hero quick filter jumps
    document.querySelectorAll("[data-quick-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.getAttribute("data-quick-filter");
        resetFilters();
        if (preset === "reward") {
          state.status = "reward";
        } else if (preset === "japan") {
          state.region = "japan";
        } else if (preset === "world") {
          state.region = "world";
        }
        syncFilterChipStates();
        renderCatalog();
        const catalogEl = document.getElementById("catalog");
        if (catalogEl) catalogEl.scrollIntoView({ behavior: "smooth" });
      });
    });

    // Case Grid delegation
    const grid = document.getElementById("case-grid");
    if (grid) {
      grid.addEventListener("click", (e) => {
        if (e.target.closest("[data-play-video]")) return;
        const bmBtn = e.target.closest("[data-bookmark-id]");
        if (bmBtn) {
          e.stopPropagation();
          toggleBookmark(bmBtn.getAttribute("data-bookmark-id"));
          return;
        }
        const card = e.target.closest("[data-case-id]");
        if (card) {
          openCaseModal(card.getAttribute("data-case-id"));
        }
      });

      grid.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const card = e.target.closest("[data-case-id]");
        if (card && !e.target.closest("button")) {
          e.preventDefault();
          openCaseModal(card.getAttribute("data-case-id"));
        }
      });
    }

    // Timeline filter & click delegation
    document.querySelectorAll("[data-timeline-region]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.timelineRegion = btn.getAttribute("data-timeline-region");
        document.querySelectorAll("[data-timeline-region]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        renderTimeline();
      });
    });

    const timelineList = document.getElementById("timeline-list");
    if (timelineList) {
      timelineList.addEventListener("click", (e) => {
        if (e.target.closest("[data-play-video]")) return;
        const row = e.target.closest("[data-open-case]");
        if (row) openCaseModal(row.getAttribute("data-open-case"));
      });
      timelineList.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const row = e.target.closest("[data-open-case]");
        if (row && !e.target.closest("button")) {
          e.preventDefault();
          openCaseModal(row.getAttribute("data-open-case"));
        }
      });
    }

    // Modal controls
    const modal = document.getElementById("case-modal");
    const closeBtn = document.getElementById("case-modal-close");
    const modalBmBtn = document.getElementById("case-modal-bookmark");
    const modalShareBtn = document.getElementById("case-modal-share");
    const prevBtn = document.getElementById("case-modal-prev");
    const nextBtn = document.getElementById("case-modal-next");

    if (closeBtn) closeBtn.addEventListener("click", closeCaseModal);
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeCaseModal();
      });
    }
    if (modalBmBtn) {
      modalBmBtn.addEventListener("click", () => {
        if (state.activeModalCaseId) toggleBookmark(state.activeModalCaseId);
      });
    }
    if (modalShareBtn) {
      modalShareBtn.addEventListener("click", async () => {
        const url = window.location.href;
        try {
          await navigator.clipboard.writeText(url);
          showToast("この事件ファイルのURLをコピーしました");
        } catch (_) {
          showToast("URL: " + url);
        }
      });
    }
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (prevBtn.dataset.targetCase) openCaseModal(prevBtn.dataset.targetCase);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (nextBtn.dataset.targetCase) openCaseModal(nextBtn.dataset.targetCase);
      });
    }

    document.addEventListener("keydown", (e) => {
      const videoModal = document.getElementById("video-modal");
      if (videoModal && !videoModal.hidden) return;
      if (!state.activeModalCaseId) return;
      // Don't hijack arrow keys while typing inside the personal note textarea
      if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT" || e.target.tagName === "VIDEO")) {
        if (e.key === "Escape") closeCaseModal();
        return;
      }
      if (e.key === "Escape") {
        closeCaseModal();
      } else if (e.key === "ArrowLeft" && prevBtn && prevBtn.dataset.targetCase) {
        openCaseModal(prevBtn.dataset.targetCase);
      } else if (e.key === "ArrowRight" && nextBtn && nextBtn.dataset.targetCase) {
        openCaseModal(nextBtn.dataset.targetCase);
      }
    });

    // Open case from URL hash if present
    window.addEventListener("hashchange", checkHashAndOpen);
  }

  function checkHashAndOpen() {
    const hash = window.location.hash || "";
    const match = hash.match(/^#case=([a-z0-9-]+)$/i);
    if (match && ALL_CASES.some((c) => c.id === match[1])) {
      openCaseModal(match[1], false);
    }
  }

  /* ---------- Bootstrap ---------- */

  function bootstrap() {
    loadPersistence();
    initTheme();
    if (window.CaseArchiveVideos) {
      window.CaseArchiveVideos.init((id) => openCaseModal(id));
    }
    renderHeroStats();
    updateBookmarkBadge();
    syncFilterChipStates();
    renderCatalog();
    renderTimeline();
    if (window.CaseArchiveMap) {
      window.CaseArchiveMap.init(ALL_CASES, (id) => openCaseModal(id));
    }
    initEvents();
    checkHashAndOpen();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootstrap);
  } else {
    bootstrap();
  }
})();
