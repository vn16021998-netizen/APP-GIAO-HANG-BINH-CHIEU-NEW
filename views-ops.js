'use strict';
/* =====================================================================
   views-ops.js — Tổng quan, Đơn giao (nhập Excel), Giao việc nhiều ngày, Chuyến giao
   ===================================================================== */
const driverOpts = (all = false) => drivers(all).map(u => [u.id, `${u.name} (${u.id})`]);
const vehicleOpts = () => DB.vehicles.map(v => [v.plate, `${v.plate}${v.type ? ' · ' + v.type : ''}`]);
// Đơn được Admin cho giao lại: ghi rõ đã giao mấy lần, chữ đỏ
const attTag = (o, block = true) => (o && o.attempts > 0) ? `<${block ? 'div' : 'span'} class="small bold nn-tone-danger">Đã giao ${num(o.attempts, 0)} lần</${block ? 'div' : 'span'}>` : '';
const provOpts = () => provinceNames().map(p => [p, p]);
const dayChips = (a, b) => { const r = []; for (let d = a, i = 0; d <= b && i < 21; d = addDays(d, 1), i++) r.push(d); return r; };

/* =====================================================================
   TỔNG QUAN — tiến độ theo thời gian thực, theo tài xế
   ===================================================================== */
function vDash() {
  const f = STATE.f, [ra, rb] = rangeOn();
  const inR = DB.orders.filter(o => inRange(o.date) && (!f.driver || o.driverId === f.driver));
  const c = st => inR.filter(o => st.includes(o.status)).length;
  const okN = c(OK_ST), failN = c(['giao_that_bai']);
  const overdue = DB.orders.filter(o => !isDone(o) && o.dueDate && o.dueDate < today() && (!f.driver || o.driverId === f.driver));
  const doneOnTime = inR.filter(o => OK_ST.includes(o.status) && !dueInfo(o).late).length;
  const waitAdmin = DB.orders.filter(o => o.status === 'giao_thanh_cong' || (o.status === 'giao_that_bai' && !o.adminConfirmAt)).length;
  const ret = isAdmin() ? (() => { const m = S().retentionMonths || 3, st = oldDataStats(retentionCutoff(m)); return st.orders + st.logs + st.trips ? alertBox('info', `Có dữ liệu cũ hơn ${m} tháng`, `${num(st.orders, 0)} đơn, ${num(st.photos, 0)} ảnh, ${num(st.logs, 0)} nhật ký. Vào <a href="#" data-act="tab" data-id="admin">Quản trị</a> để xác nhận chỉ giữ ${m} tháng gần nhất trên app (đám mây và OneDrive vẫn lưu đủ).`) : ''; })() : '';
  return `
  ${pageTitle('Tổng quan giao hàng', can('map') ? btn(`${ico('map')} Theo dõi bản đồ`, 'tab', 'map', 'secondary') : '')}
  ${MIGRATION && !localStorage.getItem('bc_mig_' + MIGRATION.to) ? alertBox('success', `Đã nâng cấp app lên phiên bản ${APP_VERSION}`, `Dữ liệu của bạn được giữ nguyên${MIGRATION.demo ? `; đã gỡ ${num(MIGRATION.demo, 0)} mục dữ liệu mẫu cũ` : ''}${MIGRATION.orders ? `; chuyển ${num(MIGRATION.orders, 0)} đơn sang cấu trúc mới (bỏ thu hộ / hàng hóa, thêm hạn giao)` : ''}${MIGRATION.customers ? `; nạp ${num(MIGRATION.customers, 0)} khách hàng từ file mẫu` : ''}${MIGRATION.geo ? `; quy đổi ${num(MIGRATION.geo, 0)} địa chỉ khách hàng / đơn sang đơn vị hành chính mới (từ 01/7/2025)` : ''}.`, btn('Đã hiểu', 'migOk', '', 'secondary', 'sm')) : ''}
  ${!DB.customers.length && can('catalog.edit') ? alertBox('warning', 'Chưa có danh mục khách hàng', 'Vào Excel In/Out → “Nhập danh mục khách hàng / địa chỉ giao” và chọn 2 file Excel (hạn mức giao hàng, địa chỉ giao hàng) để nạp khách hàng, địa chỉ giao và hạn mức giao.', btn('Mở Excel In/Out', 'tab', 'data', 'primary', 'sm')) : ''}
  ${ret}
  ${waitAdmin && isAdmin() ? alertBox('warning', `${num(waitAdmin, 0)} đơn đang chờ bạn xác nhận cuối cùng`, 'Admin là người xác nhận kết quả giao.', btn('Mở trang Duyệt', 'tab', 'review', 'primary', 'sm')) : ''}
  <div class="filters">${rangeBar()}${fsel('Tài xế', 'driver', driverOpts(true), f.driver, { empty: 'Tất cả tài xế', cls: 'narrow', attrs: 'data-chg="f"' })}</div>
  <div class="kpis">
    ${kpi('Tổng đơn', num(inR.length, 0), '', `<span>Thùng: <b>${num(inR.reduce((s, o) => s + cartonsOf(o), 0), 0)}</b></span><span>Khối lượng: <b>${gTxt(inR.reduce((s, o) => s + kgOf(o), 0))}</b></span>`)}
    ${kpi('Chờ phân công', num(c(['cho_phan_cong']), 0))}
    ${kpi('Đang xử lý', num(c(['da_phan_cong', 'da_nhan', 'dang_giao', 'da_den']), 0))}
    ${kpi('Giao thành công', num(okN, 0), '', `<span>Đúng hạn: <b>${okN ? num(doneOnTime / okN * 100, 1) : '—'}%</b></span>`)}
    ${kpi('Không giao được', num(failN, 0), '', '', failN ? ['danger', 'Cần xử lý'] : null)}
    ${kpi('Quá hạn chưa giao', num(overdue.length, 0), '', `<span>Tất cả các ngày</span>`, overdue.length ? ['danger', 'Quá hạn'] : null)}
  </div>
  ${f.driver ? driverTrips(f.driver) : `
  <div class="mt2"><h3 class="mb">Tiến độ theo tài xế · ${rangeLabel()}</h3>${driverCards(inR)}</div>`}`;
}
function driverCards(inR) {
  const out = drivers(true).map(u => {
    const mo = inR.filter(o => o.driverId === u.id); if (!mo.length) return '';
    const ok = mo.filter(o => OK_ST.includes(o.status)).length, fail = mo.filter(o => o.status === 'giao_that_bai').length;
    const mt = DB.trips.filter(t => t.driverId === u.id && inRange(t.date) && t.status !== 'huy');
    const cur = mt.find(t => !['hoan_thanh', 'huy'].includes(t.status)) || mt[mt.length - 1];
    const next = mo.filter(o => !isDone(o)).sort((a, b) => (a.date + a.seq).localeCompare(b.date + b.seq))[0];
    const lastT = [...mt.flatMap(t => [t.tAccept, t.tLoadStart, t.tDepart, t.tReturn]), ...mo.flatMap(o => [o.tArrive, o.tDelivered, o.tFailed])].filter(Boolean).sort().pop();
    return `<div class="card click" data-act="pickDriver" data-id="${esc(u.id)}" style="cursor:pointer"><div class="rw sb center"><div><b>${esc(u.name)}</b> ${cur ? badge(TST, cur.status) : ''}
      <div class="small muted">${num(mt.length, 0)} chuyến · ${num(ok, 0)}/${num(mo.length, 0)} giao TC${fail ? ` · ${num(fail, 0)} không giao được` : ''} · ${gTxt(mo.reduce((s, o) => s + kgOf(o), 0))} · Check-in gần nhất: ${fmtHM(lastT)}</div></div>
      <div class="small">${next ? `Điểm kế tiếp: <b>${esc(next.customerName)}</b> (${next.eta || '—'})` : (ok + fail === mo.length ? statusTag('Đã xong việc', 'success') : '')}</div></div>
      <div class="bar mt"><i class="ok" style="width:${ok / mo.length * 100}%"></i><i class="bad" style="width:${fail / mo.length * 100}%"></i></div></div>`;
  }).join('');
  return out || '<div class="card empty">Chưa có đơn nào được giao trong khoảng ngày này.</div>';
}
ACT.migOk = () => { localStorage.setItem('bc_mig_' + MIGRATION.to, '1'); renderView(); };
ACT.pickDriver = id => { STATE.f.driver = id; renderView(); window.scrollTo(0, 0); };
// Tất cả chuyến của 1 tài xế trong khoảng ngày, lọc theo trạng thái / từ khóa
function driverTrips(did) {
  const f = STATE.f, q = vnorm(f.tq || ''), u = byId('users', did);
  let ts = DB.trips.filter(t => t.driverId === did && inRange(t.date) && (f.ts ? t.status === f.ts : t.status !== 'huy' || f.ts === 'huy')).sort((a, b) => b.date.localeCompare(a.date) || a.code.localeCompare(b.code));
  if (q) ts = ts.filter(t => vnorm([t.code, ...tripOrders(t).map(o => `${o.code} ${o.customerName} ${o.province}`)].join(' ')).includes(q));
  const list = ts.map(t => {
    const os = tripOrders(t), ok = os.filter(o => OK_ST.includes(o.status)).length, fail = os.filter(o => o.status === 'giao_that_bai').length;
    return `<div class="card"><div class="rw sb center"><div><b class="nn-mono">${esc(t.code)}</b> ${badge(TST, t.status)} <span class="small muted">${wday(t.date)} ${fmtD(t.date)} · Xe ${esc(t.vehicle || '—')}</span>
      <div class="small muted">${num(os.length, 0)} điểm · ${loadTxt(t)} · ~${num(t.planKm || 0, 1)} km · dự kiến ${t.plannedStart}→${t.planEnd || '—'} · Lên hàng ${fmtHM(t.tLoadStart)} · Đi ${fmtHM(t.tDepart)} · Về ${fmtHM(t.tReturn)}</div></div>
      <div class="rw center">${can('map') ? btn(`${ico('map', 16)} Hành trình`, 'mapTrip', t.code, 'secondary', 'sm') : ''}${can('trip.edit') ? btn('Chi tiết', 'openTrip', t.code, 'secondary', 'sm') : ''}</div></div>
      <div class="bar mt"><i class="ok" style="width:${os.length ? ok / os.length * 100 : 0}%"></i><i class="bad" style="width:${os.length ? fail / os.length * 100 : 0}%"></i></div>
      <details class="mt"><summary class="small">Xem ${num(os.length, 0)} điểm giao</summary>${tbl(['TT', 'Mã đơn', 'Khách hàng', 'Hạn giao', 'Dự kiến', 'Đến điểm', 'Giao TC', 'Trạng thái'], os.map(o => `<tr class="click" data-act="openOrder" data-id="${esc(o.code)}"><td>${o.seq || ''}</td><td class="nn-mono">${esc(o.code)}</td><td>${esc(o.customerName)}</td><td>${dueTag(o)}</td><td>${o.eta || ''}</td><td>${fmtHM(o.tArrive)}</td><td>${fmtHM(o.tDelivered)}</td><td>${badge(OST, o.status)}</td></tr>`))}</details></div>`;
  }).join('');
  return `<div class="mt2"><div class="rw sb center mb"><h3>Các chuyến của ${esc(u?.name || did)} · ${rangeLabel()}</h3>${btn('← Tất cả tài xế', 'pickDriver', '', 'secondary', 'sm')}</div>
    <div class="filters">${fsel('Trạng thái chuyến', 'ts', [...Object.entries(TST).map(([k, v]) => [k, v[0]])], f.ts, { empty: 'Đang có (ẩn đã hủy)', cls: 'narrow', attrs: 'data-chg="f"' })}${fld('Tìm trong chuyến', 'tq', f.tq || '', { cls: 'grow', ph: 'Mã chuyến, mã đơn, khách, tỉnh…', attrs: 'data-inp="1"' })}</div>
    ${list || '<div class="card empty">Không có chuyến nào trong khoảng ngày / bộ lọc này.</div>'}</div>`;
}
const loadTxt = t => { const l = tripLoad(t), c = capOfVeh(t.vehicle); return `<span class="${capOn() && c && l > c ? 'nn-tone-danger bold' : ''}">${num(l, 1)}${c ? '/' + num(c, 0) : ''} kg</span>`; };

