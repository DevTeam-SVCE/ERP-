# Live catalog snapshot (Phase 1A)

Generated from `erp_p0_fresh` after a full bootstrap on 2026-12-21 (PostgreSQL 17.11). The backup DB (`erp_complete_backup.sql` + bootstrap) is structurally identical.

## Tables (59)

| Module | Table | Columns |
|---|---|---|
| Academic core | academic_settings | 5 |
| Academic core | achievements | 11 |
| Academic core | activities | 10 |
| Academic core | assignment_submissions | 7 |
| Academic core | assignments | 10 |
| Academic core | attendance | 7 |
| Academic core | class_teacher_assignments | 11 |
| Academic core | classes | 9 |
| Academic core | coordinator_assignments | 8 |
| Academic core | cr_assignments | 11 |
| Academic core | departments | 7 |
| Academic core | exam_results | 16 |
| Academic core | faculty | 18 |
| Academic core | faculty_documents | 7 |
| Academic core | faculty_subjects | 3 |
| Academic core | ia_marks | 9 |
| Academic core | ia_submission_status | 13 |
| Academic core | programs | 7 |
| Academic core | schedules | 10 |
| Academic core | sections | 6 |
| Academic core | semesters | 4 |
| Academic core | student_transfers | 14 |
| Academic core | students | 15 |
| Academic core | subjects | 9 |
| Academic core | timetable | 7 |
| Fees | fee_payments | 14 |
| Fees | fee_structures | 12 |
| Identity & access | audit_logs | 10 |
| Identity & access | notifications | 6 |
| Identity & access | parents | 9 |
| Identity & access | refresh_tokens | 6 |
| Identity & access | roles | 5 |
| Identity & access | settings | 7 |
| Identity & access | student_parents | 6 |
| Identity & access | user_roles | 13 |
| Identity & access | users | 11 |
| Labs | lab_bookings | 14 |
| Labs | laboratories | 10 |
| Meetings | meeting_action_items | 14 |
| Meetings | meeting_approvals | 8 |
| Meetings | meeting_documents | 11 |
| Meetings | meeting_minutes | 9 |
| Meetings | meeting_notifications | 8 |
| Meetings | meeting_participants | 10 |
| Meetings | meetings | 23 |
| Mentoring | mentor_activities | 11 |
| Mentoring | mentor_assignments | 11 |
| Mentoring | mentor_meetings | 13 |
| Mentoring | student_risk_records | 12 |
| Non-teaching staff | non_teaching_staff | 13 |
| Non-teaching staff | staff_departments | 6 |
| Placements & admissions | admission_applications | 21 |
| Placements & admissions | placement_drives | 19 |
| Placements & admissions | placements | 17 |
| Requests & announcements | administrative_tasks | 15 |
| Requests & announcements | announcements | 12 |
| Requests & announcements | request_approvals | 10 |
| Requests & announcements | request_types | 6 |
| Requests & announcements | requests | 13 |

## Foreign keys and delete rules (137)

