-- =====================================================================
-- SAO LƯU TỰ ĐỘNG SUPABASE → ONEDRIVE CÁ NHÂN (chạy hoàn toàn trên Supabase, không cần máy tính nào bật)
-- Dán toàn bộ file này vào Supabase → SQL Editor → Run (chạy lại nhiều lần vẫn an toàn).
-- Điều kiện: đã chạy supabase-schema.sql (cần các bảng xem xl_…).
-- Sau đó làm theo HUONG_DAN.md mục 2.5: tạo ứng dụng Azure, đưa Edge Function lên, gọi bc_onedrive_setup(...).
-- =====================================================================

-- 1. Hai tiện ích: pg_cron (hẹn giờ) và pg_net (gọi Edge Function)
create extension if not exists pg_net  with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- 2. Bảng trạng thái (CHỨA KHÓA → chỉ máy chủ Supabase đọc được, ứng dụng / điện thoại không đọc được)
create table if not exists public.bc_onedrive (
  id             int primary key default 1 check (id = 1),
  project_url    text,          -- https://xxxx.supabase.co
  sync_key       text,          -- mã bí mật để gọi Edge Function
  ms_client_id   text,          -- Application (client) ID của ứng dụng Azure
  refresh_token  text,          -- quyền ghi OneDrive (Microsoft cấp sau khi bạn đăng nhập 1 lần)
  device_code    text,
  cursor         timestamptz,   -- mốc dữ liệu đã sao lưu
  last_run       timestamptz,
  last_result    text,
  photos_pending int not null default 0,
  running_until  timestamptz
);
alter table public.bc_onedrive enable row level security;
revoke all on public.bc_onedrive from anon, authenticated;

create table if not exists public.bc_onedrive_photos (
  id      text primary key,     -- mã ảnh đã chép sang OneDrive
  ok      boolean not null default true,
  done_at timestamptz not null default now()
);
alter table public.bc_onedrive_photos enable row level security;
revoke all on public.bc_onedrive_photos from anon, authenticated;

-- 3. Mỗi phút: nếu có dữ liệu mới (trừ hành trình GPS) hoặc còn ảnh chưa chép → gọi Edge Function
create or replace function public.bc_onedrive_tick() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare s public.bc_onedrive; need boolean;
begin
  select * into s from public.bc_onedrive where id = 1;
  if s.refresh_token is null or s.project_url is null or s.sync_key is null then return; end if;
  if s.running_until is not null and s.running_until > now() then return; end if;
  need := coalesce(s.photos_pending, 0) > 0
          or s.cursor is null
          or s.last_run is null or s.last_run < now() - interval '3 days'   -- làm mới quyền OneDrive định kỳ
          or exists (select 1 from public.bc_records r where r.updated_at > s.cursor and r.coll <> 'tracks');
  if need then
    perform net.http_post(
      url := s.project_url || '/functions/v1/onedrive-sync?action=sync&key=' || s.sync_key,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{}'::jsonb,
      timeout_milliseconds := 150000);
  end if;
end $$;
revoke all on function public.bc_onedrive_tick() from public, anon, authenticated;

-- 4. Cài đặt một lần (xem HUONG_DAN.md mục 2.5):
--    select public.bc_onedrive_setup('https://xxxx.supabase.co', '<chuỗi bí mật tự đặt, ≥ 16 ký tự>', '<Application (client) ID>');
create or replace function public.bc_onedrive_setup(p_project_url text, p_sync_key text, p_ms_client_id text) returns text
language plpgsql security definer set search_path = public, extensions, cron as $$
begin
  if coalesce(length(p_sync_key), 0) < 16 then raise exception 'Chuỗi bí mật phải từ 16 ký tự trở lên'; end if;
  if p_project_url !~ '^https://[^/]+' then raise exception 'Project URL phải bắt đầu bằng https://'; end if;
  insert into public.bc_onedrive (id, project_url, sync_key, ms_client_id)
  values (1, regexp_replace(p_project_url, '/+$', ''), p_sync_key, trim(p_ms_client_id))
  on conflict (id) do update set project_url = excluded.project_url, sync_key = excluded.sync_key, ms_client_id = excluded.ms_client_id;
  perform cron.schedule('bc-onedrive-sync', '* * * * *', 'select public.bc_onedrive_tick()');
  return 'Đã cài đặt. Bước tiếp theo: đưa Edge Function onedrive-sync lên Supabase rồi đăng nhập OneDrive.';
end $$;
revoke all on function public.bc_onedrive_setup(text, text, text) from public, anon, authenticated;

-- 5. Tắt tự động sao lưu (khi cần):  select public.bc_onedrive_off();
create or replace function public.bc_onedrive_off() returns text
language plpgsql security definer set search_path = public, cron as $$
begin
  perform cron.unschedule('bc-onedrive-sync');
  return 'Đã tắt lịch sao lưu OneDrive.';
exception when others then
  return 'Lịch sao lưu chưa được bật.';
end $$;
revoke all on function public.bc_onedrive_off() from public, anon, authenticated;