/* =====================================================================
   ĐƠN GIAO
   ===================================================================== */
function filteredOrders() {
  const f = STATE.f, q = vnorm(f.q || ''), df = f.df || 'date';
  return DB.orders.filter(o =>
    (f.allDates === '1' || inRange(o[df])) &&
    (!f.status || o.status === f.status) && (!f.driver || o.driverId === f.driver) && (!f.prov || o.province === f.prov) &&
    (!f.late || (!isDone(o) && o.dueDate && o.dueDate < today())) &&
    (!q || vnorm([o.code, o.refNo, o.customerName, o.customerCode, o.address, o.addressNew, o.addrCode, o.phone, o.tripCode, o.province, o.district].join(' ')).includes(q))
  ).sort((a, b) => (a.dueDate || a.date).localeCompare(b.dueDate || b.date) || a.code.localeCompare(b.code));
}
const canDelOrder = o => o && (isAdmin() || (o.status === 'cho_phan_cong' && can('order.edit')));   // Admin: mọi trạng thái; Điều phối: chỉ đơn Chờ phân công
const selSet = () => (STATE.sel = STATE.sel || new Set());
function vOrders() {
  const os = filteredOrders(), f = STATE.f, pg = pager(os.length, 'orders', 50);
  const sel = selSet(); for (const id of [...sel]) if (!canDelOrder(byId('orders', id))) sel.delete(id);
  const delOk = can('order.edit'), waitN = os.filter(o => o.status === 'cho_phan_cong').length;
  return `
  ${pageTitle(`Đơn giao (${num(os.length, 0)})`, `${can('import') ? btn(`${ico('up')} Nhập đơn từ Excel`, 'importOrders', '', 'primary') : ''}${can('order.edit') ? btn(`${ico('plus')} Tạo đơn`, 'newOrder') : ''}${btn(`${ico('down')} Xuất Excel`, 'exportOrders')}`)}
  <div class="filters">${rangeBar('Khoảng ngày')}
    ${fsel('Lọc theo ngày', 'df', [['date', 'Ngày giao'], ['dueDate', 'Hạn giao'], ['orderDate', 'Ngày tạo đơn']], f.df || 'date', { cls: 'narrow', attrs: 'data-chg="f"' })}
    ${fsel('Phạm vi', 'allDates', [['', 'Trong khoảng'], ['1', 'Tất cả ngày']], f.allDates, { cls: 'narrow', attrs: 'data-chg="f"' })}</div>
  <div class="filters">
    ${fsel('Trạng thái', 'status', Object.entries(OST).map(([k, v]) => [k, v[0]]), f.status, { empty: 'Tất cả', cls: 'narrow', attrs: 'data-chg="f"' })}
    ${fsel('Tài xế', 'driver', driverOpts(true), f.driver, { empty: 'Tất cả', cls: 'narrow', attrs: 'data-chg="f"' })}
    ${fsel('Tỉnh', 'prov', provOpts(), f.prov, { empty: 'Tất cả tỉnh', cls: 'narrow', attrs: 'data-chg="f"' })}
    ${fsel('Hạn giao', 'late', [['1', 'Quá hạn chưa giao']], f.late, { empty: 'Tất cả', cls: 'narrow', attrs: 'data-chg="f"' })}
    ${fld('Tìm kiếm', 'q', f.q || '', { cls: 'grow', ph: 'Mã đơn, khách, địa chỉ, SĐT…', attrs: 'data-inp="1"' })}</div>
  <p class="small muted mb">${num(os.length, 0)} đơn · ${num(os.reduce((s, o) => s + cartonsOf(o), 0), 0)} thùng · ${gTxt(os.reduce((s, o) => s + kgOf(o), 0))}</p>
  ${delOk && (waitN || (isAdmin() && os.length)) ? `<div class="rw center mb" id="sel-bar">${waitN ? btn(`Chọn tất cả ${num(waitN, 0)} đơn chờ phân công`, 'selAllWait', '', 'secondary', 'sm') : ''}${isAdmin() && os.length ? btn(`Chọn tất cả ${num(os.length, 0)} đơn đang hiển thị`, 'selAllShown', '', 'secondary', 'sm') : ''}${sel.size ? btn('Bỏ chọn', 'selNone', '', 'secondary', 'sm') : ''}
    ${btn(`Xóa ${num(sel.size, 0)} đơn đã chọn`, 'delSelected', '', 'danger', 'sm', sel.size ? '' : 'disabled')}<span class="small muted">${isAdmin() ? '<b>Admin xóa được mọi loại đơn</b>; khi xóa phải chọn lý do để xác nhận.' : 'Chỉ xóa được đơn <b>Chờ phân công</b>.'}</span></div>` : ''}
  ${tbl([...(delOk ? [''] : []), 'Mã đơn', 'Ngày tạo', 'Hạn giao', 'Ngày giao', 'Khách hàng', 'Tỉnh · Phường/xã mới', ['Thùng', 'num'], ['Gram', 'num'], 'Tài xế', 'Chuyến', 'Trạng thái'], os.slice(pg.from, pg.to).map(o => `<tr class="click" data-act="openOrder" data-id="${esc(o.code)}">
    ${delOk ? `<td data-act="selOrd" data-id="${esc(o.code)}" style="width:36px">${canDelOrder(o) ? `<input type="checkbox" aria-label="Chọn đơn ${esc(o.code)}" ${sel.has(o.code) ? 'checked' : ''}>` : ''}</td>` : ''}
    <td class="nn-mono">${esc(o.code)}${attTag(o)}</td><td>${fmtD(o.orderDate)}</td><td class="nowrap">${fmtD(o.dueDate)}<div>${dueTag(o)}</div></td><td>${fmtD(o.date)}${o.date < (o.dueDate || o.date) ? '<div class="small muted">giao sớm</div>' : ''}</td>
    <td class="wrap">${esc(o.customerName)}<div class="small muted nn-mono">${esc(o.customerCode || 'chưa có trong danh mục')}</div></td><td>${esc(o.province || '')}<div class="small muted">${esc(o.ward || '')}${o.district ? `${o.ward ? ' · ' : ''}khu vực ${esc(o.district)}` : ''}</div></td>
    <td class="num">${cartonTxt(cartonsOf(o))}</td><td class="num">${gNum(kgOf(o))}</td><td>${esc(userName(o.driverId))}</td><td class="nn-mono">${esc(o.tripCode || '—')}</td><td>${badge(OST, o.status)}</td></tr>`), { empty: 'Không có đơn nào phù hợp bộ lọc. Bấm “Nhập đơn từ Excel” để thêm đơn.' })}
  ${pg.html}`;
}
ACT.selOrd = (id, el) => {
  const o = byId('orders', id); if (!canDelOrder(o)) return;
  const sel = selSet(); sel.has(id) ? sel.delete(id) : sel.add(id); renderView();
};
ACT.selAllWait = () => { const sel = selSet(); filteredOrders().filter(canDelOrder).filter(o => o.status === 'cho_phan_cong').forEach(o => sel.add(o.code)); renderView(); };
ACT.selAllShown = () => { const sel = selSet(); filteredOrders().filter(canDelOrder).forEach(o => sel.add(o.code)); renderView(); };
ACT.selNone = () => { selSet().clear(); renderView(); };
// Xóa đơn: luôn hiện hộp xác nhận, bắt buộc chọn lý do (chọn “Khác” thì bắt buộc ghi chú); lý do ghi vào Nhật ký
const DEL_REASONS = ['Nhập nhầm / trùng đơn', 'Khách hủy đơn', 'Đơn thử nghiệm', 'Sai thông tin đơn', 'Khác'];
function askDelete(list) {
  list = list.filter(canDelOrder); if (!list.length) return toast('Chưa chọn đơn nào');
  STATE.delList = list.map(o => o.code);
  const byStatus = Object.entries(list.reduce((m, o) => { const k = OST[o.status]?.[0] || o.status; m[k] = (m[k] || 0) + 1; return m; }, {}));
  const adv = list.filter(o => o.status !== 'cho_phan_cong');
  openModal(`Xác nhận xóa ${num(list.length, 0)} đơn`, `
    ${alertBox('danger', 'Xóa đơn không khôi phục được', 'Đơn bị xóa khỏi app trên mọi máy, khỏi báo cáo và đối soát. Ảnh đã chụp vẫn còn trong kho ảnh Supabase.')}
    ${adv.length ? alertBox('warning', `${num(adv.length, 0)} đơn đã phân công / đang giao / đã có kết quả`, 'Tài xế sẽ không còn thấy các đơn này trong chuyến. Chuyến chưa có đơn nào và chưa chạy sẽ được xóa theo.') : ''}
    <ul class="list-mini mt">${list.slice(0, 8).map(o => `<li><span><b class="nn-mono">${esc(o.code)}</b> · ${esc(o.customerName)}</span>${badge(OST, o.status)}</li>`).join('')}${list.length > 8 ? `<li class="muted"><span>… và ${num(list.length - 8, 0)} đơn khác</span></li>` : ''}</ul>
    <p class="small muted">${byStatus.map(([k, n]) => `${esc(k)}: ${num(n, 0)}`).join(' · ')}</p>
    <div class="rw mt" id="dl">${fsel('Lý do xóa (bắt buộc)', 'reason', DEL_REASONS.map(x => [x, x]), '', { empty: '— Chọn lý do —', cls: 'full', size: 'lg' })}${ftxt('Ghi chú (bắt buộc nếu chọn “Khác”)', 'note')}</div>
    <div class="rw mt">${btn('Không xóa', 'closeModal', '', 'secondary', 'lg', 'style="flex:1"')}${btn(`Xác nhận xóa ${num(list.length, 0)} đơn`, 'confirmDel', '', 'danger', 'lg', 'style="flex:1"')}</div>`);
}
ACT.confirmDel = () => {
  const d = formData($('#dl')), note = String(d.note || '').trim();
  if (!d.reason) return toast('Phải chọn lý do xóa');
  if (d.reason === 'Khác' && !note) return toast('Chọn “Khác” thì bắt buộc ghi chú lý do');
  const list = (STATE.delList || []).map(c => byId('orders', c)).filter(canDelOrder); if (!list.length) return closeModal();
  const why = d.reason + (note ? ' – ' + note : ''), trips = new Set();
  list.forEach(o => { if (o.tripCode) trips.add(o.tripCode); log('Xóa đơn', o.code, `${o.customerName} · ${OST[o.status]?.[0] || o.status} · Lý do: ${why}`); removeRec('orders', o.code); selSet().delete(o.code); });
  trips.forEach(c => { const t = byId('trips', c); if (!t) return; if (!tripOrders(t).length && ['moi', 'da_nhan'].includes(t.status)) removeRec('trips', c); else planTrip(t); });
  STATE.delList = null; closeModal(); toast(`Đã xóa ${num(list.length, 0)} đơn (lý do: ${d.reason})`, 4000); renderView();
};
ACT.delSelected = () => askDelete([...selSet()].map(id => byId('orders', id)));
ACT.exportOrders = () => writeWorkbook([[XL.orders.sheet, toXlRows('orders', filteredOrders())]], `DonGiao_${rangeOn()[0]}_${rangeOn()[1]}.xlsx`);

