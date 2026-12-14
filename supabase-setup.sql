-- WARAYNON FOODHUB — SUPABASE DATABASE SETUP
-- Run this whole script in Supabase Dashboard > SQL Editor.
-- Before running: replace admin@example.com below with the email of your admin account.
-- Create that user first in Authentication > Users (Add user).
-- Use only test customer data during your defense.

create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  seller_name text not null,
  name text not null,
  price numeric(10,2) not null check (price > 0),
  category text not null check (category in ('Sweet','Savory','Rice cakes')),
  description text default '',
  unit text default 'item',
  image_url text default 'assets/tamalos-feature.jpg',
  is_approved boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  customer_name text not null,
  phone text not null,
  delivery_address text not null,
  order_note text default '',
  payment_method text not null default 'Demo Cash on Delivery',
  items jsonb not null,
  total numeric(10,2) not null check (total >= 0),
  status text not null default 'Pending' check (status in ('Pending','Processing','Completed','Cancelled')),
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.orders enable row level security;

grant select, insert on public.products to anon, authenticated;
grant select, insert, update on public.orders to anon, authenticated;

drop policy if exists "Anyone can view approved products" on public.products;
create policy "Anyone can view approved products"
on public.products for select to anon, authenticated
using (is_approved = true or (auth.jwt() ->> 'email') = 'admin@example.com');

drop policy if exists "Anyone can submit demo products" on public.products;
create policy "Anyone can submit demo products"
on public.products for insert to anon, authenticated
with check (
  length(trim(seller_name)) between 2 and 80
  and length(trim(name)) between 2 and 80
  and price > 0 and price <= 100000
  and category in ('Sweet','Savory','Rice cakes')
);

drop policy if exists "Customers can submit demo orders" on public.orders;
create policy "Customers can submit demo orders"
on public.orders for insert to anon, authenticated
with check (
  is_demo = true
  and status = 'Pending'
  and length(trim(customer_name)) between 2 and 100
  and length(trim(phone)) between 5 and 30
  and length(trim(delivery_address)) between 5 and 300
  and total >= 0
);

drop policy if exists "Only admin can view orders" on public.orders;
create policy "Only admin can view orders"
on public.orders for select to authenticated
using ((auth.jwt() ->> 'email') = 'admin@example.com');

drop policy if exists "Only admin can update orders" on public.orders;
create policy "Only admin can update orders"
on public.orders for update to authenticated
using ((auth.jwt() ->> 'email') = 'admin@example.com')
with check ((auth.jwt() ->> 'email') = 'admin@example.com');

-- Enable live database events for the dashboard.
do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null;
end $$;

-- Seed the marketplace with sample products only once.
insert into public.products (seller_name,name,price,category,description,unit,image_url,is_approved)
select 'Waray FoodHub Demo','Special Binagol',100,'Sweet','A rich taro-based delicacy traditionally steamed in a coconut shell.','piece','assets/binagol.jpg',true
where not exists (select 1 from public.products where name='Special Binagol' and seller_name='Waray FoodHub Demo');
insert into public.products (seller_name,name,price,category,description,unit,image_url,is_approved)
select 'Waray FoodHub Demo','Chocolate Moron',35,'Rice cakes','Chewy glutinous rice and chocolate rolled in banana leaves.','piece','assets/muron.jpg',true
where not exists (select 1 from public.products where name='Chocolate Moron' and seller_name='Waray FoodHub Demo');
insert into public.products (seller_name,name,price,category,description,unit,image_url,is_approved)
select 'Waray FoodHub Demo','Catbalogan Tamalos',35,'Savory','A savory banana-leaf parcel with peanut-rich sauce.','piece','assets/tamalos.jpg',true
where not exists (select 1 from public.products where name='Catbalogan Tamalos' and seller_name='Waray FoodHub Demo');