| Module | Column | References | ON DELETE | Types (col / ref) |
|---|---|---|---|---|
| Academic core | achievements.faculty_id | faculty.faculty_id | SET NULL | bigint |
| Academic core | achievements.student_id | students.library_id | CASCADE | character varying(50) |
| Academic core | activities.faculty_id | faculty.faculty_id | SET NULL | bigint |
| Academic core | activities.student_id | students.library_id | CASCADE | character varying(50) |
| Academic core | assignment_submissions.assignment_id | assignments.assignment_id | CASCADE | bigint |
| Academic core | assignment_submissions.student_id | students.library_id | CASCADE | character varying(50) |
| Academic core | assignments.class_id | classes.class_id | RESTRICT | bigint |
| Academic core | attendance.class_id | classes.class_id | RESTRICT | bigint |
| Academic core | attendance.student_id | students.library_id | CASCADE | character varying(50) |
| Academic core | class_teacher_assignments.assigned_by | faculty.faculty_id | SET NULL | bigint |
| Academic core | class_teacher_assignments.faculty_id | faculty.faculty_id | RESTRICT | bigint |
| Academic core | class_teacher_assignments.section_id | sections.section_id | RESTRICT | bigint |
| Academic core | classes.class_teacher_id | faculty.faculty_id | SET NULL | bigint |
| Academic core | classes.faculty_id | faculty.faculty_id | RESTRICT | bigint |
| Academic core | classes.section_id | sections.section_id | RESTRICT | bigint |
| Academic core | classes.semester_id | semesters.semester_id | RESTRICT | bigint |
| Academic core | classes.subject_id | subjects.subject_id | RESTRICT | bigint |
| Academic core | coordinator_assignments.department_id | departments.department_id | CASCADE | bigint |
| Academic core | coordinator_assignments.faculty_id | faculty.faculty_id | CASCADE | bigint |
| Academic core | coordinator_assignments.role_id | roles.role_id | CASCADE | bigint |
| Academic core | cr_assignments.appointed_by | users.user_id | SET NULL | bigint |
| Academic core | cr_assignments.section_id | sections.section_id | RESTRICT | bigint |
| Academic core | cr_assignments.student_id | students.library_id | CASCADE | character varying(50) |
| Academic core | departments.hod_faculty_id | faculty.faculty_id | SET NULL | bigint |
| Academic core | exam_results.entered_by | users.user_id | SET NULL | bigint |
| Academic core | exam_results.semester_id | semesters.semester_id | RESTRICT | bigint |
| Academic core | exam_results.student_id | students.library_id | RESTRICT | character varying(50) |
| Academic core | exam_results.subject_id | subjects.subject_id | RESTRICT | bigint |
| Academic core | faculty_documents.employee_id | faculty.employee_id | CASCADE | **character varying(20) / character varying(50)** |
| Academic core | faculty_subjects.faculty_id | faculty.faculty_id | CASCADE | bigint |
| Academic core | faculty_subjects.subject_id | subjects.subject_id | CASCADE | bigint |
| Academic core | faculty.department_id | departments.department_id | RESTRICT | bigint |
| Academic core | ia_marks.class_id | classes.class_id | RESTRICT | bigint |
| Academic core | ia_marks.student_id | students.library_id | CASCADE | character varying(50) |
| Academic core | ia_submission_status.approved_by | faculty.faculty_id | SET NULL | bigint |
| Academic core | ia_submission_status.class_id | classes.class_id | RESTRICT | bigint |
| Academic core | ia_submission_status.submitted_by | faculty.faculty_id | SET NULL | bigint |
| Academic core | programs.department_id | departments.department_id | RESTRICT | bigint |
| Academic core | sections.department_id | departments.department_id | RESTRICT | bigint |
| Academic core | sections.semester_id | semesters.semester_id | RESTRICT | bigint |
| Academic core | student_transfers.new_department_id | departments.department_id | RESTRICT | bigint |
| Academic core | student_transfers.new_program_id | programs.program_id | RESTRICT | bigint |
| Academic core | student_transfers.new_section_id | sections.section_id | RESTRICT | bigint |
| Academic core | student_transfers.new_semester_id | semesters.semester_id | RESTRICT | bigint |
| Academic core | student_transfers.old_department_id | departments.department_id | SET NULL | bigint |
| Academic core | student_transfers.old_program_id | programs.program_id | SET NULL | bigint |
| Academic core | student_transfers.old_section_id | sections.section_id | SET NULL | bigint |
| Academic core | student_transfers.old_semester_id | semesters.semester_id | SET NULL | bigint |
| Academic core | student_transfers.student_id | students.library_id | CASCADE | character varying(50) |
| Academic core | students.department_id | departments.department_id | RESTRICT | bigint |
| Academic core | students.program_id | programs.program_id | RESTRICT | bigint |
| Academic core | students.section_id | sections.section_id | RESTRICT | bigint |
| Academic core | students.semester_id | semesters.semester_id | RESTRICT | bigint |
| Academic core | subjects.department_id | departments.department_id | RESTRICT | bigint |
| Academic core | subjects.program_id | programs.program_id | RESTRICT | bigint |
| Academic core | subjects.semester_id | semesters.semester_id | RESTRICT | bigint |
| Academic core | timetable.class_id | classes.class_id | RESTRICT | bigint |
| Fees | fee_payments.fee_structure_id | fee_structures.fee_structure_id | RESTRICT | bigint |
| Fees | fee_payments.processed_by | users.user_id | SET NULL | bigint |
| Fees | fee_payments.student_id | students.library_id | RESTRICT | character varying(50) |
| Fees | fee_structures.department_id | departments.department_id | SET NULL | bigint |
| Fees | fee_structures.program_id | programs.program_id | RESTRICT | bigint |
| Fees | fee_structures.semester_id | semesters.semester_id | SET NULL | bigint |
| Identity & access | audit_logs.department_id | departments.department_id | NO ACTION | **integer / bigint** |
| Identity & access | audit_logs.performed_by_employee_id | faculty.employee_id | NO ACTION | **character varying(20) / character varying(50)** |
| Identity & access | audit_logs.user_id | users.user_id | SET NULL | bigint |
| Identity & access | notifications.user_id | users.user_id | CASCADE | bigint |
| Identity & access | parents.user_id | users.user_id | SET NULL | bigint |
| Identity & access | refresh_tokens.user_id | users.user_id | CASCADE | bigint |
| Identity & access | settings.user_id | users.user_id | CASCADE | bigint |
| Identity & access | student_parents.parent_id | parents.parent_id | CASCADE | bigint |
| Identity & access | student_parents.student_id | students.library_id | CASCADE | character varying(50) |
| Identity & access | user_roles.assigned_by | users.user_id | SET NULL | bigint |
| Identity & access | user_roles.role_id | roles.role_id | RESTRICT | bigint |
| Identity & access | user_roles.scope_department_id | departments.department_id | SET NULL | bigint |
| Identity & access | user_roles.scope_section_id | sections.section_id | SET NULL | bigint |
| Identity & access | user_roles.user_id | users.user_id | CASCADE | bigint |
| Identity & access | users.faculty_id | faculty.faculty_id | SET NULL | bigint |
| Identity & access | users.role_id | roles.role_id | SET NULL | bigint |
| Identity & access | users.student_id | students.library_id | SET NULL | character varying(50) |
| Labs | lab_bookings.approved_by | faculty.faculty_id | SET NULL | bigint |
| Labs | lab_bookings.class_id | classes.class_id | SET NULL | bigint |
| Labs | lab_bookings.faculty_id | faculty.faculty_id | RESTRICT | bigint |
| Labs | lab_bookings.lab_id | laboratories.lab_id | RESTRICT | bigint |
| Labs | laboratories.department_id | departments.department_id | RESTRICT | bigint |
| Meetings | meeting_action_items.assigned_to_user_id | users.user_id | SET NULL | bigint |
| Meetings | meeting_action_items.created_by_user_id | users.user_id | RESTRICT | bigint |
| Meetings | meeting_action_items.meeting_id | meetings.meeting_id | RESTRICT | bigint |
| Meetings | meeting_action_items.updated_by_user_id | users.user_id | RESTRICT | bigint |
| Meetings | meeting_approvals.approver_user_id | users.user_id | SET NULL | bigint |
| Meetings | meeting_approvals.meeting_id | meetings.meeting_id | RESTRICT | bigint |
| Meetings | meeting_documents.meeting_id | meetings.meeting_id | RESTRICT | bigint |
| Meetings | meeting_documents.uploaded_by_user_id | users.user_id | SET NULL | bigint |
| Meetings | meeting_minutes.last_updated_by_user_id | users.user_id | SET NULL | bigint |
| Meetings | meeting_minutes.meeting_id | meetings.meeting_id | RESTRICT | bigint |
| Meetings | meeting_minutes.recorded_by_user_id | users.user_id | SET NULL | bigint |
| Meetings | meeting_notifications.meeting_id | meetings.meeting_id | CASCADE | bigint |
| Meetings | meeting_notifications.recipient_employee_id | faculty.employee_id | CASCADE | character varying(50) |
| Meetings | meeting_notifications.recipient_user_id | users.user_id | CASCADE | bigint |
| Meetings | meeting_participants.meeting_id | meetings.meeting_id | RESTRICT | bigint |
| Meetings | meeting_participants.participant_user_id | users.user_id | SET NULL | bigint |
| Meetings | meetings.department_id | departments.department_id | RESTRICT | bigint |
| Meetings | meetings.original_meeting_id | meetings.meeting_id | SET NULL | bigint |
| Meetings | meetings.requester_user_id | users.user_id | RESTRICT | bigint |
| Mentoring | mentor_activities.faculty_id | faculty.faculty_id | RESTRICT | bigint |
| Mentoring | mentor_activities.student_id | students.library_id | CASCADE | character varying(50) |
| Mentoring | mentor_assignments.assigned_by | faculty.faculty_id | SET NULL | bigint |
| Mentoring | mentor_assignments.faculty_id | faculty.faculty_id | RESTRICT | bigint |
| Mentoring | mentor_assignments.student_id | students.library_id | CASCADE | character varying(50) |
| Mentoring | mentor_meetings.faculty_id | faculty.faculty_id | RESTRICT | bigint |
| Mentoring | mentor_meetings.student_id | students.library_id | CASCADE | character varying(50) |
| Mentoring | student_risk_records.identified_by | faculty.faculty_id | SET NULL | bigint |
| Mentoring | student_risk_records.student_id | students.library_id | CASCADE | character varying(50) |
| Non-teaching staff | non_teaching_staff.staff_dept_id | staff_departments.staff_dept_id | SET NULL | integer |
| Placements & admissions | admission_applications.enrolled_student_id | students.library_id | SET NULL | character varying(50) |
| Placements & admissions | admission_applications.processed_by | users.user_id | SET NULL | bigint |
| Placements & admissions | admission_applications.program_id | programs.program_id | RESTRICT | bigint |
| Placements & admissions | placement_drives.coordinator_id | faculty.faculty_id | SET NULL | bigint |
| Placements & admissions | placement_drives.department_id | departments.department_id | SET NULL | bigint |
| Placements & admissions | placements.drive_id | placement_drives.drive_id | SET NULL | bigint |
| Placements & admissions | placements.recorded_by | faculty.faculty_id | SET NULL | bigint |
| Placements & admissions | placements.student_id | students.library_id | RESTRICT | character varying(50) |
| Requests & announcements | administrative_tasks.assigned_to_faculty_id | faculty.faculty_id | SET NULL | bigint |
| Requests & announcements | administrative_tasks.assigned_to_user_id | users.user_id | SET NULL | bigint |
| Requests & announcements | administrative_tasks.created_by_faculty_id | faculty.faculty_id | SET NULL | bigint |
| Requests & announcements | administrative_tasks.created_by_user_id | users.user_id | SET NULL | bigint |
| Requests & announcements | administrative_tasks.department_id | departments.department_id | SET NULL | bigint |
| Requests & announcements | announcements.author_faculty_id | faculty.faculty_id | SET NULL | bigint |
| Requests & announcements | announcements.author_user_id | users.user_id | SET NULL | bigint |
| Requests & announcements | announcements.department_id | departments.department_id | SET NULL | bigint |
| Requests & announcements | announcements.section_id | sections.section_id | SET NULL | bigint |
| Requests & announcements | request_approvals.approver_faculty_id | faculty.faculty_id | SET NULL | bigint |
| Requests & announcements | request_approvals.approver_user_id | users.user_id | SET NULL | bigint |
| Requests & announcements | request_approvals.request_id | requests.request_id | CASCADE | bigint |
| Requests & announcements | requests.request_type_id | request_types.request_type_id | RESTRICT | bigint |
| Requests & announcements | requests.requester_faculty_id | faculty.faculty_id | SET NULL | bigint |
| Requests & announcements | requests.requester_student_id | students.library_id | SET NULL | character varying(50) |

