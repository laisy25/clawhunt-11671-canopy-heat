/* 树荫之下 — offline, dependency-free SVG data story. */
(() => {
  'use strict';

  const DATA = window.HEAT_DATA;
  if (!DATA) {
    document.body.innerHTML = '<p style="padding:24px">缺少 reference/data.js，请先在题包根目录运行 python input/generate.py。</p>';
    return;
  }

  const NS = 'http://www.w3.org/2000/svg';
  const meta = DATA.meta;
  const rows = DATA.neighbourhoods;
  const years = meta.years;
  const lastIdx = years.length - 1;
  const targetCanopy = meta.target_canopy_pct;
  const threshold = meta.priority_threshold;
  const exposureHeat = meta.exposure_heat_threshold_c;
  const totalPop = rows.reduce((sum, n) => sum + n.population, 0);
  const minPop = Math.min(...rows.map((n) => n.population));
  const maxPop = Math.max(...rows.map((n) => n.population));

  const state = {
    yearIdx: lastIdx,
    selectedId: 'N02',
    playing: false,
    timer: null,
    gain: 0.4,
    tipId: null,
  };

  const $ = (id) => document.getElementById(id);
  const svg = (tag, attrs = {}, text) => {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => {
      if (value !== undefined && value !== null) node.setAttribute(key, String(value));
    });
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const f1 = (v) => Number(v).toFixed(1);
  const f2 = (v) => Number(v).toFixed(2);
  const popText = (v) => new Intl.NumberFormat('en-US').format(Math.round(v));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- derived data -------------------------------------------------
  const stats = years.map((year, i) => {
    const order = rows.slice().sort((a, b) => {
      const diff = b.priority_score[i] - a.priority_score[i];
      return Math.abs(diff) > 1e-9 ? diff : a.id.localeCompare(b.id);
    });
    const rank = new Map(order.map((n, pos) => [n.id, pos]));
    const exposed = rows.filter((n) => n.night_heat[i] >= exposureHeat);
    const exposedPop = exposed.reduce((sum, n) => sum + n.population, 0);
    return {
      year,
      order,
      rank,
      avgCanopy: rows.reduce((sum, n) => sum + n.canopy[i], 0) / rows.length,
      avgHeat: rows.reduce((sum, n) => sum + n.night_heat[i], 0) / rows.length,
      priorityCount: rows.filter((n) => n.priority_score[i] >= threshold).length,
      exposedPop,
      exposedShare: (exposedPop / totalPop) * 100,
    };
  });
  const rowById = new Map(rows.map((n) => [n.id, n]));

  // ---- scatter geometry --------------------------------------------
  const SC = {
    w: 660, h: 370, left: 54, right: 16, top: 18, bottom: 46,
    x0: 8, x1: 50, y0: 2, y1: 6.5,
  };
  SC.pw = SC.w - SC.left - SC.right;
  SC.ph = SC.h - SC.top - SC.bottom;
  const sx = (v) => SC.left + ((v - SC.x0) / (SC.x1 - SC.x0)) * SC.pw;
  const sy = (v) => SC.top + ((SC.y1 - v) / (SC.y1 - SC.y0)) * SC.ph;
  const dotRadius = (n) => 5.8 + ((n.population - minPop) / (maxPop - minPop)) * 3.0;

  // ---- rank geometry -----------------------------------------------
  const RK = { w: 430, h: 336, rowH: 26, top: 8, left: 70, trackW: 260, trackX: 70, maxScore: 10 };
  const thresholdX = RK.trackX + RK.trackW * (threshold / RK.maxScore);

  // ---- exposure geometry -------------------------------------------
  const EX = { w: 380, h: 300, left: 48, right: 20, top: 28, bottom: 34 };
  EX.pw = EX.w - EX.left - EX.right;
  EX.ph = EX.h - EX.top - EX.bottom;
  const exX = (i) => EX.left + (i / lastIdx) * EX.pw;
  const exY = (v) => EX.top + ((100 - v) / 100) * EX.ph;

  // ---- static node references --------------------------------------
  const scatterEl = $('scatter-chart');
  const rankEl = $('rank-chart');
  const exposureEl = $('exposure-chart');
  const sparkEl = $('detail-spark');
  const dotNodes = new Map();
  const trailNodes = new Map();
  const rankNodes = new Map();
  const yearButtons = [];
  let exposureSegments = [];
  let exposureDots = [];
  let exposureLabel = null;
  let exposureDesc = null;
  let tip = null;
  let srStatus = null;

  // ---- number animation --------------------------------------------
  function setNumber(el, target, decimals, animate) {
    if (!animate || reduced()) {
      el.textContent = target.toFixed(decimals);
      el._value = target;
      if (el._raf) cancelAnimationFrame(el._raf);
      el._raf = null;
      return;
    }
    const from = Number.isFinite(el._value) ? el._value : target;
    if (Math.abs(target - from) < 0.5 * Math.pow(10, -decimals)) {
      el.textContent = target.toFixed(decimals);
      el._value = target;
      return;
    }
    if (el._raf) cancelAnimationFrame(el._raf);
    const start = performance.now();
    const duration = 620;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const value = from + (target - from) * eased;
      el.textContent = value.toFixed(decimals);
      el._value = value;
      if (t < 1) {
        el._raf = requestAnimationFrame(tick);
      } else {
        el.textContent = target.toFixed(decimals);
        el._value = target;
        el._raf = null;
      }
    };
    el._raf = requestAnimationFrame(tick);
  }

  // ---- tooltip ------------------------------------------------------
  function tooltipHtml(n, i) {
    const score = n.priority_score[i];
    return `<strong>${n.name} <span class="tip-muted">${n.id}</span></strong>`
      + `<span>${years[i]} · 树冠 ${f1(n.canopy[i])}% · 热岛 ${f1(n.night_heat[i])}°C</span><br>`
      + `<span>风险分 ${f2(score)} · ${score >= threshold ? '优先街区' : '观察街区'}</span>`;
  }

  function placeTooltip(anchor) {
    if (!tip || tip.hidden) return;
    const r = anchor.getBoundingClientRect();
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let x = r.right + 10;
    let y = r.top + r.height / 2 - th / 2;
    if (x + tw > window.innerWidth - 8) x = r.left - tw - 10;
    x = clamp(x, 8, Math.max(8, window.innerWidth - tw - 8));
    y = clamp(y, 8, Math.max(8, window.innerHeight - th - 8));
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }

  function showTooltip(id, anchor) {
    const n = rowById.get(id);
    if (!n || !tip) return;
    state.tipId = id;
    tip.innerHTML = tooltipHtml(n, state.yearIdx);
    tip.hidden = false;
    tip.setAttribute('aria-hidden', 'false');
    placeTooltip(anchor);
  }

  function hideTooltip() {
    state.tipId = null;
    if (tip) {
      tip.hidden = true;
      tip.setAttribute('aria-hidden', 'true');
    }
  }

  // ---- build static SVG parts --------------------------------------
  function buildScatter() {
    scatterEl.replaceChildren();
    scatterEl.append(
      svg('title', { id: 'scatter-svg-title' }, '树冠覆盖率与夜间热岛强度散点图'),
      svg('desc', { id: 'scatter-svg-desc' }, '每个圆点是一个街区；横轴是树冠覆盖率，纵轴是夜间热岛强度。圆点越大，人口越多。轨迹从 2020 年连到当前年。')
    );

    const grid = svg('g');
    [10, 20, 30, 40, 50].forEach((t) => {
      grid.append(svg('line', { class: 'grid-line', x1: sx(t), y1: sy(SC.y1), x2: sx(t), y2: sy(SC.y0) }));
      grid.append(svg('text', { class: 'tick-label', x: sx(t), y: sy(SC.y0) + 18, 'text-anchor': 'middle' }, String(t)));
    });
    [2, 3, 4, 5, 6].forEach((t) => {
      grid.append(svg('line', { class: 'grid-line', x1: sx(SC.x0), y1: sy(t), x2: sx(SC.x1), y2: sy(t) }));
      grid.append(svg('text', { class: 'tick-label', x: sx(SC.x0) - 9, y: sy(t), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, String(t)));
    });
    scatterEl.append(grid);

    scatterEl.append(
      svg('line', { class: 'axis-line', x1: sx(SC.x0), y1: sy(SC.y0), x2: sx(SC.x1), y2: sy(SC.y0) }),
      svg('line', { class: 'axis-line', x1: sx(SC.x0), y1: sy(SC.y0), x2: sx(SC.x0), y2: sy(SC.y1) })
    );

    // Target lines: 30% canopy and 4.0°C heat.
    scatterEl.append(
      svg('line', { class: 'target-line', x1: sx(targetCanopy), y1: sy(SC.y1), x2: sx(targetCanopy), y2: sy(SC.y0) }),
      svg('text', { class: 'target-label', x: sx(targetCanopy) + 5, y: 14 }, `${targetCanopy}% 目标`),
      svg('line', { class: 'target-line', x1: sx(SC.x0), y1: sy(exposureHeat), x2: sx(SC.x1), y2: sy(exposureHeat) }),
      svg('text', { class: 'target-label', x: sx(SC.x1), y: sy(exposureHeat) - 6, 'text-anchor': 'end' }, `${exposureHeat.toFixed(1)}°C 暴露阈值`)
    );

    scatterEl.append(
      svg('text', { class: 'axis-title', x: sx(SC.x0) + SC.pw / 2, y: 359, 'text-anchor': 'middle' }, '树冠覆盖率（%）'),
      svg('text', { class: 'axis-title', x: 18, y: sy(SC.y0) - SC.ph / 2, 'text-anchor': 'middle', transform: `rotate(-90 18 ${sy(SC.y0) - SC.ph / 2})` }, '夏季夜间热岛强度（°C）')
    );

    const trailLayer = svg('g');
    const dotLayer = svg('g');
    scatterEl.append(trailLayer, dotLayer);

    rows.forEach((n) => {
      const trail = svg('path', { class: 'trail', 'data-id': n.id, pathLength: '1', 'aria-hidden': 'true' });
      trailNodes.set(n.id, trail);
      trailLayer.append(trail);
    });

    rows.forEach((n) => {
      const g = svg('g', {
        class: 'dot',
        tabindex: '0',
        role: 'button',
        'aria-pressed': 'false',
        'data-id': n.id,
      });
      const ring = svg('circle', { class: 'selection-ring', r: dotRadius(n) + 5.5 });
      const hover = svg('circle', { class: 'hover-ring', r: dotRadius(n) + 3.2 });
      const core = svg('circle', { class: 'dot-core', r: dotRadius(n) });
      const label = svg('text', { class: 'point-label' }, n.name);
      g.append(ring, hover, core, label);
      dotNodes.set(n.id, g);
      dotLayer.append(g);

      g.addEventListener('pointerenter', () => showTooltip(n.id, g));
      g.addEventListener('pointerleave', hideTooltip);
      g.addEventListener('focus', () => showTooltip(n.id, g));
      g.addEventListener('blur', hideTooltip);
      g.addEventListener('click', () => {
        selectNeighbourhood(n.id);
        hideTooltip();
      });
      g.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectNeighbourhood(n.id);
          hideTooltip();
        }
      });
    });
  }

  function buildRank() {
    rankEl.replaceChildren();
    rankEl.append(svg('title', { id: 'rank-svg-title' }, '街区风险分排序图'));
    rankEl.append(svg('line', {
      class: 'threshold-line', x1: thresholdX, y1: 3, x2: thresholdX, y2: RK.h - 4,
    }));

    rows.forEach((n) => {
      const g = svg('g', {
        class: 'rank-row',
        tabindex: '0',
        role: 'button',
        'aria-pressed': 'false',
        'data-id': n.id,
      });
      const bg = svg('rect', { class: 'rank-bg', x: 0, y: 1, width: RK.w, height: 24, rx: 4 });
      const name = svg('text', { class: 'rank-name', x: 2, y: 16 }, n.name);
      const id = svg('text', { class: 'rank-id', x: 42, y: 16 }, n.id);
      const track = svg('rect', { class: 'rank-track', x: RK.trackX, y: 5, width: RK.trackW, height: 14, rx: 7 });
      const fill = svg('rect', { class: 'bar-fill', x: RK.trackX, y: 5, width: RK.trackW, height: 14, rx: 7 });
      const value = svg('text', { class: 'rank-value', x: 342, y: 16 }, '');
      g.append(bg, track, fill, name, id, value);
      rankNodes.set(n.id, { g, fill, value });

      g.addEventListener('click', () => selectNeighbourhood(n.id));
      g.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectNeighbourhood(n.id);
        }
      });
      rankEl.append(g);
    });
  }

  function buildExposure() {
    exposureEl.replaceChildren();
    exposureEl.append(
      svg('title', { id: 'exposure-svg-title' }, '热暴露人口占比，2020–2025'),
      svg('desc', { id: 'exposure-svg-desc' }, '住在夜间热岛达到 4.0°C 街区的市民占全市人口的比例。')
    );
    exposureDesc = exposureEl.querySelector('desc');

    [0, 25, 50, 75, 100].forEach((t) => {
      exposureEl.append(svg('line', { class: 'grid-line', x1: EX.left, y1: exY(t), x2: EX.left + EX.pw, y2: exY(t) }));
      exposureEl.append(svg('text', { x: EX.left - 8, y: exY(t), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, `${t}%`));
    });
    exposureEl.append(svg('line', { class: 'axis-line', x1: EX.left, y1: exY(0), x2: EX.left + EX.pw, y2: exY(0) }));
    years.forEach((year, i) => {
      exposureEl.append(svg('text', { x: exX(i), y: 289, 'text-anchor': 'middle' }, String(year)));
    });
    exposureEl.append(svg('text', {
      class: 'axis-title', x: 13, y: EX.top + EX.ph / 2,
      'text-anchor': 'middle', transform: `rotate(-90 13 ${EX.top + EX.ph / 2})`,
    }, '占全市人口'));

    for (let i = 0; i < lastIdx; i += 1) {
      const segment = svg('line', {
        class: 'exposure-segment',
        x1: exX(i), y1: exY(stats[i].exposedShare),
        x2: exX(i + 1), y2: exY(stats[i + 1].exposedShare),
        pathLength: '1',
      });
      exposureEl.append(segment);
      exposureSegments.push(segment);
    }

    years.forEach((year, i) => {
      const dot = svg('circle', {
        class: 'exposure-dot', cx: exX(i), cy: exY(stats[i].exposedShare), r: 4.2,
      });
      exposureEl.append(dot);
      exposureDots.push(dot);
    });

    exposureLabel = svg('text', { class: 'exposure-label' }, '');
    exposureEl.append(exposureLabel);
  }

  // ---- render: charts ----------------------------------------------
  function renderScatter(yearChanged) {
    const i = state.yearIdx;
    const s = stats[i];

    s.order.forEach((n) => {
      const px = sx(n.canopy[i]);
      const py = sy(n.night_heat[i]);
      const g = dotNodes.get(n.id);
      const score = n.priority_score[i];
      const priority = score >= threshold;
      const selected = n.id === state.selectedId;

      g.style.transform = `translate(${px}px, ${py}px)`;
      g.classList.toggle('is-priority', priority);
      g.classList.toggle('is-selected', selected);
      g.setAttribute('aria-pressed', String(selected));
      g.setAttribute('aria-label', `${n.name}，${years[i]} 年，树冠 ${f1(n.canopy[i])}%，夜间热岛 ${f1(n.night_heat[i])}°C，风险分 ${f2(score)}，${priority ? '优先街区' : '观察街区'}。按回车或空格选择。`);

      const label = g.querySelector('.point-label');
      const nearRight = px > 590;
      const nearTop = py < 48;
      const nearBottom = py > 282;
      label.setAttribute('x', nearRight ? -11 : 11);
      label.setAttribute('y', nearBottom ? 16 : nearTop ? 17 : -9);
      label.setAttribute('text-anchor', nearRight ? 'end' : 'start');

      const trail = trailNodes.get(n.id);
      const points = [];
      for (let j = 0; j <= i; j += 1) {
        points.push(`${sx(n.canopy[j]).toFixed(2)} ${sy(n.night_heat[j]).toFixed(2)}`);
      }
      trail.setAttribute('d', i === 0 ? '' : `M ${points.join(' L ')}`);
      trail.classList.toggle('is-priority', priority);
      trail.classList.toggle('is-selected', selected);
      if (yearChanged && i > 0) {
        trail.classList.remove('trail-in');
        void trail.getBoundingClientRect();
        trail.classList.add('trail-in');
      } else if (!yearChanged) {
        trail.classList.remove('trail-in');
      }
    });

    void s;
  }

  function renderRank() {
    const i = state.yearIdx;
    const s = stats[i];
    s.order.forEach((n, pos) => {
      const info = rankNodes.get(n.id);
      const priority = n.priority_score[i] >= threshold;
      info.g.style.transform = `translate(0px, ${RK.top + pos * RK.rowH}px)`;
      info.g.classList.toggle('is-priority', priority);
      info.g.classList.toggle('is-selected', n.id === state.selectedId);
      info.g.setAttribute('aria-pressed', String(n.id === state.selectedId));
      info.g.setAttribute('aria-label', `${n.name}，第 ${pos + 1} 位，风险分 ${f2(n.priority_score[i])}${priority ? '，优先街区' : ''}。按回车选择。`);
      info.fill.style.transform = `scaleX(${n.priority_score[i] / RK.maxScore})`;
      info.value.textContent = f2(n.priority_score[i]);
    });
  }

  function renderExposure() {
    const i = state.yearIdx;
    exposureSegments.forEach((segment, idx) => {
      segment.classList.toggle('is-active', idx < i);
    });
    exposureDots.forEach((dot, idx) => {
      dot.classList.toggle('is-visible', idx <= i);
      dot.classList.toggle('is-current', idx === i);
    });
    const share = stats[i].exposedShare;
    const label = exposureLabel;
    label.textContent = `${f1(share)}%`;
    label.setAttribute('x', exX(i) + (i === 0 ? 6 : i === lastIdx ? -6 : 0));
    label.setAttribute('y', exY(share) - 11);
    label.setAttribute('text-anchor', i === 0 ? 'start' : i === lastIdx ? 'end' : 'middle');
    label.classList.add('is-visible');
    const first = f1(stats[0].exposedShare);
    exposureDesc.textContent = `热暴露人口占比从 2020 年的 ${first}% 变化到 ${years[i]} 年的 ${f1(share)}%。2025 年全市人口为 ${popText(totalPop)} 人。`;
  }

  // ---- render: detail ----------------------------------------------
  function renderDetail() {
    const i = state.yearIdx;
    const n = rowById.get(state.selectedId);
    const s = stats[i];
    const rank = s.rank.get(n.id) + 1;
    const score = n.priority_score[i];
    const priority = score >= threshold;
    const canopy = n.canopy[i];
    const heat = n.night_heat[i];

    $('detail-title').textContent = n.name;
    $('detail-lede').textContent = priority
      ? `风险分 ${f2(score)}，排第 ${rank}；${f1(canopy)}% 的树冠与 ${f1(heat)}°C 的热夜叠加。`
      : `风险分 ${f2(score)}，排第 ${rank}；尚未跨过 ${threshold.toFixed(1)} 的优先线。`;
    const badge = $('detail-badge');
    badge.textContent = priority ? '优先街区' : '观察街区';
    badge.classList.toggle('is-other', !priority);
    $('detail-canopy').textContent = f1(canopy);
    $('detail-heat').textContent = f1(heat);
    $('detail-score').textContent = f2(score);
    $('detail-canopy-delta').textContent = i === 0 ? '2020 基线' : signedDelta(canopy - n.canopy[0], 1, ' pp');
    $('detail-heat-delta').textContent = i === 0 ? '2020 基线' : signedDelta(heat - n.night_heat[0], 1, '°C');
    $('detail-population').textContent = popText(n.population);
    $('detail-vulnerability').textContent = String(n.vulnerability);

    const gap = targetCanopy - canopy;
    if (gap > 0) {
      $('detail-gap-label').textContent = `距 ${targetCanopy}% 目标`;
      $('detail-gap').textContent = `${f1(gap)} pp`;
    } else if (gap < 0) {
      $('detail-gap-label').textContent = `超出 ${targetCanopy}% 目标`;
      $('detail-gap').textContent = `${f1(Math.abs(gap))} pp`;
    } else {
      $('detail-gap-label').textContent = `${targetCanopy}% 目标`;
      $('detail-gap').textContent = '恰好达到';
    }

    $('spark-caption').textContent = `2020–${years[i]}`;
    renderSpark(n, i);
  }

  function renderSpark(n, i) {
    const W = 360;
    const H = 116;
    const left = 12;
    const right = 12;
    const top = 16;
    const bottom = 26;
    const pw = W - left - right;
    const ph = H - top - bottom;
    const x = (yearIdx) => left + (yearIdx / lastIdx) * pw;
    const y = (value) => top + ((50 - value) / 50) * ph;

    sparkEl.replaceChildren();
    sparkEl.append(svg('title', {}, `${n.name} 的树冠覆盖率（2020–${years[i]}）`));
    sparkEl.setAttribute('aria-label', `${n.name} 的树冠覆盖率，2020 年 ${f1(n.canopy[0])}%，${years[i]} 年 ${f1(n.canopy[i])}%。`);

    sparkEl.append(svg('line', { class: 'spark-axis', x1: left, y1: top + ph, x2: left + pw, y2: top + ph }));
    sparkEl.append(svg('line', { class: 'spark-target', x1: left, y1: y(targetCanopy), x2: left + pw, y2: y(targetCanopy) }));
    sparkEl.append(svg('text', { class: 'spark-target-label', x: W - 4, y: y(targetCanopy) - 4, 'text-anchor': 'end' }, `${targetCanopy}%`));
    years.forEach((year, idx) => {
      sparkEl.append(svg('text', { x: x(idx), y: 108, 'text-anchor': idx === 0 ? 'start' : idx === lastIdx ? 'end' : 'middle' }, String(year)));
    });

    if (i > 0) {
      const areaPoints = [];
      for (let j = 0; j <= i; j += 1) areaPoints.push(`${x(j).toFixed(2)} ${y(n.canopy[j]).toFixed(2)}`);
      sparkEl.append(svg('path', {
        class: 'spark-area',
        d: `M ${x(0)} ${top + ph} L ${areaPoints.join(' L ')} L ${x(i)} ${top + ph} Z`,
      }));
      sparkEl.append(svg('path', { class: 'spark-line', d: `M ${areaPoints.join(' L ')}` }));
    }

    for (let j = 0; j <= i; j += 1) {
      sparkEl.append(svg('circle', {
        class: `spark-dot${j === i ? ' is-current' : ''}`,
        cx: x(j), cy: y(n.canopy[j]), r: j === i ? 3.8 : 2.6,
      }));
    }
  }

  function signedDelta(delta, decimals, suffix) {
    if (Math.abs(delta) < 0.5 * Math.pow(10, -decimals)) return '较 2020 持平';
    return `较 2020 ${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(decimals)}${suffix}`;
  }

  // ---- render: summary ---------------------------------------------
  function deltaSpan(delta, decimals, suffix, positiveIsGood) {
    if (Math.abs(delta) < 0.5 * Math.pow(10, -decimals)) return '<span>较 2020 持平</span>';
    const good = (delta > 0) === positiveIsGood;
    return `<span class="${good ? 'good' : 'bad'}">较 2020 ${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(decimals)}${suffix}</span>`;
  }

  function renderKpis(animate) {
    const i = state.yearIdx;
    const s = stats[i];
    const base = stats[0];
    setNumber($('kpi-canopy'), s.avgCanopy, 1, animate);
    setNumber($('kpi-heat'), s.avgHeat, 2, animate);
    setNumber($('kpi-priority'), s.priorityCount, 0, animate);
    setNumber($('kpi-exposed'), s.exposedPop / 10000, 1, animate);
    $('kpi-canopy-foot').innerHTML = i === 0 ? '2020 基线' : deltaSpan(s.avgCanopy - base.avgCanopy, 1, ' pp', true);
    $('kpi-heat-foot').innerHTML = i === 0 ? '2020 基线' : deltaSpan(s.avgHeat - base.avgHeat, 2, '°C', false);
    $('kpi-priority-foot').innerHTML = i === 0 ? '2020 基线' : deltaSpan(s.priorityCount - base.priorityCount, 0, ' 个', false);
    $('kpi-exposed-share').textContent = `${f1(s.exposedShare)}%`;
    $('kpi-exposed-foot').innerHTML = i === 0 ? '2020 基线' : deltaSpan((s.exposedPop - base.exposedPop) / 10000, 1, ' 万', false);

    const summary = `${years[i]} 年：平均树冠覆盖率 ${f1(s.avgCanopy)}%，平均夜间热岛 ${f2(s.avgHeat)}°C，${s.priorityCount} 个优先街区，热暴露人口 ${f1(s.exposedPop / 10000)} 万，占 ${f1(s.exposedShare)}%。`;
    srStatus.textContent = summary;
  }

  function renderYearControls() {
    $('big-year').textContent = String(years[state.yearIdx]);
    $('big-year').dataset.year = String(years[state.yearIdx]);
    yearButtons.forEach((button, idx) => {
      const active = idx === state.yearIdx;
      button.classList.toggle('is-active', active);
      button.classList.toggle('is-past', idx < state.yearIdx);
      button.setAttribute('aria-pressed', String(active));
    });
    document.documentElement.dataset.year = String(years[state.yearIdx]);
  }

  function renderTable() {
    const i = state.yearIdx;
    const s = stats[i];
    const body = $('data-table-body');
    body.replaceChildren();
    s.order.forEach((n) => {
      const tr = document.createElement('tr');
      const priority = n.priority_score[i] >= threshold;
      if (priority) tr.className = 'is-priority';
      const cells = [
        `${n.name} ${n.id}`,
        popText(n.population),
        String(n.vulnerability),
        f1(n.canopy[i]),
        f1(n.night_heat[i]),
        f2(n.priority_score[i]),
        priority ? '是' : '否',
      ];
      cells.forEach((text, index) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (index === 0) td.scope = 'row';
        tr.append(td);
      });
      body.append(tr);
    });
    $('table-caption').textContent = `${years[i]} 年街区数据（按风险分从高到低）`;
  }

  // ---- scenario -----------------------------------------------------
  function renderScenario() {
    const i = lastIdx;
    const gain = state.gain;
    const added = gain * meta.projection_horizon_years;
    const projected = rows.map((n) => {
      const canopy = n.canopy[i] + added;
      const heat = Math.max(0.1, n.night_heat[i] - added * meta.canopy_heat_coefficient_c_per_pp + meta.projection_horizon_years * meta.annual_warming_c);
      return { canopy, heat, score: heat * (0.6 + n.vulnerability / 100), population: n.population };
    });
    const mean = projected.reduce((sum, n) => sum + n.canopy, 0) / projected.length;
    const below = projected.filter((n) => n.canopy < targetCanopy).length;
    const priorityCount = projected.filter((n) => n.score >= threshold).length;
    const exposedPop = projected.filter((n) => n.heat >= exposureHeat).reduce((sum, n) => sum + n.population, 0);
    const exposedShare = (exposedPop / totalPop) * 100;

    $('gain-value').textContent = gain.toFixed(2);
    $('gain-slider').setAttribute('aria-valuetext', `每年新增树冠 ${gain.toFixed(2)} 个百分点`);
    $('scenario-mean').textContent = f1(mean);
    $('scenario-below').textContent = String(below);
    $('scenario-priority').textContent = String(priorityCount);
    $('scenario-exposed').textContent = f1(exposedShare);
    const fill = $('target-bar-fill');
    fill.style.width = `${clamp((mean / 40) * 100, 0, 100)}%`;
    fill.classList.toggle('is-over', mean > targetCanopy);
    const gap = targetCanopy - mean;
    const gapEl = $('scenario-gap');
    if (gap > 0) {
      gapEl.textContent = `距 ${targetCanopy}% 目标 ${f1(gap)} pp`;
      gapEl.classList.remove('is-over');
    } else if (gap < 0) {
      gapEl.textContent = `超出 ${targetCanopy}% 目标 ${f1(Math.abs(gap))} pp`;
      gapEl.classList.add('is-over');
    } else {
      gapEl.textContent = `恰好达到 ${targetCanopy}% 目标`;
      gapEl.classList.remove('is-over');
    }
  }

  // ---- orchestration -----------------------------------------------
  function render({ animate = false, yearChanged = false } = {}) {
    if (yearChanged) hideTooltip();
    renderYearControls();
    renderKpis(animate);
    renderScatter(yearChanged);
    renderRank();
    renderExposure();
    renderDetail();
    renderTable();
    syncPlayButton();
  }

  function selectNeighbourhood(id) {
    if (!rowById.has(id) || state.selectedId === id) return;
    state.selectedId = id;
    render({ animate: false, yearChanged: false });
  }

  function setYear(index, { animate = true } = {}) {
    const next = clamp(index, 0, lastIdx);
    state.yearIdx = next;
    render({ animate, yearChanged: true });
  }

  function syncPlayButton() {
    const button = $('play-button');
    const label = $('play-label');
    if (!button || !label) return;
    button.setAttribute('aria-pressed', String(state.playing));
    label.textContent = state.playing ? '暂停' : state.yearIdx === lastIdx ? '播放六年' : '继续播放';
  }

  function stopPlayback() {
    if (state.timer) window.clearInterval(state.timer);
    state.timer = null;
    state.playing = false;
    syncPlayButton();
  }

  function startPlayback() {
    if (state.playing) {
      stopPlayback();
      return;
    }
    if (state.yearIdx === lastIdx) setYear(0, { animate: false });
    state.playing = true;
    syncPlayButton();
    state.timer = window.setInterval(() => {
      if (state.yearIdx >= lastIdx) {
        stopPlayback();
        return;
      }
      setYear(state.yearIdx + 1, { animate: true });
      if (state.yearIdx >= lastIdx) stopPlayback();
    }, 1200);
  }

  // ---- wiring -------------------------------------------------------
  function init() {
    tip = $('chart-tooltip');
    srStatus = $('sr-status');

    const yearButtonsHost = $('year-buttons');
    years.forEach((year, idx) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'year-btn';
      button.dataset.year = String(year);
      button.setAttribute('aria-label', `选择 ${year} 年`);
      button.setAttribute('aria-pressed', 'false');
      const node = document.createElement('span');
      node.className = 'year-node';
      node.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.className = 'year-label';
      label.textContent = String(year);
      button.append(node, label);
      button.addEventListener('click', () => {
        stopPlayback();
        if (state.yearIdx !== idx) setYear(idx, { animate: true });
      });
      yearButtonsHost.append(button);
      yearButtons.push(button);
    });

    scatterEl.classList.add('is-init');
    rankEl.classList.add('is-init');
    exposureEl.classList.add('is-init');
    buildScatter();
    buildRank();
    buildExposure();

    $('play-button').addEventListener('click', startPlayback);
    $('gain-slider').addEventListener('input', (event) => {
      state.gain = Number(event.target.value);
      renderScenario();
    });

    window.addEventListener('resize', hideTooltip);
    window.addEventListener('scroll', hideTooltip, true);
    window.addEventListener('pagehide', stopPlayback);

    render({ animate: false, yearChanged: false });
    renderScenario();

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        scatterEl.classList.remove('is-init');
        rankEl.classList.remove('is-init');
        exposureEl.classList.remove('is-init');
      });
    });
  }

  init();
})();
