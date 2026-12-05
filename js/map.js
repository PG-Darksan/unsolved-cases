/* ==========================================================================
   インタラクティブ発生マップ（純粋 SVG：日本地図＋関東拡大枠 / 世界地図）
   ========================================================================== */
window.CaseArchiveMap = (function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // Simplified, clean editorial outlines for Japan (viewBox 0 0 680 460)
  // Main Japan projection: lng [128.5 .. 146.5] -> x [45 .. 460], lat [30.5 .. 45.8] -> y [420 .. 28]
  function projectJapanMain(lat, lng) {
    const x = 45 + ((lng - 128.5) / 18.0) * 415;
    const y = 420 - ((lat - 30.5) / 15.3) * 392;
    return { x, y };
  }

  // Kanto / Tokyo zoom inset box: x [458 .. 662], y [236 .. 438]
  // Covers lng [138.8 .. 140.1], lat [35.48 .. 36.52]
  function projectKantoInset(lat, lng) {
    const x = 468 + ((lng - 138.8) / 1.3) * 184;
    const y = 428 - ((lat - 35.48) / 1.04) * 172;
    return { x, y };
  }

  function isInKantoInset(c) {
    return c.region === "japan" && c.lat >= 35.48 && c.lat <= 36.52 && c.lng >= 138.8 && c.lng <= 140.1;
  }

  // Equirectangular projection for World Map (viewBox 0 0 680 380)
  // lng [-150 .. 170], lat [-45 .. 75]
  function projectWorld(lat, lng) {
    const x = 22 + ((lng + 150) / 320) * 636;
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
    // Subtle graticule lines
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

    // Highlight box around Kanto on main map + leader line to zoom inset
    const kTL = projectJapanMain(36.55, 138.75);
    const kBR = projectJapanMain(35.42, 140.15);
    svg.appendChild(
      createSvgEl("rect", {
        x: kTL.x,
        y: kTL.y,
        width: kBR.x - kTL.x,
        height: kBR.y - kTL.y,
        fill: "var(--accent-soft)",
        stroke: "var(--accent)",
        "stroke-width": 1.2,
        "stroke-dasharray": "3 2"
      })
    );
    svg.appendChild(
      createSvgEl("line", {
        x1: kBR.x,
        y1: (kTL.y + kBR.y) / 2,
        x2: 458,
        y2: 270,
        stroke: "var(--accent)",
        "stroke-width": 1,
        "stroke-dasharray": "3 3"
      })
    );

    // Kanto Inset Panel
    svg.appendChild(
      createSvgEl("rect", {
        x: 458,
        y: 220,
        width: 206,
        height: 222,
        fill: "var(--bg-elevated)",
        stroke: "var(--border-strong)",
        "stroke-width": 1.2
      })
    );

    // Inset header band
    svg.appendChild(
      createSvgEl("rect", {
        x: 458,
        y: 220,
        width: 206,
        height: 24,
        fill: "var(--bg-muted)",
        stroke: "var(--border-strong)",
        "stroke-width": 1
      })
    );

    const insetTitle = createSvgEl("text", {
      x: 468,
      y: 236,
      "font-size": 10.5,
      "font-weight": 700,
      fill: "var(--ink)",
      "font-family": "var(--font-sans)"
    });
    insetTitle.textContent = "関東・東京エリア拡大図（8件）";
    svg.appendChild(insetTitle);

    // Subtle Tokyo Bay / coastline sketch inside inset
    const tokyoBayCoords = [
      [35.48, 139.65], [35.58, 139.78], [35.67, 139.88], [35.66, 139.98],
      [35.56, 140.06], [35.48, 140.02]
    ];
    const bayPts = tokyoBayCoords
      .map(([lat, lng]) => {
        const p = projectKantoInset(lat, lng);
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

    // Subtle city watermark inside inset
    const tokyoText = createSvgEl("text", {
      x: 590,
      y: 416,
      "font-size": 9.5,
      fill: "var(--ink-faint)",
      "font-family": "var(--font-mono)"
    });
    tokyoText.textContent = "TOKYO BAY";
    svg.appendChild(tokyoText);

    // Map title watermark
    const titleLabel = createSvgEl("text", {
      x: 20,
      y: 28,
      "font-size": 11,
      "font-weight": 600,
      fill: "var(--ink-muted)",
      "font-family": "var(--font-mono)"
    });
    titleLabel.textContent = "JAPAN ARCHIVE MAP // 14 CASES";
    svg.appendChild(titleLabel);
  }

  function buildWorldBase(svg) {
    // Graticule
    [-120, -60, 0, 60, 120].forEach((lng) => {
      const p1 = projectWorld(-45, lng);
      const p2 = projectWorld(75, lng);
      svg.appendChild(createSvgEl("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: "map-graticule" }));
    });
    [-30, 0, 30, 60].forEach((lat) => {
      const p1 = projectWorld(lat, -150);
      const p2 = projectWorld(lat, 170);
      svg.appendChild(createSvgEl("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: "map-graticule" }));
    });

    const continents = [
      // North America
      [
        [70, -148], [69, -110], [60, -90], [52, -58], [44, -64], [38, -75],
        [25, -80], [29, -95], [19, -96], [15, -88], [18, -104], [32, -117],
        [49, -125], [60, -148]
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
      // Japan silhouette on world map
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
    titleLabel.textContent = "WORLD ARCHIVE MAP // 24 CASES";
    svg.appendChild(titleLabel);
  }

  // Small label offset adjustments so Tokyo/Kanto pins never overlap text
  const KANTO_OFFSETS = {
    setagaya: { dx: -8, dy: 14, anchor: "end", short: "世田谷" },
    sanokuen: { dx: -9, dy: 3, anchor: "end", short: "三億円(府中)" },
    "hachioji-super": { dx: -8, dy: -6, anchor: "end", short: "八王子" },
    shibamata: { dx: 9, dy: -4, anchor: "start", short: "柴又" },
    kunimatsu: { dx: 9, dy: 6, anchor: "start", short: "長官狙撃" },
    inokashira: { dx: -9, dy: 12, anchor: "end", short: "井の頭" },
    shimoyama: { dx: 9, dy: -11, anchor: "start", short: "下山(足立)" },
    "gunma-family": { dx: 9, dy: 4, anchor: "start", short: "旧群馬町" }
  };

  const JAPAN_MAIN_OFFSETS = {
    muroran: { dx: 9, dy: 4, anchor: "start", short: "室蘭" },
    "kyoto-seika": { dx: 9, dy: -6, anchor: "start", short: "京都精華大" },
    "glico-morinaga": { dx: -9, dy: -4, anchor: "end", short: "グリコ・森永" },
    sekihotai: { dx: -9, dy: 10, anchor: "end", short: "阪神支局" },
    kumatori: { dx: 9, dy: 11, anchor: "start", short: "熊取町" },
    paraquat: { dx: -9, dy: -4, anchor: "end", short: "パラコート(福山等)" }
  };

  const WORLD_SHORT_NAMES = {
    "jack-the-ripper": "切り裂きジャック",
    zodiac: "ゾディアック",
    "db-cooper": "D.B.クーパー",
    "gardner-museum": "ガードナー美術館",
    "black-dahlia": "ブラック・ダリア",
    "dyatlov-pass": "ディアトロフ峠",
    hinterkaifeck: "ヒンターカイフェック",
    "isdal-woman": "イスダルの女",
    "mary-celeste": "メアリー・セレスト号",
    jonbenet: "ジョンベネ"
  };

  function init(allCases, onOpenCase) {
    const svgWrap = document.getElementById("map-svg-wrap");
    const inspector = document.getElementById("map-inspector");
    const tabBtns = document.querySelectorAll("[data-map-mode]");
    if (!svgWrap || !inspector) return;

    let currentMode = "japan";
    let selectedId = allCases[0] ? allCases[0].id : null;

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
        <div>
          <button type="button" class="btn btn-primary" id="map-open-dossier-btn">
            この事件の詳細ファイルを開く →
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

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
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

      // Plot pins
      list.forEach((c) => {
        const isSelected = c.id === selectedId;
        let pt;
        let offset = { dx: 8, dy: 4, anchor: "start", short: c.title };

        if (currentMode === "japan") {
          if (isInKantoInset(c)) {
            pt = projectKantoInset(c.lat, c.lng);
            // Slight micro-nudge for very close Tokyo wards
            if (c.id === "kunimatsu") {
              pt.x -= 4;
              pt.y += 5;
            }
            if (c.id === "shimoyama") {
              pt.x += 2;
              pt.y -= 5;
            }
            if (c.id === "setagaya") {
              pt.y += 5;
            }
            if (KANTO_OFFSETS[c.id]) offset = KANTO_OFFSETS[c.id];
          } else {
            pt = projectJapanMain(c.lat, c.lng);
            if (c.id === "sekihotai") pt.y += 7;
            if (JAPAN_MAIN_OFFSETS[c.id]) offset = JAPAN_MAIN_OFFSETS[c.id];
          }
        } else {
          pt = projectWorld(c.lat, c.lng);
          const short = WORLD_SHORT_NAMES[c.id] || c.title;
          offset = { dx: 9, dy: 3, anchor: "start", short };
          if (c.id === "black-dahlia") offset = { dx: -9, dy: 11, anchor: "end", short };
          if (c.id === "zodiac") offset = { dx: -9, dy: -2, anchor: "end", short };
          if (c.id === "db-cooper") offset = { dx: -9, dy: -4, anchor: "end", short };
          if (c.id === "jonbenet") offset = { dx: 8, dy: 11, anchor: "start", short };
          if (c.id === "jack-the-ripper") offset = { dx: -9, dy: -4, anchor: "end", short };
          if (c.id === "isdal-woman") offset = { dx: 9, dy: -6, anchor: "start", short };
          if (c.id === "hinterkaifeck") offset = { dx: 9, dy: 11, anchor: "start", short };
          if (c.id === "mary-celeste") offset = { dx: -9, dy: 12, anchor: "end", short };
        }

        const color = statusColor(c.status);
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
            r: isSelected ? 11 : 8,
            class: "map-pin-ring",
            stroke: color
          })
        );

        g.appendChild(
          createSvgEl("circle", {
            cx: pt.x.toFixed(1),
            cy: pt.y.toFixed(1),
            r: isSelected ? 6 : 4.8,
            fill: color,
            stroke: "var(--bg-elevated)",
            "stroke-width": 1.6
          })
        );

        const label = createSvgEl("text", {
          x: (pt.x + offset.dx).toFixed(1),
          y: (pt.y + offset.dy).toFixed(1),
          "text-anchor": offset.anchor,
          class: "map-pin-label"
        });
        label.textContent = offset.short;
        g.appendChild(label);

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

        svg.appendChild(g);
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
