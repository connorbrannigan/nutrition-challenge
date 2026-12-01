import { type Kysely, sql } from 'kysely';

// Row-level security: the central tenant boundary (research R7, constitution Principle III).
// The roles app_user and app_platform are created by docker/postgres/init/01-roles.sh, so no
// passwords live in migrations. app_user is always subject to these policies; app_platform
// bypasses them and is used only by apps/api/src/platform.
//
// Per-transaction settings (set by apps/api/src/db/scope.ts):
//   app.person_id — the signed-in person
//   app.gym_id    — the gym in the request path, after the membership check

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE FUNCTION app_person_id() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('app.person_id', true), '')::uuid $$;
    CREATE FUNCTION app_gym_id() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT nullif(current_setting('app.gym_id', true), '')::uuid $$;

    GRANT USAGE ON SCHEMA public TO app_user, app_platform;

    -- Platform role: full data access (RLS bypassed by the role attribute).
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_platform;
    GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_platform;

    -- App role: column-level grants on people keep password hashes out of reach of any
    -- query that reads other people's profiles (FR-031). Verifying a password goes through
    -- the platform module.
    GRANT SELECT ON gyms TO app_user;
    GRANT SELECT (id, email, first_name, last_name, email_confirmed_at, is_orchestrator,
                  last_gym_id, signup_source, created_at, updated_at) ON people TO app_user;
    GRANT UPDATE (email, first_name, last_name, password_hash, last_gym_id, updated_at)
      ON people TO app_user;
    GRANT DELETE ON people TO app_user;
    GRANT SELECT, INSERT, UPDATE, DELETE
      ON memberships, invitations, join_links, join_requests, sessions, email_tokens TO app_user;
    -- auth_attempts: platform only (written before anyone is signed in).

    ALTER TABLE gyms ENABLE ROW LEVEL SECURITY;
    ALTER TABLE gyms FORCE ROW LEVEL SECURITY;
    ALTER TABLE people ENABLE ROW LEVEL SECURITY;
    ALTER TABLE people FORCE ROW LEVEL SECURITY;
    ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
    ALTER TABLE memberships FORCE ROW LEVEL SECURITY;
    ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
    ALTER TABLE invitations FORCE ROW LEVEL SECURITY;
    ALTER TABLE join_links ENABLE ROW LEVEL SECURITY;
    ALTER TABLE join_links FORCE ROW LEVEL SECURITY;
    ALTER TABLE join_requests ENABLE ROW LEVEL SECURITY;
    ALTER TABLE join_requests FORCE ROW LEVEL SECURITY;
    ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE sessions FORCE ROW LEVEL SECURITY;
    ALTER TABLE email_tokens ENABLE ROW LEVEL SECURITY;
    ALTER TABLE email_tokens FORCE ROW LEVEL SECURITY;
    ALTER TABLE auth_attempts ENABLE ROW LEVEL SECURITY;
    ALTER TABLE auth_attempts FORCE ROW LEVEL SECURITY;

    -- Memberships: the current gym's rows, plus the person's own rows (to list their gyms
    -- and to leave a gym). New rows only in the current gym.
    CREATE POLICY memberships_access ON memberships TO app_user
      USING (gym_id = app_gym_id() OR person_id = app_person_id())
      WITH CHECK (gym_id = app_gym_id());

    -- Gyms: the current gym and gyms the person belongs to.
    CREATE POLICY gyms_read ON gyms FOR SELECT TO app_user
      USING (id = app_gym_id() OR EXISTS (
        SELECT 1 FROM memberships m WHERE m.gym_id = gyms.id AND m.person_id = app_person_id()));

    -- People: yourself; and, for admins in a gym, its members and confirmed pending requesters
    -- (FR-031). Only yourself for changes.
    CREATE POLICY people_read ON people FOR SELECT TO app_user
      USING (
        id = app_person_id()
        OR EXISTS (SELECT 1 FROM memberships m
                   WHERE m.person_id = people.id AND m.gym_id = app_gym_id())
        OR (email_confirmed_at IS NOT NULL AND EXISTS (
              SELECT 1 FROM join_requests r
              WHERE r.person_id = people.id AND r.gym_id = app_gym_id() AND r.status = 'pending'))
      );
    CREATE POLICY people_update ON people FOR UPDATE TO app_user
      USING (id = app_person_id()) WITH CHECK (id = app_person_id());
    CREATE POLICY people_delete ON people FOR DELETE TO app_user
      USING (id = app_person_id());

    -- Gym-owned tables: the current gym only.
    CREATE POLICY invitations_access ON invitations TO app_user
      USING (gym_id = app_gym_id()) WITH CHECK (gym_id = app_gym_id());
    CREATE POLICY join_links_access ON join_links TO app_user
      USING (gym_id = app_gym_id()) WITH CHECK (gym_id = app_gym_id());

    -- Join requests: the current gym's, plus the person's own (to see their status).
    CREATE POLICY join_requests_access ON join_requests TO app_user
      USING (gym_id = app_gym_id() OR person_id = app_person_id())
      WITH CHECK (gym_id = app_gym_id() OR person_id = app_person_id());

    -- Person-owned tables: your own rows only.
    CREATE POLICY sessions_access ON sessions TO app_user
      USING (person_id = app_person_id()) WITH CHECK (person_id = app_person_id());
    CREATE POLICY email_tokens_access ON email_tokens TO app_user
      USING (person_id = app_person_id()) WITH CHECK (person_id = app_person_id());
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP POLICY email_tokens_access ON email_tokens;
    DROP POLICY sessions_access ON sessions;
    DROP POLICY join_requests_access ON join_requests;
    DROP POLICY join_links_access ON join_links;
    DROP POLICY invitations_access ON invitations;
    DROP POLICY people_delete ON people;
    DROP POLICY people_update ON people;
    DROP POLICY people_read ON people;
    DROP POLICY gyms_read ON gyms;
    DROP POLICY memberships_access ON memberships;
    ALTER TABLE gyms DISABLE ROW LEVEL SECURITY;
    ALTER TABLE people DISABLE ROW LEVEL SECURITY;
    ALTER TABLE memberships DISABLE ROW LEVEL SECURITY;
    ALTER TABLE invitations DISABLE ROW LEVEL SECURITY;
    ALTER TABLE join_links DISABLE ROW LEVEL SECURITY;
    ALTER TABLE join_requests DISABLE ROW LEVEL SECURITY;
    ALTER TABLE sessions DISABLE ROW LEVEL SECURITY;
    ALTER TABLE email_tokens DISABLE ROW LEVEL SECURITY;
    ALTER TABLE auth_attempts DISABLE ROW LEVEL SECURITY;
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM app_user, app_platform;
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM app_platform;
    REVOKE USAGE ON SCHEMA public FROM app_user, app_platform;
    DROP FUNCTION app_gym_id();
    DROP FUNCTION app_person_id();
  `.execute(db);
}
