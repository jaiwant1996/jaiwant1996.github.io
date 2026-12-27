/* Screenshot viewer on project pages (native <dialog>: focus trap and Escape come with it). */
(function () {
  'use strict';

  var dlg = document.getElementById('lightbox');
  var shots = Array.prototype.slice.call(document.querySelectorAll('.shot'));
  if (!dlg || !shots.length || typeof dlg.showModal !== 'function') return;

  var img = document.getElementById('lbImg');
  var cap = document.getElementById('lbCap');
  var prev = document.getElementById('lbPrev');
  var next = document.getElementById('lbNext');
  var close = document.getElementById('lbClose');
  var cur = 0, opener = null;

  function show(n) {
    cur = (n + shots.length) % shots.length;
    var s = shots[cur];
    img.src = s.getAttribute('data-full');
    img.alt = s.getAttribute('data-alt') || '';
    var text = s.getAttribute('data-caption');
    cap.textContent = (text ? text + ' · ' : '') + (cur + 1) + ' of ' + shots.length;
    prev.hidden = next.hidden = shots.length < 2;
  }

  shots.forEach(function (b, n) {
    b.addEventListener('click', function () {
      opener = b;
      show(n);
      dlg.showModal();
      close.focus();
    });
  });
  prev.addEventListener('click', function () { show(cur - 1); });
  next.addEventListener('click', function () { show(cur + 1); });
  close.addEventListener('click', function () { dlg.close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', function () { if (opener) opener.focus(); });
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); show(cur + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(cur - 1); }
  });
})();
