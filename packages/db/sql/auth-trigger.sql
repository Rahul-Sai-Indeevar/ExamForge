-- ---------------------------------------------------------------------------
-- Auth wiring: profiles follow auth.users, and a trigger creates a profile
-- on every signup. Safe to re-run.
-- ---------------------------------------------------------------------------

-- Cascade profile deletion when the auth user is deleted.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_id_fkey'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_id_fkey
      foreign key (id) references auth.users (id) on delete cascade;
  end if;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  fallback_display text;
begin
  base_username := lower(
    regexp_replace(
      coalesce(
        nullif(new.raw_user_meta_data ->> 'username', ''),
        split_part(coalesce(new.email, 'user'), '@', 1)
      ),
      '[^a-zA-Z0-9_]',
      '',
      'g'
    )
  );

  if base_username = '' then
    base_username := 'user';
  end if;

  fallback_display := coalesce(
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    initcap(split_part(coalesce(new.email, 'Student'), '@', 1)),
    'Student'
  );

  begin
    insert into public.profiles (id, username, display_name)
    values (
      new.id,
      left(base_username, 30),
      fallback_display
    )
    on conflict (id) do nothing;
  exception
    when unique_violation then
      insert into public.profiles (id, username, display_name)
      values (
        new.id,
        left(base_username, 24) || '_' || substr(replace(new.id::text, '-', ''), 1, 10),
        fallback_display
      )
      on conflict (id) do nothing;
  end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
