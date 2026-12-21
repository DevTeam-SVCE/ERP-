# SVCE Unified ERP â€” ER Diagram Schema Extraction

This file contains the complete, catalog-verified schema information of the final `education_erp` PostgreSQL database. It is intended as the single source of truth for generating the Entity Relationship diagram (e.g., Mermaid erDiagram).

Extraction date: 2026-12-21 00:47  |  Tables: 59  |  Views: 9  |  Foreign keys: 137  |  Unique indexes (non-PK): 46

## A. Complete Table Inventory (all columns, exact types, nullability, defaults, PK)


### `academic_settings`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `setting_id` | bigint | NO | autoincrement (sequence) | PK |
| `academic_year` | character varying(20) | NO |  |  |
| `current_semester_type` | character varying(10) | NO |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `achievements`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `achievement_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `faculty_id` | bigint | YES |  |  |
| `title` | character varying(255) | NO |  |  |
| `level` | character varying(50) | YES |  |  |
| `type` | character varying(50) | NO |  |  |
| `position` | character varying(100) | YES |  |  |
| `certificate_url` | character varying(500) | YES |  |  |
| `achievement_date` | date | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `activities`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `activity_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | YES |  |  |
| `faculty_id` | bigint | YES |  |  |
| `activity_type` | character varying(50) | NO |  |  |
| `title` | character varying(255) | NO |  |  |
| `description` | text | YES |  |  |
| `academic_year` | character varying(20) | YES |  |  |
| `status` | character varying(20) | NO | 'Completed'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `administrative_tasks`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `task_id` | bigint | NO | autoincrement (sequence) | PK |
| `title` | character varying(255) | NO |  |  |
| `description` | text | YES |  |  |
| `assigned_to_faculty_id` | bigint | YES |  |  |
| `assigned_to_user_id` | bigint | YES |  |  |
| `created_by_faculty_id` | bigint | YES |  |  |
| `created_by_user_id` | bigint | YES |  |  |
| `department_id` | bigint | YES |  |  |
| `priority` | character varying(10) | NO | 'medium'::character varying |  |
| `status` | character varying(20) | NO | 'pending'::character varying |  |
| `due_date` | date | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `admission_applications`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `application_id` | bigint | NO | autoincrement (sequence) | PK |
| `applicant_name` | character varying(150) | NO |  |  |
| `email` | character varying(150) | YES |  |  |
| `phone` | character varying(20) | YES |  |  |
| `date_of_birth` | date | YES |  |  |
| `gender` | character varying(10) | YES |  |  |
| `program_id` | bigint | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `applied_at` | timestamp with time zone | NO | now() |  |
| `status` | character varying(30) | NO | 'applied'::character varying |  |
| `merit_rank` | integer | YES |  |  |
| `category` | character varying(30) | YES |  |  |
| `qualifying_exam` | character varying(100) | YES |  |  |
| `qualifying_marks` | numeric | YES |  |  |
| `qualifying_percent` | numeric | YES |  |  |
| `documents_url` | character varying(500) | YES |  |  |
| `remarks` | text | YES |  |  |
| `enrolled_student_id` | character varying(50) | YES |  |  |
| `processed_by` | bigint | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `announcements`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `announcement_id` | bigint | NO | autoincrement (sequence) | PK |
| `title` | character varying(255) | NO |  |  |
| `body` | text | NO |  |  |
| `section_id` | bigint | YES |  |  |
| `department_id` | bigint | YES |  |  |
| `author_faculty_id` | bigint | YES |  |  |
| `author_user_id` | bigint | YES |  |  |
| `priority` | character varying(10) | NO | 'normal'::character varying |  |
| `is_active` | boolean | NO | true |  |
| `expires_at` | timestamp with time zone | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `assignment_submissions`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `submission_id` | bigint | NO | autoincrement (sequence) | PK |
| `assignment_id` | bigint | NO |  |  |
| `student_id` | character varying(50) | NO |  |  |
| `submitted_at` | timestamp with time zone | NO | now() |  |
| `file_url` | character varying(500) | YES |  |  |
| `marks` | integer | YES |  |  |
| `remarks` | character varying(500) | YES |  |  |

