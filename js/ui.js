window.SF = window.SF || {};

SF.UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = SF.Utils.esc;

  function toast(message, type = "info", ms = 3800) {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.setAttribute("role", type === "error" ? "alert" : "status");
    const icon = document.createElement("span");
    icon.textContent = { success: "✅", error: "⚠️", info: "ℹ️" }[type] || "ℹ️";
    const msg = document.createElement("span");
    msg.textContent = message;
    el.append(icon, msg);
    $("#toasts").appendChild(el);
    setTimeout(() => {
      el.classList.add("hide");
      setTimeout(() => el.remove(), 300);
    }, ms);
  }

  function openModal(title, html) {
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = html;
    const d = $("#modal");
    if (!d.open) d.showModal();
    return $("#modalBody");
  }
  function closeModal() {
    const d = $("#modal");
    if (d.open) d.close();
  }

  function confirm({
    title = "Are you sure?",
    message = "",
    confirmText = "Confirm",
  } = {}) {
    return new Promise((resolve) => {
      const d = $("#confirmDialog");
      $("#confirmTitle").textContent = title;
      $("#confirmMsg").textContent = message;
      $("#confirmYes").textContent = confirmText;
      let result = false;
      d.onclose = () => resolve(result); // also fires on Esc
      $("#confirmYes").onclick = () => {
        result = true;
        d.close();
      };
      $("#confirmNo").onclick = () => {
        result = false;
        d.close();
      };
      d.showModal();
    });
  }

  function showErrors(form, errors = {}) {
    form.querySelectorAll(".err").forEach((el) => (el.textContent = ""));
    form
      .querySelectorAll(".invalid")
      .forEach((el) => el.classList.remove("invalid"));
    Object.entries(errors).forEach(([k, msg]) => {
      const el = form.querySelector(`.err[data-for="${k}"]`);
      if (el) el.textContent = msg;
      const input = form.elements[k];
      if (input && input.classList) input.classList.add("invalid");
    });
    const first = form.querySelector(".invalid");
    if (first) first.focus();
  }

  const loading = (text = "Loading…") =>
    `<div class="loader"><div class="spinner"></div><p>${esc(text)}</p></div>`;

  const empty = (icon, title, text = "", actionHtml = "") =>
    `<div class="empty"><div class="icon">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHtml}</div>`;

  const ORDER_BADGE = {
    Pending: "b-warn",
    Processing: "b-info",
    Completed: "b-ok",
    Cancelled: "b-danger",
  };
  const orderBadge = (s) =>
    `<span class="badge ${ORDER_BADGE[s] || "b-muted"}">${esc(s)}</span>`;
  const stockBadge = (status) =>
    ({
      in: '<span class="badge b-ok">In stock</span>',
      low: '<span class="badge b-warn">Low stock</span>',
      out: '<span class="badge b-danger">Out of stock</span>',
    })[status];

  document.addEventListener("DOMContentLoaded", () => {
    const d = $("#modal");
    d.addEventListener("click", (e) => {
      if (e.target === d || e.target.closest("[data-close]")) d.close();
    });
  });

  return {
    toast,
    openModal,
    closeModal,
    confirm,
    showErrors,
    loading,
    empty,
    orderBadge,
    stockBadge,
  };
})();
