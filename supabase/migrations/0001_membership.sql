-- Membership & fees engine: schema for a real client project (Supabase).
-- Mirrors packages/engine-membership/src/types.ts. Money is integer cents,
-- billing months are 'YYYY-MM' text, times are timestamptz shown in Asia/Colombo.
-- One Supabase project per client (created under the client's own account).


-- ---------------------------------------------------------------- settings
create table settings (
  id boolean primary key default true check (id),      -- single row
  name text not null,
  receipt_prefix text not null default 'PL',
  due_day int not null default 10 check (due_day between 1 and 28),
  grace_days int not null default 5 check (grace_days >= 0),
  reminder_every_days int not null default 7,
  half_card_rounding int not null default 5000,         -- cents
  time_zone text not null default 'Asia/Colombo'
);

-- ---------------------------------------------------------------- people
create type app_role as enum ('owner', 'staff', 'teacher', 'student', 'parent');

create table profiles (
  user_id uuid primary key references auth.users on delete cascade,
  role app_role not null,
  full_name text not null,
  teacher_id uuid,
  created_at timestamptz not null default now()
);

create table teachers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  subjects text[] not null default '{}',
  bio text
);
alter table profiles add foreign key (teacher_id) references teachers;

create table students (
  id uuid primary key default gen_random_uuid(),
  index_no text not null unique,
  name text not null,
  gender text check (gender in ('f', 'm')),
  school text,
  grade text,
  phone text,
  guardian_name text,
  guardian_relation text,
  guardian_phone text,
  photo_path text,
  status text not null default 'active' check (status in ('active', 'left')),
  joined_on date not null default (now() at time zone 'Asia/Colombo')::date
);

-- which logins may see which student (the student and their parents)
create table student_access (
  user_id uuid references auth.users on delete cascade,
  student_id uuid references students on delete cascade,
  primary key (user_id, student_id)
);

-- ---------------------------------------------------------------- classes
create table classes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  subject text not null,
  title text not null,
  teacher_id uuid not null references teachers,
  batch text not null,
  medium text not null check (medium in ('sinhala', 'english', 'tamil')),
  hall text,
  slots jsonb not null default '[]',                    -- [{day,start,end}]
  monthly_fee int not null check (monthly_fee >= 0),
  teacher_share_pct numeric(5,2) not null default 70 check (teacher_share_pct between 0 and 100),
  capacity int not null default 100,
  active boolean not null default true
);

create table enrollments (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students on delete cascade,
  class_id uuid not null references classes,
  from_period text not null check (from_period ~ '^\d{4}-\d{2}$'),
  to_period text check (to_period ~ '^\d{4}-\d{2}$'),
  concession text not null default 'full' check (concession in ('full', 'half', 'free')),
  unique (student_id, class_id, from_period)
);

-- ---------------------------------------------------------------- money
create table fees (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students on delete cascade,
  class_id uuid not null references classes,
  enrollment_id uuid not null references enrollments on delete cascade,
  period text not null check (period ~ '^\d{4}-\d{2}$'),
  amount int not null check (amount >= 0),
  due_on date not null,
  unique (student_id, class_id, period)                 -- makes monthly generation idempotent
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique,
  student_id uuid not null references students,
  amount int not null check (amount > 0),
  method text not null check (method in ('cash', 'card', 'bank', 'online', 'lankaqr')),
  received_by text not null,
  at timestamptz not null default now(),
  note text,
  gateway_ref text unique,                              -- PayHere payment_id, idempotent callbacks
  voided_at timestamptz,
  void_reason text,
  created_by uuid references auth.users default auth.uid()
);

create table allocations (
  payment_id uuid not null references payments on delete cascade,
  fee_id uuid not null references fees,
  amount int not null check (amount > 0),
  primary key (payment_id, fee_id)
);

-- payments are append-only: only voiding is allowed after insert
create function payments_append_only() returns trigger language plpgsql as $$
begin
  if (new.amount, new.student_id, new.method, new.at, new.receipt_no)
     is distinct from (old.amount, old.student_id, old.method, old.at, old.receipt_no) then
    raise exception 'payments are append-only; void and re-enter instead';
  end if;
  return new;
end $$;
create trigger payments_append_only before update on payments
  for each row execute function payments_append_only();

create view fee_balances with (security_invoker = true) as
select f.*,
       least(coalesce(sum(a.amount) filter (where p.voided_at is null), 0), f.amount) as paid,
       f.amount - least(coalesce(sum(a.amount) filter (where p.voided_at is null), 0), f.amount) as balance
from fees f
left join allocations a on a.fee_id = f.id
left join payments p on p.id = a.payment_id
group by f.id;

-- ---------------------------------------------------------------- learning
create table sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes,
  date date not null,
  topic text,
  unique (class_id, date)
);

