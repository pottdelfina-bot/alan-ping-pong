// Página de administración.
(function () {
  const $ = (s) => document.querySelector(s);
  const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  let pw = sessionStorage.getItem("ppm-admin") || "";
  let state = null;

  function flash(text, ok = true) {
    const m = $("#panel-msg"); m.className = "form-msg " + (ok ? "ok" : "err"); m.textContent = text;
    clearTimeout(flash.t); flash.t = setTimeout(() => { m.textContent = ""; }, 5000);
  }
  async function run(fn, okText) {
    try { await fn(); if (okText) flash(okText); await refresh(); }
    catch (e) { flash(e.message || "Error.", false); }
  }

  // Achica una imagen a 128x128 y la devuelve como data URL (webp o png)
  function resizeImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) return reject(new Error("Elegí un archivo de imagen."));
      const img = new Image();
      img.onload = () => {
        const S = 128, c = document.createElement("canvas"); c.width = c.height = S;
        const s = Math.min(img.width, img.height);
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, S, S);
        let url = c.toDataURL("image/webp", 0.85);
        if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/png");
        URL.revokeObjectURL(img.src); resolve(url);
      };
      img.onerror = () => reject(new Error("No se pudo leer la imagen."));
      img.src = URL.createObjectURL(file);
    });
  }

  function avatarOptions(sel, selected) {
    sel.replaceChildren(new Option("(sin avatar)", ""));
    state.avatares.forEach(a => sel.append(new Option(a.nombre, a.id, false, a.id === selected)));
  }

  function render() {
    const s = API.computeStats(state);
    const pts = new Map(s.ranking.map(j => [j.id, j.puntos]));
    // Jugadores
    const tj = $("#t-jugadores"); tj.replaceChildren();
    state.jugadores.forEach(j => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td><input type="text" maxlength="40" aria-label="Nombre"></td><td><select aria-label="Avatar"></select></td><td><input type="number" aria-label="Puntos iniciales"></td><td class="tot"></td><td style="white-space:nowrap"></td>`;
      const [nom, , ini] = tr.querySelectorAll("input, select");
      nom.value = j.nombre; ini.value = j.puntos_iniciales || 0;
      const sel = tr.querySelector("select"); avatarOptions(sel, j.avatar_id);
      tr.querySelector(".tot").textContent = pts.get(j.id) + " pts";
      const g = document.createElement("button"); g.className = "btn-rect"; g.type = "button"; g.textContent = "Guardar";
      g.onclick = () => run(() => API.guardarJugador(pw, { id: j.id, nombre: nom.value.trim(), avatar_id: sel.value || null, puntos_iniciales: ini.value }), "Jugador guardado.");
      const cell = tr.lastElementChild; cell.append(g);
      if (!j.es_alan) {
        const d = document.createElement("button"); d.className = "btn-link"; d.type = "button"; d.textContent = "Borrar";
        d.onclick = () => { if (confirm(`¿Borrar a ${j.nombre} y todos sus partidos?`)) run(() => API.borrarJugador(pw, j.id), "Jugador borrado."); };
        cell.append(" ", d);
      }
      tj.append(tr);
    });
    avatarOptions($("#nj-avatar"));
    // Stats
    $("#s-jugados").value = s.config.alan_jugados_iniciales; $("#s-ganados").value = s.config.alan_ganados_iniciales; $("#s-pts").value = s.config.puntos_victoria;
    $("#s-actual").textContent = `Win Rate actual: ${s.winRate}% (${s.ganados} ganados de ${s.jugados}).`;
    // Avatares
    const ta = $("#t-avatares"); ta.replaceChildren();
    state.avatares.forEach(a => {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td></td><td><input type="text" maxlength="30" aria-label="Nombre del avatar"></td><td><input type="file" accept="image/*" aria-label="Nueva imagen"></td><td style="white-space:nowrap"></td>`;
      tr.firstElementChild.append(avatarEl(a, a.nombre));
      const nom = tr.querySelector("input[type=text]"); nom.value = a.nombre;
      const file = tr.querySelector("input[type=file]");
      const g = document.createElement("button"); g.className = "btn-rect"; g.type = "button"; g.textContent = "Guardar";
      g.onclick = () => run(async () => {
        const imagen = file.files[0] ? await resizeImage(file.files[0]) : a.imagen;
        await API.guardarAvatar(pw, { id: a.id, nombre: nom.value.trim(), imagen });
      }, "Avatar guardado.");
      const d = document.createElement("button"); d.className = "btn-link"; d.type = "button"; d.textContent = "Borrar";
      d.onclick = () => { if (confirm(`¿Borrar el avatar ${a.nombre}?`)) run(() => API.borrarAvatar(pw, a.id), "Avatar borrado."); };
      tr.lastElementChild.append(g, " ", d);
      ta.append(tr);
    });
    // Partidos
    const nombres = new Map(state.jugadores.map(j => [j.id, j.nombre]));
    const tp = $("#t-partidos"); tp.replaceChildren();
    if (!state.partidos.length) tp.innerHTML = '<tr><td colspan="7" class="hint">Todavía no hay partidos.</td></tr>';
    state.partidos.slice().reverse().forEach(p => {
      const tr = document.createElement("tr");
      [new Date(p.creado).toLocaleDateString("es-AR"), nombres.get(p.jugador_id) || "?", p.ganador === "alan" ? "Alan" : "Rival", p.partidas_totales, p.victorias_alan, p.marcador]
        .forEach(v => { const td = document.createElement("td"); td.textContent = v; tr.append(td); });
      const td = document.createElement("td"); const d = document.createElement("button"); d.className = "btn-link"; d.type = "button"; d.textContent = "Borrar";
      d.onclick = () => { if (confirm("¿Borrar este partido? El ranking se recalcula.")) run(() => API.borrarPartido(pw, p.id), "Partido borrado."); };
      td.append(d); tr.append(td); tp.append(tr);
    });
    // Calendario
    const cd = $("#c-dias"); cd.replaceChildren();
    [1, 2, 3, 4, 5, 6, 0].forEach(n => {
      const l = document.createElement("label"); l.className = "radio";
      const i = document.createElement("input"); i.type = "checkbox"; i.value = n; i.checked = s.config.dias.includes(n); i.style.borderRadius = "3px";
      l.append(i, " " + DIAS[n]); cd.append(l);
    });
    $("#c-ini").value = s.config.hora_inicio; $("#c-fin").value = s.config.hora_fin; $("#c-dur").value = s.config.duracion; $("#c-sem").value = s.config.semanas;
  }

  async function renderReservas() {
    const tr = $("#t-reservas"); tr.replaceChildren();
    try {
      const hoy = API.fechaISO(new Date());
      const rs = (await API.listarReservas(pw)).filter(r => r.fecha >= hoy);
      if (!rs.length) tr.innerHTML = '<tr><td colspan="5" class="hint">No hay reservas próximas.</td></tr>';
      rs.forEach(r => {
        const row = document.createElement("tr");
        [new Date(r.fecha + "T00:00:00").toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" }), r.hora.slice(0, 5), r.nombre, r.contacto]
          .forEach(v => { const td = document.createElement("td"); td.textContent = v; row.append(td); });
        const td = document.createElement("td"); const d = document.createElement("button"); d.className = "btn-link"; d.type = "button"; d.textContent = "Cancelar";
        d.onclick = () => { if (confirm("¿Cancelar esta reserva?")) run(() => API.cancelarReserva(pw, r.id), "Reserva cancelada."); };
        td.append(d); row.append(td); tr.append(row);
      });
    } catch (e) { tr.innerHTML = '<tr><td colspan="5">No se pudieron cargar las reservas.</td></tr>'; }
  }

  async function refresh() { state = await API.getState(); render(); renderReservas(); }

  async function entrar(p) {
    await API.verificar(p);
    pw = p; sessionStorage.setItem("ppm-admin", p);
    $("#login").hidden = true; $("#panel").hidden = false;
    await refresh();
  }

  $("#login").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await entrar($("#l-pass").value); }
    catch (err) { const m = $("#login-msg"); m.className = "form-msg err"; m.textContent = err.message || "No se pudo ingresar."; }
  });
  $("#nuevo-jugador").addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = $("#nj-nombre").value.trim(); if (!nombre) return flash("Escribí un nombre.", false);
    run(() => API.guardarJugador(pw, { nombre, avatar_id: $("#nj-avatar").value || null, puntos_iniciales: $("#nj-puntos").value }), "Jugador agregado.")
      .then(() => { $("#nj-nombre").value = ""; $("#nj-puntos").value = 0; });
  });
  $("#f-stats").addEventListener("submit", (e) => {
    e.preventDefault();
    const j = parseInt($("#s-jugados").value, 10) || 0, g = parseInt($("#s-ganados").value, 10) || 0;
    if (g > j) return flash("Los ganados no pueden superar a los jugados.", false);
    run(() => API.guardarConfig(pw, { alan_jugados_iniciales: j, alan_ganados_iniciales: g, puntos_victoria: parseInt($("#s-pts").value, 10) || 0 }), "Datos guardados.");
  });
  $("#nuevo-avatar").addEventListener("submit", (e) => {
    e.preventDefault();
    const nombre = $("#na-nombre").value.trim(); if (!nombre) return flash("Escribí un nombre para el avatar.", false);
    run(async () => {
      const f = $("#na-img").files[0]; const imagen = f ? await resizeImage(f) : "";
      await API.guardarAvatar(pw, { nombre, imagen });
      $("#na-nombre").value = ""; $("#na-img").value = "";
    }, "Avatar agregado.");
  });
  $("#f-cal").addEventListener("submit", (e) => {
    e.preventDefault();
    const dias = [...document.querySelectorAll("#c-dias input:checked")].map(i => Number(i.value));
    const c = { dias, hora_inicio: $("#c-ini").value, hora_fin: $("#c-fin").value, duracion: parseInt($("#c-dur").value, 10), semanas: parseInt($("#c-sem").value, 10) };
    if (!c.hora_inicio || !c.hora_fin || c.hora_inicio >= c.hora_fin || !(c.duracion >= 10) || !(c.semanas >= 1)) return flash("Revisá los horarios.", false);
    run(() => API.guardarConfig(pw, c), "Horarios guardados.");
  });
  $("#f-pass").addEventListener("submit", (e) => {
    e.preventDefault();
    const n = $("#p-nueva").value; if (n.length < 8) return flash("La contraseña debe tener al menos 8 caracteres.", false);
    run(async () => { await API.cambiarPassword(pw, n); pw = n; sessionStorage.setItem("ppm-admin", n); $("#p-nueva").value = ""; }, "Contraseña cambiada.");
  });
  $("#salir").addEventListener("click", () => { sessionStorage.removeItem("ppm-admin"); location.reload(); });

  if (pw) entrar(pw).catch(() => { sessionStorage.removeItem("ppm-admin"); pw = ""; });
})();
