# =====================================================================
# Sao lưu dữ liệu Supabase về OneDrive — App giao hàng nhà Bình Chiểu (bản 2.2.0)
# Chạy tự động bằng Task Scheduler (do cai-dat.ps1 tạo). Mỗi lần chạy:
#   1. Gửi "nhịp" giữ Supabase hoạt động (chống tự tạm dừng sau 7 ngày)
#   2. Tải phần dữ liệu mới / thay đổi từ Supabase (lưu bản đầy đủ ở _he-thong\du-lieu.json)
#   3. Ghi file Excel  <OneDrive>\GiaoHang-BinhChieu\DuLieu_GiaoHang.xlsx  (+ bản lưu mỗi tháng)
#   4. Tải ảnh giao hàng mới về  <OneDrive>\GiaoHang-BinhChieu\Anh\<tháng>\<ngày>\
# OneDrive tự đưa các file này lên đám mây. Script CHỈ ĐỌC Supabase, không xóa gì trên Supabase.
# =====================================================================
param([switch]$Hien)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.Web.Extensions
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$Here = $PSScriptRoot
$cfgFile = Join-Path $Here 'cau-hinh.json'
if (-not (Test-Path $cfgFile)) { throw "Chưa có file cau-hinh.json – hãy chạy CAI-DAT.bat trước" }
$cfg = [IO.File]::ReadAllText($cfgFile, [Text.Encoding]::UTF8) | ConvertFrom-Json
$Url = ([string]$cfg.SupabaseUrl).Trim().TrimEnd('/')
$Key = ([string]$cfg.SupabaseKey).Trim()
$Out = [string]$cfg.ThuMuc
$Bucket = 'bc-photos'

$Sys = Join-Path $Out '_he-thong'
New-Item -ItemType Directory -Force -Path $Sys | Out-Null
$LogFile = Join-Path $Sys 'nhat-ky.txt'
function Ghi([string]$m) {
  $line = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $m
  [IO.File]::AppendAllText($LogFile, $line + "`r`n", [Text.Encoding]::UTF8)
  if ($Hien) { Write-Host $line }
}
# Nhật ký chỉ giữ ~2000 dòng gần nhất
if ((Test-Path $LogFile) -and ((Get-Item $LogFile).Length -gt 400KB)) {
  $keep = [IO.File]::ReadAllLines($LogFile, [Text.Encoding]::UTF8) | Select-Object -Last 2000
  [IO.File]::WriteAllLines($LogFile, $keep, [Text.Encoding]::UTF8)
}

$JS = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$JS.MaxJsonLength = [int]::MaxValue
$JS.RecursionLimit = 1000

function New-Client {
  $wc = New-Object System.Net.WebClient
  $wc.Encoding = [Text.Encoding]::UTF8
  $wc.Headers.Add('apikey', $Key)
  if ($Key -like 'eyJ*') { $wc.Headers.Add('Authorization', "Bearer $Key") }
  return $wc
}
function Get-HttpCode($err) { try { return [int]$err.Exception.InnerException.Response.StatusCode } catch { try { return [int]$err.Exception.Response.StatusCode } catch { return 0 } } }

# Chờ có mạng (vd. vừa đăng nhập Windows / vừa bật máy, Wi-Fi chưa kịp kết nối) – tối đa ~3 phút
function Wait-Net {
  $h = ([Uri]$Url).Host
  for ($n = 1; $n -le 18; $n++) {
    try { [void][System.Net.Dns]::GetHostEntry($h); if ($n -gt 1) { Ghi "Đã có mạng sau $($n - 1) lần chờ" }; return }
    catch { if ($n -eq 1) { Ghi 'Chưa có mạng – đợi kết nối…' }; Start-Sleep -Seconds 10 }
  }
}
Wait-Net

