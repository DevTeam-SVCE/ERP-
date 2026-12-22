-- =============================================================================
-- z_036_fee_orders.sql                                       (Phase 3 step 9)
-- =============================================================================
-- PURPOSE
--   Online fee payment (Razorpay, test mode) on top of the z_023 ledger.
--
--   fee_order_lines   which demands an online order (a pending fee_payments
--                     row with gateway_order_id) is meant to pay, and how much
--                     of each. Allocations can only be made once the payment
--                     is completed (z_023), so the intent is kept here and
--                     turned into fee_payment_allocations on completion.
--                     Insert-only, like the other ledger tables.
--   fee_receipt_seq   running number for receipt numbers (SVCE-<yy>-<000001>).
--
-- SAFE TO RERUN  yes
-- =============================================================================

CREATE TABLE IF NOT EXISTS fee_order_lines (
  line_id             BIGSERIAL     PRIMARY KEY,
  payment_id          BIGINT        NOT NULL REFERENCES fee_payments(payment_id) ON DELETE RESTRICT,
  demand_id           BIGINT        NOT NULL REFERENCES student_fee_demands(demand_id) ON DELETE RESTRICT,
  amount              NUMERIC(12,2) NOT NULL,
  created_by_user_id  BIGINT        REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fee_order_line UNIQUE (payment_id, demand_id)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_order_line_amount') THEN
    ALTER TABLE fee_order_lines ADD CONSTRAINT chk_fee_order_line_amount CHECK (amount > 0);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_fee_order_lines_demand ON fee_order_lines (demand_id);

COMMENT ON TABLE fee_order_lines IS
  'Demands an online order is meant to pay (allocated when the payment completes). Insert-only.';

DROP TRIGGER IF EXISTS trg_fee_insert_only ON fee_order_lines;
CREATE TRIGGER trg_fee_insert_only BEFORE UPDATE OR DELETE ON fee_order_lines
  FOR EACH ROW EXECUTE FUNCTION fn_fee_insert_only();

CREATE SEQUENCE IF NOT EXISTS fee_receipt_seq;
