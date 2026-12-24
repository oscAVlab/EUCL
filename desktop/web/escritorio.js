// EUCL desktop (osc[AV]lab) — VISTA ESCRITORIO: todo a la vista y escala automática al tamaño de la ventana.
// Menú Ver → Vista escritorio (⌘1), Matriz MOD abajo (⌘⇧M), Ajustar a la ventana (⌘0).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  const Z_MIN = 0.62, Z_MAX = 1.4;
  const V = {
    desk: lsGet("eucl.app.desk", "1") === "1",
    dock: lsGet("eucl.app.dock", "0") === "1",
    fit: lsGet("eucl.app.fit", "1") === "1",
    z: 1,
  };

  // ── mover la barra de presets a la fila de pestañas (y volver) ──
  const bar = document.querySelector(".presets-bar");
  const barHome = bar ? { parent: bar.parentNode, next: bar.nextSibling } : null;
  const tabbar = document.querySelector(".tabbar");
  function placeBar() {
    if (!bar || !tabbar) return;
    if (V.desk) { const anchor = tabbar.querySelector(".eu-stat") || tabbar.querySelector(".tab-midi"); tabbar.insertBefore(bar, anchor); }
    else if (barHome) barHome.parent.insertBefore(bar, barHome.next);
  }

  function setZ(z) { V.z = z; root.style.setProperty("--eu-z", z.toFixed(3)); }

  // alto que necesitan pistas y columna de bus frente al alto disponible. En vista escritorio las pistas no se
  // estiran (escritorio.css), así que basta UNA lectura de layout: nada de recalcular la página entera varias veces
  // (bloquea el hilo y el secuenciador pierde notas: el "salto" al cambiar la ventana).
  function measure() {
    const page = $("tabTracks"), tr = $("tracksCont"), side = document.querySelector(".side-bus");
    if (!page || !tr) return { need: 0, avail: 1 };
    const pr = page.getBoundingClientRect();
    let bottom = tr.getBoundingClientRect().bottom;
    if (side) { const sb = side.querySelector("#fxPanel") || side; bottom = Math.max(bottom, sb.getBoundingClientRect().bottom + 6); }
    return { need: bottom - pr.top + page.scrollTop, avail: pr.height };
  }

  let busy = false, lastSet = 0, gen = 0;
  // por pasos, cada uno en su propia tarea: entre paso y paso corre el secuenciador (nunca un bloqueo largo).
  // Estima con escala × disponible / necesario y acota (lo cabe, hi no cabe); 8 pasos como mucho.
  function refit() {
    const my = ++gen;
    if (!V.desk || !V.fit) { setZ(1); root.classList.remove("eu-fitted"); return; }
    root.classList.add("eu-fitted");
    busy = true;
    let i = 0, lo = 0, hi = 0;
    const r2 = (x) => Math.round(x * 100) / 100;
    const done = (z) => { if (z && z !== V.z) setZ(z); busy = false; lastSet = performance.now(); };
    const step = () => {
      if (my !== gen) return;
      const m = measure(), z = V.z;
      const r = m.need > 0 ? (m.avail - 3) / m.need : 1;
      if (r >= 1) lo = z; else hi = z;
      let nz;
      if (lo && hi) nz = hi - lo <= 0.015 ? 0 : r2((lo + hi) / 2);
      else if (lo) nz = r < 1.03 || z >= Z_MAX ? 0 : r2(Math.min(Z_MAX, z * r));
      else if (z <= Z_MIN) { root.classList.remove("eu-fitted"); return done(0); }   // ventana muy pequeña: escala mínima y scroll
      else nz = r2(Math.max(Z_MIN, Math.min(z - 0.01, z * r)));
      if (nz && nz !== z && nz !== lo && nz !== hi && i++ < 8) { setZ(nz); setTimeout(step, 0); return; }
      done(lo);
    };
    step();
  }

  function apply() {
    root.classList.toggle("eu-desk", V.desk);
    root.classList.toggle("eu-dock", V.desk && V.dock);
    placeBar();
    if (V.desk && V.dock && typeof matrixOpen !== "undefined" && !matrixOpen && window.toggleMatrix) window.toggleMatrix();
    if (!V.desk) setZ(1);
    later(30);
    window.dispatchEvent(new CustomEvent("eucl-view", { detail: state() }));
  }
  const state = () => ({ desk: V.desk, dock: V.dock, fit: V.fit, z: V.z });

  // ── recalcular: al terminar de cambiar la ventana (no durante el arrastre) y cuando el contenido cambia de alto
  // (presets, modos de T3/T4): un ResizeObserver, sin sondeos periódicos.
  let rt = 0;
  const later = (ms) => { clearTimeout(rt); rt = setTimeout(refit, ms); };
  window.addEventListener("resize", () => later(250));
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => { if (performance.now() - lastSet > 400) later(300); });
    const tr = $("tracksCont"), fx = $("fxPanel");
    if (tr) ro.observe(tr);
    if (fx) ro.observe(fx);
  }

  window.EUCLDESK = {
    state,
    set(k, v) {
      if (!(k in V) || k === "z") return;
      V[k] = !!v; lsSet("eucl.app." + k, V[k] ? "1" : "0"); apply();
    },
    refit,
    measure,
  };
  apply();
  window.addEventListener("load", () => later(150));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => later(50));
})();
