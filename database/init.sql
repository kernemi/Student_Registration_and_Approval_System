-- ===========================================================================
-- P7 Student Registration — database schema (Task 2.1)
--
-- One PostgreSQL schema per service (design.md §4). Applied automatically on
-- first boot of the postgres container via docker-entrypoint-initdb.d (see
-- docker-compose.yml). Files run in alphabetical order: init.sql, seed.sql.
--
-- Cross-schema reads are forbidden except the Report service, which is granted
-- read-only access to the applications + payments schemas through the
-- dedicated `report_reader` role below (documented exception, design.md §2.1).
-- ===========================================================================

BEGIN;

-- --- Extensions ------------------------------------------------------------
-- pgcrypto: crypt()/gen_salt('bf') to generate bcrypt hashes in seed.sql.
-- citext:   case-insensitive email column (design.md §4).
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

-- --- Schemas ---------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS applications;
CREATE SCHEMA IF NOT EXISTS payments;
CREATE SCHEMA IF NOT EXISTS notifications;

-- --- Report service read-only role -----------------------------------------
-- NOLOGIN on purpose: the Report service connects with the application user
-- and issues `SET ROLE report_reader` for report queries, guaranteeing it
-- cannot write. Grants are applied after the tables are created, below.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'report_reader') THEN
    CREATE ROLE report_reader NOLOGIN;
  END IF;
END
$$;

-- --- auth.users ------------------------------------------------------------
CREATE TABLE auth.users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          varchar(100) NOT NULL,
  email         citext       NOT NULL UNIQUE,
  password_hash varchar(100) NOT NULL,                 -- bcrypt (cost 10)
  role          varchar(20)  NOT NULL CHECK (role IN ('student', 'registrar')),
  revoked_at    timestamptz                            -- set on logout (token invalidation)
);

-- --- applications.applications --------------------------------------------
CREATE TABLE applications.applications (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id     uuid         NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status         varchar(20)  NOT NULL DEFAULT 'DRAFT'
                   CHECK (status IN (
                     'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'REJECTED',
                     'RETURNED', 'APPROVED', 'AWAITING_PAYMENT', 'REGISTERED'
                   )),
  department     varchar(80)  NOT NULL,
  semester       varchar(20)  NOT NULL,
  personal_data  jsonb        NOT NULL,                -- zod-validated form payload
  submitted_at   timestamptz,
  updated_at     timestamptz  NOT NULL DEFAULT now(),
  review_comment text                                  -- stored on reject/return (Req 4.4)
);

CREATE INDEX idx_applications_student_id ON applications.applications (student_id);
CREATE INDEX idx_applications_status     ON applications.applications (status);
CREATE INDEX idx_applications_department ON applications.applications (department);

-- --- applications.documents ------------------------------------------------
CREATE TABLE applications.documents (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid         NOT NULL REFERENCES applications.applications(id) ON DELETE CASCADE,
  doc_type       varchar(30)  NOT NULL CHECK (doc_type IN ('transcript', 'id_card', 'other')),
  minio_key      varchar(300) NOT NULL UNIQUE,         -- duplicate detection (Req 3.3)
  type           varchar(10)  NOT NULL CHECK (type IN ('pdf', 'jpg', 'png')),
  size_bytes     integer      NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  uploaded_at    timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX idx_documents_application_id ON applications.documents (application_id);

-- --- payments.fees ---------------------------------------------------------
-- student_id / application_id carry no FK on purpose: the payments schema owns
-- its data and must not depend on the applications/auth schemas (loose
-- coupling, design.md §2.1). One fee per application is enforced by UNIQUE.
CREATE TABLE payments.fees (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id     uuid         NOT NULL,
  application_id uuid         NOT NULL UNIQUE,          -- one fee per application
  amount         numeric(10,2) NOT NULL CHECK (amount > 0),
  description    varchar(200) NOT NULL,
  status         varchar(15)  NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'paid'))
);

CREATE INDEX idx_fees_student_id ON payments.fees (student_id);
CREATE INDEX idx_fees_status     ON payments.fees (status);

-- --- payments.payments -----------------------------------------------------
CREATE TABLE payments.payments (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fee_id    uuid          NOT NULL REFERENCES payments.fees(id) ON DELETE CASCADE,
  reference varchar(64)   NOT NULL UNIQUE,             -- idempotency key (Req 5.4)
  status    varchar(15)   NOT NULL DEFAULT 'initiated'
              CHECK (status IN ('initiated', 'verified', 'rejected')),
  amount    numeric(10,2) NOT NULL CHECK (amount > 0), -- server-side copy
  provider  varchar(20)   NOT NULL CHECK (provider IN ('mock', 'chapa')),
  paid_at   timestamptz
);

CREATE INDEX idx_payments_fee_id ON payments.payments (fee_id);

-- --- notifications.notifications ------------------------------------------
-- user_id has no FK: notifications owns its data (schema-per-service).
CREATE TABLE notifications.notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid         NOT NULL,
  event_id   varchar(64)  NOT NULL UNIQUE,             -- exactly-once dedup (Req 7.3)
  event_type varchar(30)  NOT NULL
               CHECK (event_type IN ('payment.completed', 'application.reviewed')),
  message    text         NOT NULL,
  "read"     boolean      NOT NULL DEFAULT false,
  created_at timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created
  ON notifications.notifications (user_id, created_at DESC);

-- --- Report service: read-only grants (documented exception) ---------------
GRANT USAGE ON SCHEMA applications, payments TO report_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA applications, payments TO report_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA applications, payments
  GRANT SELECT ON TABLES TO report_reader;
-- No INSERT/UPDATE/DELETE grants are given to report_reader anywhere.

COMMIT;