## Unique indexes and constraints (excluding primary keys) (46)

| Table | Index | Definition |
|---|---|---|
| academic_settings | academic_settings_academic_year_key | `(academic_year)` |
| assignment_submissions | assignment_submissions_assignment_id_student_id_key | `(assignment_id, student_id)` |
| attendance | attendance_student_id_class_id_attendance_date_key | `(student_id, class_id, attendance_date)` |
| class_teacher_assignments | uq_cta_active_section_year | `(section_id, academic_year) WHERE (is_active = true)` |
| classes | classes_semester_id_section_id_subject_id_academic_year_key | `(semester_id, section_id, subject_id, academic_year)` |
| coordinator_assignments | coordinator_assignments_faculty_id_role_id_department_id_key | `(faculty_id, role_id, department_id)` |
| cr_assignments | uq_cr_active_section | `(section_id, academic_year) WHERE (is_active = true)` |
| departments | departments_department_code_key | `(department_code)` |
| departments | departments_department_name_key | `(department_name)` |
| exam_results | uq_exam_result | `(student_id, subject_id, academic_year, exam_type, attempt_number)` |
| faculty | faculty_email_key | `(email)` |
| faculty | faculty_employee_id_key | `(employee_id)` |
| faculty | faculty_username_key | `(username)` |
| fee_structures | uq_fee_struct_no_sem | `(academic_year, program_id, fee_category) WHERE (semester_id IS NULL)` |
| fee_structures | uq_fee_struct_with_sem | `(academic_year, program_id, semester_id, fee_category) WHERE (semester_id IS NOT NULL)` |
| ia_marks | ia_marks_student_id_class_id_key | `(student_id, class_id)` |
| ia_submission_status | uq_ia_submission | `(class_id, ia_number, academic_year)` |
| laboratories | laboratories_lab_code_key | `(lab_code)` |
| meeting_approvals | meeting_approvals_meeting_id_approver_user_id_key | `(meeting_id, approver_user_id)` |
| meeting_minutes | meeting_minutes_meeting_id_key | `(meeting_id)` |
| meeting_notifications | idx_meeting_notifications_employee_unique | `(meeting_id, recipient_employee_id) WHERE (recipient_employee_id IS NOT NULL)` |
| meeting_notifications | idx_meeting_notifications_user_unique | `(meeting_id, recipient_user_id) WHERE ((recipient_employee_id IS NULL) AND (recipient_user_id IS NOT NULL))` |
| meeting_participants | meeting_participants_meeting_id_participant_user_id_key | `(meeting_id, participant_user_id)` |
| mentor_assignments | uq_mentor_active_student_year | `(student_id, academic_year) WHERE (is_active = true)` |
| non_teaching_staff | non_teaching_staff_email_key | `(email)` |
| non_teaching_staff | non_teaching_staff_employee_id_key | `(employee_id)` |
| parents | parents_email_key | `(email)` |
| programs | programs_program_code_key | `(program_code)` |
| programs | programs_program_name_key | `(program_name)` |
| refresh_tokens | refresh_tokens_token_hash_key | `(token_hash)` |
| request_approvals | request_approvals_request_id_approval_level_key | `(request_id, approval_level)` |
| request_types | request_types_type_name_key | `(type_name)` |
| roles | roles_role_name_key | `(role_name)` |
| sections | sections_section_name_semester_id_department_id_key | `(section_name, semester_id, department_id)` |
| semesters | semesters_semester_number_key | `(semester_number)` |
| settings | settings_user_id_key | `(user_id)` |
| staff_departments | staff_departments_name_key | `(name)` |
| student_parents | student_parents_student_id_parent_id_key | `(student_id, parent_id)` |
| students | students_email_key | `(email)` |
| students | students_usn_key | `(usn)` |
| subjects | subjects_subject_code_key | `(subject_code)` |
| timetable | timetable_class_id_day_of_week_period_key | `(class_id, day_of_week, period)` |
| user_roles | uq_user_roles_active | `(user_id, role_id, scope_department_id, scope_section_id, scope_academic_year)` |
| user_roles | uq_user_roles_null_scope | `(user_id, role_id) WHERE ((scope_department_id IS NULL) AND (scope_section_id IS NULL) AND (scope_academic_year IS NULL))` |
| users | users_email_key | `(email)` |
| users | users_username_key | `(username)` |

