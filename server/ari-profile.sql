-- Single private profile. Never place a parent or device key in source.
create schema ari_private;
revoke all on schema ari_private from public, anon, authenticated;
create table ari_private.devices (
 id uuid primary key default gen_random_uuid(), digest text unique not null,
 label text not null, created timestamptz default now(), owner boolean not null default false
);
create table ari_private.invites (digest text primary key, expires timestamptz not null);
create table ari_private.profile (
 singleton boolean primary key default true check(singleton), revision integer not null default 0,
 cards jsonb, catches jsonb not null default '{"ari":[],"physical":[],"stuffies":[]}'
);
insert into ari_private.profile default values;
alter table ari_private.devices enable row level security;
alter table ari_private.invites enable row level security;
alter table ari_private.profile enable row level security;
revoke all on all tables in schema ari_private from public, anon, authenticated;

create function public.ari_device(token text, action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 d text; is_parent boolean; p ari_private.profile%rowtype;
 category text; merged jsonb; incoming jsonb; conflict boolean := false;
begin
 if token is null or token !~ '^[0-9a-f]{64}$' or jsonb_typeof(payload) is distinct from 'object'
 then raise insufficient_privilege; end if;
 d := encode(sha256(convert_to(token,'UTF8')),'hex');
 if action='join' then
   delete from ari_private.invites where digest=encode(sha256(convert_to(payload->>'code','UTF8')),'hex') and expires>now();
   if not found then raise insufficient_privilege; end if;
   insert into ari_private.devices (digest,label) values (d,left(coalesce(payload->>'label','Device'),60));
   return '{"ok":true}'::jsonb;
 end if;
 select owner into is_parent from ari_private.devices where digest=d for share;
 if not found then raise insufficient_privilege; end if;
 if action='sync' then
   select * into p from ari_private.profile where singleton for update;
   foreach category in array array['ari','physical','stuffies'] loop
     incoming := coalesce(payload->'catches'->category,'[]'::jsonb);
     if jsonb_array_length(incoming)>5000 then raise exception 'Too many finds'; end if;
     select coalesce(jsonb_agg(distinct v order by v),'[]'::jsonb) into merged
       from jsonb_array_elements_text((p.catches->category)||incoming) as a(v)
       where length(v) between 1 and 160;
     p.catches := jsonb_set(p.catches,array[category],merged);
   end loop;
   if jsonb_typeof(payload->'cards')='array' then
     if (payload->>'revision')::integer is distinct from p.revision then conflict := true;
     else
       incoming := payload->'cards';
       if jsonb_array_length(incoming) not between 1 and 2500 or octet_length(incoming::text)>5000000
         or position('data:image/' in lower(incoming::text))>0
         or (select count(distinct c->>'id') from jsonb_array_elements(incoming) as t(c))<>jsonb_array_length(incoming)
       then raise exception 'Invalid inventory'; end if;
       if p.cards is distinct from incoming then p.cards := incoming; p.revision := p.revision+1; end if;
     end if;
   end if;
   update ari_private.profile set cards=p.cards,revision=p.revision,catches=p.catches
     where singleton and (cards,revision,catches) is distinct from (p.cards,p.revision,p.catches);
   return jsonb_build_object('revision',p.revision,'catches',p.catches,'conflict',conflict,
     'cards',case when p.revision is distinct from (payload->>'revision')::integer then p.cards end);
 end if;
 if not is_parent then raise insufficient_privilege; end if;
 if action='devices' then
   return jsonb_build_object('devices',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'created',created) order by created),'[]'::jsonb) from ari_private.devices where not owner));
 elsif action='revoke' then
   delete from ari_private.devices where id=(payload->>'id')::uuid and not owner;
 elsif action='invite' and payload->>'digest' ~ '^[0-9a-f]{64}$' then
   delete from ari_private.invites where expires is not null;
   insert into ari_private.invites values (payload->>'digest',now()+interval '10 minutes');
 elsif action='enroll' and payload->>'digest' ~ '^[0-9a-f]{64}$' then
   insert into ari_private.devices (digest,label) values (payload->>'digest',left(coalesce(payload->>'label','Device'),60));
 else raise insufficient_privilege;
 end if;
 return '{"ok":true}'::jsonb;
end $$;
revoke all on function public.ari_device(text,text,jsonb) from public,authenticated,anon;
grant execute on function public.ari_device(text,text,jsonb) to anon;
