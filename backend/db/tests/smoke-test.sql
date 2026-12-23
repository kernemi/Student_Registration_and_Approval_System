-- ===========================================================================
-- UniFlow - database smoke test
--
-- Run AFTER init.sql and seed.sql against a disposable Postgres. Verifies:
--   1. seed row counts and status coverage
--   2. passwords are bcrypt hashes (not plaintext)
--   3. report_reader has read-only access to applications + payments only
--   4. every important CHECK / UNIQUE / FK constraint rejects bad data
--
-- Invoke with psql and ON_ERROR_STOP, e.g.:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/tests/smoke-test.sql
-- A failed assertion raises an exception, which makes psql exit non-zero.
-- ===========================================================================

\set ON_ERROR_STOP on

-- --- 1. Seed row counts ----------------------------------------------------
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM auth.users;
  IF n <> 8 THEN RAISE EXCEPTION 'auth.users: expected 8 rows, got %', n; END IF;

  SELECT count(*) INTO n FROM applications.applications;
  IF n <> 11 THEN RAISE EXCEPTION 'applications: expected 11 rows, got %', n; END IF;

  SELECT count(DISTINCT status) INTO n FROM applications.applications;
  IF n <> 8 THEN RAISE EXCEPTION 'applications: expected 8 distinct statuses, got %', n; END IF;

  SELECT count(*) INTO n FROM applications.documents;
  IF n <> 4 THEN RAISE EXCEPTION 'documents: expected 4 rows, got %', n; END IF;

  SELECT count(*) INTO n FROM payments.fees;
  IF n <> 3 THEN RAISE EXCEPTION 'fees: expected 3 rows, got %', n; END IF;

  SELECT count(*) INTO n FROM payments.payments;
  IF n <> 1 THEN RAISE EXCEPTION 'payments: expected 1 row, got %', n; END IF;

  SELECT count(*) INTO n FROM notifications.notifications;
  IF n <> 2 THEN RAISE EXCEPTION 'notifications: expected 2 rows, got %', n; END IF;

  -- 4 students + 2 registrars + 1 admin + 1 it
  SELECT count(*) INTO n FROM auth.users WHERE role = 'student';
  IF n <> 4 THEN RAISE EXCEPTION 'expected 4 students, got %', n; END IF;
  SELECT count(*) INTO n FROM auth.users WHERE role = 'registrar';
  IF n <> 2 THEN RAISE EXCEPTION 'expected 2 registrars, got %', n; END IF;
  SELECT count(*) INTO n FROM auth.users WHERE role = 'admin';
  IF n <> 1 THEN RAISE EXCEPTION 'expected 1 admin, got %', n; END IF;
  SELECT count(*) INTO n FROM auth.users WHERE role = 'it';
  IF n <> 1 THEN RAISE EXCEPTION 'expected 1 it, got %', n; END IF;
END
$$;

-- --- 2. Passwords are bcrypt, never plaintext ------------------------------
DO $$
DECLARE h text;
BEGIN
  SELECT password_hash INTO h FROM auth.users WHERE email = 'student1@example.com';
  IF h IS NULL THEN RAISE EXCEPTION 'seed user student1 missing'; END IF;
  IF h = 'password123' THEN RAISE EXCEPTION 'password stored in plaintext'; END IF;
  IF h !~ '^\$2[aby]\$' THEN RAISE EXCEPTION 'password_hash is not bcrypt: %', h; END IF;
END
$$;

-- --- 3. report_reader privileges (read-only, applications + payments only) --
DO $$
BEGIN
  IF NOT has_table_privilege('report_reader', 'applications.applications', 'SELECT') THEN
    RAISE EXCEPTION 'report_reader lacks SELECT on applications.applications';
  END IF;
  IF NOT has_table_privilege('report_reader', 'payments.fees', 'SELECT') THEN
    RAISE EXCEPTION 'report_reader lacks SELECT on payments.fees';
  END IF;
  IF has_table_privilege('report_reader', 'applications.applications', 'INSERT') THEN
    RAISE EXCEPTION 'report_reader must not INSERT';
  END IF;
  IF has_table_privilege('report_reader', 'payments.payments', 'UPDATE') THEN
    RAISE EXCEPTION 'report_reader must not UPDATE';
  END IF;
  IF has_table_privilege('report_reader', 'auth.users', 'SELECT') THEN
    RAISE EXCEPTION 'report_reader must not read auth.users (cross-schema leak)';
  END IF;
END
$$;

-- --- 4. Constraint rejections ----------------------------------------------
-- Each block inserts data that MUST be rejected. If the insert unexpectedly
-- succeeds, the following RAISE (SQLSTATE P0001) is not caught by the handler
-- and aborts the script, failing the test.

-- invalid role
DO $$
BEGIN
  INSERT INTO auth.users (name, email, password_hash, role)
  VALUES ('Bad Role', 'bad-role@example.com', 'x', 'superadmin');
  RAISE EXCEPTION 'CHECK users.role accepted an invalid role';
EXCEPTION WHEN check_violation THEN NULL;
END
$$;

