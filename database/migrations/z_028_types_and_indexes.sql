-- =============================================================================
-- z_028_types_and_indexes.sql                                        (Phase 1B — F13)
-- =============================================================================
-- PURPOSE
--   1. Lossless type fixes (audit §3.2):
--        audit_logs.department_id               integer     → bigint
--        audit_logs.performed_by_employee_id    varchar(20) → varchar(50)
--        faculty_documents.employee_id          varchar(20) → varchar(50)
--      Left as documented: faculty_documents.document_id / staff_departments
--      .staff_dept_id (serial — widening changes sequences and FKs for no gain),
--      schedules.user_id (loose identity, needs a design decision).
--   2. Indexes on FK columns used by dashboards and filters (audit §3.4).
--
-- SAFE TO RERUN  yes (each ALTER runs only when the type still differs)
-- =============================================================================

DO $$
BEGIN
  IF (SELECT data_type FROM information_schema.columns
       WHERE table_name = 'audit_logs' AND column_name = 'department_id') = 'integer' THEN
    ALTER TABLE audit_logs ALTER COLUMN department_id TYPE BIGINT;
  END IF;
  IF (SELECT character_maximum_length FROM information_schema.columns
       WHERE table_name = 'audit_logs' AND column_name = 'performed_by_employee_id') < 50 THEN
    ALTER TABLE audit_logs ALTER COLUMN performed_by_employee_id TYPE VARCHAR(50);
  END IF;
  IF (SELECT character_maximum_length FROM information_schema.columns
       WHERE table_name = 'faculty_documents' AND column_name = 'employee_id') < 50 THEN
    ALTER TABLE faculty_documents ALTER COLUMN employee_id TYPE VARCHAR(50);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created     ON audit_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_module_created   ON audit_logs (module, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_author_user   ON announcements (author_user_id);
CREATE INDEX IF NOT EXISTS idx_announcements_author_fac    ON announcements (author_faculty_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread   ON notifications (user_id, created_at DESC) WHERE read_status = 'Unread';
CREATE INDEX IF NOT EXISTS idx_parents_user                ON parents (user_id);
CREATE INDEX IF NOT EXISTS idx_classes_class_teacher       ON classes (class_teacher_id);
CREATE INDEX IF NOT EXISTS idx_classes_section_year        ON classes (section_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_classes_faculty             ON classes (faculty_id);
CREATE INDEX IF NOT EXISTS idx_sections_department         ON sections (department_id);
CREATE INDEX IF NOT EXISTS idx_students_section_status     ON students (section_id, status);
CREATE INDEX IF NOT EXISTS idx_ia_marks_class              ON ia_marks (class_id);
CREATE INDEX IF NOT EXISTS idx_assignments_class           ON assignments (class_id);
CREATE INDEX IF NOT EXISTS idx_assignment_subs_student     ON assignment_submissions (student_id);
CREATE INDEX IF NOT EXISTS idx_lab_bookings_class          ON lab_bookings (class_id);
CREATE INDEX IF NOT EXISTS idx_fee_structures_semester     ON fee_structures (semester_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_processed_by   ON fee_payments (processed_by);
CREATE INDEX IF NOT EXISTS idx_placement_drives_coordinator ON placement_drives (coordinator_id);
CREATE INDEX IF NOT EXISTS idx_placements_year_status      ON placements (academic_year, status);
CREATE INDEX IF NOT EXISTS idx_admission_apps_year_status  ON admission_applications (academic_year, status);
CREATE INDEX IF NOT EXISTS idx_cta_active_section_year     ON class_teacher_assignments (section_id, academic_year) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_mentor_active_faculty       ON mentor_assignments (faculty_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_user_roles_scope_section    ON user_roles (scope_section_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_assigned_by      ON user_roles (assigned_by);
CREATE INDEX IF NOT EXISTS idx_administrative_tasks_dept   ON administrative_tasks (department_id, status);
CREATE INDEX IF NOT EXISTS idx_student_transfers_student   ON student_transfers (student_id);
