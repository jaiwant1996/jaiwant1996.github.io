/* Things I've Built — progressive enhancement. Vanilla, deferred, no dependencies.
   Works on index.html (filters, crossfade, SoundCloud facade) and on /projects/<slug>/ pages (lightbox).
   Everything degrades to plain, fully visible HTML if this file never runs. */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  /* ---------- Staggered fade-up on scroll (IntersectionObserver) ---------- */
  var revealEls = document.querySelectorAll('.pj-tile, .pj-fade');
  if (revealEls.length && !reduced && 'IntersectionObserver' in window) {
    root.classList.add('pj-anim');
    var io = new IntersectionObserver(function (entries) {
      // Stagger tiles that enter together; cap so late rows don't wait long.
      var n = 0;
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.style.setProperty('--s', Math.min(n++, 5));
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  /* ---------- Filter chips ---------- */
  var grid = document.getElementById('pjGrid');
  var announce = document.getElementById('pjAnnounce');
  if (grid) {
    var chips = document.querySelectorAll('.pj-chip');
    var tiles = grid.querySelectorAll('.pj-tile');
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var f = chip.getAttribute('data-filter');
        chips.forEach(function (c) {
          var on = c === chip;
          c.classList.toggle('is-active', on);
          c.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        var shown = 0;
        tiles.forEach(function (t) {
          var match = f === 'all' || (' ' + t.getAttribute('data-tags') + ' ').indexOf(' ' + f + ' ') > -1;
          t.hidden = !match;
          if (match) {
            shown++;
            t.classList.add('is-in'); // already-hidden tiles never intersected; show them now
          }
        });
        grid.classList.toggle('is-filtered', f !== 'all');
        if (announce) announce.textContent = 'Showing ' + shown + ' project' + (shown === 1 ? '' : 's') + (f === 'all' ? '' : ' filtered by ' + chip.firstChild.textContent.trim());
      });
    });
  }

  /* ---------- Auto-cycling crossfade for tiles with several same-frame screenshots ---------- */
  document.querySelectorAll('.pj-screen[data-cycle]').forEach(function (screen) {
    var imgs = screen.querySelectorAll('img');
    if (imgs.length < 2 || reduced) return;
    var i = 0, timer = null;
    function step() {
      imgs[i].classList.remove('is-active');
      i = (i + 1) % imgs.length;
      imgs[i].classList.add('is-active');
    }
    function start() { if (!timer) timer = setInterval(step, 4000); }
    function stop() { clearInterval(timer); timer = null; }
    var host = screen.closest('.pj-tile') || screen;
    host.addEventListener('mouseenter', stop);
    host.addEventListener('mouseleave', start);
    host.addEventListener('focusin', stop);
    host.addEventListener('focusout', start);
    start();
  });

  /* ---------- Lightbox for the case-study gallery (native <dialog>) ---------- */
  var dlg = document.getElementById('pjLightbox');
  var shots = Array.prototype.slice.call(document.querySelectorAll('.pj-shot'));
  if (dlg && shots.length && typeof dlg.showModal === 'function') {
    var lbImg = document.getElementById('pjLbImg');
    var lbCap = document.getElementById('pjLbCap');
    var prevBtn = document.getElementById('pjLbPrev');
    var nextBtn = document.getElementById('pjLbNext');
    var closeBtn = document.getElementById('pjLbClose');
    var cur = 0, opener = null;

    function show(n) {
      cur = (n + shots.length) % shots.length;
      var s = shots[cur];
      lbImg.src = s.getAttribute('data-full');
      lbImg.alt = s.getAttribute('data-alt') || '';
      lbCap.textContent = s.getAttribute('data-caption') ? s.getAttribute('data-caption') + ' · ' + (cur + 1) + ' / ' + shots.length : (cur + 1) + ' / ' + shots.length;
      var multi = shots.length > 1;
      prevBtn.hidden = nextBtn.hidden = !multi;
    }
    function open(n) {
      opener = shots[n];
      show(n);
      dlg.showModal();
      closeBtn.focus();
    }
    shots.forEach(function (b, n) { b.addEventListener('click', function () { open(n); }); });
    prevBtn.addEventListener('click', function () { show(cur - 1); });
    nextBtn.addEventListener('click', function () { show(cur + 1); });
    closeBtn.addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { if (opener) opener.focus(); });
    dlg.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
    });
  }

  /* ---------- SoundCloud facade: the iframe loads only after a click ---------- */
  var scBtn = document.getElementById('scPlay');
  var scBox = document.getElementById('scFacade');
  if (scBtn && scBox) {
    scBtn.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.title = 'SoundCloud player: jaiwant96';
      f.allow = 'autoplay';
      f.loading = 'eager';
      f.src = 'https://w.soundcloud.com/player/?url=' + encodeURIComponent('https://soundcloud.com/jaiwant96') +
        '&color=%2355e6d1&auto_play=true&hide_related=true&show_comments=false&show_user=true&show_reposts=false&visual=false';
      scBox.replaceChildren(f);
      f.focus();
    });
  }
})();