### `assignments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `assignment_id` | bigint | NO | autoincrement (sequence) | PK |
| `class_id` | bigint | NO |  |  |
| `title` | character varying(255) | NO |  |  |
| `description` | text | YES |  |  |
| `due_date` | date | YES |  |  |
| `marks` | integer | YES | 0 |  |
| `attachment_url` | character varying(500) | YES |  |  |
| `status` | character varying(20) | NO | 'Open'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `attendance`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `attendance_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `class_id` | bigint | NO |  |  |
| `attendance_date` | date | NO |  |  |
| `status` | character varying(10) | NO |  |  |
| `remarks` | character varying(255) | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |

### `audit_logs`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `audit_id` | bigint | NO | autoincrement (sequence) | PK |
| `user_id` | bigint | YES |  |  |
| `action` | character varying(100) | NO |  |  |
| `module` | character varying(50) | YES |  |  |
| `record_id` | character varying(100) | YES |  |  |
| `old_value` | jsonb | YES |  |  |
| `new_value` | jsonb | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `department_id` | integer | YES |  |  |
| `performed_by_employee_id` | character varying(20) | YES |  |  |

### `class_teacher_assignments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `cta_id` | bigint | NO | autoincrement (sequence) | PK |
| `faculty_id` | bigint | NO |  |  |
| `section_id` | bigint | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `start_date` | date | NO | CURRENT_DATE |  |
| `end_date` | date | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `assigned_by` | bigint | YES |  |  |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `classes`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `class_id` | bigint | NO | autoincrement (sequence) | PK |
| `semester_id` | bigint | NO |  |  |
| `section_id` | bigint | NO |  |  |
| `subject_id` | bigint | NO |  |  |
| `faculty_id` | bigint | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `class_teacher_id` | bigint | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `coordinator_assignments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `coordinator_id` | bigint | NO | autoincrement (sequence) | PK |
| `faculty_id` | bigint | NO |  |  |
| `role_id` | bigint | NO |  |  |
| `department_id` | bigint | NO |  |  |
| `assigned_date` | date | NO | CURRENT_DATE |  |
| `remarks` | character varying(500) | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `cr_assignments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `cr_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `section_id` | bigint | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `start_date` | date | NO | CURRENT_DATE |  |
| `end_date` | date | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `appointed_by` | bigint | YES |  |  |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `departments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `department_id` | bigint | NO | autoincrement (sequence) | PK |
| `department_name` | character varying(100) | NO |  |  |
| `department_code` | character varying(20) | NO |  |  |
| `hod_faculty_id` | bigint | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `exam_results`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `result_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `subject_id` | bigint | NO |  |  |
| `semester_id` | bigint | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `exam_type` | character varying(30) | NO |  |  |
| `attempt_number` | smallint | NO | 1 |  |
| `marks_obtained` | numeric | YES |  |  |
| `max_marks` | numeric | YES |  |  |
| `grade` | character varying(10) | YES |  |  |
| `result_status` | character varying(20) | NO | 'pending'::character varying |  |
| `published_at` | timestamp with time zone | YES |  |  |
| `entered_by` | bigint | YES |  |  |
| `remarks` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `faculty`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `faculty_id` | bigint | NO | autoincrement (sequence) | PK |
| `employee_id` | character varying(50) | NO |  |  |
| `name` | character varying(150) | NO |  |  |
| `email` | character varying(150) | NO |  |  |
| `phone` | character varying(20) | YES |  |  |
| `designation` | character varying(100) | NO |  |  |
| `qualification` | character varying(150) | YES |  |  |
| `specialization` | character varying(150) | YES |  |  |
| `experience_years` | integer | NO | 0 |  |
| `department_id` | bigint | NO |  |  |
| `photo_url` | character varying(500) | YES |  |  |
| `username` | character varying(50) | NO |  |  |
| `password_hash` | character varying(255) | NO |  |  |
| `coordinator_roles` | character varying(500) | YES |  |  |
| `is_hod` | boolean | NO | false |  |
| `status` | character varying(20) | NO | 'ACTIVE'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `faculty_documents`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `document_id` | integer | NO | autoincrement (sequence) | PK |
| `employee_id` | character varying(20) | NO |  |  |
| `document_name` | character varying(255) | NO |  |  |
| `file_path` | character varying(500) | NO |  |  |
| `file_type` | character varying(100) | YES |  |  |
| `file_size` | integer | YES |  |  |
| `uploaded_at` | timestamp with time zone | NO | now() |  |

### `faculty_subjects`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `faculty_id` | bigint | NO |  | PK |
| `subject_id` | bigint | NO |  | PK |
| `assigned_at` | timestamp with time zone | NO | now() |  |

### `fee_payments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `payment_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `fee_structure_id` | bigint | NO |  |  |
| `amount_paid` | numeric | NO |  |  |
| `payment_date` | date | NO | CURRENT_DATE |  |
| `payment_mode` | character varying(40) | NO |  |  |
| `transaction_ref` | character varying(150) | YES |  |  |
| `receipt_number` | character varying(100) | YES |  |  |
| `receipt_url` | character varying(500) | YES |  |  |
| `status` | character varying(20) | NO | 'pending'::character varying |  |
| `remarks` | text | YES |  |  |
| `processed_by` | bigint | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `fee_structures`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `fee_structure_id` | bigint | NO | autoincrement (sequence) | PK |
| `academic_year` | character varying(20) | NO |  |  |
| `program_id` | bigint | NO |  |  |
| `department_id` | bigint | YES |  |  |
| `semester_id` | bigint | YES |  |  |
| `fee_category` | character varying(80) | NO |  |  |
| `amount` | numeric | NO |  |  |
| `due_date` | date | YES |  |  |
| `description` | text | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `ia_marks`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `ia_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `class_id` | bigint | NO |  |  |
| `ia1` | integer | YES |  |  |
| `ia2` | integer | YES |  |  |
| `ia3` | integer | YES |  |  |
| `average` | numeric | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `ia_submission_status`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `submission_id` | bigint | NO | autoincrement (sequence) | PK |
| `class_id` | bigint | NO |  |  |
| `ia_number` | smallint | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `status` | character varying(20) | NO | 'draft'::character varying |  |
| `submitted_by` | bigint | YES |  |  |
| `submitted_at` | timestamp with time zone | YES |  |  |
| `approved_by` | bigint | YES |  |  |
| `approved_at` | timestamp with time zone | YES |  |  |
| `remarks` | text | YES |  |  |
| `submission_history` | jsonb | NO | '[]'::jsonb |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `lab_bookings`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `booking_id` | bigint | NO | autoincrement (sequence) | PK |
| `lab_id` | bigint | NO |  |  |
| `booking_date` | date | NO |  |  |
| `start_time` | time without time zone | NO |  |  |
| `end_time` | time without time zone | NO |  |  |
| `faculty_id` | bigint | NO |  |  |
| `class_id` | bigint | YES |  |  |
| `purpose` | text | YES |  |  |
| `status` | character varying(20) | NO | 'pending'::character varying |  |
| `approved_by` | bigint | YES |  |  |
| `approved_at` | timestamp with time zone | YES |  |  |
| `remarks` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `laboratories`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `lab_id` | bigint | NO | autoincrement (sequence) | PK |
| `lab_name` | character varying(150) | NO |  |  |
| `lab_code` | character varying(30) | YES |  |  |
| `department_id` | bigint | NO |  |  |
| `capacity` | integer | YES |  |  |
| `location` | character varying(150) | YES |  |  |
| `equipment_notes` | text | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `meeting_action_items`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `action_id` | bigint | NO | autoincrement (sequence) | PK |
| `meeting_id` | bigint | NO |  |  |
| `description` | text | NO |  |  |
| `assigned_to_user_id` | bigint | YES |  |  |
| `assignee_name` | character varying(200) | NO |  |  |
| `due_date` | date | YES |  |  |
| `priority` | character varying(20) | NO | 'medium'::character varying |  |
| `status` | character varying(20) | NO | 'pending'::character varying |  |
| `completion_notes` | text | YES |  |  |
| `completed_at` | timestamp with time zone | YES |  |  |
| `created_by_user_id` | bigint | NO |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_by_user_id` | bigint | NO |  |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `meeting_approvals`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `approval_id` | bigint | NO | autoincrement (sequence) | PK |
| `meeting_id` | bigint | NO |  |  |
| `approver_user_id` | bigint | YES |  |  |
| `approver_name` | character varying(200) | NO |  |  |
| `approval_status` | character varying(20) | NO | 'pending'::character varying |  |
| `approval_decision_at` | timestamp with time zone | YES |  |  |
| `rejection_reason` | text | YES |  |  |
| `required_at` | timestamp with time zone | NO | now() |  |

### `meeting_documents`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `document_id` | bigint | NO | autoincrement (sequence) | PK |
| `meeting_id` | bigint | NO |  |  |
| `original_filename` | character varying(255) | NO |  |  |
| `stored_filename` | character varying(255) | NO |  |  |
| `file_path` | character varying(500) | NO |  |  |
| `file_size` | bigint | NO |  |  |
| `mime_type` | character varying(100) | YES |  |  |
| `document_type` | character varying(50) | NO | 'attachment'::character varying |  |
| `description` | text | YES |  |  |
| `uploaded_by_user_id` | bigint | YES |  |  |
| `uploaded_at` | timestamp with time zone | NO | now() |  |

### `meeting_minutes`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `minutes_id` | bigint | NO | autoincrement (sequence) | PK |
| `meeting_id` | bigint | NO |  |  |
| `summary` | text | YES |  |  |
| `decisions_made` | text | YES |  |  |
| `key_discussions` | text | YES |  |  |
| `recorded_by_user_id` | bigint | YES |  |  |
| `recorded_at` | timestamp with time zone | NO | now() |  |
| `last_updated_by_user_id` | bigint | YES |  |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `meeting_notifications`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `notification_id` | bigint | NO | autoincrement (sequence) | PK |
| `meeting_id` | bigint | NO |  |  |
| `recipient_user_id` | bigint | YES |  |  |
| `recipient_employee_id` | character varying(50) | YES |  |  |
| `notification_type` | character varying(40) | NO | 'offline_meeting_arranged'::character varying |  |
| `message` | text | NO |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `read_at` | timestamp with time zone | YES |  |  |

### `meeting_participants`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `participant_id` | bigint | NO | autoincrement (sequence) | PK |
| `meeting_id` | bigint | NO |  |  |
| `participant_user_id` | bigint | YES |  |  |
| `participant_name` | character varying(200) | NO |  |  |
| `participant_email` | character varying(150) | YES |  |  |
| `availability_status` | character varying(20) | NO | 'pending'::character varying |  |
| `availability_response_at` | timestamp with time zone | YES |  |  |
| `unavailable_reason` | text | YES |  |  |
| `is_required` | boolean | NO | true |  |
| `invited_at` | timestamp with time zone | NO | now() |  |

### `meetings`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `meeting_id` | bigint | NO | autoincrement (sequence) | PK |
| `title` | character varying(200) | NO |  |  |
| `agenda` | text | YES |  |  |
| `requester_user_id` | bigint | NO |  |  |
| `department_id` | bigint | YES |  |  |
| `meeting_date` | date | NO |  |  |
| `start_time` | time without time zone | NO |  |  |
| `duration_minutes` | integer | YES | 60 |  |
| `status` | character varying(30) | NO | 'pending_availability'::character varying |  |
| `deleted_at` | timestamp with time zone | YES |  |  |
| `meeting_url` | text | YES |  |  |
| `meeting_provider` | character varying(50) | YES | 'jitsi'::character varying |  |
| `availability_deadline` | timestamp with time zone | YES |  |  |
| `approval_deadline` | timestamp with time zone | YES |  |  |
| `confirmed_at` | timestamp with time zone | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |
| `original_meeting_id` | bigint | YES |  |  |
| `reschedule_reason` | text | YES |  |  |
| `meeting_type` | character varying(10) | NO | 'online'::character varying |  |
| `location` | character varying(255) | YES |  |  |
| `end_time` | time without time zone | YES |  |  |

### `mentor_activities`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `mentor_activity_id` | bigint | NO | autoincrement (sequence) | PK |
| `faculty_id` | bigint | NO |  |  |
| `student_id` | character varying(50) | NO |  |  |
| `activity_type` | character varying(80) | NO |  |  |
| `description` | text | NO |  |  |
| `recorded_date` | date | NO | CURRENT_DATE |  |
| `requires_followup` | boolean | NO | false |  |
| `followup_date` | date | YES |  |  |
| `followup_done` | boolean | NO | false |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `mentor_assignments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `mentor_assignment_id` | bigint | NO | autoincrement (sequence) | PK |
| `faculty_id` | bigint | NO |  |  |
| `student_id` | character varying(50) | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `start_date` | date | NO | CURRENT_DATE |  |
| `end_date` | date | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `assigned_by` | bigint | YES |  |  |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `mentor_meetings`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `mentor_meeting_id` | bigint | NO | autoincrement (sequence) | PK |
| `faculty_id` | bigint | NO |  |  |
| `student_id` | character varying(50) | NO |  |  |
| `meeting_date` | date | NO |  |  |
| `meeting_time` | time without time zone | YES |  |  |
| `duration_minutes` | integer | YES |  |  |
| `mode` | character varying(20) | NO | 'In-Person'::character varying |  |
| `status` | character varying(20) | NO | 'completed'::character varying |  |
| `discussion_summary` | text | YES |  |  |
| `action_points` | text | YES |  |  |
| `next_meeting_date` | date | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `non_teaching_staff`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `staff_id` | bigint | NO | autoincrement (sequence) | PK |
| `employee_id` | character varying(50) | NO |  |  |
| `name` | character varying(150) | NO |  |  |
| `email` | character varying(150) | YES |  |  |
| `phone` | character varying(20) | YES |  |  |
| `gender` | character varying(20) | YES |  |  |
| `designation` | character varying(100) | NO |  |  |
| `staff_dept_id` | integer | YES |  |  |
| `qualification` | character varying(150) | YES |  |  |
| `joining_date` | date | YES |  |  |
| `status` | character varying(20) | NO | 'ACTIVE'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `notifications`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `notification_id` | bigint | NO | autoincrement (sequence) | PK |
| `user_id` | bigint | NO |  |  |
| `title` | character varying(255) | NO |  |  |
| `message` | text | NO |  |  |
| `read_status` | character varying(10) | NO | 'Unread'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |

