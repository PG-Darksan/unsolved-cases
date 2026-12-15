/* ==========================================================================
   未解決事件アーカイブ — 解説動画シアター＆インラインプレイヤー制御モジュール
   - 全62本の16:9 HD動画（日本語ナレーション・WebVTT字幕・BGM・末尾HisatorNotebook広告付）
   - クリックするまで動画本体を読み込まない遅延読み込み（preload="none"）
   - 動画末尾のHisatorNotebook広告カードはアイコンとテキストのみで構成（アプリ内部非表示）
   - 同一ページ内で他動画が再生開始されたら自動的に再生中動画を停止
   ========================================================================== */
window.CaseArchiveVideos = (function () {
  "use strict";

  const GROUP_META = [
    { key: "all", label: "すべて" },
    { key: "overview", label: "総合案内" },
    { key: "japan", label: "日本の事件" },
    { key: "world", label: "世界の事件" },
    { key: "clues", label: "遺留品・証拠" },
    { key: "eras", label: "時代別年表" },
    { key: "milestones", label: "制度・節目" },
    { key: "maps", label: "発生マップ" },
    { key: "knowledge", label: "法制度・捜査" },
    { key: "topics", label: "テーマ特集" }
  ];

  let videos = [];
  let byId = {};
  let caseVideoByCaseId = {};
  let clueVideoByCaseId = {};
  let onOpenCaseCb = null;

  let activeGroup = "all";
  let theaterQuery = "";
  let currentTheaterId = null;
  let currentModalId = null;
  let captionsEnabled = false;

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function pauseAllVideos(exceptEl) {
    document.querySelectorAll("video").forEach((v) => {
      if (v !== exceptEl && !v.paused) {
        try {
          v.pause();
        } catch (_) {}
      }
    });
  }

  function applyTrackMode(videoEl) {
    if (!videoEl || !videoEl.textTracks) return;
    const mode = captionsEnabled ? "showing" : "hidden";
    for (let i = 0; i < videoEl.textTracks.length; i++) {
      videoEl.textTracks[i].mode = mode;
    }
  }

  function bindPlayerUX(opts) {
    const { videoEl, coverBtn, outroPill, endAdEl, replayBtn, onEndedNext, getVideoMeta } = opts;
    if (!videoEl) return;
    const stageEl = videoEl.closest(".video-stage");

    videoEl.addEventListener("play", () => {
      pauseAllVideos(videoEl);
      if (stageEl) stageEl.classList.add("is-playing");
      if (coverBtn) coverBtn.hidden = true;
      if (endAdEl) endAdEl.hidden = true;
      applyTrackMode(videoEl);
    });

    videoEl.addEventListener("loadedmetadata", () => {
      applyTrackMode(videoEl);
    });

    videoEl.addEventListener("timeupdate", () => {
      const meta = getVideoMeta ? getVideoMeta() : null;
      if (!meta || !outroPill) return;
      const dur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : meta.duration;
      const showPill = dur > 5 && videoEl.currentTime >= Math.max(0, dur - 4.2) && !videoEl.ended;
      outroPill.hidden = !showPill;
    });

    videoEl.addEventListener("ended", () => {
      if (stageEl) stageEl.classList.remove("is-playing");
      if (outroPill) outroPill.hidden = true;
      if (endAdEl) endAdEl.hidden = false;
    });

    if (coverBtn) {
      coverBtn.addEventListener("click", () => {
        coverBtn.hidden = true;
        if (endAdEl) endAdEl.hidden = true;
        videoEl.controls = true;
        const p = videoEl.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      });
    }

    if (replayBtn) {
      replayBtn.addEventListener("click", () => {
        if (endAdEl) endAdEl.hidden = true;
        videoEl.currentTime = 0;
        const p = videoEl.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      });
    }

    if (onEndedNext) {
      onEndedNext();
    }
  }

  function loadVideoIntoElement(videoEl, meta, autoplay) {
    if (!videoEl || !meta) return;
    videoEl.pause();
    const stageEl = videoEl.closest(".video-stage");
    if (stageEl) stageEl.classList.toggle("is-playing", Boolean(autoplay));
    videoEl.poster = meta.poster;
    videoEl.innerHTML = `
      <source src="${esc(meta.src)}" type="video/mp4" />
      <track kind="subtitles" srclang="ja" label="日本語字幕" src="${esc(meta.vtt)}" ${captionsEnabled ? "default" : ""} />
    `;
    videoEl.load();
    applyTrackMode(videoEl);
    if (autoplay) {
      videoEl.controls = true;
      const p = videoEl.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  }

  /* ---------- Video Theater (#videos) ---------- */

  function getFilteredPlaylist() {
    const q = theaterQuery.trim().toLowerCase();
    return videos.filter((v) => {
      if (activeGroup !== "all" && v.group !== activeGroup) return false;
      if (q) {
        const hay = [v.code, v.title, v.summary, v.categoryLabel, ...(v.topics || [])]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderTheaterTabs() {
    const bar = document.getElementById("theater-cat-tabs");
    if (!bar) return;
    const counts = { all: videos.length };
    videos.forEach((v) => {
      counts[v.group] = (counts[v.group] || 0) + 1;
    });

    bar.innerHTML = GROUP_META.filter((g) => g.key === "all" || counts[g.key] > 0)
      .map(
        (g) => `
          <button
            type="button"
            class="filter-chip ${activeGroup === g.key ? "is-active" : ""}"
            role="tab"
            aria-selected="${activeGroup === g.key ? "true" : "false"}"
            data-theater-group="${g.key}"
          >
            ${esc(g.label)} (${counts[g.key] || 0})
          </button>
        `
      )
      .join("");
  }

  function renderTheaterPlaylist() {
    const listEl = document.getElementById("theater-playlist");
    const countEl = document.getElementById("theater-playlist-count");
    if (!listEl) return;

    const list = getFilteredPlaylist();
    if (countEl) {
      countEl.textContent = `${list.length} 本表示 / 全 ${videos.length} 本`;
    }

    if (!list.length) {
      listEl.innerHTML = `<div class="theater-empty">条件に一致する動画がありません。</div>`;
      return;
    }

    listEl.innerHTML = list
      .map((v) => {
        const isCurrent = v.id === currentTheaterId;
        return `
          <button
            type="button"
            class="playlist-item ${isCurrent ? "is-active" : ""}"
            data-playlist-video="${esc(v.id)}"
            aria-current="${isCurrent ? "true" : "false"}"
          >
            <div class="playlist-thumb-wrap">
              <img src="${esc(v.poster)}" alt="" loading="lazy" decoding="async" width="128" height="72" />
              <span class="playlist-dur mono">${formatDuration(v.duration)}</span>
            </div>
            <div class="playlist-info">
              <div class="playlist-meta-top">
                <span class="playlist-code mono">${esc(v.code || v.categoryLabel)}</span>
                <span class="playlist-cat">${esc(v.categoryLabel)}</span>
              </div>
              <div class="playlist-title">${esc(v.title)}</div>
            </div>
          </button>
        `;
      })
      .join("");
  }

  function selectTheaterVideo(videoId, autoplay) {
    const meta = byId[videoId] || videos[0];
    if (!meta) return;
    currentTheaterId = meta.id;

    const videoEl = document.getElementById("theater-video");
    const coverBtn = document.getElementById("theater-play-cover");
    const durBadge = document.getElementById("theater-duration");
    const outroPill = document.getElementById("theater-outro-pill");
    const endAdEl = document.getElementById("theater-end-ad");
    const tagEl = document.getElementById("theater-meta-tag");
    const codeEl = document.getElementById("theater-meta-code");
    const titleEl = document.getElementById("theater-meta-title");
    const descEl = document.getElementById("theater-meta-desc");
    const jumpCaseBtn = document.getElementById("theater-open-case-btn");

    if (outroPill) outroPill.hidden = true;
    if (endAdEl) endAdEl.hidden = true;
    if (coverBtn) coverBtn.hidden = Boolean(autoplay);
    if (durBadge) durBadge.textContent = formatDuration(meta.duration);
    if (tagEl) tagEl.textContent = meta.categoryLabel;
    if (codeEl) codeEl.textContent = meta.code || "";
    if (titleEl) titleEl.textContent = meta.title;
    if (descEl) descEl.textContent = meta.summary;

    if (jumpCaseBtn) {
      if (meta.caseId) {
        jumpCaseBtn.hidden = false;
        jumpCaseBtn.dataset.caseId = meta.caseId;
      } else {
        jumpCaseBtn.hidden = true;
        delete jumpCaseBtn.dataset.caseId;
      }
    }

    loadVideoIntoElement(videoEl, meta, Boolean(autoplay));
    renderTheaterPlaylist();

    // Ensure active item is gently visible inside playlist container
    const activeRow = document.querySelector("#theater-playlist .playlist-item.is-active");
    if (activeRow && autoplay) {
      activeRow.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  function stepTheater(delta) {
    const list = getFilteredPlaylist();
    const pool = list.length ? list : videos;
    if (!pool.length) return;
    const idx = pool.findIndex((v) => v.id === currentTheaterId);
    const nextIdx = idx < 0 ? 0 : (idx + delta + pool.length) % pool.length;
    selectTheaterVideo(pool[nextIdx].id, true);
  }

  /* ---------- Universal Video Lightbox Modal (#video-modal) ---------- */

  function openVideoModal(videoId, autoplay = true) {
    const meta = byId[videoId];
    const modal = document.getElementById("video-modal");
    if (!meta || !modal) return;

    currentModalId = meta.id;
    pauseAllVideos(null);

    const codeEl = document.getElementById("video-modal-code");
    const catEl = document.getElementById("video-modal-cat");
    const titleEl = document.getElementById("video-modal-title");
    const descEl = document.getElementById("video-modal-desc");
    const durEl = document.getElementById("video-modal-duration");
    const videoEl = document.getElementById("video-modal-player");
    const coverBtn = document.getElementById("video-modal-cover");
    const outroPill = document.getElementById("video-modal-outro-pill");
    const endAdEl = document.getElementById("video-modal-end-ad");
    const openCaseBtn = document.getElementById("video-modal-open-case");

    if (codeEl) codeEl.textContent = meta.code || "VIDEO";
    if (catEl) catEl.textContent = meta.categoryLabel;
    if (titleEl) titleEl.textContent = meta.title;
    if (descEl) descEl.textContent = meta.summary;
    if (durEl) durEl.textContent = formatDuration(meta.duration);
    if (outroPill) outroPill.hidden = true;
    if (endAdEl) endAdEl.hidden = true;
    if (coverBtn) coverBtn.hidden = Boolean(autoplay);

    if (openCaseBtn) {
      if (meta.caseId) {
        openCaseBtn.hidden = false;
        openCaseBtn.dataset.caseId = meta.caseId;
      } else {
        openCaseBtn.hidden = true;
        delete openCaseBtn.dataset.caseId;
      }
    }

    // Wire prev/next within same group (or full catalog)
    const sameGroup = videos.filter((v) => v.group === meta.group);
    const pool = sameGroup.length > 1 ? sameGroup : videos;
    const idx = pool.findIndex((v) => v.id === meta.id);
    const prevV = pool[(idx - 1 + pool.length) % pool.length];
    const nextV = pool[(idx + 1) % pool.length];

    const prevBtn = document.getElementById("video-modal-prev");
    const nextBtn = document.getElementById("video-modal-next");
    if (prevBtn) {
      prevBtn.dataset.targetVideo = prevV.id;
      prevBtn.textContent = `← ${prevV.title.length > 18 ? prevV.title.slice(0, 18) + "…" : prevV.title}`;
    }
    if (nextBtn) {
      nextBtn.dataset.targetVideo = nextV.id;
      nextBtn.textContent = `${nextV.title.length > 18 ? nextV.title.slice(0, 18) + "…" : nextV.title} →`;
    }

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    loadVideoIntoElement(videoEl, meta, autoplay);

    if (titleEl) titleEl.focus();
  }

  function closeVideoModal() {
    const modal = document.getElementById("video-modal");
    const videoEl = document.getElementById("video-modal-player");
    if (!modal || modal.hidden) return;
    if (videoEl) {
      try {
        videoEl.pause();
      } catch (_) {}
    }
    modal.hidden = true;
    currentModalId = null;

    // Restore body scroll only if case-modal is not currently open underneath
    const caseModal = document.getElementById("case-modal");
    if (!caseModal || caseModal.hidden) {
      document.body.style.overflow = "";
    }
  }

  /* ---------- Inline Dossier Video Block (inside Case Modal) ---------- */

  function buildInlineDossierVideoHtml(caseId) {
    const mainVid = caseVideoByCaseId[caseId];
    if (!mainVid) return "";
    return `
      <section class="dossier-block dossier-video-block" id="dossier-video-section">
        <h3 class="dossier-block-title">
          <span class="dossier-block-code">VIDEO</span>
          事件解説動画（音声・字幕付き / ${formatDuration(mainVid.duration)}）
        </h3>
        <div class="video-stage is-inline" id="dossier-video-stage">
          <video
            id="dossier-inline-video"
            playsinline
            preload="none"
            poster="${esc(mainVid.poster)}"
          >
            <source src="${esc(mainVid.src)}" type="video/mp4" />
            <track kind="subtitles" srclang="ja" label="日本語字幕" src="${esc(mainVid.vtt)}" ${captionsEnabled ? "default" : ""} />
          </video>
          <button type="button" class="video-play-cover" id="dossier-video-cover" aria-label="${esc(mainVid.title)} の解説動画を再生">
            <span class="video-play-circle">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7,5 20,12 7,19"></polygon></svg>
            </span>
            <span class="video-play-label">解説動画を再生（${formatDuration(mainVid.duration)}）</span>
          </button>
          <span class="video-duration-badge mono">${formatDuration(mainVid.duration)}</span>
          <a
            class="video-outro-pill ad-slot"
            id="dossier-outro-pill"
            href="https://hisator-notebook.com/"
            target="_blank"
            rel="sponsored noopener noreferrer"
            hidden
          >
            <img src="./assets/hisator-logo.webp" width="20" height="20" alt="" aria-hidden="true" />
            <span>PR：HisatorNotebook 公式サイト ↗</span>
          </a>
          <div class="video-end-ad" id="dossier-end-ad" hidden>
            <div class="video-end-ad-card ad-slot">
              <img class="video-end-ad-icon" src="./assets/hisator-logo.webp" width="56" height="56" alt="HisatorNotebook アイコン" decoding="async" />
              <div class="video-end-ad-copy">
                <span class="pr-tag">PR · 広告</span>
                <h4>HisatorNotebook</h4>
                <p>事件の時系列・相関図・調査メモをひとつのアプリで整理</p>
              </div>
              <a class="btn btn-brass video-end-ad-cta" href="https://hisator-notebook.com/" target="_blank" rel="sponsored noopener noreferrer">公式サイト ↗</a>
            </div>
            <div class="video-end-ad-actions">
              <button type="button" class="btn btn-secondary" id="dossier-video-replay">↻ もう一度見る</button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function buildClueVideoCalloutHtml(caseId) {
    const clueVid = clueVideoByCaseId[caseId];
    if (!clueVid) return "";
    return `
      <div class="clue-video-card">
        <div class="clue-video-thumb">
          <img src="${esc(clueVid.poster)}" alt="" loading="lazy" decoding="async" width="160" height="90" />
          <span class="playlist-dur mono">${formatDuration(clueVid.duration)}</span>
        </div>
        <div class="clue-video-info">
          <span class="dossier-block-code mono">EXHIBIT VIDEO // 遺留品・証拠 深掘り動画</span>
          <h4>${esc(clueVid.title)}</h4>
          <p>${esc(clueVid.summary)}</p>
        </div>
        <button type="button" class="btn btn-primary clue-video-btn" data-play-video="${esc(clueVid.id)}">
          ▶ 動画を再生
        </button>
      </div>
    `;
  }

  function wireInlineDossierVideo(caseId) {
    const mainVid = caseVideoByCaseId[caseId];
    if (!mainVid) return;
    bindPlayerUX({
      videoEl: document.getElementById("dossier-inline-video"),
      coverBtn: document.getElementById("dossier-video-cover"),
      outroPill: document.getElementById("dossier-outro-pill"),
      endAdEl: document.getElementById("dossier-end-ad"),
      replayBtn: document.getElementById("dossier-video-replay"),
      getVideoMeta: () => mainVid
    });
  }

  function getCaseVideoCount(caseId) {
    let n = 0;
    if (caseVideoByCaseId[caseId]) n += 1;
    if (clueVideoByCaseId[caseId]) n += 1;
    return n;
  }

  /* ---------- Init & Global Wiring ---------- */

  function init(onOpenCase) {
    videos = Array.isArray(window.CASE_ARCHIVE_VIDEOS) ? window.CASE_ARCHIVE_VIDEOS : [];
    onOpenCaseCb = typeof onOpenCase === "function" ? onOpenCase : null;
    byId = {};
    caseVideoByCaseId = {};
    clueVideoByCaseId = {};

    videos.forEach((v) => {
      byId[v.id] = v;
      if (v.section === "case" && v.caseId) {
        caseVideoByCaseId[v.caseId] = v;
      } else if (v.section === "clue" && v.caseId) {
        clueVideoByCaseId[v.caseId] = v;
      }
    });

    // Update dynamic total counts in DOM
    document.querySelectorAll("[data-video-total-count]").forEach((el) => {
      el.textContent = String(videos.length);
    });

    // Render Theater
    renderTheaterTabs();
    if (videos.length) {
      selectTheaterVideo(videos[0].id, false);
    }

    // Theater category tabs
    const tabsBar = document.getElementById("theater-cat-tabs");
    if (tabsBar) {
      tabsBar.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-theater-group]");
        if (!btn) return;
        activeGroup = btn.getAttribute("data-theater-group");
        renderTheaterTabs();
        const filtered = getFilteredPlaylist();
        if (filtered.length && !filtered.some((v) => v.id === currentTheaterId)) {
          selectTheaterVideo(filtered[0].id, false);
        } else {
          renderTheaterPlaylist();
        }
      });
    }

    // Theater playlist click
    const playlistEl = document.getElementById("theater-playlist");
    if (playlistEl) {
      playlistEl.addEventListener("click", (e) => {
        const row = e.target.closest("[data-playlist-video]");
        if (!row) return;
        selectTheaterVideo(row.getAttribute("data-playlist-video"), true);
      });
    }

    // Theater search
    const searchEl = document.getElementById("theater-search-input");
    if (searchEl) {
      searchEl.addEventListener("input", () => {
        theaterQuery = searchEl.value;
        renderTheaterPlaylist();
      });
    }

    // Theater prev/next/subtitle/open-case
    const prevBtn = document.getElementById("theater-prev-btn");
    const nextBtn = document.getElementById("theater-next-btn");
    const endNextBtn = document.getElementById("theater-end-next-btn");
    const ccBtn = document.getElementById("theater-cc-btn");
    const openCaseBtn = document.getElementById("theater-open-case-btn");

    if (prevBtn) prevBtn.addEventListener("click", () => stepTheater(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => stepTheater(1));
    if (endNextBtn) endNextBtn.addEventListener("click", () => stepTheater(1));
    if (ccBtn) {
      ccBtn.addEventListener("click", () => {
        captionsEnabled = !captionsEnabled;
        ccBtn.setAttribute("aria-pressed", String(captionsEnabled));
        ccBtn.textContent = captionsEnabled ? "WebVTT字幕：ON" : "WebVTT字幕：OFF";
        document.querySelectorAll("video").forEach(applyTrackMode);
      });
    }
    if (openCaseBtn) {
      openCaseBtn.addEventListener("click", () => {
        const cid = openCaseBtn.dataset.caseId;
        if (cid && onOpenCaseCb) {
          pauseAllVideos(null);
          onOpenCaseCb(cid);
        }
      });
    }

    bindPlayerUX({
      videoEl: document.getElementById("theater-video"),
      coverBtn: document.getElementById("theater-play-cover"),
      outroPill: document.getElementById("theater-outro-pill"),
      endAdEl: document.getElementById("theater-end-ad"),
      replayBtn: document.getElementById("theater-replay-btn"),
      getVideoMeta: () => byId[currentTheaterId]
    });

    // Video Lightbox Modal controls
    bindPlayerUX({
      videoEl: document.getElementById("video-modal-player"),
      coverBtn: document.getElementById("video-modal-cover"),
      outroPill: document.getElementById("video-modal-outro-pill"),
      endAdEl: document.getElementById("video-modal-end-ad"),
      replayBtn: document.getElementById("video-modal-replay"),
      getVideoMeta: () => byId[currentModalId]
    });

    const vModal = document.getElementById("video-modal");
    const vCloseBtn = document.getElementById("video-modal-close");
    const vPrevBtn = document.getElementById("video-modal-prev");
    const vNextBtn = document.getElementById("video-modal-next");
    const vEndNextBtn = document.getElementById("video-modal-end-next");
    const vOpenCaseBtn = document.getElementById("video-modal-open-case");

    if (vCloseBtn) vCloseBtn.addEventListener("click", closeVideoModal);
    if (vModal) {
      vModal.addEventListener("click", (e) => {
        if (e.target === vModal) closeVideoModal();
      });
    }
    if (vPrevBtn) {
      vPrevBtn.addEventListener("click", () => {
        if (vPrevBtn.dataset.targetVideo) openVideoModal(vPrevBtn.dataset.targetVideo, true);
      });
    }
    if (vNextBtn) {
      vNextBtn.addEventListener("click", () => {
        if (vNextBtn.dataset.targetVideo) openVideoModal(vNextBtn.dataset.targetVideo, true);
      });
    }
    if (vEndNextBtn) {
      vEndNextBtn.addEventListener("click", () => {
        if (vNextBtn && vNextBtn.dataset.targetVideo) openVideoModal(vNextBtn.dataset.targetVideo, true);
      });
    }
    if (vOpenCaseBtn) {
      vOpenCaseBtn.addEventListener("click", () => {
        const cid = vOpenCaseBtn.dataset.caseId;
        closeVideoModal();
        if (cid && onOpenCaseCb) onOpenCaseCb(cid);
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && vModal && !vModal.hidden) {
        e.stopImmediatePropagation();
        closeVideoModal();
      }
    });

    // Global delegated click handler for any [data-play-video] trigger across the site
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest("[data-play-video]");
      if (!trigger) return;
      e.preventDefault();
      e.stopPropagation();
      const vidId = trigger.getAttribute("data-play-video");
      if (vidId && byId[vidId]) {
        openVideoModal(vidId, true);
      }
    });
  }

  return {
    init,
    openVideoModal,
    closeVideoModal,
    pauseAllVideos,
    buildInlineDossierVideoHtml,
    buildClueVideoCalloutHtml,
    wireInlineDossierVideo,
    getCaseVideoCount,
    getById: (id) => byId[id] || null,
    getCaseVideo: (caseId) => caseVideoByCaseId[caseId] || null,
    getClueVideo: (caseId) => clueVideoByCaseId[caseId] || null,
    formatDuration
  };
})();
