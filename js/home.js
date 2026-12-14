// Inicio: ranking, win rate, top oponentes y formulario de partidos.
(function () {
  const $ = (s) => document.querySelector(s);
  const list = $("#ranking-list"), top = $("#top-oponentes"), wr = $("#winrate"), wrd = $("#winrate-detail");
  const form = $("#form-partido"), msg = $("#form-msg"), avBox = $("#f-avatares"), dl = $("#lista-jugadores");
  let state = null;

  function render() {
    const s = API.computeStats(state);
    // Ranking
    list.replaceChildren();
    if (!s.ranking.length) list.innerHTML = '<li class="empty">Todavía no hay jugadores.</li>';
    s.ranking.forEach((j, i) => {
      const li = document.createElement("li");
      li.className = "ranking-row";
      const pos = document.createElement("span"); pos.className = "rank-pos"; pos.textContent = String(i + 1).padStart(2, "0");
      const name = document.createElement("span"); name.className = "rank-name";
      name.append(avatarEl(j.avatar, j.nombre), document.createTextNode(j.nombre));
      const pts = document.createElement("span"); pts.className = "rank-pts";
      const b = document.createElement("strong"); b.textContent = j.puntos;
      pts.append(b, document.createTextNode(" pts"));
      li.append(pos, name, pts);
      list.append(li);
    });
    // Win rate
    wr.textContent = s.winRate + "%";
    wrd.textContent = s.jugados ? `${s.ganados} ganados de ${s.jugados} partidos` : "Sin partidos registrados";
    // Top oponentes
    top.replaceChildren();
    if (!s.topOponentes.length) top.innerHTML = '<li class="empty">Sin oponentes</li>';
    s.topOponentes.forEach(j => { const li = document.createElement("li"); li.textContent = j.nombre; top.append(li); });
    // Opciones del formulario
    const checked = form.querySelector('input[name="avatar_id"]:checked');
    avBox.replaceChildren();
    state.avatares.forEach((a, i) => {
      const lab = document.createElement("label"); lab.className = "radio";
      const inp = document.createElement("input"); inp.type = "radio"; inp.name = "avatar_id"; inp.value = a.id; if (i === 0) inp.required = true;
      if (checked && checked.value === a.id) inp.checked = true;
      lab.append(inp);
      if (a.imagen) lab.append(avatarEl(a, a.nombre));
      lab.append(document.createTextNode(" " + a.nombre));
      avBox.append(lab);
    });
    dl.replaceChildren();
    state.jugadores.filter(j => !j.es_alan).forEach(j => { const o = document.createElement("option"); o.value = j.nombre; dl.append(o); });
  }

  async function refresh() {
    try { state = await API.getState(); render(); }
    catch (e) { list.innerHTML = '<li class="empty">No se pudo cargar el ranking.</li>'; console.error(e); }
  }

  // Al elegir un jugador existente, marcar su avatar actual
  $("#f-nombre").addEventListener("change", (e) => {
    const j = state && state.jugadores.find(x => !x.es_alan && x.nombre.toLowerCase() === e.target.value.trim().toLowerCase());
    if (j && j.avatar_id) { const r = form.querySelector(`input[name="avatar_id"][value="${CSS.escape(j.avatar_id)}"]`); if (r) r.checked = true; }
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.className = "form-msg"; msg.textContent = "";
    const fd = new FormData(form);
    const d = {
      nombre: (fd.get("nombre") || "").trim(), avatar_id: fd.get("avatar_id"), ganador: fd.get("ganador"),
      partidas_totales: parseInt(fd.get("partidas_totales"), 10), victorias_alan: parseInt(fd.get("victorias_alan"), 10),
      marcador: (fd.get("marcador") || "").trim(), cronica: (fd.get("cronica") || "").trim()
    };
    const pw = fd.get("password") || "";
    form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
    const errs = [];
    if (!d.nombre) errs.push("f-nombre");
    if (!d.avatar_id) errs.push("avatar");
    if (!d.ganador) errs.push("ganador");
    if (!(d.partidas_totales >= 1)) errs.push("f-partidas");
    if (!(d.victorias_alan >= 0) || d.victorias_alan > d.partidas_totales) errs.push("f-victorias");
    if (!d.marcador) errs.push("f-marcador");
    if (!pw) errs.push("f-pass");
    if (errs.length) {
      errs.forEach(id => { const el = document.getElementById(id); if (el) el.setAttribute("aria-invalid", "true"); });
      msg.classList.add("err");
      msg.textContent = errs.includes("f-victorias") && d.victorias_alan > d.partidas_totales
        ? "Las victorias de Alan no pueden superar las partidas totales."
        : "Completá todos los campos obligatorios.";
      return;
    }
    const btn = form.querySelector("button[type=submit]"); btn.disabled = true;
    try {
      await API.registrarPartido(pw, d);
      form.reset();
      msg.classList.add("ok"); msg.textContent = "¡Partido registrado! El ranking ya está actualizado.";
      await refresh();
    } catch (err) {
      msg.classList.add("err"); msg.textContent = err.message || "No se pudo registrar el partido.";
    } finally { btn.disabled = false; }
  });

  refresh();
})();
