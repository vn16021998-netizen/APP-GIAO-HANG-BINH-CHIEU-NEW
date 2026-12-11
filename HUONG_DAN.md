# App quản lý công việc giao hàng của tài xế nhà Bình Chiểu

Phiên bản **3.4.0** · Kho vận NutriNest · Ứng dụng web cài được lên điện thoại (PWA).

**Chạy hoàn toàn trên GitHub Pages + Supabase** (không dùng Google Sheet / Apps Script nữa). Dữ liệu và ảnh nằm trên **Supabase**; một máy tính văn phòng tự sao lưu về **OneDrive** mỗi ngày. Khối lượng hàng hiển thị theo **gram**; tải trọng xe tính **kg**.

**Giai đoạn 1** giao hàng trong khu vực TP.HCM, Bình Dương, Đồng Nai, Long An, Tây Ninh (theo địa giới mới: **TP. Hồ Chí Minh**, **Đồng Nai**, **Tây Ninh**). Khi nhập Excel, đơn ngoài khu vực này được cảnh báo riêng.
Điều phối giao việc → tài xế nhận việc, check-in, chụp ảnh → Admin xác nhận cuối → đối soát → báo cáo, kèm theo dõi hành trình trên bản đồ.

## 1. Các file trong thư mục

| File | Vai trò |
|---|---|
| `index.html` | Khung trang, giao diện NutriNest (bộ phận Kho vận), khai báo PWA |
| `config.js` | **Điền sẵn Project URL + Publishable key của Supabase** để máy mới chỉ cần đăng nhập |
| `geo.js` | Tỉnh/thành, quận/huyện cũ, bảng phường/xã mới (từ 01/7/2025), quy đổi địa chỉ, tọa độ ước lượng |
| `core.js` | Lưu trữ, đồng bộ Supabase, thuật toán tuyến, chuẩn Excel |
| `app.js`, `views-ops.js`, `views-field.js`, `views-admin.js` | Các màn hình |
| `sw.js`, `manifest.webmanifest`, `icons/` | Cài lên màn hình chính (icon thường + icon maskable cho Android), chạy toàn màn hình, mở được khi mất mạng |
| `version.json` | Số phiên bản mới nhất, để app báo “Có phiên bản mới” |
| `HUONG_DAN_TAI_LEN.md` | **Mỗi file tải vào thư mục nào trên GitHub, bản nào cần tải file nào, khi nào chạy SQL trên Supabase** |
| `supabase-schema.sql` | Cài Supabase: bảng dữ liệu, kho ảnh, nhịp giữ hoạt động, xem dung lượng, các bảng xem như Excel (`xl_…`) |
| `.github/workflows/supabase-giu-hoat-dong.yml` | GitHub tự “đánh thức” Supabase 2 ngày/lần (chống tự tạm dừng sau 7 ngày) |
| `onedrive-sync/` | **Sao lưu về OneDrive cá nhân**: bộ cài cho máy tính văn phòng, tự chép dữ liệu (Excel) + ảnh lúc 12:00, 17:30 và khi đăng nhập Windows (mục 2.5) |
| `supabase-onedrive.sql` + `supabase/functions/onedrive-sync/index.ts` | (Tùy chọn, cần Azure) sao lưu tự động trên Supabase, không cần máy nào bật (mục 2.5b) |

## 2. Cài đặt lần đầu (làm một lần, khoảng 45–60 phút)

### 2.1 Tạo dự án Supabase
1. Vào **supabase.com** → *Start your project* → đăng nhập (nên dùng email công ty) → **New project**.
2. Đặt tên (vd `giaohang-binhchieu`), *Database Password* (ghi lại, cất kỹ), **Region: Southeast Asia (Singapore)**, gói **Free**. Phần *Data access*: để mặc định (Enable Data API: tích). Bấm **Create new project**, chờ 1–2 phút.
3. Menu trái → **SQL Editor** → *New query* → mở file `supabase-schema.sql` bằng Notepad, chép **toàn bộ** dán vào → **Run**. Thấy *Success. No rows returned* là xong (chạy lại nhiều lần vẫn an toàn).
4. Lấy 2 thông tin: **Project Settings → Data API** → *Project URL* (dạng `https://abcd1234.supabase.co`); **Project Settings → API Keys** → **Publishable key** (`sb_publishable_…`; dự án cũ dùng *anon public* `eyJ…`).
   ⚠️ **Không** dùng *Secret key* / *service_role*.

### 2.2 Điền kết nối vào `config.js`
Mở `config.js`, điền đúng 2 dòng cuối (giữ dấu nháy đơn, dấu phẩy sau dòng `url`):
```js
window.BC_CONFIG = {
  url: 'https://abcd1234.supabase.co',
  key: 'sb_publishable_…'
};
```
Máy **mới** / nhân sự mới mở app là tự nối Supabase và tải đầy đủ dữ liệu; chỉ cần nhập **mã nhân viên + PIN**, không phải dán mã gì. Nếu Supabase còn trống, máy đầu tiên tự tạo tài khoản **ADMIN / PIN 1234** (đổi PIN ngay). Máy đã có dữ liệu thật (đơn, khách…) mà chưa nối đám mây thì **không** tự nối (tránh ghi đè): nối ở **Quản trị → Kết nối Supabase**, ô URL/key đã điền sẵn từ `config.js`.

> ⚠️ Repo GitHub Pages miễn phí là **công khai**: URL + key trong `config.js` ai cũng thấy được, và đọc/ghi được dữ liệu công ty. Chỉ dùng nếu bạn chấp nhận rủi ro, hoặc repo là **private**. Muốn kín hơn: dùng repo **private** (GitHub trả phí).

