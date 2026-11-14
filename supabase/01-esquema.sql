-- Esquema de contenido — Fase 1 del Plan V2
-- Proyecto Supabase: zkitgkcrhrnpmajshvdz (región UE)
--
-- Cómo aplicarlo: panel de Supabase → SQL Editor → pegar y ejecutar.
-- Después, sembrar los textos con:  node scripts/sembrar-supabase.js
--
-- Una fila por bloque de texto, una columna por idioma. Para 3 idiomas es más
-- simple que una tabla de traducciones aparte, y el panel puede mostrar los
-- tres uno al lado del otro, que es como se ve si falta una traducción.

create table if not exists contenido (
  clave        text primary key,
  de           text default '',
  en           text default '',
  es           text default '',
  tipo         text not null default 'texto'
                 check (tipo in ('texto', 'html')),
  seccion      text,
  nota         text,
  actualizado  timestamptz not null default now()
);

comment on table  contenido is 'Textos de la web en los 3 idiomas. Una fila por bloque.';
comment on column contenido.clave is 'pagina.seccion.etiqueta, p.ej. index.hero.h1';
comment on column contenido.tipo  is 'texto = se escapa al mostrarlo · html = se inserta tal cual';
comment on column contenido.seccion is 'Agrupación para el panel: "index · HERO"';
comment on column contenido.nota  is 'Ayuda para quien traduce';

create index if not exists contenido_seccion_idx on contenido (seccion);

-- Marca de tiempo automática, para saber qué se tocó y cuándo.
create or replace function contenido_actualizado()
returns trigger language plpgsql as $$
begin
  new.actualizado = now();
  return new;
end $$;

drop trigger if exists contenido_actualizado_trg on contenido;
create trigger contenido_actualizado_trg
  before update on contenido
  for each row execute function contenido_actualizado();

-- Las fotos. Sustituye a uploads/ en la fase 4; el alt va por idioma porque
-- también es contenido que se traduce.
create table if not exists medios (
  id        uuid primary key default gen_random_uuid(),
  ruta      text not null unique,
  alt_de    text default '',
  alt_en    text default '',
  alt_es    text default '',
  ancho     int,
  alto      int,
  subido    timestamptz not null default now()
);

-- ============================ RLS ============================
-- La barrera de verdad está aquí, no en el código del servidor: lee cualquiera,
-- escribe solo quien ha iniciado sesión.

alter table contenido enable row level security;
alter table medios    enable row level security;

drop policy if exists "contenido lectura publica" on contenido;
create policy "contenido lectura publica"
  on contenido for select
  using (true);

drop policy if exists "contenido escritura autenticada" on contenido;
create policy "contenido escritura autenticada"
  on contenido for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "medios lectura publica" on medios;
create policy "medios lectura publica"
  on medios for select
  using (true);

drop policy if exists "medios escritura autenticada" on medios;
create policy "medios escritura autenticada"
  on medios for all
  to authenticated
  using (true)
  with check (true);