### `parents`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `parent_id` | bigint | NO | autoincrement (sequence) | PK |
| `name` | character varying(150) | NO |  |  |
| `email` | character varying(150) | YES |  |  |
| `phone` | character varying(20) | YES |  |  |
| `password_hash` | character varying(255) | YES |  |  |
| `user_id` | bigint | YES |  |  |
| `status` | character varying(20) | NO | 'active'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `placement_drives`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `drive_id` | bigint | NO | autoincrement (sequence) | PK |
| `company_name` | character varying(200) | NO |  |  |
| `company_sector` | character varying(100) | YES |  |  |
| `visit_date` | date | NO |  |  |
| `registration_deadline` | date | YES |  |  |
| `department_id` | bigint | YES |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `job_role` | character varying(200) | YES |  |  |
| `package_lpa` | numeric | YES |  |  |
| `package_stipend` | numeric | YES |  |  |
| `drive_type` | character varying(30) | NO | 'on_campus'::character varying |  |
| `eligibility_cgpa` | numeric | YES |  |  |
| `eligibility_notes` | text | YES |  |  |
| `coordinator_id` | bigint | YES |  |  |
| `status` | character varying(20) | NO | 'upcoming'::character varying |  |
| `venue` | character varying(200) | YES |  |  |
| `jd_url` | character varying(500) | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `placements`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `placement_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `drive_id` | bigint | YES |  |  |
| `company_name` | character varying(200) | NO |  |  |
| `job_role` | character varying(200) | YES |  |  |
| `package_lpa` | numeric | YES |  |  |
| `offer_date` | date | YES |  |  |
| `joining_date` | date | YES |  |  |
| `placement_type` | character varying(30) | NO |  |  |
| `status` | character varying(30) | NO | 'offered'::character varying |  |
| `academic_year` | character varying(20) | NO |  |  |
| `offer_letter_url` | character varying(500) | YES |  |  |
| `is_primary` | boolean | NO | true |  |
| `remarks` | text | YES |  |  |
| `recorded_by` | bigint | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `programs`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `program_id` | bigint | NO | autoincrement (sequence) | PK |
| `program_name` | character varying(100) | NO |  |  |
| `program_code` | character varying(20) | NO |  |  |
| `department_id` | bigint | NO |  |  |
| `is_active` | boolean | NO | true |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `refresh_tokens`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `token_id` | bigint | NO | autoincrement (sequence) | PK |
| `user_id` | bigint | NO |  |  |
| `token_hash` | character varying(255) | NO |  |  |
| `expires_at` | timestamp with time zone | NO |  |  |
| `revoked` | boolean | NO | false |  |
| `created_at` | timestamp with time zone | NO | now() |  |

### `request_approvals`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `approval_id` | bigint | NO | autoincrement (sequence) | PK |
| `request_id` | bigint | NO |  |  |
| `approval_level` | smallint | NO |  |  |
| `approver_faculty_id` | bigint | YES |  |  |
| `approver_user_id` | bigint | YES |  |  |
| `status` | character varying(20) | NO | 'pending'::character varying |  |
| `remarks` | text | YES |  |  |
| `decided_at` | timestamp with time zone | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `request_types`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `request_type_id` | bigint | NO | autoincrement (sequence) | PK |
| `type_name` | character varying(100) | NO |  |  |
| `applies_to` | character varying(20) | NO |  |  |
| `description` | text | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `created_at` | timestamp with time zone | NO | now() |  |

### `requests`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `request_id` | bigint | NO | autoincrement (sequence) | PK |
| `request_type_id` | bigint | NO |  |  |
| `requester_student_id` | character varying(50) | YES |  |  |
| `requester_faculty_id` | bigint | YES |  |  |
| `subject` | character varying(255) | NO |  |  |
| `description` | text | YES |  |  |
| `supporting_document_url` | character varying(500) | YES |  |  |
| `from_date` | date | YES |  |  |
| `to_date` | date | YES |  |  |
| `status` | character varying(30) | NO | 'submitted'::character varying |  |
| `final_decision_at` | timestamp with time zone | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `roles`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `role_id` | bigint | NO | autoincrement (sequence) | PK |
| `role_name` | character varying(100) | NO |  |  |
| `description` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `schedules`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `schedule_id` | bigint | NO | autoincrement (sequence) | PK |
| `user_id` | character varying(50) | NO |  |  |
| `user_role` | character varying(20) | NO |  |  |
| `title` | character varying(200) | NO |  |  |
| `description` | text | YES |  |  |
| `date` | date | NO |  |  |
| `start_time` | time without time zone | YES |  |  |
| `status` | character varying(20) | NO | 'pending'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `sections`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `section_id` | bigint | NO | autoincrement (sequence) | PK |
| `section_name` | character varying(10) | NO |  |  |
| `semester_id` | bigint | NO |  |  |
| `department_id` | bigint | NO |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `semesters`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `semester_id` | bigint | NO | autoincrement (sequence) | PK |
| `semester_number` | integer | NO |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `settings`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `setting_id` | bigint | NO | autoincrement (sequence) | PK |
| `user_id` | bigint | NO |  |  |
| `theme` | character varying(20) | YES | 'light'::character varying |  |
| `language` | character varying(20) | YES | 'en'::character varying |  |
| `notification_enabled` | boolean | NO | true |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `staff_departments`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `staff_dept_id` | integer | NO | autoincrement (sequence) | PK |
| `name` | character varying(150) | NO |  |  |
| `is_active` | boolean | NO | true |  |
| `sort_order` | integer | NO | 0 |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `student_parents`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `sp_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `parent_id` | bigint | NO |  |  |
| `relationship` | character varying(50) | NO | 'Guardian'::character varying |  |
| `is_primary` | boolean | NO | false |  |
| `created_at` | timestamp with time zone | NO | now() |  |

