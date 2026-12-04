'use strict';
/* =====================================================================
   geo.js — danh sách tỉnh/thành, quận/huyện chính và tọa độ ước lượng.
   Dùng để: suy ra tỉnh từ địa chỉ, lọc theo tỉnh, và ước lượng khoảng cách
   khi khách hàng chưa có tọa độ chính xác (tọa độ chính xác sẽ tự học từ
   vị trí GPS tài xế check-in hoặc nhập tay trong Danh mục).
   ===================================================================== */

// Chuẩn hóa tiếng Việt để so khớp: bỏ dấu, chữ thường, chỉ giữ chữ-số
function vnorm(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// [Tên hiển thị, vĩ độ, kinh độ, [tên gọi khác]]
const PROVINCES = [
  ['An Giang', 10.52, 105.13, []], ['Bà Rịa - Vũng Tàu', 10.54, 107.24, ['ba ria vung tau', 'ba ria', 'vung tau', 'brvt']],
  ['Bắc Giang', 21.28, 106.19, []], ['Bắc Kạn', 22.15, 105.83, ['bac can']], ['Bạc Liêu', 9.29, 105.72, []],
  ['Bắc Ninh', 21.19, 106.07, []], ['Bến Tre', 10.24, 106.38, []], ['Bình Định', 13.78, 109.22, ['quy nhon']],
  ['Bình Dương', 11.0, 106.65, ['thu dau mot', 'thuan an', 'di an', 'tan uyen', 'ben cat']], ['Bình Phước', 11.75, 106.72, ['dong xoai']],
  ['Bình Thuận', 10.93, 108.1, ['phan thiet']], ['Cà Mau', 9.18, 105.15, []], ['Cần Thơ', 10.03, 105.78, []],
  ['Cao Bằng', 22.67, 106.26, []], ['Đà Nẵng', 16.05, 108.2, []], ['Đắk Lắk', 12.67, 108.04, ['dak lak', 'dac lac', 'buon ma thuot']],
  ['Đắk Nông', 12.0, 107.69, ['dak nong', 'dac nong']], ['Điện Biên', 21.39, 103.02, []],
  ['Đồng Nai', 10.95, 106.82, ['bien hoa', 'long thanh', 'nhon trach']], ['Đồng Tháp', 10.46, 105.63, ['cao lanh', 'sa dec']],
  ['Gia Lai', 13.98, 108.0, ['pleiku']], ['Hà Giang', 22.82, 104.98, []], ['Hà Nam', 20.54, 105.91, ['phu ly']],
  ['Hà Nội', 21.03, 105.85, ['ha noi', 'tp ha noi']], ['Hà Tĩnh', 18.34, 105.91, []], ['Hải Dương', 20.94, 106.33, []],
  ['Hải Phòng', 20.86, 106.68, []], ['Hậu Giang', 9.78, 105.47, []], ['Hòa Bình', 20.82, 105.34, []],
  ['Hưng Yên', 20.65, 106.05, []], ['Khánh Hòa', 12.24, 109.19, ['nha trang', 'cam ranh']], ['Kiên Giang', 10.01, 105.08, ['rach gia', 'phu quoc']],
  ['Kon Tum', 14.35, 108.0, ['kontum']], ['Lai Châu', 22.4, 103.46, []], ['Lâm Đồng', 11.94, 108.44, ['da lat', 'bao loc']],
  ['Lạng Sơn', 21.85, 106.76, []], ['Lào Cai', 22.48, 103.97, []], ['Long An', 10.54, 106.41, ['tan an', 'can giuoc', 'can duoc', 'ben luc']],
  ['Nam Định', 20.42, 106.17, []], ['Nghệ An', 18.68, 105.68, ['vinh']], ['Ninh Bình', 20.25, 105.97, []],
  ['Ninh Thuận', 11.57, 108.99, ['phan rang']], ['Phú Thọ', 21.32, 105.4, ['viet tri']], ['Phú Yên', 13.09, 109.31, ['tuy hoa']],
  ['Quảng Bình', 17.47, 106.62, ['dong hoi']], ['Quảng Nam', 15.57, 108.47, ['tam ky', 'hoi an']], ['Quảng Ngãi', 15.12, 108.8, []],
  ['Quảng Ninh', 21.01, 107.29, ['ha long']], ['Quảng Trị', 16.75, 107.19, ['dong ha']], ['Sóc Trăng', 9.6, 105.97, []],
  ['Sơn La', 21.33, 103.91, []], ['Tây Ninh', 11.31, 106.1, []], ['Thái Bình', 20.45, 106.34, []],
  ['Thái Nguyên', 21.59, 105.84, []], ['Thanh Hóa', 19.81, 105.78, []], ['Thừa Thiên Huế', 16.46, 107.59, ['thua thien hue', 'hue']],
  ['Tiền Giang', 10.36, 106.36, ['my tho', 'go cong']], ['TP. Hồ Chí Minh', 10.78, 106.7, ['ho chi minh', 'tp hcm', 'tphcm', 'hcm', 'sai gon', 'tp ho chi minh']],
  ['Trà Vinh', 9.93, 106.34, []], ['Tuyên Quang', 21.82, 105.21, []], ['Vĩnh Long', 10.25, 105.97, []],
  ['Vĩnh Phúc', 21.31, 105.6, ['vinh yen']], ['Yên Bái', 21.72, 104.9, []],
];
const PROV_KEYS = PROVINCES.map(p => ({ name: p[0], lat: p[1], lng: p[2], keys: [vnorm(p[0]).replace(/^tp /, ''), ...p[3]].map(k => vnorm(k)).filter(Boolean) }));
const provByName = name => PROV_KEYS.find(p => p.name === name);

// Tìm vị trí xuất hiện cuối cùng của 1 cụm từ (đủ từ) trong chuỗi đã chuẩn hóa
function lastIdx(hay, key) { return (' ' + hay + ' ').lastIndexOf(' ' + key + ' '); }

// Suy ra tỉnh từ địa chỉ: ưu tiên cụm tỉnh xuất hiện cuối cùng (tỉnh nằm cuối địa chỉ)
function provinceOf(text) {
  const parts = String(text || '').split(/[,;\n]/).map(s => s.trim()).filter(Boolean).slice(-3);
  const n = vnorm(parts.join(' , '));
  let best = null, bi = -1, bl = 0;
  for (const p of PROV_KEYS) for (const k of p.keys) {
    const i = lastIdx(n, k);
    if (i > bi || (i === bi && k.length > bl)) { if (i >= 0) { best = p; bi = i; bl = k.length; } }
  }
  return best ? best.name : '';
}
// Mã tuyến dạng "HÀ NỘI 1" → tỉnh "Hà Nội"
function provinceOfRoute(code) {
  const n = vnorm(String(code || '').replace(/\d+\s*$/, ''));
  if (!n) return '';
  for (const p of PROV_KEYS) if (p.keys.includes(n) || vnorm(p.name) === n) return p.name;
  return provinceOf(n);
}


/* =====================================================================
   SẮP XẾP ĐƠN VỊ HÀNH CHÍNH 2025 (hiệu lực 01/7/2025)
   - Bình Dương, Bà Rịa - Vũng Tàu → TP. Hồ Chí Minh; Long An → Tây Ninh; Bình Phước → Đồng Nai.
   - Bỏ cấp quận/huyện: địa chỉ mới = số nhà, đường + phường/xã mới + tỉnh/thành mới.
   App vẫn giữ "quận/huyện cũ" làm KHU VỰC để gom đơn và ước lượng tọa độ.
   ===================================================================== */
const NEW_PROVINCE = { 'Bình Dương': 'TP. Hồ Chí Minh', 'Bà Rịa - Vũng Tàu': 'TP. Hồ Chí Minh', 'Long An': 'Tây Ninh', 'Bình Phước': 'Đồng Nai' };
const newProv = p => NEW_PROVINCE[p] || p || '';
// Giai đoạn 1: TP.HCM, Bình Dương, Đồng Nai, Long An, Tây Ninh (cũ) = 3 tỉnh/thành mới
const PHASE1 = ['TP. Hồ Chí Minh', 'Đồng Nai', 'Tây Ninh'];
const inPhase1 = p => PHASE1.includes(newProv(p));
// Danh sách tỉnh để chọn: tên mới (bỏ các tỉnh đã sáp nhập), giai đoạn 1 đứng đầu
const provinceNames = () => [...PHASE1, ...PROVINCES.map(p => p[0]).filter(p => !PHASE1.includes(p) && !NEW_PROVINCE[p]).sort((a, b) => a.localeCompare(b, 'vi'))];

// [Tỉnh CŨ, quận/huyện cũ, vĩ độ, kinh độ, [từ khóa]]
const DISTRICTS = [
  ...[['1', 10.776, 106.700], ['3', 10.784, 106.686], ['4', 10.759, 106.705], ['5', 10.754, 106.667], ['6', 10.747, 106.635], ['7', 10.734, 106.722],
    ['8', 10.724, 106.628], ['10', 10.773, 106.667], ['11', 10.763, 106.650], ['12', 10.867, 106.654]]
    .map(([n, la, ln]) => ['TP. Hồ Chí Minh', 'Quận ' + n, la, ln, ['#' + n]]),
  ['TP. Hồ Chí Minh', 'Bình Tân', 10.765, 106.604, ['binh tan']], ['TP. Hồ Chí Minh', 'Bình Thạnh', 10.811, 106.707, ['binh thanh']],
  ['TP. Hồ Chí Minh', 'Gò Vấp', 10.838, 106.665, ['go vap']], ['TP. Hồ Chí Minh', 'Phú Nhuận', 10.8, 106.68, ['phu nhuan']],
  ['TP. Hồ Chí Minh', 'Tân Bình', 10.801, 106.653, ['tan binh']], ['TP. Hồ Chí Minh', 'Tân Phú', 10.791, 106.628, ['quan tan phu', 'q tan phu']],
  ['TP. Hồ Chí Minh', 'TP. Thủ Đức', 10.85, 106.757, ['thu duc', '#2', '#9']], ['TP. Hồ Chí Minh', 'Bình Chánh', 10.69, 106.571, ['binh chanh']],
  ['TP. Hồ Chí Minh', 'Củ Chi', 10.973, 106.494, ['cu chi']], ['TP. Hồ Chí Minh', 'Hóc Môn', 10.888, 106.592, ['hoc mon']],
  ['TP. Hồ Chí Minh', 'Nhà Bè', 10.695, 106.737, ['nha be']], ['TP. Hồ Chí Minh', 'Cần Giờ', 10.411, 106.954, ['can gio']],
  ['Bình Dương', 'Thuận An', 10.936, 106.713, ['thuan an']], ['Bình Dương', 'Dĩ An', 10.903, 106.769, ['di an']],
  ['Bình Dương', 'Thủ Dầu Một', 10.98, 106.652, ['thu dau mot', 'thu dau 1']], ['Bình Dương', 'Tân Uyên', 11.057, 106.793, ['tan uyen']],
  ['Bình Dương', 'Bến Cát', 11.147, 106.601, ['ben cat']], ['Bình Dương', 'Bàu Bàng', 11.25, 106.63, ['bau bang']],
  ['Bình Dương', 'Bắc Tân Uyên', 11.15, 106.85, ['bac tan uyen']], ['Bình Dương', 'Dầu Tiếng', 11.28, 106.36, ['dau tieng']],
  ['Bình Dương', 'Phú Giáo', 11.3, 106.8, ['phu giao']],
  ['Bà Rịa - Vũng Tàu', 'Vũng Tàu', 10.35, 107.08, ['tp vung tau', 'thanh pho vung tau']], ['Bà Rịa - Vũng Tàu', 'Bà Rịa', 10.5, 107.17, ['tp ba ria', 'thanh pho ba ria']],
  ['Bà Rịa - Vũng Tàu', 'Phú Mỹ', 10.59, 107.05, ['tx phu my', 'thi xa phu my']], ['Bà Rịa - Vũng Tàu', 'Long Điền', 10.48, 107.21, ['long dien']],
  ['Bà Rịa - Vũng Tàu', 'Đất Đỏ', 10.49, 107.27, ['dat do']], ['Bà Rịa - Vũng Tàu', 'Xuyên Mộc', 10.56, 107.4, ['xuyen moc']],
  ['Bà Rịa - Vũng Tàu', 'Châu Đức', 10.65, 107.25, ['chau duc']],
  ['Đồng Nai', 'Biên Hòa', 10.957, 106.843, ['bien hoa']], ['Đồng Nai', 'Long Thành', 10.79, 107.014, ['long thanh']],
  ['Đồng Nai', 'Nhơn Trạch', 10.72, 106.9, ['nhon trach']], ['Đồng Nai', 'Long Khánh', 10.94, 107.24, ['long khanh']],
  ['Đồng Nai', 'Trảng Bom', 10.95, 107.01, ['trang bom']], ['Đồng Nai', 'Thống Nhất', 10.95, 107.15, ['huyen thong nhat', 'h thong nhat']],
  ['Đồng Nai', 'Vĩnh Cửu', 11.06, 107.0, ['vinh cuu']], ['Đồng Nai', 'Định Quán', 11.19, 107.34, ['dinh quan']],
  ['Đồng Nai', 'Tân Phú', 11.27, 107.43, ['huyen tan phu', 'h tan phu']], ['Đồng Nai', 'Xuân Lộc', 10.93, 107.4, ['xuan loc']],
  ['Đồng Nai', 'Cẩm Mỹ', 10.8, 107.27, ['cam my']],
  ['Bình Phước', 'Đồng Xoài', 11.535, 106.883, ['dong xoai']], ['Bình Phước', 'Chơn Thành', 11.43, 106.66, ['chon thanh']],
  ['Long An', 'Tân An', 10.535, 106.413, ['tp tan an', 'thanh pho tan an']], ['Long An', 'Bến Lức', 10.64, 106.49, ['ben luc']],
  ['Long An', 'Đức Hòa', 10.88, 106.42, ['duc hoa']], ['Long An', 'Đức Huệ', 10.86, 106.27, ['duc hue']],
  ['Long An', 'Cần Giuộc', 10.61, 106.67, ['can giuoc']], ['Long An', 'Cần Đước', 10.51, 106.6, ['can duoc']],
  ['Long An', 'Thủ Thừa', 10.6, 106.4, ['thu thua']], ['Long An', 'Châu Thành', 10.46, 106.49, ['chau thanh']],
  ['Long An', 'Tân Trụ', 10.52, 106.51, ['tan tru']], ['Long An', 'Thạnh Hóa', 10.67, 106.17, ['huyen thanh hoa', 'h thanh hoa']],
  ['Long An', 'Tân Thạnh', 10.62, 105.95, ['huyen tan thanh', 'h tan thanh']], ['Long An', 'Mộc Hóa', 10.77, 105.98, ['moc hoa']],
  ['Long An', 'Kiến Tường', 10.78, 105.91, ['kien tuong']], ['Long An', 'Vĩnh Hưng', 10.88, 105.8, ['vinh hung']],
  ['Long An', 'Tân Hưng', 10.83, 105.67, ['huyen tan hung', 'h tan hung']],
  ['Tây Ninh', 'TP. Tây Ninh', 11.31, 106.1, ['tp tay ninh', 'thanh pho tay ninh']], ['Tây Ninh', 'Hòa Thành', 11.28, 106.13, ['hoa thanh']],
  ['Tây Ninh', 'Trảng Bàng', 11.03, 106.36, ['trang bang']], ['Tây Ninh', 'Gò Dầu', 11.09, 106.26, ['go dau']],
  ['Tây Ninh', 'Bến Cầu', 11.12, 106.17, ['ben cau']], ['Tây Ninh', 'Dương Minh Châu', 11.33, 106.23, ['duong minh chau']],
  ['Tây Ninh', 'Châu Thành', 11.31, 106.03, ['chau thanh']], ['Tây Ninh', 'Tân Biên', 11.54, 105.95, ['tan bien']],
  ['Tây Ninh', 'Tân Châu', 11.55, 106.17, ['tan chau']],
  ['Hà Nội', 'Hà Đông', 20.96, 105.77, ['ha dong']], ['Hà Nội', 'Long Biên', 21.05, 105.89, ['long bien']],
  ['Hà Nội', 'Cầu Giấy', 21.03, 105.79, ['cau giay']], ['Hà Nội', 'Đống Đa', 21.02, 105.83, ['dong da']],
  ['Hà Nội', 'Bắc Từ Liêm', 21.07, 105.76, ['bac tu liem']], ['Hà Nội', 'Nam Từ Liêm', 21.01, 105.76, ['nam tu liem']],
  ['Hà Nội', 'Đông Anh', 21.14, 105.85, ['dong anh']], ['Hà Nội', 'Thanh Xuân', 20.99, 105.81, ['thanh xuan']],
  ['Hà Nội', 'Hoàng Mai', 20.97, 105.86, ['hoang mai']], ['Hà Nội', 'Gia Lâm', 21.02, 105.94, ['gia lam']],
].map(([prov, name, lat, lng, keys]) => ({ prov, name, lat, lng, keys }));
const distByName = (prov, name) => DISTRICTS.find(d => d.prov === prov && d.name === name);

// Quận/huyện cũ trong địa chỉ. province (cũ hoặc mới) giới hạn trong cùng tỉnh/thành MỚI.
// Chọn cụm xuất hiện muộn nhất (quận nằm cuối địa chỉ); trùng vị trí thì ưu tiên đúng tỉnh cũ, rồi cụm dài hơn.
function districtOf(address, province, oldProv) {
  const n = vnorm(address), np = province ? newProv(province) : '';
  let best = null, be = -1, bl = 0, bp = false;
  for (const d of DISTRICTS) {
    if (np && newProv(d.prov) !== np) continue;
    for (const k of d.keys) {
      let e = -1;
      if (k[0] === '#') { const m = new RegExp('(?:^| )(?:quan|q|district|dist) 0?' + k.slice(1) + '(?= |$)', 'g'); let mm; while ((mm = m.exec(n))) e = mm.index + mm[0].length; }
      else { const i = lastIdx(n, k); if (i >= 0) e = i + k.length; }
      if (e < 0) continue;
      const sp = d.prov === oldProv;
      if (e > be || (e === be && (sp && !bp || (sp === bp && k.length > bl)))) { be = e; bl = k.length; bp = sp; best = d; }
    }
  }
  return best;
}

/* ---------- Phường/xã mới: "Tên mới|Quận cũ: phường cũ, …; Quận cũ khác: …" (dấu * = chỉ một phần phường cũ) ----------
   Nguồn: Nghị quyết 1685/NQ-UBTVQH15 (TP.HCM), 1662/NQ-UBTVQH15 (Đồng Nai), tổng hợp từ daibieunhandan.vn, viettablet.com,
   xaydungchinhsach.chinhphu.vn. Tây Ninh: chỉ ghép tên mới với huyện cũ (chưa có bảng phường cũ). */
const WARDS_2025 = {
  'TP. Hồ Chí Minh': `
Phường Sài Gòn|Quận 1: Bến Nghé, Đa Kao*, Nguyễn Thái Bình*
Phường Tân Định|Quận 1: Tân Định, Đa Kao*
Phường Bến Thành|Quận 1: Bến Thành, Phạm Ngũ Lão, Cầu Ông Lãnh*, Nguyễn Thái Bình*
Phường Cầu Ông Lãnh|Quận 1: Nguyễn Cư Trinh, Cầu Kho, Cô Giang, Cầu Ông Lãnh*
Phường Bàn Cờ|Quận 3: Phường 1, Phường 2, Phường 3, Phường 5, Phường 4*
Phường Xuân Hòa|Quận 3: Võ Thị Sáu, Phường 4*
Phường Nhiêu Lộc|Quận 3: Phường 9, Phường 11, Phường 12, Phường 14
Phường Xóm Chiếu|Quận 4: Phường 13, Phường 16, Phường 18, Phường 15*
Phường Khánh Hội|Quận 4: Phường 8, Phường 9, Phường 2*, Phường 4*, Phường 15*
Phường Vĩnh Hội|Quận 4: Phường 1, Phường 3, Phường 2*, Phường 4*
Phường Chợ Quán|Quận 5: Phường 1, Phường 2, Phường 4
Phường An Đông|Quận 5: Phường 5, Phường 7, Phường 9
Phường Chợ Lớn|Quận 5: Phường 11, Phường 12, Phường 13, Phường 14
Phường Bình Tây|Quận 6: Phường 2, Phường 9
Phường Bình Tiên|Quận 6: Phường 1, Phường 7, Phường 8
Phường Bình Phú|Quận 6: Phường 10, Phường 11; Quận 8: Phường 16*
Phường Phú Lâm|Quận 6: Phường 12, Phường 13, Phường 14
Phường Tân Thuận|Quận 7: Bình Thuận, Tân Thuận Đông, Tân Thuận Tây
Phường Phú Thuận|Quận 7: Phú Thuận, Phú Mỹ*
Phường Tân Mỹ|Quận 7: Tân Phú, Phú Mỹ*
Phường Tân Hưng|Quận 7: Tân Phong, Tân Quy, Tân Kiểng, Tân Hưng
Phường Chánh Hưng|Quận 8: Phường 4, Rạch Ông, Hưng Phú, Phường 5*
Phường Phú Định|Quận 8: Phường 14, Phường 15, Xóm Củi, Phường 16*
Phường Bình Đông|Quận 8: Phường 6, Phường 5*, Phường 7*
Phường Diên Hồng|Quận 10: Phường 6, Phường 8, Phường 14*
Phường Vườn Lài|Quận 10: Phường 1, Phường 2, Phường 4, Phường 9, Phường 10
Phường Hòa Hưng|Quận 10: Phường 12, Phường 13, Phường 15, Phường 14*
Phường Minh Phụng|Quận 11: Phường 1, Phường 7, Phường 16
Phường Bình Thới|Quận 11: Phường 3, Phường 10, Phường 8*
Phường Hòa Bình|Quận 11: Phường 5, Phường 14
Phường Phú Thọ|Quận 11: Phường 11, Phường 15, Phường 8*
Phường Đông Hưng Thuận|Quận 12: Tân Thới Nhất, Tân Hưng Thuận, Đông Hưng Thuận
Phường Trung Mỹ Tây|Quận 12: Tân Chánh Hiệp, Trung Mỹ Tây
Phường Tân Thới Hiệp|Quận 12: Hiệp Thành, Tân Thới Hiệp
Phường Thới An|Quận 12: Thạnh Xuân, Thới An
Phường An Phú Đông|Quận 12: Thạnh Lộc, An Phú Đông
Phường Bình Tân|Bình Tân: Bình Hưng Hòa B, Bình Trị Đông A*, Tân Tạo*
Phường An Lạc|Bình Tân: Bình Trị Đông B, An Lạc A, An Lạc
Phường Tân Tạo|Bình Tân: Tân Tạo A*, Tân Tạo*
Phường Bình Trị Đông|Bình Tân: Bình Trị Đông, Bình Trị Đông A*, Bình Hưng Hòa A*
Phường Bình Hưng Hòa|Bình Tân: Bình Hưng Hòa, Bình Hưng Hòa A*; Tân Phú: Sơn Kỳ*
Phường Gia Định|Bình Thạnh: Phường 1, Phường 2, Phường 7, Phường 17
Phường Bình Thạnh|Bình Thạnh: Phường 12, Phường 14, Phường 26
Phường Bình Lợi Trung|Bình Thạnh: Phường 5, Phường 11, Phường 13
Phường Thạnh Mỹ Tây|Bình Thạnh: Phường 19, Phường 22, Phường 25
Phường Bình Quới|Bình Thạnh: Phường 27, Phường 28
Phường Hạnh Thông|Gò Vấp: Phường 1, Phường 3
Phường An Nhơn|Gò Vấp: Phường 5, Phường 6
Phường Gò Vấp|Gò Vấp: Phường 10, Phường 17
Phường An Hội Đông|Gò Vấp: Phường 15, Phường 16
Phường Thông Tây Hội|Gò Vấp: Phường 8, Phường 11
Phường An Hội Tây|Gò Vấp: Phường 12, Phường 14
Phường Đức Nhuận|Phú Nhuận: Phường 4, Phường 5, Phường 9
Phường Cầu Kiệu|Phú Nhuận: Phường 1, Phường 2, Phường 7, Phường 15*
Phường Phú Nhuận|Phú Nhuận: Phường 8, Phường 10, Phường 11, Phường 13, Phường 15*
Phường Tân Sơn Hòa|Tân Bình: Phường 1, Phường 2, Phường 3
Phường Tân Sơn Nhất|Tân Bình: Phường 4, Phường 5, Phường 7
Phường Tân Hòa|Tân Bình: Phường 6, Phường 8, Phường 9
Phường Bảy Hiền|Tân Bình: Phường 10, Phường 11, Phường 12
Phường Tân Bình|Tân Bình: Phường 13, Phường 14, Phường 15*
Phường Tân Sơn|Tân Bình: Phường 15*
Phường Tây Thạnh|Tân Phú: Tây Thạnh, Sơn Kỳ*
Phường Tân Sơn Nhì|Tân Phú: Tân Sơn Nhì, Sơn Kỳ*, Tân Quý*, Tân Thành*
Phường Phú Thọ Hòa|Tân Phú: Phú Thọ Hòa, Tân Thành*, Tân Quý*
Phường Tân Phú|Tân Phú: Phú Trung, Hòa Thạnh, Tân Thới Hòa*, Tân Thành*
Phường Phú Thạnh|Tân Phú: Hiệp Tân, Phú Thạnh, Tân Thới Hòa*
Phường Hiệp Bình|TP. Thủ Đức: Hiệp Bình Chánh, Hiệp Bình Phước, Linh Đông*
Phường Thủ Đức|TP. Thủ Đức: Bình Thọ, Linh Chiểu, Trường Thọ, Linh Đông*, Linh Tây*
Phường Tam Bình|TP. Thủ Đức: Bình Chiểu, Tam Phú, Tam Bình
Phường Linh Xuân|TP. Thủ Đức: Linh Trung, Linh Xuân, Linh Tây*
Phường Tăng Nhơn Phú|TP. Thủ Đức: Hiệp Phú, Tân Phú, Tăng Nhơn Phú A, Tăng Nhơn Phú B, Long Thạnh Mỹ*
Phường Long Bình|TP. Thủ Đức: Long Bình, Long Thạnh Mỹ*
Phường Long Phước|TP. Thủ Đức: Trường Thạnh, Long Phước
Phường Long Trường|TP. Thủ Đức: Phú Hữu, Long Trường
Phường Cát Lái|TP. Thủ Đức: Thạnh Mỹ Lợi, Cát Lái
Phường Bình Trưng|TP. Thủ Đức: Bình Trưng Đông, Bình Trưng Tây, An Phú*
Phường Phước Long|TP. Thủ Đức: Phước Bình, Phước Long A, Phước Long B
Phường An Khánh|TP. Thủ Đức: Thủ Thiêm, An Lợi Đông, Thảo Điền, An Khánh, An Phú*
Xã Vĩnh Lộc|Bình Chánh: Vĩnh Lộc A, Phạm Văn Hai*
Xã Tân Vĩnh Lộc|Bình Chánh: Vĩnh Lộc B, Phạm Văn Hai*
Xã Bình Lợi|Bình Chánh: Bình Lợi, Lê Minh Xuân
Xã Tân Nhựt|Bình Chánh: Tân Kiên*, Tân Nhựt, Tân Túc
Xã Bình Chánh|Bình Chánh: Bình Chánh, Tân Quý Tây, An Phú Tây*
Xã Hưng Long|Bình Chánh: Hưng Long, Qui Đức, Đa Phước
Xã Bình Hưng|Bình Chánh: Bình Hưng, Phong Phú
Xã An Nhơn Tây|Củ Chi: Phú Mỹ Hưng, An Phú, An Nhơn Tây
Xã Thái Mỹ|Củ Chi: Trung Lập Thượng, Phước Thạnh, Thái Mỹ
Xã Nhuận Đức|Củ Chi: Phạm Văn Cội, Trung Lập Hạ, Nhuận Đức
Xã Tân An Hội|Củ Chi: Phước Hiệp, Tân An Hội, Củ Chi
Xã Củ Chi|Củ Chi: Tân Phú Trung, Tân Thông Hội, Phước Vĩnh An
Xã Phú Hòa Đông|Củ Chi: Tân Thạnh Tây, Tân Thạnh Đông, Phú Hòa Đông
Xã Bình Mỹ|Củ Chi: Bình Mỹ, Trung An, Hòa Phú
Xã Bình Khánh|Cần Giờ: Tam Thôn Hiệp, Bình Khánh, An Thới Đông*
Xã Cần Giờ|Cần Giờ: Long Hòa, Cần Thạnh
Xã An Thới Đông|Cần Giờ: Lý Nhơn, An Thới Đông*
Xã Thạnh An|Cần Giờ: Thạnh An
Xã Hóc Môn|Hóc Môn: Tân Xuân, Tân Hiệp, Hóc Môn
Xã Bà Điểm|Hóc Môn: Xuân Thới Thượng, Trung Chánh, Bà Điểm
Xã Xuân Thới Sơn|Hóc Môn: Tân Thới Nhì, Xuân Thới Đông, Xuân Thới Sơn
Xã Đông Thạnh|Hóc Môn: Thới Tam Thôn, Nhị Bình, Đông Thạnh
Xã Nhà Bè|Nhà Bè: Nhà Bè, Phú Xuân, Phước Kiển, Phước Lộc
Xã Hiệp Phước|Nhà Bè: Nhơn Đức, Long Thới, Hiệp Phước
Phường Đông Hòa|Dĩ An: Bình An, Bình Thắng, Đông Hòa
Phường Dĩ An|Dĩ An: Dĩ An, An Bình, Tân Đông Hiệp*
Phường Tân Đông Hiệp|Dĩ An: Tân Bình, Thái Hòa*, Tân Đông Hiệp*
Phường Thuận An|Thuận An: An Sơn, Hưng Định, An Thạnh
Phường Thuận Giao|Thuận An: Thuận Giao, Bình Chuẩn*
Phường Bình Hòa|Thuận An: Bình Hòa, Vĩnh Phú*
Phường Lái Thiêu|Thuận An: Lái Thiêu, Bình Nhâm, Vĩnh Phú*
Phường An Phú|Thuận An: An Phú, Bình Chuẩn*
Phường Bình Dương|Thủ Dầu Một: Hòa Phú, Phú Mỹ, Phú Tân, Phú Chánh
Phường Chánh Hiệp|Thủ Dầu Một: Định Hòa, Tương Bình Hiệp, Hiệp An*, Chánh Mỹ*
Phường Thủ Dầu Một|Thủ Dầu Một: Phú Cường, Phú Thọ, Chánh Nghĩa, Hiệp Thành*, Chánh Mỹ*
Phường Phú Lợi|Thủ Dầu Một: Phú Lợi, Phú Hòa, Hiệp Thành*
Phường Phú An|Thủ Dầu Một: Phú An, Tân An, Hiệp An*
Phường Vĩnh Tân|Tân Uyên: Tân Bình, Vĩnh Tân
Phường Bình Mỹ|Tân Uyên: Hội Nghĩa; Bắc Tân Uyên: Bình Mỹ
Phường Tân Uyên|Tân Uyên: Bạch Đằng, Uyên Hưng; Bắc Tân Uyên: Tân Lập, Tân Mỹ*
Phường Tân Hiệp|Tân Uyên: Khánh Bình, Tân Hiệp
Phường Tân Khánh|Tân Uyên: Thạnh Hội, Thạnh Phước, Tân Phước Khánh, Tân Vĩnh Hiệp, Thái Hòa*
Phường Tây Nam|Bến Cát: An Tây; Dầu Tiếng: Thanh Tuyền*, An Lập*
Phường Long Nguyên|Bến Cát: Long Nguyên, An Điền, Mỹ Phước*
Phường Bến Cát|Bến Cát: Mỹ Phước*; Bàu Bàng: Tân Hưng, Lai Hưng
Phường Chánh Phú Hòa|Bến Cát: Chánh Phú Hòa, Hưng Hòa
Phường Thới Hòa|Bến Cát: Thới Hòa
Phường Hòa Lợi|Bến Cát: Tân Định, Hòa Lợi
Xã Bắc Tân Uyên|Bắc Tân Uyên: Tân Thành, Đất Cuốc, Tân Định
Xã Thường Tân|Bắc Tân Uyên: Lạc An, Hiếu Liêm, Thường Tân, Tân Mỹ*
Xã Phú Giáo|Phú Giáo: Phước Vĩnh, An Bình, Tam Lập*
Xã Phước Hòa|Phú Giáo: Vĩnh Hòa, Phước Hòa, Tam Lập*
Xã Phước Thành|Phú Giáo: An Thái, Phước Sang, Tân Hiệp
Xã An Long|Phú Giáo: An Linh, Tân Long, An Long
Xã Trừ Văn Thố|Bàu Bàng: Trừ Văn Thố, Cây Trường II, Lai Uyên*
Xã Bàu Bàng|Bàu Bàng: Lai Uyên*
Xã Long Hòa|Dầu Tiếng: Long Tân, Long Hòa, Minh Tân*, Minh Thạnh*
Xã Thanh An|Dầu Tiếng: Thanh An, Định Hiệp*, Thanh Tuyền*, An Lập*
Xã Dầu Tiếng|Dầu Tiếng: Dầu Tiếng, Định An, Định Thành, Định Hiệp*
Xã Minh Thạnh|Dầu Tiếng: Minh Hòa, Minh Tân*, Minh Thạnh*`,
  'Đồng Nai': `
Phường Biên Hòa|Biên Hòa: Tân Hạnh, Hóa An, Bửu Hòa, Tân Vạn
Phường Trấn Biên|Biên Hòa: Bửu Long, Quang Vinh, Trung Dũng, Thống Nhất, Hiệp Hòa, An Bình
Phường Tam Hiệp|Biên Hòa: Tân Hiệp, Tân Mai, Bình Đa, Tam Hiệp
Phường Long Bình|Biên Hòa: Hố Nai, Tân Biên, Long Bình
Phường Trảng Dài|Biên Hòa: Trảng Dài; Vĩnh Cửu: Thiện Tân
Phường Hố Nai|Biên Hòa: Tân Hòa; Trảng Bom: Hố Nai 3
Phường Long Hưng|Biên Hòa: Long Bình Tân, An Hòa, Long Hưng
Phường Tân Triều|Biên Hòa: Tân Phong; Vĩnh Cửu: Tân Bình, Bình Lợi, Thạnh Phú
Phường Bình Lộc|Long Khánh: Suối Tre, Xuân Thiện, Bình Lộc
Phường Bảo Vinh|Long Khánh: Bảo Vinh, Bảo Quang
Phường Xuân Lập|Long Khánh: Bàu Sen, Xuân Lập
Phường Long Khánh|Long Khánh: Xuân An, Xuân Bình, Xuân Hòa, Phú Bình, Bàu Trâm
Phường Hàng Gòn|Long Khánh: Xuân Tân, Hàng Gòn
Xã Đại Phước|Nhơn Trạch: Phú Hữu, Phú Đông, Phước Khánh, Đại Phước
Xã Nhơn Trạch|Nhơn Trạch: Hiệp Phước, Long Tân, Phú Thạnh, Phú Hội, Phước Thiền
Xã Phước An|Nhơn Trạch: Phước An, Vĩnh Thanh, Long Thọ
Xã Phước Thái|Long Thành: Tân Hiệp, Phước Bình, Phước Thái
Xã Long Phước|Long Thành: Bàu Cạn, Long Phước
Xã Long Thành|Long Thành: Long Thành, Lộc An, Bình Sơn, Long An
Xã Bình An|Long Thành: Long Đức, Bình An
Xã An Phước|Long Thành: Tam An, An Phước
Xã An Viễn|Trảng Bom: Đồi 61, An Viễn
Xã Bình Minh|Trảng Bom: Bình Minh, Bắc Sơn
Xã Trảng Bom|Trảng Bom: Trảng Bom, Quảng Tiến, Sông Trầu, Giang Điền
Xã Bàu Hàm|Trảng Bom: Thanh Bình, Cây Gáo, Sông Thao, Bàu Hàm
Xã Hưng Thịnh|Trảng Bom: Đông Hòa, Tây Hòa, Trung Hòa, Hưng Thịnh
Xã Dầu Giây|Thống Nhất: Dầu Giây, Hưng Lộc, Bàu Hàm 2, Lộ 25
Xã Gia Kiệm|Thống Nhất: Quang Trung, Gia Tân 3, Gia Kiệm
Xã Thống Nhất|Thống Nhất: Gia Tân 1, Gia Tân 2, Phú Cường, Phú Túc
Xã Xuân Quế|Cẩm Mỹ: Sông Nhạn, Xuân Quế
Xã Xuân Đường|Cẩm Mỹ: Cẩm Đường, Thừa Đức, Xuân Đường
Xã Cẩm Mỹ|Cẩm Mỹ: Long Giao, Nhân Nghĩa, Xuân Mỹ, Bảo Bình
Xã Sông Ray|Cẩm Mỹ: Lâm San, Sông Ray
Xã Xuân Đông|Cẩm Mỹ: Xuân Tây, Xuân Đông; Xuân Lộc: Xuân Tâm*
Xã Xuân Định|Cẩm Mỹ: Xuân Bảo, Bảo Hòa, Xuân Định
Xã Xuân Phú|Xuân Lộc: Lang Minh, Xuân Phú
Xã Xuân Lộc|Xuân Lộc: Gia Ray, Xuân Thọ, Xuân Trường, Suối Cát, Xuân Hiệp
Xã Xuân Hòa|Xuân Lộc: Xuân Hưng, Xuân Hòa, Xuân Tâm*
Xã Xuân Thành|Xuân Lộc: Suối Cao, Xuân Thành
Xã Xuân Bắc|Xuân Lộc: Suối Nho, Xuân Bắc
Xã La Ngà|Định Quán: Túc Trưng, La Ngà
Xã Định Quán|Định Quán: Định Quán, Phú Ngọc, Gia Canh, Ngọc Định
Xã Phú Vinh|Định Quán: Phú Tân, Phú Vinh
Xã Phú Hòa|Định Quán: Phú Điền, Phú Lợi, Phú Hòa
Xã Tà Lài|Tân Phú: Phú Thịnh, Phú Lập, Tà Lài
Xã Nam Cát Tiên|Tân Phú: Phú An, Nam Cát Tiên
Xã Tân Phú|Tân Phú: Tân Phú, Phú Lộc, Trà Cổ, Phú Thanh, Phú Xuân
Xã Phú Lâm|Tân Phú: Thanh Sơn, Phú Sơn, Phú Bình, Phú Lâm
Xã Trị An|Vĩnh Cửu: Vĩnh An, Mã Đà, Trị An
Xã Tân An|Vĩnh Cửu: Vĩnh Tân, Tân An`,
  'Tây Ninh': `
Phường Tân An|Tân An:
Phường Long An|Tân An:
Phường Khánh Hậu|Tân An:
Phường Kiến Tường|Kiến Tường:
Phường Trảng Bàng|Trảng Bàng:
Phường An Tịnh|Trảng Bàng:
Phường Gia Lộc|Trảng Bàng:
Phường Gò Dầu|Gò Dầu:
Phường Hòa Thành|Hòa Thành:
Phường Long Hoa|Hòa Thành:
Phường Tân Ninh|TP. Tây Ninh:
Phường Bình Minh|TP. Tây Ninh:
Phường Ninh Thạnh|TP. Tây Ninh:
Phường Thanh Điền|Châu Thành#TN:
Xã Bến Lức|Bến Lức:
Xã Mỹ Yên|Bến Lức:
Xã Lương Hòa|Bến Lức:
Xã Thạnh Lợi|Bến Lức:
Xã Bình Đức|Bến Lức:
Xã Cần Giuộc|Cần Giuộc:
Xã Phước Lý|Cần Giuộc:
Xã Phước Vĩnh Tây|Cần Giuộc:
Xã Tân Tập|Cần Giuộc:
Xã Mỹ Lộc|Cần Giuộc:
Xã Cần Đước|Cần Đước:
Xã Long Hựu|Cần Đước:
Xã Rạch Kiến|Cần Đước:
Xã Long Cang|Cần Đước:
Xã Mỹ Lệ|Cần Đước:
Xã Tân Lân|Cần Đước:
Xã Đức Hòa|Đức Hòa:
Xã Hậu Nghĩa|Đức Hòa:
Xã Hiệp Hòa|Đức Hòa:
Xã Mỹ Hạnh|Đức Hòa:
Xã Đức Lập|Đức Hòa:
Xã Hòa Khánh|Đức Hòa:
Xã Đức Huệ|Đức Huệ:
Xã Mỹ Quý|Đức Huệ:
Xã Bình Thành|Đức Huệ:
Xã Đông Thành|Đức Huệ:
Xã Thủ Thừa|Thủ Thừa:
Xã Mỹ An|Thủ Thừa:
Xã Mỹ Thạnh|Thủ Thừa:
Xã Tân Trụ|Tân Trụ:
Xã Nhựt Tảo|Tân Trụ:
Xã Tầm Vu|Châu Thành#LA:
Xã Vĩnh Công|Châu Thành#LA:
Xã Thuận Mỹ|Châu Thành#LA:
Xã An Lục Long|Châu Thành#LA:
Xã Thạnh Hóa|Thạnh Hóa:
Xã Thạnh Phước|Thạnh Hóa:
Xã Tân Tây|Thạnh Hóa:
Xã Tân Thạnh|Tân Thạnh:
Xã Nhơn Ninh|Tân Thạnh:
Xã Nhơn Hòa Lập|Tân Thạnh:
Xã Hậu Thạnh|Tân Thạnh:
Xã Mộc Hóa|Mộc Hóa:
Xã Bình Hòa|Mộc Hóa:
Xã Tuyên Thạnh|Kiến Tường:
Xã Bình Hiệp|Kiến Tường:
Xã Vĩnh Hưng|Vĩnh Hưng:
Xã Khánh Hưng|Vĩnh Hưng:
Xã Tuyên Bình|Vĩnh Hưng:
Xã Tân Hưng|Tân Hưng:
Xã Hưng Điền|Tân Hưng:
Xã Bến Cầu|Bến Cầu:
Xã Long Chữ|Bến Cầu:
Xã Long Thuận|Bến Cầu:
Xã Dương Minh Châu|Dương Minh Châu:
Xã Truông Mít|Dương Minh Châu:
Xã Cầu Khởi|Dương Minh Châu:
Xã Lộc Ninh|Dương Minh Châu:
Xã Thạnh Đức|Gò Dầu:
Xã Phước Thạnh|Gò Dầu:
Xã Hưng Thuận|Trảng Bàng:
Xã Phước Chỉ|Trảng Bàng:
Xã Hòa Hội|Châu Thành#TN:
Xã Ninh Điền|Châu Thành#TN:
Xã Hảo Đước|Châu Thành#TN:
Xã Phước Vinh|Châu Thành#TN:
Xã Tân Biên|Tân Biên:
Xã Trà Vong|Tân Biên:
Xã Thạnh Bình|Tân Biên:
Xã Tân Châu|Tân Châu:
Xã Tân Đông|Tân Châu:
Xã Tân Hội|Tân Châu:`,
};
// Quận cũ thuộc tỉnh cũ nào (trong tỉnh mới)
const OLD_PROVS_OF = np => [np, ...Object.keys(NEW_PROVINCE).filter(k => NEW_PROVINCE[k] === np)];
const wardKey = s => { const n = vnorm(s).replace(/^(phuong|xa|thi tran|tt|dac khu)\s+/, ''); const m = /^(\d+)$/.exec(n); return m ? 'p ' + +m[1] : n; };
const WARDS = [], OLD_WARDS = new Map();   // OLD_WARDS: "tỉnh cũ|quận cũ" → Map(khóa phường cũ → [{ward, part}])
for (const [np, text] of Object.entries(WARDS_2025)) {
  for (const line of text.trim().split('\n')) {
    const [name, rest] = line.split('|'); const w = { prov: np, name: name.trim(), key: wardKey(name), dist: null };
    for (const seg of rest.split(';')) {
      const [dn, olds] = seg.split(':'); let [dname, tag] = dn.trim().split('#');
      const d = DISTRICTS.find(x => x.name === dname && OLD_PROVS_OF(np).includes(x.prov) && (!tag || x.prov === (tag === 'LA' ? 'Long An' : 'Tây Ninh')));
      if (!d) continue; if (!w.dist) w.dist = d;
      for (let o of (olds || '').split(',').map(s => s.trim()).filter(Boolean)) {
        const part = o.endsWith('*'); o = o.replace(/\*$/, '');
        const mk = d.prov + '|' + d.name, mp = OLD_WARDS.get(mk) || OLD_WARDS.set(mk, new Map()).get(mk), k = wardKey(o);
        (mp.get(k) || mp.set(k, []).get(k)).push({ ward: w, part });
      }
    }
    WARDS.push(w);
  }
}

// Chuẩn hóa một đoạn địa chỉ để so với tên phường: bỏ "P.", "Phường", "Xã"… ; "P.4", "P4", "Phường 04" → "p 4"
const segKey = s => { let n = vnorm(s).replace(/\bp(\d+)\b/g, 'p $1'); n = n.replace(/^(?:phuong|p|xa|x|thi tran|tt|dac khu)\s+(?=\S)/, ''); return /^\d+$/.test(n) ? 'p ' + +n : n.replace(/^p 0*(\d+)$/, 'p $1'); };
const ADMIN_SEG = /^(?:phuong|p|xa|x|thi tran|tt|quan|q|huyen|h|thanh pho|tp|thi xa|tx|tinh|t|dac khu)\b/;
// Tìm phường trong các đoạn địa chỉ (từ cuối lên). keyMap: Map(khóa → giá trị). Trả về {val, idx}
function findWardSeg(segs, keyMap) {
  for (let i = segs.length - 1; i >= 0; i--) { const k = segKey(segs[i]); if (keyMap.has(k)) return { val: keyMap.get(k), idx: i }; }
  // dự phòng: "Phường X" nằm giữa một đoạn (không có dấu phẩy)
  for (let i = segs.length - 1; i >= 0; i--) {
    const n = ' ' + vnorm(segs[i]).replace(/\bp(\d+)\b/g, 'p $1') + ' ';
    for (const [k, v] of keyMap) { const kk = k.startsWith('p ') ? k : null;
      if ((kk && new RegExp(` (?:phuong|p) 0*${k.slice(2)} `).test(n)) || (!kk && new RegExp(` (?:phuong|p|xa|thi tran|tt) ${k} `).test(n))) return { val: v, idx: i, inner: true }; }
  }
  return null;
}

/* ---------- Ước lượng vị trí + quy đổi địa chỉ cũ → mới ----------
   Trả về { lat, lng, src ('quan' | 'tinh'), province (tỉnh MỚI), district (quận/huyện cũ = khu vực), ward (phường/xã mới),
            oldProvince, addressNew (địa chỉ theo đơn vị hành chính mới, '' nếu chưa xác định được phường mới), approx } */
function guessGeo(address, province) {
  const text = String(address || ''); const segs = text.split(/[,;\n]/).map(s => s.trim()).filter(Boolean);
  const oldProv = provinceOf(text) || '', hint = province || oldProv, np = newProv(hint);
  const d = districtOf(text, hint, oldProv);
  let ward = null, wIdx = -1, approx = false, inner = false;
  if (d) {
    const mp = OLD_WARDS.get(d.prov + '|' + d.name);
    const hit = mp && findWardSeg(segs, mp);
    if (hit) { ward = hit.val[0].ward; approx = hit.val.length > 1 || hit.val[0].part; wIdx = hit.idx; inner = hit.inner; }
    // địa chỉ đã ghi theo phường mới nhưng còn kèm quận cũ
    if (!ward) { const h2 = findWardSeg(segs, new Map(WARDS.filter(w => w.prov === newProv(d.prov)).map(w => [w.key, w]))); if (h2 && h2.val.dist === d) { ward = h2.val; wIdx = h2.idx; inner = h2.inner; } }
    // phường cũ ghi rõ "Phường / Xã …" nhưng thuộc huyện khác trong cùng tỉnh cũ (nguồn dữ liệu có thể ghi lệch huyện): nhận nếu chỉ có 1 phường mới
    if (!ward) {
      const all = new Map();
      for (const [mk, mp] of OLD_WARDS) if (mk.startsWith(d.prov + '|')) for (const [k, v] of mp) all.set(k, [...(all.get(k) || []), ...v]);
      const h3 = findWardSeg(segs, all);
      if (h3 && /^(phuong|p|xa|x|thi tran|tt)\b/.test(vnorm(segs[h3.idx])) && new Set(h3.val.map(x => x.ward)).size === 1) { ward = h3.val[0].ward; approx = true; wIdx = h3.idx; inner = h3.inner; }
    }
  } else if (np && WARDS.some(w => w.prov === np)) {
    // địa chỉ mới (không có quận): tìm phường/xã mới trong tỉnh mới; ưu tiên đúng loại (Phường / Xã)
    const cand = WARDS.filter(w => w.prov === np), km = new Map();
    for (const w of cand) if (!km.has(w.key)) km.set(w.key, cand.filter(x => x.key === w.key));
    const hit = findWardSeg(segs, km);
    if (hit) { const seg = vnorm(segs[hit.idx]); ward = hit.val.find(w => vnorm(w.name).split(' ')[0] === seg.split(' ')[0]) || hit.val[0]; wIdx = hit.idx; inner = hit.inner; }
  }
  const dist = d || ward?.dist || null, pr = provByName(newProv(dist?.prov || hint)) || provByName(hint);
  if (!dist && !pr) return null;
  const out = dist ? { lat: dist.lat, lng: dist.lng, src: 'quan', province: newProv(dist.prov), district: dist.name, oldProvince: dist.prov }
    : { lat: pr.lat, lng: pr.lng, src: 'tinh', province: pr.name, district: '', oldProvince: oldProv };
  out.ward = ward ? ward.name : ''; out.approx = approx;
  if (ward) {
    let street = segs.slice(0, wIdx);
    if (inner) { const s = segs[wIdx], m = /(?:^|\s)(?:phường|phuong|p\.?|xã|xa|thị trấn|tt\.?)\s*\S/i.exec(s); if (m && m.index > 0) street.push(s.slice(0, m.index).trim()); }
    while (street.length && ADMIN_SEG.test(vnorm(street[street.length - 1]))) street.pop();
    // đoạn sau phường mà không phải quận/tỉnh (vd "Khu dân cư …") vẫn giữ
    street.push(...segs.slice(wIdx + 1).filter(s => !ADMIN_SEG.test(vnorm(s)) && !districtOf(s) && !provinceOf(s)));
    out.addressNew = [...street, ward.name, ward.prov].join(', ');
  } else out.addressNew = '';
  return out;
}
// Địa chỉ hiển thị: địa chỉ mới nếu đã quy đổi được, kèm địa chỉ cũ
const addrNewOf = r => r?.addressNew || '';
