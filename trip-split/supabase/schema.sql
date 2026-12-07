-- Run this whole file once in Supabase: SQL Editor > New query > Run
-- (If you ran an older version of this file, run:  drop table expenses, people, trips cascade;  first.)
create table trips (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_phone text not null check (owner_phone ~ '^[0-9]{10}$'),
  created_at timestamptz default now()
);
create table people (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  name text not null,
  phone text not null check (phone ~ '^[0-9]{10}$'),
  upi text default '',
  created_at timestamptz default now(),
  unique (trip_id, phone)            -- same phone number can't be added twice to a trip
);
create table expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  description text not null,
  paid jsonb not null,               -- { "<person_id>": amount }
  among jsonb not null,              -- [ "<person_id>", ... ]
  created_at timestamptz default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips(id) on delete cascade,
  from_person uuid not null references people(id) on delete cascade,
  to_person uuid not null references people(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz default now()
);

-- No direct table access: everything goes through the functions below.
alter table trips enable row level security;
alter table people enable row level security;
alter table expenses enable row level security;
alter table payments enable row level security;

create or replace function create_trip(p_name text, p_phone text, p_owner_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  insert into trips(name, owner_phone) values (p_name, p_phone) returning id into tid;
  insert into people(trip_id, name, phone) values (tid, p_owner_name, p_phone);
  return tid;
end $$;

create or replace function my_trips(p_phone text) returns json
language sql security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', t.id, 'name', t.name, 'is_owner', t.owner_phone = p_phone) order by t.created_at desc), '[]'::json)
  from trips t
  where t.owner_phone = p_phone
     or exists (select 1 from people p where p.trip_id = t.id and p.phone = p_phone)
$$;

-- Only the owner or a member (by phone) can read a trip. Only the owner can edit (can_edit).
create or replace function get_trip(p_trip uuid, p_phone text) returns json
language plpgsql security definer set search_path = public as $$
declare t trips;
begin
  select * into t from trips where id = p_trip
    and (owner_phone = p_phone or exists (select 1 from people where trip_id = p_trip and phone = p_phone));
  if t.id is null then return null; end if;
  return json_build_object(
    'name', t.name, 'can_edit', t.owner_phone = p_phone,
    'people', coalesce((select json_agg(json_build_object('id',id,'name',name,'phone',phone,'upi',upi) order by created_at) from people where trip_id = t.id), '[]'::json),
    'payments', coalesce((select json_agg(json_build_object('id',id,'from',from_person,'to',to_person,'amount',amount) order by created_at) from payments where trip_id = t.id), '[]'::json),
    'expenses', coalesce((select json_agg(json_build_object('id',id,'description',description,'paid',paid,'among',among) order by created_at) from expenses where trip_id = t.id), '[]'::json)
  );
end $$;

create or replace function add_person(p_trip uuid, p_actor text, p_name text, p_phone text, p_upi text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from trips where id = p_trip and owner_phone = p_actor) then raise exception 'Only the trip owner can do this'; end if;
  insert into people(trip_id, name, phone, upi) values (p_trip, p_name, p_phone, coalesce(p_upi,''));
exception when unique_violation then
  raise exception 'This phone number is already in the trip';
end $$;

create or replace function set_upi(p_trip uuid, p_actor text, p_person uuid, p_upi text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from trips where id = p_trip and owner_phone = p_actor)
     and not exists (select 1 from people where id = p_person and trip_id = p_trip and phone = p_actor) then
    raise exception 'Not allowed';
  end if;
  update people set upi = coalesce(p_upi,'') where id = p_person and trip_id = p_trip;
end $$;

create or replace function remove_person(p_trip uuid, p_actor text, p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from trips where id = p_trip and owner_phone = p_actor) then raise exception 'Only the trip owner can do this'; end if;
  if exists (select 1 from people where id = p_person and phone = p_actor) then raise exception 'You can’t remove yourself'; end if;
  delete from people where id = p_person and trip_id = p_trip;
end $$;

create or replace function add_expense(p_trip uuid, p_actor text, p_desc text, p_paid jsonb, p_among jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from trips where id = p_trip and owner_phone = p_actor) then raise exception 'Only the trip owner can do this'; end if;
  insert into expenses(trip_id, description, paid, among) values (p_trip, p_desc, p_paid, p_among);
end $$;

create or replace function delete_expense(p_trip uuid, p_actor text, p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from trips where id = p_trip and owner_phone = p_actor) then raise exception 'Only the trip owner can do this'; end if;
  delete from expenses where id = p_expense and trip_id = p_trip;
end $$;

create or replace function add_payment(p_trip uuid, p_actor text, p_from uuid, p_to uuid, p_amount numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from people where id = p_from and trip_id = p_trip)
     or not exists (select 1 from people where id = p_to and trip_id = p_trip) then raise exception 'Unknown person'; end if;
  if not exists (select 1 from trips where id = p_trip and owner_phone = p_actor)
     and not exists (select 1 from people where id = p_from and phone = p_actor) then raise exception 'Not allowed'; end if;
  insert into payments(trip_id, from_person, to_person, amount) values (p_trip, p_from, p_to, p_amount);
end $$;

create or replace function delete_payment(p_trip uuid, p_actor text, p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from trips where id = p_trip and owner_phone = p_actor) then raise exception 'Only the trip owner can do this'; end if;
  delete from payments where id = p_payment and trip_id = p_trip;
end $$;

grant execute on function add_payment(uuid,text,uuid,uuid,numeric), delete_payment(uuid,text,uuid) to anon;
grant execute on function create_trip(text,text,text), my_trips(text), get_trip(uuid,text),
  add_person(uuid,text,text,text,text), set_upi(uuid,text,uuid,text), remove_person(uuid,text,uuid),
  add_expense(uuid,text,text,jsonb,jsonb), delete_expense(uuid,text,uuid) to anon;
