-- =============================================================================
-- z_035_cr_portal.sql — CR features in the student portal (Phase 3 step 4)
-- =============================================================================
-- request_types.allows_section_requests: which request types a CR may raise
-- on behalf of their section (default FALSE; set once for 'Class Request' when
-- the column is created — admin changes are kept). A CR's own personal
-- requests (leave, bonafide …) are unaffected.
--
-- SAFE TO RERUN  yes
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'request_types' AND column_name = 'allows_section_requests') THEN
    ALTER TABLE request_types ADD COLUMN allows_section_requests BOOLEAN NOT NULL DEFAULT FALSE;
    UPDATE request_types SET allows_section_requests = TRUE WHERE type_name = 'Class Request';
  END IF;
END $$;

COMMENT ON COLUMN request_types.allows_section_requests IS
  'TRUE = a CR may raise this type on behalf of their section (z_035).';
