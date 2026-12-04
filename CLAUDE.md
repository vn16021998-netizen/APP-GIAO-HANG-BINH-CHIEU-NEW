# CLAUDE.md — App quản lý công việc giao hàng của tài xế nhà Bình Chiểu

Ngôn ngữ làm việc và giao diện: **tiếng Việt**. Người dùng không phải lập trình viên: giải thích ngắn gọn, đưa từng bước làm cụ thể.

## Dự án là gì
PWA (HTML + JS thuần, không build) cho Kho vận NutriNest: điều phối giao việc, tài xế check-in và chụp ảnh, theo dõi hành trình bản đồ, Admin duyệt, đối soát, báo cáo. Chạy trên **GitHub Pages**, dữ liệu lưu **IndexedDB trên máy + Supabase** (bảng `bc_records`, ảnh ở Storage bucket `bc-photos`). **Bản 3.0.0 là bản gọn chỉ GitHub + Supabase: đã gỡ hoàn toàn Google Sheet / Apps Script, công cụ chuyển Google→Supabase và nạp danh mục từ `data/seed.json`.** Máy tính văn phòng sao lưu Supabase → OneDrive. Hướng dẫn người dùng đầy đủ: `HUONG_DAN.md`.

## Cấu trúc
- `index.html`: CSS NutriNest (dán nguyên khối chuẩn, **không sửa**, không thêm màu hex) + bộ nạp script kèm `?v=<phiên bản>`.
- `geo.js` tỉnh/quận và tọa độ ước lượng · `core.js` dữ liệu, đồng bộ, migrate, thuật toán tuyến, Excel · `app.js` khởi động/đăng nhập/khung · `views-ops.js` tổng quan, đơn, giao việc, chuyến · `views-field.js` tài xế, lịch, duyệt, ảnh, đối soát, báo cáo, bản đồ · `views-admin.js` danh mục, Excel, nhật ký, quản trị, cài đặt.
- `sw.js`, `manifest.webmanifest`, `version.json`, `config.js` (URL + Publishable key điền sẵn), `supabase-schema.sql` (bảng, bucket, `bc_heartbeat()`, `bc_stats()`; chạy lại an toàn). Thư mục `DỮ LIỆU/` (Excel gốc của người dùng) nằm ở dự án cũ, không đưa lên GitHub.
- `.github/workflows/supabase-giu-hoat-dong.yml`: cron 2 ngày/lần gọi `rpc/bc_heartbeat` (secrets `SUPABASE_URL`, `SUPABASE_KEY`) + tự bật lại workflow để GitHub không tắt sau 60 ngày.
- `onedrive-sync/`: PowerShell 5.1 (lưu **UTF-8 có BOM**, CRLF) – `cai-dat.ps1` (hỏi URL/key/thư mục, chép vào `%LOCALAPPDATA%\GiaoHangBC-OneDrive`, tạo Task Scheduler 12:00/17:30/khi đăng nhập), `dong-bo-onedrive.ps1` (nhịp + kéo tăng dần bc_records vào `_he-thong\du-lieu.json`, tự ghi .xlsx bằng OpenXML không cần Excel, tải ảnh Storage). Lưu về **OneDrive cá nhân** (`$env:OneDriveConsumer`; từ chối đường dẫn `OneDrive - <công ty>`). Chỉ đọc Supabase. Trong PS dùng `[Dictionary]::new()` chứ không `New-Object` (JavaScriptSerializer lỗi vòng lặp với PSObject).
- Giao diện theo skill `background-soan-app`: bộ phận Kho vận (`data-dept="kho"`), nút `nn-btn-*`, trạng thái luôn có icon + chữ, ô nhập `nn-field`. Viết giao diện mới bằng các helper trong `app.js` (`btn`, `fld`, `fsel`, `tbl`, `kpi`, `alertBox`).