/* ---------- Tạo / sửa đơn ---------- */
function orderForm(o) {
  const isNew = !o, od = o?.orderDate || today();
  o = o || { orderDate: od, dueDate: dueFrom(od, null), timeWindow: OFFICE, serviceMin: S().defaultServiceMin };
  const code = o.code || nextCode('DH', o.orderDate, 'orders');
  const tripsOfDay = DB.trips.filter(t => t.date === (o.date || o.dueDate) && !['huy', 'hoan_thanh'].includes(t.status) && (!o.driverId || t.driverId === o.driverId));
  const c = o.customerCode ? custOf(o.customerCode) : null;
  return `<div class="rw start" id="of">
    ${fld('Mã đơn (duy nhất)', 'code', code, { readonly: !isNew, cls: 'narrow' })}${fld('Số đơn hàng xuất', 'refNo', o.refNo || '', { cls: 'narrow' })}
    ${fld('Ngày tạo đơn', 'orderDate', o.orderDate, { type: 'date', cls: 'narrow', attrs: 'data-chg="ofOrderDate"' })}
    ${fld('Hạn giao', 'dueDate', o.dueDate, { type: 'date', cls: 'narrow', attrs: 'data-chg="ofDue"' })}
    ${fld('Ngày giao theo kế hoạch', 'date', o.date || o.dueDate, { type: 'date', cls: 'narrow', msg: 'Giao sớm hơn hạn giao nếu tiện đường' })}
    ${custPicker(o.customerCode, o.customerName)}
    ${fld('Tên khách hàng', 'customerName', o.customerName || '', { required: true })}${fld('SĐT', 'phone', o.phone || '', { type: 'tel', cls: 'narrow' })}
    ${fld('Mã địa chỉ', 'addrCode', o.addrCode || '', { cls: 'narrow', list: 'dl-acode', attrs: 'data-chg="ofAddrCode"', msg: 'Chọn mã để tự điền địa chỉ' })}
    ${fld('Địa chỉ giao', 'address', o.address || '', { cls: 'grow', list: 'dl-addr', attrs: 'data-chg="ofAddr"', msg: c && (c.addresses || []).length > 1 ? `Khách có ${c.addresses.length} địa chỉ giao – bấm ô để chọn` : '' })}
    <datalist id="dl-addr">${(c?.addresses || []).map(a => `<option value="${esc(a.address)}">${esc(a.code)}</option>`).join('')}</datalist>
    <datalist id="dl-acode">${(c?.addresses || []).map(a => `<option value="${esc(a.code)}">${esc(a.address)}</option>`).join('')}</datalist>
    <div class="small full" id="of-newaddr" style="flex:1 1 100%">${newAddrHint(o.address)}</div>
    ${fsel('Tỉnh', 'province', provOpts(), o.province, { empty: '—', cls: 'narrow' })}
    ${fsel('Khung giờ nhận (trong giờ hành chính)', 'timeWindow', TIME_WINDOWS.map(x => [x, x]), o.timeWindow || OFFICE, { cls: 'narrow' })}
    ${fld('Thời gian giao tại điểm', 'serviceMin', o.serviceMin ?? '', { fmt: true, unit: 'phút', cls: 'narrow' })}
    ${fld('Số thùng', 'cartons', o.cartons ?? '', { fmt: true, unit: 'thùng', cls: 'narrow' })}${fld('Khối lượng', 'weightG', o.weightKg != null && o.weightKg !== '' ? Math.round(o.weightKg * 1000) : '', { fmt: true, unit: 'gram', cls: 'narrow' })}
    <label class="check" style="flex:1 1 100%"><input type="checkbox" name="noEarly" ${o.noEarly ? 'checked' : ''}> Khách không nhận sớm – không giao trước hạn giao</label>
    ${fsel('Tài xế', 'driverId', driverOpts(), o.driverId, { empty: 'Chưa phân công', cls: 'narrow', attrs: 'data-chg="ofDriver"' })}
    <label class="nn-field narrow"><span class="nn-label">Chuyến giao</span><span class="nn-input-wrap nn-input-md"><select class="nn-select" name="tripCode" id="of-trip">${tripOptsHTML(tripsOfDay, o.tripCode)}</select></span></label>
    ${ftxt('Ghi chú', 'note', o.note || '')}
    <input type="hidden" name="lat" value="${esc(o.lat ?? '')}"><input type="hidden" name="lng" value="${esc(o.lng ?? '')}"><input type="hidden" name="geoSrc" value="${esc(o.geoSrc || '')}">
  </div>
  <div class="rw center mt"><span class="grow small muted">Mỗi đơn gắn với 1 tài xế và 1 chuyến. Chọn tài xế mà để trống chuyến thì app tự gắn vào chuyến đang mở của tài xế trong ngày giao (hoặc tạo chuyến mới).</span>
  ${btn(`${ico('save')} Lưu đơn`, 'saveOrder', isNew ? '' : o.code, 'primary', 'lg')}</div>`;
}
// Gợi ý địa chỉ theo đơn vị hành chính mới ngay dưới ô địa chỉ
function newAddrHint(addr) {
  if (!String(addr || '').trim()) return '';
  const g = guessGeo(addr);
  if (!g) return '<span class="nn-tone-warning">Chưa nhận ra tỉnh / quận từ địa chỉ</span>';
  return g.addressNew ? `Địa chỉ mới: <b>${esc(g.addressNew)}</b>${g.approx ? ' <span class="muted">(phường cũ được chia cho nhiều phường mới – kiểm tra lại)</span>' : ''}`
    : `<span class="muted">${esc(g.province)}${g.district ? ' · khu vực ' + esc(g.district) : ''} – chưa xác định được phường/xã mới</span>`;
}
const tripOptsHTML = (trips, cur) => opt('', 'Tự động', cur) + trips.map(t => opt(t.code, `${t.code} · ${userName(t.driverId)} · ${TST[t.status][0]}`, cur)).join('');
ACT.newOrder = () => openModal('Tạo đơn giao', orderForm(null), true);
ACT.editOrder = id => openModal(`Sửa đơn ${esc(id)}`, orderForm(byId('orders', id)), true);
const setF = (n, v) => { const x = $('#of')?.querySelector(`[name="${n}"]`); if (x) x.value = v ?? ''; };
function recalcDue(c) {
  const f = $('#of'); if (!f || f.dataset.dueManual) return;
  const od = f.querySelector('[name=orderDate]').value || today(), due = dueFrom(od, c?.slaDays);
  setF('dueDate', due); if (!f.dataset.dateManual) setF('date', due);
}
ACT.pickCust = code => {
  const c = custOf(code), f = $('#of'); if (!c || !f) return;
  f.querySelector('[data-custsearch]').value = `${c.code} – ${c.name}`; $('#cp-list').hidden = true; setF('customerCode', c.code);
  setF('customerName', c.name); setF('phone', c.phone); setF('address', c.address); setF('province', c.province);
  setF('serviceMin', c.serviceMin || S().defaultServiceMin); setF('lat', c.lat); setF('lng', c.lng); setF('geoSrc', c.geoSrc); setF('addrCode', c.addrCode || (c.addresses || [])[0]?.code || '');
  $('#dl-addr').innerHTML = (c.addresses || []).map(a => `<option value="${esc(a.address)}">${esc(a.code)}</option>`).join('');
  $('#dl-acode').innerHTML = (c.addresses || []).map(a => `<option value="${esc(a.code)}">${esc(a.address)}</option>`).join('');
  $('#of-newaddr').innerHTML = newAddrHint(c.address);
  recalcDue(c); toast(`Đã điền: ${c.name}${c.province ? ' · ' + c.province : ''}${c.slaDays != null ? ' · hạn mức ' + c.slaDays + ' ngày' : ''}`);
};
// Đổi mã địa chỉ → điền địa chỉ; đổi địa chỉ → điền mã địa chỉ (nếu có trong danh mục) và bỏ tọa độ cũ
CHG.ofAddrCode = el => {
  const c = custOf($('#of [name=customerCode]').value), a = (c?.addresses || []).find(x => vnorm(x.code) === vnorm(el.value));
  if (a) { setF('address', a.address); CHG.ofAddr($('#of [name=address]'), true); }
};
CHG.ofAddr = (el, fromCode) => {
  const c = custOf($('#of [name=customerCode]').value), v = el.value;
  if (!fromCode) { const a = (c?.addresses || []).find(x => vnorm(x.address) === vnorm(v)); setF('addrCode', a ? a.code : ''); }
  if (!(c && precise(c) && vnorm(c.address) === vnorm(v))) { setF('lat', ''); setF('lng', ''); setF('geoSrc', ''); }
  const g = guessGeo(v); if (g) setF('province', g.province);
  $('#of-newaddr').innerHTML = newAddrHint(v);
};
CHG.ofOrderDate = () => { const c = custOf($('#of [name=customerCode]').value); recalcDue(c); };
CHG.ofDue = () => { const f = $('#of'); f.dataset.dueManual = 1; if (!f.dataset.dateManual) setF('date', f.querySelector('[name=dueDate]').value); };
CHG.ofDriver = () => refreshTripSelect();
function refreshTripSelect() {
  const f = $('#of'), d = f.querySelector('[name=date]').value, dr = f.querySelector('[name=driverId]').value;
  $('#of-trip').innerHTML = tripOptsHTML(DB.trips.filter(t => t.date === d && !['huy', 'hoan_thanh'].includes(t.status) && (!dr || t.driverId === dr)), '');
}
ACT.saveOrder = id => {
  const d = formData($('#of'));
  if (!d.code || !d.orderDate || !d.customerName) return toast('Cần nhập mã đơn, ngày tạo đơn và tên khách');
  const isNew = !id;
  if (isNew && byId('orders', d.code)) return toast('Mã đơn đã tồn tại – mỗi đơn phải có mã duy nhất');
  const o = isNew ? { id: d.code, code: d.code, status: 'cho_phan_cong', createdAt: nowISO(), createdBy: ME.id, photos: [] } : byId('orders', id);
  const oldTrip = o.tripCode, oldDriver = o.driverId;
  const due = d.dueDate || dueFrom(d.orderDate, null);
  Object.assign(o, { refNo: d.refNo, orderDate: d.orderDate, dueDate: due, date: d.date || due, customerCode: d.customerCode, customerName: d.customerName, phone: d.phone, address: d.address, addrCode: d.addrCode,
    province: d.province, timeWindow: d.timeWindow, serviceMin: parseVN(d.serviceMin), cartons: parseVN(d.cartons) || 0, weightKg: (parseVN(d.weightG) || 0) / 1000, noEarly: !!d.noEarly, note: d.note,
    lat: parseGeo(d.lat), lng: parseGeo(d.lng), geoSrc: d.geoSrc });
  if (o.address) applyGeo(o, guessGeo(o.address, o.province || undefined));
  if (d.driverId) assignOrder(o, d.driverId, d.tripCode);
  else if (oldDriver) unassignOrder(o);
  upsert('orders', o);
  if (o.tripCode) planTrip(byId('trips', o.tripCode));
  if (oldTrip && oldTrip !== o.tripCode) { const t = byId('trips', oldTrip); if (t) planTrip(t); }
  log(isNew ? 'Tạo đơn' : 'Sửa đơn', o.code, `${o.customerName}${o.driverId ? ' → ' + userName(o.driverId) : ''}`);
  toast(isNew ? `Đã tạo đơn ${o.code}` : 'Đã lưu'); closeModal(); renderView();
  if (o.tripCode) { const t = byId('trips', o.tripCode), cap = capOfVeh(t.vehicle), load = tripLoad(t); if (capOn() && cap && load > cap) toast(`Chuyến ${t.code} vượt tải ${num(load, 1)}/${num(cap, 0)} kg`, 5000); }
  else if (isNew && can('assign') && insertionOptions(o).length) ACT.openOrder(o.code);
};
function assignOrder(o, driverId, tripCode) {
  if (!tripCode && o.driverId === driverId && o.tripCode && byId('trips', o.tripCode)) return;
  let t = tripCode ? byId('trips', tripCode) : DB.trips.find(x => x.driverId === driverId && x.date === o.date && ['moi', 'da_nhan', 'dang_len_hang'].includes(x.status));
  if (!t) t = createTrip(o.date, driverId, byId('users', driverId)?.vehicle || '', S().startTime);
  if (o.tripCode === t.code && o.driverId === driverId) return;
  o.driverId = driverId; o.tripCode = t.code; o.seq = 999; o.tAssigned = nowISO();
  o.status = t.status === 'dang_di_chuyen' ? 'dang_giao' : (t.status === 'moi' ? 'da_phan_cong' : 'da_nhan');
  upsert('orders', o); planTrip(t);
}
function unassignOrder(o) {
  const t = o.tripCode; Object.assign(o, { driverId: '', tripCode: '', seq: null, eta: '', status: 'cho_phan_cong' }); upsert('orders', o);
  const tr = t && byId('trips', t); if (tr) planTrip(tr);
}
function createTrip(date, driverId, vehicle, plannedStart) {
  const code = nextCode('CH', date, 'trips', 2);
  const t = { id: code, code, date, driverId, vehicle, plannedStart, status: 'moi', createdAt: nowISO(), createdBy: ME.id };
  upsert('trips', t); log('Tạo chuyến', code, `${userName(driverId)} · ${fmtD(date)} · xuất phát ${plannedStart}`);
  return t;
}

