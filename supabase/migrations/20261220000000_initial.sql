create extension if not exists pgcrypto;
create table public.admin_users (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admin_users enable row level security;
create function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select exists(select 1 from public.admin_users where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
create policy "admin read own role" on public.admin_users for select to authenticated using (user_id=auth.uid());
create table public.properties (
 id uuid primary key default gen_random_uuid(), title text not null, description text not null default '', transaction_type text not null check (transaction_type in ('Vente','Location')), property_type text not null, price numeric not null check(price >= 0), city text not null, neighborhood text not null default '', address text not null default '', surface numeric not null default 0 check(surface >= 0), bedrooms integer not null default 0, bathrooms integer not null default 0, floor text not null default '', reference text not null unique, features text[] not null default '{}', status text not null default 'Brouillon' check (status in ('Brouillon','Publié')), featured boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.property_images (id uuid primary key default gen_random_uuid(), property_id uuid not null references public.properties(id) on delete cascade, image_path text not null, original_path text not null, display_order integer not null default 0);
create table public.agency_settings (id integer primary key default 1 check (id=1), agency_name text not null default 'DOMORA', telephone text not null default '', whatsapp text not null default '', email text not null default '', address text not null default '', facebook text not null default '', instagram text not null default '', logo_url text not null default '');
insert into public.agency_settings(id) values (1);
create table public.contact_messages (id uuid primary key default gen_random_uuid(), name text not null, telephone text not null, email text not null, message text not null, created_at timestamptz not null default now());
alter table public.properties enable row level security;
alter table public.property_images enable row level security;
alter table public.agency_settings enable row level security;
alter table public.contact_messages enable row level security;
create policy "published properties" on public.properties for select to anon, authenticated using (status='Publié' or public.is_admin());
create policy "admin manages properties" on public.properties for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "visible property images" on public.property_images for select to anon, authenticated using (exists(select 1 from public.properties p where p.id=property_id and (p.status='Publié' or public.is_admin())));
create policy "admin manages images" on public.property_images for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "settings public" on public.agency_settings for select to anon, authenticated using (true);
create policy "settings admin" on public.agency_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "contact submit" on public.contact_messages for insert to anon, authenticated with check (length(name) between 1 and 120 and length(message) between 1 and 5000 and length(email) between 3 and 254 and length(telephone) between 1 and 40);
create policy "admin reads messages" on public.contact_messages for select to authenticated using (public.is_admin());
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values ('property-public','property-public',false,10485760,array['image/jpeg','image/png','image/webp']), ('property-originals','property-originals',false,10485760,array['image/jpeg','image/png','image/webp']), ('agency','agency',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy "admin storage" on storage.objects for all to authenticated using (bucket_id in ('property-public','property-originals','agency') and public.is_admin()) with check (bucket_id in ('property-public','property-originals','agency') and public.is_admin());
create policy "published images storage" on storage.objects for select to anon, authenticated using (bucket_id='property-public' and exists (select 1 from public.property_images i join public.properties p on p.id=i.property_id where i.image_path=name and p.status='Publié'));
