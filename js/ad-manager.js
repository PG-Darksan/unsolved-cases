/* ==========================================================================
   HisatorNotebook 広告・任意 UID 非表示設定モジュール
   - デフォルトではすべての訪問者に hisator-notebook.com への PR 広告を表示
   - pg-darksan.github.io 共通キー (trivia-lab.adfree-uid.v1) に対応し、
     HisatorNotebook 利用者 ID を登録した場合のみ広告を非表示化可能
   ========================================================================== */
(function () {
  "use strict";

  const ADFREE_ENDPOINT = "https://api.hisator-notebook.com/adfree";
  const STORAGE_KEY = "trivia-lab.adfree-uid.v1";
  const UID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;
  const AD_FREE_PLANS = new Set(["free", "pro", "max"]);

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {}
  }

  function safeRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_) {}
  }

  function readStoredRecord() {
    try {
      const raw = safeGet(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.uid === "string" && parsed.adFree === true) {
        return parsed;
      }
    } catch (_) {}
    return null;
  }

  function applyAdFreeState(isAdFree) {
    document.body.classList.toggle("is-ad-free", !!isAdFree);
  }

  async function verifyUid(uid) {
    const cleanUid = String(uid || "").trim();
    if (!UID_PATTERN.test(cleanUid)) {
      return { ok: false, message: "UID の形式が正しくありません（半角英数字・記号のみ）。" };
    }

    try {
      const url = `${ADFREE_ENDPOINT}?uid=${encodeURIComponent(cleanUid)}`;
      const res = await fetch(url, { method: "GET", mode: "cors", cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const plan = String(data.plan || "").toLowerCase();
      const eligible = Boolean(data.adFree) || AD_FREE_PLANS.has(plan);

      if (eligible) {
        const record = {
          uid: cleanUid,
          adFree: true,
          plan: plan || "free",
          verifiedAt: Date.now()
        };
        safeSet(STORAGE_KEY, JSON.stringify(record));
        applyAdFreeState(true);
        return { ok: true, message: "確認できました。HisatorNotebook の広告を非表示にしました。" };
      }

      return {
        ok: false,
        message: "該当する有効な HisatorNotebook 利用者 ID が見つかりませんでした。"
      };
    } catch (_) {
      return {
        ok: false,
        message: "確認サーバーに接続できませんでした。時間をおいて再度お試しください。"
      };
    }
  }

  function initAdManager() {
    // Check existing pg-darksan.github.io shared record
    const existing = readStoredRecord();
    if (existing) {
      applyAdFreeState(true);
    }

    const modal = document.getElementById("adfree-modal");
    const openBtn = document.getElementById("footer-adfree-btn");
    const closeBtns = modal ? modal.querySelectorAll("[data-close-adfree]") : [];
    const form = document.getElementById("adfree-uid-form");
    const input = document.getElementById("adfree-uid-input");
    const msgEl = document.getElementById("adfree-uid-msg");
    const resetBtn = document.getElementById("adfree-reset-btn");

    function openModal() {
      if (!modal) return;
      const rec = readStoredRecord();
      if (input) input.value = rec ? rec.uid : "";
      if (msgEl) {
        msgEl.textContent = rec
          ? `現在 UID「${rec.uid}」で広告非表示が有効です。`
          : "";
      }
      if (resetBtn) resetBtn.hidden = !rec;
      modal.hidden = false;
      document.body.style.overflow = "hidden";
      if (input) input.focus();
    }

    function closeModal() {
      if (!modal) return;
      modal.hidden = true;
      document.body.style.overflow = "";
    }

    if (openBtn) openBtn.addEventListener("click", openModal);
    closeBtns.forEach((btn) => btn.addEventListener("click", closeModal));

    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeModal();
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal && !modal.hidden) {
        closeModal();
      }
    });

    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!input || !msgEl) return;
        msgEl.textContent = "確認中…";
        const result = await verifyUid(input.value);
        msgEl.textContent = result.message;
        if (resetBtn) resetBtn.hidden = !result.ok;
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        safeRemove(STORAGE_KEY);
        applyAdFreeState(false);
        if (input) input.value = "";
        if (msgEl) msgEl.textContent = "広告非表示設定を解除しました。";
        resetBtn.hidden = true;
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAdManager);
  } else {
    initAdManager();
  }
})();