/* ---------- Chi tiết đơn ---------- */
ACT.openOrder = id => {
  const o = byId('orders', id); if (!o) return;
  const t = o.tripCode ? byId('trips', o.tripCode) : null;
  const tl = [['Tạo đơn', o.createdAt], ['Phân công', o.tAssigned], ['Tài xế nhận', t?.tAccept], ['Bắt đầu lên hàng', t?.tLoadStart, t?.gpsLoad], ['Bắt đầu di chuyển', t?.tDepart, t?.gpsDepart],
    ['Đến điểm giao', o.tArrive, o.gpsArrive], ['Giao thành công', o.tDelivered, o.gpsDone], ['Không giao được', o.tFailed, o.gpsDone], ['Admin xác nhận cuối', o.adminConfirmAt]]
    .filter(x => x[1]).map(([l, v, g]) => `<li><span>${l}</span><span><b>${fmtDT(v)}</b> ${gpsLink(g)}</span></li>`).join('');
  const logs = DB.logs.filter(l => l.entity === o.code).sort((a, b) => b.t.localeCompare(a.t));
  const editable = can('order.edit') && o.status !== 'hoan_tat';
  openModal(`Đơn ${esc(o.code)}`, `
    <div class="rw sb center">${badge(OST, o.status)} ${dueTag(o)}${attTag(o, false)}<span class="small muted">Chuyến ${esc(o.tripCode || '—')} · Tài xế ${esc(userName(o.driverId))} · Thứ tự ${o.seq || '—'} · Dự kiến ${o.eta || '—'}</span></div>
    <div class="split mt">
      <ul class="list-mini">
        <li><span>Khách hàng</span><b>${esc(o.customerName)} ${o.customerCode ? `<span class="nn-mono">(${esc(o.customerCode)})</span>` : ''}</b></li>
        <li><span>SĐT</span><span>${o.phone ? `<a href="tel:${esc(o.phone)}">${esc(o.phone)}</a>` : '—'}</span></li>
        ${o.addrCode ? `<li><span>Mã địa chỉ</span><span class="nn-mono">${esc(o.addrCode)}</span></li>` : ''}
        <li><span>Địa chỉ mới</span><span>${o.addressNew ? `<b>${esc(o.addressNew)}</b>${o.addrApprox ? ' <span class="small muted">(ước tính)</span>' : ''}` : '<span class="muted">chưa xác định phường/xã mới</span>'}</span></li>
        <li><span>Địa chỉ cũ (gốc)</span><span class="small">${esc(o.address)}</span></li>
        <li><span>Tỉnh · Khu vực (quận/huyện cũ)</span><span>${esc(o.province || '—')} · ${esc(o.district || '—')}</span></li>
        <li><span>Ngày tạo đơn</span><b>${fmtD(o.orderDate)}</b></li>
        <li><span>Hạn giao</span><b>${fmtD(o.dueDate)}</b></li>
        <li><span>Ngày giao kế hoạch</span><span>${fmtD(o.date)}${o.date < (o.dueDate || o.date) ? ' (giao sớm)' : ''}</span></li>
        <li><span>Khung giờ nhận</span><span>${esc(o.timeWindow || OFFICE)}</span></li>
        <li><span>Số thùng · Khối lượng</span><b>${cartonTxt(cartonsOf(o))} thùng · ${gTxt(kgOf(o))}</b></li>
        ${o.refNo ? `<li><span>Số đơn hàng xuất</span><span class="nn-mono">${esc(o.refNo)}</span></li>` : ''}
        ${o.receiver ? `<li><span>Người nhận</span><span>${esc(o.receiver)}</span></li>` : ''}
        ${o.failReason ? `<li><span>Lý do không giao được</span><span class="nn-tone-danger">${esc(o.failReason)}</span></li>` : ''}
        ${o.note ? `<li><span>Ghi chú</span><span>${esc(o.note)}</span></li>` : ''}
        ${o.adminConfirmBy ? `<li><span>Người xác nhận cuối</span><b>${esc(userName(o.adminConfirmBy))}</b></li>` : ''}
      </ul>
      <div><b>Mốc thời gian check-in</b><ul class="list-mini">${tl}</ul></div>
    </div>
    ${o.status === 'cho_phan_cong' && can('assign') ? mergeOptionsHTML(o) : ''}
    <div class="mt"><b>Ảnh xác nhận (${(o.photos || []).length})</b>${thumbs(o) || '<div class="small muted">Chưa có ảnh</div>'}</div>
    <div class="rw center mt">
      ${can('photo') ? btn(`${ico('photos', 16)} Thêm ảnh`, 'addPhoto', o.code) : ''}
      ${editable ? btn('Sửa đơn', 'editOrder', o.code) : ''}
      ${isAdmin() && ['giao_thanh_cong', 'giao_that_bai'].includes(o.status) && !o.adminConfirmAt ? btn('Duyệt', 'reviewOne', o.code, 'primary') : ''}
      ${canDelOrder(o) ? btn('Xóa đơn', 'delOrder', o.code, 'danger') : ''}
    </div>
    ${logs.length ? `<details class="mt"><summary class="small">Nhật ký thao tác của đơn (${logs.length})</summary><ul class="list-mini">${logs.map(l => `<li><span>${esc(l.userName)} · ${esc(l.action)} <span class="muted">${esc(l.detail)}</span></span><span class="small muted">${fmtDT(l.t)}</span></li>`).join('')}</ul></details>` : ''}
  `, true);
};
ACT.delOrder = id => { const o = byId('orders', id); if (canDelOrder(o)) askDelete([o]); };

