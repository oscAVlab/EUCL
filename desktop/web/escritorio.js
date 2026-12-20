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

  // alto que necesitan pistas y columna de bus (sin estirar) frente al alto disponible
  function measure() {
    const page = $("tabTracks"), tr = $("tracksCont"), side = document.querySelector(".side-bus");
    if (!page || !tr) return { need: 0, avail: 1 };
    root.classList.add("eu-measure");
    const top = tr.getBoundingClientRect().top;
    let bottom = tr.getBoundingClientRect().bottom;
    if (side) { const sb = side.querySelector("#fxPanel") || side; bottom = Math.max(bottom, sb.getBoundingClientRect().bottom + 6); }
    const pr = page.getBoundingClientRect();
    root.classList.remove("eu-measure");
    return { need: bottom - top + (top - pr.top), avail: pr.height };
  }
  const fits = (z) => { setZ(z); const m = measure(); return m.need <= m.avail - 2; };

  let busy = false;
  function refit() {
    if (busy) return;
    busy = true;
    try {
      // mientras se mide, sin barra de scroll (si no, cambia el ancho y el cálculo)
      root.classList.add("eu-fitted");
      if (!V.desk || !V.fit) { setZ(1); root.classList.remove("eu-fitted"); return; }
      if (fits(Z_MAX)) return;
      let lo = Z_MIN, hi = Z_MAX;
      if (!fits(lo)) { root.classList.remove("eu-fitted"); return; }   // ventana muy pequeña: escala mínima y scroll
      for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
      setZ(Math.floor(lo * 100) / 100);
    } finally { busy = false; }
  }

  function apply() {
    root.classList.toggle("eu-desk", V.desk);
    root.classList.toggle("eu-dock", V.desk && V.dock);
    placeBar();
    if (V.desk && V.dock && typeof matrixOpen !== "undefined" && !matrixOpen && window.toggleMatrix) window.toggleMatrix();
    if (!V.desk) setZ(1);
    requestAnimationFrame(refit);
    window.dispatchEvent(new CustomEvent("eucl-view", { detail: state() }));
  }
  const state = () => ({ desk: V.desk, dock: V.dock, fit: V.fit, z: V.z });

  // ── recalcular: al cambiar la ventana, y cada 2 s si el contenido cambió (presets, modos de T3/T4) ──
  let rt = 0;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(refit, 90); });
  let down = false;
  document.addEventListener("pointerdown", () => { down = true; }, true);
  document.addEventListener("pointerup", () => { down = false; setTimeout(check, 300); }, true);
  function check() {
    if (!V.desk || !V.fit || down || busy) return;
    const a = document.activeElement;
    if (a && (a.tagName === "INPUT" || a.tagName === "SELECT")) return;
    const m = measure();
    if (m.need > m.avail + 2 || (m.need < m.avail * 0.93 && V.z < Z_MAX - 0.01)) refit();
  }
  setInterval(check, 2000);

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
  window.addEventListener("load", () => setTimeout(refit, 150));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => setTimeout(refit, 50));
})();