## Triggers (48)

| Table | Trigger | Function |
|---|---|---|
| academic_settings | trg_set_updated_at | fn_set_updated_at |
| achievements | trg_set_updated_at | fn_set_updated_at |
| activities | trg_guard_activity_student_id | fn_guard_activity_student_id |
| activities | trg_set_updated_at | fn_set_updated_at |
| administrative_tasks | trg_task_updated_at | fn_set_updated_at |
| admission_applications | trg_admission_updated_at | fn_set_updated_at |
| announcements | trg_ann_updated_at | fn_set_updated_at |
| assignments | trg_set_updated_at | fn_set_updated_at |
| class_teacher_assignments | trg_cta_updated_at | fn_set_updated_at |
| classes | trg_set_updated_at | fn_set_updated_at |
| coordinator_assignments | trg_set_updated_at | fn_set_updated_at |
| cr_assignments | trg_cr_updated_at | fn_set_updated_at |
| cr_assignments | trg_validate_cr_assignment | fn_validate_cr_assignment |
| departments | trg_set_updated_at | fn_set_updated_at |
| exam_results | trg_exam_updated_at | fn_set_updated_at |
| faculty | trg_set_updated_at | fn_set_updated_at |
| fee_payments | trg_fee_pay_updated_at | fn_set_updated_at |
| fee_structures | trg_fee_struct_updated_at | fn_set_updated_at |
| ia_marks | trg_set_updated_at | fn_set_updated_at |
| ia_submission_status | trg_ia_sub_updated_at | fn_set_updated_at |
| lab_bookings | trg_lab_booking_overlap | fn_prevent_lab_booking_overlap |
| lab_bookings | trg_lab_booking_updated_at | fn_set_updated_at |
| laboratories | trg_lab_updated_at | fn_set_updated_at |
| meeting_action_items | action_items_updated_at_trigger | update_meeting_action_items_updated_at |
| meeting_minutes | minutes_updated_at_trigger | update_meeting_minutes_updated_at |
| meetings | meetings_updated_at_trigger | update_meeting_updated_at |
| mentor_activities | trg_mentor_activities_updated_at | fn_set_updated_at |
| mentor_assignments | trg_mentor_assignments_updated_at | fn_set_updated_at |
| mentor_meetings | trg_mentor_meetings_updated_at | fn_set_updated_at |
| parents | trg_parents_updated_at | fn_set_updated_at |
| placement_drives | trg_drive_updated_at | fn_set_updated_at |
| placements | trg_placement_updated_at | fn_set_updated_at |
| programs | trg_set_updated_at | fn_set_updated_at |
| request_approvals | trg_req_approval_updated_at | fn_set_updated_at |
| requests | trg_request_updated_at | fn_set_updated_at |
| roles | trg_set_updated_at | fn_set_updated_at |
| schedules | schedules_updated_at_trigger | update_schedules_updated_at |
| sections | trg_set_updated_at | fn_set_updated_at |
| semesters | trg_set_updated_at | fn_set_updated_at |
| settings | trg_set_updated_at | fn_set_updated_at |
| student_risk_records | trg_risk_updated_at | fn_set_updated_at |
| students | trg_set_updated_at | fn_set_updated_at |
| students | trg_validate_student_section | fn_validate_student_section |
| subjects | trg_set_updated_at | fn_set_updated_at |
| timetable | trg_prevent_faculty_double_booking | fn_prevent_faculty_double_booking |
| timetable | trg_set_updated_at | fn_set_updated_at |
| user_roles | trg_user_roles_updated_at | fn_set_updated_at |
| users | trg_set_updated_at | fn_set_updated_at |