/* ---------- Nhập đơn từ file mẫu Excel ---------- */
const TPL_HEAD = ['MÃ HÀNG', 'MÔ TẢ', 'MÃ KHÁCH HÀNG', 'TÊN KHÁCH HÀNG', 'Địa chỉ', 'NGÀY TẠO', 'SỐ LƯỢNG THÙNG', 'Khối Lượng'];
// Vẫn đọc được nếu file có thêm: MÃ ĐƠN HÀNG XUẤT, SỐ ĐƠN HÀNG XUẤT, HẠN GIAO, TÊN TÀI XẾ, NGÀY XUẤT HÀNG THỰC TẾ, MÃ ĐỊA CHỈ, KHUNG GIỜ, KHÔNG GIAO SỚM, GHI CHÚ (file mẫu cũ)
ACT.importOrders = () => {
  STATE.imp = null;
  openModal('Nhập đơn giao từ Excel', `
    ${alertBox('info', 'Dùng đúng file mẫu nhập đơn', 'Mỗi dòng là 1 mặt hàng; các dòng của <b>cùng 1 khách trong cùng 1 ngày tạo</b> được gộp thành 1 đơn (cộng số thùng và khối lượng). Mã đơn do app tự sinh dạng <b>yyyymmdd-MÃ KHÁCH HÀNG</b> nên nhập lại cùng file sẽ cập nhật, không tạo trùng. <b>Ngày tạo đơn lấy từ cột NGÀY TẠO</b>; hạn giao = ngày tạo (tính là ngày thứ 1) + hạn mức giao của khách − 1 ngày.')}
    <div class="rw center mt"><label class="nn-btn nn-btn-primary nn-btn-lg">${ico('up')} Chọn file Excel (.xlsx)<input type="file" accept=".xlsx,.xls,.csv" hidden data-chg="orderFile"></label>${btn(`${ico('down')} Tải file mẫu`, 'orderTemplate', '', 'secondary', 'lg')}</div>
    <p class="small muted mt">Cột trong file mẫu: ${TPL_HEAD.join(', ')}. Cần có <b>MÃ KHÁCH HÀNG</b> hoặc <b>TÊN KHÁCH HÀNG</b>, <b>NGÀY TẠO</b> (dd/mm/yyyy), <b>SỐ LƯỢNG THÙNG</b>, <b>Khối Lượng</b> (tính bằng <b>gram</b>). Cột <b>Địa chỉ</b> bỏ trống thì lấy địa chỉ trong danh mục khách; địa chỉ cũ được tự quy đổi sang địa chỉ mới.</p>
    <div id="imp-box" class="mt"></div>`, true);
};
ACT.orderTemplate = () => {
  const rows = [['10020012', 'NutriNest Babi 42g - Lốc 6', 'C01278', 'Kho Con Cưng DC Sóng Thần', 'KHO SỐ 1 - Số 18 đường Thống Nhất, KCN Sóng Thần, Dĩ An, Bình Dương', '09/12/2026', 182, 630000],
    ['10020013', 'NutriNest Babi 42g - Lốc 6', 'C01870', 'CÔNG TY TNHH THƯƠNG MẠI & DỊCH VỤ', '39 Phan Đình Giót, P1, Bảo Lộc, Lâm Đồng', '11/12/2026', 3, 18612],
    ['10020014', 'NutriNest Babi 42g - Cây 5', 'C01870', 'CÔNG TY TNHH THƯƠNG MẠI & DỊCH VỤ', '39 Phan Đình Giót, P1, Bảo Lộc, Lâm Đồng', '11/12/2026', 4, 26400],
    ['10020015', 'Green Bird 72g - Hũ đơn', 'C01266', 'PHARMACITY HỒ CHÍ MINH', '', '11/12/2026', 60, 567889]]
    .map(r => Object.fromEntries(TPL_HEAD.map((h, i) => [h, r[i]])));
  if (!needXLSX()) return;
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.json_to_sheet(rows, { header: TPL_HEAD });
  ws['!cols'] = TPL_HEAD.map(h => ({ wch: h === 'Địa chỉ' ? 50 : h === 'MÔ TẢ' || h === 'TÊN KHÁCH HÀNG' ? 32 : Math.max(12, h.length + 2) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
    { COT: 'MÃ HÀNG, MÔ TẢ', Y_NGHIA: 'Mặt hàng của dòng (tham khảo, không dùng để tính). Mỗi dòng là 1 mặt hàng' },
    { COT: 'MÃ KHÁCH HÀNG', Y_NGHIA: 'Mã khách trong danh mục – khớp chính xác (nên điền). Bỏ trống thì app khớp theo TÊN KHÁCH HÀNG' },
    { COT: 'TÊN KHÁCH HÀNG', Y_NGHIA: 'Tên khách. Nếu có ghi chú kiểu “ECOM BC 10/12,GIAO 11/12” thì app tự tách phần ghi chú vào ghi chú đơn' },
    { COT: 'Địa chỉ', Y_NGHIA: 'Địa chỉ giao (cũ hay mới đều được, app tự quy đổi sang phường/xã, tỉnh mới từ 01/7/2025). Bỏ trống = lấy địa chỉ trong danh mục khách' },
    { COT: 'NGÀY TẠO', Y_NGHIA: 'Ngày tạo đơn dạng dd/mm/yyyy – app lấy đúng ngày này làm ngày tạo đơn (không lấy ngày hôm nay). Ngày tạo tính là ngày thứ 1 khi tính hạn giao' },
    { COT: 'SỐ LƯỢNG THÙNG', Y_NGHIA: 'Số thùng của dòng (cộng dồn theo đơn)' },
    { COT: 'Khối Lượng', Y_NGHIA: 'Khối lượng tính bằng GRAM của dòng (630000 = 630.000 g = 630 kg), cộng dồn theo đơn' },
    { COT: 'Mã đơn', Y_NGHIA: 'App tự sinh dạng yyyymmdd-MÃ KHÁCH HÀNG. Các dòng cùng khách + cùng ngày tạo (+ cùng địa chỉ) gộp thành 1 đơn. Nhập lại file thì cập nhật đơn còn “Chờ phân công”, không tạo trùng' },
    { COT: 'Hạn giao', Y_NGHIA: 'Ngày tạo (ngày thứ 1) + hạn mức giao của khách − 1 ngày. Ví dụ hạn mức 3 ngày, tạo 11/12 → hạn giao 13/12. Khách chưa có hạn mức thì dùng mặc định trong Quản trị' },
    { COT: 'Cột tùy chọn (file mẫu cũ)', Y_NGHIA: 'Nếu thêm các cột MÃ ĐƠN HÀNG XUẤT, HẠN GIAO, TÊN TÀI XẾ, NGÀY XUẤT HÀNG THỰC TẾ, MÃ ĐỊA CHỈ, KHUNG GIỜ, GHI CHÚ thì app vẫn đọc' }]), 'HUONG_DAN');
  XLSX.writeFile(wb, 'MauNhapDon.xlsx');
};
CHG.orderFile = async el => {
  const file = el.files[0]; if (!file || !needXLSX()) return; el.value = '';
  const box = $('#imp-box'); box.innerHTML = '<p class="muted">Đang đọc file…</p>';
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true }), parsed = parseOrderSheet(wb);
    if (parsed.error) return box.innerHTML = alertBox('danger', 'Không đọc được file', esc(parsed.error));
    const idx = buildCustIndex(); let matched = 0; const unmatched = new Map(), dups = { skip: 0, upd: 0 };
    parsed.orders.forEach(r => {
      const c = matchCustomer(idx, r.customerName, r.customerCode); c ? matched++ : unmatched.set(r.customerName, (unmatched.get(r.customerName) || 0) + 1);
      const ex = r.code && byId('orders', r.code); if (ex) ex.status === 'cho_phan_cong' ? dups.upd++ : dups.skip++;
    });
    STATE.imp = { parsed, idx, file: file.name };
    const ds = parsed.orders.map(r => r.orderDate).filter(Boolean).sort();
    const built = parsed.orders.map(r => buildOrderFromRow(r, idx).order), outArea = built.filter(o => o.province && !inPhase1(o.province)), noWard = built.filter(o => !o.addressNew).length;
    box.innerHTML = `${alertBox('success', `Đọc được ${num(parsed.orders.length, 0)} đơn từ ${num(parsed.lines, 0)} dòng hàng`, `File “${esc(file.name)}” · sheet ${esc(parsed.sheet)} · ngày tạo ${ds.length ? fmtD(ds[0]) + ' – ' + fmtD(ds[ds.length - 1]) : '—'}`)}
      <div class="kpis">${kpi('Tổng đơn', num(parsed.orders.length, 0))}${kpi('Tổng thùng', num(parsed.orders.reduce((s, r) => s + r.cartons, 0), 0))}${kpi('Tổng khối lượng', gNum(parsed.orders.reduce((s, r) => s + r.kg, 0)), 'g')}${kpi('Khớp danh mục', `${num(matched, 0)}/${num(parsed.orders.length, 0)}`, '', unmatched.size ? `<span>${num(unmatched.size, 0)} tên khách mới</span>` : '')}</div>
      ${dups.upd || dups.skip ? alertBox('warning', 'Có đơn trùng mã đã nhập', `${num(dups.upd, 0)} đơn chưa phân công sẽ được cập nhật; ${num(dups.skip, 0)} đơn đã phân công/đã giao sẽ được giữ nguyên (bỏ qua).`) : ''}
      ${outArea.length ? alertBox('warning', `${num(outArea.length, 0)} đơn ngoài khu vực giai đoạn 1`, `Giai đoạn 1 chỉ giao TP.HCM (gồm Bình Dương cũ), Đồng Nai, Tây Ninh (gồm Long An cũ). Đơn ngoài khu vực: ${esc(outArea.slice(0, 5).map(o => `${o.code || ''} ${o.customerName} (${o.province})`).join('; '))}${outArea.length > 5 ? '…' : ''}`) : ''}
      ${noWard ? alertBox('info', `${num(noWard, 0)} đơn chưa quy đổi được phường/xã mới`, 'App vẫn ước lượng vị trí theo quận/huyện cũ hoặc tỉnh. Có thể sửa địa chỉ của khách trong Danh mục cho rõ phường/xã.') : ''}
      ${parsed.noDate ? alertBox('warning', `${num(parsed.noDate, 0)} dòng không có NGÀY TẠO`, 'Các dòng này sẽ lấy ngày hôm nay làm ngày tạo đơn. Hãy kiểm tra cột NGÀY TẠO trong file (dạng dd/mm/yyyy).') : ''}
      ${parsed.errors.length ? alertBox('warning', `${parsed.errors.length} dòng bị bỏ qua`, esc(parsed.errors.slice(0, 5).join(' · '))) : ''}
      ${unmatched.size ? `<details class="mt"><summary class="small bold">${num(unmatched.size, 0)} tên khách chưa có trong danh mục</summary><ul class="list-mini">${[...unmatched].slice(0, 30).map(([n, k]) => `<li><span>${esc(n)}</span><span class="muted">${k} đơn</span></li>`).join('')}</ul></details>` : ''}
      <h3 class="mt2 mb">Xem trước (15 đơn đầu)</h3>
      ${tbl(['Mã đơn', 'Khách hàng', 'Địa chỉ mới', 'Ngày tạo', 'Hạn giao', ['Thùng', 'num'], ['Gram', 'num']], parsed.orders.slice(0, 15).map((r, i) => { const b = built[i]; return `<tr><td class="nn-mono">${esc(r.code || r.refNo || '(tự sinh)')}</td><td class="wrap">${esc(r.customerName)}${b.customerCode ? `<div class="small muted">${esc(b.customerCode)}${b.addrCode ? ' · ' + esc(b.addrCode) : ''}</div>` : '<div class="small nn-tone-warning">chưa có trong danh mục</div>'}</td><td class="wrap small">${b.addressNew ? esc(b.addressNew) : `<span class="muted">${esc(b.province || '')}${b.district ? ' · ' + esc(b.district) : ''}</span>`}</td><td>${fmtD(b.orderDate)}</td><td>${fmtD(b.dueDate)}</td><td class="num">${cartonTxt(b.cartons)}</td><td class="num">${gNum(b.weightKg)}</td></tr>`; }))}
      <div class="rw mt" id="imp-opt">
        <label class="check" style="flex:1 1 100%"><input type="checkbox" name="newCust" checked> Tạo khách hàng mới trong danh mục cho tên chưa khớp (mã KM0001…, bổ sung địa chỉ sau)</label>
        <label class="check" style="flex:1 1 100%"><input type="checkbox" name="update" checked> Cập nhật các đơn trùng mã còn “Chờ phân công”</label></div>
      <div class="mt">${btn(`Nhập ${num(parsed.orders.length, 0)} đơn giao`, 'doImport', '', 'primary', 'lg', 'style="width:100%"')}</div>`;
  } catch (e) { box.innerHTML = alertBox('danger', 'Lỗi đọc file', esc(e.message)); }
};
ACT.doImport = () => {
  const { parsed, idx, file } = STATE.imp || {}; if (!parsed) return;
  const opt = formData($('#imp-opt')); let add = 0, upd = 0, skip = 0, newC = 0, assigned = 0; const groups = new Map(), dates = [];
  const drvByName = new Map(drivers(true).map(u => [vnorm(u.name), u]));
  for (const r of parsed.orders) {
    r.code = r.code || r.refNo || nextCode('DH', r.orderDate || today(), 'orders');
    const ex = byId('orders', r.code);
    if (ex && (ex.status !== 'cho_phan_cong' || !opt.update)) { skip++; continue; }
    const { order: o, customer: c } = buildOrderFromRow(r, idx);
    let cust = c;
    if (!cust && opt.newCust) {
      const g = guessGeo(r.address || r.customerName), code = r.customerCode || nextNewCustomerCode(), ac = r.address ? (r.addrCode || code + '_S01') : '';
      cust = upsert('customers', applyGeo({ id: code, code, name: r.customerName, alias: '', channel: '', chain: '', address: r.address || '', addrCode: ac, addresses: r.address ? [{ code: ac, address: r.address }] : [], area: '', region: '',
        slaDays: null, province: '', district: '', lat: null, lng: null, geoSrc: '', phone: '', note: 'Tạo tự động khi nhập đơn – bổ sung địa chỉ' }, g));
      idx.exact.set(vnorm(r.customerName), cust); newC++;
      const keepAddr = r.address; orderFromCustomer(o, cust); if (keepAddr) o.address = keepAddr;
      o.dueDate = r.dueDate || dueFrom(o.orderDate, null); o.date = o.dueDate;
    }
    let rec = o;
    if (ex) { rec = Object.assign(ex, o, { status: 'cho_phan_cong', photos: ex.photos || [], createdAt: ex.createdAt, createdBy: ex.createdBy }); upd++; }
    else { rec.createdAt = nowISO(); rec.createdBy = ME.id; add++; }
    upsert('orders', rec); dates.push(rec.date);
    const dr = r.driverName && drvByName.get(vnorm(r.driverName));
    if (dr) { const day = r.shipDate || rec.date, k = `${dr.id}|${day}`; (groups.get(k) || groups.set(k, []).get(k)).push(rec); }
  }
  for (const [k, list] of groups) {
    const [did, day] = k.split('|'); const t = createTrip(day, did, byId('users', did)?.vehicle || '', S().startTime);
    list.forEach(o => { Object.assign(o, { date: day, driverId: did, tripCode: t.code, status: 'da_phan_cong', tAssigned: nowISO() }); upsert('orders', o); assigned++; });
    planTrip(t);
  }
  log('Nhập đơn từ Excel', file, `Thêm ${add}, cập nhật ${upd}, bỏ qua ${skip}, khách mới ${newC}, gán tài xế ${assigned}`);
  if (dates.length) { const s = dates.sort(); STATE.range = { preset: 'custom', from: s[0], to: s[s.length - 1] }; STATE.f = { df: 'date' }; }
  closeModal(); toast(`Đã nhập ${num(add + upd, 0)} đơn (thêm ${num(add, 0)}, cập nhật ${num(upd, 0)}, bỏ qua ${num(skip, 0)}${newC ? `, ${num(newC, 0)} khách mới` : ''})`, 6000);
  STATE.imp = null; ACT.tab('orders');
};

/* =====================================================================
   GIAO VIỆC — nhiều ngày, giao sớm, chia đều thời gian, gom cùng khu vực, tải trọng xe
   ===================================================================== */
