-- =============================================================================
-- z_007_fees.sql
-- =============================================================================
-- PURPOSE
--   Fee structure definition and student payment tracking.
--   No fee-related tables currently exist in the schema.
--
-- TABLES
--   fee_structures  — fee line items per program/year/category
--   fee_payments    — student payment events against a fee structure line
--
-- DESIGN DECISIONS
--   • fee_structures stores ONE line item per program + academic_year +
--     category + semester combination. A student's total fee is the SUM of
--     all applicable lines.
--   • fee_payments records individual payment events (partial payments
--     supported — amount_paid does not need to equal the structure amount).
--   • Outstanding balance is computed by the backend:
--       SUM(fee_structures.amount WHERE applicable)
--     - SUM(fee_payments.amount_paid WHERE status = 'completed')
--     NOT stored to avoid staleness.
--   • semester_id is nullable in fee_structures to support annual/one-time
--     fees that do not map to a specific semester.
--   • No card numbers or CVVs are stored — only transaction_ref (a masked or
--     gateway-generated reference).
--   • fee_payments.status = 'pending' means the attempt is recorded but not
--     yet confirmed by the payment gateway or admin.
--
-- DEPENDENCIES  programs, departments, semesters, students  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. fee_structures ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fee_structures (
  fee_structure_id BIGSERIAL    PRIMARY KEY,
  academic_year    VARCHAR(20)  NOT NULL,
  program_id       BIGINT       NOT NULL REFERENCES programs(program_id)         ON DELETE RESTRICT,
  department_id    BIGINT       REFERENCES departments(department_id)             ON DELETE SET NULL,
  semester_id      BIGINT       REFERENCES semesters(semester_id)                ON DELETE SET NULL,
  fee_category     VARCHAR(80)  NOT NULL
                   CHECK (fee_category IN (
                     'Tuition','Examination','Laboratory','Library',
                     'Transport','Hostel','Development','Sports',
                     'Miscellaneous','Fine'
                   )),
  amount           NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  due_date         DATE,
  description      TEXT,
  is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Uniqueness for fee structures is enforced by two partial indexes below
-- (PostgreSQL does not support function calls inside table UNIQUE constraints).
-- Active-year + program + category must be unique when semester is NULL
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_struct_no_sem
  ON fee_structures (academic_year, program_id, fee_category)
  WHERE semester_id IS NULL;

-- Active-year + program + semester + category must be unique when semester set
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_struct_with_sem
  ON fee_structures (academic_year, program_id, semester_id, fee_category)
  WHERE semester_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fee_struct_program ON fee_structures (program_id);
CREATE INDEX IF NOT EXISTS idx_fee_struct_year    ON fee_structures (academic_year);
CREATE INDEX IF NOT EXISTS idx_fee_struct_active  ON fee_structures (is_active);

DROP TRIGGER IF EXISTS trg_fee_struct_updated_at ON fee_structures;
CREATE TRIGGER trg_fee_struct_updated_at
  BEFORE UPDATE ON fee_structures
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 2. fee_payments ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fee_payments (
  payment_id       BIGSERIAL    PRIMARY KEY,
  student_id       VARCHAR(50)  NOT NULL REFERENCES students(library_id) ON DELETE RESTRICT,
  fee_structure_id BIGINT       NOT NULL REFERENCES fee_structures(fee_structure_id) ON DELETE RESTRICT,
  amount_paid      NUMERIC(12,2) NOT NULL CHECK (amount_paid > 0),
  payment_date     DATE         NOT NULL DEFAULT CURRENT_DATE,
  payment_mode     VARCHAR(40)  NOT NULL
                   CHECK (payment_mode IN (
                     'Cash','Cheque','DD','Online','UPI','Card','NEFT','RTGS','Other'
                   )),
  transaction_ref  VARCHAR(150),
  receipt_number   VARCHAR(100),
  receipt_url      VARCHAR(500),
  status           VARCHAR(20)  NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','completed','failed','refunded')),
  remarks          TEXT,
  processed_by     BIGINT       REFERENCES users(user_id)                ON DELETE SET NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fee_pay_student   ON fee_payments (student_id);
CREATE INDEX IF NOT EXISTS idx_fee_pay_structure ON fee_payments (fee_structure_id);
CREATE INDEX IF NOT EXISTS idx_fee_pay_status    ON fee_payments (status);
CREATE INDEX IF NOT EXISTS idx_fee_pay_date      ON fee_payments (payment_date);

DROP TRIGGER IF EXISTS trg_fee_pay_updated_at ON fee_payments;
CREATE TRIGGER trg_fee_pay_updated_at
  BEFORE UPDATE ON fee_payments
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE fee_structures IS
  'Fee line items per program/year/category. Outstanding balance is computed '
  'dynamically (SUM structures - SUM completed payments) — not stored.';
COMMENT ON TABLE fee_payments IS
  'Individual payment events. Partial payments allowed. '
  'status=pending means unconfirmed. No card/banking credentials stored.';
