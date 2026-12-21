-- =============================================================================
-- z_033_student_portal.sql — student portal (Phase 3 step 3)
-- =============================================================================
-- Q4 (approved): students and parents see IA, CIE and eligibility only after
-- HOD approval ("Pending" before). academic_settings.show_provisional_marks
-- (default FALSE) lets the college turn on provisional display later; when it
-- is on, unapproved IA / CIE are shown marked "Provisional". Eligibility is
-- always the official exam_feed result.
--
-- No new indexes: the student's reads (attendance by student / class / date,
-- submissions by student, results by student / year, announcements by
-- section / department, unread notifications) are covered by existing ones.
--
-- SAFE TO RERUN  yes
-- =============================================================================

ALTER TABLE academic_settings
  ADD COLUMN IF NOT EXISTS show_provisional_marks BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN academic_settings.show_provisional_marks IS
  'Q4: FALSE (default) = students / parents see IA and CIE only after HOD approval ("Pending" before). '
  'TRUE = unapproved marks are shown marked Provisional.';
