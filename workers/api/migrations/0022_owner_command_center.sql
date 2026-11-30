-- 0022_owner_command_center.sql: Moderasi akun user & radar insiden sistem (Owner Command Cockpit)
-- Database tujuan: fiezel-core (CORE_DB)

CREATE TABLE IF NOT EXISTS account_moderation (
  sub TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'active',
  reason TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  updated_by TEXT NOT NULL DEFAULT 'owner'
);

-- DIPAKAI OLEH: workers/api/route-owner-users.js countBlockedModeratedUsers()
--   'SELECT COUNT(*) AS c FROM account_moderation WHERE status = ?1'
CREATE INDEX IF NOT EXISTS ix_account_moderation_status ON account_moderation (status, updated_at);

CREATE TABLE IF NOT EXISTS system_incident_log (
  id TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  source TEXT NOT NULL,
  severity TEXT NOT NULL,
  code TEXT NOT NULL,
  route TEXT NOT NULL DEFAULT '',
  build TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  occurrences INTEGER NOT NULL DEFAULT 1,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  resolved_at INTEGER
);

-- DIPAKAI OLEH: workers/api/route-owner-cockpit.js recordSystemIncident()
--   'SELECT id, occurrences FROM system_incident_log WHERE fingerprint = ?1 LIMIT 1'
CREATE UNIQUE INDEX IF NOT EXISTS ux_system_incident_fp ON system_incident_log (fingerprint);

-- DIPAKAI OLEH: workers/api/route-owner-cockpit.js listSystemIncidents()
--   'SELECT id, fingerprint, source, severity, code, route, build, message, occurrences, first_at, last_at, resolved_at FROM system_incident_log WHERE resolved_at IS NULL ORDER BY last_at DESC LIMIT ?1'
CREATE INDEX IF NOT EXISTS ix_system_incident_open ON system_incident_log (resolved_at, last_at DESC);