## Functions (10)

`fn_guard_activity_student_id`, `fn_prevent_faculty_double_booking`, `fn_prevent_lab_booking_overlap`, `fn_set_updated_at`, `fn_validate_cr_assignment`, `fn_validate_student_section`, `update_meeting_action_items_updated_at`, `update_meeting_minutes_updated_at`, `update_meeting_updated_at`, `update_schedules_updated_at`

## Foreign keys with no index on the referencing column (48)

`users.faculty_id`, `users.role_id`, `users.student_id`, `departments.hod_faculty_id`, `programs.department_id`, `sections.department_id`, `sections.semester_id`, `classes.class_teacher_id`, `achievements.faculty_id`, `student_transfers.new_department_id`, `student_transfers.new_program_id`, `student_transfers.new_section_id`, `student_transfers.new_semester_id`, `student_transfers.old_department_id`, `student_transfers.old_program_id`, `student_transfers.old_section_id`, `student_transfers.old_semester_id`, `coordinator_assignments.role_id`, `meetings.original_meeting_id`, `meeting_documents.uploaded_by_user_id`, `meeting_minutes.last_updated_by_user_id`, `meeting_minutes.recorded_by_user_id`, `meeting_action_items.created_by_user_id`, `meeting_action_items.updated_by_user_id`, `user_roles.assigned_by`, `user_roles.scope_section_id`, `parents.user_id`, `cr_assignments.appointed_by`, `mentor_assignments.assigned_by`, `class_teacher_assignments.assigned_by`, `ia_submission_status.approved_by`, `ia_submission_status.submitted_by`, `lab_bookings.approved_by`, `lab_bookings.class_id`, `fee_structures.department_id`, `fee_structures.semester_id`, `fee_payments.processed_by`, `exam_results.entered_by`, `placement_drives.coordinator_id`, `placements.recorded_by`, `admission_applications.enrolled_student_id`, `admission_applications.processed_by`, `request_approvals.approver_user_id`, `announcements.author_faculty_id`, `announcements.author_user_id`, `administrative_tasks.created_by_faculty_id`, `administrative_tasks.created_by_user_id`, `administrative_tasks.department_id`