### `student_risk_records`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `risk_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `risk_category` | character varying(80) | NO |  |  |
| `risk_level` | character varying(20) | NO | 'Medium'::character varying |  |
| `reason` | text | NO |  |  |
| `identified_by` | bigint | YES |  |  |
| `identified_date` | date | NO | CURRENT_DATE |  |
| `review_status` | character varying(20) | NO | 'open'::character varying |  |
| `resolution_notes` | text | YES |  |  |
| `resolved_date` | date | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `student_transfers`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `transfer_id` | bigint | NO | autoincrement (sequence) | PK |
| `student_id` | character varying(50) | NO |  |  |
| `old_program_id` | bigint | YES |  |  |
| `old_department_id` | bigint | YES |  |  |
| `old_semester_id` | bigint | YES |  |  |
| `old_section_id` | bigint | YES |  |  |
| `new_program_id` | bigint | NO |  |  |
| `new_department_id` | bigint | NO |  |  |
| `new_semester_id` | bigint | NO |  |  |
| `new_section_id` | bigint | NO |  |  |
| `reason` | character varying(500) | YES |  |  |
| `document_url` | character varying(500) | YES |  |  |
| `transfer_date` | date | NO | CURRENT_DATE |  |
| `created_at` | timestamp with time zone | NO | now() |  |

### `students`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `library_id` | character varying(50) | NO |  | PK |
| `usn` | character varying(50) | YES |  |  |
| `name` | character varying(150) | NO |  |  |
| `email` | character varying(150) | YES |  |  |
| `phone` | character varying(20) | YES |  |  |
| `gender` | character varying(10) | NO |  |  |
| `program_id` | bigint | NO |  |  |
| `department_id` | bigint | NO |  |  |
| `semester_id` | bigint | NO |  |  |
| `section_id` | bigint | NO |  |  |
| `academic_year` | character varying(20) | NO |  |  |
| `status` | character varying(20) | NO | 'Enrolled'::character varying |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |
| `is_cr` | boolean | NO | false |  |

### `subjects`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `subject_id` | bigint | NO | autoincrement (sequence) | PK |
| `subject_code` | character varying(20) | NO |  |  |
| `subject_name` | character varying(100) | NO |  |  |
| `credits` | integer | YES |  |  |
| `program_id` | bigint | NO |  |  |
| `semester_id` | bigint | NO |  |  |
| `department_id` | bigint | NO |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `timetable`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `timetable_id` | bigint | NO | autoincrement (sequence) | PK |
| `class_id` | bigint | NO |  |  |
| `day_of_week` | character varying(10) | NO |  |  |
| `period` | integer | NO |  |  |
| `room_number` | character varying(20) | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `user_roles`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `user_role_id` | bigint | NO | autoincrement (sequence) | PK |
| `user_id` | bigint | NO |  |  |
| `role_id` | bigint | NO |  |  |
| `scope_department_id` | bigint | YES |  |  |
| `scope_section_id` | bigint | YES |  |  |
| `scope_academic_year` | character varying(20) | YES |  |  |
| `is_active` | boolean | NO | true |  |
| `assigned_by` | bigint | YES |  |  |
| `assigned_at` | timestamp with time zone | NO | now() |  |
| `deactivated_at` | timestamp with time zone | YES |  |  |
| `notes` | text | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

### `users`

| Column | Type | Null | Default | PK |
|---|---|---|---|---|
| `user_id` | bigint | NO | autoincrement (sequence) | PK |
| `username` | character varying(50) | NO |  |  |
| `email` | character varying(150) | NO |  |  |
| `password_hash` | character varying(255) | NO |  |  |
| `role_id` | bigint | YES |  |  |
| `faculty_id` | bigint | YES |  |  |
| `student_id` | character varying(50) | YES |  |  |
| `status` | character varying(20) | NO | 'active'::character varying |  |
| `last_login` | timestamp with time zone | YES |  |  |
| `created_at` | timestamp with time zone | NO | now() |  |
| `updated_at` | timestamp with time zone | NO | now() |  |

## B. All Foreign Key Relationships

Cardinality: every FK below is **many-to-one** (many rows in the source table may reference one row of the target table) unless the source column is UNIQUE â€” those cases are marked one-to-one. Junction tables implementing many-to-many relationships are marked explicitly.

