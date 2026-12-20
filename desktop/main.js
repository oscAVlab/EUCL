// EUCL desktop (osc[AV]lab) — la web de EUCL con el motor de Chrome (Electron):
// salida de audio y buffer elegibles, Web MIDI nativo de Chrome y puertos virtuales "EUCL".
"use strict";
const { app, BrowserWindow, protocol, session, ipcMain, Menu, powerSaveBlocker, shell, net } = require("electron");
const path = require("path"), fs = require("fs"), url = require("url");
const { MidiScheduler, epochNow } = require("./scheduler");

const APP_VERSION = require("./package.json").version.replace(/\.0$/, "");
const WWW = path.join(__dirname, "www");
const VNAME = "EUCL";

app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
protocol.registerSchemesAsPrivileged([{ scheme: "eucl", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

let win = null, sched = null, vin = null, inWanted = false;
const webVersion = (() => { try { return fs.readFileSync(path.join(WWW, "web-version.txt"), "utf8").trim(); } catch (e) { return "?"; } })();

// ── ventana: recordar posición/tamaño ──
const stateFile = () => path.join(app.getPath("userData"), "ventana.json");
const loadBounds = () => { try { return JSON.parse(fs.readFileSync(stateFile(), "utf8")); } catch (e) { return { width: 1440, height: 920 }; } };
const saveBounds = () => { try { if (win) fs.writeFileSync(stateFile(), JSON.stringify(win.getBounds())); } catch (e) {} };

// ── index.html de la web con fuentes locales y los scripts de la app ──
function patchedIndex() {
  let html = fs.readFileSync(path.join(WWW, "index.html"), "utf8");
  html = html.replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link href="fonts.css" rel="stylesheet">');
  html = html.replace(/<link rel="preconnect"[^>]*>/g, "");
  html = html.replace(/<head>/i, '<head>\n<script src="app-bridge.js"></script>');
  html = html.replace(/<\/head>/i, '<link href="escritorio.css" rel="stylesheet">\n</head>');
  const i = html.lastIndexOf("</body>");
  return html.slice(0, i) + '<script src="escritorio.js"></script>\n<script src="app-overrides.js"></script>\n' + html.slice(i);
}
const MIME = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", woff2: "font/woff2", png: "image/png", json: "application/json" };

function createWindow() {
  const b = loadBounds();
  win = new BrowserWindow({
    ...b, minWidth: 900, minHeight: 600, backgroundColor: "#0d0d0c",
    title: `EUCL · Seq Euclidean x4 · osc[AV]lab`,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.on("close", saveBounds);
  win.on("closed", () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url: u }) => { if (/^https?:/.test(u)) shell.openExternal(u); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, u) => { if (/^https?:/.test(u)) { e.preventDefault(); shell.openExternal(u); } });
  win.loadURL("eucl://app/index.html");
}

// ── menús: Audio / MIDI / Presets / Ver, construidos con el estado que manda la web ──
let ui = null;   // último estado de la web (puertos, salida de audio, clock, vista…)
const cmd = (c, v) => () => win && win.webContents.send("menu-cmd", { cmd: c, v });
const short = (n) => (n.length > 48 ? n.slice(0, 46) + "…" : n);
function portMenu(list, cur, c, none) {
  const items = [{ label: none, type: "radio", checked: !cur, click: cmd(c, "") }];
  (list || []).forEach((n) => items.push({ label: short(n), type: "radio", checked: n === cur, click: cmd(c, n) }));
  return items;
}
function buildMenu() {
  const s = ui || { sinks: [], outs: [], ins: [], clk: "int", desk: true, fit: true, dock: false, buffer: 0, rate: 0, sink: "" };
  const bufs = [[0, "Auto (bajo)"], [128, "128 muestras"], [256, "256 muestras"], [512, "512 muestras"], [1024, "1024 muestras"], [2048, "2048 muestras"]];
  const rates = [[0, "Auto (la del dispositivo)"], [44100, "44,1 kHz"], [48000, "48 kHz"], [96000, "96 kHz"]];
  const clkIns = [...new Set([...(s.ins || []), ...(s.clkPort ? [s.clkPort] : [])])];
  const tpl = [
    { label: "EUCL", submenu: [
      { label: `EUCL · app v${APP_VERSION} · web ${webVersion}`, enabled: false },
      { type: "separator" },
      { label: "Ajustes…", accelerator: "CmdOrCtrl+,", click: cmd("settings") },
      { type: "separator" }, { role: "hide", label: "Ocultar EUCL" }, { role: "hideOthers", label: "Ocultar otros" }, { type: "separator" },
      { role: "quit", label: "Salir de EUCL" } ] },
    { label: "Edición", submenu: [{ role: "undo", label: "Deshacer" }, { role: "redo", label: "Rehacer" }, { type: "separator" }, { role: "cut", label: "Cortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Pegar" }, { role: "selectAll", label: "Seleccionar todo" }] },
    { label: "Presets", submenu: [
      { label: "Guardar como nuevo", accelerator: "CmdOrCtrl+S", click: cmd("presetSave") },
      { label: "Actualizar el activo", accelerator: "CmdOrCtrl+Shift+S", click: cmd("presetUpdate") },
      { label: "Lista de presets", accelerator: "CmdOrCtrl+L", click: cmd("presetList") },
      { type: "separator" },
      { label: "Exportar a archivo…", accelerator: "CmdOrCtrl+E", click: cmd("presetExport") },
      { label: "Importar archivo…", accelerator: "CmdOrCtrl+O", click: cmd("presetImport") } ] },
    { label: "Audio", submenu: [
      { label: "Salida", submenu: [{ label: "Salida del sistema", type: "radio", checked: !s.sink, click: cmd("sink", "") },
        ...(s.sinks || []).map((d) => ({ label: short(d.label), type: "radio", checked: d.id === s.sink, click: cmd("sink", d.id) }))] },
      { label: "Buffer", submenu: bufs.map(([v, l]) => ({ label: l, type: "radio", checked: (s.buffer || 0) === v, click: cmd("buffer", v) })) },
      { label: "Frecuencia", submenu: rates.map(([v, l]) => ({ label: l, type: "radio", checked: (s.rate || 0) === v, click: cmd("rate", v) })) },
      { type: "separator" },
      { label: "Ajustes de audio…", click: cmd("settings", "audio") } ] },
    { label: "MIDI", submenu: [
      { label: "MIDI OUT", submenu: portMenu(s.outs, s.out, "out", "Ninguna") },
      { label: "CTRL IN", submenu: portMenu(s.ins, s.ctrlIn, "ctrlIn", "Ninguna") },
      { label: "MOD IN", submenu: portMenu(s.ins, s.modIn, "modIn", "Ninguna") },
      { type: "separator" },
      { label: "Clock interno", type: "radio", checked: s.clk !== "ext", click: cmd("clk", "int") },
      { label: "Clock externo", type: "radio", checked: s.clk === "ext", click: cmd("clk", "ext") },
      { label: "Cambiar interno / externo", accelerator: "CmdOrCtrl+K", click: cmd("clk", s.clk === "ext" ? "int" : "ext") },
      { label: "Entrada de clock", submenu: portMenu(clkIns, s.clkPort, "clkPort", "La misma que CTRL IN") },
      { label: "Enviar clock por MIDI OUT", type: "checkbox", checked: !!s.clkOut, click: (it) => cmd("clkOut", it.checked)() },
      { type: "separator" },
      { label: "Buscar dispositivos", click: cmd("scan") },
      { label: "Ajustes de MIDI…", click: cmd("settings", "midi") },
      { label: "Ajustes de clock…", click: cmd("settings", "clock") } ] },
    { label: "Ver", submenu: [
      { label: "Vista escritorio", type: "checkbox", checked: !!s.desk, accelerator: "CmdOrCtrl+1", click: (it) => cmd("view", { k: "desk", v: it.checked })() },
      { label: "Ajustar a la ventana", type: "checkbox", checked: !!s.fit, enabled: !!s.desk, accelerator: "CmdOrCtrl+0", click: (it) => cmd("view", { k: "fit", v: it.checked })() },
      { label: "Matriz MOD abajo", type: "checkbox", checked: !!s.dock, enabled: !!s.desk, accelerator: "CmdOrCtrl+Shift+M", click: (it) => cmd("view", { k: "dock", v: it.checked })() },
      { type: "separator" },
      { label: "Pistas", type: "radio", checked: s.tab !== "tabFx", enabled: !(s.desk && s.dock), accelerator: "CmdOrCtrl+2", click: cmd("tab", "tabTracks") },
      { label: "MOD", type: "radio", checked: s.tab === "tabFx", enabled: !(s.desk && s.dock), accelerator: "CmdOrCtrl+3", click: cmd("tab", "tabFx") },
      { type: "separator" },
      { role: "zoomIn", label: "Ampliar" }, { role: "zoomOut", label: "Reducir" }, { role: "resetZoom", label: "Tamaño real" },
      { type: "separator" },
      { role: "togglefullscreen", label: "Pantalla completa" },
      { role: "reload", label: "Recargar" }, { role: "toggleDevTools", label: "Herramientas de desarrollo" } ] },
    { role: "windowMenu", label: "Ventana" },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(tpl));
}

// ── puertos virtuales "EUCL" ──
function startVirtualMidi() {
  sched = new MidiScheduler({ name: VNAME, onStat: (s) => win && win.webContents.send("midi-stat", s) });
  try {
    const midi = require("@julusian/midi");
    vin = new midi.Input();
    vin.ignoreTypes(true, false, true);   // ignora SysEx y Active Sensing; deja pasar el clock
    vin.on("message", (_dt, msg) => { if (inWanted && win) win.webContents.send("midi-in", [{ d: msg, t: epochNow(), p: "" }]); });
    vin.openVirtualPort(VNAME);
  } catch (e) { console.error("MIDI in virtual:", e); }
  // puertos físicos: CoreMIDI directo (no depende del Web MIDI de Chrome)
  setInterval(pollPorts, 2000); pollPorts();
}
let ports = { outputs: [], inputs: [] };
const hwIn = new Map();   // nombre → Input abierto
function listPorts() {
  const midi = require("@julusian/midi"), r = { outputs: [], inputs: [] };
  try { const o = new midi.Output(); for (let i = 0; i < o.getPortCount(); i++) r.outputs.push(o.getPortName(i)); o.closePort && o.closePort(); } catch (e) {}
  try { const n = new midi.Input(); for (let i = 0; i < n.getPortCount(); i++) r.inputs.push(n.getPortName(i)); n.closePort && n.closePort(); } catch (e) {}
  r.outputs = [...new Set(r.outputs.filter((x) => x && x !== VNAME))];
  r.inputs = [...new Set(r.inputs.filter((x) => x && x !== VNAME))];
  return r;
}
function pollPorts() {
  const r = listPorts();
  if (JSON.stringify(r) === JSON.stringify(ports)) return;
  ports.outputs.filter((x) => !r.outputs.includes(x)).forEach((x) => sched && sched.forget(x));
  ports.inputs.filter((x) => !r.inputs.includes(x)).forEach((x) => setHwIn(x, false));
  ports = r;
  if (win) win.webContents.send("midi-ports", ports);
}
function setHwIn(name, on) {
  const cur = hwIn.get(name);
  if (!on) { if (cur) { try { cur.closePort(); } catch (e) {} hwIn.delete(name); } return; }
  if (cur) return;
  try {
    const midi = require("@julusian/midi"), inp = new midi.Input();
    for (let i = 0; i < inp.getPortCount(); i++) if (inp.getPortName(i) === name) {
      inp.ignoreTypes(true, false, true);
      inp.on("message", (_dt, msg) => { if (win) win.webContents.send("midi-in", [{ d: msg, t: epochNow(), p: name }]); });
      inp.openPort(i); hwIn.set(name, inp); return;
    }
  } catch (e) { console.error("MIDI in", name, e.message); }
}

app.whenReady().then(() => {
  powerSaveBlocker.start("prevent-app-suspension");   // sin App Nap con la ventana detrás de Ableton
  const ses = session.defaultSession;
  const allowed = new Set(["midi", "media", "speaker-selection", "clipboard-sanitized-write", "fullscreen"]);
  ses.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed.has(perm)));
  ses.setPermissionCheckHandler((_wc, perm) => allowed.has(perm));
  ses.setDevicePermissionHandler(() => true);

  protocol.handle("eucl", (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname);
    if (p === "/" || p === "/index.html") return new Response(patchedIndex(), { headers: { "content-type": MIME.html } });
    const file = path.join(WWW, path.basename(p));
    if (!fs.existsSync(file)) return new Response("", { status: 404 });
    const ext = path.extname(file).slice(1);
    return new Response(fs.readFileSync(file), { headers: { "content-type": MIME[ext] || "application/octet-stream" } });
  });

  ipcMain.on("midi-send", (_e, batch) => { if (Array.isArray(batch) && sched) sched.send(batch.filter((m) => Array.isArray(m.d) && m.d.length && m.d.length <= 3 && m.d[0] >= 0x80 && m.d[0] !== 0xf0 && (m.p === undefined || m.p === "" || ports.outputs.includes(m.p)))); });
  ipcMain.on("midi-clear", () => sched && sched.clear());
  ipcMain.on("midi-in-wanted", (_e, on, port) => { if (!port) inWanted = !!on; else if (ports.inputs.includes(port)) setHwIn(port, !!on); });
  ipcMain.handle("midi-ports", () => ports);
  ipcMain.on("reload", () => win && win.webContents.reloadIgnoringCache());
  ipcMain.on("menu-state", (_e, st) => { if (st && typeof st === "object") { ui = st; buildMenu(); } });
  ipcMain.handle("info", () => ({ version: APP_VERSION, web: webVersion, electron: process.versions.electron, chrome: process.versions.chrome }));

  startVirtualMidi();
  buildMenu();
  createWindow();
  if (process.env.EUCL_SELFTEST) require("./tests/selftest")(win, app);
});
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on("activate", () => { if (!win) createWindow(); });
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => { try { vin && vin.closePort(); } catch (e) {} hwIn.forEach((x) => { try { x.closePort(); } catch (e) {} }); if (sched) sched.close(); });
