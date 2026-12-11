// =====================================================================
// Supabase Edge Function: onedrive-sync
// Tự sao lưu dữ liệu + ảnh từ Supabase sang OneDrive CÁ NHÂN (qua Microsoft Graph). Không cần máy tính nào bật.
//  • pg_cron (supabase-onedrive.sql) gọi hàm này mỗi phút khi có dữ liệu mới.
//  • Ghi vào OneDrive: GiaoHang-BinhChieu/DuLieu_GiaoHang.xlsx, Luu-tru-theo-thang/…, Anh/<tháng>/<ngày>/…jpg
//  • Hướng dẫn cài: HUONG_DAN.md mục 2.5. Nhớ TẮT “Verify JWT” của hàm này.
// Chỉ ĐỌC dữ liệu Supabase; không xóa gì.
// =====================================================================

const GRAPH = 'https://graph.microsoft.com/v1.0';
const AUTH = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const ROOT = 'GiaoHang-BinhChieu';
const SCOPE = 'Files.ReadWrite offline_access';
const PHOTOS_PER_RUN = 25;
const SOFT_DEADLINE_MS = 110000;   // quá mốc này thì dừng chép ảnh, lượt sau chép tiếp

// Các “bảng xem” xl_… (tạo bởi supabase-schema.sql) = các sheet Excel. Danh sách cột cố định để sheet rỗng vẫn có tiêu đề.
const SHEETS: any[] = [
 {
  "name": "DON_HANG",
  "view": "xl_don_hang",
  "order": "ngay_giao.desc.nullslast,ma_don.asc",
  "cols": [
   "ma_don",
   "so_don_xuat",
   "ngay_tao_don",
   "han_giao",
   "ngay_giao",
   "ngay_xuat_hang",
   "ma_kh",
   "ten_kh",
   "sdt",
   "ma_dia_chi",
   "dia_chi",
   "dia_chi_moi",
   "phuong_xa_moi",
   "tinh",
   "quan_huyen",
   "khung_gio",
   "so_thung",
   "khoi_luong_g",
   "khong_giao_som",
   "trang_thai",
   "ma_tai_xe",
   "ma_chuyen",
   "thu_tu",
   "gio_du_kien",
   "gio_den_diem",
   "gio_giao_tc",
   "gio_that_bai",
   "ly_do_that_bai",
   "nguoi_nhan",
   "ghi_chu",
   "admin_duyet",
   "gio_duyet",
   "vi_do",
   "kinh_do"
  ],
  "cap": 15000,
  "dateCol": "ngay_giao"
 },
 {
  "name": "CHUYEN_GIAO",
  "view": "xl_chuyen_giao",
  "order": "ngay_xuat_phat.desc.nullslast,ma_chuyen.asc",
  "cols": [
   "ma_chuyen",
   "ngay_xuat_phat",
   "ma_tai_xe",
   "bien_so_xe",
   "trang_thai",
   "gio_xuat_phat_dk",
   "gio_ve_dk",
   "tong_phut_dk",
   "tong_km_dk",
   "gio_nhan_chuyen",
   "gio_bat_dau_len_hang",
   "gio_bat_dau_di_chuyen",
   "gio_ve_kho"
  ],
  "cap": 15000,
  "dateCol": "ngay_xuat_phat"
 },
 {
  "name": "KHACH_HANG",
  "view": "xl_khach_hang",
  "order": "ma_kh.asc",
  "cols": [
   "ma_kh",
   "ten_kh",
   "kenh",
   "chuoi",
   "sdt",
   "ma_dia_chi",
   "dia_chi",
   "dia_chi_moi",
   "phuong_xa_moi",
   "tinh",
   "quan_huyen",
   "khu_vuc",
   "vung_mien",
   "han_muc_ngay",
   "phut_giao_tai_diem",
   "vi_do",
   "kinh_do",
   "nguon_toa_do",
   "ghi_chu"
  ]
 },
 {
  "name": "DIA_CHI_GIAO",
  "view": "xl_dia_chi_giao",
  "order": "ma_kh.asc,ma_dia_chi.asc",
  "cols": [
   "ma_dia_chi",
   "ma_kh",
   "ten_kh",
   "dia_chi_giao_hang"
  ]
 },
 {
  "name": "XE",
  "view": "xl_xe",
  "order": "bien_so.asc",
  "cols": [
   "bien_so",
   "loai_xe",
   "tai_trong_kg"
  ]
 },
 {
  "name": "NHAN_SU",
  "view": "xl_nhan_su",
  "order": "ma_nv.asc",
  "cols": [
   "ma_nv",
   "ho_ten",
   "vai_tro",
   "nha_may",
   "bo_phan",
   "sdt",
   "xe_mac_dinh",
   "hoat_dong"
  ]
 },
 {
  "name": "DOI_SOAT",
  "view": "xl_doi_soat",
  "order": "ngay.desc.nullslast,ma_tai_xe.asc",
  "cols": [
   "ngay",
   "ma_tai_xe",
   "so_don",
   "giao_tc",
   "khong_giao",
   "so_thung_giao",
   "khoi_luong_g_giao",
   "dung_han_pct",
   "nguoi_xac_nhan",
   "gio_xac_nhan",
   "ghi_chu"
  ],
  "cap": 15000,
  "dateCol": "ngay"
 },
 {
  "name": "NHAT_KY",
  "view": "xl_nhat_ky",
  "order": "thoi_gian.desc.nullslast",
  "cols": [
   "thoi_gian",
   "ma_nv",
   "ho_ten",
   "vai_tro",
   "thao_tac",
   "doi_tuong",
   "chi_tiet"
  ],
  "cap": 10000,
  "dateCol": "thoi_gian"
 },
 {
  "name": "ANH",
  "view": "xl_anh_giao",
  "order": "ngay.desc.nullslast,ma_anh.asc",
  "cols": [
   "ma_anh",
   "ma_don",
   "ngay",
   "loai_anh",
   "duong_dan_anh",
   "dung_luong_kb"
  ],
  "dateCol": "ngay"
 }
];

