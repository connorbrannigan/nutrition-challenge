import { type Kysely, sql } from 'kysely';

// Tables, constraints and indexes from specs/001-tenant-user-accounts/data-model.md
// (FR-001, FR-006, FR-007, FR-028). Row-level security is added in 0002_rls.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE EXTENSION IF NOT EXISTS citext;
    CREATE EXTENSION IF NOT EXISTS pgcrypto;

    CREATE TYPE gym_status AS ENUM ('active', 'inactive');
    CREATE TYPE gym_role AS ENUM ('admin', 'participant');
    CREATE TYPE signup_source AS ENUM ('invitation', 'join_link', 'bootstrap');
    CREATE TYPE invitation_status AS ENUM ('pending', 'accepted', 'declined', 'revoked');
    CREATE TYPE join_request_status AS ENUM ('pending', 'approved', 'rejected');
    CREATE TYPE email_token_purpose AS ENUM ('password_reset', 'email_confirmation', 'email_change');
    CREATE TYPE auth_attempt_kind AS ENUM ('sign_in_failure', 'reset_request');

    CREATE TABLE gyms (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 100),
      status gym_status NOT NULL DEFAULT 'active',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX gyms_name_unique ON gyms (lower(name));

    CREATE TABLE people (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email citext NOT NULL UNIQUE CHECK (char_length(email) <= 254),
      first_name text NOT NULL
        CHECK (first_name = btrim(first_name) AND char_length(first_name) BETWEEN 1 AND 100),
      last_name text NOT NULL
        CHECK (last_name = btrim(last_name) AND char_length(last_name) BETWEEN 1 AND 100),
      password_hash text NOT NULL,
      email_confirmed_at timestamptz,
      is_orchestrator boolean NOT NULL DEFAULT false,
      last_gym_id uuid REFERENCES gyms (id) ON DELETE SET NULL,
      signup_source signup_source NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE memberships (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      gym_id uuid NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
      person_id uuid NOT NULL REFERENCES people (id) ON DELETE CASCADE,
      role gym_role NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (gym_id, person_id)
    );
    CREATE INDEX memberships_person ON memberships (person_id);

    CREATE TABLE invitations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      gym_id uuid NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
      email citext NOT NULL CHECK (char_length(email) <= 254),
      role gym_role NOT NULL,
      token_hash bytea NOT NULL UNIQUE,
      invited_by uuid REFERENCES people (id) ON DELETE SET NULL,
      status invitation_status NOT NULL DEFAULT 'pending',
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      responded_at timestamptz
    );
    CREATE UNIQUE INDEX invitations_one_pending ON invitations (gym_id, email)
      WHERE status = 'pending';
    CREATE INDEX invitations_email ON invitations (email);

    CREATE TABLE join_links (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      gym_id uuid NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
      token_hash bytea NOT NULL UNIQUE,
      created_by uuid REFERENCES people (id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      disabled_at timestamptz
    );
    CREATE UNIQUE INDEX join_links_one_active ON join_links (gym_id) WHERE disabled_at IS NULL;

    CREATE TABLE join_requests (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      gym_id uuid NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
      person_id uuid NOT NULL REFERENCES people (id) ON DELETE CASCADE,
      status join_request_status NOT NULL DEFAULT 'pending',
      decided_by uuid REFERENCES people (id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      decided_at timestamptz
    );
    CREATE UNIQUE INDEX join_requests_one_pending ON join_requests (gym_id, person_id)
      WHERE status = 'pending';
    CREATE INDEX join_requests_person ON join_requests (person_id);

    CREATE TABLE sessions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      person_id uuid NOT NULL REFERENCES people (id) ON DELETE CASCADE,
      token_hash bytea NOT NULL UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now(),
      last_seen_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX sessions_person ON sessions (person_id);

    CREATE TABLE email_tokens (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      person_id uuid NOT NULL REFERENCES people (id) ON DELETE CASCADE,
      purpose email_token_purpose NOT NULL,
      token_hash bytea NOT NULL UNIQUE,
      new_email citext CHECK (char_length(new_email) <= 254),
      expires_at timestamptz NOT NULL,
      used_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      CHECK ((purpose = 'email_change') = (new_email IS NOT NULL))
    );
    CREATE INDEX email_tokens_person ON email_tokens (person_id, purpose);

    CREATE TABLE auth_attempts (
      id bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
      kind auth_attempt_kind NOT NULL,
      email citext NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX auth_attempts_lookup ON auth_attempts (kind, email, created_at);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    DROP TABLE auth_attempts, email_tokens, sessions, join_requests, join_links, invitations,
      memberships, people, gyms;
    DROP TYPE auth_attempt_kind, email_token_purpose, join_request_status, invitation_status,
      signup_source, gym_role, gym_status;
  `.execute(db);
}
