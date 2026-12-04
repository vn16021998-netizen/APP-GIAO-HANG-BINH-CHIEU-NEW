# =====================================================================
# Cài đặt máy tính sao lưu về OneDrive CÁ NHÂN cho App giao hàng nhà Bình Chiểu
# Chạy bằng cách bấm đúp CAI-DAT.bat (không cần quyền quản trị Windows).
#   • Hỏi Project URL + Publishable key của Supabase, thư mục OneDrive
#   • Chép script vào %LOCALAPPDATA%\GiaoHangBC-OneDrive
#   • Tạo lịch chạy tự động (Task Scheduler): 12:00, 17:30 mỗi ngày và khi đăng nhập Windows
#   • Chạy thử ngay 1 lần
# =====================================================================
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$TaskName = 'GiaoHangBC - Sao luu OneDrive'
$Dest = Join-Path $env:LOCALAPPDATA 'GiaoHangBC-OneDrive'

function Hoi([string]$q, [string]$def = '') {
  $t = if ($def) { "$q [$def]" } else { $q }
  $a = Read-Host $t
  if (-not $a) { return $def } else { return $a.Trim() }
}
Write-Host ''
Write-Host '=== CÀI ĐẶT SAO LƯU SUPABASE → ONEDRIVE ===' -ForegroundColor Cyan
Write-Host 'Lấy thông tin trong Supabase: Project Settings → Data API (Project URL) và API Keys (Publishable key).'
Write-Host ''

$old = $null
$oldFile = Join-Path $Dest 'cau-hinh.json'
if (Test-Path $oldFile) { $old = [IO.File]::ReadAllText($oldFile, [Text.Encoding]::UTF8) | ConvertFrom-Json; Write-Host 'Đã có cấu hình cũ – bấm Enter để giữ nguyên giá trị trong [ ].' -ForegroundColor Yellow }

$url = ''
while ($url -notmatch '^https://[^/]+') { $url = (Hoi '1) Project URL (vd https://abcd1234.supabase.co)' $(if ($old) { $old.SupabaseUrl } else { '' })).TrimEnd('/') }
$key = ''
while (-not $key) {
  $key = Hoi '2) Publishable key (sb_publishable_...) hoặc anon key (eyJ...)' $(if ($old) { $old.SupabaseKey } else { '' })
  if ($key -like 'sb_secret_*') { Write-Host 'Đây là khóa BÍ MẬT – không dùng. Hãy dán Publishable key.' -ForegroundColor Red; $key = '' }
}

# Thư mục OneDrive CÁ NHÂN (không dùng OneDrive công ty / OneDrive - <tên công ty>)
$od = $env:OneDriveConsumer
if (-not $od -and $env:OneDrive -and ($env:OneDrive -notmatch 'OneDrive - ')) { $od = $env:OneDrive }
$defDir = if ($old) { $old.ThuMuc } elseif ($od) { Join-Path $od 'GiaoHang-BinhChieu' } else { '' }
if (-not $od) { Write-Host 'Chưa thấy OneDrive CÁ NHÂN trên máy này. Hãy đăng nhập OneDrive bằng tài khoản cá nhân, hoặc gõ đường dẫn thư mục trong OneDrive cá nhân (vd C:\Users\Ten\OneDrive\GiaoHang-BinhChieu).' -ForegroundColor Yellow }
$dir = ''
while (-not $dir) { $dir = Hoi '3) Thư mục lưu trong OneDrive cá nhân' $defDir }
if ($dir -match 'OneDrive - ') { Write-Host 'Đường dẫn này là OneDrive CÔNG TY, không phải OneDrive cá nhân. Chạy lại và chọn thư mục trong OneDrive cá nhân.' -ForegroundColor Red; Read-Host 'Bấm Enter để thoát'; exit 1 }
New-Item -ItemType Directory -Force -Path $dir | Out-Null

# Kiểm tra kết nối
Write-Host ''
Write-Host 'Đang kiểm tra kết nối Supabase…'
try {
  $wc = New-Object System.Net.WebClient; $wc.Encoding = [Text.Encoding]::UTF8
  $wc.Headers.Add('apikey', $key); if ($key -like 'eyJ*') { $wc.Headers.Add('Authorization', "Bearer $key") }
  [void]$wc.DownloadString("$url/rest/v1/bc_records?select=id&limit=1")
  Write-Host 'Kết nối OK.' -ForegroundColor Green
} catch {
  Write-Host "Không kết nối được: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'Kiểm tra lại URL, key và đã chạy file supabase-schema.sql. Nếu dự án bị tạm dừng: vào supabase.com bấm Restore project.'
  Read-Host 'Bấm Enter để thoát'; exit 1
}

# Chép script + lưu cấu hình
New-Item -ItemType Directory -Force -Path $Dest | Out-Null
Copy-Item -Force (Join-Path $PSScriptRoot 'dong-bo-onedrive.ps1') (Join-Path $Dest 'dong-bo-onedrive.ps1')
$cfg = [ordered]@{ SupabaseUrl = $url; SupabaseKey = $key; ThuMuc = $dir; CaiLuc = (Get-Date).ToString('dd/MM/yyyy HH:mm') }
[IO.File]::WriteAllText($oldFile, ($cfg | ConvertTo-Json), (New-Object System.Text.UTF8Encoding($false)))

# Lịch chạy tự động
$script = Join-Path $Dest 'dong-bo-onedrive.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$t1 = New-ScheduledTaskTrigger -Daily -At '12:00'
$t2 = New-ScheduledTaskTrigger -Daily -At '17:30'
$t3 = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"; $t3.Delay = 'PT5M'
$set = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew
$pr = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger @($t1, $t2, $t3) -Settings $set -Principal $pr -Description 'Sao lưu dữ liệu + ảnh App giao hàng từ Supabase về OneDrive, đồng thời giữ Supabase không bị tạm dừng.' -Force | Out-Null
Write-Host "Đã tạo lịch chạy tự động: '$TaskName' (12:00, 17:30 hằng ngày và 5 phút sau khi đăng nhập Windows)." -ForegroundColor Green

# Chạy thử ngay
Write-Host ''
Write-Host 'Đang chạy thử lần đầu (có thể vài phút nếu nhiều ảnh)…'
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $script -Hien
Write-Host ''
if ($LASTEXITCODE -eq 0) {
  Write-Host "HOÀN TẤT. Mở thư mục: $dir" -ForegroundColor Green
  Start-Process explorer.exe $dir
} else { Write-Host "Chạy thử bị lỗi – xem file $dir\_he-thong\nhat-ky.txt" -ForegroundColor Red }
Read-Host 'Bấm Enter để đóng'