### 2.3 Đưa app lên GitHub Pages
1. Tạo repository trên GitHub. Vào **Add file → Upload files**, kéo **toàn bộ file và thư mục bên trong thư mục này** lên (không phải bản thân thư mục), **Commit changes**. File `.gitignore` đã loại sẵn `DỮ LIỆU/` và `onedrive-sync/cau-hinh.json`.
2. Tạo tay file chống tạm dừng (thư mục ẩn nên kéo thả hay bị sót): **Add file → Create new file**, gõ tên `.github/workflows/supabase-giu-hoat-dong.yml`, dán nội dung file cùng tên, **Commit changes**.
3. **Settings → Pages** → *Deploy from a branch* → nhánh `main`, thư mục `/ (root)` → Save. Sau 1–2 phút app chạy ở `https://<tài-khoản>.github.io/<tên-repo>/`.
4. Nếu repo đã có bản cũ: tải đè các file, và xóa thư mục `google-apps-script` cùng `data` trên GitHub (không còn dùng).
5. Mở app, đăng nhập **ADMIN / 1234**, **đổi PIN ngay**, rồi thêm nhân sự ở **Danh mục → Người dùng**.

> **Không đưa danh sách khách hàng lên GitHub** (repo công khai). Danh mục khách hàng, địa chỉ nạp bằng Excel (mục 2.6) và nằm trong Supabase.

### 2.4 Chống Supabase tự tạm dừng sau 7 ngày
Gói Free tự **tạm dừng dự án sau 7 ngày không có hoạt động** (vd nghỉ Tết). Có 3 lớp chống:
1. **GitHub Actions** (máy chủ GitHub, không cần máy nào bật) gửi nhịp 2 ngày/lần. Cài một lần:
   - Repo → **Settings → Secrets and variables → Actions → New repository secret**: tạo `SUPABASE_URL` (= Project URL, chỉ gồm địa chỉ, không có `/rest/v1`, không dấu cách) và `SUPABASE_KEY` (= Publishable key).
   - Tab **Actions** → *Giữ Supabase hoạt động* → **Run workflow**. Thấy ✓ xanh là được; ✗ đỏ thì mở dòng chạy → bước *Gửi nhịp tới Supabase* xem `HTTP …` (000/404 = sai URL, 401/403 = sai key).
2. **Máy tính sao lưu OneDrive** (mục 2.5) gửi nhịp mỗi lần chạy (12:00, 17:30, khi đăng nhập).
3. **Mỗi máy mở app** gửi 1 nhịp mỗi ngày.

Xem nhịp gần nhất: **Quản trị → Kiểm tra dung lượng Supabase**. Nếu vẫn bị dừng: supabase.com → chọn dự án → **Restore project** (dữ liệu không mất).

### 2.5 Sao lưu Supabase về OneDrive cá nhân bằng máy tính văn phòng (cách đang dùng)
Dùng **1 máy Windows có cài OneDrive** (đăng nhập **OneDrive cá nhân** của bạn, tài khoản cá nhân như Outlook/Hotmail, không phải OneDrive công ty) làm cầu nối. Máy cần bật vào giờ làm việc; tắt máy thì lần bật sau tự chạy bù.
1. Chép thư mục `onedrive-sync` sang máy đó (tải ZIP từ GitHub, USB hoặc Zalo).
2. Bấm đúp **`CAI-DAT.bat`** (SmartScreen cảnh báo: *More info → Run anyway*) → gõ **Project URL**, **Publishable key**, chọn thư mục OneDrive (mặc định `C:\Users\<tên>\OneDrive\GiaoHang-BinhChieu`, trong OneDrive cá nhân). Không cần quyền quản trị Windows.
3. App tự chạy thử lần đầu rồi mở thư mục. Từ nay tự chạy **12:00, 17:30 mỗi ngày** và **5 phút sau khi đăng nhập Windows** (Task Scheduler: *GiaoHangBC - Sao luu OneDrive*). Chạy ngay: bấm đúp **`CHAY-NGAY.bat`**.