function asgState() {
  const f = STATE.f;
  f.from = f.from || today(); f.to = f.to || addDays(f.from, 2); if (f.to < f.from) f.to = f.from; if (diffDays(f.from, f.to) > 20) f.to = addDays(f.from, 20);
  const chips = dayChips(f.from, f.to);
  if (!f.days || f._chips !== f.from + f.to) { f.days = Object.fromEntries(chips.map(d => [d, wday(d) !== 'CN'])); f._chips = f.from + f.to; }
  return { chips, days: chips.filter(d => f.days[d]) };
}
const pvOf = o => o.province || 'Chưa rõ tỉnh';
// Danh sách đơn chờ phân công đang hiển thị (đã lọc theo hạn giao, tỉnh đã chọn, từ khóa) – dùng chung cho hiển thị, đếm và chia việc
function asgPool() {
  const f = STATE.f, { chips, days } = asgState();
  const early = f.early ?? String(S().earlyDays ?? 3), last = days[days.length - 1] || f.to, limit = addDays(last, Number(early));
  const provs = Object.keys(f.provs || {}).filter(k => f.provs[k]);
  const all = DB.orders.filter(o => o.status === 'cho_phan_cong');
  const pool = all.filter(o => (o.dueDate || o.date) <= limit && (!provs.length || provs.includes(pvOf(o))) && (!f.q || vnorm(`${o.code} ${o.customerName} ${o.province} ${o.district || ""}`).includes(vnorm(f.q))))
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '') || (a.province || '').localeCompare(b.province || '', 'vi'));
  return { f, chips, days, early, limit, provs, all, pool };
}
// Cập nhật số đơn đã chọn và nút “Chia đều” ngay khi tick, không cần vẽ lại cả màn hình
function asgSync() {
  const { f, days, pool } = asgPool(), n = pool.filter(o => (f.pick || {})[o.code]).length;
  const b = $('#asg-run'); if (b) b.disabled = !(n && days.length);
  const c = $('#asg-cnt'); if (c) c.textContent = `2. Đơn chờ phân công (${num(n, 0)}/${num(pool.length, 0)})`;
}
function vAssign() {
  const { f, chips, days, early, limit, provs, all, pool } = asgPool();
  const sel = f.pick || (f.pick = {}); pool.forEach(o => { if (!(o.code in sel)) sel[o.code] = true; });
  const drs = f.drs || (f.drs = Object.fromEntries(drivers().map(u => [u.id, true])));
  const start = f.start || S().startTime, plan = STATE.plan;
  const picked = pool.filter(o => sel[o.code]);
  const maxMin = f.maxMin ?? String(S().maxTripMin ?? 240), maxStops = f.maxStops ?? String(S().maxStops ?? 0);
  const provCnt = new Map(); all.forEach(o => provCnt.set(pvOf(o), (provCnt.get(pvOf(o)) || 0) + 1));
  const provList = [...provCnt].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'vi'));
  const provTxt = provs.length ? `${provs.length} tỉnh: ${provs.slice(0, 2).join(', ')}${provs.length > 2 ? '…' : ''}` : 'Tất cả các tỉnh';
  const provBox = `<div class="nn-field narrow msel"><span class="nn-label">Tỉnh (chọn nhiều)</span>
    <button type="button" class="msel-btn" data-act="provMenu" aria-haspopup="listbox" aria-expanded="${f.provOpen ? 'true' : 'false'}"><span>${esc(provTxt)}</span><span aria-hidden="true">▾</span></button>
    <div class="msel-list" ${f.provOpen ? '' : 'hidden'}>${provList.length ? provList.map(([p, n]) => `<label class="check"><input type="checkbox" data-chg="provPick" value="${esc(p)}" ${f.provs && f.provs[p] ? 'checked' : ''}><span>${esc(p)} <span class="small muted">(${num(n, 0)} đơn)</span></span></label>`).join('') : '<div class="small muted">Chưa có đơn chờ phân công.</div>'}
      <div class="rw mt">${btn('Chọn tất cả tỉnh', 'provClear', '', 'secondary', 'sm')}${btn('Đóng', 'provClose', '', 'secondary', 'sm')}</div></div></div>`;
  return `
  ${pageTitle('Giao việc & chia đều thời gian')}
  ${alertBox('info', 'Cách app chia việc', `Chọn <b>một hoặc nhiều ngày xuất phát</b>. Đơn sắp hết hạn giao được giao trước; đơn có hạn muộn hơn <b>giao sớm</b> (tối đa ${early} ngày) nếu <b>cùng khu vực (quận/huyện, tỉnh) / tiện đường</b>. Mỗi tài xế chạy theo cung đường tốt nhất; <b>một tài xế có thể chạy nhiều chuyến trong ngày</b>: app tự tách chuyến khi xe đầy (${S().useCapacity !== false ? 'theo tải trọng' : 'không xét tải'}), khi chuyến vượt thời gian hoặc số điểm tối đa bạn chọn bên dưới, và bạn còn chọn thêm số chuyến cho từng tài xế ở phương án đề xuất. Tổng thời gian cả ngày của các tài xế gần bằng nhau.`)}
  ${all.length && DB.trips.some(t => !['hoan_thanh', 'huy'].includes(t.status)) ? mergeCard(all.filter(o => days.includes(o.date) || o.date <= (days[0] || today())).slice(0, 20)) : ''}
  <div class="card mb"><h3 class="mb">1. Chọn ngày xuất phát</h3>
    <div class="rw">${fld('Từ ngày', 'from', f.from, { type: 'date', cls: 'narrow', attrs: 'data-chg="asgDate"' })}${fld('Đến ngày', 'to', f.to, { type: 'date', cls: 'narrow', attrs: 'data-chg="asgDate"' })}
      ${fsel('Giờ xuất phát', 'start', START_TIMES.map(x => [x, x]), start, { cls: 'narrow', attrs: 'data-chg="f"' })}
      ${fsel('Cho phép giao sớm', 'early', [0, 1, 2, 3, 4, 5, 7].map(x => [String(x), x ? `Tối đa ${x} ngày trước hạn` : 'Không giao sớm']), early, { cls: 'narrow', attrs: 'data-chg="asgEarly"' })}</div>
    <div class="rw mt">${fsel('Mỗi chuyến tối đa (thời gian)', 'maxMin', [['0', 'Không giới hạn'], ['120', '2 giờ'], ['180', '3 giờ'], ['240', '4 giờ'], ['300', '5 giờ'], ['360', '6 giờ'], ['480', '8 giờ']], maxMin, { cls: 'narrow', attrs: 'data-chg="asgLim"', msg: 'Vượt mức này thì tách thêm chuyến (về kho rồi đi tiếp)' })}
      ${fsel('Mỗi chuyến tối đa (số điểm giao)', 'maxStops', [['0', 'Không giới hạn'], ...[4, 5, 6, 8, 10, 12, 15, 20].map(x => [String(x), x + ' điểm'])], maxStops, { cls: 'narrow', attrs: 'data-chg="asgLim"' })}</div>
    <div class="mt"><div class="nn-label mb">Các ngày sẽ giao (bỏ chọn ngày nghỉ)</div><div class="rw center">${chips.map(d => `<label class="check"><input type="checkbox" data-chg="dayPick" value="${d}" ${f.days[d] ? 'checked' : ''}><span class="${wday(d) === 'CN' ? 'nn-tone-danger' : ''}">${wday(d)} ${fmtD(d).slice(0, 5)}</span></label>`).join('')}</div></div>
    <label class="check mt"><input type="checkbox" data-chg="asgAny" ${f.any ? 'checked' : ''}> Giao sớm cả đơn khác khu vực (mặc định chỉ giao sớm đơn cùng khu vực / tiện đường)</label>
    <label class="check"><input type="checkbox" data-chg="asgFar" ${f.farAll ? 'checked' : ''}> Xếp cả đơn ở xa kho hơn ${num(S().maxDayKm ?? 250, 0)} km (mặc định để riêng vì không giao kịp trong ngày)</label></div>
  <div class="split">
    <div class="card"><div class="rw sb center mb"><h3 id="asg-cnt">2. Đơn chờ phân công (${num(picked.length, 0)}/${num(pool.length, 0)})</h3><span>${btn('Chọn hết', 'pickAll', '1', 'secondary', 'sm')} ${btn('Bỏ hết', 'pickAll', '', 'secondary', 'sm')}</span></div>
      <div class="filters" style="margin-bottom:var(--space-2)">${provBox}${fld('Tìm', 'q', f.q || '', { cls: 'narrow', attrs: 'data-inp="1"' })}</div>
      ${provs.length ? `<p class="small muted" style="margin:0 0 var(--space-2)">Đang lọc ${provs.length} tỉnh: chỉ các đơn thuộc tỉnh đã chọn được hiển thị, tick và đem đi chia việc; đơn tỉnh khác tự bỏ tick và ẩn.</p>` : ''}
      <div style="max-height:360px;overflow:auto">${pool.length ? pool.map(o => `<label class="check"><input type="checkbox" data-chg="pick" value="${esc(o.code)}" ${sel[o.code] !== false ? 'checked' : ''}><span><b class="nn-mono">${esc(o.code)}</b> · ${esc(o.customerName)}<br><span class="small muted">${esc(o.province || '')}${o.district ? ' · ' + esc(o.district) : ''} · hạn ${fmtD(o.dueDate)} · ${gTxt(kgOf(o))}${o.noEarly ? ' · không giao sớm' : ''}</span> ${dueTag(o)} ${attTag(o, false)}</span></label>`).join('') : '<div class="empty">Không có đơn chờ phân công trong khoảng này.</div>'}</div>
      <p class="small muted mt">${num(all.length - pool.length, 0)} đơn khác ${provs.length ? 'ngoài tỉnh đã chọn hoặc ' : ''}có hạn giao muộn hơn ${fmtD(limit)} chưa hiển thị.</p>
    </div>
    <div class="card"><h3 class="mb">3. Tài xế tham gia</h3>
      ${drivers().length ? drivers().map(u => { const cap = capOf(u.id);
        return `<label class="check"><input type="checkbox" data-chg="drv" value="${esc(u.id)}" ${drs[u.id] !== false ? 'checked' : ''}><span>${esc(u.name)} <span class="small muted">· ${esc(u.vehicle || 'chưa gán xe')}${cap ? ` (${num(cap, 0)} kg)` : ''}</span></span></label>`; }).join('') : alertBox('warning', 'Chưa có tài xế', 'Thêm nhân sự vai trò “Tài xế” trong Danh mục → Người dùng.')}
      <div class="mt">${btn('Chia đều & tối ưu tuyến', 'runBalance', '', 'primary', 'lg', `id="asg-run" style="width:100%" ${picked.length && days.length ? '' : 'disabled'}`)}</div>
      ${days.length ? '' : '<p class="small nn-tone-danger mt">Chọn ít nhất 1 ngày giao.</p>'}
    </div>
  </div>
  ${plan ? withLim(plan.lim, () => planPreview(plan)) : ''}`;
}
const keepScroll = fn => { const y = window.scrollY; fn(); window.scrollTo(0, y); };
CHG.asgDate = el => { STATE.f[el.name] = el.value; STATE.plan = null; STATE.f.pick = null; renderView(); };
CHG.asgEarly = el => { STATE.f.early = el.value; STATE.plan = null; renderView(); };
CHG.asgLim = el => { STATE.f[el.name] = el.value; STATE.plan = null; renderView(); };
CHG.asgAny = el => { STATE.f.any = el.checked; STATE.plan = null; };
CHG.asgFar = el => { STATE.f.farAll = el.checked; STATE.plan = null; };
CHG.dayPick = el => { STATE.f.days[el.value] = el.checked; STATE.plan = null; renderView(); };
CHG.pick = el => { STATE.f.pick[el.value] = el.checked; STATE.plan = null; asgSync(); };
CHG.drv = el => { STATE.f.drs[el.value] = el.checked; STATE.plan = null; };
ACT.pickAll = v => { const { f, pool } = asgPool(); pool.forEach(o => { f.pick[o.code] = !!v; }); STATE.plan = null; keepScroll(renderView); };
// Chọn nhiều tỉnh: đơn của tỉnh không chọn bị ẩn và bỏ tick; bỏ lọc thì đơn đó được tick lại như cũ
function asgProvSync() {
  const f = STATE.f, provs = Object.keys(f.provs || {}).filter(k => f.provs[k]), hid = f._hid || (f._hid = {}); f.pick = f.pick || {};
  DB.orders.filter(o => o.status === 'cho_phan_cong').forEach(o => {
    if (provs.length && !provs.includes(pvOf(o))) { hid[o.code] = true; f.pick[o.code] = false; }
    else if (hid[o.code]) { f.pick[o.code] = true; delete hid[o.code]; }
  });
}
CHG.provPick = el => { const f = STATE.f; f.provs = f.provs || {}; if (el.checked) f.provs[el.value] = true; else delete f.provs[el.value]; f.provOpen = true; STATE.plan = null; asgProvSync(); keepScroll(renderView); };
ACT.provMenu = () => { STATE.f.provOpen = !STATE.f.provOpen; keepScroll(renderView); };
ACT.provClose = () => { STATE.f.provOpen = false; keepScroll(renderView); };
ACT.provClear = () => { STATE.f.provs = {}; STATE.f.provOpen = false; STATE.plan = null; asgProvSync(); keepScroll(renderView); };
document.addEventListener('click', e => { if (STATE.f && STATE.f.provOpen && STATE.tab === 'assign' && !e.target.closest('.msel')) { STATE.f.provOpen = false; document.querySelector('.msel-list')?.setAttribute('hidden', ''); document.querySelector('.msel-btn')?.setAttribute('aria-expanded', 'false'); } });
ACT.runBalance = () => {
  const { f, days, early, pool } = asgPool();
  const orders = pool.filter(o => (f.pick || {})[o.code]);   // chỉ các đơn đang hiển thị và được tick
  const ids = drivers().filter(u => f.drs[u.id] !== false).map(u => u.id);
  if (!orders.length || !ids.length || !days.length) return toast('Chọn ít nhất 1 ngày, 1 đơn và 1 tài xế');
  const lim = { min: Number(f.maxMin ?? S().maxTripMin ?? 240) || 0, stops: Number(f.maxStops ?? S().maxStops ?? 0) || 0 };
  toast('Đang tính phương án…', 1500);
  setTimeout(() => {
    const t0 = Date.now(), res = withLim(lim, () => planDays(orders, days, ids, { earlyDays: Number(early), earlyAny: !!f.any, maxKm: f.farAll ? 0 : (S().maxDayKm ?? 250) }));
    STATE.plan = { start: f.start || S().startTime, days: res.days, leftover: res.leftover, far: res.far || [], ms: Date.now() - t0, lim };
    renderView(); setTimeout(() => $('#plan')?.scrollIntoView({ behavior: 'smooth' }), 50);
  }, 30);
};
function groupStart(g, date, start) {
  const prev = DB.trips.filter(t => t.driverId === g.id && t.date === date && t.status !== 'huy').map(t => toMin(t.planEnd) || 0);
  return prev.length ? hhmm(Math.max(toMin(start), Math.max(...prev) + 15)) : start;
}
// Các chuyến trong ngày của 1 tài xế: tách theo tải trọng xe, chuyến sau xuất phát khi chuyến trước về kho
function groupLegs(g, date, start) {
  const os = g.codes.map(c => byId('orders', c)).filter(Boolean), cap = capOfVeh(g.vehicle);
  let st = groupStart(g, date, start);
  return legsFor(os, cap, g.nLegs || 0, false).map(ch => {
    const sch = scheduleSeq(optimizeRoute(ch), st), leg = { start: st, sch, load: ch.reduce((s, o) => s + kgOf(o), 0), cap, codes: ch.map(o => o.code) };
    st = sch.end; return leg;
  });
}
function planPreview(plan) {
  const groupsOpts = (cur) => plan.days.flatMap((d, di) => d.groups.map(g => [`${di}|${g.id}`, `${wday(d.date)} ${fmtD(d.date).slice(0, 5)} · ${userName(g.id)}`]));
  const dayCards = plan.days.map((day, di) => {
    const cards = day.groups.map(g => { const legs = groupLegs(g, day.date, plan.start); g._tot = g.base + legs.reduce((s, l) => s + l.sch.work, 0); return { g, legs }; });
    const act = cards.filter(c => c.g.codes.length), tots = (act.length ? act : cards).map(c => c.g._tot), spread = Math.max(...tots) - Math.min(...tots);
    const nOrders = cards.reduce((s, c) => s + c.g.codes.length, 0);
    return `<div class="mt2"><div class="rw sb center mb"><h3>${wday(day.date)} ${fmtD(day.date)} · ${num(nOrders, 0)} đơn${day.early.length ? ` · <span class="nn-tone-info">${num(day.early.length, 0)} đơn giao sớm</span>` : ''}</h3>
      ${nOrders ? statusTag(`Chênh lệch thời gian giữa tài xế: ${durTxt(spread)}`, spread <= 30 ? 'success' : 'warning') : '<span class="small muted">Không có đơn</span>'}</div>
      ${nOrders ? `<div class="split">${cards.filter(c => c.g.codes.length).map(({ g, legs }) => { const routes = [...new Set(g.codes.map(c => byId('orders', c)?.district || byId('orders', c)?.province).filter(Boolean))];
        return `<div class="card"><div class="rw sb center"><b>${esc(userName(g.id))}</b><span class="small rw center">${fsel('', 'nlegs', [['0', 'Số chuyến: tự động'], ['2', 'Ít nhất 2 chuyến'], ['3', 'Ít nhất 3 chuyến'], ['4', 'Ít nhất 4 chuyến']], String(g.nLegs || 0), { cls: 'narrow', size: 'sm', attrs: `data-chg="planLegs" data-id="${di}|${esc(g.id)}"` })}${fsel('', 'veh', vehicleOpts(), g.vehicle, { empty: 'Chưa gán xe', cls: 'narrow', size: 'sm', attrs: `data-chg="planVeh" data-id="${di}|${esc(g.id)}"` })}</span></div>
          <div class="small muted">${num(g.codes.length, 0)} điểm · <b>${legs.length} chuyến</b>${routes.length ? ` · ${esc(routes.slice(0, 3).join(', '))}${routes.length > 3 ? '…' : ''}` : ''} · ~${num(legs.reduce((s, l) => s + l.sch.km, 0), 1)} km · <b>làm việc ${durTxt(g._tot)}</b></div>
          ${legs.map((l, k) => `<div class="mt" style="border-top:1px dashed var(--line);padding-top:var(--space-2)"><b>Chuyến ${k + 1}</b> <span class="small">· ${l.start} → về kho ~${l.sch.end} · ${num(l.codes.length, 0)} điểm · ${num(l.load, 1)}${l.cap ? '/' + num(l.cap, 0) : ''} kg${l.cap && capOn() && l.load > l.cap ? ' ' + statusTag('vượt tải (1 đơn quá nặng)', 'danger') : ''}${l.sch.end > '17:00' ? ' ' + statusTag('về sau 17:00', 'warning') : ''}</span>
            <ol style="padding-left:20px;margin:6px 0 0">${l.sch.rows.map(r => `<li style="margin:4px 0"><b>${r.eta}</b> · ${esc(r.o.customerName)} <span class="small muted">${esc(r.o.province || '')} · ${esc(r.o.timeWindow || OFFICE)}${r.late ? ' · ' : ''}</span>${r.late ? statusTag('ngoài khung giờ', 'warning') : ''}${day.early.includes(r.o.code) ? ' ' + statusTag(`giao sớm ${diffDays(day.date, r.o.dueDate)} ngày`, 'info') : ''}
              <select class="nn-select" style="width:auto;max-width:170px;font-size:12px;border:1px solid var(--line);border-radius:var(--radius-sm);height:28px" data-chg="planMove" data-id="${esc(r.o.code)}">${opt(`${di}|${g.id}`, 'Giữ', `${di}|${g.id}`)}${groupsOpts().filter(x => x[0] !== `${di}|${g.id}`).map(x => opt(x[0], '→ ' + x[1], '')).join('')}</select></li>`).join('')}</ol></div>`).join('')}</div>`; }).join('')}</div>` : ''}</div>`;
  }).join('');
  return `<div id="plan" class="mt2"><div class="sec-title"><h2>Phương án đề xuất</h2><span class="small muted">Tính trong ${num((plan.ms || 0) / 1000, 1)} giây</span></div>
    ${plan.far && plan.far.length ? alertBox('warning', `${num(plan.far.length, 0)} đơn ở xa kho hơn ${num(S().maxDayKm ?? 250, 0)} km chưa được xếp`, `Không giao kịp trong ngày: ${esc(Object.entries(plan.far.reduce((m, c) => { const p = byId('orders', c)?.province || 'Chưa rõ tỉnh'; m[p] = (m[p] || 0) + 1; return m; }, {})).map(([p, n]) => `${p} (${n})`).join(', '))}. Các đơn này vẫn ở “Chờ phân công”; tick “Xếp cả đơn ở xa” nếu muốn xếp, hoặc xử lý bằng chuyến liên tỉnh riêng.`) : ''}
    ${plan.leftover.length ? alertBox('warning', `${num(plan.leftover.length, 0)} đơn chưa được xếp`, 'Các đơn này có hạn giao sau các ngày đã chọn (và không thuộc diện giao sớm). Chọn thêm ngày hoặc tăng “Cho phép giao sớm”.') : ''}
    ${dayCards}
    <div class="rw center mt2"><span class="grow small muted">Có thể chuyển đơn sang tài xế / ngày khác bằng ô chọn cạnh mỗi điểm, hoặc đổi xe; app tự tính lại số chuyến, tuyến và thời gian.</span>${btn('Tính lại', 'runBalance')}${btn('Xác nhận tạo chuyến & giao việc', 'commitPlan', '', 'primary', 'lg')}</div></div>`;
}
CHG.planMove = el => {
  const code = el.dataset.id, [di, gid] = el.value.split('|'), p = STATE.plan;
  p.days.forEach(d => d.groups.forEach(g => g.codes = g.codes.filter(c => c !== code)));
  const day = p.days[Number(di)]; day.groups.find(g => g.id === gid).codes.push(code);
  const o = byId('orders', code); if (o) { p.days.forEach(d => d.early = d.early.filter(c => c !== code)); if ((o.dueDate || o.date) > day.date) day.early.push(code); }
  renderView();
};
CHG.planLegs = el => { const [di, gid] = el.dataset.id.split('|'); STATE.plan.days[Number(di)].groups.find(g => g.id === gid).nLegs = Number(el.value) || 0; renderView(); };
CHG.planVeh = el => { const [di, gid] = el.dataset.id.split('|'); STATE.plan.days[Number(di)].groups.find(g => g.id === gid).vehicle = el.value; renderView(); };
ACT.commitPlan = () => withLim(STATE.plan && STATE.plan.lim, commitPlanInner);
function commitPlanInner() {
  const p = STATE.plan; let n = 0, nt = 0;
  for (const day of p.days) for (const g of day.groups) {
    for (const leg of groupLegs(g, day.date, p.start)) {
      const t = createTrip(day.date, g.id, g.vehicle, leg.start);
      leg.codes.forEach(c => { const o = byId('orders', c); Object.assign(o, { date: day.date, driverId: g.id, tripCode: t.code, status: 'da_phan_cong', tAssigned: nowISO() }); upsert('orders', o); n++; });
      planTrip(t); nt++;
      log('Phân công', t.code, `${userName(g.id)} nhận ${leg.codes.length} đơn (${gTxt(leg.load)}) ngày ${fmtD(day.date)}`);
    }
  }
  const ds = p.days.map(d => d.date); STATE.range = { preset: 'custom', from: ds[0], to: ds[ds.length - 1] };
  STATE.plan = null; STATE.f = {}; toast(`Đã giao ${num(n, 0)} đơn thành ${num(nt, 0)} chuyến`); ACT.tab('trips');
}
// Đơn phát sinh: gợi ý ghép vào chuyến đã lập / đang chạy tốn thêm ít thời gian nhất
const optBadges = x => `${x.sameRoute ? ' ' + statusTag('cùng khu vực', 'success') : ''}${x.moving ? ' ' + statusTag('xe đã rời kho', 'warning') : ''}${x.over ? ' ' + statusTag(`vượt tải ${num(x.load, 1)}/${num(x.cap, 0)} kg`, 'danger') : ''}`;
function mergeCard(pool) {
  const rows = pool.map(o => ({ o, best: insertionOptions(o)[0] })).filter(r => r.best).sort((a, b) => a.best.add - b.best.add).slice(0, 8);
  if (!rows.length) return '';
  return `<div class="card mb"><h3>Ghép đơn tiện đường vào chuyến đã lập (${rows.length})</h3>
    <p class="small muted" style="margin:4px 0 8px">Với mỗi đơn chờ, app tìm chuyến cùng ngày mà ghép vào tốn thêm ít thời gian nhất.</p>
    <ul class="list-mini">${rows.map(({ o, best: x }) => `<li><span><b class="nn-mono">${esc(o.code)}</b> · ${esc(o.customerName)} <span class="small muted">${esc(o.province || '')}</span><br>
      <span class="small">Tiện nhất: <b>${esc(x.t.code)}</b> · ${esc(userName(x.t.driverId))} · <b>+${x.add} phút</b> · +${num(x.km, 1)} km</span>${optBadges(x)}</span>
      <span class="nowrap">${btn('Ghép', 'mergeInto', `${o.code}|${x.t.code}`, 'primary', 'sm')} ${btn('Chọn khác', 'openOrder', o.code, 'secondary', 'sm')}</span></li>`).join('')}</ul></div>`;
}
function mergeOptionsHTML(o) {
  const opts = insertionOptions(o).slice(0, 6);
  if (!opts.length) return '';
  return `<div class="mt"><b>Gợi ý ghép tiện đường</b><div class="small muted">Thời gian tăng thêm của chuyến khi ghép đơn này vào (gồm ${svcMin(o)}′ giao tại điểm).</div>
    <ul class="list-mini">${opts.map(x => `<li><span><b class="nn-mono">${esc(x.t.code)}</b> · ${esc(userName(x.t.driverId))} · ${badge(TST, x.t.status)}<br><span class="small"><b>+${x.add} phút</b> · +${num(x.km, 1)} km · tải sau ghép ${num(x.load, 1)}${x.cap ? '/' + num(x.cap, 0) : ''} kg</span>${optBadges(x)}</span>
      ${btn('Ghép', 'mergeInto', `${o.code}|${x.t.code}`, x.over ? 'secondary' : 'primary', 'sm')}</li>`).join('')}</ul></div>`;
}
ACT.mergeInto = v => {
  const [oc, tc] = v.split('|'), o = byId('orders', oc), t = byId('trips', tc);
  if (!o || !t) return;
  const x = insertionOptions(o).find(y => y.t.code === tc);
  if (x?.over && !confirm(`Chuyến ${tc} sẽ vượt tải (${num(x.load, 1)}/${num(x.cap, 0)} kg). Vẫn ghép?`)) return;
  if (x?.moving && !confirm(`Xe chuyến ${tc} đã rời kho – hàng của đơn này phải có sẵn trên xe hoặc tài xế quay lại lấy. Vẫn ghép?`)) return;
  assignOrder(o, t.driverId, tc);
  log('Ghép đơn tiện đường', tc, `${oc} → ${userName(t.driverId)}${x ? ` · +${x.add} phút, +${x.km} km` : ''}`);
  toast(`Đã ghép ${oc} vào ${tc}${x ? ` (+${x.add} phút)` : ''}`); closeModal(); renderView();
};

