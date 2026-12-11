# App quản lý công việc giao hàng của tài xế nhà Bình Chiểu

Kho vận NutriNest · PWA (HTML + JS thuần, không cần build) · **GitHub Pages + Supabase**, sao lưu về **OneDrive**.

- Điền Project URL + Publishable key vào `config.js` để máy mới chỉ cần đăng nhập.
- Cài Supabase bằng `supabase-schema.sql`; GitHub Actions giữ dự án không bị tạm dừng.
- `supabase-onedrive.sql` + `supabase/functions/onedrive-sync/`: tự sao lưu dữ liệu + ảnh từ Supabase sang OneDrive cá nhân (chạy trên Supabase, không cần máy nào bật).
- `onedrive-sync/`: (dự phòng) bộ cài sao lưu về OneDrive trên máy tính văn phòng.

Hướng dẫn đầy đủ (tiếng Việt, từng bước): **HUONG_DAN.md**.