| Mục trong thư mục OneDrive | Nội dung |
|---|---|
| `DuLieu_GiaoHang.xlsx` | Toàn bộ dữ liệu, ghi đè mỗi lần: DON_HANG (gram), CHUYEN_GIAO, KHACH_HANG, DIA_CHI_GIAO, XE, NHAN_SU (không PIN), DOI_SOAT, NHAT_KY, ANH, THONG_TIN. **Chỉ để xem**, muốn chỉnh thì “Lưu thành” file khác. |
| `Luu-tru-theo-thang\DuLieu_yyyy-mm.xlsx` | Bản chốt mỗi tháng, giữ mãi |
| `Anh\<tháng>\<ngày>\<mã đơn>_<loại>_<mã ảnh>.jpg` | Toàn bộ ảnh giao hàng |
| `_he-thong\` | `du-lieu.json`, `nhat-ky.txt`, `lan-chay-cuoi.txt` – **không xóa** |

Script **chỉ đọc** Supabase, không xóa gì. Đổi URL/key: chạy lại `CAI-DAT.bat`. Gỡ: *Task Scheduler* → xóa tác vụ *GiaoHangBC - Sao luu OneDrive*.

**Mẹo dùng hằng ngày**
- **Đừng để file `DuLieu_GiaoHang.xlsx` mở sẵn trong Excel.** Excel đang mở thì file bị khóa, script không ghi đè được nên lưu thành `DuLieu_GiaoHang_yyyymmdd_hhmm.xlsx` (file có ngày giờ này xóa được khi không cần). Muốn xem: mở xong thì đóng.
- Script tự **chờ có mạng tối đa ~3 phút** khi chạy lúc vừa bật máy / đăng nhập Windows.
- Xem lần chạy gần nhất: mở `_he-thong\lan-chay-cuoi.txt`; chi tiết ở `_he-thong
hat-ky.txt`.
- Chạy ngay lúc nào đó: bấm đúp `CHAY-NGAY.bat` trong thư mục `onedrive-sync`.
- Đã cài rồi mà cập nhật bản script mới: tải lại thư mục `onedrive-sync`, chạy lại `CAI-DAT.bat` (giữ nguyên lịch 12:00, 17:30 và khi đăng nhập).

### 2.5b (Tùy chọn, cần Azure) Sao lưu tự động trên Supabase, không cần máy tính nào bật
> Chỉ làm nếu bạn đăng ký được ứng dụng Azure (Microsoft bắt buộc để ghi vào OneDrive cá nhân từ máy chủ). Không có Azure thì dùng cách máy văn phòng ở mục 2.5.

Dữ liệu đi **thẳng từ Supabase sang OneDrive cá nhân** của bạn: mỗi khi Supabase có dữ liệu mới (đơn, chuyến, ảnh…), trong khoảng **1–2 phút** OneDrive được cập nhật. Không cần máy văn phòng, không cần file chạy. Chạy bằng một **Edge Function** của Supabase (mã trong `supabase/functions/onedrive-sync/index.ts`) + lịch chạy mỗi phút (`supabase-onedrive.sql`). Hàm chỉ **đọc** Supabase, không xóa gì.

Kết quả trong OneDrive (thư mục `GiaoHang-BinhChieu`, tự tạo):
| Mục | Nội dung |
|---|---|
| `DuLieu_GiaoHang.xlsx` | Các sheet DON_HANG (gram), CHUYEN_GIAO, KHACH_HANG, DIA_CHI_GIAO, XE, NHAN_SU, DOI_SOAT, NHAT_KY, ANH, THONG_TIN. Chứa tối đa 15.000 đơn mới nhất; **chỉ để xem**, mỗi lần cập nhật sẽ ghi đè. |
| `Luu-tru-theo-thang\DuLieu_yyyy-mm.xlsx` | Mỗi tháng một file, chỉ chứa dữ liệu tháng đó → lịch sử luôn đầy đủ |
| `Anh\<tháng>\<ngày>\<mã đơn>_<loại>_<mã ảnh>.jpg` | Toàn bộ ảnh giao hàng (mỗi lượt chép tối đa 25 ảnh, lượt sau chép tiếp) |
Nếu file chính đang bị khóa (đang mở trong Excel / Excel Online) thì hệ thống ghi `DuLieu_GiaoHang_MoiNhat.xlsx`.

**Làm một lần, khoảng 20–25 phút.** Cần: tài khoản **Microsoft cá nhân** đang dùng cho OneDrive, và đã làm xong mục 2.1–2.2 (đã chạy `supabase-schema.sql`, vì cần các bảng xem `xl_…`).

**Bước 1. Đăng ký “ứng dụng” miễn phí trên Microsoft Azure** (để Supabase có quyền ghi vào OneDrive của bạn)
1. Vào **portal.azure.com**, đăng nhập bằng đúng tài khoản Microsoft cá nhân của OneDrive. Nếu được hỏi tạo thư mục (directory) / dùng thử, cứ chấp nhận gói **miễn phí** (không cần thẻ).
2. Ô tìm kiếm phía trên gõ **App registrations** → mở → **New registration**.
3. Điền: **Name** `GiaoHang-OneDrive`; **Supported account types** chọn dòng có chữ **“…and personal Microsoft accounts”** (dòng “Accounts in any organizational directory … and personal Microsoft accounts”); **Redirect URI** để trống. Bấm **Register**.
4. Ở trang vừa mở, **sao chép “Application (client) ID”** (chuỗi dạng `1a2b3c4d-…`) và lưu vào Notepad.
5. Menu trái **Authentication** → kéo xuống **Advanced settings** → **Allow public client flows** chọn **Yes** → **Save**. (Giao diện mới: tab **Settings** → Allow public client flows = Enabled.)
6. Menu trái **API permissions** → **Add a permission** → **Microsoft Graph** → **Delegated permissions** → tick **Files.ReadWrite** và **offline_access** → **Add permissions**. (Không cần bấm “Grant admin consent”.)

**Bước 2. Cài lịch chạy trên Supabase**
1. Supabase → **SQL Editor** → New query → mở file `supabase-onedrive.sql` bằng Notepad, chép toàn bộ dán vào → **Run**. Báo *Success*. (Nếu báo lỗi về `pg_cron` / `pg_net`: vào **Database → Extensions**, bật 2 tiện ích **pg_cron** và **pg_net**, rồi Run lại.)
2. Tự đặt một **chuỗi bí mật** dài ít nhất 16 ký tự, **chỉ gồm chữ và số** (vd `Bc2026GiaoHangOneDrive77`). Ghi lại.
3. New query mới, dán lệnh sau (thay 3 giá trị của bạn: Project URL, chuỗi bí mật, Application (client) ID) rồi **Run**:
```sql
select public.bc_onedrive_setup('https://xxxx.supabase.co', 'CHUOI_BI_MAT_CUA_BAN', 'APPLICATION_CLIENT_ID');
```

**Bước 3. Đưa Edge Function lên Supabase**
1. Supabase → menu trái **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Đặt tên đúng **`onedrive-sync`**. Xóa hết code mẫu, mở file `supabase/functions/onedrive-sync/index.ts` bằng Notepad, chép toàn bộ dán vào → **Deploy function**.
3. Mở hàm vừa tạo → **Details** (hoặc **Settings**) → **tắt “Verify JWT”** (Enforce JWT verification = Off) → Save. Bắt buộc, nếu không lịch chạy sẽ bị từ chối. Hàm vẫn an toàn vì chỉ chạy khi có đúng chuỗi bí mật.

**Bước 4. Đăng nhập OneDrive (một lần)**
1. Mở trên trình duyệt (thay `xxxx` và chuỗi bí mật):
`https://xxxx.supabase.co/functions/v1/onedrive-sync?action=login-start&key=CHUOI_BI_MAT_CUA_BAN`
2. Trang hiện chữ hướng dẫn gồm một **mã** (vd `ABCD1234`). Mở **microsoft.com/devicelogin**, nhập mã, đăng nhập bằng tài khoản OneDrive cá nhân, bấm **Tiếp tục / Đồng ý** cho ứng dụng `GiaoHang-OneDrive`.
3. Quay lại, mở link ở **BƯỚC 4** trong trang đó (có đuôi `action=login-finish…`). Thấy **“ĐÃ KẾT NỐI ONEDRIVE”** kèm dòng `OK …` là xong; hệ thống chạy sao lưu lần đầu ngay.
4. Mở OneDrive (onedrive.live.com hoặc thư mục `D:\OneDrive`), sẽ thấy thư mục **GiaoHang-BinhChieu** với file Excel và ảnh.