## Quy ước dữ liệu và nghiệp vụ (đã chốt với người dùng)
- Số: dấu chấm ngăn nghìn, phẩy thập phân → luôn dùng `num()`.
- **Khối lượng hiển thị gram** (từ 2.2.0): bản ghi vẫn lưu `weightKg` (kg, 3 số lẻ) để không đổi cấu trúc dữ liệu; hiển thị bằng `gTxt(kg)` / `gNum(kg)`, `gOf(o)`; Excel xuất cột `KHOI_LUONG_G` (qua `XL_GET`). Form đơn nhập gram (`weightG`). Nhập đơn: cột KG (kg như file xuất kho) hoặc cột GRAM. **Tải trọng xe giữ kg** (`capacityKg`, `kgTxt`, so tải chuyến/xe hiển thị kg) – người dùng đã chọn. Người gõ số: `parseVN`; tọa độ: `parseGeo` (dấu chấm là thập phân); số đọc từ Excel: `xlNum`.
- Đơn: mã duy nhất = **MÃ ĐƠN HÀNG XUẤT**; có `orderDate` (ngày tạo), `dueDate` (hạn giao), `date` (ngày giao kế hoạch), `cartons`, `weightKg`. **Hạn giao = ngày đặt + hạn mức giao hàng của khách (đơn vị: ngày; mặc định 3).** Đã **bỏ thu hộ và hàng hóa**.
- **Giai đoạn 1**: TP.HCM, Bình Dương, Đồng Nai, Long An, Tây Ninh (= 3 tỉnh/thành mới `PHASE1` trong geo.js); nhập Excel cảnh báo đơn ngoài khu vực.
- **Địa giới mới từ 01/7/2025** (từ bản 2.1.0, schema 3): `guessGeo()` trả về `province` = tỉnh MỚI, `district` = quận/huyện CŨ (làm khu vực để gom đơn), `ward` = phường/xã mới, `addressNew`. `address` luôn giữ nguyên địa chỉ gốc (dùng cho Google Maps); hiển thị bằng `addrShow()`. Gán vào bản ghi bằng `applyGeo()` (giữ tọa độ GPS/nhập tay). Bảng phường: `WARDS_2025` trong geo.js (đủ TP.HCM cũ + Bình Dương cũ, ~50 đơn vị Đồng Nai cũ; Tây Ninh chỉ ghép tên xã mới → huyện cũ, chưa có bảng phường cũ của Long An/Tây Ninh).
- Mã địa chỉ: khách có `addrCode` (mặc định) + `addresses[{code,address}]`; đơn có `addrCode`. File mẫu nhập đơn = 11 cột file của người dùng + MÃ KH, MÃ ĐỊA CHỈ, HẠN GIAO (`TPL_HEAD`).
- Tổng quan **không** hiện cảnh báo PIN mặc định và “Hoạt động mới nhất” (người dùng yêu cầu). Admin/Điều phối xóa hàng loạt đơn Chờ phân công (`canDelOrder`).
- **Đã bỏ “tuyến giao”**: chia việc gom theo quận/huyện rồi tỉnh (`clusterKey`). Collection `routes` và trường `route` cũ vẫn nằm trong dữ liệu nhưng không dùng.
- Khung giờ nhận hàng chỉ trong giờ hành chính, chọn theo từng đơn, không cố định theo khách.
- Admin là người xác nhận cuối cùng. Đối soát = chốt kết quả giao theo tài xế/ngày.
- Lưu trữ: “chỉ giữ 3 tháng” chỉ gỡ dữ liệu cũ khỏi các máy; **Supabase và OneDrive giữ nguyên**.
- Danh sách khách hàng là dữ liệu nhạy cảm: `.gitignore` loại `DỮ LIỆU/` vì repo GitHub Pages miễn phí là công khai. Danh mục chỉ nạp bằng Excel In/Out.
- GPS tài xế chỉ ghi khi app mở và chuyến đang chạy; gửi theo chu kỳ.
- Supabase: khóa **Publishable** (`sb_publishable_…`, không phải JWT → chỉ gửi header `apikey`; chỉ gửi `Authorization: Bearer` khi khóa là JWT `eyJ…`). App chặn secret/service_role key. `Cloud.provider()` luôn trả `supabase` (giữ hàm cho tương thích). Ảnh: `SupaAPI.push` tải ảnh lên Storage `<yyyy-mm>/<id>.jpg`, bản ghi `photos` chỉ giữ `path`. Chống tạm dừng 7 ngày: GitHub Actions + máy OneDrive + mỗi máy 1 nhịp/ngày (`Cloud.beat`).
- `config.js`: `window.BC_CONFIG = {url, key}`. Nếu điền, máy MỚI TINH tự nối Supabase (`presetCfg()` trong `loadAll`), máy chỉ có ADMIN mặc định và không có đơn/khách cũng tự nối (`applyPresetCloud()` ở `boot`); máy đã có dữ liệu thật thì KHÔNG tự nối. Supabase trống thì `boot` tạo ADMIN/1234 và đẩy lên. **Nhân sự mới chỉ nhập mã NV + PIN, không có bước dán “Mã kết nối” (đã gỡ ở 3.0.1).** Rủi ro: key nằm trong repo công khai → ai cũng đọc/ghi được dữ liệu; người dùng đã được cảnh báo và chọn điền sẵn. `isSecretKey()` chặn secret/service_role. Màn hình đăng nhập báo “Chưa cấu hình kết nối Supabase” khi `config.js` trống; `ACT.login` tự tạo ADMIN nếu máy chưa có người dùng nào và chưa nối đám mây.

