# EUCL app — cambios

## v0.3.1 — 2026-12-21
- Sin salto de audio al cambiar el tamaño de la ventana: la escala se calcula al soltar la ventana, en pasos cortos (el
  secuenciador sigue entre paso y paso; antes recalculaba la página entera varias veces seguidas y se comía notas) y ya no
  se comprueba cada 2 s (ahora solo cuando el contenido cambia de alto).
- MOD con texto legible: la matriz no se encoge con la escala de las pistas (siempre a 115 %).

## v0.3 — 2026-12-20
- **Vista escritorio** (Ver → Vista escritorio, ⌘1; activada por defecto): las 4 pistas + retornos, comp bus y master a la vez, sin scroll.
  Cabecera más baja, presets en la fila de pestañas, MIDI en el menú. **Ajustar a la ventana** (⌘0): la escala se calcula sola
  según el tamaño de la ventana (más pequeña en un portátil, más grande en un monitor grande) y se recalcula al cambiar de preset.
- **Matriz MOD abajo** (⌘⇧M): pistas y matriz CC a la vez (pensado para pantallas grandes).
- **Clock externo en Ajustes → CLOCK** (y menú MIDI): fuente INTERNO / EXTERNO (se recuerda al abrir), **entrada de clock propia**
  (cualquier entrada, p. ej. EUCL virtual desde Ableton, o "la misma que CTRL IN" como antes), CLOCK OUT, indicador de señal y BPM recibido.
  Con una entrada de clock propia, el clock que llegue por CTRL IN se ignora (nunca dos relojes a la vez).
- **Menús nativos**: Presets (⌘S, ⌘⇧S, ⌘L, ⌘E, ⌘O), Audio (salida, buffer, frecuencia), MIDI (MIDI OUT, CTRL IN, MOD IN, clock interno/externo ⌘K,
  entrada de clock, enviar clock, buscar dispositivos), Ver (vista, escala, MOD abajo, pestañas ⌘2/⌘3). Marcan siempre el estado actual.
- Ajustes en pestañas AUDIO / MIDI / CLOCK; los selectores MIDI se mudan ahí. En la barra queda el estado: LEDs MIDI + CLOCK INT/EXT y BPM.

## v0.2.1 — 2026-11-18
- MIDI nativo (CoreMIDI) para todo: además del puerto virtual EUCL aparecen todas las salidas y entradas del Mac (interfaces, IAC, Ableton, Maschine…). Antes solo se veía el virtual porque dependía del Web MIDI de Chrome.
- Las salidas físicas también van por el scheduler de tiempo real (misma precisión que el virtual).
- Puertos que se conectan o desconectan aparecen solos (cada 2 s).
- Web v2.2: sidechain KICK o FANTASMA (1/1, 1/2, 1/4), filtro de master 24 dB, OUTPUT del saturador, salas con DECAY y PRE (Room 1 s, Hall 3,5 s, Cathedral 8 s hasta 20 s), TIME del delay con snap a subdivisiones, bitcrusher nuevo (BITS/RATE/MIX), kick con SW REL/SW AMT, CLICK, C.TONE y sub-capa RUMBLE.

## v0.2 (2026-11-18) — motor Chrome
- La app pasa de Safari/WKWebView (JUCE, `../app/`) a Electron (Chrome 140): el audio de Safari se iba haciendo lento y con glitches.
- Panel **Ajustes de audio y MIDI** (⌘, / botón AUDIO): salida de audio, buffer, frecuencia, latencias; info MIDI y precisión.
- Puertos virtuales EUCL con scheduler de tiempo real en hilo propio (jitter de clock 0,16 ms en prueba).
- Web MIDI nativo de Chrome para hardware; puertos recordados por nombre.

## v0.1.1 / v0.1 — ver ../app/CHANGELOG.md (versión WKWebView)