**Từ nay:** dữ liệu mới trong Supabase tự sang OneDrive sau 1–2 phút. Xem tình trạng bất cứ lúc nào:
`https://xxxx.supabase.co/functions/v1/onedrive-sync?action=status&key=CHUOI_BI_MAT_CUA_BAN`
(hiện lần chạy gần nhất, kết quả, số ảnh còn chờ). Chạy ngay không chờ: mở `https://xxxx.supabase.co/functions/v1/onedrive-sync?action=sync&force=1&key=CHUOI_BI_MAT_CUA_BAN`.

**Lưu ý**
- **Nếu trước đó bạn đã cài cách máy văn phòng (2.5b):** gỡ lịch đó đi để hai nơi không ghi trùng. Máy văn phòng: *Task Scheduler* → xóa tác vụ **GiaoHangBC - Sao luu OneDrive**. Các file cũ trong thư mục cứ để, hệ thống mới ghi đè file trùng tên.
- **Không để file `DuLieu_GiaoHang.xlsx` mở sẵn trong Excel** để xem; mở xong thì đóng. Excel đang mở thì OneDrive chỉ đồng bộ về máy khi bạn đóng file.
- **Quyền của Microsoft hết hạn** nếu 90 ngày không dùng; hệ thống tự làm mới ít nhất 3 ngày một lần. Nếu báo *“Quyền OneDrive đã hết hạn”* thì làm lại Bước 4.
- **Giới hạn gói miễn phí Supabase:** mỗi lần chạy tối đa ~2 giây CPU nên file chính chỉ chứa 15.000 đơn mới nhất; dữ liệu đầy đủ theo tháng nằm ở `Luu-tru-theo-thang`. Hành trình GPS không đưa vào Excel.
- Chuỗi bí mật nằm trong bảng `bc_onedrive` mà điện thoại / app **không đọc được**. Đừng chia sẻ link có `key=…` cho ai khác. Muốn đổi chuỗi: chạy lại lệnh `bc_onedrive_setup(...)` với chuỗi mới.
- Tắt sao lưu: `select public.bc_onedrive_off();`.

### 2.6 Nạp danh mục khách hàng, địa chỉ từ Excel
Vào **Excel In/Out → Nhập danh mục khách hàng / địa chỉ giao**, chọn **cùng lúc 2 file**: “Hạn mức giao hàng từng khách hàng.xlsx” và “Địa chỉ giao hàng.xlsx”, bấm **Nhập vào danh mục**. App tự bỏ các mã nhân viên, lấy tỉnh và quận/huyện từ địa chỉ, lấy hạn mức giao hàng (ngày), kênh bán hàng, khu vực, và gộp nhiều địa chỉ giao của một khách. Dữ liệu tự lưu lên Supabase, các máy khác thấy ngay.

### 2.7 Nhân sự mới và cài app lên màn hình chính điện thoại
Admin thêm nhân sự ở **Danh mục → Người dùng** và cấp PIN. Nhân sự mở địa chỉ app, nhập **mã nhân viên + PIN** là thấy đầy đủ dữ liệu (không cần bước kết nối nào khác nhờ `config.js`).

**Cài app như app thật (toàn màn hình, không còn thanh địa chỉ)** – làm một lần trên mỗi điện thoại:

| Điện thoại | Cách làm |
|---|---|
| **iPhone / iPad** | Mở địa chỉ app bằng **Safari** (bắt buộc, không dùng Zalo / Facebook / Chrome). Bấm nút **Chia sẻ** ⬆ ở thanh dưới → kéo xuống chọn **Thêm vào MH chính** (Add to Home Screen) → **Thêm**. |
| **Android** | Mở bằng **Chrome**. Nếu hiện nút **Cài app ngay** trên màn hình đăng nhập thì bấm. Không có thì bấm **⋮** (góc phải trên) → **Cài đặt và tạo lối tắt** (hoặc **Cài đặt ứng dụng** / **Thêm vào màn hình chính**, tùy phiên bản Chrome) → chọn **Cài đặt** (không chọn *Tạo lối tắt*, vì lối tắt vẫn có thanh địa chỉ) → **Cài đặt**. |
| **Máy tính (Chrome / Edge)** | Bấm biểu tượng cài đặt ở cuối thanh địa chỉ, hoặc menu ⋮ → **Cài đặt Giao hàng BC**. |

- Ngay trên **màn hình đăng nhập** có khung hướng dẫn cài theo đúng loại điện thoại. Sau khi đăng nhập trên điện thoại chưa cài app, có thanh vàng **“Cài app lên màn hình chính”** (bấm **Cách cài** để xem, **Ẩn** để tắt). Xem lại bất cứ lúc nào ở **Tài khoản** (góc phải trên) hoặc **Cài đặt**.
- **Không cài được?** Nguyên nhân thường gặp: mở link trong **Zalo / Facebook / Messenger** (app báo rõ và có nút *Sao chép đường dẫn* để dán vào Chrome / Safari); iPhone không mở bằng Safari; địa chỉ không bắt đầu bằng `https://` (GitHub Pages đã là https).
- Sau khi cài, app có biểu tượng NutriNest màu vàng trên màn hình chính. Đăng nhập và dữ liệu được giữ nguyên; app tự nhắc khi có phiên bản mới.

### 2.8 Xem dữ liệu Supabase như file Excel
Dữ liệu gốc của app nằm ở bảng `bc_records` (dạng JSON, khó đọc). Để xem như Excel, chạy lại file `supabase-schema.sql` trong **SQL Editor** (Supabase hỏi xác nhận vì có lệnh `drop view`: chọn **Run this query**). File tạo thêm các “bảng xem” giống sheet Excel:

