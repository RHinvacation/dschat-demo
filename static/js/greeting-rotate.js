/* 欢迎语随机化：刷新页面或开启新对话时换一句（参考 chat.deepseek.com 的问候语） */
(function () {
  'use strict';

  var ZH_ORIGINAL = '今天有什么可以帮到你？';
  var EN_ORIGINAL = 'How can I help you?';

  var GREETINGS = {
    zh: [
      '欢迎回来，想从哪里开始？',
      '你好，今天想聊点什么？',
      '今天想一起探索点什么？',
      '有什么想法？我们一起试试。',
      '今天有什么新发现想分享？',
      '需要我帮你做点什么？',
      '来聊聊你今天在想什么吧。',
      '有什么我能帮上忙的？',
      '准备好开始新的话题了吗？',
      '今天想解决什么问题？',
      '嗨，想从哪里开始？',
      '说说看，今天想聊什么？'
    ],
    en: [
      'Welcome back. Where would you like to start?',
      'Hi there! What is on your mind today?',
      'What would you like to explore today?',
      'Got a question or an idea? Let us dive in.',
      'What can I help you with today?',
      'Ready to start something new?',
      'What are you thinking about today?',
      'Let us make something great. Where do we start?',
      'Tell me what is on your mind.',
      'What shall we explore together?'
    ]
  };

  var currentText = null;
  var currentLang = null;
  var pendingNew = false;

  function pick(lang, exclude) {
    var list = GREETINGS[lang] || GREETINGS.zh;
    var pool = list.filter(function (s) { return s !== exclude; });
    if (!pool.length) pool = list;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function findGreeting() {
    var nodes = document.querySelectorAll('[class*="greeting-"]');
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].children.length === 0 && (nodes[i].textContent || '').trim()) return nodes[i];
    }
    return nodes[0] || null;
  }

  function detectLang(raw) {
    if (raw === ZH_ORIGINAL) return 'zh';
    if (raw === EN_ORIGINAL) return 'en';
    if (/[\u3400-\u9fff]/.test(raw)) return 'zh';
    if (/^en/i.test(document.documentElement.lang || '')) return 'en';
    return /[A-Za-z]/.test(raw) ? 'en' : 'zh';
  }

  function scan(forceNew) {
    var el = findGreeting();
    if (!el) return;
    var raw = (el.textContent || '').trim();
    if (!raw) return;
    if (raw === currentText && !forceNew && !pendingNew) return;

    var isOriginal = raw === ZH_ORIGINAL || raw === EN_ORIGINAL;
    var lang = detectLang(raw);
    var chooseNew = !!forceNew || pendingNew || !currentText || lang !== currentLang || (!isOriginal && raw !== currentText);

    if (chooseNew) {
      currentText = pick(lang, currentText);
      currentLang = lang;
      pendingNew = false;
    }
    if (el.textContent !== currentText) el.textContent = currentText;
  }

  /* 「开启新对话」/ New chat：重新抽一句；空对话页直接刷新，返回欢迎页时由观察器接手 */
  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest ? e.target.closest('button, [role="button"], a') : null;
    if (!target) return;
    var label = ((target.innerText || target.textContent || '') + ' ' + (target.getAttribute('aria-label') || '') + ' ' + (target.getAttribute('title') || '')).trim();
    var cls = typeof target.className === 'string' ? target.className : '';
    if (!/开启新对话|新建对话|New chat/i.test(label) && !/newChat/i.test(cls)) return;
    pendingNew = true;
    setTimeout(function () { if (pendingNew) scan(true); }, 120);
    setTimeout(function () { scan(false); }, 360);
  }, true);

  var scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    var run = function () {
      scheduled = false;
      scan(false);
    };
    if (typeof window.requestAnimationFrame === 'function') window.requestAnimationFrame(run);
    else setTimeout(run, 16);
  }

  if (typeof MutationObserver === 'function') {
    var mo = new MutationObserver(scheduleScan);
    var start = function () {
      if (!document.body) return;
      mo.observe(document.body, { childList: true, subtree: true, characterData: true });
      scan(false);
    };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    document.addEventListener('DOMContentLoaded', function () { scan(false); });
  }
  window.addEventListener('load', function () { scan(false); });
})();
