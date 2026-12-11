# Cách tải bản mới lên GitHub và Supabase (làm bằng tay)

Thư mục trên máy: `...\17. A TUẤN- App quản lý công việc giao hàng của tài xế nhà Bình Chiểu\app-supabase`
Trên GitHub, các file nằm **ngay thư mục gốc của repo** (không có thư mục `app-supabase`). Khi tải, bạn mở thư mục `app-supabase` trên máy rồi kéo **các file bên trong** lên, **không kéo cả thư mục `app-supabase`**.

---

## A. BẢN HIỆN TẠI: 3.4.0

**Bạn đang không chắc trên GitHub là bản nào → tải đè TOÀN BỘ nhóm "File chạy app" ở mục B.** Tải đè file không đổi cũng không sao, chỉ thừa chứ không hỏng. Cách này luôn an toàn.

Nếu chắc là đang có bản 3.3.0: chỉ cần tải 4 file `core.js`, `views-ops.js`, `sw.js`, `version.json`.

**Supabase: bản này KHÔNG cần chạy SQL.** (Nếu trước đây bạn đã chạy file `supabase-schema.sql` có các bảng `xl_don_hang`… thì đã đủ.)

---

## B. Mỗi file tải vào đâu trên GitHub

### B1. File chạy app (tải đè mỗi khi có bản mới)
| File trên máy | Đường dẫn trên GitHub | Ghi chú |
|---|---|---|
| `index.html` | thư mục gốc `/` | |
| `config.js` | thư mục gốc `/` | **Chứa URL + key Supabase thật. Chỉ tải lên khi mình dặn; nếu tải thì kiểm tra 2 dòng `url:` và `key:` không bị trống.** |
| `geo.js` | thư mục gốc `/` | ít khi đổi |
| `core.js` | thư mục gốc `/` | |
| `app.js` | thư mục gốc `/` | |
| `views-ops.js` | thư mục gốc `/` | |
| `views-field.js` | thư mục gốc `/` | |
| `views-admin.js` | thư mục gốc `/` | |
| `views-dash.js` | thư mục gốc `/` | file Dashboard (có từ bản 3.2.0) |
| `sw.js` | thư mục gốc `/` | |
| `version.json` | thư mục gốc `/` | **file quyết định điện thoại có hiện "Có phiên bản mới" hay không** |
| `manifest.webmanifest` | thư mục gốc `/` | |
| `icons/icon-180.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png`, `nutrinest-logo.png` | thư mục `icons/` | chỉ cần tải khi đổi biểu tượng app |
| `.nojekyll` | thư mục gốc `/` | tải 1 lần đầu, rỗng |
| `supabase-giu-hoat-dong.yml` | `.github/workflows/` | **tạo 1 lần bằng tay** (xem mục E), không tải lại mỗi bản |

### B2. Tài liệu (không ảnh hưởng app chạy, tải để lưu)
`HUONG_DAN.md`, `HUONG_DAN_TAI_LEN.md`, `README.md`, `CLAUDE.md`: thư mục gốc `/`.

### B3. KHÔNG cần tải lên GitHub
| Thư mục / file | Dùng để làm gì |
|---|---|
| `supabase/` và `supabase-onedrive.sql` | Chỉ dùng nếu sau này bạn đăng ký được Azure để sao lưu OneDrive tự động. Hiện **không dùng**. |
| `onedrive-sync/` | Bộ cài sao lưu OneDrive trên **máy tính văn phòng** (chép bằng USB hoặc đưa lên GitHub để tải về). Không ảnh hưởng app. |
| `DỮ LIỆU/` (nằm ngoài `app-supabase`) | **TUYỆT ĐỐI KHÔNG** đưa lên GitHub (danh sách khách hàng, repo công khai). |

---

## C. Cách tải file lên GitHub (từng bước)
1. Mở repo trên GitHub (trang **Code**).
2. Muốn tải vào **thư mục gốc**: ở trang Code bấm **Add file → Upload files**. Muốn tải vào thư mục con (vd `icons`): bấm vào thư mục `icons` trước rồi mới **Add file → Upload files**.
3. Mở thư mục `app-supabase` trên máy, chọn các file cần tải (mục A/B), kéo thả vào khung. File trùng tên sẽ tự được thay bằng bản mới.
4. Cuộn xuống ô **Commit changes**, ghi vài chữ (vd "Cập nhật 3.4.0"), bấm **Commit changes**.
5. Vào tab **Actions**, chờ dòng chạy mới nhất có dấu **✓ xanh** (khoảng 1–2 phút).
6. Kiểm tra: bấm vào file `version.json` trên GitHub, dòng `"version"` phải là số bản mới.
7. Trên điện thoại / máy tính: mở app, thấy thanh vàng **Cập nhật ngay** thì bấm. Không thấy thì đóng hẳn app, mở lại, hoặc chờ 10 phút.