| Bảng xem (view) | Giống sheet | Nội dung |
|---|---|---|
| `xl_don_hang` | DON_HANG | Đơn giao: mã đơn, ngày, khách, địa chỉ cũ / mới, thùng, **gram**, trạng thái tiếng Việt, tài xế, giờ đến / giao… |
| `xl_chuyen_giao` | CHUYEN_GIAO | Chuyến giao: tài xế, xe, giờ nhận / lên hàng / di chuyển / về kho |
| `xl_khach_hang` | KHACH_HANG | Danh mục khách hàng |
| `xl_dia_chi_giao` | DIA_CHI_GIAO | Mỗi khách có nhiều mã địa chỉ giao |
| `xl_xe`, `xl_nhan_su` | XE, NHAN_SU | Xe, nhân sự (không có PIN) |
| `xl_doi_soat` | DOI_SOAT | Đối soát theo tài xế / ngày |
| `xl_nhat_ky` | NHAT_KY | Nhật ký thao tác |
| `xl_anh_giao` | – | Danh sách ảnh (đường dẫn trong Storage `bc-photos`, dung lượng KB) |

Cách xem: Supabase → **Table Editor** → chọn bảng bắt đầu bằng `xl_` (có nhãn *View*), lọc / sắp xếp, nút **Export → CSV** để mở bằng Excel. Tên cột là tên cột Excel viết thường (`ma_don`, `khoi_luong_g`…), giờ theo múi giờ Việt Nam.
> Đây là bảng **chỉ xem**: muốn sửa dữ liệu phải sửa trong app (Supabase không ghi ngược lại). Chúng bảo mật tương đương bảng `bc_records`. Cần Postgres 15 trở lên (dự án Supabase mới đều đáp ứng).

## 3. Nâng cấp phiên bản mà không mất dữ liệu
Dữ liệu nằm trên **Supabase** (và bản sao OneDrive), cùng bộ nhớ máy, tách riêng khỏi file chương trình, nên cập nhật code không xóa dữ liệu.
1. (Khuyến nghị) **Quản trị → Phiên bản & sao lưu → Sao lưu dữ liệu (JSON)**.
2. Tải file mới lên đè trên GitHub. Khi phát hành bản mới, đổi số phiên bản ở cả `APP_VERSION` trong `core.js` và `version.json`, đổi tên cache trong `sw.js`. Nếu `supabase-schema.sql` đổi: dán lại vào SQL Editor, Run.
3. **Đợi tab Actions của repo có ✓ xanh** (1–2 phút). Điện thoại mở app có mạng sẽ hiện thanh vàng **“Có phiên bản mới – Cập nhật ngay”**, bấm là xong. Không thấy: đóng hẳn app rồi mở lại, hoặc chờ 10 phút (bộ nhớ đệm GitHub Pages).
4. Nếu cấu trúc dữ liệu đổi (`SCHEMA_VERSION` tăng), app tự chuyển dữ liệu cũ ở lần mở đầu tiên.
5. Có sự cố: **Khôi phục từ file sao lưu**.
6. Máy lỗi đăng nhập / muốn làm mới hoàn toàn (chỉ khi dữ liệu đã nằm trên Supabase): ổ khóa cạnh địa chỉ → **Cài đặt trang web** → **Xóa dữ liệu**, mở lại app. Xóa sẽ mất dữ liệu **chưa đồng bộ** của máy đó.

## 4. Tài khoản và vai trò
Menu chính nằm **dọc bên trái** (máy tính, tablet). Trên điện thoại: bấm **☰** góc trái trên để mở menu bên trái (Admin, Điều phối); Tài xế và Kế toán có thanh menu ở dưới màn hình.
Đăng nhập bằng **Mã NV + PIN** (có nút Hiện để xem PIN). App **tự ghi nhớ phiên đăng nhập** trên máy, chỉ hỏi lại khi bấm **Đăng xuất** hoặc khi PIN bị đổi.

| Vai trò | Quyền chính |
|---|---|
| Admin | Toàn quyền, **người xác nhận cuối cùng**, quản trị, nhật ký |
| Điều phối | Tạo / nhập đơn, giao việc, chuyến, **bản đồ theo dõi**, danh mục, ảnh |
| Tài xế | Chỉ thấy việc của mình: nhận chuyến, check-in, chụp ảnh |
| Kế toán | Đối soát, báo cáo, xuất Excel |

**Danh mục → Người dùng**: bảng Mã NV, Họ tên, Vai trò, Nhà máy, Bộ phận, Tài khoản (*Chưa cấp* / *Có PIN*), Trạng thái. Thêm nhân sự, sửa mọi trường (kể cả **Mã NV**; đổi mã thì app tự cập nhật các chuyến, đơn liên quan và phải cấp lại PIN), bấm **Cấp PIN / Đổi PIN** (nhập 2 lần để xác nhận). Gõ biển số xe mới ở ô “Xe mặc định” thì xe tự được thêm vào danh mục.

## 4b. Địa chỉ mới (sắp xếp đơn vị hành chính từ 01/7/2025)
App **tự quy đổi** địa chỉ cũ sang địa chỉ mới cho khách hàng và đơn giao, không cần sửa file Excel:
- **Tỉnh/thành mới**: Bình Dương (và Bà Rịa - Vũng Tàu) → **TP. Hồ Chí Minh**; Long An → **Tây Ninh**; Bình Phước → **Đồng Nai**.
- **Phường/xã mới**: nhận ra phường cũ trong địa chỉ (vd “P. Tân Phước Khánh, Tân Uyên, Bình Dương” → “Phường Tân Khánh, TP. Hồ Chí Minh”; “P.4, Q.3” → “Phường Bàn Cờ”). Địa chỉ đã ghi theo phường mới (vd “Phú Lợi, TP Hồ Chí Minh”) cũng được hiểu đúng.
- Phường cũ bị **chia cho nhiều phường mới** thì app chọn phường mới đầu tiên và ghi “ước tính” – nên kiểm tra lại.
- Quận/huyện cũ được giữ làm **khu vực** để gom đơn khi chia việc và ước lượng vị trí.
- Mỗi khách / đơn hiển thị **Địa chỉ mới** (in đậm) và **Địa chỉ cũ (gốc)**. Nút chỉ đường Google Maps vẫn dùng địa chỉ gốc hoặc tọa độ GPS.
- Bảng phường mới hiện có đủ **TP.HCM cũ và Bình Dương cũ**, phần lớn **Đồng Nai cũ**. **Long An và Tây Ninh cũ** mới nhận ra theo huyện (chưa đổi được tên phường/xã cũ sang mới); địa chỉ ghi theo xã mới của Tây Ninh vẫn được hiểu. Nếu app báo “chưa xác định phường/xã mới”, vị trí vẫn được ước lượng theo huyện cũ hoặc tỉnh.

