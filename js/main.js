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

  /* ---------- Finding your way: reading progress and the current section ---------- */
  var head = document.querySelector('.site-head');
  if (head) {
    var bar = document.createElement('span');
    bar.className = 'progress';
    bar.setAttribute('aria-hidden', 'true');
    head.appendChild(bar);

    var navLinks = document.querySelectorAll('#navMenu a');
    var path = window.location.pathname;
    var area = path.indexOf('/work/') === 0 ? 'work' : path.indexOf('/projects/') === 0 ? 'built' : '';

    var mark = function (links, id) {
      links.forEach(function (a) {
        var on = Boolean(id) && a.hash === '#' + id;
        var was = a.hasAttribute('aria-current');
        if (on && !was) {
          a.setAttribute('aria-current', 'true');
        } else if (!on && was) {
          a.removeAttribute('aria-current');
        }
      });
    };
    // The last section whose top has passed a line a third of the way down the screen.
    var sectionAt = function (selector) {
      var current = '';
      var atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2;
      document.querySelectorAll(selector).forEach(function (el) {
        if (atEnd || el.getBoundingClientRect().top < window.innerHeight * 0.35) current = el.id;
      });
      return current;
    };
    var queued = false;
    var update = function () {
      queued = false;
      var max = root.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, window.scrollY / max) : 0) + ')';
      head.classList.toggle('scrolled', window.scrollY > 8);
      var here = area || (path === '/' ? sectionAt('main section[id]') : '');
      mark(navLinks, here === 'skills' || here === 'outside' ? 'about' : here);
    };
    var queue = function () { if (!queued) { queued = true; window.requestAnimationFrame(update); } };
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    update();
  }

  /* ---------- Gentle reveal: only for what starts below the screen ---------- */
  if (window.IntersectionObserver && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var later = Array.prototype.filter.call(
      document.querySelectorAll('main h2:not(#bringHeading), .case, .project, .stair > li, .cap-group, .beyond-item, .doc-sec'),
      function (el) { return el.getBoundingClientRect().top > window.innerHeight; });
    var show = function (el) {
      el.classList.add('in');
      window.setTimeout(function () { el.classList.remove('reveal', 'in'); }, 700);
    };
    var seen = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return;
        seen.unobserve(entry.target);
        show(entry.target);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    later.forEach(function (el) { el.classList.add('reveal'); seen.observe(el); });
    window.addEventListener('beforeprint', function () { later.forEach(function (el) { el.classList.remove('reveal'); }); });
  }

  /* ---------- Case pages: light up one route or stage at a time ---------- */
  document.querySelectorAll('.blocks[data-pick]').forEach(function (box) {
    var parts = Array.prototype.slice.call(box.querySelectorAll('[data-part]'));
    var bar = document.createElement('div');
    bar.className = 'picks';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Highlight one part');
    ['All'].concat(parts.map(function (p) { return p.getAttribute('data-part'); })).forEach(function (name, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = name;
      b.setAttribute('aria-pressed', String(i === 0));
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(bar.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        parts.forEach(function (p, n) { p.classList.toggle('dim', i > 0 && n !== i - 1); });
      });
      bar.appendChild(b);
    });
    box.insertBefore(bar, box.firstChild);
  });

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