## D. Phần Supabase (làm bằng tay)
Supabase chỉ cần làm khi bản mới **ghi rõ "Cần chạy SQL"**. Khi đó:
1. Vào **supabase.com** → dự án `giaohang-binhchieu` → **SQL Editor** → **New query**.
2. Mở file `supabase-schema.sql` bằng Notepad, `Ctrl + A` rồi `Ctrl + C`, dán vào ô SQL.
3. Bấm **Run**. Nếu Supabase hỏi xác nhận vì có lệnh `drop view`, chọn **Run this query**. Thấy *Success* là xong. Chạy lại nhiều lần vẫn an toàn.

Các bản đã qua: chỉ bản **3.1.0** cần chạy SQL (thêm các bảng xem như Excel `xl_…`). Từ 3.1.1 đến 3.4.0 không cần.
Supabase **không cần** tải file nào khác (Edge Function, `supabase-onedrive.sql` chỉ dùng khi có Azure).

## E. Việc làm 1 lần (đã làm thì bỏ qua)
- **File chống Supabase tạm dừng:** repo → **Add file → Create new file**, ô tên gõ đúng `.github/workflows/supabase-giu-hoat-dong.yml` (kiểm tra không thừa dấu phẩy cuối tên), dán nội dung từ file cùng tên trong thư mục `.github\workflows` trên máy, **Commit changes**. Thêm 2 secret `SUPABASE_URL` và `SUPABASE_KEY` ở **Settings → Secrets and variables → Actions**.
- **GitHub Pages:** **Settings → Pages** → Deploy from a branch → `main` → `/ (root)`.

---

## F. Bảng: mỗi bản đã đổi file nào
| Bản | File thay đổi (tải đè) | Supabase |
|---|---|---|
| **3.4.0** | `core.js`, `views-ops.js`, `sw.js`, `version.json` (+ tài liệu) | Không |
| **3.3.0** | `core.js`, `views-ops.js`, `views-field.js`, `views-admin.js`, `app.js`, `index.html`, `sw.js`, `version.json` | Không |
| **3.2.0** | `views-dash.js` (**file mới**), `app.js`, `core.js`, `index.html`, `sw.js`, `version.json` | Không |
| **3.1.1** | `app.js`, `core.js`, `sw.js`, `version.json` | Không |
| **3.1.0** | `app.js`, `core.js`, `index.html`, `manifest.webmanifest`, thư mục `icons/`, `views-field.js`, `views-admin.js`, `sw.js`, `version.json` | **Có: chạy `supabase-schema.sql`** |
| **3.0.1** | `app.js`, `core.js`, `index.html`, `config.js`, `sw.js`, `version.json` | Không |

Muốn nhảy từ bản cũ lên bản mới: gộp file của **tất cả các bản ở giữa** (hoặc đơn giản là tải đè toàn bộ mục B1). Mỗi lần mình giao bản mới, mình sẽ ghi sẵn: **file nào cần tải, vào thư mục nào, có cần chạy SQL không**, đồng thời cập nhật bảng ở mục F này.

---

## G. Lỗi hay gặp khi tải tay
| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| App báo "Chưa cấu hình kết nối Supabase" | `config.js` trên GitHub bị trống | Mở `config.js` trên GitHub → bút chì → điền lại `url` và `key` → Commit |
| Tab Actions không có "Giữ Supabase hoạt động" | Tên file workflow sai (vd thừa dấu phẩy) hoặc chưa tạo | Đổi tên file đúng `supabase-giu-hoat-dong.yml` nằm trong `.github/workflows/` |
| Điện thoại không hiện "Cập nhật ngay" | Chưa tải `version.json`, hoặc Actions chưa xong | Kiểm tra `version.json` trên GitHub và dấu ✓ xanh ở Actions; đóng hẳn app rồi mở lại |
| Màn hình trắng / báo không tải được app | Thiếu 1 file chạy app (vd quên `views-dash.js`) | Tải đủ toàn bộ nhóm B1 |
| Lỡ kéo cả thư mục `app-supabase` lên | File nằm sai chỗ (`app-supabase/...`) | Xóa thư mục `app-supabase` trên GitHub, tải lại các file vào thư mục gốc |