## 5. Quy trình làm việc
1. **Đơn giao → Nhập đơn từ Excel** (mục 6), hoặc **Tạo đơn** thủ công (gõ để tìm khách, chọn là tự điền mã địa chỉ, địa chỉ, tỉnh, hạn giao; chọn **Mã địa chỉ** khác để đổi điểm giao, app hiện ngay địa chỉ mới bên dưới).
   - **Xóa đơn**: ở danh sách Đơn giao, tick ô đầu dòng (hoặc *Chọn tất cả…*) rồi bấm **Xóa … đơn đã chọn**; hoặc mở đơn → **Xóa đơn**. **Điều phối** chỉ xóa được đơn *Chờ phân công*; **Admin xóa được mọi loại đơn** (kể cả đang giao, đã giao, đã duyệt). Mỗi lần xóa app hiện **hộp xác nhận** và bắt buộc **chọn lý do** (Nhập nhầm / trùng đơn, Khách hủy đơn, Đơn thử nghiệm, Sai thông tin đơn, Khác – chọn *Khác* thì phải ghi chú). Lý do ghi vào **Nhật ký** của từng đơn. Đơn bị xóa trên mọi máy và khỏi báo cáo / đối soát; ảnh đã chụp vẫn còn trên Supabase; chuyến chưa chạy mà hết đơn thì bị xóa theo.
2. **Giao việc**: chọn **một hoặc nhiều ngày** xuất phát (bỏ chọn ngày nghỉ), cho phép **giao sớm** tối đa N ngày; ô **Tỉnh** là danh sách xổ xuống **chọn được nhiều tỉnh** (chọn tỉnh nào thì chỉ hiện, chỉ tick và chỉ chia việc cho các đơn của tỉnh đó; đơn tỉnh khác tự ẩn và bỏ tick); tick lại đơn cần giao rồi bấm **Chia đều & tối ưu tuyến** → xem lại, chuyển đơn giữa tài xế / ngày nếu cần → **Xác nhận tạo chuyến**.
   - **Một tài xế có thể chạy nhiều chuyến trong ngày** (về kho, lên hàng lại rồi đi tiếp). App tự tách chuyến khi xe đầy, khi chuyến vượt **thời gian tối đa** hoặc **số điểm tối đa** (chọn ở mục 1 của màn Giao việc; mặc định lấy từ Quản trị). Ở phương án đề xuất, mỗi tài xế có ô **Số chuyến: tự động / ít nhất 2, 3, 4 chuyến** để bạn tự quyết định.
3. **Tài xế** (Việc của tôi): *Nhận chuyến → Bắt đầu lên hàng → Bắt đầu di chuyển → Đã đến điểm → Giao thành công / Không giao được → Về kho*. Mỗi bước ghi giờ chính xác đến từng giây kèm GPS.
   - **Bắt buộc chụp ảnh** ở: **Bắt đầu lên hàng**, **Bắt đầu di chuyển**, **check-in đến từng điểm giao** và **giao thành công từng điểm** (chưa có ảnh thì app không cho qua bước). Ảnh của chuyến hiện ngay trong thẻ chuyến.
   - **Không giao được**: bắt buộc **chọn lý do** (danh sách có mục **Khác**); chọn **Khác** thì bắt buộc **ghi chú** lý do cụ thể. Ảnh hiện trường nên chụp nhưng không bắt buộc.
4. **Duyệt**: Admin là người xác nhận cuối cùng (duyệt, trả lại tài xế, cho giao lại, chốt không giao). **Giao lại**: đơn quay về **Chờ phân công** và hiện dòng chữ đỏ **“Đã giao 1 lần”** (giao lại lần nữa thì “Đã giao 2 lần”, …) ở danh sách Giao việc, Đơn giao, chi tiết đơn và thẻ việc của tài xế.
5. **Ảnh giao**: lọc theo ngày, nhóm đơn, **mã đơn**, **khách hàng**.
6. **Đối soát**: theo tài xế và ngày — số đơn, giao thành công, số thùng, khối lượng (gram), tỷ lệ đúng hạn; bấm *Chốt kết quả*. (Đã bỏ thu hộ.)
7. **Báo cáo**: tỷ lệ giao thành công, đúng hạn, giao sớm, thùng, khối lượng (gram), theo tài xế / tỉnh, lý do không giao được.

**Lọc ngày nhanh** ở Tổng quan, Đơn giao, Chuyến giao, Ảnh giao, Đối soát, Báo cáo, Nhật ký, Việc của tôi: *Hôm qua · Hôm nay · Tuần này · Tháng này · Tùy chỉnh* (chọn từ–đến trong lịch). Riêng màn hình của **tài xế** (*Việc của tôi*, *Lịch sử*) có thêm nút **Tất cả** để xem mọi ngày giao (chuyến mới nhất nằm trên cùng).

**Tổng quan** hiển thị số liệu và tiến độ theo tài xế; chọn **tài xế** (hoặc bấm vào thẻ tài xế) để xem tất cả chuyến của người đó, lọc theo trạng thái và từ khóa, xem từng điểm giao. (Từ 2.1.0 bỏ mục “Hoạt động mới nhất” và cảnh báo PIN mặc định – lịch sử thao tác xem ở **Nhật ký**.)

## 5b. Dashboard theo dõi trực tiếp (Admin, Điều phối, Kế toán)
Menu **Dashboard** (ngay dưới Tổng quan). Chọn khoảng ngày (**Hôm nay, 7 ngày qua, 30 ngày qua, Tuần này, Tháng này, Tất cả, Tùy chỉnh**) và có thể lọc theo **tài xế**. Màn hình **tự làm mới** khi có dữ liệu mới từ các máy khác, nên mở sẵn trên màn hình văn phòng để theo dõi.

