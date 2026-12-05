/* ==========================================================================
   来客数カウンター（Abacus Counter API + JST 日別集計 + ローカルフォールバック）
   - 累計来客数（visits-total）と本日の来客数（visits-YYYY-MM-DD / JST）をリアルタイム取得
   - 1セッション1カウント（sessionStorage）でリロード連打による水増しを防止
   - オフライン・通信遮断時はローカルカウントへ自動フォールバック
   ========================================================================== */
(function () {
  "use strict";

  const API_BASE = "https://abacus.jasoncameron.dev";
  const NAMESPACE = "pg-darksan-unsolved-cases";
  const TOTAL_KEY = "visits-total";
  const SESSION_FLAG = "unsolved_cases_visit_counted_v1";
  const LOCAL_TOTAL_KEY = "unsolved_cases_local_total_v1";
  const LOCAL_DAY_KEY = "unsolved_cases_local_day_v1";

  function getJstDateString() {
    try {
      const formatter = new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Tokyo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      });
      return formatter.format(new Date()); // YYYY-MM-DD
    } catch (_) {
      const d = new Date(Date.now() + 9 * 60 * 60 * 1000);
      return d.toISOString().slice(0, 10);
    }
  }

  function safeSessionGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeSessionSet(key, val) {
    try {
      window.sessionStorage.setItem(key, val);
    } catch (_) {}
  }

  function safeLocalGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeLocalSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {}
  }

  async function fetchCounterValue(key, shouldIncrement) {
    const mode = shouldIncrement ? "hit" : "get";
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 7000) : null;

    try {
      let res = await fetch(`${API_BASE}/${mode}/${NAMESPACE}/${key}`, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        signal: controller ? controller.signal : undefined
      });

      // If /get returns 404 (brand-new daily key), initialize via /hit
      if (res.status === 404 && mode === "get") {
        res = await fetch(`${API_BASE}/hit/${NAMESPACE}/${key}`, {
          method: "GET",
          mode: "cors",
          cache: "no-store",
          signal: controller ? controller.signal : undefined
        });
      }

      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (!data || typeof data.value !== "number") {
        throw new Error("Invalid counter response");
      }
      return data.value;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  function renderOdometerDigits(container, num) {
    if (!container) return;
    const safeNum = Math.max(0, Math.floor(num));
    const padded = String(safeNum).padStart(6, "0");
    container.innerHTML = "";

    const len = padded.length;
    for (let i = 0; i < len; i++) {
      const span = document.createElement("span");
      span.className = "vc-digit";
      span.textContent = padded[i];
      container.appendChild(span);

      const remaining = len - 1 - i;
      if (remaining > 0 && remaining % 3 === 0) {
        const sep = document.createElement("span");
        sep.className = "vc-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = ",";
        container.appendChild(sep);
      }
    }
  }

  function updateDom(total, today, isOnline) {
    const formattedTotal = Number(total).toLocaleString("ja-JP");
    const formattedToday = Number(today).toLocaleString("ja-JP");

    const headerEl = document.getElementById("header-visitor-count");
    if (headerEl) headerEl.textContent = formattedTotal;

    const heroTotalEl = document.getElementById("hero-visitor-total");
    if (heroTotalEl) heroTotalEl.textContent = formattedTotal;

    const heroTodayEl = document.getElementById("hero-visitor-today");
    if (heroTodayEl) heroTodayEl.textContent = `本日 +${formattedToday} 名`;

    const digitsEl = document.getElementById("vc-total-digits");
    renderOdometerDigits(digitsEl, total);

    const todayEl = document.getElementById("vc-today-count");
    if (todayEl) todayEl.textContent = `${formattedToday} 名`;

    const statusEl = document.getElementById("vc-status-badge");
    if (statusEl) {
      statusEl.textContent = isOnline ? "LIVE SYNC" : "LOCAL";
      statusEl.classList.toggle("is-local", !isOnline);
      statusEl.title = isOnline
        ? "オンライン集計カウンターと同期済み"
        : "オフライン環境のためこの端末での訪問回数を表示中";
    }
  }

  function getLocalFallbackCounts(todayDate, alreadyCounted) {
    let total = parseInt(safeLocalGet(LOCAL_TOTAL_KEY) || "0", 10);
    if (!Number.isFinite(total) || total < 0) total = 0;

    let dayObj = { date: todayDate, count: 0 };
    try {
      const parsed = JSON.parse(safeLocalGet(LOCAL_DAY_KEY) || "null");
      if (parsed && parsed.date === todayDate && Number.isFinite(parsed.count)) {
        dayObj = parsed;
      }
    } catch (_) {}

    if (!alreadyCounted) {
      total += 1;
      dayObj.count += 1;
      safeLocalSet(LOCAL_TOTAL_KEY, String(total));
      safeLocalSet(LOCAL_DAY_KEY, JSON.stringify(dayObj));
    } else if (total === 0) {
      total = 1;
      dayObj.count = Math.max(1, dayObj.count);
    }

    return { total, today: dayObj.count };
  }

  async function initVisitorCounter() {
    const todayDate = getJstDateString();
    const todayKey = `visits-${todayDate}`;
    const alreadyCounted = safeSessionGet(SESSION_FLAG) === todayDate;
    const shouldIncrement = !alreadyCounted;

    // Show immediate subtle placeholder before network completes
    const digitsEl = document.getElementById("vc-total-digits");
    if (digitsEl && !digitsEl.children.length) {
      renderOdometerDigits(digitsEl, 0);
    }

    try {
      const [totalVal, todayVal] = await Promise.all([
        fetchCounterValue(TOTAL_KEY, shouldIncrement),
        fetchCounterValue(todayKey, shouldIncrement)
      ]);

      if (shouldIncrement) {
        safeSessionSet(SESSION_FLAG, todayDate);
      }
      // Keep local mirror updated as well
      safeLocalSet(LOCAL_TOTAL_KEY, String(totalVal));
      safeLocalSet(LOCAL_DAY_KEY, JSON.stringify({ date: todayDate, count: todayVal }));

      updateDom(totalVal, todayVal, true);
    } catch (_) {
      const fallback = getLocalFallbackCounts(todayDate, alreadyCounted);
      if (shouldIncrement) {
        safeSessionSet(SESSION_FLAG, todayDate);
      }
      updateDom(fallback.total, fallback.today, false);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initVisitorCounter);
  } else {
    initVisitorCounter();
  }
})();
