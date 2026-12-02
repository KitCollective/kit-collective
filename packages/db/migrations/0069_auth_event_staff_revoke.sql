-- 0069_auth_event_staff_revoke
-- A Collector's Auth events show when Staff ended their sessions, as its own kind, so their
-- history does not hide a revoke they did not make. Which Staff account did it is in the Staff
-- audit log, not here.
-- Safe to run again.
-- Down: a value cannot be removed from an enum; leave it.

ALTER TYPE "auth_event_kind" ADD VALUE IF NOT EXISTS 'staff_revoke';