**Cần xử lý ngay** (tính trên mọi ngày): đơn **quá hạn chưa giao** (kèm số ngày trễ lâu nhất), đơn **chờ Admin duyệt** (kèm số giờ chờ lâu nhất), đơn **chờ phân công**, tổng đơn đang mở.
**Kết quả giao hàng** (so với kỳ liền trước cùng độ dài, có mũi tên ▲▼): tổng đơn, tiến độ hoàn thành, **tỷ lệ giao thành công**, **giao đúng hạn**, không giao được, khối lượng (gram) và thùng đã giao.
**Hiệu suất vận hành:** số chuyến, điểm giao trung bình mỗi chuyến, **tải xe trung bình** (khối lượng / tải trọng xe), **thực tế so với kế hoạch** (thời gian chuyến), thời gian từ đặt hàng đến giao, thời gian tại điểm giao, tỷ lệ đơn giao có ảnh.
**Biểu đồ:** số đơn theo ngày (xếp chồng thành công / không giao được / chưa xong) · tỷ lệ thành công và đúng hạn theo ngày · tình trạng đơn (hình tròn) · đơn chưa giao theo hạn (quá hạn bao nhiêu ngày) · theo tài xế · theo tỉnh · giờ giao thành công trong ngày · lý do không giao được và khách hay không nhận.
- Khoảng dài hơn 45 ngày thì biểu đồ gom theo **tuần**, dài hơn 200 ngày gom theo **tháng**.
- **Tỷ lệ giao thành công** ở Dashboard = đơn thành công / đơn đã có kết quả (thành công + không giao được); màn **Báo cáo** tính trên tổng đơn nên số có thể khác.
- Biểu đồ vẽ trong app, không cần mạng thêm; số liệu lấy từ dữ liệu đã đồng bộ trên máy (app chỉ giữ số tháng gần nhất đã chọn ở Quản trị).

## 6. Nhập đơn từ file mẫu nhập đơn
**Đơn giao → Nhập đơn từ Excel → Tải file mẫu** (file `MauNhapDon.xlsx`, giống file “mẫu nhập đơn new” của bạn). Các cột: **MÃ HÀNG, MÔ TẢ, MÃ KHÁCH HÀNG, TÊN KHÁCH HÀNG, Địa chỉ, NGÀY TẠO, SỐ LƯỢNG THÙNG, Khối Lượng**. Cột nhận diện theo tên (không phân biệt hoa thường, dấu), thứ tự cột không quan trọng.
- **Mã đơn do app tự sinh** dạng `yyyymmdd-MÃ KHÁCH HÀNG` (vd `20261211-C01870`; khách chưa có mã thì dùng tên viết liền). Các dòng hàng của **cùng 1 khách trong cùng 1 ngày tạo** gộp thành **1 đơn** (cộng thùng và khối lượng). Nhập lại cùng file thì cập nhật đơn còn “Chờ phân công”, **không tạo trùng**.
- **NGÀY TẠO** (dd/mm/yyyy) được dùng **đúng làm ngày tạo đơn** (không lấy ngày hôm nay). Dòng nào thiếu ngày thì app báo trước khi nhập.
- **Hạn giao = ngày tạo (tính là ngày thứ 1) + hạn mức giao của khách − 1 ngày.** Ví dụ hạn mức 3 ngày, tạo 11/12 → hạn giao **13/12** (11 là ngày 1, 12 là ngày 2, 13 là ngày 3). Khách chưa có hạn mức dùng mặc định trong Quản trị (3 ngày). Áp dụng cho đơn tạo bằng Excel và đơn tạo tay; đơn đã có trước đó giữ nguyên hạn giao.
- **MÃ KHÁCH HÀNG**: khớp chính xác khách trong danh mục (nên điền). Bỏ trống thì khớp theo **TÊN KHÁCH HÀNG**. Tên có ghi chú kiểu “ECOM BC 10/12,GIAO 11/12” thì app tự tách phần ghi chú vào **ghi chú đơn**. Tên chưa có trong danh mục thì tạo khách mới (mã KM0001…) để bổ sung địa chỉ sau.
- **Địa chỉ**: bỏ trống thì lấy địa chỉ trong danh mục khách; ghi địa chỉ cũ hay mới đều được, app tự quy đổi (mục 4b).
- **Khối Lượng tính bằng gram** (630000 = 630.000 g = 630 kg). **SỐ LƯỢNG THÙNG** có thể lẻ (1,5).
- Khối lượng hiển thị theo **gram** ở mọi màn hình, báo cáo, đối soát và file Excel xuất ra (cột `KHOI_LUONG_G`). Riêng **tải trọng xe** vẫn tính **kg**.
- File mẫu cũ (có MÃ ĐƠN HÀNG XUẤT, KG, HẠN GIAO, TÊN TÀI XẾ, NGÀY XUẤT HÀNG THỰC TẾ…) vẫn đọc được: có cột mã đơn thì các dòng cùng mã gộp thành 1 đơn; có TÊN TÀI XẾ + NGÀY XUẤT HÀNG thì đơn được gán luôn vào chuyến.
- Đơn trùng mã: đơn “Chờ phân công” được cập nhật; đơn đã phân công / đã giao được giữ nguyên.

## 7. Danh mục
- **Khách hàng**: lọc theo tỉnh, kênh, loại tọa độ; tìm theo mã, tên, địa chỉ, **mã địa chỉ**; sửa tự do (mã, tên, **mã địa chỉ mặc định**, nhiều địa chỉ giao dạng `MÃ ĐỊA CHỈ | địa chỉ`, hạn mức, tọa độ…). Bảng hiển thị mã địa chỉ, địa chỉ mới và địa chỉ cũ. Khách nhận hàng **trong giờ hành chính**; **không có khung giờ cố định theo khách**, khung giờ chọn theo từng đơn (Giờ hành chính, 08–10, 10–12, 13–15, 15–17…).
- **Xe**: sửa tự do biển số, loại xe, tải trọng.
- **Người dùng**: mục 4.
- **Xuất danh mục (Excel)** để lưu trữ: khách hàng, địa chỉ giao, xe, nhân sự (không gồm PIN).

