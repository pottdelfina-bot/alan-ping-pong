// Comportamiento compartido: menú móvil, animaciones de entrada y aviso de modo demo.
(function () {
  const toggle = document.querySelector(".menu-toggle");
  const menu = document.querySelector(".mobile-menu");
  if (toggle && menu) {
    const close = menu.querySelector(".close");
    const set = (open) => {
      menu.classList.toggle("open", open);
      toggle.setAttribute("aria-expanded", String(open));
      document.body.style.overflow = open ? "hidden" : "";
      if (open) close.focus();
    };
    toggle.addEventListener("click", () => set(true));
    close.addEventListener("click", () => set(false));
    menu.querySelectorAll("a").forEach(a => a.addEventListener("click", () => set(false)));
    document.addEventListener("keydown", e => { if (e.key === "Escape" && menu.classList.contains("open")) { set(false); toggle.focus(); } });
  }

  // Animaciones de entrada al hacer scroll (como en Wix)
  const els = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add("is-visible"); io.unobserve(e.target); }
    }), { threshold: 0.12 });
    els.forEach(el => io.observe(el));
  } else els.forEach(el => el.classList.add("is-visible"));

  if (window.API && window.API.DEMO && !document.querySelector(".demo-banner") && !/[?&]nodemo/.test(location.search)) {
    const b = document.createElement("div");
    b.className = "demo-banner";
    b.textContent = "Modo demo: los datos se guardan solo en este navegador hasta conectar la base de datos.";
    document.body.prepend(b);
  }
})();

window.esc = function (s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
};

// Dibuja un avatar (imagen o inicial) de forma segura
window.avatarEl = function (avatar, nombre) {
  if (avatar && avatar.imagen && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(avatar.imagen)) {
    const img = document.createElement("img");
    img.className = "avatar"; img.src = avatar.imagen; img.alt = ""; img.loading = "lazy";
    return img;
  }
  const s = document.createElement("span");
  s.className = "avatar"; s.setAttribute("aria-hidden", "true");
  s.textContent = (nombre || "?").trim().charAt(0).toUpperCase();
  return s;
};
