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

-- ---------- 5. “Bảng xem” giống file Excel: mở trong Supabase → Table Editor (nhóm Views) ----------
-- Dữ liệu gốc của app nằm ở bảng bc_records (dạng JSON). Các view dưới đây trải JSON ra từng cột như các sheet Excel
-- (MA_DON, TEN_KH, KHOI_LUONG_G…), chỉ để XEM / LỌC / XUẤT CSV. Muốn sửa dữ liệu thì sửa trong app (view không ghi được).
-- Chạy lại file này bất cứ lúc nào vẫn an toàn.
create or replace function public.bc_num(t text) returns numeric language sql immutable set search_path = public as $$
  select case when t ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then t::numeric end $$;
create or replace function public.bc_date(t text) returns date language sql immutable set search_path = public as $$
  select case when t ~ '^\d{4}-\d{2}-\d{2}$' then t::date end $$;
create or replace function public.bc_ts(t text) returns timestamp language sql stable set search_path = public as $$
  select case when t ~ '^\d{4}-\d{2}-\d{2}T' then (t::timestamptz at time zone 'Asia/Ho_Chi_Minh') end $$;

drop view if exists public.xl_don_hang;
create view public.xl_don_hang with (security_invoker = true) as
select
  data->>'code' as ma_don,
  data->>'refNo' as so_don_xuat,
  public.bc_date(data->>'orderDate') as ngay_tao_don,
  public.bc_date(data->>'dueDate') as han_giao,
  public.bc_date(data->>'date') as ngay_giao,
  public.bc_date(data->>'shipDate') as ngay_xuat_hang,
  data->>'customerCode' as ma_kh,
  data->>'customerName' as ten_kh,
  data->>'phone' as sdt,
  data->>'addrCode' as ma_dia_chi,
  data->>'address' as dia_chi,
  data->>'addressNew' as dia_chi_moi,
  data->>'ward' as phuong_xa_moi,
  data->>'province' as tinh,
  data->>'district' as quan_huyen,
  data->>'timeWindow' as khung_gio,
  public.bc_num(data->>'cartons') as so_thung,
  round(coalesce(public.bc_num(data->>'weightKg'), public.bc_num(data->>'kg')) * 1000) as khoi_luong_g,
  case when data->>'noEarly' = 'true' then 'Có' else 'Không' end as khong_giao_som,
  case data->>'status' when 'cho_phan_cong' then 'Chờ phân công' when 'da_phan_cong' then 'Đã phân công' when 'da_nhan' then 'Tài xế đã nhận' when 'dang_giao' then 'Đang giao' when 'da_den' then 'Đã đến điểm' when 'giao_thanh_cong' then 'Giao TC – chờ Admin duyệt' when 'giao_that_bai' then 'Không giao được' when 'hoan_tat' then 'Hoàn tất (Admin đã duyệt)' else data->>'status' end as trang_thai,
  data->>'driverId' as ma_tai_xe,
  data->>'tripCode' as ma_chuyen,
  public.bc_num(data->>'seq') as thu_tu,
  data->>'eta' as gio_du_kien,
  public.bc_ts(data->>'tArrive') as gio_den_diem,
  public.bc_ts(data->>'tDelivered') as gio_giao_tc,
  public.bc_ts(data->>'tFailed') as gio_that_bai,
  data->>'failReason' as ly_do_that_bai,
  data->>'receiver' as nguoi_nhan,
  data->>'note' as ghi_chu,
  data->>'adminConfirmBy' as admin_duyet,
  public.bc_ts(data->>'adminConfirmAt') as gio_duyet,
  public.bc_num(data->>'lat') as vi_do,
  public.bc_num(data->>'lng') as kinh_do,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'orders' and not deleted;
grant select on public.xl_don_hang to anon, authenticated;
comment on view public.xl_don_hang is 'Sheet DON_HANG trong Excel';

drop view if exists public.xl_chuyen_giao;
create view public.xl_chuyen_giao with (security_invoker = true) as
select
  data->>'code' as ma_chuyen,
  public.bc_date(data->>'date') as ngay_xuat_phat,
  data->>'driverId' as ma_tai_xe,
  data->>'vehicle' as bien_so_xe,
  case data->>'status' when 'moi' then 'Mới tạo' when 'da_nhan' then 'Tài xế đã nhận' when 'dang_len_hang' then 'Đang lên hàng' when 'dang_di_chuyen' then 'Đang di chuyển' when 'hoan_thanh' then 'Đã về kho' when 'huy' then 'Đã hủy' else data->>'status' end as trang_thai,
  data->>'plannedStart' as gio_xuat_phat_dk,
  data->>'planEnd' as gio_ve_dk,
  public.bc_num(data->>'planMin') as tong_phut_dk,
  public.bc_num(data->>'planKm') as tong_km_dk,
  public.bc_ts(data->>'tAccept') as gio_nhan_chuyen,
  public.bc_ts(data->>'tLoadStart') as gio_bat_dau_len_hang,
  public.bc_ts(data->>'tDepart') as gio_bat_dau_di_chuyen,
  public.bc_ts(data->>'tReturn') as gio_ve_kho,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'trips' and not deleted;
grant select on public.xl_chuyen_giao to anon, authenticated;
comment on view public.xl_chuyen_giao is 'Sheet CHUYEN_GIAO trong Excel';

