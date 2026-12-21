-- =============================================================================
-- z_023_fees_ledger.sql                                                (Phase 1B — F9)
-- =============================================================================
-- PURPOSE
--   A fee ledger on top of the existing fee_structures / fee_payments.
--
--   fee_heads                  each fee_category → clearance group (academic / exam / other)
--   student_fee_demands        what one student owes for one fee_structure line:
--                              amount, concession, late fee, net_amount (generated),
--                              paid_amount and status maintained by the DB
--   fee_payment_allocations    which demand a completed payment pays (one payment can
--                              cover several demands)
--   fee_payments (+columns)    gateway, gateway_order_id / gateway_payment_id /
--                              receipt_number UNIQUE, paid_at
--   fee_receipts               frozen JSONB snapshot of the receipt as issued
--   fee_refunds                refunds against a payment (optionally one demand)
--   fee_adjustments            concession / waiver / late fee / late-fee waiver,
--                              with a reason; the only way to change a demand's
--                              concession or late fee
--   payment_gateway_events     webhook events, UNIQUE per gateway event id (idempotency)
--
--   Immutability (ERRCODE EFN01):
--     fee_payments            never deleted; amount/student/mode never change; status
--                             only pending→completed|failed, completed→refunded;
--                             gateway ids and receipt number are set once
--     fee_payment_allocations, fee_adjustments, fee_receipts   insert-only
--     fee_refunds             never deleted; amount never changes; status only
--                             pending→processed|failed
--   Over-allocation (payment or demand) and over-refund are rejected.
--   Overdue is time-dependent, so it is computed in v_student_fee_dues, not stored.
--
--   fee_payments.fee_structure_id becomes nullable: new payments allocate through
--   fee_payment_allocations. Card / UPI / bank details are never stored.
--
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. Fee heads ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fee_heads (
  fee_category    VARCHAR(80)  PRIMARY KEY,
  clearance_group VARCHAR(20)  NOT NULL CHECK (clearance_group IN ('academic','exam','other')),
  description     TEXT,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
INSERT INTO fee_heads (fee_category, clearance_group, description) VALUES
  ('Academic',       'academic', 'Tuition and academic charges'),
  ('Laboratory',     'academic', 'Laboratory fee'),
  ('Development',    'academic', 'Development fee'),
  ('Library',        'academic', 'Library fee'),
  ('Examination',    'exam',     'Examination fee'),
  ('Transportation', 'other',    'Bus / transport'),
  ('Hostel',         'other',    'Hostel'),
  ('Sports',         'other',    'Sports'),
  ('Miscellaneous',  'other',    'Miscellaneous'),
  ('Fine',           'other',    'Fines')
ON CONFLICT (fee_category) DO NOTHING;
DROP TRIGGER IF EXISTS trg_fee_heads_updated_at ON fee_heads;
CREATE TRIGGER trg_fee_heads_updated_at BEFORE UPDATE ON fee_heads FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
COMMENT ON TABLE fee_heads IS
  'Clearance group of each fee_category. Exam eligibility looks at academic + exam balances.';

-- ─── 2. Demands ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS student_fee_demands (
  demand_id         BIGSERIAL     PRIMARY KEY,
  student_id        VARCHAR(50)   NOT NULL REFERENCES students(library_id)              ON DELETE RESTRICT,
  fee_structure_id  BIGINT        NOT NULL REFERENCES fee_structures(fee_structure_id)  ON DELETE RESTRICT,
  academic_year     VARCHAR(20)   NOT NULL,
  semester_id       BIGINT        REFERENCES semesters(semester_id)                     ON DELETE RESTRICT,
  fee_category      VARCHAR(80)   NOT NULL REFERENCES fee_heads(fee_category)           ON DELETE RESTRICT,
  amount            NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  concession_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (concession_amount >= 0),
  late_fee_amount   NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (late_fee_amount >= 0),
  net_amount        NUMERIC(12,2) GENERATED ALWAYS AS (amount - concession_amount + late_fee_amount) STORED,
  paid_amount       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_date          DATE,
  status            VARCHAR(20)   NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','partially_paid','paid','waived','cancelled')),
  created_by_user_id BIGINT       REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_demand_concession CHECK (concession_amount <= amount),
  CONSTRAINT chk_demand_paid       CHECK (paid_amount <= amount - concession_amount + late_fee_amount),
  CONSTRAINT uq_student_fee_demand UNIQUE (student_id, fee_structure_id)
);
CREATE INDEX IF NOT EXISTS idx_fee_demands_student    ON student_fee_demands (student_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_fee_demands_status_due ON student_fee_demands (status, due_date);
DROP TRIGGER IF EXISTS trg_fee_demands_updated_at ON student_fee_demands;
CREATE TRIGGER trg_fee_demands_updated_at BEFORE UPDATE ON student_fee_demands FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 3. Payments: gateway columns ────────────────────────────────────────────
ALTER TABLE fee_payments ALTER COLUMN fee_structure_id DROP NOT NULL;
ALTER TABLE fee_payments ADD COLUMN IF NOT EXISTS gateway            VARCHAR(30);
ALTER TABLE fee_payments ADD COLUMN IF NOT EXISTS gateway_order_id   VARCHAR(100);
ALTER TABLE fee_payments ADD COLUMN IF NOT EXISTS gateway_payment_id VARCHAR(100);
ALTER TABLE fee_payments ADD COLUMN IF NOT EXISTS currency           CHAR(3) NOT NULL DEFAULT 'INR';
ALTER TABLE fee_payments ADD COLUMN IF NOT EXISTS paid_at            TIMESTAMPTZ;
ALTER TABLE fee_payments ADD COLUMN IF NOT EXISTS academic_year      VARCHAR(20);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_payments_gateway_order   ON fee_payments (gateway_order_id)   WHERE gateway_order_id   IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_payments_gateway_payment ON fee_payments (gateway_payment_id) WHERE gateway_payment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_payments_receipt_number  ON fee_payments (receipt_number)     WHERE receipt_number     IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fee_payments_student_status ON fee_payments (student_id, status);
COMMENT ON COLUMN fee_payments.transaction_ref IS 'Gateway / bank reference only. Never card, UPI or account details.';

-- ─── 4. Allocations, refunds, adjustments, receipts, gateway events ─────────
CREATE TABLE IF NOT EXISTS fee_payment_allocations (
  allocation_id      BIGSERIAL     PRIMARY KEY,
  payment_id         BIGINT        NOT NULL REFERENCES fee_payments(payment_id)       ON DELETE RESTRICT,
  demand_id          BIGINT        NOT NULL REFERENCES student_fee_demands(demand_id) ON DELETE RESTRICT,
  amount             NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  created_by_user_id BIGINT        REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fee_allocation UNIQUE (payment_id, demand_id)
);
CREATE INDEX IF NOT EXISTS idx_fee_allocations_demand ON fee_payment_allocations (demand_id);

CREATE TABLE IF NOT EXISTS fee_refunds (
  refund_id          BIGSERIAL     PRIMARY KEY,
  payment_id         BIGINT        NOT NULL REFERENCES fee_payments(payment_id)       ON DELETE RESTRICT,
  demand_id          BIGINT        REFERENCES student_fee_demands(demand_id)          ON DELETE RESTRICT,
  amount             NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reason             TEXT          NOT NULL CHECK (length(btrim(reason)) >= 5),
  status             VARCHAR(20)   NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processed','failed')),
  gateway_refund_id  VARCHAR(100),
  created_by_user_id BIGINT        REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  processed_at       TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fee_refunds_gateway ON fee_refunds (gateway_refund_id) WHERE gateway_refund_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fee_refunds_payment ON fee_refunds (payment_id);

CREATE TABLE IF NOT EXISTS fee_adjustments (
  adjustment_id       BIGSERIAL     PRIMARY KEY,
  demand_id           BIGINT        NOT NULL REFERENCES student_fee_demands(demand_id) ON DELETE RESTRICT,
  kind                VARCHAR(20)   NOT NULL CHECK (kind IN ('concession','waiver','late_fee','late_fee_waiver')),
  amount              NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  reason              TEXT          NOT NULL CHECK (length(btrim(reason)) >= 5),
  approved_by_user_id BIGINT        REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_fee_adjustments_demand ON fee_adjustments (demand_id);

CREATE TABLE IF NOT EXISTS fee_receipts (
  receipt_id         BIGSERIAL    PRIMARY KEY,
  payment_id         BIGINT       NOT NULL UNIQUE REFERENCES fee_payments(payment_id) ON DELETE RESTRICT,
  receipt_number     VARCHAR(100) NOT NULL UNIQUE,
  snapshot           JSONB        NOT NULL,
  issued_by_user_id  BIGINT       REFERENCES users(user_id) ON DELETE RESTRICT,
  issued_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
COMMENT ON COLUMN fee_receipts.snapshot IS
  'Receipt exactly as issued (student, heads, amounts, payment reference). Never updated.';

CREATE TABLE IF NOT EXISTS payment_gateway_events (
  event_id          BIGSERIAL    PRIMARY KEY,
  gateway           VARCHAR(30)  NOT NULL,
  gateway_event_id  VARCHAR(150) NOT NULL,
  event_type        VARCHAR(80)  NOT NULL,
  gateway_order_id  VARCHAR(100),
  signature_valid   BOOLEAN      NOT NULL,
  payload           JSONB        NOT NULL,     -- sanitized: no card / VPA / bank fields
  received_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  processed_at      TIMESTAMPTZ,
  processing_error  TEXT,
  CONSTRAINT uq_gateway_event UNIQUE (gateway, gateway_event_id)
);
CREATE INDEX IF NOT EXISTS idx_gateway_events_order ON payment_gateway_events (gateway_order_id);

-- ─── 5. Demand totals and status (maintained by the DB) ──────────────────────
CREATE OR REPLACE FUNCTION fn_fee_recompute_demand(p_demand BIGINT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE v_paid NUMERIC(12,2); v_concession NUMERIC(12,2); v_late NUMERIC(12,2); v_prev TEXT;
BEGIN
  SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM fee_payment_allocations WHERE demand_id = p_demand;
  v_paid := v_paid - (SELECT COALESCE(SUM(amount), 0) FROM fee_refunds
                       WHERE demand_id = p_demand AND status = 'processed');
  SELECT COALESCE(SUM(amount) FILTER (WHERE kind IN ('concession','waiver')), 0),
         COALESCE(SUM(amount) FILTER (WHERE kind = 'late_fee'), 0)
       - COALESCE(SUM(amount) FILTER (WHERE kind = 'late_fee_waiver'), 0)
    INTO v_concession, v_late
    FROM fee_adjustments WHERE demand_id = p_demand;

  v_prev := fn_flag_set('fee_sync', TRUE);
  UPDATE student_fee_demands d
     SET paid_amount       = v_paid,
         concession_amount = v_concession,
         late_fee_amount   = GREATEST(v_late, 0),
         status = CASE
                    WHEN d.status = 'cancelled' THEN 'cancelled'
                    WHEN d.amount - v_concession + GREATEST(v_late, 0) = 0 AND v_concession > 0 THEN 'waived'
                    WHEN v_paid >= d.amount - v_concession + GREATEST(v_late, 0) THEN 'paid'
                    WHEN v_paid > 0 THEN 'partially_paid'
                    ELSE 'pending'
                  END
   WHERE d.demand_id = p_demand;
  PERFORM fn_flag_restore('fee_sync', v_prev);
END;
$$;

CREATE OR REPLACE FUNCTION fn_guard_fee_demands() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (SELECT 1 FROM fee_payment_allocations WHERE demand_id = OLD.demand_id)
       OR EXISTS (SELECT 1 FROM fee_adjustments WHERE demand_id = OLD.demand_id) THEN
      RAISE EXCEPTION 'demand % has payments or adjustments; cancel it instead', OLD.demand_id USING ERRCODE = 'EFN01';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT fn_flag_on('fee_sync') THEN
      NEW.paid_amount := 0; NEW.concession_amount := 0; NEW.late_fee_amount := 0; NEW.status := 'pending';
    END IF;
    RETURN NEW;
  END IF;
  IF fn_flag_on('fee_sync') THEN RETURN NEW; END IF;
  IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount
     OR NEW.concession_amount IS DISTINCT FROM OLD.concession_amount
     OR NEW.late_fee_amount IS DISTINCT FROM OLD.late_fee_amount
     OR NEW.student_id IS DISTINCT FROM OLD.student_id
     OR NEW.fee_structure_id IS DISTINCT FROM OLD.fee_structure_id
     OR (NEW.status IS DISTINCT FROM OLD.status AND NEW.status <> 'cancelled') THEN
    RAISE EXCEPTION 'demand totals are computed; use fee_adjustments / allocations / refunds' USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.amount IS DISTINCT FROM OLD.amount AND OLD.paid_amount > 0 THEN
    RAISE EXCEPTION 'demand % already has payments; its amount cannot change', OLD.demand_id USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.status = 'cancelled' AND OLD.paid_amount > 0 THEN
    RAISE EXCEPTION 'demand % has payments and cannot be cancelled; refund first', OLD.demand_id USING ERRCODE = 'EFN01';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_fee_demands ON student_fee_demands;
CREATE TRIGGER trg_guard_fee_demands BEFORE INSERT OR UPDATE OR DELETE ON student_fee_demands
  FOR EACH ROW EXECUTE FUNCTION fn_guard_fee_demands();

-- ─── 6. Payments immutable ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION fn_guard_fee_payments() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'fee payments cannot be deleted (payment %)', OLD.payment_id USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.amount_paid      IS DISTINCT FROM OLD.amount_paid
  OR NEW.student_id       IS DISTINCT FROM OLD.student_id
  OR NEW.payment_mode     IS DISTINCT FROM OLD.payment_mode
  OR NEW.fee_structure_id IS DISTINCT FROM OLD.fee_structure_id
  OR NEW.currency         IS DISTINCT FROM OLD.currency
  OR NEW.gateway          IS DISTINCT FROM OLD.gateway
  OR (OLD.gateway_order_id   IS NOT NULL AND NEW.gateway_order_id   IS DISTINCT FROM OLD.gateway_order_id)
  OR (OLD.gateway_payment_id IS NOT NULL AND NEW.gateway_payment_id IS DISTINCT FROM OLD.gateway_payment_id)
  OR (OLD.receipt_number     IS NOT NULL AND NEW.receipt_number     IS DISTINCT FROM OLD.receipt_number) THEN
    RAISE EXCEPTION 'fee payment % is immutable (amount, student, mode, gateway ids, receipt)', OLD.payment_id
      USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'pending'   AND NEW.status IN ('completed','failed'))
    OR (OLD.status = 'completed' AND NEW.status = 'refunded')) THEN
    RAISE EXCEPTION 'fee payment % cannot go from % to %', OLD.payment_id, OLD.status, NEW.status
      USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.status = 'refunded' AND OLD.status <> 'refunded'
     AND (SELECT COALESCE(SUM(amount), 0) FROM fee_refunds
           WHERE payment_id = OLD.payment_id AND status = 'processed') < OLD.amount_paid THEN
    RAISE EXCEPTION 'payment % is not fully refunded', OLD.payment_id USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    NEW.paid_at := COALESCE(NEW.paid_at, NOW());
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_fee_payments ON fee_payments;
CREATE TRIGGER trg_guard_fee_payments BEFORE UPDATE OR DELETE ON fee_payments
  FOR EACH ROW EXECUTE FUNCTION fn_guard_fee_payments();

-- ─── 7. Insert-only tables ───────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION fn_fee_insert_only() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% rows are immutable (no UPDATE / DELETE)', TG_TABLE_NAME USING ERRCODE = 'EFN01';
END;
$$;
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['fee_payment_allocations','fee_adjustments','fee_receipts'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_fee_insert_only ON %I', t);
    EXECUTE format('CREATE TRIGGER trg_fee_insert_only BEFORE UPDATE OR DELETE ON %I
                    FOR EACH ROW EXECUTE FUNCTION fn_fee_insert_only()', t);
  END LOOP;
END;
$$;

-- Allocation: completed payment, same student, no over-allocation on either side.
CREATE OR REPLACE FUNCTION fn_fee_allocation_check() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE p fee_payments%ROWTYPE; d student_fee_demands%ROWTYPE; v_used NUMERIC(12,2);
BEGIN
  SELECT * INTO p FROM fee_payments WHERE payment_id = NEW.payment_id FOR UPDATE;
  SELECT * INTO d FROM student_fee_demands WHERE demand_id = NEW.demand_id FOR UPDATE;
  IF p.status <> 'completed' THEN
    RAISE EXCEPTION 'only completed payments can be allocated (payment % is %)', p.payment_id, p.status
      USING ERRCODE = 'EFN01';
  END IF;
  IF p.student_id <> d.student_id THEN
    RAISE EXCEPTION 'payment % and demand % belong to different students', p.payment_id, d.demand_id
      USING ERRCODE = 'EFN01';
  END IF;
  IF d.status = 'cancelled' THEN
    RAISE EXCEPTION 'demand % is cancelled', d.demand_id USING ERRCODE = 'EFN01';
  END IF;
  SELECT COALESCE(SUM(amount), 0) INTO v_used FROM fee_payment_allocations WHERE payment_id = NEW.payment_id;
  IF v_used + NEW.amount > p.amount_paid THEN
    RAISE EXCEPTION 'over-allocation: payment % has % left, % requested',
      p.payment_id, p.amount_paid - v_used, NEW.amount USING ERRCODE = 'EFN01';
  END IF;
  IF d.paid_amount + NEW.amount > d.net_amount THEN
    RAISE EXCEPTION 'over-allocation: demand % has % outstanding, % requested',
      d.demand_id, d.net_amount - d.paid_amount, NEW.amount USING ERRCODE = 'EFN01';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_fee_allocation_check ON fee_payment_allocations;
CREATE TRIGGER trg_fee_allocation_check BEFORE INSERT ON fee_payment_allocations
  FOR EACH ROW EXECUTE FUNCTION fn_fee_allocation_check();

CREATE OR REPLACE FUNCTION fn_fee_after_ledger_insert() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.demand_id IS NOT NULL THEN PERFORM fn_fee_recompute_demand(NEW.demand_id); END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_fee_allocation_after ON fee_payment_allocations;
CREATE TRIGGER trg_fee_allocation_after AFTER INSERT ON fee_payment_allocations
  FOR EACH ROW EXECUTE FUNCTION fn_fee_after_ledger_insert();
DROP TRIGGER IF EXISTS trg_fee_adjustment_after ON fee_adjustments;
CREATE TRIGGER trg_fee_adjustment_after AFTER INSERT ON fee_adjustments
  FOR EACH ROW EXECUTE FUNCTION fn_fee_after_ledger_insert();

-- Adjustment must keep the demand consistent (concession ≤ amount, net ≥ paid).
CREATE OR REPLACE FUNCTION fn_fee_adjustment_check() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE d student_fee_demands%ROWTYPE; v_conc NUMERIC(12,2); v_late NUMERIC(12,2);
BEGIN
  SELECT * INTO d FROM student_fee_demands WHERE demand_id = NEW.demand_id FOR UPDATE;
  v_conc := d.concession_amount + CASE WHEN NEW.kind IN ('concession','waiver') THEN NEW.amount ELSE 0 END;
  v_late := d.late_fee_amount + CASE NEW.kind WHEN 'late_fee' THEN NEW.amount
                                              WHEN 'late_fee_waiver' THEN -NEW.amount ELSE 0 END;
  IF v_conc > d.amount OR v_late < 0 OR d.amount - v_conc + v_late < d.paid_amount THEN
    RAISE EXCEPTION 'adjustment would make demand % inconsistent (concession %, late fee %, paid %)',
      d.demand_id, v_conc, v_late, d.paid_amount USING ERRCODE = 'EFN01';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_fee_adjustment_check ON fee_adjustments;
CREATE TRIGGER trg_fee_adjustment_check BEFORE INSERT ON fee_adjustments
  FOR EACH ROW EXECUTE FUNCTION fn_fee_adjustment_check();

-- Refunds: no over-refund, never deleted, amount fixed, status pending→processed|failed.
CREATE OR REPLACE FUNCTION fn_guard_fee_refunds() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE p fee_payments%ROWTYPE; v_refunded NUMERIC(12,2); v_alloc NUMERIC(12,2);
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'fee refunds cannot be deleted' USING ERRCODE = 'EFN01';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.amount IS DISTINCT FROM OLD.amount OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
       OR NEW.demand_id IS DISTINCT FROM OLD.demand_id OR NEW.reason IS DISTINCT FROM OLD.reason
       OR (OLD.gateway_refund_id IS NOT NULL AND NEW.gateway_refund_id IS DISTINCT FROM OLD.gateway_refund_id) THEN
      RAISE EXCEPTION 'refund % is immutable', OLD.refund_id USING ERRCODE = 'EFN01';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status
       AND NOT (OLD.status = 'pending' AND NEW.status IN ('processed','failed')) THEN
      RAISE EXCEPTION 'refund % cannot go from % to %', OLD.refund_id, OLD.status, NEW.status USING ERRCODE = 'EFN01';
    END IF;
    IF NEW.status = 'processed' THEN NEW.processed_at := COALESCE(NEW.processed_at, NOW()); END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO p FROM fee_payments WHERE payment_id = NEW.payment_id FOR UPDATE;
  IF p.status NOT IN ('completed','refunded') THEN
    RAISE EXCEPTION 'payment % is % and cannot be refunded', p.payment_id, p.status USING ERRCODE = 'EFN01';
  END IF;
  SELECT COALESCE(SUM(amount), 0) INTO v_refunded FROM fee_refunds
   WHERE payment_id = NEW.payment_id AND status <> 'failed';
  IF v_refunded + NEW.amount > p.amount_paid THEN
    RAISE EXCEPTION 'over-refund: payment % has % refundable, % requested',
      p.payment_id, p.amount_paid - v_refunded, NEW.amount USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.demand_id IS NOT NULL THEN
    SELECT COALESCE(SUM(amount), 0) INTO v_alloc FROM fee_payment_allocations
     WHERE payment_id = NEW.payment_id AND demand_id = NEW.demand_id;
    SELECT v_alloc - COALESCE(SUM(amount), 0) INTO v_alloc FROM fee_refunds
     WHERE payment_id = NEW.payment_id AND demand_id = NEW.demand_id AND status <> 'failed';
    IF NEW.amount > v_alloc THEN
      RAISE EXCEPTION 'over-refund: only % of payment % went to demand %', v_alloc, p.payment_id, NEW.demand_id
        USING ERRCODE = 'EFN01';
    END IF;
  END IF;
  IF NEW.status = 'processed' THEN NEW.processed_at := COALESCE(NEW.processed_at, NOW()); END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_fee_refunds ON fee_refunds;
CREATE TRIGGER trg_guard_fee_refunds BEFORE INSERT OR UPDATE OR DELETE ON fee_refunds
  FOR EACH ROW EXECUTE FUNCTION fn_guard_fee_refunds();

CREATE OR REPLACE FUNCTION fn_fee_refund_after() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.demand_id IS NOT NULL AND NEW.status = 'processed'
     AND (TG_OP = 'INSERT' OR OLD.status <> 'processed') THEN
    PERFORM fn_fee_recompute_demand(NEW.demand_id);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_fee_refund_after ON fee_refunds;
CREATE TRIGGER trg_fee_refund_after AFTER INSERT OR UPDATE OF status ON fee_refunds
  FOR EACH ROW EXECUTE FUNCTION fn_fee_refund_after();

-- Gateway events: payload and identity fixed; only processing columns may be set.
CREATE OR REPLACE FUNCTION fn_guard_gateway_events() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'payment gateway events cannot be deleted' USING ERRCODE = 'EFN01';
  END IF;
  IF NEW.payload IS DISTINCT FROM OLD.payload OR NEW.gateway_event_id IS DISTINCT FROM OLD.gateway_event_id
     OR NEW.signature_valid IS DISTINCT FROM OLD.signature_valid OR NEW.event_type IS DISTINCT FROM OLD.event_type
     OR (OLD.processed_at IS NOT NULL AND NEW.processed_at IS DISTINCT FROM OLD.processed_at) THEN
    RAISE EXCEPTION 'payment gateway event % is immutable', OLD.event_id USING ERRCODE = 'EFN01';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_gateway_events ON payment_gateway_events;
CREATE TRIGGER trg_guard_gateway_events BEFORE UPDATE OR DELETE ON payment_gateway_events
  FOR EACH ROW EXECUTE FUNCTION fn_guard_gateway_events();

-- ─── 8. Views ────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW v_student_fee_dues AS
SELECT d.demand_id, d.student_id, d.academic_year, d.semester_id, d.fee_category, fh.clearance_group,
       d.amount, d.concession_amount, d.late_fee_amount, d.net_amount, d.paid_amount,
       d.net_amount - d.paid_amount                                       AS balance,
       d.due_date, d.status,
       (d.status IN ('pending','partially_paid') AND d.due_date < CURRENT_DATE) AS is_overdue
  FROM student_fee_demands d
  JOIN fee_heads fh ON fh.fee_category = d.fee_category
 WHERE d.status <> 'cancelled';

COMMENT ON VIEW v_student_fee_dues IS
  'Per-student dues with balance and is_overdue (computed at query time).';
