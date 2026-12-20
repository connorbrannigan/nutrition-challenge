import { type Kysely, sql } from 'kysely';

// Tables, checks and grants from specs/002-super-admin/data-model.md and research.md R11.
// The checks repeat the code's rules so a bug can't store a bad row.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE super_admins (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      first_name text NOT NULL
        CHECK (char_length(first_name) BETWEEN 1 AND 100 AND first_name = btrim(first_name)),
      last_name text NOT NULL
        CHECK (char_length(last_name) BETWEEN 1 AND 100 AND last_name = btrim(last_name)),
      email text NOT NULL UNIQUE
        CHECK (char_length(email) <= 254 AND email = lower(btrim(email))),
      password_hash text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE super_admin_sessions (
      token_hash bytea PRIMARY KEY,
      super_admin_id uuid NOT NULL REFERENCES super_admins (id) ON DELETE CASCADE,
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL
    );
    CREATE INDEX super_admin_sessions_super_admin_id ON super_admin_sessions (super_admin_id);

    CREATE TABLE sign_in_failures (
      key_hash bytea NOT NULL,
      failed_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX sign_in_failures_key_hash_failed_at ON sign_in_failures (key_hash, failed_at);

    CREATE TABLE gyms (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL
        CHECK (char_length(name) BETWEEN 1 AND 100 AND name = btrim(name) AND name IS NFC NORMALIZED),
      created_at timestamptz NOT NULL DEFAULT now(),
      removed_at timestamptz
    );
    CREATE UNIQUE INDEX gyms_name_unique ON gyms (lower(name));

    -- changed_by has no foreign key, so the record outlives the super-admin's account (FR-021).
    CREATE TABLE gym_state_changes (
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      gym_id uuid NOT NULL REFERENCES gyms (id),
      changed_by uuid NOT NULL,
      old_state text CHECK (old_state IN ('active', 'removed')),
      new_state text NOT NULL CHECK (new_state IN ('active', 'removed')),
      changed_at timestamptz NOT NULL DEFAULT now(),
      CHECK (old_state IS DISTINCT FROM new_state)
    );
    CREATE INDEX gym_state_changes_gym_id_changed_at ON gym_state_changes (gym_id, changed_at);

    GRANT SELECT, INSERT, UPDATE, DELETE ON super_admins TO app_user;
    GRANT SELECT, INSERT, DELETE ON super_admin_sessions TO app_user;
    GRANT SELECT, INSERT, DELETE ON sign_in_failures TO app_user;
    -- No DELETE: removed gyms are kept (FR-014). Insert and read only: the log is append-only.
    GRANT SELECT, INSERT, UPDATE ON gyms TO app_user;
    GRANT SELECT, INSERT ON gym_state_changes TO app_user;
  `.execute(db);
}
