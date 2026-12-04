-- Instrument types the lab calibrates (Unit Under Calibration). ids look like U-A01 or U101.
create table if not exists public.uuc_registry (
  id          text primary key,
  description text not null,
  sub_type    text not null default ''
);
