(function () {
  if (window.__NG_STOR_CAPTCHA_LOADED__) return;
  window.__NG_STOR_CAPTCHA_LOADED__ = true;

  window.addEventListener('keydown', function (e) {
    const key = String(e.key || '').toLowerCase();
    const isF12 = e.key === 'F12' || e.keyCode === 123;
    const isBlocked =
      ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
      (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c')) ||
      ((e.ctrlKey || e.metaKey) && !e.shiftKey && (key === 'u' || key === 's'));
    if (isF12 || isBlocked) {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      return false;
    }
  }, true);

  window.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    e.stopPropagation();
    return false;
  }, true);

  const CAPTCHA_KEY = '__ng_captcha_verified__';
  const CAPTCHA_TTL_MS = 24 * 60 * 60 * 1000;

  function isCaptchaVerified() {
    try {
      const raw = localStorage.getItem(CAPTCHA_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.ts || (Date.now() - Number(parsed.ts)) >= CAPTCHA_TTL_MS) {
        localStorage.removeItem(CAPTCHA_KEY);
        return false;
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function unlockPage() {
    document.documentElement.classList.remove('__ng_cap_locked__');
    const lockStyle = document.getElementById('__ng_cap_lock_style__');
    if (lockStyle) lockStyle.remove();
  }

  if (!window.__NG_CORNER_LOADER_INIT__) {
    window.__NG_CORNER_LOADER_INIT__ = true;
    const frames = ["\u2596", "\u2598", "\u259D", "\u2597"];
    let idx = 0;
    function ensureCornerLoader() {
      let el = document.getElementById('__ng_corner_loader__');
      if (!el && (document.body || document.documentElement)) {
        el = document.createElement('div');
        el.id = '__ng_corner_loader__';
        el.setAttribute('aria-hidden', 'true');
        el.style.cssText = 'position:fixed;top:14px;right:16px;z-index:2147483647;pointer-events:none;user-select:none;-webkit-user-select:none;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:16px;line-height:1;color:#a1a1aa;';
        el.textContent = frames[idx % frames.length];
        (document.body || document.documentElement).appendChild(el);
      }
      return el;
    }
    ensureCornerLoader();
    setInterval(function () {
      const el = ensureCornerLoader();
      if (el) el.textContent = frames[idx++ % frames.length];
    }, 100);
  }

  if (!isCaptchaVerified()) {
    document.documentElement.classList.add('__ng_cap_locked__');
    const lockStyle = document.createElement('style');
    lockStyle.id = '__ng_cap_lock_style__';
    lockStyle.textContent = `
      html.__ng_cap_locked__,
      html.__ng_cap_locked__ body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: 100% !important;
        overflow: hidden !important;
        background: #09090b !important;
      }
      html.__ng_cap_locked__ body > *:not(#__ng_captcha_overlay__):not(#__ng_corner_loader__) {
        display: none !important;
      }
    `;
    (document.head || document.documentElement).appendChild(lockStyle);
  }

  function mount() {
    if (isCaptchaVerified()) {
      unlockPage();
      return;
    }
    if (document.getElementById('__ng_captcha_overlay__')) return;

    const TOTAL_STEPS = 5;
    const MAX_MISSES = 5;
    const STEP = 5;

    let step = 0;
    let misses = 0;
    let current = 0;
    let targetVal = 0;
    let active = false;
    let locked = false;
    let smoothPct = 0;
    let velPct = 0;
    let scaleY = 1;
    let velScaleY = 0;
    let rafId = null;
    let lastTs = 0;

    function pickTarget(prev) {
      let next = 0;
      for (let i = 0; i < 16; i++) {
        next = (Math.floor(Math.random() * 16) + 3) * STEP;
        if (Math.abs(next - prev) >= 15) break;
      }
      return next;
    }
    targetVal = pickTarget(-100);

    const style = document.createElement('style');
    style.id = '__ng_captcha_style__';
    style.textContent = `
      #__ng_captcha_overlay__ {
        position: fixed;
        inset: 0;
        z-index: 2147483640;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: #09090b;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif;
        color: #fafafa;
        transition: opacity 0.2s ease;
        box-sizing: border-box;
      }
      #__ng_captcha_overlay__ * { box-sizing: border-box; }
      .__ng_rs_wrap__ { width: 100%; max-width: 360px; display: flex; flex-direction: column; gap: 12px; }
      .__ng_rs_wrap__.shake { animation: __ng_rs_shake__ 0.28s ease both; }
      @keyframes __ng_rs_shake__ { 20%, 60% { transform: translateX(-4px); } 40%, 80% { transform: translateX(4px); } }
      .__ng_rs_head__ { display: flex; align-items: center; justify-content: space-between; font-size: 14px; color: #a1a1aa; }
      .__ng_rs_val__ { font-variant-numeric: tabular-nums; color: #fafafa; font-weight: 500; }
      .__ng_rs_track__ {
        position: relative; display: flex; align-items: center; height: 40px; width: 100%;
        border-radius: 8px; background: #18181b; overflow: hidden; touch-action: none;
        user-select: none; -webkit-user-select: none; cursor: grab;
      }
      .__ng_rs_track__.dragging { cursor: grabbing; }
      .__ng_rs_fill__ { position: absolute; top: 0; bottom: 0; left: 0; width: 0%; background: rgba(250, 250, 250, 0.15); pointer-events: none; }
      .__ng_rs_ticks__ { position: absolute; inset: 0 8px; pointer-events: none; }
      .__ng_rs_tick__ {
        position: absolute; top: 50%; width: 4px; height: 4px; border-radius: 9999px;
        background: rgba(250, 250, 250, 0.25); transform: translate(-50%, -50%);
      }
      .__ng_rs_tick__.target { width: 6px; height: 6px; background: #22c55e; box-shadow: 0 0 8px rgba(34, 197, 94, 0.8); }
      .__ng_rs_thumb__ {
        position: absolute; top: 50%; left: 0%; width: 6px; height: 20px; border-radius: 2px;
        background: #fafafa; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.45); pointer-events: none;
      }
      .__ng_rs_foot__ { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #71717a; min-height: 16px; }
      .__ng_rs_status__.ok { color: #4ade80; }
      .__ng_rs_status__.err { color: #f87171; }
    `;
    (document.head || document.documentElement).appendChild(style);

    const overlay = document.createElement('div');
    overlay.id = '__ng_captcha_overlay__';
    overlay.innerHTML = `
      <div class="__ng_rs_wrap__" id="__ng_rs_wrap__">
        <div class="__ng_rs_head__">
          <span id="__ng_rs_prompt__">Slide to ${targetVal}</span>
          <span class="__ng_rs_val__" id="__ng_rs_val__">0</span>
        </div>
        <div class="__ng_rs_track__" id="__ng_rs_track__" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="__ng_rs_fill__" id="__ng_rs_fill__"></div>
          <div class="__ng_rs_ticks__" id="__ng_rs_ticks__"></div>
          <div class="__ng_rs_thumb__" id="__ng_rs_thumb__"></div>
        </div>
        <div class="__ng_rs_foot__">
          <span id="__ng_rs_step__">1 / ${TOTAL_STEPS}</span>
          <span class="__ng_rs_status__" id="__ng_rs_status__"></span>
        </div>
      </div>
    `;
    (document.body || document.documentElement).appendChild(overlay);

    const wrapEl = document.getElementById('__ng_rs_wrap__');
    const promptEl = document.getElementById('__ng_rs_prompt__');
    const valEl = document.getElementById('__ng_rs_val__');
    const trackEl = document.getElementById('__ng_rs_track__');
    const fillEl = document.getElementById('__ng_rs_fill__');
    const ticksEl = document.getElementById('__ng_rs_ticks__');
    const thumbEl = document.getElementById('__ng_rs_thumb__');
    const stepEl = document.getElementById('__ng_rs_step__');
    const statusEl = document.getElementById('__ng_rs_status__');

    const tickMap = [];
    for (let v = 0; v <= 100; v += STEP) {
      const dot = document.createElement('span');
      dot.className = '__ng_rs_tick__';
      dot.style.left = `${v}%`;
      ticksEl.appendChild(dot);
      tickMap.push({ v, dot });
    }

    function updateMeta() {
      promptEl.textContent = `Slide to ${targetVal}`;
      valEl.textContent = String(current);
      stepEl.textContent = `${Math.min(step + 1, TOTAL_STEPS)} / ${TOTAL_STEPS}`;
      trackEl.setAttribute('aria-valuenow', String(current));
      for (const item of tickMap) {
        item.dot.classList.toggle('target', item.v === targetVal);
      }
    }

    function tick(ts) {
      if (!lastTs) lastTs = ts;
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;

      const fPos = -700 * (smoothPct - current) - 50 * velPct;
      velPct += (fPos / 0.5) * dt;
      smoothPct += velPct * dt;

      const targetScale = active ? 1.35 : 1;
      const fScale = -500 * (scaleY - targetScale) - 14 * velScaleY;
      velScaleY += (fScale / 0.7) * dt;
      scaleY += velScaleY * dt;

      const clampedPos = Math.max(0, Math.min(100, smoothPct));
      fillEl.style.width = `${clampedPos}%`;
      thumbEl.style.left = `${clampedPos}%`;
      thumbEl.style.transform = `translateX(${-clampedPos}%) translateY(-50%) scaleY(${scaleY})`;

      if (document.body.contains(overlay)) {
        rafId = requestAnimationFrame(tick);
      }
    }

    function valueFromX(clientX) {
      const rect = trackEl.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Math.max(0, Math.min(100, Math.round((ratio * 100) / STEP) * STEP));
    }

    trackEl.addEventListener('pointerdown', (e) => {
      if (locked) return;
      active = true;
      trackEl.classList.add('dragging');
      try { trackEl.setPointerCapture(e.pointerId); } catch (_) {}
      current = valueFromX(e.clientX);
      updateMeta();
    });

    trackEl.addEventListener('pointermove', (e) => {
      if (!active || locked) return;
      current = valueFromX(e.clientX);
      updateMeta();
    });

    function finishDrag() {
      if (!active || locked) return;
      active = false;
      trackEl.classList.remove('dragging');

      if (current === targetVal) {
        step++;
        if (step >= TOTAL_STEPS) {
          locked = true;
          updateMeta();
          statusEl.className = '__ng_rs_status__ ok';
          statusEl.textContent = 'Verified';
          try { localStorage.setItem(CAPTCHA_KEY, JSON.stringify({ ts: Date.now() })); } catch (_) {}
          unlockPage();
          setTimeout(() => {
            overlay.style.opacity = '0';
            overlay.style.pointerEvents = 'none';
            setTimeout(() => {
              if (rafId) cancelAnimationFrame(rafId);
              overlay.remove();
              style.remove();
            }, 220);
          }, 250);
          return;
        }
        statusEl.className = '__ng_rs_status__ ok';
        statusEl.textContent = `${step}/${TOTAL_STEPS}`;
        current = 0;
        targetVal = pickTarget(targetVal);
        updateMeta();
      } else {
        misses++;
        wrapEl.classList.remove('shake');
        void wrapEl.offsetWidth;
        wrapEl.classList.add('shake');
        if (misses >= MAX_MISSES) {
          locked = true;
          statusEl.className = '__ng_rs_status__ err';
          statusEl.textContent = 'Failed — reloading...';
          current = 0;
          updateMeta();
          setTimeout(() => window.location.reload(), 600);
          return;
        }
        statusEl.className = '__ng_rs_status__ err';
        statusEl.textContent = `Missed (${MAX_MISSES - misses} left)`;
        current = 0;
        targetVal = pickTarget(targetVal);
        updateMeta();
      }
    }

    trackEl.addEventListener('pointerup', finishDrag);
    trackEl.addEventListener('pointercancel', finishDrag);

    updateMeta();
    rafId = requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
