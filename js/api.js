// Capa de datos del sitio.
// Usa Supabase si está configurado en js/config.js; si no, "modo demo" con localStorage.
(function () {
  const cfg = window.APP_CONFIG || {};
  const DEMO = !cfg.SUPABASE_URL;

  const DEFAULT_CONFIG = {
    puntos_victoria: 3,
    alan_jugados_iniciales: 0,
    alan_ganados_iniciales: 0,
    dias: [1, 2, 3, 4, 5],      // 0 = domingo … 6 = sábado
    hora_inicio: "18:00",
    hora_fin: "21:00",
    duracion: 30,               // minutos por turno
    semanas: 4                  // cuántas semanas hacia adelante se puede reservar
  };

  // ---------- Cálculo de estadísticas (igual para ambos modos) ----------
  function computeStats(state) {
    const c = Object.assign({}, DEFAULT_CONFIG, state.config || {});
    const pts = c.puntos_victoria;
    const alan = state.jugadores.find(j => j.es_alan);
    const score = new Map(state.jugadores.map(j => [j.id, Number(j.puntos_iniciales) || 0]));
    let jugados = Number(c.alan_jugados_iniciales) || 0;
    let ganados = Number(c.alan_ganados_iniciales) || 0;
    for (const p of state.partidos) {
      jugados++;
      if (p.ganador === "alan") { ganados++; if (alan) score.set(alan.id, (score.get(alan.id) || 0) + pts); }
      else score.set(p.jugador_id, (score.get(p.jugador_id) || 0) + pts);
    }
    const avatares = new Map(state.avatares.map(a => [a.id, a]));
    const ranking = state.jugadores
      .map((j, idx) => ({ ...j, _orden: idx }))
      .map(j => ({ ...j, puntos: score.get(j.id) || 0, avatar: avatares.get(j.avatar_id) || null }))
      .sort((a, b) => b.puntos - a.puntos || (b.es_alan ? 1 : 0) - (a.es_alan ? 1 : 0) || a._orden - b._orden);
    const winRate = jugados ? Math.round((ganados / jugados) * 100) : 0;
    const topOponentes = ranking.filter(j => !j.es_alan).slice(0, 3);
    return { ranking, winRate, jugados, ganados, topOponentes, config: c };
  }

  // ---------- Utilidades de turnos ----------
  function toMin(h) { const [a, b] = h.split(":").map(Number); return a * 60 + b; }
  function toHora(m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); }
  function slotsDelDia(config) {
    const c = Object.assign({}, DEFAULT_CONFIG, config || {});
    const out = [];
    for (let m = toMin(c.hora_inicio); m + c.duracion <= toMin(c.hora_fin); m += c.duracion) out.push(toHora(m));
    return out;
  }
  function fechaISO(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  // =====================================================================
  // Modo demo (localStorage)
  // =====================================================================
  const KEY = "alan-ppm-demo-v1";
  function uid() { return Math.random().toString(36).slice(2, 10); }
  function seed() {
    const av = [{ id: "av-pro", nombre: "Pro", imagen: "" }, { id: "av-flash", nombre: "Flash", imagen: "" }, { id: "av-guerrero", nombre: "Guerrero", imagen: "" }];
    return {
      password: "admin",
      avatares: av,
      jugadores: [
        { id: "j-alan", nombre: "Alan (Master)", avatar_id: "av-pro", puntos_iniciales: 0, es_alan: true },
        { id: "j-seba", nombre: "Sebastián", avatar_id: "av-flash", puntos_iniciales: 0, es_alan: false },
        { id: "j-tato", nombre: "Tato", avatar_id: "av-guerrero", puntos_iniciales: 0, es_alan: false },
        { id: "j-niel", nombre: "Nielsen", avatar_id: "av-pro", puntos_iniciales: 0, es_alan: false }
      ],
      partidos: [],
      reservas: [],
      config: { ...DEFAULT_CONFIG }
    };
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch { return seed(); } }
  function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
  function check(db, pw) { if (pw !== db.password) throw new Error("Contraseña incorrecta."); }
  const delay = (v) => new Promise(r => setTimeout(() => r(v), 150));

  const demo = {
    async getState() { const db = load(); return delay({ jugadores: db.jugadores, avatares: db.avatares, partidos: db.partidos, config: db.config }); },
    async verificar(pw) { check(load(), pw); return delay(true); },
    async registrarPartido(pw, d) {
      const db = load(); check(db, pw);
      const nombre = d.nombre.trim();
      let j = db.jugadores.find(x => !x.es_alan && x.nombre.toLowerCase() === nombre.toLowerCase());
      if (!j) { j = { id: uid(), nombre, avatar_id: d.avatar_id, puntos_iniciales: 0, es_alan: false }; db.jugadores.push(j); }
      else if (d.avatar_id) j.avatar_id = d.avatar_id;
      db.partidos.push({ id: uid(), creado: new Date().toISOString(), jugador_id: j.id, ganador: d.ganador, partidas_totales: d.partidas_totales, victorias_alan: d.victorias_alan, marcador: d.marcador, cronica: d.cronica || "" });
      save(db); return delay(true);
    },
    async guardarJugador(pw, j) {
      const db = load(); check(db, pw);
      if (j.id) Object.assign(db.jugadores.find(x => x.id === j.id), { nombre: j.nombre, avatar_id: j.avatar_id, puntos_iniciales: Number(j.puntos_iniciales) || 0 });
      else db.jugadores.push({ id: uid(), nombre: j.nombre, avatar_id: j.avatar_id, puntos_iniciales: Number(j.puntos_iniciales) || 0, es_alan: false });
      save(db); return delay(true);
    },
    async borrarJugador(pw, id) {
      const db = load(); check(db, pw);
      const j = db.jugadores.find(x => x.id === id); if (!j || j.es_alan) throw new Error("No se puede borrar a Alan.");
      db.jugadores = db.jugadores.filter(x => x.id !== id); db.partidos = db.partidos.filter(p => p.jugador_id !== id);
      save(db); return delay(true);
    },
    async guardarAvatar(pw, a) {
      const db = load(); check(db, pw);
      if (a.id) Object.assign(db.avatares.find(x => x.id === a.id), { nombre: a.nombre, imagen: a.imagen });
      else db.avatares.push({ id: uid(), nombre: a.nombre, imagen: a.imagen || "" });
      save(db); return delay(true);
    },
    async borrarAvatar(pw, id) {
      const db = load(); check(db, pw);
      db.avatares = db.avatares.filter(x => x.id !== id);
      db.jugadores.forEach(j => { if (j.avatar_id === id) j.avatar_id = null; });
      save(db); return delay(true);
    },
    async borrarPartido(pw, id) { const db = load(); check(db, pw); db.partidos = db.partidos.filter(p => p.id !== id); save(db); return delay(true); },
    async guardarConfig(pw, c) { const db = load(); check(db, pw); db.config = Object.assign({}, db.config, c); save(db); return delay(true); },
    async cambiarPassword(pw, nueva) { const db = load(); check(db, pw); db.password = nueva; save(db); return delay(true); },
    async ocupados(desde, hasta) { const db = load(); return delay(db.reservas.filter(r => r.fecha >= desde && r.fecha <= hasta).map(r => ({ fecha: r.fecha, hora: r.hora }))); },
    async reservar(r) {
      const db = load();
      if (db.reservas.some(x => x.fecha === r.fecha && x.hora === r.hora)) throw new Error("Ese turno ya fue reservado. Elegí otro.");
      db.reservas.push({ id: uid(), creado: new Date().toISOString(), ...r }); save(db); return delay(true);
    },
    async listarReservas(pw) { const db = load(); check(db, pw); return delay(db.reservas.slice().sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))); },
    async cancelarReserva(pw, id) { const db = load(); check(db, pw); db.reservas = db.reservas.filter(r => r.id !== id); save(db); return delay(true); }
  };

  // =====================================================================
  // Supabase (REST, sin librerías)
  // =====================================================================
  const base = (cfg.SUPABASE_URL || "").replace(/\/$/, "") + "/rest/v1/";
  // Las claves nuevas ("sb_publishable_…") no son JWT: van solo en "apikey".
  const headers = { apikey: cfg.SUPABASE_ANON_KEY, "Content-Type": "application/json" };
  if (/^eyJ/.test(cfg.SUPABASE_ANON_KEY || "")) headers.Authorization = "Bearer " + cfg.SUPABASE_ANON_KEY;
  async function req(path, opts) {
    const res = await fetch(base + path, Object.assign({ headers }, opts));
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new Error((data && (data.message || data.hint)) || "Error de conexión.");
    return data;
  }
  const rpc = (fn, body) => req("rpc/" + fn, { method: "POST", body: JSON.stringify(body || {}) });

  const remote = {
    async getState() {
      const [jugadores, avatares, partidos, conf] = await Promise.all([
        req("jugadores?select=*&order=creado"), req("avatares?select=*&order=creado"),
        req("partidos?select=*&order=creado"), req("config_publica?select=*")
      ]);
      return { jugadores, avatares, partidos, config: (conf && conf[0]) || {} };
    },
    verificar: (pw) => rpc("verificar_admin", { p_password: pw }).then(ok => { if (!ok) throw new Error("Contraseña incorrecta."); return true; }),
    registrarPartido: (pw, d) => rpc("registrar_partido", { p_password: pw, p_nombre: d.nombre, p_avatar_id: d.avatar_id, p_ganador: d.ganador, p_partidas_totales: d.partidas_totales, p_victorias_alan: d.victorias_alan, p_marcador: d.marcador, p_cronica: d.cronica || "" }),
    guardarJugador: (pw, j) => rpc("guardar_jugador", { p_password: pw, p_id: j.id || null, p_nombre: j.nombre, p_avatar_id: j.avatar_id || null, p_puntos_iniciales: Number(j.puntos_iniciales) || 0 }),
    borrarJugador: (pw, id) => rpc("borrar_jugador", { p_password: pw, p_id: id }),
    guardarAvatar: (pw, a) => rpc("guardar_avatar", { p_password: pw, p_id: a.id || null, p_nombre: a.nombre, p_imagen: a.imagen || "" }),
    borrarAvatar: (pw, id) => rpc("borrar_avatar", { p_password: pw, p_id: id }),
    borrarPartido: (pw, id) => rpc("borrar_partido", { p_password: pw, p_id: id }),
    guardarConfig: (pw, c) => rpc("guardar_config", { p_password: pw, p_config: c }),
    cambiarPassword: (pw, nueva) => rpc("cambiar_password", { p_password: pw, p_nueva: nueva }),
    ocupados: (desde, hasta) => req(`turnos_ocupados?select=fecha,hora&fecha=gte.${desde}&fecha=lte.${hasta}`),
    reservar: (r) => rpc("reservar_turno", { p_fecha: r.fecha, p_hora: r.hora, p_nombre: r.nombre, p_contacto: r.contacto }),
    listarReservas: (pw) => rpc("listar_reservas", { p_password: pw }),
    cancelarReserva: (pw, id) => rpc("cancelar_reserva", { p_password: pw, p_id: id })
  };

  window.API = Object.assign({ DEMO, computeStats, slotsDelDia, fechaISO, DEFAULT_CONFIG }, DEMO ? demo : remote);
})();
