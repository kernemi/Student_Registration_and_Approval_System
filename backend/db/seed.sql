-- ===========================================================================
-- UniFlow - synthetic seed data
--
-- Runs once after init.sql via docker-entrypoint-initdb.d. All data is
-- synthetic. Passwords are bcrypt hashes generated here by
-- pgcrypto's crypt(..., gen_salt('bf', 10)) — never stored in plaintext.
--
-- Demo credentials (password is the same for every seeded account):
--   student1@example.com   / password123   (student, owns 7 applications)
--   student2@example.com   / password123   (student, owns 2 applications)
--   student3@example.com   / password123   (student, Kernemi Kidane, owns 1 application)
--   student4@example.com   / password123   (student, Lidiya Abebe, owns 1 application)
--   registrar@example.com  / password123   (registrar)
--   registrar2@example.com / password123   (registrar)
--   admin@example.com      / password123   (admin)
--   it@example.com         / password123   (it)
-- ===========================================================================

BEGIN;

-- --- Users (4 students + 2 registrars + 1 admin + 1 IT) --------------------
INSERT INTO auth.users (id, name, email, password_hash, role) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Abebe Bikila',   'student1@example.com',
   crypt('password123', gen_salt('bf', 10)), 'student'),
  ('22222222-2222-4222-8222-222222222222', 'Sara Tesfaye',   'student2@example.com',
   crypt('password123', gen_salt('bf', 10)), 'student'),
  ('44444444-4444-4444-8444-444444444444', 'Kernemi Kidane', 'student3@example.com',
   crypt('password123', gen_salt('bf', 10)), 'student'),
  ('55555555-5555-4555-8555-555555555555', 'Lidiya Abebe',   'student4@example.com',
   crypt('password123', gen_salt('bf', 10)), 'student'),
  ('33333333-3333-4333-8333-333333333333', 'Registrar Ruth', 'registrar@example.com',
   crypt('password123', gen_salt('bf', 10)), 'registrar'),
  ('77777777-7777-4777-8777-777777777777', 'Registrar Daniel', 'registrar2@example.com',
   crypt('password123', gen_salt('bf', 10)), 'registrar'),
  ('66666666-6666-4666-8666-666666666666', 'System Admin',   'admin@example.com',
   crypt('password123', gen_salt('bf', 10)), 'admin'),
  ('88888888-8888-4888-8888-888888888888', 'IT Support',     'it@example.com',
   crypt('password123', gen_salt('bf', 10)), 'it');

-- --- Applications (all 8 statuses represented) -----------------------------
INSERT INTO applications.applications
  (id, student_id, status, department, semester, personal_data,
   submitted_at, review_comment)