| Source table | Source column | Target table | Target column | ON DELETE | ON UPDATE | Cardinality |
|---|---|---|---|---|---|---|
| `achievements` | `faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `achievements` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `activities` | `faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `activities` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `administrative_tasks` | `assigned_to_faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `administrative_tasks` | `assigned_to_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `administrative_tasks` | `created_by_faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `administrative_tasks` | `created_by_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `administrative_tasks` | `department_id` | `departments` | `department_id` | SET NULL | NO ACTION | many-to-one |
| `admission_applications` | `enrolled_student_id` | `students` | `library_id` | SET NULL | NO ACTION | many-to-one |
| `admission_applications` | `processed_by` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `admission_applications` | `program_id` | `programs` | `program_id` | RESTRICT | NO ACTION | many-to-one |
| `announcements` | `author_faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `announcements` | `author_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `announcements` | `department_id` | `departments` | `department_id` | SET NULL | NO ACTION | many-to-one |
| `announcements` | `section_id` | `sections` | `section_id` | SET NULL | NO ACTION | many-to-one |
| `assignment_submissions` | `assignment_id` | `assignments` | `assignment_id` | CASCADE | NO ACTION | many-to-one |
| `assignment_submissions` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `assignments` | `class_id` | `classes` | `class_id` | RESTRICT | NO ACTION | many-to-one |
| `attendance` | `class_id` | `classes` | `class_id` | RESTRICT | NO ACTION | many-to-one |
| `attendance` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `audit_logs` | `department_id` | `departments` | `department_id` | NO ACTION | NO ACTION | many-to-one |
| `audit_logs` | `performed_by_employee_id` | `faculty` | `employee_id` | NO ACTION | NO ACTION | many-to-one |
| `audit_logs` | `user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `class_teacher_assignments` | `assigned_by` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `class_teacher_assignments` | `faculty_id` | `faculty` | `faculty_id` | RESTRICT | NO ACTION | many-to-one |
| `class_teacher_assignments` | `section_id` | `sections` | `section_id` | RESTRICT | NO ACTION | many-to-one |
| `classes` | `class_teacher_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `classes` | `faculty_id` | `faculty` | `faculty_id` | RESTRICT | NO ACTION | many-to-one |
| `classes` | `section_id` | `sections` | `section_id` | RESTRICT | NO ACTION | many-to-one |
| `classes` | `semester_id` | `semesters` | `semester_id` | RESTRICT | NO ACTION | many-to-one |
| `classes` | `subject_id` | `subjects` | `subject_id` | RESTRICT | NO ACTION | many-to-one |
| `coordinator_assignments` | `department_id` | `departments` | `department_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `coordinator_assignments` | `faculty_id` | `faculty` | `faculty_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `coordinator_assignments` | `role_id` | `roles` | `role_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `cr_assignments` | `appointed_by` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `cr_assignments` | `section_id` | `sections` | `section_id` | RESTRICT | NO ACTION | many-to-one |
| `cr_assignments` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `departments` | `hod_faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `exam_results` | `entered_by` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `exam_results` | `semester_id` | `semesters` | `semester_id` | RESTRICT | NO ACTION | many-to-one |
| `exam_results` | `student_id` | `students` | `library_id` | RESTRICT | NO ACTION | many-to-one |
| `exam_results` | `subject_id` | `subjects` | `subject_id` | RESTRICT | NO ACTION | many-to-one |
| `faculty` | `department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `faculty_documents` | `employee_id` | `faculty` | `employee_id` | CASCADE | NO ACTION | many-to-one |
| `faculty_subjects` | `faculty_id` | `faculty` | `faculty_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `faculty_subjects` | `subject_id` | `subjects` | `subject_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `fee_payments` | `fee_structure_id` | `fee_structures` | `fee_structure_id` | RESTRICT | NO ACTION | many-to-one |
| `fee_payments` | `processed_by` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `fee_payments` | `student_id` | `students` | `library_id` | RESTRICT | NO ACTION | many-to-one |
| `fee_structures` | `department_id` | `departments` | `department_id` | SET NULL | NO ACTION | many-to-one |
| `fee_structures` | `program_id` | `programs` | `program_id` | RESTRICT | NO ACTION | many-to-one |
| `fee_structures` | `semester_id` | `semesters` | `semester_id` | SET NULL | NO ACTION | many-to-one |
| `ia_marks` | `class_id` | `classes` | `class_id` | RESTRICT | NO ACTION | many-to-one |
| `ia_marks` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `ia_submission_status` | `approved_by` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `ia_submission_status` | `class_id` | `classes` | `class_id` | RESTRICT | NO ACTION | many-to-one |
| `ia_submission_status` | `submitted_by` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `lab_bookings` | `approved_by` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `lab_bookings` | `class_id` | `classes` | `class_id` | SET NULL | NO ACTION | many-to-one |
| `lab_bookings` | `faculty_id` | `faculty` | `faculty_id` | RESTRICT | NO ACTION | many-to-one |
| `lab_bookings` | `lab_id` | `laboratories` | `lab_id` | RESTRICT | NO ACTION | many-to-one |
| `laboratories` | `department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_action_items` | `assigned_to_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `meeting_action_items` | `created_by_user_id` | `users` | `user_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_action_items` | `meeting_id` | `meetings` | `meeting_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_action_items` | `updated_by_user_id` | `users` | `user_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_approvals` | `approver_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `meeting_approvals` | `meeting_id` | `meetings` | `meeting_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_documents` | `meeting_id` | `meetings` | `meeting_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_documents` | `uploaded_by_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `meeting_minutes` | `last_updated_by_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `meeting_minutes` | `meeting_id` | `meetings` | `meeting_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_minutes` | `recorded_by_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `meeting_notifications` | `meeting_id` | `meetings` | `meeting_id` | CASCADE | NO ACTION | many-to-one |
| `meeting_notifications` | `recipient_employee_id` | `faculty` | `employee_id` | CASCADE | NO ACTION | many-to-one |
| `meeting_notifications` | `recipient_user_id` | `users` | `user_id` | CASCADE | NO ACTION | many-to-one |
| `meeting_participants` | `meeting_id` | `meetings` | `meeting_id` | RESTRICT | NO ACTION | many-to-one |
| `meeting_participants` | `participant_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `meetings` | `department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `meetings` | `original_meeting_id` | `meetings` | `meeting_id` | SET NULL | NO ACTION | many-to-one |
| `meetings` | `requester_user_id` | `users` | `user_id` | RESTRICT | NO ACTION | many-to-one |
| `mentor_activities` | `faculty_id` | `faculty` | `faculty_id` | RESTRICT | NO ACTION | many-to-one |
| `mentor_activities` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `mentor_assignments` | `assigned_by` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `mentor_assignments` | `faculty_id` | `faculty` | `faculty_id` | RESTRICT | NO ACTION | many-to-one |
| `mentor_assignments` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `mentor_meetings` | `faculty_id` | `faculty` | `faculty_id` | RESTRICT | NO ACTION | many-to-one |
| `mentor_meetings` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `non_teaching_staff` | `staff_dept_id` | `staff_departments` | `staff_dept_id` | SET NULL | NO ACTION | many-to-one |
| `notifications` | `user_id` | `users` | `user_id` | CASCADE | NO ACTION | many-to-one |
| `parents` | `user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `placement_drives` | `coordinator_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `placement_drives` | `department_id` | `departments` | `department_id` | SET NULL | NO ACTION | many-to-one |
| `placements` | `drive_id` | `placement_drives` | `drive_id` | SET NULL | NO ACTION | many-to-one |
| `placements` | `recorded_by` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `placements` | `student_id` | `students` | `library_id` | RESTRICT | NO ACTION | many-to-one |
| `programs` | `department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `refresh_tokens` | `user_id` | `users` | `user_id` | CASCADE | NO ACTION | many-to-one |
| `request_approvals` | `approver_faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `request_approvals` | `approver_user_id` | `users` | `user_id` | SET NULL | NO ACTION | many-to-one |
| `request_approvals` | `request_id` | `requests` | `request_id` | CASCADE | NO ACTION | many-to-one |
| `requests` | `request_type_id` | `request_types` | `request_type_id` | RESTRICT | NO ACTION | many-to-one |
| `requests` | `requester_faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `requests` | `requester_student_id` | `students` | `library_id` | SET NULL | NO ACTION | many-to-one |
| `sections` | `department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `sections` | `semester_id` | `semesters` | `semester_id` | RESTRICT | NO ACTION | many-to-one |
| `settings` | `user_id` | `users` | `user_id` | CASCADE | NO ACTION | many-to-one |
| `student_parents` | `parent_id` | `parents` | `parent_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `student_parents` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `student_risk_records` | `identified_by` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `student_risk_records` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `student_transfers` | `new_department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `student_transfers` | `new_program_id` | `programs` | `program_id` | RESTRICT | NO ACTION | many-to-one |
| `student_transfers` | `new_section_id` | `sections` | `section_id` | RESTRICT | NO ACTION | many-to-one |
| `student_transfers` | `new_semester_id` | `semesters` | `semester_id` | RESTRICT | NO ACTION | many-to-one |
| `student_transfers` | `old_department_id` | `departments` | `department_id` | SET NULL | NO ACTION | many-to-one |
| `student_transfers` | `old_program_id` | `programs` | `program_id` | SET NULL | NO ACTION | many-to-one |
| `student_transfers` | `old_section_id` | `sections` | `section_id` | SET NULL | NO ACTION | many-to-one |
| `student_transfers` | `old_semester_id` | `semesters` | `semester_id` | SET NULL | NO ACTION | many-to-one |
| `student_transfers` | `student_id` | `students` | `library_id` | CASCADE | NO ACTION | many-to-one |
| `students` | `department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `students` | `program_id` | `programs` | `program_id` | RESTRICT | NO ACTION | many-to-one |
| `students` | `section_id` | `sections` | `section_id` | RESTRICT | NO ACTION | many-to-one |
| `students` | `semester_id` | `semesters` | `semester_id` | RESTRICT | NO ACTION | many-to-one |
| `subjects` | `department_id` | `departments` | `department_id` | RESTRICT | NO ACTION | many-to-one |
| `subjects` | `program_id` | `programs` | `program_id` | RESTRICT | NO ACTION | many-to-one |
| `subjects` | `semester_id` | `semesters` | `semester_id` | RESTRICT | NO ACTION | many-to-one |
| `timetable` | `class_id` | `classes` | `class_id` | RESTRICT | NO ACTION | many-to-one |
| `user_roles` | `assigned_by` | `users` | `user_id` | SET NULL | NO ACTION | junction table (many-to-many participant) |
| `user_roles` | `role_id` | `roles` | `role_id` | RESTRICT | NO ACTION | junction table (many-to-many participant) |
| `user_roles` | `scope_department_id` | `departments` | `department_id` | SET NULL | NO ACTION | junction table (many-to-many participant) |
| `user_roles` | `scope_section_id` | `sections` | `section_id` | SET NULL | NO ACTION | junction table (many-to-many participant) |
| `user_roles` | `user_id` | `users` | `user_id` | CASCADE | NO ACTION | junction table (many-to-many participant) |
| `users` | `faculty_id` | `faculty` | `faculty_id` | SET NULL | NO ACTION | many-to-one |
| `users` | `role_id` | `roles` | `role_id` | SET NULL | NO ACTION | many-to-one |
| `users` | `student_id` | `students` | `library_id` | SET NULL | NO ACTION | many-to-one |

## C. Unique Constraints and Unique Indexes (excluding primary keys)

Partial unique indexes (with WHERE clauses) are noted. No NULLS NOT DISTINCT indexes exist in this schema.

| Table | Index name | Definition |
|---|---|---|
| `academic_settings` | `academic_settings_academic_year_key` | `CREATE UNIQUE INDEX academic_settings_academic_year_key ON public.academic_settings USING btree (academic_year)` |
| `assignment_submissions` | `assignment_submissions_assignment_id_student_id_key` | `CREATE UNIQUE INDEX assignment_submissions_assignment_id_student_id_key ON public.assignment_submissions USING btree (assignment_id, student_id)` |
| `attendance` | `attendance_student_id_class_id_attendance_date_key` | `CREATE UNIQUE INDEX attendance_student_id_class_id_attendance_date_key ON public.attendance USING btree (student_id, class_id, attendance_date)` |
| `class_teacher_assignments` | `uq_cta_active_section_year` | `CREATE UNIQUE INDEX uq_cta_active_section_year ON public.class_teacher_assignments USING btree (section_id, academic_year) WHERE (is_active = true)` |
| `classes` | `classes_semester_id_section_id_subject_id_academic_year_key` | `CREATE UNIQUE INDEX classes_semester_id_section_id_subject_id_academic_year_key ON public.classes USING btree (semester_id, section_id, subject_id, academic_year)` |
| `coordinator_assignments` | `coordinator_assignments_faculty_id_role_id_department_id_key` | `CREATE UNIQUE INDEX coordinator_assignments_faculty_id_role_id_department_id_key ON public.coordinator_assignments USING btree (faculty_id, role_id, department_id)` |
| `cr_assignments` | `uq_cr_active_section` | `CREATE UNIQUE INDEX uq_cr_active_section ON public.cr_assignments USING btree (section_id, academic_year) WHERE (is_active = true)` |
| `departments` | `departments_department_code_key` | `CREATE UNIQUE INDEX departments_department_code_key ON public.departments USING btree (department_code)` |
| `departments` | `departments_department_name_key` | `CREATE UNIQUE INDEX departments_department_name_key ON public.departments USING btree (department_name)` |
| `exam_results` | `uq_exam_result` | `CREATE UNIQUE INDEX uq_exam_result ON public.exam_results USING btree (student_id, subject_id, academic_year, exam_type, attempt_number)` |
| `faculty` | `faculty_email_key` | `CREATE UNIQUE INDEX faculty_email_key ON public.faculty USING btree (email)` |
| `faculty` | `faculty_employee_id_key` | `CREATE UNIQUE INDEX faculty_employee_id_key ON public.faculty USING btree (employee_id)` |
| `faculty` | `faculty_username_key` | `CREATE UNIQUE INDEX faculty_username_key ON public.faculty USING btree (username)` |
| `fee_structures` | `uq_fee_struct_no_sem` | `CREATE UNIQUE INDEX uq_fee_struct_no_sem ON public.fee_structures USING btree (academic_year, program_id, fee_category) WHERE (semester_id IS NULL)` |
| `fee_structures` | `uq_fee_struct_with_sem` | `CREATE UNIQUE INDEX uq_fee_struct_with_sem ON public.fee_structures USING btree (academic_year, program_id, semester_id, fee_category) WHERE (semester_id IS NOT NULL)` |
| `ia_marks` | `ia_marks_student_id_class_id_key` | `CREATE UNIQUE INDEX ia_marks_student_id_class_id_key ON public.ia_marks USING btree (student_id, class_id)` |
| `ia_submission_status` | `uq_ia_submission` | `CREATE UNIQUE INDEX uq_ia_submission ON public.ia_submission_status USING btree (class_id, ia_number, academic_year)` |
| `laboratories` | `laboratories_lab_code_key` | `CREATE UNIQUE INDEX laboratories_lab_code_key ON public.laboratories USING btree (lab_code)` |
| `meeting_approvals` | `meeting_approvals_meeting_id_approver_user_id_key` | `CREATE UNIQUE INDEX meeting_approvals_meeting_id_approver_user_id_key ON public.meeting_approvals USING btree (meeting_id, approver_user_id)` |
| `meeting_minutes` | `meeting_minutes_meeting_id_key` | `CREATE UNIQUE INDEX meeting_minutes_meeting_id_key ON public.meeting_minutes USING btree (meeting_id)` |
| `meeting_notifications` | `idx_meeting_notifications_employee_unique` | `CREATE UNIQUE INDEX idx_meeting_notifications_employee_unique ON public.meeting_notifications USING btree (meeting_id, recipient_employee_id) WHERE (recipient_employee_id IS NOT NULL)` |
| `meeting_notifications` | `idx_meeting_notifications_user_unique` | `CREATE UNIQUE INDEX idx_meeting_notifications_user_unique ON public.meeting_notifications USING btree (meeting_id, recipient_user_id) WHERE ((recipient_employee_id IS NULL) AND (recipient_user_id IS NOT NULL))` |
| `meeting_participants` | `meeting_participants_meeting_id_participant_user_id_key` | `CREATE UNIQUE INDEX meeting_participants_meeting_id_participant_user_id_key ON public.meeting_participants USING btree (meeting_id, participant_user_id)` |
| `mentor_assignments` | `uq_mentor_active_student_year` | `CREATE UNIQUE INDEX uq_mentor_active_student_year ON public.mentor_assignments USING btree (student_id, academic_year) WHERE (is_active = true)` |
| `non_teaching_staff` | `non_teaching_staff_email_key` | `CREATE UNIQUE INDEX non_teaching_staff_email_key ON public.non_teaching_staff USING btree (email)` |
| `non_teaching_staff` | `non_teaching_staff_employee_id_key` | `CREATE UNIQUE INDEX non_teaching_staff_employee_id_key ON public.non_teaching_staff USING btree (employee_id)` |
| `parents` | `parents_email_key` | `CREATE UNIQUE INDEX parents_email_key ON public.parents USING btree (email)` |
| `programs` | `programs_program_code_key` | `CREATE UNIQUE INDEX programs_program_code_key ON public.programs USING btree (program_code)` |
| `programs` | `programs_program_name_key` | `CREATE UNIQUE INDEX programs_program_name_key ON public.programs USING btree (program_name)` |
| `refresh_tokens` | `refresh_tokens_token_hash_key` | `CREATE UNIQUE INDEX refresh_tokens_token_hash_key ON public.refresh_tokens USING btree (token_hash)` |
| `request_approvals` | `request_approvals_request_id_approval_level_key` | `CREATE UNIQUE INDEX request_approvals_request_id_approval_level_key ON public.request_approvals USING btree (request_id, approval_level)` |
| `request_types` | `request_types_type_name_key` | `CREATE UNIQUE INDEX request_types_type_name_key ON public.request_types USING btree (type_name)` |
| `roles` | `roles_role_name_key` | `CREATE UNIQUE INDEX roles_role_name_key ON public.roles USING btree (role_name)` |
| `sections` | `sections_section_name_semester_id_department_id_key` | `CREATE UNIQUE INDEX sections_section_name_semester_id_department_id_key ON public.sections USING btree (section_name, semester_id, department_id)` |
| `semesters` | `semesters_semester_number_key` | `CREATE UNIQUE INDEX semesters_semester_number_key ON public.semesters USING btree (semester_number)` |
| `settings` | `settings_user_id_key` | `CREATE UNIQUE INDEX settings_user_id_key ON public.settings USING btree (user_id)` |
| `staff_departments` | `staff_departments_name_key` | `CREATE UNIQUE INDEX staff_departments_name_key ON public.staff_departments USING btree (name)` |
| `student_parents` | `student_parents_student_id_parent_id_key` | `CREATE UNIQUE INDEX student_parents_student_id_parent_id_key ON public.student_parents USING btree (student_id, parent_id)` |
| `students` | `students_email_key` | `CREATE UNIQUE INDEX students_email_key ON public.students USING btree (email)` |
| `students` | `students_usn_key` | `CREATE UNIQUE INDEX students_usn_key ON public.students USING btree (usn)` |
| `subjects` | `subjects_subject_code_key` | `CREATE UNIQUE INDEX subjects_subject_code_key ON public.subjects USING btree (subject_code)` |
| `timetable` | `timetable_class_id_day_of_week_period_key` | `CREATE UNIQUE INDEX timetable_class_id_day_of_week_period_key ON public.timetable USING btree (class_id, day_of_week, period)` |
| `user_roles` | `uq_user_roles_active` | `CREATE UNIQUE INDEX uq_user_roles_active ON public.user_roles USING btree (user_id, role_id, scope_department_id, scope_section_id, scope_academic_year)` |
| `user_roles` | `uq_user_roles_null_scope` | `CREATE UNIQUE INDEX uq_user_roles_null_scope ON public.user_roles USING btree (user_id, role_id) WHERE ((scope_department_id IS NULL) AND (scope_section_id IS NULL) AND (scope_academic_year IS NULL))` |
| `users` | `users_email_key` | `CREATE UNIQUE INDEX users_email_key ON public.users USING btree (email)` |
| `users` | `users_username_key` | `CREATE UNIQUE INDEX users_username_key ON public.users USING btree (username)` |

## D. Relationship Mapping by Functional Area
Each entry reads: source table ? target table via the source column. `*` marks junction tables (many-to-many).

### Users and roles
- `audit_logs`.department_id ? `departments` (department_id)
- `audit_logs`.performed_by_employee_id ? `faculty` (performed_by_employee_id)
- `audit_logs`.user_id ? `users` (user_id)
- `notifications`.user_id ? `users` (user_id)
- `refresh_tokens`.user_id ? `users` (user_id)
- `settings`.user_id ? `users` (user_id)
- `user_roles`.assigned_by ? `users` (assigned_by) *
- `user_roles`.role_id ? `roles` (role_id) *
- `user_roles`.scope_department_id ? `departments` (scope_department_id) *
- `user_roles`.scope_section_id ? `sections` (scope_section_id) *
- `user_roles`.user_id ? `users` (user_id) *
- `users`.faculty_id ? `faculty` (faculty_id)
- `users`.role_id ? `roles` (role_id)
- `users`.student_id ? `students` (student_id)

### Students and parents
- `parents`.user_id ? `users` (user_id)
- `student_parents`.parent_id ? `parents` (parent_id) *
- `student_parents`.student_id ? `students` (student_id) *
- `students`.department_id ? `departments` (department_id)
- `students`.program_id ? `programs` (program_id)
- `students`.section_id ? `sections` (section_id)
- `students`.semester_id ? `semesters` (semester_id)

### Departments, faculty and assignments
- `coordinator_assignments`.department_id ? `departments` (department_id) *
- `coordinator_assignments`.faculty_id ? `faculty` (faculty_id) *
- `coordinator_assignments`.role_id ? `roles` (role_id) *
- `departments`.hod_faculty_id ? `faculty` (hod_faculty_id)
- `faculty`.department_id ? `departments` (department_id)
- `faculty_documents`.employee_id ? `faculty` (employee_id)
- `faculty_subjects`.faculty_id ? `faculty` (faculty_id) *
- `faculty_subjects`.subject_id ? `subjects` (subject_id) *
- `non_teaching_staff`.staff_dept_id ? `staff_departments` (staff_dept_id)

### Mentor system
- `mentor_activities`.faculty_id ? `faculty` (faculty_id)
- `mentor_activities`.student_id ? `students` (student_id)
- `mentor_assignments`.assigned_by ? `faculty` (assigned_by)
- `mentor_assignments`.faculty_id ? `faculty` (faculty_id)
- `mentor_assignments`.student_id ? `students` (student_id)
- `mentor_meetings`.faculty_id ? `faculty` (faculty_id)
- `mentor_meetings`.student_id ? `students` (student_id)
- `student_risk_records`.identified_by ? `faculty` (identified_by)
- `student_risk_records`.student_id ? `students` (student_id)

### CR and class teachers
- `class_teacher_assignments`.assigned_by ? `faculty` (assigned_by)
- `class_teacher_assignments`.faculty_id ? `faculty` (faculty_id)
- `class_teacher_assignments`.section_id ? `sections` (section_id)
- `cr_assignments`.appointed_by ? `users` (appointed_by)
- `cr_assignments`.section_id ? `sections` (section_id)
- `cr_assignments`.student_id ? `students` (student_id)

### Academic core, timetable, attendance, IA and assignments
- `achievements`.faculty_id ? `faculty` (faculty_id)
- `achievements`.student_id ? `students` (student_id)
- `activities`.faculty_id ? `faculty` (faculty_id)
- `activities`.student_id ? `students` (student_id)
- `assignment_submissions`.assignment_id ? `assignments` (assignment_id)
- `assignment_submissions`.student_id ? `students` (student_id)
- `assignments`.class_id ? `classes` (class_id)
- `attendance`.class_id ? `classes` (class_id)
- `attendance`.student_id ? `students` (student_id)
- `classes`.class_teacher_id ? `faculty` (class_teacher_id)
- `classes`.faculty_id ? `faculty` (faculty_id)
- `classes`.section_id ? `sections` (section_id)
- `classes`.semester_id ? `semesters` (semester_id)
- `classes`.subject_id ? `subjects` (subject_id)
- `ia_marks`.class_id ? `classes` (class_id)
- `ia_marks`.student_id ? `students` (student_id)
- `ia_submission_status`.approved_by ? `faculty` (approved_by)
- `ia_submission_status`.class_id ? `classes` (class_id)
- `ia_submission_status`.submitted_by ? `faculty` (submitted_by)
- `programs`.department_id ? `departments` (department_id)
- `sections`.department_id ? `departments` (department_id)
- `sections`.semester_id ? `semesters` (semester_id)
- `student_transfers`.new_department_id ? `departments` (new_department_id)
- `student_transfers`.new_program_id ? `programs` (new_program_id)
- `student_transfers`.new_section_id ? `sections` (new_section_id)
- `student_transfers`.new_semester_id ? `semesters` (new_semester_id)
- `student_transfers`.old_department_id ? `departments` (old_department_id)
- `student_transfers`.old_program_id ? `programs` (old_program_id)
- `student_transfers`.old_section_id ? `sections` (old_section_id)
- `student_transfers`.old_semester_id ? `semesters` (old_semester_id)
- `student_transfers`.student_id ? `students` (student_id)
- `subjects`.department_id ? `departments` (department_id)
- `subjects`.program_id ? `programs` (program_id)
- `subjects`.semester_id ? `semesters` (semester_id)
- `timetable`.class_id ? `classes` (class_id)

### Laboratories and bookings
- `lab_bookings`.approved_by ? `faculty` (approved_by)
- `lab_bookings`.class_id ? `classes` (class_id)
- `lab_bookings`.faculty_id ? `faculty` (faculty_id)
- `lab_bookings`.lab_id ? `laboratories` (lab_id)
- `laboratories`.department_id ? `departments` (department_id)

### Fees
- `fee_payments`.fee_structure_id ? `fee_structures` (fee_structure_id)
- `fee_payments`.processed_by ? `users` (processed_by)
- `fee_payments`.student_id ? `students` (student_id)
- `fee_structures`.department_id ? `departments` (department_id)
- `fee_structures`.program_id ? `programs` (program_id)
- `fee_structures`.semester_id ? `semesters` (semester_id)

### Examination results
- `exam_results`.entered_by ? `users` (entered_by)
- `exam_results`.semester_id ? `semesters` (semester_id)
- `exam_results`.student_id ? `students` (student_id)
- `exam_results`.subject_id ? `subjects` (subject_id)

### Placements
- `placement_drives`.coordinator_id ? `faculty` (coordinator_id)
- `placement_drives`.department_id ? `departments` (department_id)
- `placements`.drive_id ? `placement_drives` (drive_id)
- `placements`.recorded_by ? `faculty` (recorded_by)
- `placements`.student_id ? `students` (student_id)

### Admissions
- `admission_applications`.enrolled_student_id ? `students` (enrolled_student_id)
- `admission_applications`.processed_by ? `users` (processed_by)
- `admission_applications`.program_id ? `programs` (program_id)

### Requests and approvals
- `request_approvals`.approver_faculty_id ? `faculty` (approver_faculty_id)
- `request_approvals`.approver_user_id ? `users` (approver_user_id)
- `request_approvals`.request_id ? `requests` (request_id)
- `requests`.request_type_id ? `request_types` (request_type_id)
- `requests`.requester_faculty_id ? `faculty` (requester_faculty_id)
- `requests`.requester_student_id ? `students` (requester_student_id)

### Announcements and administrative tasks
- `administrative_tasks`.assigned_to_faculty_id ? `faculty` (assigned_to_faculty_id)
- `administrative_tasks`.assigned_to_user_id ? `users` (assigned_to_user_id)
- `administrative_tasks`.created_by_faculty_id ? `faculty` (created_by_faculty_id)
- `administrative_tasks`.created_by_user_id ? `users` (created_by_user_id)
- `administrative_tasks`.department_id ? `departments` (department_id)
- `announcements`.author_faculty_id ? `faculty` (author_faculty_id)
- `announcements`.author_user_id ? `users` (author_user_id)
- `announcements`.department_id ? `departments` (department_id)
- `announcements`.section_id ? `sections` (section_id)

### Meeting management (existing)
- `meeting_action_items`.assigned_to_user_id ? `users` (assigned_to_user_id)
- `meeting_action_items`.created_by_user_id ? `users` (created_by_user_id)
- `meeting_action_items`.meeting_id ? `meetings` (meeting_id)
- `meeting_action_items`.updated_by_user_id ? `users` (updated_by_user_id)
- `meeting_approvals`.approver_user_id ? `users` (approver_user_id)
- `meeting_approvals`.meeting_id ? `meetings` (meeting_id)
- `meeting_documents`.meeting_id ? `meetings` (meeting_id)
- `meeting_documents`.uploaded_by_user_id ? `users` (uploaded_by_user_id)
- `meeting_minutes`.last_updated_by_user_id ? `users` (last_updated_by_user_id)
- `meeting_minutes`.meeting_id ? `meetings` (meeting_id)
- `meeting_minutes`.recorded_by_user_id ? `users` (recorded_by_user_id)
- `meeting_notifications`.meeting_id ? `meetings` (meeting_id)
- `meeting_notifications`.recipient_employee_id ? `faculty` (recipient_employee_id)
- `meeting_notifications`.recipient_user_id ? `users` (recipient_user_id)
- `meeting_participants`.meeting_id ? `meetings` (meeting_id)
- `meeting_participants`.participant_user_id ? `users` (participant_user_id)
- `meetings`.department_id ? `departments` (department_id)
- `meetings`.original_meeting_id ? `meetings` (original_meeting_id)
- `meetings`.requester_user_id ? `users` (requester_user_id)

### Personal schedules (existing)
- (no foreign keys declared in this area)

## E. Tables Without Declared Foreign Keys
The following base tables have no foreign-key constraints in either direction. Relationships for these tables must not be inferred from column names:

- ``academic_settings`` — standalone configuration row (current academic year and semester type). No relationships.
- ``schedules`` — ``user_id`` is a plain VARCHAR storing an employee_id or admin username with **no** foreign key. This is a known, documented design limitation (see database/README.md, Known Limitations).

All other 57 base tables participate in foreign-key relationships.

## F. Views (read-only, not part of the ER diagram as entities)
The following 9 views exist. They are derived objects, not base entities:

- `v_student_attendance_summary` — Per student per class attendance counts and percentage
- `v_ia_marks_summary` — Per student per class IA marks with submission workflow status
- `v_department_headcount` — Per department faculty and student counts by status
- `v_placement_summary` — Per department per year placement statistics
- `v_department_performance_summary` — Per department per year attendance and IA averages
- `v_fee_collection_summary` — Per program per year billed vs collected fees
- `v_admission_summary` — Per program per year application funnel counts
- `v_mentor_student_summary` — Per mentor active mentee, risk and meeting counts
- `v_hod_department_summary` — Composite per-department HOD dashboard summary

**Verification note:** ``v_md_dashboard_summary`` does **not** physically exist in the database. MD portal reporting must compose the existing views above (``v_department_headcount``, ``v_placement_summary``, ``v_fee_collection_summary``, ``v_admission_summary``) directly.

## G. Extraction Method
All content in this file was extracted directly from the live `education_erp` database via PostgreSQL catalog queries (``information_schema.columns``, ``information_schema.table_constraints``, ``information_schema.key_column_usage``, ``information_schema.referential_constraints``, ``pg_index``, ``pg_get_indexdef``). No table or column names were recalled from memory or earlier drafts.

