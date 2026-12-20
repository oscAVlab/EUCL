// EUCL desktop (osc[AV]lab) — se carga al final de la página.
// Recordar puertos MIDI · Ajustes (AUDIO / MIDI / CLOCK, ⌘,) · clock externo con entrada propia ·
// estado MIDI/clock en la barra · menús nativos Audio / MIDI / Presets / Ver sincronizados con la web.
(function () {
  "use strict";
  const A = window.EUCLAPP;
  if (!A) return;
  const $ = (id) => document.getElementById(id);
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ── MIDI: recordar puertos elegidos (OUT / CTRL IN / MOD IN) por NOMBRE ──
  const SEL = { selOut: "selectOut", selIn: "selectIn", selIn2: "selectIn2" };
  const key = (sel) => "eucl.app.port." + sel;
  const nameOf = (el) => (el && el.selectedOptions[0] && el.value ? el.selectedOptions[0].textContent : "");
  Object.keys(SEL).forEach((sel) => {
    const fn = SEL[sel], orig = window[fn];
    if (typeof orig !== "function") return;
    window[fn] = function () { const r = orig.apply(this, arguments); lsSet(key(sel), nameOf($(sel))); bindClock(); changed(); return r; };
  });
  const _pop = window.popMIDI;
  if (typeof _pop === "function") {
    window.popMIDI = function () {
      const r = _pop.apply(this, arguments);
      Object.keys(SEL).forEach((sel) => {
        const el = $(sel), want = lsGet(key(sel), "");
        if (!el || !want || el.value) return;
        const opt = [...el.options].find((o) => o.textContent === want);
        if (opt) { el.value = opt.value; window[SEL[sel]](); }
      });
      fillClkPorts(); bindClock(); changed();
      return r;
    };
  }

  // ══ CLOCK EXTERNO ══════════════════════════════════════════════
  // Fuente INT/EXT (la de la cabecera, ahora recordada) + entrada de clock propia:
  // "" = la misma que CTRL IN (como en la web) o cualquier entrada (p. ej. EUCL virtual desde Ableton).
  const CLK = { port: lsGet("eucl.app.clkPort", ""), in: null, last: 0, n: 0, start: 0 };
  const isClockMsg = (s) => s === 0xf8 || s === 0xfa || s === 0xfb || s === 0xfc || s === 0xf2;
  const _onMsg = window.onMsg;
  function clkSeen(s) { if (s === 0xf8) { CLK.last = performance.now(); CLK.n++; } }
  // CTRL IN: si el clock viene de otra entrada, su reloj se ignora (dos relojes a la vez = caos)
  if (typeof _onMsg === "function") {
    window.onMsg = function (e) {
      const s = e.data[0];
      if (isClockMsg(s)) { if (CLK.in && e.target !== CLK.in) return; clkSeen(s); }
      return _onMsg.call(this, e);
    };
  }
  function onClockIn(e) {
    const s = e.data[0];
    if (!isClockMsg(s)) return;
    clkSeen(s);
    _onMsg(e);
  }
  function bindClock() {
    if (CLK.in) { try { CLK.in.removeEventListener("midimessage", onClockIn); } catch (e) {} CLK.in = null; }
    const m = window.__euclMidi;
    if (!CLK.port || !m) return;
    const p = [...m.access.inputs.values()].find((x) => x.name === CLK.port);
    if (!p) return;
    CLK.in = p;
    if (typeof midiIn !== "undefined" && midiIn === p) return;   // es la misma que CTRL IN: ya llega por ahí
    p.addEventListener("midimessage", onClockIn);
  }
  function clkMode() { return ($("clkMode") || {}).value === "ext" ? "ext" : "int"; }
  function setClock(mode) {
    const el = $("clkMode"); if (!el) return;
    el.value = mode === "ext" ? "ext" : "int";
    window.setClkMode(el.value);
  }
  const _setClk = window.setClkMode;
  if (typeof _setClk === "function") window.setClkMode = function (v) { const r = _setClk.apply(this, arguments); lsSet("eucl.app.clkMode", v); changed(); return r; };
  const _clkOut = window.toggleClkOut;
  if (typeof _clkOut === "function") window.toggleClkOut = function () { const r = _clkOut.apply(this, arguments); changed(); return r; };
  function clkState() {
    if (clkMode() !== "ext") return { txt: "INT", cls: "", bpm: S.bpm };
    const age = performance.now() - CLK.last;
    if (!CLK.last || age > 600) return { txt: "EXT · sin señal", cls: "ext lost", bpm: 0 };
    return { txt: "EXT " + (EXT.bpmShown ? EXT.bpmShown.toFixed(1) : "…"), cls: "ext", bpm: EXT.bpmShown };
  }
  const clkSrcName = () => CLK.port || ((nameOf($("selIn")) || "CTRL IN") + "");

  // ══ BARRA: estado MIDI + clock (clic = Ajustes MIDI) ════════════
  const tm = document.querySelector(".tab-midi");
  const stat = document.createElement("div");
  stat.className = "eu-stat"; stat.title = "MIDI y clock — clic para ajustes (menú MIDI)";
  stat.innerHTML = `<b>MIDI</b><span class="eu-leds"></span><i></i><b>CLOCK</b><span class="ck" id="euCk">INT</span>`;
  if (tm) {
    const leds = tm.querySelector(".led-grp");
    if (leds) stat.querySelector(".eu-leds").appendChild(leds);
    tm.parentNode.insertBefore(stat, tm);
    tm.style.display = "none";
  }
  stat.onclick = () => open("midi");
  function renderStat() {
    const c = clkState(), el = $("euCk");
    if (!el) return;
    el.textContent = c.txt; el.className = "ck " + c.cls;
    stat.title = `MIDI OUT: ${nameOf($("selOut")) || "—"} · CTRL IN: ${nameOf($("selIn")) || "—"} · clock ${clkMode() === "ext" ? "externo desde " + clkSrcName() : "interno"}`;
  }

  // ══ AJUSTES: AUDIO / MIDI / CLOCK ═══════════════════════════════
  const css = `
  #euclSet{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(13,13,12,.72)}
  #euclSet.on{display:flex}
  #euclSet .box{width:min(600px,94vw);max-height:90vh;overflow:auto;background:#141412;border:1px solid #2c2a25;border-top:2px solid #00B3A4;padding:18px 22px 14px;color:#F4F1EA;font-family:'Roboto Condensed',sans-serif;zoom:calc(1 / var(--eu-z,1))}
  #euclSet .ttl{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
  #euclSet h2{margin:0;font-size:14px;letter-spacing:.16em;font-weight:600;color:#ECE8DF}
  #euclSet .sub{font:10.5px 'Roboto Mono',monospace;color:#7A766D}
  #euclSet .tabs{display:flex;gap:0;margin:12px 0 4px;border-bottom:1px solid #2c2a25}
  #euclSet .tabs button{background:none;border:none;border-bottom:2px solid transparent;color:#8A867C;font:600 12px 'Roboto Condensed',sans-serif;letter-spacing:.16em;padding:7px 16px 6px;cursor:pointer}
  #euclSet .tabs button.on{color:#F4F1EA;border-bottom-color:#00B3A4}
  #euclSet .pg{display:none}#euclSet .pg.on{display:block}
  #euclSet h3{margin:14px 0 6px;font-size:10.5px;letter-spacing:.2em;color:#7A766D;font-weight:600}
  #euclSet .r{display:grid;grid-template-columns:150px 1fr;align-items:center;gap:10px;margin:7px 0;font-size:12px;letter-spacing:.06em;color:#B5B0A5}
  #euclSet .r .l{display:block}
  #euclSet .seg{justify-self:start}
  #euclSet .r small{display:block;margin-top:2px;font:10px 'Roboto Mono',monospace;color:#7A766D;letter-spacing:0}
  #euclSet select,#euclSet input[type=number]{background:#0d0d0c;color:#F4F1EA;border:1px solid #2c2a25;padding:6px 8px;font:12px 'Roboto Mono',monospace;max-width:none;width:100%}
  #euclSet input[type=number]{width:80px;text-align:left}
  #euclSet .info{font:11px 'Roboto Mono',monospace;color:#A8E6DF;line-height:1.7;background:#0d0d0c;border:1px solid #242420;padding:8px 10px;margin-top:8px}
  #euclSet .tip{font:10.5px 'Roboto Mono',monospace;color:#7A766D;line-height:1.6;margin-top:8px}
  #euclSet .warn{font-size:11px;color:#E0A33A;margin-top:6px;min-height:14px}
  #euclSet .row{display:flex;gap:8px;justify-content:flex-end;margin-top:14px}
  #euclSet button.b{background:transparent;color:#F4F1EA;border:1px solid #3a3832;padding:7px 14px;font:600 11px 'Roboto Condensed',sans-serif;letter-spacing:.16em;cursor:pointer}
  #euclSet button.b.pri{border-color:#00B3A4;color:#00B3A4}
  #euclSet button.b:hover{background:#26241f}
  #euclSet .seg{display:inline-flex;border:1px solid #3a3832}
  #euclSet .seg button{background:#1B1A17;border:none;color:#8A867C;font:600 11px 'Roboto Condensed',sans-serif;letter-spacing:.14em;padding:7px 16px;cursor:pointer}
  #euclSet .seg button+button{border-left:1px solid #3a3832}
  #euclSet .seg button.on{background:rgba(0,179,164,.14);color:#00B3A4}
  #euclSet .seg.ext button.on{background:rgba(224,163,58,.14);color:#E0A33A}
  #euclSet .lamp{display:inline-block;width:8px;height:8px;border-radius:50%;background:#36332C;margin-right:8px;vertical-align:middle}
  #euclSet .lamp.ok{background:#00B3A4}#euclSet .lamp.lost{background:#E5533D}
  #euclSet .es-sig{text-align:center;color:#7A766D;font-size:12px;margin-top:10px}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const box = document.createElement("div");
  box.id = "euclSet";
  box.innerHTML = `<div class="box">
    <div class="ttl"><h2>AJUSTES</h2><div class="sub" id="esVer">EUCL</div></div>
    <div class="tabs"><button data-p="audio">AUDIO</button><button data-p="midi">MIDI</button><button data-p="clock">CLOCK</button></div>

    <div class="pg" data-p="audio">
      <label class="r"><span class="l">SALIDA</span><select id="esSink"></select></label>
      <div style="text-align:right"><button class="b" id="esNames" style="display:none;padding:4px 10px">VER NOMBRES DE LAS SALIDAS</button></div>
      <label class="r"><span class="l">BUFFER</span><select id="esBuf">
        <option value="0">Auto (bajo)</option><option value="128">128 muestras</option><option value="256">256 muestras</option>
        <option value="512">512 muestras</option><option value="1024">1024 muestras</option><option value="2048">2048 muestras</option></select></label>
      <label class="r"><span class="l">FRECUENCIA</span><select id="esRate">
        <option value="0">Auto (la del dispositivo)</option><option value="44100">44,1 kHz</option><option value="48000">48 kHz</option><option value="96000">96 kHz</option></select></label>
      <div class="warn" id="esWarn"></div>
      <div class="info" id="esAudio">—</div>
    </div>

    <div class="pg" data-p="midi">
      <h3>PUERTOS</h3>
      <label class="r" id="esRowOut"><span class="l">MIDI OUT<small>notas, CC y clock</small></span></label>
      <label class="r" id="esRowIn"><span class="l">CTRL IN<small>CC, Program Change y clock</small></span></label>
      <label class="r" id="esRowIn2"><span class="l">MOD IN<small>matriz CC</small></span></label>
      <label class="r" id="esRowOfs"><span class="l">OFFSET OUT<small>ms, negativo = antes</small></span></label>
      <div class="row" style="justify-content:space-between;margin-top:6px"><span class="warn" id="esMidiSt" style="margin:0"></span><button class="b" id="esScan">BUSCAR DISPOSITIVOS</button></div>
      <div class="info" id="esMidi">—</div>
    </div>

    <div class="pg" data-p="clock">
      <div class="r"><span class="l">FUENTE</span><span class="seg" id="esClkSeg"><button data-v="int">INTERNO</button><button data-v="ext">EXTERNO</button></span></div>
      <label class="r"><span class="l">ENTRADA DE CLOCK<small>24 PPQN, Start/Stop/Continue, SPP</small></span><select id="esClkPort"></select></label>
      <div class="r"><span class="l">CLOCK OUT<small>por MIDI OUT · en EXT reenvía (thru)</small></span><span class="seg" id="esClkOut"><button data-v="0">OFF</button><button data-v="1">ON</button></span></div>
      <div class="info" id="esClk">—</div>
      <div class="tip">Desde Ableton: Preferencias → Link, Tempo y MIDI → en la salida <b>EUCL</b> activa <b>Clock</b> (Sync).
        Aquí elige ENTRADA DE CLOCK = EUCL (virtual) y FUENTE = EXTERNO. Con START de Live, EUCL arranca; con STOP se pausa y sigue en su sitio.</div>
    </div>

    <div class="row"><button class="b pri" id="esApply" style="display:none">APLICAR Y RECARGAR</button><button class="b" id="esClose">CERRAR</button></div>
    <div class="es-sig">ž</div></div>`;
  document.body.appendChild(box);

  // los selectores MIDI de la web se mudan aquí (mismos elementos: la web sigue usándolos igual)
  const moveInto = (rowId, el) => { if (el && $(rowId)) $(rowId).appendChild(el); };
  moveInto("esRowOut", $("selOut")); moveInto("esRowIn", $("selIn")); moveInto("esRowIn2", $("selIn2"));
  if ($("midiOfs")) moveInto("esRowOfs", $("midiOfs"));
  if ($("midiSt")) $("esMidiSt").appendChild($("midiSt"));
  ["selOut", "selIn", "selIn2"].forEach((id) => { const e = $(id); if (e) e.classList.remove("dev-sel"); });

  const cfg = (() => { try { return JSON.parse(lsGet("eucl.app.audio", "{}")) || {}; } catch (e) { return {}; } })();
  const saveCfg = () => lsSet("eucl.app.audio", JSON.stringify(cfg));
  const loaded = { buffer: cfg.buffer || 0, rate: cfg.rate || 0 };
  let midiStat = null, sinks = [];
  A.onStat((s) => { midiStat = s; if (box.classList.contains("on")) renderMidi(); });
  A.info().then((i) => { $("esVer").textContent = `app v${i.version} · web ${i.web} · Chrome ${String(i.chrome).split(".")[0]}`; });

  async function fillSinks() {
    const sel = $("esSink");
    let devs = [];
    try { devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput"); } catch (e) {}
    sinks = devs.filter((d) => d.deviceId !== "default" && d.deviceId !== "communications").map((d, i) => ({ id: d.deviceId, label: d.label || "Salida " + (i + 1) }));
    sel.innerHTML = `<option value="">Salida del sistema</option>` + sinks.map((d) => `<option value="${esc(d.id)}">${esc(d.label)}</option>`).join("");
    sel.value = cfg.sink || "";
    if (sel.value !== (cfg.sink || "")) sel.value = "";
    $("esNames").style.display = devs.some((d) => !d.label) ? "" : "none";   // macOS da los nombres tras permitir el micro una vez
    changed();
  }
  async function askNames() {
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); } catch (e) {}
    fillSinks();
  }
  function renderAudio() {
    const c = window.__euclCtx, el = $("esAudio");
    if (!c) { el.textContent = "El audio arranca al pulsar PLAY."; return; }
    const ms = (x) => (x ? (x * 1000).toFixed(1) + " ms" : "—");
    el.innerHTML = `estado: ${c.state} · ${c.sampleRate} Hz<br>latencia base: ${ms(c.baseLatency)} · latencia de salida: ${ms(c.outputLatency)}`;
  }
  function renderMidi() {
    const m = window.__euclMidi;
    const outs = m ? [...m.access.outputs.values()].map((p) => p.name) : [];
    const ins = m ? [...m.access.inputs.values()].map((p) => p.name) : [];
    let s = `puertos virtuales: EUCL (entrada y salida, Ableton los ve)<br>salidas: ${esc(outs.join(" · ") || "—")}<br>entradas: ${esc(ins.join(" · ") || "—")}`;
    if (midiStat && midiStat.n) s += `<br>precisión EUCL virtual: ${midiStat.mean.toFixed(2)} ms (máx ${midiStat.max.toFixed(2)})`;
    $("esMidi").innerHTML = s;
  }
  function fillClkPorts() {
    const sel = $("esClkPort"), m = window.__euclMidi;
    const ins = m ? [...m.access.inputs.values()].map((p) => p.name) : [];
    const list = [...new Set([...ins, ...(CLK.port ? [CLK.port] : [])])];
    sel.innerHTML = `<option value="">La misma que CTRL IN</option>` + list.map((n) => `<option value="${esc(n)}">${esc(n)}${ins.includes(n) ? "" : " (no conectada)"}</option>`).join("");
    sel.value = CLK.port;
  }
  function renderClock() {
    const mode = clkMode();
    $("esClkSeg").classList.toggle("ext", mode === "ext");
    $("esClkSeg").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === mode));
    $("esClkOut").querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === (S.clkOut ? "1" : "0")));
    const age = performance.now() - CLK.last, rx = CLK.last && age < 600;
    const src = esc(clkSrcName());
    let s = `<span class="lamp ${rx ? "ok" : mode === "ext" ? "lost" : ""}"></span>`;
    s += rx ? `recibiendo clock de ${src} · ${EXT.bpmShown ? EXT.bpmShown.toFixed(1) + " BPM" : "midiendo…"}` : `sin clock en ${src}`;
    s += `<br>reloj en uso: ${mode === "ext" ? "EXTERNO (sigue al clock que entra)" : "INTERNO · " + Math.round(S.bpm) + " BPM"}`;
    if (!CLK.port && !nameOf($("selIn"))) s += `<br><span style="color:#E0A33A">elige una entrada: CTRL IN (pestaña MIDI) o una entrada de clock propia</span>`;
    $("esClk").innerHTML = s;
  }
  function needReload() { return (cfg.buffer || 0) !== loaded.buffer || (cfg.rate || 0) !== loaded.rate; }
  function renderReload() {
    const need = needReload();
    $("esApply").style.display = need ? "" : "none";
    $("esWarn").textContent = need ? "Buffer y frecuencia se aplican al recargar: guarda antes tu preset (el patrón en curso se pierde)." : "";
  }
  let page = lsGet("eucl.app.setPage", "audio");
  function showPage(p) {
    page = p; lsSet("eucl.app.setPage", p);
    box.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("on", b.dataset.p === p));
    box.querySelectorAll(".pg").forEach((g) => g.classList.toggle("on", g.dataset.p === p));
  }
  async function open(p) {
    showPage(p || page);
    await fillSinks();
    $("esBuf").value = String(cfg.buffer || 0);
    $("esRate").value = String(cfg.rate || 0);
    fillClkPorts(); renderAudio(); renderMidi(); renderClock(); renderReload();
    box.classList.add("on");
  }
  const close = () => box.classList.remove("on");
  box.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => showPage(b.dataset.p)));
  async function setSink(id) {
    cfg.sink = id || ""; saveCfg();
    const c = window.__euclCtx;
    if (c && c.setSinkId) { try { await c.setSinkId(cfg.sink); $("esWarn").textContent = ""; } catch (err) { $("esWarn").textContent = "No se pudo usar esa salida: " + err.message; } }
    if ($("esSink").value !== cfg.sink) $("esSink").value = cfg.sink;
    renderAudio(); changed();
  }
  $("esSink").onchange = (e) => setSink(e.target.value);
  $("esBuf").onchange = (e) => { cfg.buffer = +e.target.value || 0; saveCfg(); renderReload(); changed(); };
  $("esRate").onchange = (e) => { cfg.rate = +e.target.value || 0; saveCfg(); renderReload(); changed(); };
  $("esNames").onclick = askNames;
  $("esApply").onclick = () => A.relaunch();
  $("esClose").onclick = close;
  $("esScan").onclick = () => { window.refreshMIDI && window.refreshMIDI(); setTimeout(() => { renderMidi(); fillClkPorts(); }, 300); };
  $("esClkSeg").onclick = (e) => { const v = e.target.dataset && e.target.dataset.v; if (v) { setClock(v); renderClock(); } };
  $("esClkOut").onclick = (e) => { const v = e.target.dataset && e.target.dataset.v; if (v && (v === "1") !== !!S.clkOut) { window.toggleClkOut(); renderClock(); } };
  function setClkPort(name) { CLK.port = name || ""; lsSet("eucl.app.clkPort", CLK.port); CLK.last = 0; bindClock(); fillClkPorts(); renderClock(); changed(); }
  $("esClkPort").onchange = (e) => setClkPort(e.target.value);
  box.addEventListener("click", (e) => { if (e.target === box) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box.classList.contains("on")) close(); });
  A.onOpenSettings(() => open());
  setInterval(() => {
    renderStat();
    if (box.classList.contains("on")) { renderAudio(); if (page === "clock") renderClock(); }
  }, 250);

  // botón AUDIO de la barra (por costumbre): abre los ajustes
  const b = document.createElement("button");
  b.className = "btn"; b.textContent = "AJUSTES"; b.title = "Audio, MIDI y clock (⌘,)"; b.style.marginLeft = "6px";
  b.onclick = () => open();
  stat.parentNode && stat.parentNode.insertBefore(b, stat.nextSibling);

  // ══ MENÚS NATIVOS: estado → app; órdenes del menú → web ═════════
  const selItems = (id) => { const el = $(id); return el ? [...el.options].filter((o) => o.value).map((o) => o.textContent) : []; };
  function menuState() {
    const v = window.EUCLDESK ? window.EUCLDESK.state() : {};
    return {
      sinks: sinks.map((d) => ({ id: d.id, label: d.label })), sink: cfg.sink || "", buffer: cfg.buffer || 0, rate: cfg.rate || 0,
      outs: selItems("selOut"), ins: selItems("selIn"),
      out: nameOf($("selOut")), ctrlIn: nameOf($("selIn")), modIn: nameOf($("selIn2")),
      clk: clkMode(), clkPort: CLK.port, clkOut: !!S.clkOut,
      desk: !!v.desk, dock: !!v.dock, fit: !!v.fit, tab: (document.querySelector(".tab.on") || {}).dataset?.tab || "tabTracks",
      playing: !!S.playing,
    };
  }
  let mt = 0, lastSent = "";
  function changed() {
    clearTimeout(mt);
    mt = setTimeout(() => { const s = JSON.stringify(menuState()); if (s !== lastSent) { lastSent = s; A.menuState && A.menuState(JSON.parse(s)); } }, 60);
  }
  window.addEventListener("eucl-view", changed);
  const _tab = window.setTab;
  if (typeof _tab === "function") window.setTab = function () { const r = _tab.apply(this, arguments); changed(); return r; };
  function pickPort(sel, name) {
    const el = $(sel); if (!el) return;
    const opt = name ? [...el.options].find((o) => o.textContent === name && o.value) : el.options[0];
    if (!opt) return;
    el.value = opt.value; window[SEL[sel]]();
  }
  const CMD = {
    settings: (p) => open(p),
    sink: (id) => setSink(id),
    buffer: (v) => { cfg.buffer = +v || 0; saveCfg(); open("audio"); },
    rate: (v) => { cfg.rate = +v || 0; saveCfg(); open("audio"); },
    out: (n) => pickPort("selOut", n), ctrlIn: (n) => pickPort("selIn", n), modIn: (n) => pickPort("selIn2", n),
    clk: (v) => setClock(v), clkPort: (n) => setClkPort(n),
    clkOut: (on) => { if (!!on !== !!S.clkOut) window.toggleClkOut(); },
    scan: () => window.refreshMIDI && window.refreshMIDI(),
    play: () => window.togglePlay && window.togglePlay(),
    view: (kv) => window.EUCLDESK && window.EUCLDESK.set(kv.k, kv.v),
    tab: (id) => window.setTab && window.setTab(id),
    presetSave: () => window.savePreset && window.savePreset(),
    presetUpdate: () => window.updateActivePreset && window.updateActivePreset(),
    presetList: () => window.togglePresetList && window.togglePresetList(),
    presetExport: () => window.exportPreset && window.exportPreset(),
    presetImport: () => { const i = document.querySelector('.presets-bar input[type=file]'); if (i) i.click(); },
  };
  if (A.onMenu) A.onMenu((c) => { const f = CMD[c && c.cmd]; if (f) { try { f(c.v); } catch (e) { console.warn("menú", c, e); } } changed(); });

  // ── arranque: reloj recordado + estado inicial de los menús ──
  const savedClk = lsGet("eucl.app.clkMode", "");
  if (savedClk && $("clkMode") && $("clkMode").value !== savedClk) setClock(savedClk);
  if (window.__euclMidi && window.popMIDI) window.popMIDI();   // MIDI ya listo antes de cargar esto: recuperar puertos guardados
  fillSinks();
  if (typeof midiIn !== "undefined" && midiIn && window.selectIn) window.selectIn();   // engancha el onMsg con el filtro de clock
  changed();
})();