VALUES
  ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'DRAFT', 'Software Engineering', '2026-Fall',
   '{"first_name":"Abebe","last_name":"Bikila","phone":"+251900000001","address":"Addis Ababa"}'::jsonb,
   NULL, NULL),

  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'SUBMITTED', 'Software Engineering', '2026-Fall',
   '{"first_name":"Abebe","last_name":"Bikila","phone":"+251900000001","address":"Addis Ababa"}'::jsonb,
   now() - interval '2 days', NULL),

  ('aaaaaaaa-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
   'UNDER_REVIEW', 'Software Engineering', '2026-Fall',
   '{"first_name":"Abebe","last_name":"Bikila","phone":"+251900000001","address":"Addis Ababa"}'::jsonb,
   now() - interval '3 days', NULL),

  ('aaaaaaaa-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
   'RETURNED', 'Computer Science', '2026-Fall',
   '{"first_name":"Abebe","last_name":"Bikila","phone":"+251900000001","address":"Addis Ababa"}'::jsonb,
   now() - interval '4 days', 'Please attach a clearer copy of your transcript.'),

  ('aaaaaaaa-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111',
   'APPROVED', 'Computer Science', '2026-Fall',
   '{"first_name":"Abebe","last_name":"Bikila","phone":"+251900000001","address":"Addis Ababa"}'::jsonb,
   now() - interval '5 days', NULL),

  ('aaaaaaaa-0000-4000-8000-000000000006', '11111111-1111-4111-8111-111111111111',
   'AWAITING_PAYMENT', 'Computer Science', '2026-Fall',
   '{"first_name":"Abebe","last_name":"Bikila","phone":"+251900000001","address":"Addis Ababa"}'::jsonb,
   now() - interval '6 days', NULL),

  ('aaaaaaaa-0000-4000-8000-000000000007', '11111111-1111-4111-8111-111111111111',
   'REGISTERED', 'Computer Science', '2026-Fall',
   '{"first_name":"Abebe","last_name":"Bikila","phone":"+251900000001","address":"Addis Ababa"}'::jsonb,
   now() - interval '10 days', NULL),

  ('aaaaaaaa-0000-4000-8000-000000000008', '22222222-2222-4222-8222-222222222222',
   'SUBMITTED', 'Electrical Engineering', '2026-Fall',
   '{"first_name":"Sara","last_name":"Tesfaye","phone":"+251900000002","address":"Bahir Dar"}'::jsonb,
   now() - interval '1 day', NULL),

  ('aaaaaaaa-0000-4000-8000-000000000009', '22222222-2222-4222-8222-222222222222',
   'REJECTED', 'Electrical Engineering', '2026-Fall',
   '{"first_name":"Sara","last_name":"Tesfaye","phone":"+251900000002","address":"Bahir Dar"}'::jsonb,
   now() - interval '7 days', 'Application rejected: required documents are incomplete.'),

  ('aaaaaaaa-0000-4000-8000-000000000010', '44444444-4444-4444-8444-444444444444',
   'SUBMITTED', 'Software Engineering', '2026-Fall',
   '{"first_name":"Kernemi","last_name":"Kidane","phone":"+251900000003","address":"Addis Ababa"}'::jsonb,
   now() - interval '1 day', NULL),

  ('aaaaaaaa-0000-4000-8000-000000000011', '55555555-5555-4555-8555-555555555555',
   'DRAFT', 'Computer Science', '2026-Fall',
   '{"first_name":"Lidiya","last_name":"Abebe","phone":"+251900000004","address":"Addis Ababa"}'::jsonb,
   NULL, NULL);

-- --- Documents -------------------------------------------------------------
INSERT INTO applications.documents
  (id, application_id, doc_type, minio_key, type, size_bytes)
VALUES
  ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002',
   'transcript', 'documents/a2/transcript.pdf', 'pdf', 1024),
  ('dddddddd-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000002',
   'id_card',    'documents/a2/id-card.jpg',    'jpg', 2048),
  ('dddddddd-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000008',
   'transcript', 'documents/a8/transcript.pdf', 'pdf', 4096),
  ('dddddddd-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000009',
   'id_card',    'documents/a9/id-card.png',    'png', 8192);

-- --- Fees (one per approved/registered application) ------------------------
INSERT INTO payments.fees (id, student_id, application_id, amount, description, status)
VALUES
  ('ffffffff-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-0000-4000-8000-000000000005', 1500.00, 'Registration fee — 2026 Fall', 'pending'),
  ('ffffffff-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-0000-4000-8000-000000000006', 1500.00, 'Registration fee — 2026 Fall', 'pending'),
  ('ffffffff-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
   'aaaaaaaa-0000-4000-8000-000000000007', 1500.00, 'Registration fee — 2026 Fall', 'paid');

-- --- Payments (verified payment for the REGISTERED application) ------------
INSERT INTO payments.payments (id, fee_id, reference, status, amount, provider, paid_at)
VALUES
  ('eeeeeeee-0000-4000-8000-000000000001', 'ffffffff-0000-4000-8000-000000000003',
   'MOCK-2026-0001', 'verified', 1500.00, 'mock', now() - interval '1 day');

-- --- Notifications ---------------------------------------------------------
INSERT INTO notifications.notifications
  (id, user_id, event_id, event_type, message, "read", created_at)
VALUES
  ('99999999-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
   'evt-0007-payment-completed', 'payment.completed',
   'Payment received — your registration is complete.', false, now() - interval '1 day'),
  ('99999999-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
   'evt-0004-application-returned', 'application.reviewed',
   'Your application was returned for adjustment.', true, now() - interval '4 days');

COMMIT;



