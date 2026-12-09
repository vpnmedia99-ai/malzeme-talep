-- =====================================================================
-- Malzeme Talep ve Onay Sistemi — Supabase veritabanı şeması
-- Supabase > SQL Editor'e tamamını yapıştırıp "Run" deyin.
-- Dosya tekrar çalıştırılabilir (mevcut verileri silmez).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enum tipleri
-- ---------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('formen', 'mudur', 'depocu', 'admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.request_status as enum ('bekliyor', 'onaylandi', 'reddedildi', 'stokta_yok', 'teslim_edildi');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.urgency_level as enum ('normal', 'acil', 'hat_durdu');
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------
-- Kullanıcılar
-- ---------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  sicil_no text unique not null,
  full_name text not null,
  pin_hash text not null,
  role public.user_role not null,
  department text,
  is_active boolean not null default true,
  created_at timestamptz default now()
);

-- Hatalı PIN denemelerinde hesabı geçici kilitlemek için (5 hata -> 15 dk)
alter table public.users add column if not exists failed_attempts integer not null default 0;
alter table public.users add column if not exists locked_until timestamptz;

-- ---------------------------------------------------------------------
-- Malzeme kataloğu
-- ---------------------------------------------------------------------
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null,
  default_unit text not null default 'Adet'
);

create index if not exists materials_name_lower_idx on public.materials (lower(name));

-- ---------------------------------------------------------------------
-- Talepler
-- ---------------------------------------------------------------------
create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  client_request_id uuid unique not null,
  department text not null,
  material_id uuid references public.materials(id) on delete set null,
  material_name text not null,
  unit text not null,
  requested_qty numeric not null check (requested_qty > 0),
  approved_qty numeric check (approved_qty is null or approved_qty > 0),
  delivered_qty numeric check (delivered_qty is null or delivered_qty >= 0),
  urgency public.urgency_level not null default 'normal',
  status public.request_status not null default 'bekliyor',
  note text,
  reject_or_warehouse_note text,
  created_by uuid constraint requests_created_by_fkey references public.users(id),
  created_at timestamptz not null default now(),
  approved_by uuid constraint requests_approved_by_fkey references public.users(id),
  approved_at timestamptz,
  delivered_by uuid constraint requests_delivered_by_fkey references public.users(id),
  delivered_at timestamptz
);

create index if not exists requests_status_department_idx on public.requests (status, department);
create index if not exists requests_created_by_idx on public.requests (created_by, created_at desc);

-- ---------------------------------------------------------------------
-- Web Push abonelikleri
-- ---------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  device_label text,
  updated_at timestamptz default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------
-- Güvenlik
-- Uygulama veritabanına yalnızca sunucuda, service_role anahtarıyla erişir
-- (service_role RLS'e takılmaz). Tarayıcıdaki anon anahtar hiçbir tabloyu
-- okuyamaz/yazamaz. Tek istisna: Realtime "değişiklik oldu" sinyali için
-- requests tablosunun hassas olmayan 4 sütunu (id, status, department, created_at).
-- Asıl veriler her zaman oturum kontrollü /api/requests üzerinden gelir.
-- ---------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.materials enable row level security;
alter table public.requests enable row level security;
alter table public.push_subscriptions enable row level security;

revoke all on table public.users from anon, authenticated;
revoke all on table public.materials from anon, authenticated;
revoke all on table public.requests from anon, authenticated;
revoke all on table public.push_subscriptions from anon, authenticated;

grant all on table public.users to service_role;
grant all on table public.materials to service_role;
grant all on table public.requests to service_role;
grant all on table public.push_subscriptions to service_role;

grant select (id, status, department, created_at) on public.requests to anon;

drop policy if exists requests_realtime_signal on public.requests;
create policy requests_realtime_signal on public.requests
  for select to anon using (true);

-- ---------------------------------------------------------------------
-- Realtime: requests tablosundaki değişiklikleri yayınla
-- (alter publication supabase_realtime add table requests;)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'requests'
     ) then
    alter publication supabase_realtime add table public.requests;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Toplu malzeme kataloğu içe aktarma (Yönetim ekranı kullanır)
-- Kodu olan satır: kod varsa günceller, yoksa ekler.
-- Kodu olmayan satır: aynı isim (büyük/küçük harf duyarsız) yoksa ekler.
-- ---------------------------------------------------------------------
create or replace function public.import_materials(items jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  item jsonb;
  v_code text;
  v_name text;
  v_unit text;
  n_inserted integer := 0;
  n_updated integer := 0;
  n_skipped integer := 0;
begin
  if items is null or jsonb_typeof(items) <> 'array' then
    raise exception 'items bir JSON dizisi olmalı';
  end if;

  for item in select value from jsonb_array_elements(items) loop
    v_code := nullif(btrim(coalesce(item->>'code', '')), '');
    v_name := nullif(btrim(coalesce(item->>'name', '')), '');
    v_unit := coalesce(nullif(btrim(coalesce(item->>'default_unit', '')), ''), 'Adet');

    if v_name is null then
      n_skipped := n_skipped + 1;
      continue;
    end if;

    if v_code is not null then
      update public.materials set name = v_name, default_unit = v_unit where code = v_code;
      if found then
        n_updated := n_updated + 1;
      else
        insert into public.materials (code, name, default_unit) values (v_code, v_name, v_unit);
        n_inserted := n_inserted + 1;
      end if;
    elsif exists (select 1 from public.materials m where lower(m.name) = lower(v_name)) then
      n_skipped := n_skipped + 1;
    else
      insert into public.materials (name, default_unit) values (v_name, v_unit);
      n_inserted := n_inserted + 1;
    end if;
  end loop;

  return jsonb_build_object('inserted', n_inserted, 'updated', n_updated, 'skipped', n_skipped);
end;
$$;

revoke all on function public.import_materials(jsonb) from public, anon, authenticated;
grant execute on function public.import_materials(jsonb) to service_role;

-- ---------------------------------------------------------------------
-- İlk yönetici hesabı
-- Sicil No: 1001  /  PIN: 1234
-- İlk girişten sonra Yönetim ekranından kendi PIN'inizi MUTLAKA değiştirin.
-- ---------------------------------------------------------------------
insert into public.users (sicil_no, full_name, pin_hash, role, department)
values ('1001', 'Sistem Admin', crypt('1234', gen_salt('bf')), 'admin', 'Genel')
on conflict (sicil_no) do nothing;