## Phát hành phiên bản mới (không mất dữ liệu)
1. Đổi `APP_VERSION` trong `core.js` **và** `version.json` (cùng số). Đổi tên cache trong `sw.js`.
2. Đổi cấu trúc dữ liệu thì tăng `SCHEMA_VERSION` và thêm bước vào `migrate()` (core.js); không bao giờ xóa dữ liệu người dùng.
3. Người dùng tải file đè lên GitHub (nhớ giữ `config.js` có URL + key thật), chờ Actions xanh; điện thoại bấm “Cập nhật ngay”. Nếu `supabase-schema.sql` đổi: chạy lại trong SQL Editor.
4. Cập nhật `HUONG_DAN.md` và ghi chú trong `version.json`.

## Chạy và kiểm thử cục bộ
- Máy chủ xem trước: cấu hình `giaohang` trong `.claude/launch.json` (python http.server, cổng 5178). Đăng nhập lần đầu: `ADMIN` / `1234`.
- Đã kiểm thử trên trình duyệt: nhập Excel, chia việc nhiều ngày, luồng tài xế, bản đồ, nâng cấp từ dữ liệu bản 1.x; đồng bộ thử với **Supabase giả lập** (Python, PostgREST + Storage tối thiểu): đẩy/kéo, ảnh lên Storage và tải lại, `config.js` tự nối, script OneDrive (Excel thật mở được file), đoạn lệnh GitHub Actions. Đã thử 2 lệnh đọc (bảng `bc_records`, `bc_heartbeat`) vào Supabase thật của người dùng. Chưa thử trọn luồng trên Supabase thật, GitHub Actions thật, OneDrive thật, điện thoại thật.
- Khi sửa file bằng Python/heredoc trong bash, tránh dấu nháy đơn lồng nhau; ưu tiên ghi script vào file rồi chạy. Luôn `node --check` từng file `.js` sau khi sửa.

## Việc hay gặp lỗi
- Lỗi “bấm Cập nhật không được” do bộ nhớ đệm của GitHub Pages (~10 phút): đã xử lý bằng bộ nạp `?v=` + `cache: 'no-cache'` trong `sw.js` (từ 2.0.2).
- Đơn ở xa kho hơn `maxDayKm` (mặc định 250 km) không tự xếp vào chuyến.
- Tọa độ khách là ước lượng theo quận/tỉnh cho tới khi tài xế check-in có GPS (`learnGeo`) hoặc nhập tay.