# ---------- Giá trị ô Excel ----------
function V($d, [string]$k) { if ($d -ne $null -and $d.ContainsKey($k)) { return $d[$k] } else { return $null } }
$IsoRe = '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}'
function Cell($v) {
  if ($v -eq $null) { return '' }
  if ($v -is [bool]) { if ($v) { return 'Có' } else { return 'Không' } }
  if ($v -is [string]) {
    if ($v -match $IsoRe) { try { return ([DateTimeOffset]::Parse($v)).ToLocalTime().ToString('dd/MM/yyyy HH:mm:ss') } catch { return $v } }
    return $v
  }
  if ($v -is [System.Collections.IDictionary] -or ($v -is [System.Collections.IEnumerable] -and -not ($v -is [string]))) { return $JS.Serialize($v) }
  return $v
}
function Gram($kg) { if ($kg -eq $null -or "$kg" -eq '') { return '' }; return [math]::Round([double]$kg * 1000) }
$OST = @{ cho_phan_cong = 'Chờ phân công'; da_phan_cong = 'Đã phân công'; da_nhan = 'Tài xế đã nhận'; dang_giao = 'Đang giao'; da_den = 'Đã đến điểm'; giao_thanh_cong = 'Giao TC – chờ Admin duyệt'; giao_that_bai = 'Không giao được'; hoan_tat = 'Hoàn tất (Admin đã duyệt)' }
$TST = @{ moi = 'Mới tạo'; da_nhan = 'Tài xế đã nhận'; dang_len_hang = 'Đang lên hàng'; dang_di_chuyen = 'Đang di chuyển'; hoan_thanh = 'Đã về kho'; huy = 'Đã hủy' }
$ROLES = @{ admin = 'Quản trị (Admin)'; dieuphoi = 'Điều phối'; taixe = 'Tài xế'; ketoan = 'Kế toán / Đối soát' }