/* =====================================================================
   CHUYẾN GIAO
   ===================================================================== */
function vTrips() {
  const f = STATE.f, q = vnorm(f.q || '');
  const ts = DB.trips.filter(t => inRange(t.date) && (f.showCancel === '1' || t.status !== 'huy') && (!f.driver || t.driverId === f.driver) && (!f.ts || t.status === f.ts) &&
    (!q || vnorm([t.code, userName(t.driverId), t.vehicle, ...tripOrders(t).map(o => `${o.code} ${o.customerName}`)].join(' ')).includes(q))).sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
  const pg = pager(ts.length, 'trips', 30);
  return `${pageTitle(`Chuyến giao (${num(ts.length, 0)})`, `${can('trip.edit') ? btn(`${ico('plus')} Tạo chuyến trống`, 'newTrip') : ''}${btn(`${ico('down')} Xuất Excel`, 'exportTrips')}`)}
  <div class="filters">${rangeBar('Ngày xuất phát')}</div>
  <div class="filters">${fsel('Tài xế', 'driver', driverOpts(true), f.driver, { empty: 'Tất cả tài xế', cls: 'narrow', attrs: 'data-chg="f"' })}${fsel('Trạng thái', 'ts', Object.entries(TST).map(([k, v]) => [k, v[0]]), f.ts, { empty: 'Tất cả', cls: 'narrow', attrs: 'data-chg="f"' })}
    ${fsel('Chuyến đã hủy', 'showCancel', [['1', 'Hiện cả chuyến đã hủy']], f.showCancel, { empty: 'Ẩn', cls: 'narrow', attrs: 'data-chg="f"' })}${fld('Tìm kiếm', 'q', f.q || '', { cls: 'grow', ph: 'Mã chuyến, tài xế, mã đơn, khách…', attrs: 'data-inp="1"' })}</div>
  ${ts.length ? ts.slice(pg.from, pg.to).map(t => { const os = tripOrders(t), ok = os.filter(o => OK_ST.includes(o.status)).length, fail = os.filter(o => o.status === 'giao_that_bai').length;
    return `<div class="card click" data-act="openTrip" data-id="${esc(t.code)}" style="cursor:pointer">
      <div class="rw sb center"><div><b class="nn-mono">${esc(t.code)}</b> ${badge(TST, t.status)} <span class="small muted">${wday(t.date)} ${fmtD(t.date)}</span><div class="small muted">${esc(userName(t.driverId))} · Xe ${esc(t.vehicle || '—')} · ${num(os.length, 0)} điểm · ${loadTxt(t)} · ~${num(t.planKm || 0, 1)} km · dự kiến ${t.plannedStart}→${t.planEnd || '—'} (${durTxt(t.planMin)})</div></div>
      <div class="small">Lên hàng <b>${fmtHM(t.tLoadStart)}</b> · Đi <b>${fmtHM(t.tDepart)}</b> · Về <b>${fmtHM(t.tReturn)}</b></div></div>
      <div class="bar mt"><i class="ok" style="width:${os.length ? ok / os.length * 100 : 0}%"></i><i class="bad" style="width:${os.length ? fail / os.length * 100 : 0}%"></i></div></div>`; }).join('') + pg.html
    : '<div class="card empty">Chưa có chuyến nào trong khoảng ngày này. Vào <b>Giao việc</b> để chia đơn tự động.</div>'}`;
}
ACT.exportTrips = () => {
  const ts = DB.trips.filter(t => inRange(t.date));
  writeWorkbook([[XL.trips.sheet, toXlRows('trips', ts)], [XL.orders.sheet, toXlRows('orders', ts.flatMap(tripOrders))]], `ChuyenGiao_${rangeOn()[0]}_${rangeOn()[1]}.xlsx`);
};
ACT.newTrip = () => openModal('Tạo chuyến trống', `<div class="rw" id="nt">
  ${fld('Ngày xuất phát', 'date', today(), { type: 'date', cls: 'narrow' })}${fsel('Tài xế', 'driverId', driverOpts(), '', { empty: 'Chọn', cls: 'narrow' })}
  ${fsel('Xe', 'vehicle', vehicleOpts(), '', { empty: 'Theo tài xế', cls: 'narrow' })}${fsel('Giờ xuất phát', 'plannedStart', START_TIMES.map(x => [x, x]), S().startTime, { cls: 'narrow' })}</div>
  <div class="mt">${btn('Tạo chuyến', 'saveNewTrip', '', 'primary', 'lg', 'style="width:100%"')}</div>`);