drop view if exists public.xl_khach_hang;
create view public.xl_khach_hang with (security_invoker = true) as
select
  data->>'code' as ma_kh,
  data->>'name' as ten_kh,
  data->>'channel' as kenh,
  data->>'chain' as chuoi,
  data->>'phone' as sdt,
  data->>'addrCode' as ma_dia_chi,
  data->>'address' as dia_chi,
  data->>'addressNew' as dia_chi_moi,
  data->>'ward' as phuong_xa_moi,
  data->>'province' as tinh,
  data->>'district' as quan_huyen,
  data->>'area' as khu_vuc,
  data->>'region' as vung_mien,
  public.bc_num(data->>'slaDays') as han_muc_ngay,
  public.bc_num(data->>'serviceMin') as phut_giao_tai_diem,
  public.bc_num(data->>'lat') as vi_do,
  public.bc_num(data->>'lng') as kinh_do,
  data->>'geoSrc' as nguon_toa_do,
  data->>'note' as ghi_chu,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'customers' and not deleted;
grant select on public.xl_khach_hang to anon, authenticated;
comment on view public.xl_khach_hang is 'Sheet KHACH_HANG trong Excel';

drop view if exists public.xl_xe;
create view public.xl_xe with (security_invoker = true) as
select
  data->>'plate' as bien_so,
  data->>'type' as loai_xe,
  public.bc_num(data->>'capacityKg') as tai_trong_kg,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'vehicles' and not deleted;
grant select on public.xl_xe to anon, authenticated;
comment on view public.xl_xe is 'Sheet XE trong Excel';

drop view if exists public.xl_nhan_su;
create view public.xl_nhan_su with (security_invoker = true) as
select
  data->>'id' as ma_nv,
  data->>'name' as ho_ten,
  case data->>'role' when 'admin' then 'Quản trị (Admin)' when 'dieuphoi' then 'Điều phối' when 'taixe' then 'Tài xế' when 'ketoan' then 'Kế toán / Đối soát' else data->>'role' end as vai_tro,
  data->>'plant' as nha_may,
  data->>'dept' as bo_phan,
  data->>'phone' as sdt,
  data->>'vehicle' as xe_mac_dinh,
  case when data->>'active' = 'false' then 'Không' else 'Có' end as hoat_dong,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'users' and not deleted;
grant select on public.xl_nhan_su to anon, authenticated;
comment on view public.xl_nhan_su is 'Sheet NHAN_SU trong Excel';

drop view if exists public.xl_doi_soat;
create view public.xl_doi_soat with (security_invoker = true) as
select
  public.bc_date(data->>'date') as ngay,
  data->>'driverId' as ma_tai_xe,
  public.bc_num(data->>'orders') as so_don,
  public.bc_num(data->>'ok') as giao_tc,
  public.bc_num(data->>'fail') as khong_giao,
  public.bc_num(data->>'cartons') as so_thung_giao,
  round(public.bc_num(data->>'kg') * 1000) as khoi_luong_g_giao,
  public.bc_num(data->>'onTimePct') as dung_han_pct,
  data->>'by' as nguoi_xac_nhan,
  public.bc_ts(data->>'at') as gio_xac_nhan,
  data->>'note' as ghi_chu,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'settlements' and not deleted;
grant select on public.xl_doi_soat to anon, authenticated;
comment on view public.xl_doi_soat is 'Sheet DOI_SOAT trong Excel';

drop view if exists public.xl_nhat_ky;
create view public.xl_nhat_ky with (security_invoker = true) as
select
  public.bc_ts(data->>'t') as thoi_gian,
  data->>'userId' as ma_nv,
  data->>'userName' as ho_ten,
  case data->>'role' when 'admin' then 'Quản trị (Admin)' when 'dieuphoi' then 'Điều phối' when 'taixe' then 'Tài xế' when 'ketoan' then 'Kế toán / Đối soát' else data->>'role' end as vai_tro,
  data->>'action' as thao_tac,
  data->>'entity' as doi_tuong,
  data->>'detail' as chi_tiet,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'logs' and not deleted;
grant select on public.xl_nhat_ky to anon, authenticated;
comment on view public.xl_nhat_ky is 'Sheet NHAT_KY trong Excel';

drop view if exists public.xl_dia_chi_giao;
create view public.xl_dia_chi_giao with (security_invoker = true) as
select
  a->>'code' as ma_dia_chi,
  c.data->>'code' as ma_kh,
  c.data->>'name' as ten_kh,
  a->>'address' as dia_chi_giao_hang
from public.bc_records c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'addresses') = 'array' then c.data->'addresses' else '[]'::jsonb end) as a
where c.coll = 'customers' and not c.deleted;
grant select on public.xl_dia_chi_giao to anon, authenticated;
comment on view public.xl_dia_chi_giao is 'Sheet DIA_CHI_GIAO trong Excel';

drop view if exists public.xl_anh_giao;
create view public.xl_anh_giao with (security_invoker = true) as
select
  data->>'id' as ma_anh,
  data->>'order' as ma_don,
  public.bc_date(data->>'date') as ngay,
  data->>'kind' as loai_anh,
  data->>'path' as duong_dan_anh,
  round(public.bc_num(data->>'size') / 1024) as dung_luong_kb,
  (updated_at at time zone 'Asia/Ho_Chi_Minh') as cap_nhat_luc
from public.bc_records where coll = 'photos' and not deleted;
grant select on public.xl_anh_giao to anon, authenticated;
comment on view public.xl_anh_giao is 'Danh sách ảnh giao hàng (ảnh nằm ở Storage bc-photos)';

-- Giai đoạn sau (khuyến nghị): chuyển sang Supabase Auth, tách bảng orders/trips riêng
-- và giới hạn quyền theo vai trò bằng RLS.