## 8. Cách app tính đường đi và chia việc
- Thời gian một chuyến = lên hàng + di chuyển + giao tại điểm + quay về kho. 15 km đầu tính tốc độ nội thành, đoạn còn lại tính tốc độ liên tỉnh (chỉnh trong Quản trị).
- **Tọa độ**: khách chưa có tọa độ chính xác được ước lượng theo **quận/huyện** (TP.HCM, Bình Dương, Đồng Nai, một số quận Hà Nội) hoặc **tỉnh**. Khi tài xế bấm **Đã đến điểm** có GPS, app **tự học tọa độ chính xác** của khách; cũng có thể nhập tay trong Danh mục. Tọa độ càng chính xác, thứ tự giao càng tốt.
- **Cung đường**: khách hẹn buổi sáng trước, buổi chiều sau; trong mỗi buổi chọn đường ngắn nhất; khách nhận cả ngày chèn vào chỗ tiện đường nhất. Có nút mở Google Maps chỉ đường.
- **Cùng khu vực / tiện đường**: đơn cùng khu vực (quận/huyện cũ) hoặc cùng tỉnh/thành mới gom thành cụm và giao cho một tài xế; chỉ tách lẻ khi thời gian giữa các tài xế vẫn lệch quá 30 phút.
- **Chia đều**: tổng thời gian làm việc cả ngày của các tài xế gần bằng nhau.
- **Tải trọng**: xe đầy thì tự tách chuyến 2, 3 (về kho lấy hàng rồi đi tiếp).
- **Nhiều ngày và giao sớm**: đơn sắp hết hạn giao được giao trước. Đơn có hạn muộn hơn được **giao sớm** (tối đa N ngày) nếu cùng khu vực / tiện đường với đơn đang đi ngày đó; đơn đánh dấu **Khách không nhận sớm** thì không giao trước hạn.
- **Đơn quá xa** (mặc định hơn 250 km một chiều, chỉnh trong Quản trị) không tự xếp vì không giao kịp trong ngày; app báo riêng để xử lý bằng chuyến liên tỉnh.
- **Ghép đơn phát sinh**: tạo đơn mới mà trong ngày đã có chuyến thì app gợi ý chuyến tiện đường nhất (số phút đi thêm), kể cả chuyến đang chạy.

## 9. Theo dõi hành trình trên bản đồ (Admin, Điều phối)
Tab **Bản đồ**: chọn ngày, tài xế, chuyến để xem kho, các điểm giao (xanh = đã giao, đỏ = không giao được), tuyến kế hoạch (đường đứt), **hành trình thực tế** (đường liền) và **vị trí mới nhất** của tài xế. Từ Tổng quan hoặc Chuyến giao bấm **Hành trình** để xem một chuyến.
- GPS chỉ ghi khi chuyến đang chạy (từ *Bắt đầu lên hàng* đến *Về kho*) và **app trên điện thoại tài xế đang mở**, đã cho phép vị trí. App giữ màn hình sáng trong lúc chạy chuyến.
- Vị trí gửi về theo chu kỳ (mặc định 3 phút, chỉnh trong Quản trị). Với Supabase có thể để chu kỳ ngắn hơn khi nhiều tài xế.

## 10. Dung lượng, lưu trữ và nâng cấp
**Quản trị → Dung lượng đang sử dụng** hiển thị: bộ nhớ thiết bị, dung lượng từng loại dữ liệu, ảnh, ước tính tốc độ tăng; bấm **Kiểm tra dung lượng Supabase** để xem cơ sở dữ liệu (gói Free 500 MB), kho ảnh (gói Free 1 GB, khoảng 6.000–7.000 ảnh) và nhịp giữ hoạt động gần nhất (nguồn: `app`, `github`, `onedrive`). Mục **Hướng dẫn nâng cấp dung lượng** ngay bên dưới gồm:
- **Supabase gần đầy** → nâng gói **Pro** (xem giá hiện hành trên supabase.com), hoặc khi chắc chắn OneDrive đã có ảnh: Supabase → **Storage → bc-photos** → xóa thư mục các tháng cũ (ảnh đó xem lại trong OneDrive).
- **Thiết bị đầy** → xác nhận chỉ giữ 1–3 tháng gần nhất trên app.

**Thời hạn lưu trữ**: Admin xác nhận để app chỉ giữ dữ liệu 3 tháng (chọn 1–12 tháng). Dữ liệu cũ chỉ bị **gỡ khỏi app trên các máy**; **Supabase và bản sao OneDrive vẫn giữ nguyên đầy đủ dữ liệu và ảnh**.

## 11. Quy ước hiển thị và bảo mật
- Số: dấu chấm ngăn phần nghìn và triệu, dấu phẩy là thập phân (`126.945 g`, `98,6%`); ngày `dd/mm/yyyy`; giờ `hh:mm`. Các ô nhập số tự định dạng khi rời ô.
- Giai đoạn này dùng **PIN nội bộ** và **Publishable key** chung. Nếu `config.js` đã điền URL + key trên GitHub công khai thì **ai biết địa chỉ repo đều đọc / ghi được dữ liệu công ty**. Mã PIN chỉ ngăn người dùng thông thường, không ngăn được người gọi thẳng vào Supabase. Nếu cần riêng tư hơn: dùng repo **private** (GitHub trả phí) hoặc bổ sung đăng nhập Supabase Auth (mục 12).
- **Không bao giờ** đưa *Secret key* / *service_role* vào app, `config.js` hay GitHub Secrets; app từ chối khóa này.
- Đổi PIN mặc định của ADMIN ngay lần đầu đăng nhập.

## 12. Lộ trình sau
- Nối hệ thống bán hàng / kế toán / kho qua Excel chuẩn, sau đó qua API.
- Tối ưu tuyến theo giao thông thực tế (Google Routes / OSRM), thông báo đẩy cho tài xế.
- Đăng nhập bằng tài khoản Google / Supabase Auth, phân quyền dữ liệu ở máy chủ.