ACT.saveNewTrip = () => {
  const d = formData($('#nt')); if (!d.driverId) return toast('Chọn tài xế');
  const t = createTrip(d.date, d.driverId, d.vehicle || byId('users', d.driverId)?.vehicle || '', d.plannedStart); planTrip(t);
  closeModal(); ACT.openTrip(t.code);
};
ACT.openTrip = id => {
  const t = byId('trips', id); if (!t) return; const os = tripOrders(t), ed = can('trip.edit') && !['hoan_thanh', 'huy'].includes(t.status);
  const pool = DB.orders.filter(o => o.status === 'cho_phan_cong' && (o.dueDate || o.date) <= addDays(t.date, 7));
  const links = mapsLinks(os.filter(o => !isDone(o)).length ? os.filter(o => !isDone(o)) : os);
  const sortedPool = pool.map(o => ({ o, x: insertionOptions(o).find(y => y.t.code === t.code) })).sort((a, b) => (a.x?.add ?? 999) - (b.x?.add ?? 999)).slice(0, 80);
  openModal(`Chuyến ${esc(t.code)}`, `
    <div class="rw sb center">${badge(TST, t.status)}<span class="small muted">${wday(t.date)} ${fmtD(t.date)} · ${num(os.length, 0)} điểm · ~${num(t.planKm || 0, 1)} km · dự kiến ${t.plannedStart} → ${t.planEnd || '—'} (${durTxt(t.planMin)}) · ${loadTxt(t)}</span></div>
    <div class="rw mt" id="tf">
      ${fsel('Tài xế', 'driverId', driverOpts(true), t.driverId, { cls: 'narrow', attrs: ed ? '' : 'disabled' })}${fsel('Xe', 'vehicle', vehicleOpts(), t.vehicle, { empty: '—', cls: 'narrow', attrs: ed ? '' : 'disabled' })}
      ${fsel('Giờ xuất phát DK', 'plannedStart', START_TIMES.map(x => [x, x]), t.plannedStart, { cls: 'narrow', attrs: ed ? '' : 'disabled' })}${ed ? btn('Lưu', 'saveTrip', t.code, 'secondary') : ''}</div>
    <div class="steps mt">
      <div class="step ${t.tAccept ? 'done' : ''}">Nhận chuyến<b>${fmtT(t.tAccept)}</b></div>
      <div class="step ${t.tLoadStart ? 'done' : ''}">Bắt đầu lên hàng<b>${fmtT(t.tLoadStart)}</b>${gpsLink(t.gpsLoad)}</div>
      <div class="step ${t.tDepart ? 'done' : ''}">Bắt đầu di chuyển<b>${fmtT(t.tDepart)}</b>${gpsLink(t.gpsDepart)}</div>
      <div class="step ${t.tReturn ? 'done' : ''}">Về kho<b>${fmtT(t.tReturn)}</b>${gpsLink(t.gpsReturn)}</div>
    </div>
    ${tbl(['TT', 'Mã đơn', 'Khách hàng', 'Hạn giao', ['Gram', 'num'], 'Dự kiến', 'Đến điểm', 'Giao TC', 'Trạng thái', ed ? '' : null].filter(h => h !== null), os.map(o => `<tr><td>${o.seq || ''}</td><td><a href="#" data-act="openOrder" data-id="${esc(o.code)}" class="nn-mono">${esc(o.code)}</a></td><td class="wrap">${esc(o.customerName)}<div class="small muted">${esc(o.province || '')}</div></td><td>${dueTag(o)}</td><td class="num">${gNum(kgOf(o))}</td><td>${o.eta || ''}</td><td>${fmtHM(o.tArrive)}</td><td>${fmtHM(o.tDelivered)}</td><td>${badge(OST, o.status)}</td>${ed ? `<td>${isDone(o) ? '' : btn('Gỡ', 'removeFromTrip', o.code, 'secondary', 'sm')}</td>` : ''}</tr>`), { empty: 'Chuyến chưa có đơn' })}
    ${ed && pool.length ? `<div class="rw mt">${fsel('Thêm đơn chờ phân công vào chuyến (tiện đường nhất ở trên)', 'addOrder', sortedPool.map(({ o, x }) => [o.code, `${x ? '+' + x.add + ' phút' : ''} · ${o.code} – ${o.customerName} · ${o.province || ''}${x?.over ? ' · VƯỢT TẢI' : ''}`]), '', { empty: 'Chọn đơn', cls: 'grow', attrs: 'id="add-o"' })}${btn(`${ico('plus', 16)} Thêm`, 'addToTrip', t.code)}</div>` : ''}
    <div class="rw center mt">
      ${can('map') ? btn(`${ico('map', 16)} Xem hành trình trên bản đồ`, 'mapTrip', t.code, 'primary') : ''}
      ${links.map((l, i) => abtn('Chỉ đường Google Maps' + (links.length > 1 ? ' – chặng ' + (i + 1) : ''), l)).join('')}
      ${ed ? btn('Tối ưu lại tuyến', 'reoptTrip', t.code) : ''}
      ${ed && t.status === 'moi' ? btn('Hủy chuyến', 'cancelTrip', t.code, 'danger') : ''}
    </div>`, true);
};
ACT.saveTrip = id => {
  const t = byId('trips', id), d = formData($('#tf'));
  const changed = d.driverId !== t.driverId;
  Object.assign(t, { driverId: d.driverId, vehicle: d.vehicle, plannedStart: d.plannedStart });
  if (changed) tripOrders(t).forEach(o => { o.driverId = d.driverId; upsert('orders', o); });
  planTrip(t, false); log('Sửa chuyến', id, `${userName(t.driverId)} · xe ${t.vehicle} · ${t.plannedStart}`); toast('Đã lưu chuyến'); ACT.openTrip(id);
};
ACT.addToTrip = id => { const c = $('#add-o').value; if (!c) return; const t = byId('trips', id); assignOrder(byId('orders', c), t.driverId, id); log('Phân công', id, `Thêm đơn ${c}`); ACT.openTrip(id); };
ACT.removeFromTrip = code => { const o = byId('orders', code), tc = o.tripCode; unassignOrder(o); log('Gỡ đơn khỏi chuyến', code, tc); ACT.openTrip(tc); };
ACT.reoptTrip = id => { const t = byId('trips', id); const s = planTrip(t, true); log('Tối ưu tuyến', id, `~${s.km} km · về ${s.end}`); toast(`Đã tối ưu: ~${num(s.km, 1)} km, về kho ${s.end}`); ACT.openTrip(id); };
ACT.cancelTrip = id => {
  if (!confirm('Hủy chuyến? Các đơn sẽ trở về “Chờ phân công”.')) return;
  const t = byId('trips', id); tripOrders(t).forEach(o => { Object.assign(o, { driverId: '', tripCode: '', seq: null, eta: '', status: 'cho_phan_cong' }); upsert('orders', o); });
  t.status = 'huy'; upsert('trips', t); log('Hủy chuyến', id); closeModal(); renderView();
};
