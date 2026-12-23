(function () {
  if (window.DentiXrayZoom) return;

  const MIN_SCALE = 1;
  const MAX_SCALE = 6;
  const STEP = 0.4;

  let overlay = null;
  let stage = null;
  let imgEl = null;
  let infoEl = null;
  let voiceBtn = null;
  let voiceStatusEl = null;

  let scale = 1;
  let tx = 0;
  let ty = 0;
  let pointers = new Map();
  let startDist = 0;
  let startScale = 1;
  let dragStart = null;
  let lastTap = 0;

  let rec = null;
  let listening = false;

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  function ensureUI() {
    if (overlay) return;
    const style = document.createElement('style');
    style.textContent = `
      .dxz-overlay{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.95);display:none;flex-direction:column;font-family:system-ui,-apple-system,sans-serif;color:#fff;user-select:none;-webkit-user-select:none}
      .dxz-overlay.open{display:flex}
      .dxz-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:rgba(15,23,42,0.92);border-bottom:1px solid rgba(255,255,255,0.12);flex-wrap:wrap}
      .dxz-group{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      .dxz-btn{border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#fff;border-radius:10px;padding:7px 12px;font-size:13px;font-weight:600;cursor:pointer;line-height:1}
      .dxz-btn:hover{background:rgba(255,255,255,0.2)}
      .dxz-btn.listening{background:#e11d48;border-color:#fb7185}
      .dxz-info{font-size:12px;color:#cbd5e1;min-width:48px;text-align:center}
      .dxz-stage{flex:1;position:relative;overflow:hidden;touch-action:none;display:flex;align-items:center;justify-content:center;cursor:grab}
      .dxz-stage:active{cursor:grabbing}
      .dxz-img{max-width:95vw;max-height:82vh;object-fit:contain;transform-origin:center center;transition:transform 0.08s ease-out;pointer-events:none}
      .dxz-status{padding:8px 14px;text-align:center;font-size:12px;color:#e2e8f0;background:rgba(15,23,42,0.9);border-top:1px solid rgba(255,255,255,0.1)}
    `;
    document.head.appendChild(style);

    overlay = document.createElement('div');
    overlay.className = 'dxz-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Visor de radiografía con zoom');
    overlay.innerHTML = `
      <div class="dxz-bar">
        <div class="dxz-group">
          <button type="button" class="dxz-btn" data-dxz="out" title="Disminuir zoom">− Alejar</button>
          <span class="dxz-info" id="dxzZoomLevel">100%</span>
          <button type="button" class="dxz-btn" data-dxz="in" title="Agrandar zoom">+ Acercar</button>
          <button type="button" class="dxz-btn" data-dxz="reset" title="Tamaño normal">100%</button>
        </div>
        <div class="dxz-group">
          <button type="button" class="dxz-btn" id="dxzVoiceBtn" data-dxz="voice" title="Controlar zoom por voz">🎙 Voz</button>
          <button type="button" class="dxz-btn" data-dxz="close" title="Cerrar visor">✕ Cerrar</button>
        </div>
      </div>
      <div class="dxz-stage" id="dxzStage">
        <img class="dxz-img" id="dxzImg" alt="Radiografía o fotografía clínica" draggable="false" />
      </div>
      <div class="dxz-status" id="dxzStatus">Usa dos dedos, el scroll del mouse o el botón Voz: “agrandar”, “disminuir”, “normal”.</div>
    `;
    document.body.appendChild(overlay);

    stage = overlay.querySelector('#dxzStage');
    imgEl = overlay.querySelector('#dxzImg');
    infoEl = overlay.querySelector('#dxzZoomLevel');
    voiceBtn = overlay.querySelector('#dxzVoiceBtn');
    voiceStatusEl = overlay.querySelector('#dxzStatus');

    overlay.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dxz]');
      if (!btn) return;
      const action = btn.dataset.dxz;
      if (action === 'in') setScale(scale + STEP);
      else if (action === 'out') setScale(scale - STEP);
      else if (action === 'reset') reset();
      else if (action === 'voice') toggleVoice();
      else if (action === 'close') close();
    });

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      setScale(scale + (e.deltaY < 0 ? STEP : -STEP));
    }, { passive: false });

    const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

    stage.addEventListener('pointerdown', (e) => {
      stage.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        startDist = dist(a, b);
        startScale = scale;
        dragStart = null;
      } else if (pointers.size === 1) {
        const now = Date.now();
        if (now - lastTap < 280) {
          if (scale > 1) reset();
          else setScale(2.2);
          lastTap = 0;
          return;
        }
        lastTap = now;
        if (scale > 1) {
          dragStart = { x: e.clientX - tx, y: e.clientY - ty };
        }
      }
    });

    stage.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, e);
      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        if (startDist > 0) setScale(startScale * (dist(a, b) / startDist));
      } else if (pointers.size === 1 && dragStart && scale > 1) {
        tx = e.clientX - dragStart.x;
        ty = e.clientY - dragStart.y;
        apply();
      }
    });

    const endPtr = (e) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) startDist = 0;
      if (pointers.size === 0) dragStart = null;
    };
    stage.addEventListener('pointerup', endPtr);
    stage.addEventListener('pointercancel', endPtr);

    document.addEventListener('keydown', (e) => {
      if (!overlay.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      else if (e.key === '+' || e.key === '=') setScale(scale + STEP);
      else if (e.key === '-') setScale(scale - STEP);
      else if (e.key === '0') reset();
    });
  }

  function apply() {
    if (!imgEl || !infoEl) return;
    if (scale <= 1.01) {
      scale = 1;
      tx = 0;
      ty = 0;
    }
    imgEl.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    infoEl.textContent = `${Math.round(scale * 100)}%`;
  }

  function setScale(next) {
    scale = clamp(next, MIN_SCALE, MAX_SCALE);
    apply();
  }

  function reset() {
    scale = 1;
    tx = 0;
    ty = 0;
    apply();
  }

  function setStatus(msg) {
    if (voiceStatusEl) voiceStatusEl.textContent = msg;
  }

  function handleVoiceCommand(raw) {
    if (!raw || !overlay || !overlay.classList.contains('open')) return false;
    const p = String(raw).toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/(agrand|acerc|aument|zoom mas|mas grande|ampli)/.test(p)) {
      setScale(scale + 0.6);
      setStatus(`Zoom aumentado a ${Math.round(scale * 100)}%`);
      return true;
    }
    if (/(disminu|alej|achic|zoom menos|mas peque|reduc)/.test(p)) {
      setScale(scale - 0.6);
      setStatus(`Zoom reducido a ${Math.round(scale * 100)}%`);
      return true;
    }
    if (/(restablec|normal|reinici|tamano original|cien por ciento|100)/.test(p)) {
      reset();
      setStatus('Zoom restablecido al 100%');
      return true;
    }
    if (/(cerrar|salir)/.test(p)) {
      close();
      return true;
    }
    return false;
  }

  function mapError(code) {
    const map = {
      'not-allowed': 'Permiso de micrófono denegado. Habilítalo en el navegador.',
      'service-not-allowed': 'El navegador bloqueó el reconocimiento de voz (usa HTTPS).',
      'audio-capture': 'No se encontró un micrófono disponible.',
      'no-speech': 'No se detectó voz. Intenta nuevamente.',
      'network': 'Error de red en el servicio de voz.'
    };
    return map[code] || `Error de voz (${code}). Intenta nuevamente.`;
  }

  function stopVoice(keepStatus) {
    listening = false;
    if (voiceBtn) {
      voiceBtn.classList.remove('listening');
      voiceBtn.textContent = '🎙 Voz';
    }
    if (rec) {
      try { rec.stop(); } catch (_) {}
      rec = null;
    }
    if (!keepStatus) setStatus('Usa dos dedos, el scroll del mouse o el botón Voz: “agrandar”, “disminuir”, “normal”.');
  }

  function toggleVoice() {
    if (listening) { stopVoice(false); return; }
    if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
      setStatus('El micrófono requiere HTTPS o localhost.');
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setStatus('Tu navegador no soporta reconocimiento de voz. Prueba Chrome o Edge.');
      return;
    }
    rec = new SR();
    rec.lang = 'es-PE';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => {
      listening = true;
      voiceBtn.classList.add('listening');
      voiceBtn.textContent = '⏹ Escuchando…';
      setStatus('Di: “agrandar”, “disminuir”, “normal” o “cerrar”…');
    };
    rec.onresult = (e) => {
      const phrase = e.results[0][0].transcript;
      if (!handleVoiceCommand(phrase)) {
        setStatus(`Escuché “${phrase}”. Prueba: “agrandar”, “disminuir” o “normal”.`);
      }
    };
    rec.onerror = (e) => {
      setStatus(mapError(e.error));
      stopVoice(true);
    };
    rec.onend = () => stopVoice(true);
    try {
      rec.start();
    } catch (err) {
      setStatus(`No se pudo iniciar el micrófono (${err.name}).`);
      stopVoice(true);
    }
  }

  function open(src, alt) {
    if (!src) return;
    ensureUI();
    imgEl.src = src;
    imgEl.alt = alt || 'Radiografía o fotografía clínica';
    reset();
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function close() {
    stopVoice(false);
    if (!overlay) return;
    overlay.classList.remove('open');
    document.body.style.overflow = '';
  }

  window.DentiXrayZoom = {
    open,
    close,
    reset,
    zoomIn: () => setScale(scale + STEP),
    zoomOut: () => setScale(scale - STEP),
    handleVoiceCommand,
    isOpen: () => Boolean(overlay && overlay.classList.contains('open'))
  };
})();
