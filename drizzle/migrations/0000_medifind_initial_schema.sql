create type public.app_role as enum ('admin', 'user');
create type public.pharmacy_status as enum ('pending', 'approved', 'rejected');

-- ROLES
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create policy "Read own roles or admin reads all" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins add roles" on public.user_roles for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins remove roles" on public.user_roles for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- PROFILES
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  phone text not null default '',
  notify_stock_updates boolean not null default true,
  notify_search_alerts boolean not null default true,
  created_at timestamptz not null default now()
);
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Read own profile or admin reads all" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Insert own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')
  )
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- MEDICINES (verified master list)
create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand text not null default '',
  generic_name text not null default '',
  composition text not null default '',
  strength text not null default '',
  dosage_form text not null default 'Tablet',
  category text not null default 'General',
  requires_prescription boolean not null default false,
  created_at timestamptz not null default now()
);
grant select on public.medicines to anon;
grant select, insert, update, delete on public.medicines to authenticated;
grant all on public.medicines to service_role;
alter table public.medicines enable row level security;
create policy "Public reads medicines" on public.medicines for select to anon using (true);
create policy "Signed-in reads medicines" on public.medicines for select to authenticated using (true);
create policy "Admins add medicines" on public.medicines for insert to authenticated
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins edit medicines" on public.medicines for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete medicines" on public.medicines for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

-- PHARMACIES
create table public.pharmacies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  name text not null,
  phone text not null default '',
  address text not null default '',
  area text not null default '',
  city text not null default 'Hyderabad',
  latitude double precision not null,
  longitude double precision not null,
  status public.pharmacy_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index pharmacies_owner_id_key on public.pharmacies (owner_id) where owner_id is not null;
create index pharmacies_status_idx on public.pharmacies (status);
grant select on public.pharmacies to anon;
grant select, insert, update, delete on public.pharmacies to authenticated;
grant all on public.pharmacies to service_role;
alter table public.pharmacies enable row level security;
create policy "Public reads approved pharmacies" on public.pharmacies for select to anon
  using (status = 'approved');
