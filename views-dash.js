/* =====================================================================
   DASHBOARD — chỉ số + biểu đồ theo dõi trực tiếp (Admin, Điều phối, Kế toán)
   Biểu đồ vẽ bằng SVG / CSS (không cần thư viện ngoài, mở được khi mất mạng); màu lấy từ biến CSS của giao diện.
   Số liệu tính từ dữ liệu trên máy (đã đồng bộ Supabase) nên tự cập nhật khi có thay đổi.
   ===================================================================== */
const BI_C = { ok: 'var(--success)', fail: 'var(--danger)', open: 'var(--warning)', wait: 'var(--info)', main: 'var(--dept)' };
const pctTxt = x => (x == null || !isFinite(x)) ? '—' : num(x, 1) + '%';
const niceTop = m => { if (m <= 5) return Math.max(1, Math.ceil(m)); const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };

/* ---------- Số liệu ---------- */
function biAgg(list) {
  const ok = list.filter(o => OK_ST.includes(o.status)), fail = list.filter(o => o.status === 'giao_that_bai');
  const dwell = ok.map(o => minsBetween(o.tArrive, o.tDelivered)).filter(x => x != null && x >= 0);
  const lead = ok.map(o => (o.orderDate && o.tDelivered) ? diffDays(o.orderDate, localDate(new Date(o.tDelivered))) : null).filter(x => x != null && x >= 0);
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  return {
    n: list.length, ok: ok.length, fail: fail.length, done: ok.length + fail.length,
    progress: list.length ? (ok.length + fail.length) / list.length * 100 : null,
    rate: (ok.length + fail.length) ? ok.length / (ok.length + fail.length) * 100 : null,   // trên các đơn đã có kết quả
    ontime: ok.length ? ok.filter(o => !dueInfo(o).late).length / ok.length * 100 : null,
    cartons: ok.reduce((s, o) => s + cartonsOf(o), 0), kg: ok.reduce((s, o) => s + kgOf(o), 0),
    dwell: avg(dwell), lead: avg(lead),
    photoPct: ok.length ? ok.filter(o => (o.photos || []).length).length / ok.length * 100 : null,
  };
}
function biTrips(os, a, b, driver) {
  const ts = DB.trips.filter(t => t.status !== 'huy' && t.date >= a && t.date <= b && (!driver || t.driverId === driver));
  const stops = ts.map(t => tripOrders(t).length).filter(x => x > 0);
  const loads = ts.map(t => { const v = DB.vehicles.find(x => x.plate === t.vehicle), cap = v && Number(v.capacityKg); const kg = tripOrders(t).reduce((s, o) => s + kgOf(o), 0); return cap > 0 && kg > 0 ? kg / cap * 100 : null; }).filter(x => x != null);
  const both = ts.filter(t => t.status === 'hoan_thanh' && t.planMin > 0 && minsBetween(t.tLoadStart, t.tReturn) != null);
  const act = both.reduce((s, t) => s + minsBetween(t.tLoadStart, t.tReturn), 0), plan = both.reduce((s, t) => s + t.planMin, 0);
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  return { n: ts.length, stops: avg(stops), load: avg(loads), timeRatio: plan > 0 ? act / plan * 100 : null, nTime: both.length };
}
function biBuckets(os, a, b) {
  const span = diffDays(a, b) + 1, mode = span <= 45 ? 'd' : span <= 200 ? 'w' : 'm';
  const keyOf = d => mode === 'd' ? d : mode === 'w' ? addDays(d, -((dt0(d).getDay() + 6) % 7)) : d.slice(0, 7);
  const labelOf = k => mode === 'm' ? k.slice(5) + '/' + k.slice(2, 4) : fmtD(k).slice(0, 5);
  const keys = []; for (let d = a, i = 0; d <= b && i < 4000; d = addDays(d, 1), i++) { const k = keyOf(d); if (keys[keys.length - 1] !== k) keys.push(k); }
  const map = new Map(keys.map(k => [k, []]));
  os.forEach(o => { const k = keyOf(o.date); if (map.has(k)) map.get(k).push(o); });
  return { mode, rows: keys.map(k => ({ k, label: labelOf(k), ag: biAgg(map.get(k)), list: map.get(k) })) };
}

