alter table public.user_preferences
  add column if not exists language text
  constraint user_preferences_language_format
  check (length(language) <= 35 and language ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');

comment on column public.user_preferences.language is
  'Preferred interface locale for this profile. NULL uses the application default.';
