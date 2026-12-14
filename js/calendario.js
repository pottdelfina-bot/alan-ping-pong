// Calendario: turnos para reservar un partido con el Maestro.
(function () {
  const $ = (s) => document.querySelector(s);
  const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const daysEl = $("#days"), slotsEl = $("#slots"), form = $("#form-reserva"), msg = $("#reserva-msg");
  let config = API.DEFAULT_CONFIG, ocupados = new Set(), semana = 0, diaSel = null, horaSel = null;

  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  function lunes(offset) { const d = new Date(hoy); const dow = (d.getDay() + 6) % 7; d.setDate(d.getDate() - dow + offset * 7); return d; }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function largo(d) { return d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); }
  function limite() { return addDays(hoy, config.semanas * 7); }

  async function cargarSemana() {
    const ini = lunes(semana), fin = addDays(ini, 6);
    $("#week-label").textContent = `${ini.getDate()} ${MESES[ini.getMonth()]} – ${fin.getDate()} ${MESES[fin.getMonth()]}`;
    $("#prev-week").disabled = semana <= 0;
    $("#next-week").disabled = addDays(ini, 7) > limite();
    try {
      const rows = await API.ocupados(API.fechaISO(ini), API.fechaISO(fin));
      ocupados = new Set(rows.map(r => r.fecha + " " + r.hora.slice(0, 5)));
    } catch (e) { ocupados = new Set(); console.error(e); }
    renderDias();
  }

  function renderDias() {
    const ini = lunes(semana);
    daysEl.replaceChildren();
    for (let i = 0; i < 7; i++) {
      const d = addDays(ini, i), iso = API.fechaISO(d);
      const b = document.createElement("button");
      b.type = "button"; b.className = "day";
      b.innerHTML = `${DIAS[d.getDay()]}<strong>${d.getDate()}</strong>${MESES[d.getMonth()]}`;
      const libres = slotsLibres(d).length;
      b.disabled = d < hoy || d > limite() || !config.dias.includes(d.getDay()) || libres === 0;
      b.setAttribute("aria-pressed", String(diaSel === iso));
      b.setAttribute("aria-label", largo(d) + (b.disabled ? " (sin turnos)" : ""));
      b.addEventListener("click", () => { diaSel = iso; horaSel = null; renderDias(); renderSlots(); });
      daysEl.append(b);
    }
  }

  function slotsLibres(d) {
    const iso = API.fechaISO(d), ahora = new Date();
    return API.slotsDelDia(config).filter(h => {
      const [hh, mm] = h.split(":").map(Number);
      const t = new Date(d); t.setHours(hh, mm, 0, 0);
      return t > ahora && !ocupados.has(iso + " " + h);
    });
  }

  function renderSlots() {
    slotsEl.replaceChildren(); form.hidden = true; msg.textContent = ""; msg.className = "form-msg";
    if (!diaSel) { slotsEl.innerHTML = '<p class="empty">Elegí un día para ver los horarios.</p>'; return; }
    const d = new Date(diaSel + "T00:00:00");
    const libres = new Set(slotsLibres(d));
    API.slotsDelDia(config).forEach(h => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "slot"; b.textContent = h;
      b.disabled = !libres.has(h);
      b.setAttribute("aria-pressed", String(horaSel === h));
      b.addEventListener("click", () => {
        horaSel = h; slotsEl.querySelectorAll(".slot").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
        $("#resumen").textContent = `${largo(d)}, ${h} h (${config.duracion} min)`;
        form.hidden = false; $("#r-nombre").focus();
      });
      slotsEl.append(b);
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nombre = $("#r-nombre").value.trim(), contacto = $("#r-contacto").value.trim();
    $("#r-nombre").setAttribute("aria-invalid", String(!nombre));
    $("#r-contacto").setAttribute("aria-invalid", String(!contacto));
    if (!nombre || !contacto || !diaSel || !horaSel) { msg.className = "form-msg err"; msg.textContent = "Completá tu nombre y un contacto."; return; }
    const btn = form.querySelector("button"); btn.disabled = true;
    try {
      await API.reservar({ fecha: diaSel, hora: horaSel, nombre, contacto });
      const texto = `¡Listo, ${nombre}! Tu partido con el Maestro quedó reservado para el ${largo(new Date(diaSel + "T00:00:00"))} a las ${horaSel} h.`;
      form.reset(); diaSel = null; horaSel = null;
      await cargarSemana(); renderSlots();
      msg.className = "form-msg ok"; msg.textContent = texto;
    } catch (err) {
      msg.className = "form-msg err"; msg.textContent = err.message || "No se pudo reservar.";
      await cargarSemana(); renderSlots();
    } finally { btn.disabled = false; }
  });

  $("#prev-week").addEventListener("click", () => { semana--; cargarSemana(); });
  $("#next-week").addEventListener("click", () => { semana++; cargarSemana(); });

  (async function init() {
    try { const st = await API.getState(); config = Object.assign({}, API.DEFAULT_CONFIG, st.config); } catch (e) { console.error(e); }
    $("#duracion").textContent = config.duracion + " min";
    // Si en la semana actual no quedan turnos, arrancar en la siguiente
    await cargarSemana();
    if (![...daysEl.querySelectorAll(".day")].some(b => !b.disabled) && !$("#next-week").disabled) { semana = 1; await cargarSemana(); }
  })();
})();