const env = (k: string): string => {
  const g: any = globalThis;
  return (g.Deno ? g.Deno.env.get(k) : g.process?.env?.[k]) || '';
};
const SB = (): string => env('SUPABASE_URL').replace(/\/+$/, '');
const SK = (): string => env('SUPABASE_SERVICE_ROLE_KEY');
const sbHeaders = (extra: any = {}): any => ({ apikey: SK(), Authorization: 'Bearer ' + SK(), 'Content-Type': 'application/json', ...extra });
const text = (s: string, status = 200): Response => new Response(s, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
const vnTime = (d: Date): string => new Date(d.getTime() + 7 * 3600e3).toISOString().replace('T', ' ').slice(0, 19);
const vnMonth = (d: Date): string => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 7);
const safe = (s: any): string => String(s ?? '').replace(/[^\w.\-]+/g, '_').slice(0, 60) || '_';
const encPath = (p: string): string => p.split('/').map(encodeURIComponent).join('/');

// ---------------- Trạng thái (bảng bc_onedrive) ----------------
async function getState(): Promise<any> {
  const r = await fetch(`${SB()}/rest/v1/bc_onedrive?id=eq.1&select=*`, { headers: sbHeaders() });
  if (!r.ok) throw new Error(`Đọc bc_onedrive lỗi ${r.status}: ${(await r.text()).slice(0, 200)} – hãy chạy file supabase-onedrive.sql`);
  return (await r.json())[0] || null;
}
async function patchState(obj: any): Promise<void> {
  const r = await fetch(`${SB()}/rest/v1/bc_onedrive?id=eq.1`, { method: 'PATCH', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify(obj) });
  if (!r.ok) throw new Error(`Ghi trạng thái lỗi ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
async function readAll(table: string, query: string, cap = 200000): Promise<any[]> {
  const out: any[] = [], page = 1000;
  while (out.length < cap) {
    const r = await fetch(`${SB()}/rest/v1/${table}?${query}`, { headers: sbHeaders({ Range: `${out.length}-${out.length + page - 1}`, 'Range-Unit': 'items' }) });
    if (!r.ok && r.status !== 206) throw new Error(`Đọc ${table} lỗi ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const rows = await r.json(); out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}
async function latestChange(): Promise<string | null> {
  const r = await fetch(`${SB()}/rest/v1/bc_records?select=updated_at&coll=neq.tracks&order=updated_at.desc&limit=1`, { headers: sbHeaders() });
  if (!r.ok) throw new Error(`Đọc bc_records lỗi ${r.status}`);
  return (await r.json())[0]?.updated_at || null;
}

// ---------------- Microsoft ----------------
async function msToken(st: any): Promise<string> {
  const body = new URLSearchParams({ client_id: st.ms_client_id, grant_type: 'refresh_token', refresh_token: st.refresh_token, scope: SCOPE });
  const r = await fetch(`${AUTH}/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = j.error_description || j.error || ('HTTP ' + r.status);
    if (j.error === 'invalid_grant') throw new Error('Quyền OneDrive đã hết hạn hoặc bị thu hồi – hãy đăng nhập lại (mở …?action=login-start). ' + String(msg).slice(0, 120));
    throw new Error('Lấy quyền OneDrive lỗi: ' + String(msg).slice(0, 200));
  }
  if (j.refresh_token) await patchState({ refresh_token: j.refresh_token });   // Microsoft cấp mã mới mỗi lần: lưu lại để không hết hạn
  return j.access_token;
}
async function graphPut(token: string, path: string, bytes: Uint8Array, ctype: string): Promise<void> {
  const base = `${GRAPH}/me/drive/root:/${encPath(path)}:`;
  if (bytes.length <= 3_500_000) {
    const r = await fetch(`${base}/content`, { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': ctype }, body: bytes });
    if (!r.ok) { const e: any = new Error(`Ghi OneDrive lỗi ${r.status} (${path}): ${(await r.text()).slice(0, 200)}`); e.status = r.status; throw e; }
    return;
  }
  const s = await fetch(`${base}/createUploadSession`, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ item: { '@microsoft.graph.conflictBehavior': 'replace' } }) });
  if (!s.ok) { const e: any = new Error(`Tạo phiên tải lên lỗi ${s.status}: ${(await s.text()).slice(0, 200)}`); e.status = s.status; throw e; }
  const up = (await s.json()).uploadUrl, chunk = 327_680 * 10;
  for (let a = 0; a < bytes.length; a += chunk) {
    const b = Math.min(a + chunk, bytes.length), part = bytes.slice(a, b);
    const r = await fetch(up, { method: 'PUT', headers: { 'Content-Range': `bytes ${a}-${b - 1}/${bytes.length}`, 'Content-Length': String(part.length) }, body: part });
    if (!r.ok && r.status !== 202) { const e: any = new Error(`Tải lên OneDrive lỗi ${r.status}: ${(await r.text()).slice(0, 200)}`); e.status = r.status; throw e; }
  }
}

// ---------------- Ghi file .xlsx (OpenXML + ZIP, không cần thư viện) ----------------
const enc = new TextEncoder();
const xmlEsc = (s: string): string => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number): string => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const CRC: number[] = (() => { const t: number[] = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })();
const crc32 = (d: Uint8Array): number => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function deflateRaw(d: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([d]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function zip(files: { name: string; data: Uint8Array }[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [], central: Uint8Array[] = []; let offset = 0;
  const dt = new Date(), dosTime = (dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() >> 1), dosDate = ((dt.getFullYear() - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), comp = await deflateRaw(f.data), crc = crc32(f.data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 8, true); lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, comp.length, true); lh.setUint32(22, f.data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, comp);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 8, true); ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, comp.length, true); ch.setUint32(24, f.data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + comp.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let o = 0;
  for (const p of all) { out.set(p, o); o += p.length; }
  return out;
}
function sheetXml(headers: string[], rows: any[][]): string {
  const widths = headers.map((h, i) => { let w = h.length; for (let r = 0; r < Math.min(rows.length, 200); r++) { const v = rows[r][i]; if (v != null) w = Math.max(w, String(v).length); } return Math.min(Math.max(w + 2, 8), 60); });
  let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
  x += `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`;
  x += '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols><sheetData>';
  x += '<row r="1">' + headers.map((h, i) => `<c r="${colName(i)}1" t="inlineStr" s="1"><is><t>${xmlEsc(h)}</t></is></c>`).join('') + '</row>';
  rows.forEach((row, ri) => {
    x += `<row r="${ri + 2}">`;
    row.forEach((v, ci) => {
      if (v == null || v === '') return;
      const ref = colName(ci) + (ri + 2);
      if (typeof v === 'number' && isFinite(v)) x += `<c r="${ref}"><v>${v}</v></c>`;
      else x += `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(String(v))}</t></is></c>`;
    });
    x += '</row>';
  });
  x += '</sheetData>';
  if (headers.length) x += `<autoFilter ref="A1:${colName(headers.length - 1)}${Math.max(rows.length + 1, 1)}"/>`;
  return x + '</worksheet>';
}
async function buildXlsx(sheets: { name: string; headers: string[]; rows: any[][] }[]): Promise<Uint8Array> {
  const f = (name: string, s: string) => ({ name, data: enc.encode(s) });
  const files = [
    f('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'),
    f('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    f('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'),
    f('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    f('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFDD00"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
    ...sheets.map((s, i) => f(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.headers, s.rows))),
  ];
  return zip(files);
}

// ---------------- Chạy sao lưu ----------------
async function runSync(st: any, force: boolean): Promise<string> {
  const t0 = Date.now(), now = new Date();
  if (!st.refresh_token) return 'Chưa đăng nhập OneDrive – mở …?action=login-start';
  if (st.running_until && new Date(st.running_until) > now && !force) return 'Đang có lượt sao lưu khác chạy';
  const latest = await latestChange();
  const changed = !st.cursor || (latest != null && new Date(latest).getTime() > new Date(st.cursor).getTime());
  if (!force && !changed && !(st.photos_pending > 0)) {
    // Không có gì để chép: vẫn làm mới quyền OneDrive ít nhất 3 ngày/lần (Microsoft thu hồi quyền nếu 90 ngày không dùng)
    if (!st.last_run || now.getTime() - new Date(st.last_run).getTime() > 3 * 86400e3) { await msToken(st); await patchState({ last_run: now.toISOString() }); return 'Không có dữ liệu mới (đã làm mới quyền OneDrive)'; }
    return 'Không có dữ liệu mới';
  }
  await patchState({ running_until: new Date(Date.now() + 170000).toISOString() });
  try {
    const token = await msToken(st);
    const sheets: any[] = []; let nOrders = 0, photoRows: any[] = [];
    for (const d of SHEETS) {
      const rows = await readAll(d.view, `select=*${d.order ? '&order=' + d.order : ''}`, d.cap || 200000);
      if (d.view === 'xl_don_hang') nOrders = rows.length;
      if (d.view === 'xl_anh_giao') photoRows = rows;
      sheets.push({ name: d.name, headers: d.cols.map((c: string) => c.toUpperCase()), rows: rows.map((r: any) => d.cols.map((c: string) => r[c])) });
    }
    const info = [['Cập nhật lúc', vnTime(now) + ' (giờ Việt Nam)'], ['Nguồn', 'Supabase (tự động, qua Edge Function onedrive-sync)'], ['Số đơn', nOrders],
      ['Số khách hàng', sheets.find(s => s.name === 'KHACH_HANG')?.rows.length ?? 0], ['Số ảnh', photoRows.length],
      ['Ghi chú', 'File do hệ thống tự tạo – mở để xem, KHÔNG sửa (lần cập nhật sau sẽ ghi đè). Khối lượng tính theo gram. File chính chứa tối đa 15.000 đơn và 10.000 dòng nhật ký mới nhất; bản đầy đủ theo từng tháng nằm trong thư mục Luu-tru-theo-thang.']];
    sheets.push({ name: 'THONG_TIN', headers: ['MUC', 'GIA_TRI'], rows: info });
    const bytes = await buildXlsx(sheets);
    let savedAs = 'DuLieu_GiaoHang.xlsx';
    try { await graphPut(token, `${ROOT}/DuLieu_GiaoHang.xlsx`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
    catch (e: any) {
      if (e.status === 423 || e.status === 409) { savedAs = 'DuLieu_GiaoHang_MoiNhat.xlsx'; await graphPut(token, `${ROOT}/${savedAs}`, bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
      else throw e;
    }
    // Bản lưu theo tháng: chỉ chứa dữ liệu của tháng này (đơn, chuyến, đối soát, nhật ký, ảnh); danh mục giữ đủ. Tháng nào file tháng đó → lịch sử luôn đầy đủ.
    const month = vnMonth(now);
    const monthSheets = sheets.map((s: any, i: number) => {
      const dc = SHEETS[i]?.dateCol; if (!dc) return s;
      const k = s.headers.indexOf(dc.toUpperCase());
      return { ...s, rows: s.rows.filter((r: any[]) => String(r[k] ?? '').startsWith(month)) };
    });
    await graphPut(token, `${ROOT}/Luu-tru-theo-thang/DuLieu_${month}.xlsx`, await buildXlsx(monthSheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

    // Ảnh: chép tối đa PHOTOS_PER_RUN ảnh mỗi lượt (ảnh đã chép được ghi nhớ trong bc_onedrive_photos)
    const doneRows = await readAll('bc_onedrive_photos', 'select=id', 500000);
    const done = new Set(doneRows.map((r: any) => r.id));
    const pending = photoRows.filter((p: any) => p.ma_anh && !done.has(p.ma_anh));
    let nPh = 0, nMiss = 0;
    for (const p of pending.slice(0, PHOTOS_PER_RUN)) {
      if (Date.now() - t0 > SOFT_DEADLINE_MS) break;
      if (!p.duong_dan_anh) { await markPhoto(p.ma_anh, false); nMiss++; continue; }
      const dl = await fetch(`${SB()}/storage/v1/object/authenticated/bc-photos/${encPath(p.duong_dan_anh)}`, { headers: sbHeaders() });
      if (!dl.ok) { if (dl.status === 404 || dl.status === 400) { await markPhoto(p.ma_anh, false); nMiss++; } continue; }
      const day = p.ngay || 'khac', pth = `${ROOT}/Anh/${String(day).slice(0, 7)}/${day}/${safe(p.ma_don)}_${safe(p.loai_anh)}_${safe(p.ma_anh)}.jpg`;
      await graphPut(token, pth, new Uint8Array(await dl.arrayBuffer()), 'image/jpeg');
      await markPhoto(p.ma_anh, true); nPh++;
    }
    const left = Math.max(0, pending.length - nPh - nMiss);
    const msg = `OK ${vnTime(new Date())}: ${savedAs} (${nOrders} đơn); ảnh mới ${nPh}${nMiss ? `, không có ảnh gốc ${nMiss}` : ''}${left ? `, còn ${left} ảnh chưa chép` : ''}`;
    await patchState({ cursor: latest, last_run: new Date().toISOString(), last_result: msg, photos_pending: left, running_until: null });
    return msg;
  } catch (e: any) {
    const msg = 'LỖI ' + vnTime(new Date()) + ': ' + (e?.message || e);
    await patchState({ last_run: new Date().toISOString(), last_result: String(msg).slice(0, 500), running_until: null }).catch(() => {});
    return msg;
  }
}
async function markPhoto(id: string, ok: boolean): Promise<void> {
  await fetch(`${SB()}/rest/v1/bc_onedrive_photos`, { method: 'POST', headers: sbHeaders({ Prefer: 'resolution=ignore-duplicates,return=minimal' }), body: JSON.stringify([{ id, ok }]) });
}

// ---------------- Đăng nhập OneDrive một lần (device code) ----------------
async function loginStart(st: any, self: string): Promise<string> {
  if (!st.ms_client_id) return 'Chưa có Application (client) ID – chạy lại bc_onedrive_setup(...)';
  const r = await fetch(`${AUTH}/devicecode`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: st.ms_client_id, scope: SCOPE }) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return `Microsoft từ chối: ${j.error_description || j.error || r.status}\nKiểm tra: ứng dụng Azure đã bật “Allow public client flows = Yes” và loại tài khoản có “personal Microsoft accounts”.`;
  await patchState({ device_code: j.device_code });
  return `BƯỚC 1: mở  ${j.verification_uri || 'https://microsoft.com/devicelogin'}\nBƯỚC 2: nhập mã:  ${j.user_code}\nBƯỚC 3: đăng nhập bằng tài khoản OneDrive CÁ NHÂN của bạn, bấm Tiếp tục / Đồng ý (mã có hiệu lực ${Math.round((j.expires_in || 900) / 60)} phút).\nBƯỚC 4: quay lại đây, mở link sau để hoàn tất:\n${self}?action=login-finish&key=${st.sync_key}`;
}
async function loginFinish(st: any): Promise<string> {
  if (!st.device_code) return 'Chưa bắt đầu đăng nhập – mở …?action=login-start trước.';
  const r = await fetch(`${AUTH}/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: st.ms_client_id, device_code: st.device_code }) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'authorization_pending') return 'Microsoft chưa nhận được xác nhận. Hãy hoàn tất BƯỚC 1–3 rồi tải lại trang này.';
    if (j.error === 'expired_token') return 'Mã đã hết hạn – mở …?action=login-start để lấy mã mới.';
    return `Đăng nhập thất bại: ${j.error_description || j.error || r.status}`;
  }
  await patchState({ refresh_token: j.refresh_token, device_code: null, cursor: null, photos_pending: 0 });
  const st2 = await getState();
  return 'ĐÃ KẾT NỐI ONEDRIVE.\n' + await runSync(st2, true) + '\nTừ nay hệ thống tự cập nhật OneDrive mỗi khi Supabase có dữ liệu mới (kiểm tra mỗi phút).';
}

export async function handler(req: Request): Promise<Response> {
  try {
    const u = new URL(req.url), action = u.searchParams.get('action') || 'sync', key = u.searchParams.get('key') || '';
    const st = await getState();
    if (!st || !st.sync_key || key !== st.sync_key) return text('Không được phép (sai khóa hoặc chưa chạy bc_onedrive_setup).', 401);
    const self = `${SB()}/functions/v1/onedrive-sync`;
    if (action === 'login-start') return text(await loginStart(st, self));
    if (action === 'login-finish') return text(await loginFinish(st));
    if (action === 'status') return text(`Lần chạy gần nhất: ${st.last_run ? vnTime(new Date(st.last_run)) : 'chưa có'}\nKết quả: ${st.last_result || '—'}\nẢnh chờ chép: ${st.photos_pending}\nĐã đăng nhập OneDrive: ${st.refresh_token ? 'có' : 'chưa'}`);
    return text(await runSync(st, u.searchParams.get('force') === '1'));
  } catch (e: any) { return text('LỖI: ' + (e?.message || e), 500); }
}
const _D: any = (globalThis as any).Deno;
if (_D && _D.serve) _D.serve(handler);