# ---------- Ghi file .xlsx (không cần cài Excel) ----------
function Esc-Xml([string]$s) {
  $s = [regex]::Replace($s, '[\x00-\x08\x0B\x0C\x0E-\x1F]', '')
  return $s.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;')
}
function Col-Name([int]$i) { $n = ''; $i++; while ($i -gt 0) { $m = ($i - 1) % 26; $n = [char](65 + $m) + $n; $i = [math]::Floor(($i - $m) / 26) }; return $n }
function Sheet-Xml($headers, $rows) {
  $sb = New-Object System.Text.StringBuilder
  $nc = $headers.Count; $last = Col-Name ($nc - 1)
  [void]$sb.Append('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">')
  [void]$sb.Append('<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>')
  for ($c = 0; $c -lt $nc; $c++) { $w = [math]::Min(45, [math]::Max(10, ([string]$headers[$c]).Length + 3)); [void]$sb.Append("<col min=`"$($c+1)`" max=`"$($c+1)`" width=`"$w`" customWidth=`"1`"/>") }
  [void]$sb.Append('</cols><sheetData>')
  $all = @(, $headers) + $rows
  for ($r = 0; $r -lt $all.Count; $r++) {
    $row = $all[$r]; [void]$sb.Append("<row r=`"$($r+1)`">")
    for ($c = 0; $c -lt $nc; $c++) {
      $v = $row[$c]; if ($v -eq $null -or "$v" -eq '') { continue }
      $ref = (Col-Name $c) + ($r + 1); $st = ''; if ($r -eq 0) { $st = ' s="1"' }
      if ($r -gt 0 -and ($v -is [int] -or $v -is [long] -or $v -is [double] -or $v -is [decimal])) {
        [void]$sb.Append("<c r=`"$ref`"><v>$(([double]$v).ToString([Globalization.CultureInfo]::InvariantCulture))</v></c>")
      } else {
        [void]$sb.Append("<c r=`"$ref`" t=`"inlineStr`"$st><is><t xml:space=`"preserve`">$(Esc-Xml ([string]$v))</t></is></c>")
      }
    }
    [void]$sb.Append('</row>')
  }
  [void]$sb.Append("</sheetData><autoFilter ref=`"A1:$last$([math]::Max(1, $all.Count))`"/></worksheet>")
  return $sb.ToString()
}
function Write-Xlsx([string]$path, $sheets) {
  if (Test-Path $path) { Remove-Item $path -Force }
  $utf8 = New-Object System.Text.UTF8Encoding($false)
  $zip = [System.IO.Compression.ZipFile]::Open($path, 'Create')
  try {
    $put = { param($name, $text) $e = $zip.CreateEntry($name); $w = New-Object System.IO.StreamWriter($e.Open(), $utf8); $w.Write($text); $w.Close() }
    $ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    $wbSheets = ''; $wbRels = ''
    for ($i = 0; $i -lt $sheets.Count; $i++) {
      $n = $i + 1
      $ct += "<Override PartName=`"/xl/worksheets/sheet$n.xml`" ContentType=`"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml`"/>"
      $wbSheets += "<sheet name=`"$(Esc-Xml $sheets[$i].Name)`" sheetId=`"$n`" r:id=`"rId$n`"/>"
      $wbRels += "<Relationship Id=`"rId$n`" Type=`"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet`" Target=`"worksheets/sheet$n.xml`"/>"
      & $put "xl/worksheets/sheet$n.xml" (Sheet-Xml $sheets[$i].Headers $sheets[$i].Rows)
    }
    $ns = $sheets.Count + 1
    & $put '[Content_Types].xml' ($ct + '</Types>')
    & $put '_rels/.rels' '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    & $put 'xl/workbook.xml' "<?xml version=`"1.0`" encoding=`"UTF-8`" standalone=`"yes`"?><workbook xmlns=`"http://schemas.openxmlformats.org/spreadsheetml/2006/main`" xmlns:r=`"http://schemas.openxmlformats.org/officeDocument/2006/relationships`"><sheets>$wbSheets</sheets></workbook>"
    & $put 'xl/_rels/workbook.xml.rels' "<?xml version=`"1.0`" encoding=`"UTF-8`" standalone=`"yes`"?><Relationships xmlns=`"http://schemas.openxmlformats.org/package/2006/relationships`">$wbRels<Relationship Id=`"rId$ns`" Type=`"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles`" Target=`"styles.xml`"/></Relationships>"
    & $put 'xl/styles.xml' '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>'
  } finally { $zip.Dispose() }
}

# Định nghĩa cột (giống Excel In/Out trong app)
$DEF = [ordered]@{
  DON_HANG = @{ coll = 'orders'; cols = @(
    @('code','MA_DON'), @('refNo','SO_DON_XUAT'), @('orderDate','NGAY_TAO_DON'), @('dueDate','HAN_GIAO'), @('date','NGAY_GIAO'), @('shipDate','NGAY_XUAT_HANG'),
    @('customerCode','MA_KH'), @('customerName','TEN_KH'), @('phone','SDT'), @('addrCode','MA_DIA_CHI'), @('address','DIA_CHI'), @('addressNew','DIA_CHI_MOI'), @('ward','PHUONG_XA_MOI'),
    @('province','TINH'), @('district','QUAN_HUYEN'), @('timeWindow','KHUNG_GIO'), @('cartons','SO_THUNG'), @('=gram','KHOI_LUONG_G'), @('noEarly','KHONG_GIAO_SOM'), @('=ost','TRANG_THAI'),
    @('driverId','MA_TAI_XE'), @('tripCode','MA_CHUYEN'), @('seq','THU_TU'), @('eta','GIO_DU_KIEN'), @('tArrive','GIO_DEN_DIEM'), @('tDelivered','GIO_GIAO_TC'), @('tFailed','GIO_THAT_BAI'),
    @('failReason','LY_DO_THAT_BAI'), @('receiver','NGUOI_NHAN'), @('note','GHI_CHU'), @('adminConfirmBy','ADMIN_DUYET'), @('adminConfirmAt','GIO_DUYET'), @('=nphoto','SO_ANH'), @('lat','VI_DO'), @('lng','KINH_DO')) }
  CHUYEN_GIAO = @{ coll = 'trips'; cols = @(
    @('code','MA_CHUYEN'), @('date','NGAY_XUAT_PHAT'), @('driverId','MA_TAI_XE'), @('vehicle','BIEN_SO_XE'), @('=tst','TRANG_THAI'), @('plannedStart','GIO_XUAT_PHAT_DK'), @('planEnd','GIO_VE_DK'),
    @('planMin','TONG_PHUT_DK'), @('planKm','TONG_KM_DK'), @('tAccept','GIO_NHAN_CHUYEN'), @('tLoadStart','GIO_BAT_DAU_LEN_HANG'), @('tDepart','GIO_BAT_DAU_DI_CHUYEN'), @('tReturn','GIO_VE_KHO')) }
  KHACH_HANG = @{ coll = 'customers'; cols = @(
    @('code','MA_KH'), @('name','TEN_KH'), @('channel','KENH'), @('chain','CHUOI'), @('phone','SDT'), @('addrCode','MA_DIA_CHI'), @('address','DIA_CHI'), @('addressNew','DIA_CHI_MOI'), @('ward','PHUONG_XA_MOI'),
    @('province','TINH'), @('district','QUAN_HUYEN'), @('area','KHU_VUC'), @('region','VUNG_MIEN'), @('slaDays','HAN_MUC_NGAY'), @('serviceMin','PHUT_GIAO_TAI_DIEM'), @('lat','VI_DO'), @('lng','KINH_DO'), @('geoSrc','NGUON_TOA_DO'), @('note','GHI_CHU')) }
  XE = @{ coll = 'vehicles'; cols = @(@('plate','BIEN_SO'), @('type','LOAI_XE'), @('capacityKg','TAI_TRONG_KG')) }
  NHAN_SU = @{ coll = 'users'; cols = @(@('id','MA_NV'), @('name','HO_TEN'), @('=role','VAI_TRO'), @('plant','NHA_MAY'), @('dept','BO_PHAN'), @('phone','SDT'), @('vehicle','XE_MAC_DINH'), @('active','HOAT_DONG')) }
  DOI_SOAT = @{ coll = 'settlements'; cols = @(@('date','NGAY'), @('driverId','MA_TAI_XE'), @('orders','SO_DON'), @('ok','GIAO_TC'), @('fail','KHONG_GIAO'), @('cartons','SO_THUNG_GIAO'), @('=gramkg','KHOI_LUONG_G_GIAO'), @('onTimePct','DUNG_HAN_PCT'), @('by','NGUOI_XAC_NHAN'), @('at','GIO_XAC_NHAN'), @('note','GHI_CHU')) }
  NHAT_KY = @{ coll = 'logs'; cols = @(@('t','THOI_GIAN'), @('userId','MA_NV'), @('userName','HO_TEN'), @('role','VAI_TRO'), @('action','THAO_TAC'), @('entity','DOI_TUONG'), @('detail','CHI_TIET')) }
}
function Field($d, [string]$k) {
  switch ($k) {
    '=gram'   { return Gram (V $d 'weightKg') }
    '=gramkg' { return Gram (V $d 'kg') }
    '=ost'    { $s = V $d 'status'; if ($OST.ContainsKey([string]$s)) { return $OST[[string]$s] } else { return $s } }
    '=tst'    { $s = V $d 'status'; if ($TST.ContainsKey([string]$s)) { return $TST[[string]$s] } else { return $s } }
    '=role'   { $s = V $d 'role'; if ($ROLES.ContainsKey([string]$s)) { return $ROLES[[string]$s] } else { return $s } }
    '=nphoto' { $p = V $d 'photos'; if ($p -eq $null) { return 0 } else { return @($p).Count } }
    default   { return Cell (V $d $k) }
  }
}
function Safe-Name([string]$s) { if (-not $s) { return 'khac' }; return ([regex]::Replace($s, '[\\/:*?"<>|\s]+', '-')).Trim('-') }

try {
  Ghi '--- Bắt đầu ---'
  # 1. Nhịp giữ hoạt động
  try {
    $wc = New-Client; $wc.Headers.Add('Content-Type', 'application/json')
    [void]$wc.UploadString("$Url/rest/v1/rpc/bc_heartbeat", 'POST', '{"src":"onedrive"}')
    Ghi 'Đã gửi nhịp giữ Supabase hoạt động'
  } catch {
    $code = Get-HttpCode $_
    if ($code -eq 404) { Ghi 'CẢNH BÁO: chưa có hàm bc_heartbeat – hãy chạy lại supabase-schema.sql bản 2.2.0' }
    else { Ghi "CẢNH BÁO: gửi nhịp lỗi ($code) $($_.Exception.Message) – nếu dự án bị tạm dừng: vào supabase.com bấm Restore project" }
  }

  # 2. Tải phần dữ liệu thay đổi
  $cacheFile = Join-Path $Sys 'du-lieu.json'
  $cache = $null
  if (Test-Path $cacheFile) { try { $cache = $JS.DeserializeObject([IO.File]::ReadAllText($cacheFile, [Text.Encoding]::UTF8)) } catch { Ghi 'Bộ nhớ đệm hỏng – tải lại toàn bộ'; $cache = $null } }
  if ($cache -eq $null) { $cache = @{ cursor = '1970-01-01T00:00:00Z'; rows = @{} } }
  $rows = [System.Collections.Generic.Dictionary[string,object]]::new()   # ::new (không dùng New-Object) để JSON không bị lỗi vòng lặp
  foreach ($k in $cache['rows'].Keys) { $rows[$k] = $cache['rows'][$k] }
  $cursor = [string]$cache['cursor']; $nNew = 0
  do {
    $wc = New-Client
    $q = "$Url/rest/v1/bc_records?select=coll,id,data,deleted,updated_at&updated_at=gt.$([uri]::EscapeDataString($cursor))&order=updated_at.asc&limit=500"
    $page = $JS.DeserializeObject($wc.DownloadString($q))
    foreach ($r in $page) { $rows["$($r['coll'])|$($r['id'])"] = $r; $cursor = [string]$r['updated_at']; $nNew++ }
  } while (@($page).Count -eq 500)
  $tmp = "$cacheFile.tmp"
  $save = [System.Collections.Generic.Dictionary[string,object]]::new()
  $save.Add('cursor', $cursor); $save.Add('rows', $rows); $save.Add('savedAt', (Get-Date).ToString('o'))
  [IO.File]::WriteAllText($tmp, $JS.Serialize($save), [System.Text.UTF8Encoding]::new($false))
  Move-Item -Force $tmp $cacheFile
  Ghi "Đã tải $nNew bản ghi mới / thay đổi (tổng $($rows.Count))"

  # Gom theo bảng (bỏ bản ghi đã xóa)
  $by = @{}
  foreach ($r in $rows.Values) { if ($r['deleted']) { continue }; $c = [string]$r['coll']; if (-not $by.ContainsKey($c)) { $by[$c] = New-Object System.Collections.ArrayList }; [void]$by[$c].Add($r['data']) }
  function Recs([string]$c) { if ($by.ContainsKey($c)) { return ,$by[$c] } else { return ,(New-Object System.Collections.ArrayList) } }

  # 3. Tải ảnh mới
  $photoDir = Join-Path $Out 'Anh'; $nPh = 0; $nErr = 0; $phRows = New-Object System.Collections.ArrayList
  foreach ($p in (Recs 'photos')) {
    $id = [string](V $p 'id'); $date = [string](V $p 'date'); $path = [string](V $p 'path'); $kind = [string](V $p 'kind')
    $mon = 'khac'; if ($date -match '^\d{4}-\d{2}') { $mon = $date.Substring(0, 7) }
    $dir = Join-Path $photoDir (Join-Path $mon (Safe-Name $date))
    $file = Join-Path $dir ("{0}_{1}_{2}.jpg" -f (Safe-Name ([string](V $p 'order'))), (Safe-Name $kind), (Safe-Name $id))
    $rel = $file.Substring($Out.Length).TrimStart('\')
    [void]$phRows.Add(@((V $p 'order'), $date, $kind, $id, (Cell (V $p '_u')), $rel))
    if (Test-Path $file) { continue }
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    try {
      $legacy = [string](V $p 'data')
      if ($legacy -like 'data:*') { [IO.File]::WriteAllBytes($file, [Convert]::FromBase64String($legacy.Substring($legacy.IndexOf(',') + 1))) }
      elseif ($path) { $wc = New-Client; $wc.DownloadFile("$Url/storage/v1/object/authenticated/$Bucket/$path", "$file.tmp"); Move-Item -Force "$file.tmp" $file }
      else { continue }
      $nPh++
    } catch { $nErr++; if (Test-Path "$file.tmp") { Remove-Item -Force "$file.tmp" }; if ($nErr -le 3) { Ghi "Không tải được ảnh $id ($path): $($_.Exception.Message)" } }
  }
  Ghi "Ảnh: tải mới $nPh$(if ($nErr) { ", lỗi $nErr" })"

  # 4. File Excel
  $sheets = New-Object System.Collections.ArrayList
  foreach ($name in $DEF.Keys) {
    $d = $DEF[$name]; $list = Recs $d.coll
    if ($d.coll -eq 'orders' -or $d.coll -eq 'trips' -or $d.coll -eq 'settlements') { $list = @($list | Sort-Object -Property @{ Expression = { [string](V $_ 'date') }; Descending = $true }) }
    if ($d.coll -eq 'logs') { $list = @($list | Sort-Object -Property @{ Expression = { [string](V $_ 't') }; Descending = $true } | Select-Object -First 20000) }
    $data = New-Object System.Collections.ArrayList
    foreach ($rec in $list) { $line = New-Object object[] $d.cols.Count; for ($i = 0; $i -lt $d.cols.Count; $i++) { $line[$i] = Field $rec $d.cols[$i][0] }; [void]$data.Add($line) }
    [void]$sheets.Add(@{ Name = $name; Headers = @($d.cols | ForEach-Object { $_[1] }); Rows = $data.ToArray() })
    if ($name -eq 'KHACH_HANG') {
      $ad = New-Object System.Collections.ArrayList
      foreach ($c in $list) { foreach ($a in @(V $c 'addresses')) { if ($a -ne $null) { [void]$ad.Add(@((V $a 'code'), (V $c 'code'), (V $c 'name'), (V $a 'address'))) } } }
      [void]$sheets.Add(@{ Name = 'DIA_CHI_GIAO'; Headers = @('MA_DIA_CHI', 'MA_KH', 'TEN_KH', 'DIA_CHI_GIAO_HANG'); Rows = $ad.ToArray() })
    }
  }
  [void]$sheets.Add(@{ Name = 'ANH'; Headers = @('MA_DON', 'NGAY', 'LOAI', 'MA_ANH', 'THOI_GIAN', 'FILE_TRONG_ONEDRIVE'); Rows = @($phRows | Sort-Object -Property @{ Expression = { [string]$_[1] }; Descending = $true }) })
  $nOrd = (Recs 'orders').Count
  [void]$sheets.Add(@{ Name = 'THONG_TIN'; Headers = @('MUC', 'GIA_TRI'); Rows = @(
    @('Cập nhật lúc', (Get-Date).ToString('dd/MM/yyyy HH:mm:ss')), @('Nguồn', $Url), @('Số đơn', $nOrd), @('Số khách hàng', (Recs 'customers').Count), @('Số ảnh', $phRows.Count),
    @('Ghi chú', 'File do máy tính sao lưu tự tạo – mở để xem, KHÔNG sửa (lần chạy sau sẽ ghi đè). Khối lượng tính theo gram.')) })

  $xl = Join-Path $Out 'DuLieu_GiaoHang.xlsx'; $tmpX = Join-Path $Sys 'DuLieu_GiaoHang.tmp.xlsx'
  Write-Xlsx $tmpX $sheets
  $saved = $xl
  try { Copy-Item -Force $tmpX $xl } catch {
    $saved = Join-Path $Out ("DuLieu_GiaoHang_{0:yyyyMMdd_HHmm}.xlsx" -f (Get-Date)); Copy-Item -Force $tmpX $saved
    Ghi "File chính đang được mở nên lưu tạm thành $(Split-Path $saved -Leaf)"
  }
  $arch = Join-Path $Out 'Luu-tru-theo-thang'; New-Item -ItemType Directory -Force -Path $arch | Out-Null
  Copy-Item -Force $tmpX (Join-Path $arch ("DuLieu_{0:yyyy-MM}.xlsx" -f (Get-Date)))
  Remove-Item -Force $tmpX
  Ghi "Đã ghi $(Split-Path $saved -Leaf): $nOrd đơn, $($phRows.Count) ảnh"
  [IO.File]::WriteAllText((Join-Path $Sys 'lan-chay-cuoi.txt'), ('{0:dd/MM/yyyy HH:mm:ss} – OK' -f (Get-Date)), [Text.Encoding]::UTF8)
  Ghi '--- Xong ---'
  exit 0
} catch {
  $code = Get-HttpCode $_
  $msg = $_.Exception.Message
  if ($code -eq 401 -or $code -eq 403) { $msg = "Khóa Supabase không đúng hoặc chưa cấp quyền ($code)" }
  elseif ($code -eq 404) { $msg = "Không thấy bảng bc_records – kiểm tra Project URL và đã chạy supabase-schema.sql ($code)" }
  Ghi "LỖI: $msg"
  [IO.File]::WriteAllText((Join-Path $Sys 'lan-chay-cuoi.txt'), ('{0:dd/MM/yyyy HH:mm:ss} – LỖI: {1}' -f (Get-Date), $msg), [Text.Encoding]::UTF8)
  exit 1
}