create policy "Signed-in reads approved, own or admin all" on public.pharmacies for select to authenticated
  using (status = 'approved' or owner_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Owners register a pending pharmacy" on public.pharmacies for insert to authenticated
  with check (owner_id = (select auth.uid()) and status = 'pending');
create policy "Owners or admins edit pharmacy" on public.pharmacies for update to authenticated
  using (owner_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')))
  with check (owner_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Admins delete pharmacies" on public.pharmacies for delete to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')));

create or replace function public.protect_pharmacy_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is not null and not public.has_role(auth.uid(), 'admin') then
    if new.status is distinct from old.status or new.owner_id is distinct from old.owner_id then
      raise exception 'Only an administrator can change verification status or ownership';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.protect_pharmacy_fields() from public, anon, authenticated;
create trigger pharmacies_protect before update on public.pharmacies
  for each row execute function public.protect_pharmacy_fields();

create or replace function public.my_pharmacy_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from public.pharmacies where owner_id = auth.uid()
$$;
revoke execute on function public.my_pharmacy_ids() from public, anon;
grant execute on function public.my_pharmacy_ids() to authenticated, service_role;

-- VERIFICATION DETAILS (private)
create table public.pharmacy_verifications (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null unique references public.pharmacies(id) on delete cascade,
  owner_name text not null default '',
  contact_email text not null default '',
  license_number text not null default '',
  submitted_at timestamptz not null default now(),
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_note text not null default ''
);
grant select, insert, update on public.pharmacy_verifications to authenticated;
grant all on public.pharmacy_verifications to service_role;
alter table public.pharmacy_verifications enable row level security;
create policy "Owner or admin reads verification" on public.pharmacy_verifications for select to authenticated
  using (pharmacy_id in (select public.my_pharmacy_ids()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Owner submits verification" on public.pharmacy_verifications for insert to authenticated
  with check (pharmacy_id in (select public.my_pharmacy_ids()) and reviewed_by is null and reviewed_at is null);
create policy "Admin reviews verification" on public.pharmacy_verifications for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

-- INVENTORY
create table public.pharmacy_inventory (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  batch_number text not null default '',
  manufacturing_date date,
  expiry_date date not null,
  quantity integer not null default 0 check (quantity >= 0),
  price numeric(10,2) check (price is null or price >= 0),
  low_stock_threshold integer not null default 10 check (low_stock_threshold >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pharmacy_inventory_pharmacy_idx on public.pharmacy_inventory (pharmacy_id);
create index pharmacy_inventory_medicine_idx on public.pharmacy_inventory (medicine_id, expiry_date);
grant select on public.pharmacy_inventory to anon;
grant select, insert, update, delete on public.pharmacy_inventory to authenticated;
grant all on public.pharmacy_inventory to service_role;
alter table public.pharmacy_inventory enable row level security;
create policy "Public reads unexpired stock of approved pharmacies" on public.pharmacy_inventory for select to anon
  using (expiry_date >= current_date and pharmacy_id in (select id from public.pharmacies where status = 'approved'));
create policy "Signed-in reads public stock, own or admin all" on public.pharmacy_inventory for select to authenticated
  using (
    (expiry_date >= current_date and pharmacy_id in (select id from public.pharmacies where status = 'approved'))
    or pharmacy_id in (select public.my_pharmacy_ids())
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "Approved owners or admins add stock" on public.pharmacy_inventory for insert to authenticated
  with check (
    pharmacy_id in (select id from public.pharmacies where owner_id = (select auth.uid()) and status = 'approved')
    or (select public.has_role((select auth.uid()), 'admin'))
  );
create policy "Owners or admins edit stock" on public.pharmacy_inventory for update to authenticated
  using (pharmacy_id in (select public.my_pharmacy_ids()) or (select public.has_role((select auth.uid()), 'admin')))
  with check (pharmacy_id in (select public.my_pharmacy_ids()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Owners or admins delete stock" on public.pharmacy_inventory for delete to authenticated
  using (pharmacy_id in (select public.my_pharmacy_ids()) or (select public.has_role((select auth.uid()), 'admin')));

-- INVENTORY HISTORY (audit log)
create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  inventory_id uuid,
  change_type text not null,
  quantity_change integer not null default 0,
  quantity_after integer not null default 0,
  note text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);
create index inventory_transactions_pharmacy_idx on public.inventory_transactions (pharmacy_id, created_at desc);
create index inventory_transactions_medicine_idx on public.inventory_transactions (medicine_id);
grant select on public.inventory_transactions to authenticated;
grant all on public.inventory_transactions to service_role;
alter table public.inventory_transactions enable row level security;
create policy "Owner or admin reads stock history" on public.inventory_transactions for select to authenticated
  using (pharmacy_id in (select public.my_pharmacy_ids()) or (select public.has_role((select auth.uid()), 'admin')));

-- PATIENT DATA
create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  file_name text not null default '',
  items jsonb not null default '[]'::jsonb,
  confirmed boolean not null default false,
  created_at timestamptz not null default now()
);
create index prescriptions_user_idx on public.prescriptions (user_id, created_at desc);
grant select, insert, update, delete on public.prescriptions to authenticated;
grant all on public.prescriptions to service_role;
alter table public.prescriptions enable row level security;
create policy "Own prescriptions read" on public.prescriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "Own prescriptions insert" on public.prescriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own prescriptions update" on public.prescriptions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own prescriptions delete" on public.prescriptions for delete to authenticated using (user_id = (select auth.uid()));

create table public.search_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  query text not null default '',
  medicine_ids uuid[] not null default '{}',
  source text not null default 'search',
  created_at timestamptz not null default now()
);
create index search_history_user_idx on public.search_history (user_id, created_at desc);
grant select, insert, delete on public.search_history to authenticated;
grant all on public.search_history to service_role;
alter table public.search_history enable row level security;
create policy "Own history read" on public.search_history for select to authenticated using (user_id = (select auth.uid()));
create policy "Own history insert" on public.search_history for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own history delete" on public.search_history for delete to authenticated using (user_id = (select auth.uid()));

create table public.saved_pharmacies (
  user_id uuid not null,
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, pharmacy_id)
);
create index saved_pharmacies_pharmacy_idx on public.saved_pharmacies (pharmacy_id);
grant select, insert, delete on public.saved_pharmacies to authenticated;
grant all on public.saved_pharmacies to service_role;
alter table public.saved_pharmacies enable row level security;
create policy "Own saved read" on public.saved_pharmacies for select to authenticated using (user_id = (select auth.uid()));
create policy "Own saved insert" on public.saved_pharmacies for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own saved delete" on public.saved_pharmacies for delete to authenticated using (user_id = (select auth.uid()));

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  type text not null default 'info',
  title text not null,
  body text not null default '',
  link text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
grant select, update, delete on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Own notifications read" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Own notifications update" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own notifications delete" on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

create table public.pharmacy_reviews (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  user_id uuid not null,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now(),
  unique (pharmacy_id, user_id)
);
create index pharmacy_reviews_user_idx on public.pharmacy_reviews (user_id);
grant select on public.pharmacy_reviews to anon;
grant select, insert, update, delete on public.pharmacy_reviews to authenticated;
grant all on public.pharmacy_reviews to service_role;
alter table public.pharmacy_reviews enable row level security;
create policy "Public reads reviews" on public.pharmacy_reviews for select to anon using (true);
create policy "Signed-in reads reviews" on public.pharmacy_reviews for select to authenticated using (true);
create policy "Own review insert" on public.pharmacy_reviews for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own review update" on public.pharmacy_reviews for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own review delete" on public.pharmacy_reviews for delete to authenticated using (user_id = (select auth.uid()));

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  pharmacy_id uuid references public.pharmacies(id) on delete cascade,
  medicine_id uuid references public.medicines(id) on delete set null,
  message text not null,
  status text not null default 'open',
  created_at timestamptz not null default now()
);
create index reports_user_idx on public.reports (user_id);
create index reports_pharmacy_idx on public.reports (pharmacy_id);
create index reports_medicine_idx on public.reports (medicine_id);
grant select, insert, update on public.reports to authenticated;
grant all on public.reports to service_role;
alter table public.reports enable row level security;
create policy "Reporter or admin reads reports" on public.reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'admin')));
create policy "Signed-in files a report" on public.reports for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'open');
create policy "Admin resolves reports" on public.reports for update to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')))
  with check ((select public.has_role((select auth.uid()), 'admin')));

-- SEED: verified medicine list (sample)
insert into public.medicines (name, brand, generic_name, composition, strength, dosage_form, category, requires_prescription) values
('Dolo 650', 'Micro Labs', 'Paracetamol', 'Paracetamol 650 mg', '650 mg', 'Tablet', 'Pain & Fever', false),
('Crocin Advance', 'GSK', 'Paracetamol', 'Paracetamol 500 mg', '500 mg', 'Tablet', 'Pain & Fever', false),
('Calpol 500', 'GSK', 'Paracetamol', 'Paracetamol 500 mg', '500 mg', 'Tablet', 'Pain & Fever', false),
('Combiflam', 'Sanofi', 'Ibuprofen + Paracetamol', 'Ibuprofen 400 mg + Paracetamol 325 mg', '400 mg / 325 mg', 'Tablet', 'Pain & Fever', false),
('Brufen 400', 'Abbott', 'Ibuprofen', 'Ibuprofen 400 mg', '400 mg', 'Tablet', 'Pain & Fever', false),
('Voveran SR 100', 'Novartis', 'Diclofenac', 'Diclofenac Sodium 100 mg', '100 mg', 'Tablet', 'Pain & Fever', true),
('Zerodol SP', 'Ipca', 'Aceclofenac + Paracetamol + Serratiopeptidase', 'Aceclofenac 100 mg + Paracetamol 325 mg + Serratiopeptidase 15 mg', '100 mg / 325 mg / 15 mg', 'Tablet', 'Pain & Fever', true),
('Meftal Spas', 'Blue Cross', 'Mefenamic Acid + Dicyclomine', 'Mefenamic Acid 250 mg + Dicyclomine 10 mg', '250 mg / 10 mg', 'Tablet', 'Pain & Fever', true),
('Augmentin 625 Duo', 'GSK', 'Amoxicillin + Clavulanic Acid', 'Amoxicillin 500 mg + Clavulanic Acid 125 mg', '625 mg', 'Tablet', 'Antibiotic', true),
('Azithral 500', 'Alembic', 'Azithromycin', 'Azithromycin 500 mg', '500 mg', 'Tablet', 'Antibiotic', true),
('Cifran 500', 'Sun Pharma', 'Ciprofloxacin', 'Ciprofloxacin 500 mg', '500 mg', 'Tablet', 'Antibiotic', true),
('Taxim-O 200', 'Alkem', 'Cefixime', 'Cefixime 200 mg', '200 mg', 'Tablet', 'Antibiotic', true),
('Metrogyl 400', 'J.B. Chemicals', 'Metronidazole', 'Metronidazole 400 mg', '400 mg', 'Tablet', 'Antibiotic', true),
('Pan 40', 'Alkem', 'Pantoprazole', 'Pantoprazole 40 mg', '40 mg', 'Tablet', 'Digestive', true),
('Pantocid 40', 'Sun Pharma', 'Pantoprazole', 'Pantoprazole 40 mg', '40 mg', 'Tablet', 'Digestive', true),
('Omez 20', 'Dr. Reddy''s', 'Omeprazole', 'Omeprazole 20 mg', '20 mg', 'Capsule', 'Digestive', false),
('Rantac 150', 'J.B. Chemicals', 'Ranitidine', 'Ranitidine 150 mg', '150 mg', 'Tablet', 'Digestive', false),
('Ondem 4', 'Alkem', 'Ondansetron', 'Ondansetron 4 mg', '4 mg', 'Tablet', 'Digestive', true),
('Domstal', 'Torrent', 'Domperidone', 'Domperidone 10 mg', '10 mg', 'Tablet', 'Digestive', true),
('Cyclopam', 'Indoco', 'Dicyclomine + Paracetamol', 'Dicyclomine 20 mg + Paracetamol 500 mg', '20 mg / 500 mg', 'Tablet', 'Digestive', true),
('Electral Powder', 'FDC', 'Oral Rehydration Salts', 'Oral Rehydration Salts (WHO formula)', '21.8 g sachet', 'Powder', 'Digestive', false),
('Glycomet 500', 'USV', 'Metformin', 'Metformin Hydrochloride 500 mg', '500 mg', 'Tablet', 'Diabetes', true),
('Glycomet GP 1', 'USV', 'Metformin + Glimepiride', 'Metformin 500 mg + Glimepiride 1 mg', '500 mg / 1 mg', 'Tablet', 'Diabetes', true),
('Januvia 100', 'MSD', 'Sitagliptin', 'Sitagliptin 100 mg', '100 mg', 'Tablet', 'Diabetes', true),
('Lantus', 'Sanofi', 'Insulin Glargine', 'Insulin Glargine 100 IU/ml', '100 IU/ml', 'Injection', 'Diabetes', true),
('Telma 40', 'Glenmark', 'Telmisartan', 'Telmisartan 40 mg', '40 mg', 'Tablet', 'Heart & Blood Pressure', true),
('Amlong 5', 'Micro Labs', 'Amlodipine', 'Amlodipine 5 mg', '5 mg', 'Tablet', 'Heart & Blood Pressure', true),
('Losar 50', 'Unichem', 'Losartan', 'Losartan Potassium 50 mg', '50 mg', 'Tablet', 'Heart & Blood Pressure', true),
('Atorva 10', 'Zydus', 'Atorvastatin', 'Atorvastatin 10 mg', '10 mg', 'Tablet', 'Heart & Blood Pressure', true),
('Rosuvas 10', 'Sun Pharma', 'Rosuvastatin', 'Rosuvastatin 10 mg', '10 mg', 'Tablet', 'Heart & Blood Pressure', true),
('Ecosprin 75', 'USV', 'Aspirin', 'Aspirin 75 mg', '75 mg', 'Tablet', 'Heart & Blood Pressure', true),
('Clopilet 75', 'Sun Pharma', 'Clopidogrel', 'Clopidogrel 75 mg', '75 mg', 'Tablet', 'Heart & Blood Pressure', true),
('Thyronorm 50', 'Abbott', 'Levothyroxine', 'Levothyroxine Sodium 50 mcg', '50 mcg', 'Tablet', 'Thyroid', true),
('Eltroxin 100', 'GSK', 'Levothyroxine', 'Levothyroxine Sodium 100 mcg', '100 mcg', 'Tablet', 'Thyroid', true),
('Allegra 120', 'Sanofi', 'Fexofenadine', 'Fexofenadine Hydrochloride 120 mg', '120 mg', 'Tablet', 'Allergy & Cold', false),
('Cetzine', 'GSK', 'Cetirizine', 'Cetirizine 10 mg', '10 mg', 'Tablet', 'Allergy & Cold', false),
('Okacet', 'Cipla', 'Cetirizine', 'Cetirizine 10 mg', '10 mg', 'Tablet', 'Allergy & Cold', false),
('Levocet', 'Hetero', 'Levocetirizine', 'Levocetirizine 5 mg', '5 mg', 'Tablet', 'Allergy & Cold', false),
('Montair LC', 'Cipla', 'Montelukast + Levocetirizine', 'Montelukast 10 mg + Levocetirizine 5 mg', '10 mg / 5 mg', 'Tablet', 'Allergy & Cold', true),
('Sinarest', 'Centaur', 'Paracetamol + Phenylephrine + Chlorpheniramine', 'Paracetamol 500 mg + Phenylephrine 10 mg + Chlorpheniramine 2 mg', '500 mg / 10 mg / 2 mg', 'Tablet', 'Allergy & Cold', false),
('Asthalin Inhaler', 'Cipla', 'Salbutamol', 'Salbutamol 100 mcg per dose', '100 mcg', 'Inhaler', 'Respiratory', true),
('Ascoril LS Syrup', 'Glenmark', 'Ambroxol + Levosalbutamol + Guaifenesin', 'Ambroxol 30 mg + Levosalbutamol 1 mg + Guaifenesin 50 mg per 5 ml', '100 ml', 'Syrup', 'Respiratory', true),
('Shelcal 500', 'Torrent', 'Calcium + Vitamin D3', 'Calcium 500 mg + Vitamin D3 250 IU', '500 mg', 'Tablet', 'Vitamins & Supplements', false),
('Becosules', 'Pfizer', 'Vitamin B-Complex + Vitamin C', 'B-Complex with Vitamin C', 'Capsule', 'Capsule', 'Vitamins & Supplements', false),
('Limcee 500', 'Abbott', 'Vitamin C', 'Vitamin C 500 mg', '500 mg', 'Tablet', 'Vitamins & Supplements', false),
('Zincovit', 'Apex', 'Multivitamin + Zinc', 'Multivitamins, Multiminerals and Zinc', 'Tablet', 'Tablet', 'Vitamins & Supplements', false),
('Betadine Ointment', 'Win-Medicare', 'Povidone Iodine', 'Povidone Iodine 10% w/w', '10% w/w', 'Ointment', 'Skin & Wound Care', false),
('Soframycin Cream', 'Sanofi', 'Framycetin', 'Framycetin Sulphate 1% w/w', '1% w/w', 'Cream', 'Skin & Wound Care', false);

-- SEED: sample pharmacies in Hyderabad (invented names, addresses and phone numbers)
insert into public.pharmacies (id, name, phone, address, area, city, latitude, longitude, status) values
('10000000-0000-4000-8000-000000000001', 'Sri Sai Medicals', '+91 40 5550 0101', 'Shop 4, Maitrivanam Road, Ameerpet', 'Ameerpet', 'Hyderabad', 17.4375, 78.4483, 'approved'),
('10000000-0000-4000-8000-000000000002', 'HealthFirst Pharmacy', '+91 40 5550 0102', '12 Road No. 1, Banjara Hills', 'Banjara Hills', 'Hyderabad', 17.4126, 78.4390, 'approved'),
('10000000-0000-4000-8000-000000000003', 'CarePoint Medical Store', '+91 40 5550 0103', 'Plot 21, DLF Road, Gachibowli', 'Gachibowli', 'Hyderabad', 17.4401, 78.3489, 'approved'),
('10000000-0000-4000-8000-000000000004', 'Madhapur Wellness Chemist', '+91 40 5550 0104', '8 Ayyappa Society Main Road, Madhapur', 'Madhapur', 'Hyderabad', 17.4483, 78.3915, 'approved'),
('10000000-0000-4000-8000-000000000005', 'Lakshmi Medical Hall', '+91 40 5550 0105', '55 KPHB Phase 3, Kukatpally', 'Kukatpally', 'Hyderabad', 17.4948, 78.3996, 'approved'),
('10000000-0000-4000-8000-000000000006', 'City Care Pharmacy', '+91 40 5550 0106', '3 Sarojini Devi Road, Secunderabad', 'Secunderabad', 'Hyderabad', 17.4399, 78.4983, 'approved'),
('10000000-0000-4000-8000-000000000007', 'GreenCross Druggists', '+91 40 5550 0107', '17 Greenlands Road, Begumpet', 'Begumpet', 'Hyderabad', 17.4447, 78.4664, 'approved'),
('10000000-0000-4000-8000-000000000008', 'Annapurna Medicals', '+91 40 5550 0108', '9 Chaitanyapuri Main Road, Dilsukhnagar', 'Dilsukhnagar', 'Hyderabad', 17.3688, 78.5247, 'approved'),
('10000000-0000-4000-8000-000000000009', 'LifeLine Chemists', '+91 40 5550 0109', '31 Street No. 6, Himayatnagar', 'Himayatnagar', 'Hyderabad', 17.4010, 78.4855, 'approved'),
('10000000-0000-4000-8000-000000000010', 'Kondapur Family Pharmacy', '+91 40 5550 0110', '14 Botanical Garden Road, Kondapur', 'Kondapur', 'Hyderabad', 17.4622, 78.3568, 'approved'),
('10000000-0000-4000-8000-000000000011', 'Noor Medical & General', '+91 40 5550 0111', '6 Rethibowli Junction, Mehdipatnam', 'Mehdipatnam', 'Hyderabad', 17.3959, 78.4312, 'approved'),
('10000000-0000-4000-8000-000000000012', 'Uppal Ring Road Medicals', '+91 40 5550 0112', '2 Survey Colony, Uppal', 'Uppal', 'Hyderabad', 17.4058, 78.5591, 'approved');

insert into public.pharmacy_verifications (pharmacy_id, owner_name, contact_email, license_number, reviewed_at, review_note)
select id, 'Sample owner', '', 'SAMPLE-' || right(id::text, 3), now(), 'Sample pharmacy' from public.pharmacies;

-- SEED: sample stock (about 70% of medicines per pharmacy; some out of stock, low, expired or outdated)
insert into public.pharmacy_inventory (pharmacy_id, medicine_id, batch_number, manufacturing_date, expiry_date, quantity, price, updated_at)
select p.id, m.id,
  'B' || lpad((abs(hashtext(p.name || m.name)) % 100000)::text, 5, '0'),
  current_date - 200,
  case when abs(hashtext(m.name || p.name || 'e')) % 25 = 0 then current_date - 20
       when abs(hashtext(m.name || p.name || 'e')) % 25 in (1, 2) then current_date + 15 + abs(hashtext(m.name)) % 40
       else current_date + 150 + abs(hashtext(p.name || m.name)) % 400 end,
  case when abs(hashtext(p.name || m.name || 'q')) % 12 = 0 then 0
       when abs(hashtext(p.name || m.name || 'q')) % 12 in (1, 2) then 2 + abs(hashtext(m.name || p.name)) % 8
       else 20 + abs(hashtext(m.name || p.name)) % 180 end,
  round(((18 + abs(hashtext(m.name)) % 260) * (0.92 + (abs(hashtext(p.name || m.name || 'p')) % 16) / 100.0))::numeric, 2),
  case when p.id = '10000000-0000-4000-8000-000000000012' then now() - interval '12 days'
       else now() - (abs(hashtext(p.name || m.name || 'u')) % 40) * interval '1 hour' end
from public.pharmacies p cross join public.medicines m
where abs(hashtext(p.name || m.name || 's')) % 10 < 7;

-- SEED: sample 60-day stock movement for demand analytics
insert into public.inventory_transactions (pharmacy_id, medicine_id, inventory_id, change_type, quantity_change, quantity_after, note, created_at)
select i.pharmacy_id, i.medicine_id, i.id, 'stock_out',
  -(1 + abs(hashtext(i.id::text || d::text)) % (3 + abs(hashtext(i.medicine_id::text)) % 9)),
  i.quantity, 'Sample history', now() - d * interval '1 day'
from public.pharmacy_inventory i cross join generate_series(1, 60) d
where abs(hashtext(i.id::text || d::text || 'x')) % 3 = 0;

-- TRIGGERS: audit log + alerts (created after seeding so sample rows are not logged twice)
create or replace function public.touch_inventory()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger inventory_touch before update on public.pharmacy_inventory
  for each row execute function public.touch_inventory();

create or replace function public.log_inventory_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid;
  v_name text;
  v_pharmacy text;
begin
  if tg_op = 'INSERT' then
    insert into public.inventory_transactions (pharmacy_id, medicine_id, inventory_id, change_type, quantity_change, quantity_after, note, created_by)
    values (new.pharmacy_id, new.medicine_id, new.id, 'added', new.quantity, new.quantity, 'Stock entry added', auth.uid());
    return new;
  elsif tg_op = 'DELETE' then
    if exists (select 1 from public.pharmacies where id = old.pharmacy_id) and exists (select 1 from public.medicines where id = old.medicine_id) then
      insert into public.inventory_transactions (pharmacy_id, medicine_id, inventory_id, change_type, quantity_change, quantity_after, note, created_by)
      values (old.pharmacy_id, old.medicine_id, old.id, 'removed', -old.quantity, 0, 'Stock entry deleted', auth.uid());
    end if;
    return old;
  end if;

  if new.quantity <> old.quantity then
    insert into public.inventory_transactions (pharmacy_id, medicine_id, inventory_id, change_type, quantity_change, quantity_after, note, created_by)
    values (new.pharmacy_id, new.medicine_id, new.id,
      case when new.quantity > old.quantity then 'stock_in' else 'stock_out' end,
      new.quantity - old.quantity, new.quantity, 'Quantity updated', auth.uid());
  end if;
  if new.price is distinct from old.price then
    insert into public.inventory_transactions (pharmacy_id, medicine_id, inventory_id, change_type, quantity_change, quantity_after, note, created_by)
    values (new.pharmacy_id, new.medicine_id, new.id, 'price_change', 0, new.quantity,
      'Price ' || coalesce(old.price::text, 'not set') || ' → ' || coalesce(new.price::text, 'not set'), auth.uid());
  end if;

  select owner_id, name into v_owner, v_pharmacy from public.pharmacies where id = new.pharmacy_id;
  select name into v_name from public.medicines where id = new.medicine_id;

  if v_owner is not null and new.quantity <= new.low_stock_threshold and old.quantity > old.low_stock_threshold then
    insert into public.notifications (user_id, type, title, body, link)
    values (v_owner, 'low_stock', 'Low stock: ' || v_name, v_name || ' is down to ' || new.quantity || ' units.', '/pharmacy/inventory');
  end if;

  if old.quantity = 0 and new.quantity > 0 and new.expiry_date >= current_date then
    insert into public.notifications (user_id, type, title, body, link)
    select s.user_id, 'stock_update', v_name || ' is back in stock', v_pharmacy || ' has updated its stock of ' || v_name || '.', '/saved'
    from public.saved_pharmacies s join public.profiles pr on pr.id = s.user_id
    where s.pharmacy_id = new.pharmacy_id and pr.notify_stock_updates;
  end if;
  return new;
end $$;
revoke execute on function public.log_inventory_change() from public, anon, authenticated;
create trigger inventory_audit after insert or update or delete on public.pharmacy_inventory
  for each row execute function public.log_inventory_change();

create or replace function public.notify_pharmacy_events()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'pending' then
      insert into public.notifications (user_id, type, title, body, link)
      select user_id, 'pharmacy_request', 'New pharmacy registration', new.name || ' is waiting for verification.', '/admin/pharmacies'
      from public.user_roles where role = 'admin';
    end if;
  elsif new.status is distinct from old.status and new.owner_id is not null then
    insert into public.notifications (user_id, type, title, body, link)
    values (new.owner_id, 'verification',
      case new.status when 'approved' then 'Your pharmacy is approved' when 'rejected' then 'Your pharmacy registration was not approved' else 'Your pharmacy is under review' end,
      case new.status when 'approved' then 'You can now publish inventory for ' || new.name || '.' else 'Open your pharmacy page for details.' end,
      '/pharmacy');
  end if;
  return new;
end $$;
revoke execute on function public.notify_pharmacy_events() from public, anon, authenticated;
create trigger pharmacies_notify after insert or update on public.pharmacies
  for each row execute function public.notify_pharmacy_events();

create or replace function public.notify_report()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, type, title, body, link)
  select user_id, 'report', 'New report of incorrect information', left(new.message, 140), '/admin/reports'
  from public.user_roles where role = 'admin';
  return new;
end $$;
revoke execute on function public.notify_report() from public, anon, authenticated;
create trigger reports_notify after insert on public.reports
  for each row execute function public.notify_report();