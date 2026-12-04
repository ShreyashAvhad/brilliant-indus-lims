-- Reference ("master") instruments the lab calibrates against. ids look like M-A01 or M101.
-- Dates are stored as text (dd.mm.yyyy) exactly as the lab's register has them.
create table if not exists public.master_fullnfinal (
  id             text primary key,
  sr_no          integer not null unique,
  equipment_name text,
  owned_status   text,
  model_no       text,
  type           text,
  year           text,
  serial_no      text,
  id_no          text,
  range          text,
  accuracy       text,
  cal_date       text,
  due_date       text,
  cal_agency     text
);