create table attendance (
  session_id uuid references sessions on delete cascade,
  student_id uuid references students on delete cascade,
  at timestamptz not null default now(),
  method text not null check (method in ('qr', 'manual')),
  primary key (session_id, student_id)
);

create table lessons (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes,
  period text not null,
  title text not null,
  kind text not null check (kind in ('recording', 'notes', 'paper')),
  minutes int,
  media_path text,                                      -- private storage path, served by signed URL
  posted_on date not null default current_date
);

create table exams (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references classes,
  title text not null,
  date date not null,
  max_marks int not null check (max_marks > 0),
  published boolean not null default false
);

create table results (
  exam_id uuid references exams on delete cascade,
  student_id uuid references students on delete cascade,
  marks numeric(6,2) not null check (marks >= 0),
  primary key (exam_id, student_id)
);

-- ---------------------------------------------------------------- admissions, messages, audit
create table applications (
  id uuid primary key default gen_random_uuid(),
  submitted_at timestamptz not null default now(),
  data jsonb not null,                                  -- form fields as submitted
  class_ids uuid[] not null default '{}',
  status text not null default 'new' check (status in ('new', 'approved', 'rejected')),
  student_id uuid references students,
  consent boolean not null check (consent)              -- PDPA: explicit consent on the form
);

create table messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references students on delete set null,
  channel text not null check (channel in ('whatsapp', 'sms', 'email')),
  template text not null,
  body text not null,
  to_address text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  provider_ref text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

create table audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb
);

-- ---------------------------------------------------------------- role helpers
create function my_role() returns app_role language sql stable security definer set search_path = public as
  $$ select role from profiles where user_id = auth.uid() $$;
create function is_office() returns boolean language sql stable as
  $$ select coalesce(my_role() in ('owner', 'staff'), false) $$;
create function my_teacher_id() returns uuid language sql stable security definer set search_path = public as
  $$ select teacher_id from profiles where user_id = auth.uid() $$;