/* ---------- Biểu đồ SVG / CSS ---------- */
function chartBars(cols, o = {}) {
  const W = 640, H = o.h || 230, pl = 36, pr = 8, pt = 10, pb = 28, plotH = H - pt - pb;
  const max = Math.max(1, ...cols.map(c => c.parts.reduce((s, p) => s + p.v, 0))), top = niceTop(max);
  const ticks = top <= 5 ? Array.from({ length: top + 1 }, (_, i) => i) : [0, top / 2, top];
  const bw = (W - pl - pr) / Math.max(cols.length, 1), gap = Math.min(8, bw * 0.25), every = Math.ceil(cols.length / 12);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || 'Biểu đồ cột')}">`;
  ticks.forEach(t => { const y = pt + plotH * (1 - t / top); s += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 6}" y="${y + 4}" text-anchor="end">${num(t, 0)}</text>`; });
  cols.forEach((c, i) => {
    let y0 = pt + plotH; const x = pl + i * bw + gap / 2, w = Math.max(2, bw - gap);
    c.parts.forEach(p => { if (p.v <= 0) return; const h = p.v / top * plotH; y0 -= h; s += `<rect x="${x}" y="${y0}" width="${w}" height="${h}" rx="2" style="fill:${p.c}"><title>${esc(c.title || c.label)} – ${esc(p.n)}: ${num(p.v, 0)}</title></rect>`; });
    if (i % every === 0) s += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${esc(c.label)}</text>`;
  });
  return s + '</svg>';
}
function chartLines(labels, series, o = {}) {
  const W = 640, H = o.h || 230, pl = 36, pr = 26, pt = 10, pb = 28, plotH = H - pt - pb, n = labels.length, every = Math.ceil(n / 12);
  const X = i => pl + (n <= 1 ? (W - pl - pr) / 2 : i * (W - pl - pr) / (n - 1)), Y = v => pt + plotH * (1 - Math.min(100, Math.max(0, v)) / 100);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || 'Biểu đồ đường')}">`;
  [0, 25, 50, 75, 100].forEach(t => { s += `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${pl - 6}" y="${Y(t) + 4}" text-anchor="end">${t}%</text>`; });
  labels.forEach((l, i) => { if (i % every === 0) s += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${esc(l)}</text>`; });
  series.forEach(se => {
    let seg = []; const flush = () => { if (seg.length > 1) s += `<polyline fill="none" stroke-width="2.5" stroke-linejoin="round" style="stroke:${se.c}" points="${seg.join(' ')}"/>`; seg = []; };
    se.vals.forEach((v, i) => { if (v == null) return flush(); seg.push(`${X(i)},${Y(v)}`); });
    flush();
    se.vals.forEach((v, i) => { if (v != null) s += `<circle cx="${X(i)}" cy="${Y(v)}" r="3.5" style="fill:${se.c}"><title>${esc(labels[i])} – ${esc(se.name)}: ${num(v, 1)}%</title></circle>`; });
  });
  return s + '</svg>';
}
function chartDonut(parts, centerTop, centerSub) {
  const total = parts.reduce((s, p) => s + p.v, 0), r = 50, C = 2 * Math.PI * r; let off = 0;
  let s = `<svg viewBox="0 0 140 140" class="donut" role="img" aria-label="Biểu đồ tròn tình trạng đơn"><circle cx="70" cy="70" r="${r}" fill="none" stroke-width="22" style="stroke:var(--info-soft)"/>`;
  if (total > 0) parts.forEach(p => { if (p.v <= 0) return; const len = p.v / total * C; s += `<circle cx="70" cy="70" r="${r}" fill="none" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)" style="stroke:${p.c}"><title>${esc(p.n)}: ${num(p.v, 0)} (${num(p.v / total * 100, 1)}%)</title></circle>`; off += len; });
  s += `<text x="70" y="68" text-anchor="middle" class="dn-top">${esc(centerTop)}</text><text x="70" y="86" text-anchor="middle" class="dn-sub">${esc(centerSub)}</text></svg>`;
  return s;
}
const legend = parts => `<div class="legend">${parts.map(p => `<span><i style="background:${p.c}"></i>${esc(p.n)}${p.v != null ? ` <b>${num(p.v, 0)}</b>` : ''}</span>`).join('')}</div>`;
function hbars(rows, o = {}) {
  const max = Math.max(1, ...rows.map(r => (r.parts || [{ v: r.v }]).reduce((s, p) => s + p.v, 0)));
  if (!rows.length) return '<div class="small muted" style="padding:var(--space-3) 0">Chưa có dữ liệu trong khoảng ngày này.</div>';
  return rows.map(r => {
    const parts = r.parts || [{ v: r.v, c: r.c || BI_C.main, n: '' }];
    return `<div class="hb"><span class="hl" title="${esc(r.label)}">${esc(r.label)}</span><div class="ht">${parts.map(p => `<i style="width:${p.v / max * 100}%;background:${p.c || BI_C.main}" title="${esc((p.n ? p.n + ': ' : '') + num(p.v, 0))}"></i>`).join('')}</div><b class="hv">${esc(r.text != null ? r.text : num(parts.reduce((s, p) => s + p.v, 0), 0))}</b></div>`;
  }).join('');
}
function dlt(cur, prev, has, o = {}) {
  if (!has || cur == null || prev == null) return '';
  const d = o.rate ? cur - prev : (prev ? (cur - prev) / prev * 100 : (cur ? null : 0));
  if (d == null || !isFinite(d)) return '';
  if (Math.abs(d) < 0.05) return '<span class="small muted">= kỳ trước</span>';
  const up = d > 0, good = up === (o.goodUp !== false);
  return `<span class="delta nn-tone-${good ? 'success' : 'danger'}">${up ? '▲' : '▼'} ${num(Math.abs(d), 1)}${o.rate ? ' điểm %' : '%'}</span> <span class="small muted">so với kỳ trước</span>`;
}

/* ---------- Màn hình ---------- */
function vBI() {
  const f = STATE.f, all = STATE.range.preset === 'all';
  let [a, b] = rangeOn();
  const base = DB.orders.filter(o => !f.driver || o.driverId === f.driver);
  if (all) { const ds = base.map(o => o.date).filter(Boolean).sort(); a = ds[0] || today(); b = ds[ds.length - 1] || today(); }
  const os = base.filter(o => o.date >= a && o.date <= b);
  const len = diffDays(a, b) + 1, pa = addDays(a, -len), pb = addDays(a, -1), hasPrev = !all;
  const cur = biAgg(os), prev = hasPrev ? biAgg(base.filter(o => o.date >= pa && o.date <= pb)) : null;
  const tr = biTrips(os, a, b, f.driver), trPrev = hasPrev ? biTrips([], pa, pb, f.driver) : null;

  // Cảnh báo (tính trên toàn bộ đơn chưa xong, không phụ thuộc khoảng ngày)
  const open = base.filter(o => !isDone(o)), late = open.filter(o => o.dueDate && o.dueDate < today());
  const lateMax = late.reduce((m, o) => Math.max(m, diffDays(o.dueDate, today())), 0);
  const waitAdm = base.filter(o => o.status === 'giao_thanh_cong' || (o.status === 'giao_that_bai' && !o.adminConfirmAt));
  const oldestH = waitAdm.map(o => minsBetween(o.tDelivered || o.tFailed, new Date().toISOString())).filter(x => x != null).reduce((m, x) => Math.max(m, x), 0) / 60;
  const unassigned = base.filter(o => o.status === 'cho_phan_cong');

  // Xu hướng
  const bk = biBuckets(os, a, b);
  const barCols = bk.rows.map(r => ({ label: r.label, title: bk.mode === 'd' ? `${wday(r.k)} ${fmtD(r.k)}` : r.label, parts: [{ v: r.ag.ok, c: BI_C.ok, n: 'Giao thành công' }, { v: r.ag.fail, c: BI_C.fail, n: 'Không giao được' }, { v: r.ag.n - r.ag.done, c: BI_C.open, n: 'Chưa xong' }] }));
  const modeTxt = { d: 'theo ngày', w: 'theo tuần', m: 'theo tháng' }[bk.mode];

  // Tình trạng đơn (trong khoảng ngày)
  const cnt = st => os.filter(o => st.includes(o.status)).length;
  const stParts = [{ n: 'Chờ phân công', v: cnt(['cho_phan_cong']), c: BI_C.wait }, { n: 'Đang xử lý', v: cnt(['da_phan_cong', 'da_nhan', 'dang_giao', 'da_den']), c: BI_C.open },
    { n: 'Chờ Admin duyệt', v: cnt(['giao_thanh_cong']), c: BI_C.main }, { n: 'Hoàn tất', v: cnt(['hoan_tat']), c: BI_C.ok }, { n: 'Không giao được', v: cnt(['giao_that_bai']), c: BI_C.fail }];

  // Đơn chưa giao theo hạn
  const dueN = o => diffDays(today(), o.dueDate || today());
  const ageRows = [['Quá hạn trên 7 ngày', o => dueN(o) < -7, BI_C.fail], ['Quá hạn 4–7 ngày', o => dueN(o) >= -7 && dueN(o) <= -4, BI_C.fail], ['Quá hạn 2–3 ngày', o => dueN(o) >= -3 && dueN(o) <= -2, BI_C.fail], ['Quá hạn 1 ngày', o => dueN(o) === -1, BI_C.fail],
    ['Hạn hôm nay', o => dueN(o) === 0, BI_C.open], ['Còn 1–2 ngày', o => dueN(o) >= 1 && dueN(o) <= 2, BI_C.wait], ['Còn từ 3 ngày', o => dueN(o) >= 3, BI_C.wait]].map(([label, fn, c]) => ({ label, v: open.filter(fn).length, c }));

  // Theo tài xế / tỉnh / lý do / giờ giao
  const drvRows = drivers(true).map(u => { const l = os.filter(o => o.driverId === u.id), g = biAgg(l); return { label: u.name, n: l.length, text: `${g.n} đơn · TC ${pctTxt(g.rate)}`, parts: [{ v: g.ok, c: BI_C.ok, n: 'Giao TC' }, { v: g.fail, c: BI_C.fail, n: 'Không giao được' }, { v: g.n - g.done, c: BI_C.open, n: 'Chưa xong' }] }; }).filter(r => r.n).sort((x, y) => y.n - x.n).slice(0, 10);
  const provs = [...new Set(os.map(o => o.province || 'Chưa rõ tỉnh'))].map(p => { const g = biAgg(os.filter(o => (o.province || 'Chưa rõ tỉnh') === p)); return { label: p, v: g.n, c: BI_C.main, text: `${g.n} · đúng hạn ${pctTxt(g.ontime)}` }; }).sort((x, y) => y.v - x.v).slice(0, 8);
  const reasons = {}; os.filter(o => o.status === 'giao_that_bai').forEach(o => { const k = (o.failReason || 'Khác').split(' – ')[0]; reasons[k] = (reasons[k] || 0) + 1; });
  const reasonRows = Object.entries(reasons).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ label: k, v, c: BI_C.fail }));
  const failCust = {}; os.filter(o => o.status === 'giao_that_bai').forEach(o => { const k = o.customerName || o.customerCode || '—'; failCust[k] = (failCust[k] || 0) + 1; });
  const custRows = Object.entries(failCust).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k, v]) => ({ label: k, v, c: BI_C.fail }));
  const hours = Array.from({ length: 15 }, (_, i) => ({ h: i + 6, v: 0 }));
  os.filter(o => OK_ST.includes(o.status) && o.tDelivered).forEach(o => { const h = new Date(o.tDelivered).getHours(); const x = hours.find(y => y.h === h); if (x) x.v++; });
  const hourCols = hours.map(x => ({ label: `${x.h}h`, parts: [{ v: x.v, c: BI_C.main, n: 'Giao thành công' }] }));

  const sub = (k, extra = '') => `<span>${k}</span>${extra}`;
  const now = new Date();
  return `
  ${pageTitle('Dashboard theo dõi giao hàng', `<span class="small muted">Tự cập nhật · lúc ${fmtHM(now.toISOString())}:${String(now.getSeconds()).padStart(2, '0')}</span>`)}
  <div class="filters">${rangeBar('Khoảng ngày', true, true)}${fsel('Tài xế', 'driver', driverOpts(true), f.driver, { empty: 'Tất cả tài xế', cls: 'narrow', attrs: 'data-chg="f"' })}</div>
  ${hasPrev ? `<p class="small muted" style="margin:0 0 var(--space-3)">So sánh với kỳ trước: ${fmtD(pa)}${pa === pb ? '' : ' – ' + fmtD(pb)} (${num(len, 0)} ngày).</p>` : ''}

  <h3 class="mb">Cần xử lý ngay</h3>
  <div class="kpis">
    ${kpi('Quá hạn chưa giao', num(late.length, 0), '', late.length ? `<span>Trễ lâu nhất <b>${num(lateMax, 0)}</b> ngày</span>` : '<span>Không có đơn trễ</span>', late.length ? ['danger', 'Quá hạn'] : ['success', 'Ổn'])}
    ${kpi('Chờ Admin duyệt', num(waitAdm.length, 0), '', waitAdm.length ? `<span>Lâu nhất <b>${num(oldestH, 1)}</b> giờ</span>` : '<span>Đã duyệt hết</span>', waitAdm.length ? ['warning', 'Chờ duyệt'] : null)}
    ${kpi('Chờ phân công', num(unassigned.length, 0), '', '<span>Tất cả các ngày</span>', unassigned.length ? ['warning', 'Cần giao việc'] : null)}
    ${kpi('Đơn đang mở', num(open.length, 0), '', '<span>Chưa giao / chưa có kết quả</span>')}
  </div>

  <h3 class="mt2 mb">Kết quả giao hàng · ${rangeLabel() === 'Tất cả các ngày' ? `${fmtD(a)} – ${fmtD(b)}` : rangeLabel()}</h3>
  <div class="kpis">
    ${kpi('Tổng đơn', num(cur.n, 0), '', dlt(cur.n, prev && prev.n, hasPrev))}
    ${kpi('Tiến độ hoàn thành', pctTxt(cur.progress), '', `<span>${num(cur.done, 0)}/${num(cur.n, 0)} đơn đã có kết quả</span>`)}
    ${kpi('Tỷ lệ giao thành công', pctTxt(cur.rate), '', dlt(cur.rate, prev && prev.rate, hasPrev, { rate: true }) || '<span>Trên đơn đã có kết quả</span>')}
    ${kpi('Giao đúng hạn', pctTxt(cur.ontime), '', dlt(cur.ontime, prev && prev.ontime, hasPrev, { rate: true }) || '<span>Trên đơn giao thành công</span>')}
    ${kpi('Không giao được', num(cur.fail, 0), '', dlt(cur.fail, prev && prev.fail, hasPrev, { goodUp: false }), cur.fail ? ['danger', 'Cần xử lý'] : null)}
    ${kpi('Khối lượng đã giao', gNum(cur.kg), 'g', `<span>Thùng: <b>${num(cur.cartons, 0)}</b></span>${dlt(cur.kg, prev && prev.kg, hasPrev)}`)}
  </div>

  <h3 class="mt2 mb">Hiệu suất vận hành</h3>
  <div class="kpis">
    ${kpi('Số chuyến', num(tr.n, 0), '', dlt(tr.n, trPrev && trPrev.n, hasPrev))}
    ${kpi('Điểm giao TB / chuyến', tr.stops == null ? '—' : num(tr.stops, 1), '', '<span>Nhiều điểm = gom tuyến tốt</span>')}
    ${kpi('Tải xe trung bình', pctTxt(tr.load), '', '<span>Khối lượng / tải trọng xe</span>', tr.load != null && tr.load < 40 ? ['warning', 'Xe còn trống nhiều'] : null)}
    ${kpi('Thực tế so với kế hoạch', pctTxt(tr.timeRatio), '', `<span>${tr.nTime ? `Trên ${num(tr.nTime, 0)} chuyến đã về kho` : 'Chưa có chuyến hoàn thành'}</span>`, tr.timeRatio != null && tr.timeRatio > 115 ? ['warning', 'Chạy lố giờ'] : null)}
    ${kpi('Từ đặt hàng đến giao', cur.lead == null ? '—' : num(cur.lead, 1), 'ngày', dlt(cur.lead, prev && prev.lead, hasPrev, { goodUp: false }) || '<span>Trung bình, đơn giao thành công</span>')}
    ${kpi('Thời gian tại điểm giao', cur.dwell == null ? '—' : num(cur.dwell, 0), 'phút', '<span>Từ đến điểm đến giao xong</span>')}
    ${kpi('Đơn giao có ảnh', pctTxt(cur.photoPct), '', '<span>Tuân thủ chụp ảnh check-in</span>', cur.photoPct != null && cur.photoPct < 95 ? ['warning', 'Thiếu ảnh'] : null)}
  </div>

  <div class="split mt2">
    <div class="card"><h3 class="mb">Số đơn ${modeTxt}</h3>${os.length ? chartBars(barCols, { label: 'Số đơn theo thời gian, xếp chồng theo kết quả' }) + legend([{ n: 'Giao thành công', c: BI_C.ok }, { n: 'Không giao được', c: BI_C.fail }, { n: 'Chưa xong', c: BI_C.open }]) : '<div class="empty">Chưa có đơn trong khoảng ngày này.</div>'}</div>
    <div class="card"><h3 class="mb">Tỷ lệ giao thành công và đúng hạn ${modeTxt}</h3>${os.length ? chartLines(bk.rows.map(r => r.label), [{ name: 'Giao thành công', c: BI_C.ok, vals: bk.rows.map(r => r.ag.rate) }, { name: 'Giao đúng hạn', c: BI_C.main, vals: bk.rows.map(r => r.ag.ontime) }], { label: 'Tỷ lệ giao thành công và đúng hạn' }) + legend([{ n: 'Giao thành công', c: BI_C.ok }, { n: 'Giao đúng hạn', c: BI_C.main }]) : '<div class="empty">Chưa có đơn trong khoảng ngày này.</div>'}</div>
  </div>

  <div class="split mt2">
    <div class="card"><h3 class="mb">Tình trạng đơn</h3>${os.length ? `<div class="donut-wrap">${chartDonut(stParts, num(os.length, 0), 'đơn')}<div class="grow">${legend(stParts.map(p => ({ ...p, n: `${p.n} (${os.length ? num(p.v / os.length * 100, 0) : 0}%)` })))}</div></div>` : '<div class="empty">Chưa có đơn.</div>'}</div>
    <div class="card"><h3 class="mb">Đơn chưa giao theo hạn <span class="small muted">· tất cả các ngày</span></h3>${hbars(ageRows)}</div>
  </div>

  <div class="split mt2">
    <div class="card"><h3 class="mb">Theo tài xế <span class="small muted">· tối đa 10 người nhiều đơn nhất</span></h3>${hbars(drvRows)}${drvRows.length ? legend([{ n: 'Giao TC', c: BI_C.ok }, { n: 'Không giao được', c: BI_C.fail }, { n: 'Chưa xong', c: BI_C.open }]) : ''}</div>
    <div class="card"><h3 class="mb">Theo tỉnh / thành</h3>${hbars(provs)}</div>
  </div>

  <div class="split mt2">
    <div class="card"><h3 class="mb">Giờ giao thành công trong ngày</h3>${cur.ok ? chartBars(hourCols, { h: 200, label: 'Số đơn giao thành công theo giờ' }) : '<div class="empty">Chưa có đơn giao thành công.</div>'}</div>
    <div class="card"><h3 class="mb">Lý do không giao được</h3>${hbars(reasonRows)}<h3 class="mt2 mb">Khách không nhận được nhiều nhất</h3>${hbars(custRows)}</div>
  </div>
  <p class="small muted mt2">Cách tính: <b>Tỷ lệ giao thành công</b> = đơn giao thành công / đơn đã có kết quả (thành công + không giao được). <b>Đúng hạn</b> = đơn giao thành công không trễ hạn giao / đơn giao thành công. <b>Kỳ trước</b> = khoảng ngày liền trước có cùng độ dài. Màn hình tự cập nhật khi có dữ liệu mới từ các máy khác.</p>`;
}
