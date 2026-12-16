begin;

-- A worker's update may come from an older app carrying only its own photos.
-- Merge under the task row lock so concurrent updates use the latest stored array.
create function private.keep_task_submission_photos()
returns trigger language plpgsql set search_path = '' as $$
begin
  select coalesce(array_agg(photo order by first_position), '{}'::text[])
  into new.completion_photos
  from (
    select photo, min(position) as first_position
    from unnest(coalesce(old.completion_photos, '{}'::text[]) ||
      coalesce(new.completion_photos, '{}'::text[])) with ordinality as items(photo, position)
    where nullif(btrim(photo), '') is not null
    group by photo
  ) as photos;
  return new;
end;
$$;

revoke all on function private.keep_task_submission_photos() from public, anon, authenticated;

create trigger keep_task_submission_photos
before update of completion_photos on public.site_tasks
for each row when (
  new.status = 'concluida_funcionario'
  and new.completion_photos is distinct from old.completion_photos
)
execute function private.keep_task_submission_photos();

-- Older builds used these descriptions for sessions inferred from allocation time.
create function private.reject_allocation_work_session()
returns trigger language plpgsql set search_path = '' as $$
declare session_notes text := btrim(split_part(coalesce(new.description, ''), '<!--CASTELLO_SESS_META:', 1), E' \n\r\t');
begin
  if session_notes like 'Sessão concluída antes da transferência para %'
    or session_notes ~ '^Turno (cumprido|finalizado) das [0-9]{2}:[0-9]{2} às [0-9]{2}:[0-9]{2} [(][0-9]+([.][0-9]+)?h([)] antes da deslocação para .+| trabalhadas no local[)])$'
  then
    raise exception 'Registe as horas trabalhadas através das picagens ou de uma jornada manual.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function private.reject_allocation_work_session() from public, anon, authenticated;

create trigger reject_allocation_work_session
before insert on public.site_work_sessions
for each row execute function private.reject_allocation_work_session();

commit;