create function can_see_student(sid uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from student_access where user_id = auth.uid() and student_id = sid) $$;
create function teaches_class(cid uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists (select 1 from classes where id = cid and teacher_id = my_teacher_id()) $$;

-- ---------------------------------------------------------------- row-level security
alter table settings enable row level security;
alter table profiles enable row level security;
alter table teachers enable row level security;
alter table students enable row level security;
alter table student_access enable row level security;
alter table classes enable row level security;
alter table enrollments enable row level security;
alter table fees enable row level security;
alter table payments enable row level security;
alter table allocations enable row level security;
alter table sessions enable row level security;
alter table attendance enable row level security;
alter table lessons enable row level security;
alter table exams enable row level security;
alter table results enable row level security;
alter table applications enable row level security;
alter table messages enable row level security;
alter table audit_log enable row level security;

-- public website: class list, teachers and settings are readable by anyone
create policy "public read" on settings for select using (true);
create policy "public read" on classes for select using (active or is_office());
create policy "public read" on teachers for select using (true);
create policy "office write" on settings for all using (my_role() = 'owner') with check (my_role() = 'owner');
create policy "office write" on classes for all using (is_office()) with check (is_office());
create policy "office write" on teachers for all using (is_office()) with check (is_office());

create policy "own profile" on profiles for select using (user_id = auth.uid() or is_office());
create policy "owner manages" on profiles for all using (my_role() = 'owner') with check (my_role() = 'owner');

create policy "read students" on students for select using (
  is_office() or can_see_student(id)
  or exists (select 1 from enrollments e where e.student_id = students.id and teaches_class(e.class_id)));
create policy "office write" on students for all using (is_office()) with check (is_office());
create policy "office" on student_access for all using (is_office()) with check (is_office());

create policy "read enrollments" on enrollments for select using (is_office() or can_see_student(student_id) or teaches_class(class_id));
create policy "office write" on enrollments for all using (is_office()) with check (is_office());

create policy "read fees" on fees for select using (is_office() or can_see_student(student_id));
create policy "office write" on fees for all using (is_office()) with check (is_office());
create policy "read payments" on payments for select using (is_office() or can_see_student(student_id));
create policy "office insert" on payments for insert with check (is_office());
create policy "office void" on payments for update using (is_office());
create policy "read allocations" on allocations for select using (
  is_office() or exists (select 1 from payments p where p.id = payment_id and can_see_student(p.student_id)));
create policy "office insert" on allocations for insert with check (is_office());

create policy "read sessions" on sessions for select using (true);
create policy "teach sessions" on sessions for all using (is_office() or teaches_class(class_id)) with check (is_office() or teaches_class(class_id));
create policy "read attendance" on attendance for select using (
  is_office() or can_see_student(student_id) or exists (select 1 from sessions s where s.id = session_id and teaches_class(s.class_id)));
create policy "mark attendance" on attendance for all using (
  is_office() or exists (select 1 from sessions s where s.id = session_id and teaches_class(s.class_id)))
  with check (is_office() or exists (select 1 from sessions s where s.id = session_id and teaches_class(s.class_id)));

-- lesson rows are listed to enrolled students; media itself is only handed out
-- through the lesson_url() function, which checks the fee rule
create policy "read lessons" on lessons for select using (
  is_office() or teaches_class(class_id)
  or exists (select 1 from enrollments e join student_access sa on sa.student_id = e.student_id
             where sa.user_id = auth.uid() and e.class_id = lessons.class_id));
create policy "teach lessons" on lessons for all using (is_office() or teaches_class(class_id)) with check (is_office() or teaches_class(class_id));

create policy "read exams" on exams for select using (published or is_office() or teaches_class(class_id));
create policy "teach exams" on exams for all using (is_office() or teaches_class(class_id)) with check (is_office() or teaches_class(class_id));
create policy "read results" on results for select using (
  is_office() or exists (select 1 from exams x where x.id = exam_id and (teaches_class(x.class_id) or (x.published and can_see_student(student_id)))));
create policy "teach results" on results for all using (
  is_office() or exists (select 1 from exams x where x.id = exam_id and teaches_class(x.class_id)))
  with check (is_office() or exists (select 1 from exams x where x.id = exam_id and teaches_class(x.class_id)));

-- anyone can apply from the website; only the office reads applications
create policy "apply" on applications for insert with check (status = 'new' and student_id is null);
create policy "office" on applications for select using (is_office());
create policy "office update" on applications for update using (is_office());

create policy "office" on messages for all using (is_office()) with check (is_office());
create policy "owner reads" on audit_log for select using (my_role() = 'owner');

-- ---------------------------------------------------------------- server-side actions
-- monthly fee generation (run by pg_cron on the 1st, see 0002_jobs.sql)
create function generate_month_fees(p text) returns int language plpgsql security definer set search_path = public as $$
declare s settings; n int;
begin
  select * into s from settings;
  insert into fees (student_id, class_id, enrollment_id, period, amount, due_on)
  select e.student_id, e.class_id, e.id, p,
         case e.concession when 'half' then ceil(c.monthly_fee / 2.0 / s.half_card_rounding) * s.half_card_rounding
                           else c.monthly_fee end,
         make_date(split_part(p, '-', 1)::int, split_part(p, '-', 2)::int, s.due_day)
  from enrollments e join classes c on c.id = e.class_id join students st on st.id = e.student_id
  where c.active and st.status = 'active' and e.concession <> 'free'
    and e.from_period <= p and (e.to_period is null or p <= e.to_period)
  on conflict (student_id, class_id, period) do nothing;
  get diagnostics n = row_count;
  insert into audit_log (action, entity, detail) values ('generate_fees', 'fees', jsonb_build_object('period', p, 'created', n));
  return n;
end $$;

create sequence receipt_seq;

-- one atomic call for the "Mark paid" button: payment + allocations + receipt number
create function record_payment(
  p_student uuid, p_method text, p_allocations jsonb, p_received_by text, p_note text default null, p_gateway_ref text default null
) returns payments language plpgsql security definer set search_path = public as $$
declare pay payments; total int; s settings;
begin
  if not is_office() and p_gateway_ref is null then raise exception 'not allowed'; end if;
  select coalesce(sum((x->>'amount')::int), 0) into total from jsonb_array_elements(p_allocations) x;
  if total <= 0 then raise exception 'nothing to pay'; end if;
  select * into s from settings;
  insert into payments (receipt_no, student_id, amount, method, received_by, note, gateway_ref)
  values (s.receipt_prefix || '-' || to_char(now() at time zone s.time_zone, 'YYMM') || '-' || lpad(nextval('receipt_seq')::text, 4, '0'),
          p_student, total, p_method, p_received_by, p_note, p_gateway_ref)
  returning * into pay;
  insert into allocations (payment_id, fee_id, amount)
  select pay.id, (x->>'feeId')::uuid, (x->>'amount')::int from jsonb_array_elements(p_allocations) x;
  -- never allocate more than a fee's open balance
  if exists (select 1 from fees f
             where f.id in (select (x->>'feeId')::uuid from jsonb_array_elements(p_allocations) x)
               and f.amount < (select coalesce(sum(a.amount), 0) from allocations a join payments p on p.id = a.payment_id
                               where a.fee_id = f.id and p.voided_at is null)) then
    raise exception 'allocation exceeds balance';
  end if;
  insert into audit_log (action, entity, entity_id, detail) values ('payment', 'payments', pay.id, to_jsonb(pay));
  return pay;
end $$;

create function void_payment(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() <> 'owner' then raise exception 'only the owner can void payments'; end if;
  update payments set voided_at = now(), void_reason = p_reason where id = p_id and voided_at is null;
  insert into audit_log (action, entity, entity_id, detail) values ('void', 'payments', p_id, jsonb_build_object('reason', p_reason));
end $$;
