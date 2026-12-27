/* "What does a free voice app cost to run?" All prices and assumptions come from
   data/cost.json, which the build script puts into the page. */
(function () {
  'use strict';

  var dataEl = document.getElementById('costData');
  var form = document.getElementById('costForm');
  if (!dataEl || !form) return;

  var data = JSON.parse(dataEl.textContent);
  var a = data.assume, server = data.server;
  var slider = document.getElementById('costMins');
  var el = function (id) { return document.getElementById(id); };
  var num = function (n) { return Math.round(n).toLocaleString('en-GB'); };
  var usd = function (n) { return '$' + num(n); };

  function calculate(drivers, mins) {
    var minutes = drivers * mins * a.days;                     // connected minutes a month
    var gb = minutes * a.kbps * 60 / 8 / 1e6;                  // data sent to phones, GB
    var peak = Math.min(drivers, Math.ceil(drivers * mins / (a.busy_hours * 60)));

    var provider = null;                                       // cheapest plan that fits
    data.provider.plans.forEach(function (plan) {
      var extraMin = Math.max(0, minutes - plan.minutes);
      var extraGb = Math.max(0, gb - plan.gb);
      if (peak > plan.concurrent || (extraMin && !plan.per_min) || (extraGb && !plan.per_gb)) return;
      var cost = plan.fee + extraMin * (plan.per_min || 0) + extraGb * (plan.per_gb || 0);
      if (!provider || cost < provider.cost) provider = { plan: plan, cost: cost, extraMin: extraMin, extraGb: extraGb };
    });

    var servers = Math.max(1, Math.ceil(peak / server.capacity));
    var gib = gb * 1e9 / Math.pow(2, 30);
    var own = servers * server.fee + Math.max(0, gib - servers * server.gb) * server.per_gb;

    return { minutes: minutes, gb: gb, peak: peak, provider: provider, servers: servers, own: own };
  }

  /* Smallest number of daily drivers at which my own server costs less. */
  function crossover(mins) {
    for (var n = 1; n <= 100000; n++) {
      var r = calculate(n, mins);
      if (!r.provider || r.own < r.provider.cost) return n;
    }
    return 0;
  }

  function update() {
    var drivers = Number(form.querySelector('input[name="drivers"]:checked').value);
    var mins = Number(slider.value);
    var r = calculate(drivers, mins);
    el('costMinsOut').textContent = mins;

    if (r.provider) {
      var p = r.provider, parts = [p.plan.name + ' plan at ' + usd(p.plan.fee) + ' a month'];
      if (p.extraMin) parts.push(num(p.extraMin) + ' extra minutes');
      if (p.extraGb) parts.push(num(p.extraGb) + ' GB of extra data');
      el('costProv').textContent = usd(p.cost) + ' a month';
      el('costProvDetail').textContent = parts.join(', plus ') + '. Total use: ' + num(r.minutes) + ' minutes.';
    } else {
      el('costProv').textContent = 'Custom price';
      el('costProvDetail').textContent = 'About ' + num(r.peak) + ' drivers at once is more than the published plans allow.';
    }

    el('costOwn').textContent = usd(r.own) + ' a month';
    el('costOwnDetail').textContent = r.servers + (r.servers === 1 ? ' server' : ' servers') + ' at ' + usd(server.fee) +
      ' each, for about ' + num(r.peak) + (r.peak === 1 ? ' driver' : ' drivers') + ' connected at the busiest time.';

    var n = crossover(mins), text;
    if (n === 1) {
      text = 'At ' + mins + ' minutes a day, my own server is cheaper even for one driver: one driver already uses more minutes than the free plan allows.';
    } else if (n) {
      text = 'At ' + mins + ' minutes a day, my own server becomes cheaper from ' + num(n) + ' daily drivers. Below that, the free plan costs nothing.';
    } else {
      text = 'At ' + mins + ' minutes a day, the provider stays cheaper at every size tested.';
    }
    el('costCross').textContent = text + ' The price of the saving is that I have to keep the server running myself.';
  }

  /* The 3D chart (js/three/cost.js) listens for these numbers. */
  function publish() {
    var mins = Number(slider.value);
    window.costState = {
      mins: mins,
      drivers: Number(form.querySelector('input[name="drivers"]:checked').value),
      series: a.driver_options.map(function (n) {
        var r = calculate(n, mins);
        return { drivers: n, provider: r.provider ? r.provider.cost : null, own: r.own };
      })
    };
    document.dispatchEvent(new CustomEvent('cost:update', { detail: window.costState }));
  }

  form.addEventListener('input', publish);
  form.addEventListener('change', publish);
  publish();

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  update();
})();
