begin;
update private.access_rollout set enabled=false where singleton;
update public.company_invitations set revoked_at=now() where accepted_at is null and revoked_at is null;
commit;