-- invalid application status
DO $$
BEGIN
  INSERT INTO applications.applications (student_id, status, department, semester, personal_data)
  VALUES ('11111111-1111-4111-8111-111111111111', 'BOGUS', 'X', '2026-Fall', '{}'::jsonb);
  RAISE EXCEPTION 'CHECK applications.status accepted an invalid status';
EXCEPTION WHEN check_violation THEN NULL;
END
$$;

-- application FK to a non-existent student
DO $$
BEGIN
  INSERT INTO applications.applications (student_id, status, department, semester, personal_data)
  VALUES ('00000000-0000-4000-8000-000000000000', 'DRAFT', 'X', '2026-Fall', '{}'::jsonb);
  RAISE EXCEPTION 'FK applications.student_id accepted a missing user';
EXCEPTION WHEN foreign_key_violation THEN NULL;
END
$$;

-- invalid document type
DO $$
BEGIN
  INSERT INTO applications.documents (application_id, doc_type, minio_key, type, size_bytes)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000002', 'transcript', 'documents/bad/type.exe', 'exe', 10);
  RAISE EXCEPTION 'CHECK documents.type accepted .exe';
EXCEPTION WHEN check_violation THEN NULL;
END
$$;

-- oversized document (> 5 MB)
DO $$
BEGIN
  INSERT INTO applications.documents (application_id, doc_type, minio_key, type, size_bytes)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000002', 'transcript', 'documents/bad/oversize.pdf', 'pdf', 5242881);
  RAISE EXCEPTION 'CHECK documents.size_bytes accepted > 5 MB';
EXCEPTION WHEN check_violation THEN NULL;
END
$$;

-- duplicate minio_key
DO $$
BEGIN
  INSERT INTO applications.documents (application_id, doc_type, minio_key, type, size_bytes)
  VALUES ('aaaaaaaa-0000-4000-8000-000000000002', 'transcript', 'documents/a2/transcript.pdf', 'pdf', 1024);
  RAISE EXCEPTION 'UNIQUE documents.minio_key accepted a duplicate';
EXCEPTION WHEN unique_violation THEN NULL;
END
$$;

-- non-positive fee amount
DO $$
BEGIN
  INSERT INTO payments.fees (student_id, application_id, amount, description)
  VALUES ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-000000000001', 0, 'zero fee');
  RAISE EXCEPTION 'CHECK fees.amount accepted zero';
EXCEPTION WHEN check_violation THEN NULL;
END
$$;

-- duplicate fee per application
DO $$
BEGIN
  INSERT INTO payments.fees (student_id, application_id, amount, description)
  VALUES ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-0000-4000-8000-000000000005', 1500, 'second fee');
  RAISE EXCEPTION 'UNIQUE fees.application_id accepted a second fee';
EXCEPTION WHEN unique_violation THEN NULL;
END
$$;

-- invalid payment provider
DO $$
BEGIN
  INSERT INTO payments.payments (fee_id, reference, status, amount, provider)
  VALUES ('ffffffff-0000-4000-8000-000000000001', 'BAD-PROVIDER', 'initiated', 1500, 'paypal');
  RAISE EXCEPTION 'CHECK payments.provider accepted paypal';
EXCEPTION WHEN check_violation THEN NULL;
END
$$;

-- duplicate payment reference (idempotency key)
DO $$
BEGIN
  INSERT INTO payments.payments (fee_id, reference, status, amount, provider)
  VALUES ('ffffffff-0000-4000-8000-000000000001', 'MOCK-2026-0001', 'initiated', 1500, 'mock');
  RAISE EXCEPTION 'UNIQUE payments.reference accepted a duplicate';
EXCEPTION WHEN unique_violation THEN NULL;
END
$$;

-- invalid notification event_type
DO $$
BEGIN
  INSERT INTO notifications.notifications (user_id, event_id, event_type, message)
  VALUES ('11111111-1111-4111-8111-111111111111', 'evt-bad', 'made.up', 'x');
  RAISE EXCEPTION 'CHECK notifications.event_type accepted an invalid type';
EXCEPTION WHEN check_violation THEN NULL;
END
$$;

-- duplicate notification event_id (dedup key)
DO $$
BEGIN
  INSERT INTO notifications.notifications (user_id, event_id, event_type, message)
  VALUES ('11111111-1111-4111-8111-111111111111', 'evt-0007-payment-completed',
          'payment.completed', 'duplicate');
  RAISE EXCEPTION 'UNIQUE notifications.event_id accepted a duplicate';
EXCEPTION WHEN unique_violation THEN NULL;
END
$$;

-- duplicate email is rejected case-insensitively (citext)
DO $$
BEGIN
  INSERT INTO auth.users (name, email, password_hash, role)
  VALUES ('Duplicate Email', 'STUDENT1@EXAMPLE.COM', 'x', 'student');
  RAISE EXCEPTION 'UNIQUE users.email accepted a case-variant duplicate';
EXCEPTION WHEN unique_violation THEN NULL;
END
$$;

\echo 'database smoke test passed'



