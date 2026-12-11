/* ==========================================================================
   インタラクティブ発生マップ（純粋 SVG：日本地図＋東京拡大枠 / 世界地図）
   - 過密エリア（東京・関西・米国西海岸）は引き出し線（コールアウト）付きで
     ラベル重なり・枠外見切れを完全に防止
   ========================================================================== */
window.CaseArchiveMap = (function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // Main Japan projection: lng [128.5 .. 146.5] -> x [45 .. 460], lat [30.5 .. 45.8] -> y [420 .. 28]
  function projectJapanMain(lat, lng) {
    const x = 45 + ((lng - 128.5) / 18.0) * 415;
    const y = 420 - ((lat - 30.5) / 15.3) * 392;
    return { x, y };
  }

  // Tokyo dedicated zoom inset box: x [438 .. 666], y [204 .. 444]
  // Plot area inside inset: x [454 .. 650], y [244 .. 430]
  // Covers Tokyo only: lng [139.24 .. 139.96], lat [35.56 .. 35.84]
  function projectTokyoInset(lat, lng) {
    const x = 454 + ((lng - 139.24) / 0.72) * 196;
    const y = 424 - ((lat - 35.56) / 0.28) * 172;
    return { x, y };
  }

  function isInTokyoInset(c) {
    return (
      c.region === "japan" &&
      c.lat >= 35.56 &&
      c.lat <= 35.84 &&
      c.lng >= 139.24 &&
      c.lng <= 139.96
    );
  }

  // Equirectangular projection for World Map (viewBox 0 0 680 380)
  // lng [-160 .. 170], lat [-45 .. 75]
  function projectWorld(lat, lng) {
    const x = 22 + ((lng + 160) / 330) * 636;
    const y = 345 - ((lat + 45) / 120) * 315;
    return { x, y };
  }

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
    }
    return el;
  }

  function statusColor(status) {
    if (status === "active") return "var(--accent)";
    if (status === "expired") return "var(--slate-status)";
    return "var(--navy)";
  }

  function buildJapanBase(svg) {
    // Graticule lines
    [130, 135, 140, 145].forEach((lng) => {
      const p1 = projectJapanMain(31, lng);
      const p2 = projectJapanMain(45.5, lng);
      svg.appendChild(createSvgEl("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: "map-graticule" }));
    });
    [33, 36, 39, 42, 45].forEach((lat) => {
      const p1 = projectJapanMain(lat, 129);
      const p2 = projectJapanMain(lat, 146);
      svg.appendChild(createSvgEl("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: "map-graticule" }));
    });

    // Stylized archipelago shapes projected from approximate real lat/lng coordinates
    const polygons = [
      // Hokkaido
      [
        [45.5, 141.9], [44.4, 143.5], [43.3, 145.6], [42.0, 143.2],
        [42.6, 141.7], [42.3, 140.9], [41.5, 140.1], [42.8, 139.9],
        [43.3, 141.3], [44.8, 141.7]
      ],
      // Honshu
      [
        [41.4, 141.1], [40.5, 141.7], [39.6, 142.0], [38.3, 141.4],
        [37.0, 140.9], [35.7, 140.8], [34.9, 139.9], [35.3, 139.4],
        [34.6, 138.9], [34.7, 137.4], [33.5, 135.8], [34.4, 135.2],
        [34.7, 134.1], [34.3, 132.4], [33.9, 130.9], [34.9, 132.0],
        [35.5, 133.5], [35.6, 135.3], [36.9, 136.7], [37.9, 139.0],
        [39.8, 139.9], [41.2, 140.4]
      ],
      // Shikoku
      [
        [34.3, 134.5], [33.3, 134.2], [32.7, 133.0], [33.4, 132.2],
        [34.1, 132.8], [34.3, 133.8]
      ],
      // Kyushu
      [
        [33.9, 130.9], [33.2, 131.8], [31.3, 131.1], [31.2, 130.5],
        [32.4, 130.1], [33.3, 129.6], [33.7, 130.2]
      ]
    ];

    polygons.forEach((coords) => {
      const pts = coords
        .map(([lat, lng]) => {
          const p = projectJapanMain(lat, lng);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(" ");
      svg.appendChild(createSvgEl("polygon", { points: pts, class: "map-land" }));
    });

    // Highlight box around Tokyo on main map + leader line to Tokyo zoom inset
    const tTL = projectJapanMain(35.92, 139.12);
    const tBR = projectJapanMain(35.48, 140.02);
    svg.appendChild(
      createSvgEl("rect", {
        x: tTL.x,
        y: tTL.y,
        width: tBR.x - tTL.x,
        height: tBR.y - tTL.y,
        fill: "var(--accent-soft)",
        stroke: "var(--accent)",
        "stroke-width": 1.2,
        "stroke-dasharray": "3 2"
      })
    );
    svg.appendChild(
      createSvgEl("line", {
        x1: tBR.x,
        y1: (tTL.y + tBR.y) / 2,
        x2: 438,
        y2: 268,
        stroke: "var(--accent)",
        "stroke-width": 1,
        "stroke-dasharray": "3 3"
      })
    );

    // Tokyo Zoom Inset Panel
    svg.appendChild(
      createSvgEl("rect", {
        x: 438,
        y: 204,
        width: 228,
        height: 240,
        fill: "var(--bg-elevated)",
        stroke: "var(--border-strong)",
        "stroke-width": 1.2
      })
    );

    svg.appendChild(
      createSvgEl("rect", {
        x: 438,
        y: 204,
        width: 228,
        height: 25,
        fill: "var(--bg-muted)",
        stroke: "var(--border-strong)",
        "stroke-width": 1
      })
    );

    const insetTitle = createSvgEl("text", {
      x: 448,
      y: 220,
      "font-size": 10.5,
      "font-weight": 700,
      fill: "var(--ink)",
      "font-family": "var(--font-sans)"
    });
    insetTitle.textContent = "東京都エリア拡大図（7件）";
    svg.appendChild(insetTitle);

    // Subtle Tokyo Bay outline inside inset
    const tokyoBayCoords = [
      [35.56, 139.74], [35.62, 139.78], [35.66, 139.85], [35.64, 139.96], [35.56, 139.96]
    ];
    const bayPts = tokyoBayCoords
      .map(([lat, lng]) => {
        const p = projectTokyoInset(lat, lng);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(" ");
    svg.appendChild(
      createSvgEl("polygon", {
        points: bayPts,
        fill: "var(--map-water)",
        stroke: "var(--map-stroke)",
        "stroke-width": 0.9
      })
    );

    const bayLabel = createSvgEl("text", {
      x: 604,
      y: 432,
      "font-size": 9,
      fill: "var(--ink-faint)",
      "font-family": "var(--font-mono)"
    });
    bayLabel.textContent = "TOKYO BAY";
    svg.appendChild(bayLabel);

    const titleLabel = createSvgEl("text", {
      x: 18,
      y: 26,
      "font-size": 11,
      "font-weight": 600,
      fill: "var(--ink-muted)",
      "font-family": "var(--font-mono)"
    });
    titleLabel.textContent = "JAPAN ARCHIVE MAP // 14 CASES";
    svg.appendChild(titleLabel);
  }

  function buildWorldBase(svg) {
    [-120, -60, 0, 60, 120].forEach((lng) => {
      const p1 = projectWorld(-45, lng);
      const p2 = projectWorld(75, lng);
      svg.appendChild(createSvgEl("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: "map-graticule" }));
    });
    [-30, 0, 30, 60].forEach((lat) => {
      const p1 = projectWorld(lat, -160);
      const p2 = projectWorld(lat, 170);
      svg.appendChild(createSvgEl("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: "map-graticule" }));
    });

    const continents = [
      // North America
      [
        [70, -155], [69, -110], [60, -90], [52, -58], [44, -64], [38, -75],
        [25, -80], [29, -95], [19, -96], [15, -88], [18, -104], [32, -117],
        [49, -125], [60, -152]
      ],
      // South America
      [
        [10, -76], [8, -58], [-6, -35], [-22, -41], [-38, -57],
        [-54, -69], [-40, -73], [-16, -75], [-2, -80]
      ],
      // Europe
      [
        [36, -9], [43, -9], [48, -4], [51, 2], [54, 9], [59, 5],
        [69, 18], [70, 32], [60, 42], [47, 40], [41, 28], [40, 18],
        [44, 12], [43, 3], [36, -5]
      ],
      // UK
      [[50, -5], [52, 2], [58, -2], [57, -6], [53, -4]],
      // Africa
      [
        [35, -6], [36, 11], [31, 32], [12, 44], [2, 41], [-18, 36],
        [-34, 20], [-20, 12], [4, 9], [6, -10], [20, -17]
      ],
      // Asia & Russia
      [
        [70, 33], [73, 85], [70, 145], [62, 165], [50, 142], [35, 129],
        [22, 114], [10, 105], [22, 88], [8, 77], [24, 66], [26, 51],
        [36, 36], [42, 42], [52, 42]
      ],
      // Japan silhouette
      [[44, 142], [40, 141], [35, 139], [33, 131], [36, 136], [41, 140]],
      // Australia
      [[-12, 131], [-18, 146], [-37, 150], [-36, 136], [-33, 115], [-21, 114]]
    ];

    continents.forEach((coords) => {
      const pts = coords
        .map(([lat, lng]) => {
          const p = projectWorld(lat, lng);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        })
        .join(" ");
      svg.appendChild(createSvgEl("polygon", { points: pts, class: "map-land" }));
    });

    const titleLabel = createSvgEl("text", {
      x: 18,
      y: 22,
      "font-size": 11,
      "font-weight": 600,
      fill: "var(--ink-muted)",
      "font-family": "var(--font-mono)"
    });
    titleLabel.textContent = "WORLD ARCHIVE MAP // 10 CASES";
    svg.appendChild(titleLabel);
  }

  // Carefully placed, collision-free label positions (with optional callout leader lines)
  const TOKYO_INSET_LABELS = {
    "hachioji-super": { lx: 454, ly: 392, anchor: "start", short: "八王子", leader: true },
    sanokuen: { lx: 454, ly: 318, anchor: "start", short: "三億円(府中)", leader: true },
    inokashira: { lx: 500, ly: 288, anchor: "start", short: "井の頭", leader: true },
    setagaya: { lx: 540, ly: 412, anchor: "middle", short: "世田谷", leader: true },
    kunimatsu: { lx: 656, ly: 360, anchor: "end", short: "長官狙撃", leader: true },
    shimoyama: { lx: 576, ly: 256, anchor: "middle", short: "下山(足立)", leader: true },
    shibamata: { lx: 658, ly: 284, anchor: "end", short: "柴又", leader: true }
  };

  const JAPAN_MAIN_LABELS = {
    muroran: { lx: 346, ly: 120, anchor: "start", short: "室蘭", leader: false },
    "gunma-family": { lx: 274, ly: 248, anchor: "end", short: "旧群馬町", leader: true },
    "kyoto-seika": { lx: 232, ly: 282, anchor: "start", short: "京都精華大", leader: true },
    "glico-morinaga": { lx: 192, ly: 268, anchor: "end", short: "グリコ・森永", leader: true },
    sekihotai: { lx: 184, ly: 356, anchor: "end", short: "阪神支局", leader: true },
    kumatori: { lx: 224, ly: 374, anchor: "start", short: "熊取町", leader: true },
    paraquat: { lx: 136, ly: 300, anchor: "end", short: "パラコート(福山等)", leader: true }
  };

  const WORLD_LABELS = {
    "db-cooper": { lx: 96, ly: 94, anchor: "start", short: "D.B.クーパー", leader: true },
    zodiac: { lx: 82, ly: 126, anchor: "end", short: "ゾディアック", leader: true },
    "black-dahlia": { lx: 108, ly: 162, anchor: "start", short: "ブラック・ダリア", leader: true },
    jonbenet: { lx: 140, ly: 130, anchor: "start", short: "ジョンベネ", leader: true },
    "gardner-museum": { lx: 204, ly: 118, anchor: "start", short: "ガードナー美術館", leader: false },
    "mary-celeste": { lx: 294, ly: 152, anchor: "end", short: "メアリー・セレスト号", leader: true },
    "jack-the-ripper": { lx: 320, ly: 96, anchor: "end", short: "切り裂きジャック", leader: true },
    "isdal-woman": { lx: 352, ly: 66, anchor: "start", short: "イスダルの女", leader: true },
    hinterkaifeck: { lx: 364, ly: 114, anchor: "start", short: "ヒンターカイフェック", leader: true },
    "dyatlov-pass": { lx: 456, ly: 68, anchor: "start", short: "ディアトロフ峠", leader: false }
  };

  function init(allCases, onOpenCase) {
    const svgWrap = document.getElementById("map-svg-wrap");
    const inspector = document.getElementById("map-inspector");
    const tabBtns = document.querySelectorAll("[data-map-mode]");
    if (!svgWrap || !inspector) return;

    let currentMode = "japan";
    let selectedId = allCases[0] ? allCases[0].id : null;

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function renderInspector(item, listForMode) {
      if (!item) return;
      const statusClass =
        item.status === "active"
          ? "is-active"
          : item.status === "expired"
            ? "is-expired"
            : "is-historical";

      const pillsHtml = listForMode
        .map(
          (c) =>
            `<button type="button" class="map-quick-pill ${c.id === item.id ? "is-selected" : ""}" data-select-map-case="${c.id}">${escapeHtml(
              c.title.replace("事件", "")
            )}</button>`
        )
        .join("");

      inspector.innerHTML = `
        <div class="map-inspector-kicker">${escapeHtml(item.code)} · ${escapeHtml(item.country)}</div>
        <div>
          <span class="status-stamp ${statusClass}">${escapeHtml(item.statusLabel)}</span>
        </div>
        <h3 class="map-inspector-title">${escapeHtml(item.title)}</h3>
        <div class="map-inspector-meta">
          <span><strong>発生時期：</strong>${escapeHtml(item.dateDisplay)}</span>
          <span><strong>発生場所：</strong>${escapeHtml(item.location)}</span>
          <span><strong>種別：</strong>${escapeHtml(item.categoryLabel)}</span>
        </div>
        <p class="map-inspector-summary">${escapeHtml(item.summary)}</p>
        <div class="map-inspector-actions">
          <button type="button" class="btn btn-primary" id="map-open-dossier-btn">
            詳細ファイルを開く →
          </button>
          <button type="button" class="btn btn-secondary" data-play-video="case-${escapeHtml(item.id)}">
            ▶ 解説動画
          </button>
        </div>
        <div class="map-quick-list">
          <p class="map-quick-list-title">マップ上の事件を切り替え（${listForMode.length}件）</p>
          <div class="map-quick-pills">${pillsHtml}</div>
        </div>
      `;

      const openBtn = document.getElementById("map-open-dossier-btn");
      if (openBtn) {
        openBtn.addEventListener("click", () => onOpenCase(item.id));
      }

      inspector.querySelectorAll("[data-select-map-case]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectedId = btn.getAttribute("data-select-map-case");
          render();
        });
      });
    }

    function render() {
      const list =
        currentMode === "japan"
          ? allCases.filter((c) => c.region === "japan")
          : allCases.filter((c) => c.region === "world");

      if (!list.some((c) => c.id === selectedId) && list.length) {
        selectedId = list[0].id;
      }

      const svg = createSvgEl("svg", {
        viewBox: currentMode === "japan" ? "0 0 680 460" : "0 0 680 380",
        class: "map-svg",
        role: "img",
        "aria-label": currentMode === "japan" ? "日本の未解決事件発生マップ" : "世界の未解決事件発生マップ"
      });

      if (currentMode === "japan") {
        buildJapanBase(svg);
      } else {
        buildWorldBase(svg);
      }

      // Layer 1: Leader lines (under pins & text)
      const leaderLayer = createSvgEl("g", { class: "map-leader-layer" });
      const pinLayer = createSvgEl("g", { class: "map-pin-layer" });
      const labelLayer = createSvgEl("g", { class: "map-label-layer" });
      svg.appendChild(leaderLayer);
      svg.appendChild(pinLayer);
      svg.appendChild(labelLayer);

      list.forEach((c) => {
        const isSelected = c.id === selectedId;
        let pt;
        let cfg;

        if (currentMode === "japan") {
          if (isInTokyoInset(c)) {
            pt = projectTokyoInset(c.lat, c.lng);
            cfg = TOKYO_INSET_LABELS[c.id] || { lx: pt.x + 8, ly: pt.y + 4, anchor: "start", short: c.title };
          } else {
            pt = projectJapanMain(c.lat, c.lng);
            if (c.id === "sekihotai") pt.y += 6;
            cfg = JAPAN_MAIN_LABELS[c.id] || { lx: pt.x + 8, ly: pt.y + 4, anchor: "start", short: c.title };
          }
        } else {
          pt = projectWorld(c.lat, c.lng);
          cfg = WORLD_LABELS[c.id] || { lx: pt.x + 8, ly: pt.y + 4, anchor: "start", short: c.title };
        }

        const color = statusColor(c.status);

        if (cfg.leader) {
          const lineEndY = cfg.ly - 3;
          const lineEndX =
            cfg.anchor === "end" ? cfg.lx + 2 : cfg.anchor === "start" ? cfg.lx - 2 : cfg.lx;
          leaderLayer.appendChild(
            createSvgEl("line", {
              x1: pt.x.toFixed(1),
              y1: pt.y.toFixed(1),
              x2: lineEndX.toFixed(1),
              y2: lineEndY.toFixed(1),
              stroke: isSelected ? color : "var(--ink-faint)",
              "stroke-width": isSelected ? 1.2 : 0.8,
              "stroke-dasharray": isSelected ? "none" : "2 2"
            })
          );
        }

        const g = createSvgEl("g", {
          class: `map-pin ${isSelected ? "is-selected" : ""}`,
          tabindex: "0",
          role: "button",
          "aria-label": `${c.title}（${c.location}）を選択`
        });

        g.appendChild(
          createSvgEl("circle", {
            cx: pt.x.toFixed(1),
            cy: pt.y.toFixed(1),
            r: isSelected ? 10.5 : 7.5,
            class: "map-pin-ring",
            stroke: color
          })
        );

        g.appendChild(
          createSvgEl("circle", {
            cx: pt.x.toFixed(1),
            cy: pt.y.toFixed(1),
            r: isSelected ? 5.8 : 4.6,
            fill: color,
            stroke: "var(--bg-elevated)",
            "stroke-width": 1.6
          })
        );

        const label = createSvgEl("text", {
          x: cfg.lx.toFixed(1),
          y: cfg.ly.toFixed(1),
          "text-anchor": cfg.anchor,
          class: "map-pin-label",
          style: isSelected ? "font-weight:700;" : ""
        });
        label.textContent = cfg.short;

        const selectHandler = () => {
          selectedId = c.id;
          render();
        };

        g.addEventListener("click", selectHandler);
        g.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            selectHandler();
          }
        });

        label.style.cursor = "pointer";
        label.style.pointerEvents = "auto";
        label.addEventListener("click", selectHandler);

        pinLayer.appendChild(g);
        labelLayer.appendChild(label);
      });

      svgWrap.innerHTML = "";
      svgWrap.appendChild(svg);

      const selectedCase = list.find((c) => c.id === selectedId) || list[0];
      renderInspector(selectedCase, list);
    }

    tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        currentMode = btn.getAttribute("data-map-mode");
        tabBtns.forEach((b) => {
          const active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-selected", String(active));
        });
        render();
      });
    });

    render();
  }

  return { init };
})();
