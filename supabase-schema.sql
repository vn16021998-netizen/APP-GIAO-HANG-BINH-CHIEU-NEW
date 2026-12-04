-- =====================================================================
-- App quản lý công việc giao hàng của tài xế nhà Bình Chiểu — bản 2.2.0
-- Cài đặt Supabase: dán TOÀN BỘ file này vào SQL Editor → bấm Run.
-- Chạy lại nhiều lần vẫn an toàn (không xóa dữ liệu).
--   1. Bảng dữ liệu bc_records (mọi bảng của app, dạng JSON)
--   2. Kho ảnh bc-photos (Supabase Storage, riêng tư)
--   3. Nhịp giữ hoạt động bc_heartbeat() — chống tự tạm dừng sau 7 ngày
--   4. Hàm xem dung lượng bc_stats()
-- =====================================================================

-- ---------- 1. Bảng dữ liệu ----------
create table if not exists public.bc_records (
  coll        text        not null,              -- users | customers | vehicles | orders | trips | logs | settlements | settings | tracks | photos
  id          text        not null,              -- mã duy nhất (VD: 2600012062, CH251030-01, C00001, TX01)
  data        jsonb       not null,
  deleted     boolean     not null default false,
  updated_at  timestamptz not null default now(), -- do máy chủ đặt → làm mốc đồng bộ
  primary key (coll, id)
);
create index if not exists bc_records_updated_idx on public.bc_records (updated_at);

-- Máy chủ luôn tự đặt updated_at (không phụ thuộc giờ điện thoại)
create or replace function public.bc_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists bc_touch on public.bc_records;
create trigger bc_touch before insert or update on public.bc_records
for each row execute function public.bc_touch();

-- Giai đoạn 1: app dùng Publishable key (anon) + PIN nội bộ.
-- Cho phép đọc / thêm / sửa, KHÔNG cho xóa (xóa trong app chỉ đánh dấu deleted = true).
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.bc_records to anon, authenticated;
alter table public.bc_records enable row level security;
drop policy if exists bc_read   on public.bc_records;
drop policy if exists bc_insert on public.bc_records;
drop policy if exists bc_update on public.bc_records;
create policy bc_read   on public.bc_records for select to anon, authenticated using (true);
create policy bc_insert on public.bc_records for insert to anon, authenticated with check (true);
create policy bc_update on public.bc_records for update to anon, authenticated using (true) with check (true);

-- ---------- 2. Kho ảnh giao hàng (riêng tư, tối đa 5 MB/ảnh) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bc-photos', 'bc-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists bc_photos_read   on storage.objects;
drop policy if exists bc_photos_insert on storage.objects;
create policy bc_photos_read   on storage.objects for select to anon, authenticated using (bucket_id = 'bc-photos');
create policy bc_photos_insert on storage.objects for insert to anon, authenticated with check (bucket_id = 'bc-photos');
-- Không có quyền sửa / xóa ảnh từ app. Muốn dọn ảnh cũ: Supabase → Storage → bc-photos → xóa thư mục tháng cũ
-- (chỉ sau khi máy tính OneDrive đã sao lưu ảnh).

-- ---------- 3. Nhịp giữ hoạt động (chống tự tạm dừng sau 7 ngày) ----------
-- Được gọi bởi: GitHub Actions (2 ngày/lần), máy tính sao lưu OneDrive (mỗi lần chạy), mỗi máy mở app (1 lần/ngày).
create table if not exists public.bc_keepalive (
  id   int         primary key default 1,
  at   timestamptz not null default now(),
  src  text,
  n    bigint      not null default 0
);
alter table public.bc_keepalive enable row level security;   -- không đọc/ghi trực tiếp, chỉ qua hàm dưới

create or replace function public.bc_heartbeat(src text default 'app') returns timestamptz
language sql security definer set search_path = public as $$
  insert into public.bc_keepalive (id, at, src, n) values (1, now(), left(coalesce(src, 'app'), 40), 1)
  on conflict (id) do update set at = now(), src = excluded.src, n = public.bc_keepalive.n + 1
  returning at;
$$;
revoke all on function public.bc_heartbeat(text) from public;
grant execute on function public.bc_heartbeat(text) to anon, authenticated;

-- ---------- 4. Dung lượng đang dùng (xem trong app: Quản trị → Kiểm tra dung lượng Supabase) ----------
create or replace function public.bc_stats() returns json
language sql security definer set search_path = public, storage as $$
  select json_build_object(
    'db_bytes',    pg_database_size(current_database()),
    'rows',        (select count(*) from public.bc_records),
    'photo_count', (select count(*) from storage.objects where bucket_id = 'bc-photos'),
    'photo_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'bc-photos'),
    'last_beat',   (select at  from public.bc_keepalive where id = 1),
    'last_src',    (select src from public.bc_keepalive where id = 1)
  );
$$;
revoke all on function public.bc_stats() from public;
grant execute on function public.bc_stats() to anon, authenticated;

-- Giai đoạn sau (khuyến nghị): chuyển sang Supabase Auth, tách bảng orders/trips riêng
-- và giới hạn quyền theo vai trò bằng RLS.
