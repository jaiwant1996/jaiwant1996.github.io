/* Jaiwant Bhushan: shared by every page. No dependencies. */
(function () {
  'use strict';

  var root = document.documentElement;

  /* ---------- Light and dark: follows the system until the visitor chooses ---------- */
  var themeBtn = document.getElementById('themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var current = root.getAttribute('data-theme') ||
        (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      var next = current === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (err) { /* private browsing */ }
    });
  }

  /* ---------- Menu on small screens ---------- */
  var toggle = document.getElementById('navToggle');
  var menu = document.getElementById('navMenu');
  if (toggle && menu) {
    var setMenu = function (open) {
      menu.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
    menu.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); toggle.focus(); }
    });
  }

  /* ---------- Copy email ---------- */
  var copyBtn = document.getElementById('copyEmailBtn');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var value = copyBtn.getAttribute('data-copy') || '';
      var done = function () {
        copyBtn.textContent = 'Copied';
        setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1800);
      };
      var manual = function () { copyBtn.textContent = 'Press Ctrl+C'; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(done, manual);
      } else {
        manual();
      }
    });
  }

  /* ---------- Contact form (web3forms, sent without leaving the page) ---------- */
  var form = document.getElementById('contactForm');
  if (form) {
    var statusEl = document.getElementById('formStatus');
    var submitBtn = form.querySelector('.submit-btn');
    var say = function (text, kind) {
      statusEl.textContent = text;
      statusEl.className = 'form-status field--wide' + (kind ? ' ' + kind : '');
    };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      submitBtn.disabled = true;
      say('Sending…');
      fetch(form.action, { method: 'POST', headers: { 'Accept': 'application/json' }, body: new FormData(form) })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, data: data }; }); })
        .then(function (r) {
          if (!r.ok || r.data.success === false) throw new Error('send failed');
          say("Message sent. I'll get back to you soon.", 'success');
          form.reset();
        })
        .catch(function () { say("Couldn't send that. Please email me directly instead.", 'error'); })
        .then(function () { submitBtn.disabled = false; });
    });
  }
})();
