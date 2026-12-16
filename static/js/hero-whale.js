/*
 * dschat-demo 欢迎页背景「跃起鲸鱼」
 * 效果逻辑与帧图集移植自官方 DeepSeek Harness（MIT）：
 * https://github.com/deepseek-ai/deepseek-harness
 * packages/client/ui-brand-official/src/client/home-whale/{renderer,code-fill,artwork}.ts
 * 官方行为：点击首页空白处播放；这里的欢迎页会自动播放一次，空白处点击 / 开启新对话可重播。
 */
(function () {
  'use strict';

  var ATLAS = { width: 192, height: 108, columns: 12, frames: 137 };
  var ART = {
    activeOpacity: 0.65,
    fontSize: 7,
    phrases: [
      '// Everything is a plugin', 'ctx.plugin(Agent)', 'await agent.run()',
      'ctx.on("turn/end", next)', 'const tools = ctx.tools', 'await session.append(event)',
      'return next()', 'ctx.effect(() => dispose)', 'const { skills } = ctx',
      'yield tool.result', 'type Context = Harness', 'MCP.connect()',
      'useSession()', 'const workspace = cwd', 'await runtime.start()', '// Creator Mode'
    ],
    frameRate: 24,
    rippleDurationMs: 5700
  };

  var script = document.currentScript;
  var atlasUrl = new URL('../media/breach-atlas.webp', script ? script.src : location.href).href;
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  var canvas = null;
  var ctx = null;
  var image = null;
  var pixels = null;
  var started;
  var loading = false;
  var failed = false;
  var visible = true;
  var frame = 0;
  var layoutFrame = 0;
  var last = -Infinity;
  var width = 0, height = 0, sceneWidth = 0, left = 0, top = 0;
  var fill = 'code';
  var code = null;
  var heroActive = false;
  var autoTimer = 0;
  var sizeObserver = null;
  var halo = null;

  var CONTROLS = 'button, a, input, textarea, select, label, [contenteditable], [role="button"], [role="dialog"], [role="menu"], [role="listbox"], form, [data-composer-card], [class*="composer"]';

  function findGreeting() {
    return document.querySelector('.greeting-_1f155') || document.querySelector('[class*="greeting-"]');
  }

  function findContent() {
    var g = findGreeting();
    if (!g) return null;
    return g.closest('[class*="content-"]') || document.querySelector('[class*="content-"]');
  }

  function clear() {
    if (ctx) ctx.clearRect(0, 0, width, height);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    started = undefined;
    clear();
  }

  function fail(error) {
    if (failed) return;
    failed = true;
    stop();
    if (window.console && console.warn) console.warn('[dschat-demo] Home whale animation is unavailable; home remains usable.', error);
  }

  function createCodeFill() {
    var lettering = document.createElement('canvas');
    var mask = document.createElement('canvas');
    var ink = lettering.getContext('2d');
    var matte = mask.getContext('2d');
    if (!ink || !matte) return null;
    mask.width = ATLAS.width;
    mask.height = ATLAS.height;
    var alpha = matte.createImageData(ATLAS.width, ATLAS.height);
    var stride = ATLAS.width * ATLAS.columns;

    function opacity(px, frameIndex, x, y) {
      var ox = (frameIndex % ATLAS.columns) * ATLAS.width;
      var oy = Math.floor(frameIndex / ATLAS.columns) * ATLAS.height;
      return px[((oy + y) * stride + ox + x) * 4 + 1];
    }

    return {
      resize: function (w) {
        var h = w * ATLAS.height / ATLAS.width;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        lettering.width = Math.ceil(w * dpr);
        lettering.height = Math.ceil(h * dpr);
        ink.setTransform(dpr, 0, 0, dpr, 0, 0);
        var style = getComputedStyle(canvas);
        ink.fillStyle = style.getPropertyValue('--home-whale-code-ink').trim() || style.color;
        ink.font = '500 ' + ART.fontSize + 'px ' + style.fontFamily;
        ink.textBaseline = 'middle';
        var seed = 0x9e3779b9;
        function random() {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        }
        var words = [];
        var y, x;
        for (y = ART.fontSize; y < h; y += ART.fontSize * 1.2) {
          for (x = -random() * ART.fontSize * 10; x < w;) {
            var text = ART.phrases[Math.floor(random() * ART.phrases.length)];
            var room = ink.measureText(text).width;
            words.push({ text: text, x: x, y: y, alpha: 0.65 + random() * 0.35 });
            x += room + ART.fontSize * (0.35 + random() * 0.65);
          }
        }
        for (var i = 0; i < words.length; i++) {
          ink.globalAlpha = words[i].alpha;
          ink.fillText(words[i].text, words[i].x, words[i].y);
        }
        ink.globalAlpha = 1;
      },
      paint: function (c, px, frameIndex, l, t, w, level) {
        for (var y = 0; y < ATLAS.height; y++) {
          for (var x = 0; x < ATLAS.width; x++) {
            alpha.data[(y * ATLAS.width + x) * 4 + 3] = opacity(px, frameIndex, x, y);
          }
        }
        matte.putImageData(alpha, 0, 0);
        var h = w * ATLAS.height / ATLAS.width;
        c.globalAlpha = level;
        c.drawImage(lettering, l, t, w, h);
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'destination-in';
        c.drawImage(mask, l, t, w, h);
        c.globalCompositeOperation = 'source-over';
      },
      dispose: function () {
        lettering.width = lettering.height = mask.width = mask.height = 0;
      }
    };
  }

  function paint(now) {
    clear();
    if (pixels === undefined || pixels === null || started === undefined) return;
    var progress = (now - started) / ART.rippleDurationMs;
    if (progress >= 1) {
      started = undefined;
      return;
    }
    var index = Math.min(ATLAS.frames - 1, Math.floor(progress * ATLAS.frames));
    var ox = (index % ATLAS.columns) * ATLAS.width;
    var oy = Math.floor(index / ATLAS.columns) * ATLAS.height;
    var stride = ATLAS.width * ATLAS.columns;
    var cell = sceneWidth / ATLAS.width;
    var fade = Math.min(1, progress * 15, (1 - progress) * 10);
    if (fill === 'code' && code) {
      code.paint(ctx, pixels, index, left, top, sceneWidth, Math.min(1, ART.activeOpacity * 1.5) * fade);
      return;
    }
    var px = pixels;
    for (var y = 0; y < ATLAS.height; y++) {
      for (var x = 0; x < ATLAS.width; x++) {
        var offset = ((oy + y) * stride + ox + x) * 4;
        var alpha = px[offset + 1] / 255;
        if (alpha < 0.015) continue;
        ctx.globalAlpha = alpha * ART.activeOpacity * fade * 0.8;
        ctx.beginPath();
        ctx.arc(left + (x + 0.5) * cell, top + (y + 0.5) * cell, (px[offset] / 255) * cell, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function tick(now) {
    frame = 0;
    if (!drawable()) return;
    if (reduced.matches || !heroActive) { stop(); return; }
    if (now - last + 0.5 >= 1000 / ART.frameRate) {
      paint(now);
      last = now;
    }
    if (started !== undefined) frame = requestAnimationFrame(tick);
  }

  function drawable() {
    return !failed && !document.hidden && visible && width > 0 && height > 0 && canvas && canvas.isConnected && heroActive;
  }

  function resume() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!drawable() || reduced.matches) { stop(); return; }
    paint(performance.now());
    last = performance.now();
    if (started !== undefined) frame = requestAnimationFrame(tick);
  }

  function resize() {
    if (!canvas || !ctx) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = getComputedStyle(canvas).color;
    sceneWidth = Math.min(Math.max(width * 0.94, 720), height * 1.6, 1120) * 1.12;
    var sceneHeight = sceneWidth * ATLAS.height / ATLAS.width;
    left = (width - sceneWidth) / 2;
    top = height * 0.43 - sceneHeight / 2;
    if (code && sceneWidth > 0) code.resize(sceneWidth);
    resume();
  }

  function scheduleResize() {
    if (failed || layoutFrame !== 0) return;
    layoutFrame = requestAnimationFrame(function () {
      layoutFrame = 0;
      resize();
    });
  }

  function begin() {
    if (reduced.matches || !drawable()) return;
    if (fill === 'pixels') {
      if (!code) code = createCodeFill();
      if (!code) { fail(new Error('Home whale code Canvas context is unavailable')); return; }
      code.resize(sceneWidth);
    }
    fill = fill === 'pixels' ? 'code' : 'pixels';
    started = performance.now();
    resume();
  }

  function play() {
    if (failed || reduced.matches || !drawable() || started !== undefined) return;
    if (pixels) { begin(); return; }
    if (loading) return;
    loading = true;
    if (!image) {
      image = new Image();
      image.onload = function () {
        if (!canvas || !ctx) return;
        var source = document.createElement('canvas');
        source.width = image.naturalWidth;
        source.height = image.naturalHeight;
        try {
          if (source.width !== ATLAS.width * ATLAS.columns || source.height !== ATLAS.height * Math.ceil(ATLAS.frames / ATLAS.columns)) {
            throw new Error('Home whale atlas dimensions do not match its frame geometry');
          }
          var reader = source.getContext('2d');
          if (!reader) { fail(new Error('Home whale atlas Canvas context is unavailable')); return; }
          reader.drawImage(image, 0, 0);
          pixels = reader.getImageData(0, 0, source.width, source.height).data;
        } catch (error) {
          fail(error);
          return;
        } finally {
          source.width = source.height = 0;
          image.removeAttribute('src');
        }
        loading = false;
        begin();
      };
      image.onerror = function () { loading = false; fail(new Error('Home whale atlas could not be decoded')); };
      image.src = atlasUrl;
    } else if (image.complete && image.naturalWidth) {
      loading = true;
      // 重新加载（极少数浏览器会清除已解码图）
      if (!pixels) image.src = atlasUrl; else { loading = false; begin(); }
    }
  }

  function scheduleAutoPlay(delay) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(function () {
      if (heroActive && !reduced.matches) play();
    }, delay == null ? 520 : delay);
  }

  function ensureCanvas(content) {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.className = 'ds-hero-whale';
    canvas.setAttribute('data-home-whale', '');
    canvas.setAttribute('aria-hidden', 'true');
    ctx = canvas.getContext('2d');
    if (!ctx) { fail(new Error('Home whale Canvas context is unavailable')); canvas = null; return; }
    if (typeof ResizeObserver === 'function') {
      sizeObserver = new ResizeObserver(scheduleResize);
      sizeObserver.observe(canvas);
    }
    if (typeof IntersectionObserver === 'function') {
      halo = new IntersectionObserver(function (entries) {
        var entry = entries[0];
        visible = !!(entry && entry.isIntersecting);
        resume();
      });
      halo.observe(canvas);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) resume(); });
  }

  function syncHero() {
    var g = findGreeting();
    var content = findContent();
    var active = !!(g && content && !reduced.matches);
    if (active) {
      ensureCanvas(content);
      if (!canvas || !ctx) return;
      if (!canvas.isConnected) content.insertBefore(canvas, content.firstChild);
      canvas.style.display = '';
      if (!heroActive) {
        heroActive = true;
        visible = true;
        scheduleAutoPlay(520);
        requestAnimationFrame(function () { if (heroActive) resize(); });
      }
    } else {
      if (heroActive) {
        heroActive = false;
        clearTimeout(autoTimer);
        stop();
      }
      if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
  }

  /* 点击空白欢迎区域播放；输入框、按钮、菜单等交互控件不触发 */
  document.addEventListener('click', function (e) {
    if (!heroActive || reduced.matches) return;
    var target = e.target;
    if (!(target instanceof Element)) return;
    if (target.closest(CONTROLS)) return;
    if (!target.closest('[class*="content-"]')) return;
    var sel = window.getSelection ? window.getSelection() : null;
    if (sel && !sel.isCollapsed && target.closest('[class*="content-"]').contains(sel.anchorNode)) return;
    play();
  }, false);

  /* 开启新对话：欢迎页重新出现时自动重播 */
  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest ? e.target.closest('button, [role="button"], a') : null;
    if (!target) return;
    var label = ((target.innerText || target.textContent || '') + ' ' + (target.getAttribute('aria-label') || '') + ' ' + (target.getAttribute('title') || '')).trim();
    var cls = typeof target.className === 'string' ? target.className : '';
    if (!/开启新对话|新建对话|New chat/i.test(label) && !/newChat/i.test(cls)) return;
    scheduleAutoPlay(360);
  }, true);

  if (reduced.addEventListener) {
    reduced.addEventListener('change', function () {
      if (reduced.matches) { heroActive = false; clearTimeout(autoTimer); stop(); if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas); }
      else syncHero();
    });
  }

  var scheduled = false;
  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      syncHero();
    });
  }

  function start() {
    if (typeof MutationObserver === 'function') {
      var onMutations = function (mutations) {
        scheduleSync();
        for (var i = 0; i < mutations.length; i++) {
          if (mutations[i].type === 'attributes' && heroActive) { scheduleResize(); break; }
        }
      };
      var mo = new MutationObserver(onMutations);
      if (document.body) {
        mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-ds-dark-theme'] });
        syncHero();
      } else {
        document.addEventListener('DOMContentLoaded', function () {
          mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-ds-dark-theme'] });
          syncHero();
        }, { once: true });
      }
    } else {
      document.addEventListener('DOMContentLoaded', syncHero, { once: true });
    }
    window.addEventListener('resize', scheduleResize);
    window.addEventListener('load', function () { syncHero(); scheduleResize(); });
    setInterval(function () { if (!heroActive) syncHero(); else if (canvas && !canvas.isConnected) syncHero(); }, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
