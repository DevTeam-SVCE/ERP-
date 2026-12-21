--
-- PostgreSQL database dump
--

\restrict wkDhQAQdPtBTcrCFZINaaXDKxx1kLlMxp22fsyFLU25zzS66xcPIyOUHNulsktB

-- Dumped from database version 18.4
-- Dumped by pg_dump version 18.4

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: fn_guard_activity_student_id(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_guard_activity_student_id() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
      BEGIN
        IF NEW.student_id IS NULL AND NEW.activity_type <> 'IndustryProject' THEN
          RAISE EXCEPTION
            'activity_type % requires a non-null student_id. '
            'Only IndustryProject activities may omit student_id.',
            NEW.activity_type;
        END IF;
        RETURN NEW;
      END;
      $$;


--
-- Name: fn_prevent_faculty_double_booking(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_prevent_faculty_double_booking() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_faculty_id   BIGINT;
    v_conflict_id  BIGINT;
BEGIN
    SELECT faculty_id INTO v_faculty_id
    FROM   classes
    WHERE  class_id = NEW.class_id;

    SELECT t.timetable_id INTO v_conflict_id
    FROM   timetable t
    JOIN   classes c ON c.class_id = t.class_id
    WHERE  c.faculty_id  = v_faculty_id
      AND  t.day_of_week = NEW.day_of_week
      AND  t.period       = NEW.period
      AND  t.timetable_id <> COALESCE(NEW.timetable_id, -1)
    LIMIT 1;

    IF v_conflict_id IS NOT NULL THEN
        RAISE EXCEPTION
            'faculty_id % is already scheduled for another class at % period % (timetable_id %)',
            v_faculty_id, NEW.day_of_week, NEW.period, v_conflict_id;
    END IF;

    RETURN NEW;
END;
$$;


--
-- Name: fn_prevent_lab_booking_overlap(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_prevent_lab_booking_overlap() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
  v_conflict_id BIGINT;
BEGIN
  -- Only active/pending bookings cause conflicts
  IF NEW.status IN ('cancelled','completed') THEN
    RETURN NEW;
  END IF;

  SELECT booking_id INTO v_conflict_id
  FROM   lab_bookings
  WHERE  lab_id       = NEW.lab_id
    AND  booking_date = NEW.booking_date
    AND  status       IN ('pending','confirmed')
    AND  booking_id  <> COALESCE(NEW.booking_id, -1)
    -- Overlap condition: not (new ends before existing starts OR new starts after existing ends)
    AND  NOT (NEW.end_time <= start_time OR NEW.start_time >= end_time)
  LIMIT 1;

  IF v_conflict_id IS NOT NULL THEN
    RAISE EXCEPTION
      'Lab booking conflict: lab % on % overlaps with existing booking %',
      NEW.lab_id, NEW.booking_date, v_conflict_id;
  END IF;

  RETURN NEW;
END;
$$;


--
-- Name: fn_set_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


--
-- Name: fn_validate_cr_assignment(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_validate_cr_assignment() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM students s
    WHERE s.library_id = NEW.student_id
      AND s.section_id = NEW.section_id
  ) THEN
    RAISE EXCEPTION
      'CR validation failed: student % is not enrolled in section %',
      NEW.student_id, NEW.section_id;
  END IF;
  RETURN NEW;
END;
$$;


--
-- Name: fn_validate_student_section(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.fn_validate_student_section() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM sections s
        WHERE s.section_id = NEW.section_id
          AND s.semester_id = NEW.semester_id
    ) THEN
        RAISE EXCEPTION
            'section_id % does not belong to semester_id % for student %',
            NEW.section_id, NEW.semester_id, NEW.library_id;
    END IF;
    RETURN NEW;
END;
$$;


--
-- Name: update_meeting_action_items_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_meeting_action_items_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


--
-- Name: update_meeting_minutes_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_meeting_minutes_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


--
-- Name: update_meeting_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_meeting_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


--
-- Name: update_schedules_updated_at(); Type: FUNCTION; Schema: public; Owner: -
--

CREATE FUNCTION public.update_schedules_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: academic_settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.academic_settings (
    setting_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    current_semester_type character varying(10) NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT academic_settings_current_semester_type_check CHECK (((current_semester_type)::text = ANY ((ARRAY['ODD'::character varying, 'EVEN'::character varying])::text[])))
);


--
-- Name: academic_settings_setting_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.academic_settings_setting_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: academic_settings_setting_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.academic_settings_setting_id_seq OWNED BY public.academic_settings.setting_id;


--
-- Name: achievements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.achievements (
    achievement_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    faculty_id bigint,
    title character varying(255) NOT NULL,
    level character varying(50),
    type character varying(50) NOT NULL,
    "position" character varying(100),
    certificate_url character varying(500),
    achievement_date date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT achievements_level_check CHECK (((level)::text = ANY ((ARRAY['College'::character varying, 'University'::character varying, 'State'::character varying, 'National'::character varying, 'International'::character varying])::text[]))),
    CONSTRAINT achievements_type_check CHECK (((type)::text = ANY ((ARRAY['Hackathon'::character varying, 'Sports'::character varying, 'Cultural'::character varying, 'Industry'::character varying, 'Certification'::character varying, 'Publication'::character varying, 'Award'::character varying, 'Other'::character varying])::text[])))
);


--
-- Name: achievements_achievement_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.achievements_achievement_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: achievements_achievement_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.achievements_achievement_id_seq OWNED BY public.achievements.achievement_id;


--
-- Name: activities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.activities (
    activity_id bigint NOT NULL,
    student_id character varying(50),
    faculty_id bigint,
    activity_type character varying(50) NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    academic_year character varying(20),
    status character varying(20) DEFAULT 'Completed'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT activities_activity_type_check CHECK (((activity_type)::text = ANY ((ARRAY['Technical'::character varying, 'Sports'::character varying, 'Cultural'::character varying, 'IndustryProject'::character varying, 'Hackathon'::character varying, 'OtherCurricular'::character varying])::text[])))
);


--
-- Name: activities_activity_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.activities_activity_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: activities_activity_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.activities_activity_id_seq OWNED BY public.activities.activity_id;


--
-- Name: administrative_tasks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.administrative_tasks (
    task_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    assigned_to_faculty_id bigint,
    assigned_to_user_id bigint,
    created_by_faculty_id bigint,
    created_by_user_id bigint,
    department_id bigint,
    priority character varying(10) DEFAULT 'medium'::character varying NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    due_date date,
    completed_at timestamp with time zone,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT administrative_tasks_priority_check CHECK (((priority)::text = ANY ((ARRAY['low'::character varying, 'medium'::character varying, 'high'::character varying, 'critical'::character varying])::text[]))),
    CONSTRAINT administrative_tasks_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'cancelled'::character varying, 'deferred'::character varying])::text[])))
);


--
-- Name: TABLE administrative_tasks; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.administrative_tasks IS 'Workspace task items for Principal, Dean, HOD. Assignee is a faculty or admin user. Status lifecycle is managed by the backend.';


--
-- Name: administrative_tasks_task_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.administrative_tasks_task_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: administrative_tasks_task_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.administrative_tasks_task_id_seq OWNED BY public.administrative_tasks.task_id;


--
-- Name: admission_applications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.admission_applications (
    application_id bigint NOT NULL,
    applicant_name character varying(150) NOT NULL,
    email character varying(150),
    phone character varying(20),
    date_of_birth date,
    gender character varying(10),
    program_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    applied_at timestamp with time zone DEFAULT now() NOT NULL,
    status character varying(30) DEFAULT 'applied'::character varying NOT NULL,
    merit_rank integer,
    category character varying(30),
    qualifying_exam character varying(100),
    qualifying_marks numeric(6,2),
    qualifying_percent numeric(5,2),
    documents_url character varying(500),
    remarks text,
    enrolled_student_id character varying(50),
    processed_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT admission_applications_category_check CHECK (((category)::text = ANY ((ARRAY['General'::character varying, 'OBC'::character varying, 'SC'::character varying, 'ST'::character varying, 'EWS'::character varying, 'PH'::character varying, 'NRI'::character varying, 'Management'::character varying, 'Other'::character varying])::text[]))),
    CONSTRAINT admission_applications_gender_check CHECK (((gender)::text = ANY ((ARRAY['Male'::character varying, 'Female'::character varying, 'Other'::character varying])::text[]))),
    CONSTRAINT admission_applications_qualifying_percent_check CHECK (((qualifying_percent >= (0)::numeric) AND (qualifying_percent <= (100)::numeric))),
    CONSTRAINT admission_applications_status_check CHECK (((status)::text = ANY ((ARRAY['applied'::character varying, 'document_pending'::character varying, 'shortlisted'::character varying, 'counselling'::character varying, 'admitted'::character varying, 'rejected'::character varying, 'withdrawn'::character varying])::text[])))
);


--
-- Name: TABLE admission_applications; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.admission_applications IS 'Prospective applicant tracking. Separate from enrolled students table. enrolled_student_id is set when an applicant is confirmed and a students row is created by the admin.';


--
-- Name: admission_applications_application_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.admission_applications_application_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: admission_applications_application_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.admission_applications_application_id_seq OWNED BY public.admission_applications.application_id;


--
-- Name: announcements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.announcements (
    announcement_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    body text NOT NULL,
    section_id bigint,
    department_id bigint,
    author_faculty_id bigint,
    author_user_id bigint,
    priority character varying(10) DEFAULT 'normal'::character varying NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    expires_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT announcements_priority_check CHECK (((priority)::text = ANY ((ARRAY['low'::character varying, 'normal'::character varying, 'high'::character varying, 'urgent'::character varying])::text[]))),
    CONSTRAINT chk_announcement_author CHECK ((((author_faculty_id IS NOT NULL) AND (author_user_id IS NULL)) OR ((author_faculty_id IS NULL) AND (author_user_id IS NOT NULL)))),
    CONSTRAINT chk_announcement_scope CHECK (((section_id IS NULL) OR (department_id IS NULL)))
);


--
-- Name: TABLE announcements; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.announcements IS 'Broadcast messages scoped to section, department, or institution. Different from notifications (per-user push). Backend can generate notifications from announcements if real-time delivery is needed.';


--
-- Name: announcements_announcement_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.announcements_announcement_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: announcements_announcement_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.announcements_announcement_id_seq OWNED BY public.announcements.announcement_id;


--
-- Name: assignment_submissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignment_submissions (
    submission_id bigint NOT NULL,
    assignment_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    submitted_at timestamp with time zone DEFAULT now() NOT NULL,
    file_url character varying(500),
    marks integer,
    remarks character varying(500)
);


--
-- Name: assignment_submissions_submission_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.assignment_submissions_submission_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: assignment_submissions_submission_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.assignment_submissions_submission_id_seq OWNED BY public.assignment_submissions.submission_id;


--
-- Name: assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.assignments (
    assignment_id bigint NOT NULL,
    class_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    due_date date,
    marks integer DEFAULT 0,
    attachment_url character varying(500),
    status character varying(20) DEFAULT 'Open'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT assignments_status_check CHECK (((status)::text = ANY ((ARRAY['Open'::character varying, 'Closed'::character varying, 'Graded'::character varying])::text[])))
);


--
-- Name: assignments_assignment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.assignments_assignment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: assignments_assignment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.assignments_assignment_id_seq OWNED BY public.assignments.assignment_id;


--
-- Name: attendance; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.attendance (
    attendance_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    class_id bigint NOT NULL,
    attendance_date date NOT NULL,
    status character varying(10) NOT NULL,
    remarks character varying(255),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT attendance_status_check CHECK (((status)::text = ANY ((ARRAY['Present'::character varying, 'Absent'::character varying])::text[])))
);


--
-- Name: attendance_attendance_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.attendance_attendance_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: attendance_attendance_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.attendance_attendance_id_seq OWNED BY public.attendance.attendance_id;


--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.audit_logs (
    audit_id bigint NOT NULL,
    user_id bigint,
    action character varying(100) NOT NULL,
    module character varying(50),
    record_id character varying(100),
    old_value jsonb,
    new_value jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    department_id integer,
    performed_by_employee_id character varying(20)
);


--
-- Name: audit_logs_audit_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.audit_logs_audit_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: audit_logs_audit_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.audit_logs_audit_id_seq OWNED BY public.audit_logs.audit_id;


--
-- Name: class_teacher_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.class_teacher_assignments (
    cta_id bigint NOT NULL,
    faculty_id bigint NOT NULL,
    section_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    start_date date DEFAULT CURRENT_DATE NOT NULL,
    end_date date,
    is_active boolean DEFAULT true NOT NULL,
    assigned_by bigint,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_cta_dates CHECK (((end_date IS NULL) OR (end_date >= start_date)))
);


--
-- Name: TABLE class_teacher_assignments; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.class_teacher_assignments IS 'Historical class teacher assignments per section per academic year. The existing classes.class_teacher_id column is preserved for backward compatibility with existing backend queries.';


--
-- Name: class_teacher_assignments_cta_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.class_teacher_assignments_cta_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: class_teacher_assignments_cta_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.class_teacher_assignments_cta_id_seq OWNED BY public.class_teacher_assignments.cta_id;


--
-- Name: classes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.classes (
    class_id bigint NOT NULL,
    semester_id bigint NOT NULL,
    section_id bigint NOT NULL,
    subject_id bigint NOT NULL,
    faculty_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    class_teacher_id bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: classes_class_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.classes_class_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: classes_class_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.classes_class_id_seq OWNED BY public.classes.class_id;


--
-- Name: coordinator_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.coordinator_assignments (
    coordinator_id bigint NOT NULL,
    faculty_id bigint NOT NULL,
    role_id bigint NOT NULL,
    department_id bigint NOT NULL,
    assigned_date date DEFAULT CURRENT_DATE NOT NULL,
    remarks character varying(500),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: coordinator_assignments_coordinator_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.coordinator_assignments_coordinator_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: coordinator_assignments_coordinator_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.coordinator_assignments_coordinator_id_seq OWNED BY public.coordinator_assignments.coordinator_id;


--
-- Name: cr_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cr_assignments (
    cr_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    section_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    start_date date DEFAULT CURRENT_DATE NOT NULL,
    end_date date,
    is_active boolean DEFAULT true NOT NULL,
    appointed_by bigint,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE cr_assignments; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.cr_assignments IS 'Class Representative assignments. One active CR per section per year. Trigger enforces student must be enrolled in the assigned section.';


--
-- Name: cr_assignments_cr_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.cr_assignments_cr_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: cr_assignments_cr_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.cr_assignments_cr_id_seq OWNED BY public.cr_assignments.cr_id;


--
-- Name: departments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.departments (
    department_id bigint NOT NULL,
    department_name character varying(100) NOT NULL,
    department_code character varying(20) NOT NULL,
    hod_faculty_id bigint,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: departments_department_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.departments_department_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: departments_department_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.departments_department_id_seq OWNED BY public.departments.department_id;


--
-- Name: exam_results; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.exam_results (
    result_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    subject_id bigint NOT NULL,
    semester_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    exam_type character varying(30) NOT NULL,
    attempt_number smallint DEFAULT 1 NOT NULL,
    marks_obtained numeric(6,2),
    max_marks numeric(6,2),
    grade character varying(10),
    result_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    published_at timestamp with time zone,
    entered_by bigint,
    remarks text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_marks_range CHECK (((marks_obtained IS NULL) OR (max_marks IS NULL) OR (marks_obtained <= max_marks))),
    CONSTRAINT exam_results_attempt_number_check CHECK ((attempt_number >= 1)),
    CONSTRAINT exam_results_exam_type_check CHECK (((exam_type)::text = ANY ((ARRAY['CIE-Consolidated'::character varying, 'SEE'::character varying, 'Backlog'::character varying, 'Supplementary'::character varying, 'Practical'::character varying])::text[]))),
    CONSTRAINT exam_results_marks_obtained_check CHECK ((marks_obtained >= (0)::numeric)),
    CONSTRAINT exam_results_max_marks_check CHECK ((max_marks > (0)::numeric)),
    CONSTRAINT exam_results_result_status_check CHECK (((result_status)::text = ANY ((ARRAY['pending'::character varying, 'pass'::character varying, 'fail'::character varying, 'absent'::character varying, 'withheld'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE exam_results; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.exam_results IS 'University/SEE examination results. Entirely separate from ia_marks (internal assessment). CIE-Consolidated = aggregated IA submitted to university.';


--
-- Name: COLUMN exam_results.attempt_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.exam_results.attempt_number IS '1 = first normal attempt, 2+ = backlog/supplementary attempts.';


--
-- Name: COLUMN exam_results.published_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.exam_results.published_at IS 'NULL = results not yet released to students. Set by exam cell when publishing.';


--
-- Name: exam_results_result_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.exam_results_result_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: exam_results_result_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.exam_results_result_id_seq OWNED BY public.exam_results.result_id;


--
-- Name: faculty; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faculty (
    faculty_id bigint NOT NULL,
    employee_id character varying(50) NOT NULL,
    name character varying(150) NOT NULL,
    email character varying(150) NOT NULL,
    phone character varying(20),
    designation character varying(100) NOT NULL,
    qualification character varying(150),
    specialization character varying(150),
    experience_years integer DEFAULT 0 NOT NULL,
    department_id bigint NOT NULL,
    photo_url character varying(500),
    username character varying(50) NOT NULL,
    password_hash character varying(255) NOT NULL,
    coordinator_roles character varying(500),
    is_hod boolean DEFAULT false NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT faculty_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying, 'ON_LEAVE'::character varying])::text[])))
);


--
-- Name: faculty_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faculty_documents (
    document_id integer NOT NULL,
    employee_id character varying(20) NOT NULL,
    document_name character varying(255) NOT NULL,
    file_path character varying(500) NOT NULL,
    file_type character varying(100),
    file_size integer,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: faculty_documents_document_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.faculty_documents_document_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: faculty_documents_document_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.faculty_documents_document_id_seq OWNED BY public.faculty_documents.document_id;


--
-- Name: faculty_faculty_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.faculty_faculty_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: faculty_faculty_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.faculty_faculty_id_seq OWNED BY public.faculty.faculty_id;


--
-- Name: faculty_subjects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.faculty_subjects (
    faculty_id bigint NOT NULL,
    subject_id bigint NOT NULL,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: fee_payments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_payments (
    payment_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    fee_structure_id bigint NOT NULL,
    amount_paid numeric(12,2) NOT NULL,
    payment_date date DEFAULT CURRENT_DATE NOT NULL,
    payment_mode character varying(40) NOT NULL,
    transaction_ref character varying(150),
    receipt_number character varying(100),
    receipt_url character varying(500),
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    remarks text,
    processed_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fee_payments_amount_paid_check CHECK ((amount_paid > (0)::numeric)),
    CONSTRAINT fee_payments_payment_mode_check CHECK (((payment_mode)::text = ANY ((ARRAY['Cash'::character varying, 'Cheque'::character varying, 'DD'::character varying, 'Online'::character varying, 'UPI'::character varying, 'Card'::character varying, 'NEFT'::character varying, 'RTGS'::character varying, 'Other'::character varying])::text[]))),
    CONSTRAINT fee_payments_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying, 'failed'::character varying, 'refunded'::character varying])::text[])))
);


--
-- Name: TABLE fee_payments; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.fee_payments IS 'Individual payment events. Partial payments allowed. status=pending means unconfirmed. No card/banking credentials stored.';


--
-- Name: fee_payments_payment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.fee_payments_payment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fee_payments_payment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.fee_payments_payment_id_seq OWNED BY public.fee_payments.payment_id;


--
-- Name: fee_structures; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.fee_structures (
    fee_structure_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    program_id bigint NOT NULL,
    department_id bigint,
    semester_id bigint,
    fee_category character varying(80) NOT NULL,
    amount numeric(12,2) NOT NULL,
    due_date date,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT fee_structures_amount_check CHECK ((amount >= (0)::numeric)),
    CONSTRAINT fee_structures_fee_category_check CHECK (((fee_category)::text = ANY ((ARRAY['Academic'::character varying, 'Transportation'::character varying, 'Examination'::character varying, 'Laboratory'::character varying, 'Library'::character varying, 'Hostel'::character varying, 'Development'::character varying, 'Sports'::character varying, 'Miscellaneous'::character varying, 'Fine'::character varying])::text[])))
);


--
-- Name: TABLE fee_structures; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.fee_structures IS 'Fee line items per program/year/category. Outstanding balance is computed dynamically (SUM structures - SUM completed payments) — not stored.';


--
-- Name: COLUMN fee_structures.fee_category; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.fee_structures.fee_category IS 'Fee category. The three primary categories are: Academic (tuition and academic charges), Transportation (bus and transport fees), Examination (exam and assessment fees). Additional categories: Laboratory, Library, Hostel, Development, Sports, Miscellaneous, Fine.';


--
-- Name: fee_structures_fee_structure_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.fee_structures_fee_structure_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: fee_structures_fee_structure_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.fee_structures_fee_structure_id_seq OWNED BY public.fee_structures.fee_structure_id;


--
-- Name: ia_marks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ia_marks (
    ia_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    class_id bigint NOT NULL,
    ia1 integer,
    ia2 integer,
    ia3 integer,
    average numeric(5,2) GENERATED ALWAYS AS (round(((((COALESCE(ia1, 0) + COALESCE(ia2, 0)) + COALESCE(ia3, 0)))::numeric / (3)::numeric), 2)) STORED,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ia_marks_ia1_check CHECK (((ia1 >= 0) AND (ia1 <= 20))),
    CONSTRAINT ia_marks_ia2_check CHECK (((ia2 >= 0) AND (ia2 <= 20))),
    CONSTRAINT ia_marks_ia3_check CHECK (((ia3 >= 0) AND (ia3 <= 20)))
);


--
-- Name: ia_marks_ia_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ia_marks_ia_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ia_marks_ia_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ia_marks_ia_id_seq OWNED BY public.ia_marks.ia_id;


--
-- Name: ia_submission_status; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.ia_submission_status (
    submission_id bigint NOT NULL,
    class_id bigint NOT NULL,
    ia_number smallint NOT NULL,
    academic_year character varying(20) NOT NULL,
    status character varying(20) DEFAULT 'draft'::character varying NOT NULL,
    submitted_by bigint,
    submitted_at timestamp with time zone,
    approved_by bigint,
    approved_at timestamp with time zone,
    remarks text,
    submission_history jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_ia_approved_at CHECK ((((status)::text <> 'approved'::text) OR (approved_at IS NOT NULL))),
    CONSTRAINT chk_ia_submitted_at CHECK ((((status)::text = 'draft'::text) OR (submitted_at IS NOT NULL))),
    CONSTRAINT ia_submission_status_ia_number_check CHECK (((ia_number >= 1) AND (ia_number <= 3))),
    CONSTRAINT ia_submission_status_status_check CHECK (((status)::text = ANY ((ARRAY['draft'::character varying, 'submitted'::character varying, 'approved'::character varying, 'returned'::character varying])::text[])))
);


--
-- Name: TABLE ia_submission_status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.ia_submission_status IS 'IA marks submission and approval workflow per class per assessment cycle. Does not store marks — those remain in ia_marks. The API layer must prevent editing ia_marks rows for approved cycles.';


--
-- Name: COLUMN ia_submission_status.ia_number; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.ia_submission_status.ia_number IS '1 = IA-1, 2 = IA-2, 3 = IA-3 — matches ia_marks.ia1/ia2/ia3 columns.';


--
-- Name: COLUMN ia_submission_status.submission_history; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.ia_submission_status.submission_history IS 'JSON array of state-transition events: [{status, actor_faculty_id, timestamp, remarks}, ...]. Append-only audit trail managed by backend.';


--
-- Name: ia_submission_status_submission_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.ia_submission_status_submission_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ia_submission_status_submission_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.ia_submission_status_submission_id_seq OWNED BY public.ia_submission_status.submission_id;


--
-- Name: lab_bookings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.lab_bookings (
    booking_id bigint NOT NULL,
    lab_id bigint NOT NULL,
    booking_date date NOT NULL,
    start_time time without time zone NOT NULL,
    end_time time without time zone NOT NULL,
    faculty_id bigint NOT NULL,
    class_id bigint,
    purpose text,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    approved_by bigint,
    approved_at timestamp with time zone,
    remarks text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_booking_times CHECK ((end_time > start_time)),
    CONSTRAINT lab_bookings_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'confirmed'::character varying, 'cancelled'::character varying, 'completed'::character varying])::text[])))
);


--
-- Name: TABLE lab_bookings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.lab_bookings IS 'Lab time-slot reservations. Trigger fn_prevent_lab_booking_overlap prevents overlapping active bookings for the same lab on the same date.';


--
-- Name: lab_bookings_booking_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.lab_bookings_booking_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: lab_bookings_booking_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.lab_bookings_booking_id_seq OWNED BY public.lab_bookings.booking_id;


--
-- Name: laboratories; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.laboratories (
    lab_id bigint NOT NULL,
    lab_name character varying(150) NOT NULL,
    lab_code character varying(30),
    department_id bigint NOT NULL,
    capacity integer,
    location character varying(150),
    equipment_notes text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT laboratories_capacity_check CHECK ((capacity > 0))
);


--
-- Name: TABLE laboratories; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.laboratories IS 'Laboratory inventory per department. is_active = FALSE for decommissioned labs.';


--
-- Name: laboratories_lab_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.laboratories_lab_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: laboratories_lab_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.laboratories_lab_id_seq OWNED BY public.laboratories.lab_id;


--
-- Name: meeting_action_items; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_action_items (
    action_id bigint NOT NULL,
    meeting_id bigint NOT NULL,
    description text NOT NULL,
    assigned_to_user_id bigint,
    assignee_name character varying(200) NOT NULL,
    due_date date,
    priority character varying(20) DEFAULT 'medium'::character varying NOT NULL,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    completion_notes text,
    completed_at timestamp with time zone,
    created_by_user_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by_user_id bigint NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT meeting_action_items_priority_check CHECK (((priority)::text = ANY ((ARRAY['low'::character varying, 'medium'::character varying, 'high'::character varying, 'critical'::character varying])::text[]))),
    CONSTRAINT meeting_action_items_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'overdue'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE meeting_action_items; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.meeting_action_items IS 'Action items with assignment tracking and audit trail';


--
-- Name: COLUMN meeting_action_items.assigned_to_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_action_items.assigned_to_user_id IS 'SET NULL: Preserves action items when assignee deleted';


--
-- Name: COLUMN meeting_action_items.assignee_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_action_items.assignee_name IS 'REQUIRED: Backend must populate when creating record to survive user deletion';


--
-- Name: COLUMN meeting_action_items.created_by_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_action_items.created_by_user_id IS 'RESTRICT: Critical audit trail - prevents creator deletion';


--
-- Name: COLUMN meeting_action_items.updated_by_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_action_items.updated_by_user_id IS 'RESTRICT: Critical audit trail - prevents editor deletion';


--
-- Name: meeting_action_items_action_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meeting_action_items_action_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meeting_action_items_action_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meeting_action_items_action_id_seq OWNED BY public.meeting_action_items.action_id;


--
-- Name: meeting_approvals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_approvals (
    approval_id bigint NOT NULL,
    meeting_id bigint NOT NULL,
    approver_user_id bigint,
    approver_name character varying(200) NOT NULL,
    approval_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    approval_decision_at timestamp with time zone,
    rejection_reason text,
    required_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT meeting_approvals_approval_status_check CHECK (((approval_status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying])::text[])))
);


--
-- Name: TABLE meeting_approvals; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.meeting_approvals IS 'Required approvals for meeting requests with cached approver identity';


--
-- Name: COLUMN meeting_approvals.approver_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_approvals.approver_user_id IS 'SET NULL: Preserves approval decisions when user deleted';


--
-- Name: COLUMN meeting_approvals.approver_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_approvals.approver_name IS 'REQUIRED: Backend must populate when creating record to survive user deletion';


--
-- Name: meeting_approvals_approval_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meeting_approvals_approval_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meeting_approvals_approval_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meeting_approvals_approval_id_seq OWNED BY public.meeting_approvals.approval_id;


--
-- Name: meeting_documents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_documents (
    document_id bigint NOT NULL,
    meeting_id bigint NOT NULL,
    original_filename character varying(255) NOT NULL,
    stored_filename character varying(255) NOT NULL,
    file_path character varying(500) NOT NULL,
    file_size bigint NOT NULL,
    mime_type character varying(100),
    document_type character varying(50) DEFAULT 'attachment'::character varying NOT NULL,
    description text,
    uploaded_by_user_id bigint,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT meeting_documents_document_type_check CHECK (((document_type)::text = ANY ((ARRAY['attachment'::character varying, 'agenda'::character varying, 'minutes'::character varying, 'action_items'::character varying])::text[])))
);


--
-- Name: TABLE meeting_documents; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.meeting_documents IS 'File attachments using existing upload infrastructure';


--
-- Name: COLUMN meeting_documents.uploaded_by_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_documents.uploaded_by_user_id IS 'SET NULL: Preserves document metadata when user deleted - NO name cache, displays as "[Deleted User]"';


--
-- Name: meeting_documents_document_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meeting_documents_document_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meeting_documents_document_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meeting_documents_document_id_seq OWNED BY public.meeting_documents.document_id;


--
-- Name: meeting_minutes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_minutes (
    minutes_id bigint NOT NULL,
    meeting_id bigint NOT NULL,
    summary text,
    decisions_made text,
    key_discussions text,
    recorded_by_user_id bigint,
    recorded_at timestamp with time zone DEFAULT now() NOT NULL,
    last_updated_by_user_id bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE meeting_minutes; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.meeting_minutes IS 'Post-meeting summary, decisions, and discussions';


--
-- Name: COLUMN meeting_minutes.recorded_by_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_minutes.recorded_by_user_id IS 'SET NULL: Preserves minutes when recorder deleted - NO name cache, displays as "[Deleted User]"';


--
-- Name: COLUMN meeting_minutes.last_updated_by_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_minutes.last_updated_by_user_id IS 'SET NULL: Preserves minutes when editor deleted - NO name cache, displays as "[Deleted User]"';


--
-- Name: meeting_minutes_minutes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meeting_minutes_minutes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meeting_minutes_minutes_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meeting_minutes_minutes_id_seq OWNED BY public.meeting_minutes.minutes_id;


--
-- Name: meeting_notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_notifications (
    notification_id bigint NOT NULL,
    meeting_id bigint NOT NULL,
    recipient_user_id bigint,
    recipient_employee_id character varying(50),
    notification_type character varying(40) DEFAULT 'offline_meeting_arranged'::character varying NOT NULL,
    message text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    read_at timestamp with time zone,
    CONSTRAINT chk_meeting_notification_recipient CHECK (((recipient_user_id IS NOT NULL) OR (recipient_employee_id IS NOT NULL)))
);


--
-- Name: meeting_notifications_notification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meeting_notifications_notification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meeting_notifications_notification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meeting_notifications_notification_id_seq OWNED BY public.meeting_notifications.notification_id;


--
-- Name: meeting_participants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meeting_participants (
    participant_id bigint NOT NULL,
    meeting_id bigint NOT NULL,
    participant_user_id bigint,
    participant_name character varying(200) NOT NULL,
    participant_email character varying(150),
    availability_status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    availability_response_at timestamp with time zone,
    unavailable_reason text,
    is_required boolean DEFAULT true NOT NULL,
    invited_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT meeting_participants_availability_status_check CHECK (((availability_status)::text = ANY ((ARRAY['pending'::character varying, 'available'::character varying, 'unavailable'::character varying])::text[])))
);


--
-- Name: TABLE meeting_participants; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.meeting_participants IS 'Meeting participants with availability responses and cached identity';


--
-- Name: COLUMN meeting_participants.participant_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_participants.participant_user_id IS 'SET NULL: Preserves participation history when user deleted';


--
-- Name: COLUMN meeting_participants.participant_name; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meeting_participants.participant_name IS 'REQUIRED: Backend must populate when creating record to survive user deletion';


--
-- Name: meeting_participants_participant_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meeting_participants_participant_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meeting_participants_participant_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meeting_participants_participant_id_seq OWNED BY public.meeting_participants.participant_id;


--
-- Name: meetings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.meetings (
    meeting_id bigint NOT NULL,
    title character varying(200) NOT NULL,
    agenda text,
    requester_user_id bigint NOT NULL,
    department_id bigint,
    meeting_date date NOT NULL,
    start_time time without time zone NOT NULL,
    duration_minutes integer DEFAULT 60,
    status character varying(30) DEFAULT 'pending_availability'::character varying NOT NULL,
    deleted_at timestamp with time zone,
    meeting_url text,
    meeting_provider character varying(50) DEFAULT 'jitsi'::character varying,
    availability_deadline timestamp with time zone,
    approval_deadline timestamp with time zone,
    confirmed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    original_meeting_id bigint,
    reschedule_reason text,
    meeting_type character varying(10) DEFAULT 'online'::character varying NOT NULL,
    location character varying(255),
    end_time time without time zone GENERATED ALWAYS AS (
CASE
    WHEN (duration_minutes IS NOT NULL) THEN (start_time + ('00:01:00'::interval * (duration_minutes)::double precision))
    ELSE NULL::time without time zone
END) STORED,
    CONSTRAINT chk_meeting_before_midnight CHECK (((duration_minutes IS NULL) OR ((EXTRACT(epoch FROM start_time) + ((duration_minutes * 60))::numeric) < (86400)::numeric))),
    CONSTRAINT chk_meetings_type CHECK (((meeting_type)::text = ANY ((ARRAY['online'::character varying, 'offline'::character varying])::text[]))),
    CONSTRAINT chk_soft_delete_consistency CHECK (((((status)::text = 'deleted'::text) AND (deleted_at IS NOT NULL)) OR (((status)::text <> 'deleted'::text) AND (deleted_at IS NULL)))),
    CONSTRAINT meetings_duration_minutes_check CHECK (((duration_minutes > 0) AND (duration_minutes <= 480))),
    CONSTRAINT meetings_status_check CHECK (((status)::text = ANY ((ARRAY['pending_availability'::character varying, 'pending_approval'::character varying, 'confirmed'::character varying, 'rejected'::character varying, 'cancelled'::character varying, 'rescheduled'::character varying, 'in_progress'::character varying, 'completed'::character varying, 'deleted'::character varying])::text[])))
);


--
-- Name: TABLE meetings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.meetings IS 'Meeting requests with approval workflow and soft-delete lifecycle management';


--
-- Name: COLUMN meetings.requester_user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meetings.requester_user_id IS 'RESTRICT: Prevents deletion of users with institutional meeting history';


--
-- Name: COLUMN meetings.department_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meetings.department_id IS 'RESTRICT: Prevents department deletion from changing meeting semantics';


--
-- Name: COLUMN meetings.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meetings.status IS 'Meeting lifecycle: pending_availability → pending_approval → confirmed → completed. Use "deleted" for soft delete';


--
-- Name: COLUMN meetings.deleted_at; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meetings.deleted_at IS 'Soft delete timestamp - prevents hard delete data loss';


--
-- Name: COLUMN meetings.end_time; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.meetings.end_time IS 'Generated: start_time + duration_minutes, constrained before midnight';


--
-- Name: meetings_meeting_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.meetings_meeting_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: meetings_meeting_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.meetings_meeting_id_seq OWNED BY public.meetings.meeting_id;


--
-- Name: mentor_activities; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mentor_activities (
    mentor_activity_id bigint NOT NULL,
    faculty_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    activity_type character varying(80) NOT NULL,
    description text NOT NULL,
    recorded_date date DEFAULT CURRENT_DATE NOT NULL,
    requires_followup boolean DEFAULT false NOT NULL,
    followup_date date,
    followup_done boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_followup_date CHECK (((followup_date IS NULL) OR (followup_date >= recorded_date))),
    CONSTRAINT mentor_activities_activity_type_check CHECK (((activity_type)::text = ANY ((ARRAY['Counselling'::character varying, 'Academic Review'::character varying, 'Attendance Warning'::character varying, 'Behavioral Note'::character varying, 'Career Guidance'::character varying, 'Placement Prep'::character varying, 'Parent Communication'::character varying, 'Follow-up'::character varying, 'General Observation'::character varying])::text[])))
);


--
-- Name: TABLE mentor_activities; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.mentor_activities IS 'Mentor-recorded advisory observations distinct from the shared activities table which covers student-driven academic/extracurricular events.';


--
-- Name: mentor_activities_mentor_activity_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mentor_activities_mentor_activity_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: mentor_activities_mentor_activity_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.mentor_activities_mentor_activity_id_seq OWNED BY public.mentor_activities.mentor_activity_id;


--
-- Name: mentor_assignments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mentor_assignments (
    mentor_assignment_id bigint NOT NULL,
    faculty_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    academic_year character varying(20) NOT NULL,
    start_date date DEFAULT CURRENT_DATE NOT NULL,
    end_date date,
    is_active boolean DEFAULT true NOT NULL,
    assigned_by bigint,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_mentor_dates CHECK (((end_date IS NULL) OR (end_date >= start_date)))
);


--
-- Name: TABLE mentor_assignments; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.mentor_assignments IS 'Links faculty mentors to student mentees per academic year. Partial unique index: one active mentor per student per year.';


--
-- Name: mentor_assignments_mentor_assignment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mentor_assignments_mentor_assignment_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: mentor_assignments_mentor_assignment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.mentor_assignments_mentor_assignment_id_seq OWNED BY public.mentor_assignments.mentor_assignment_id;


--
-- Name: mentor_meetings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.mentor_meetings (
    mentor_meeting_id bigint NOT NULL,
    faculty_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    meeting_date date NOT NULL,
    meeting_time time without time zone,
    duration_minutes integer,
    mode character varying(20) DEFAULT 'In-Person'::character varying NOT NULL,
    status character varying(20) DEFAULT 'completed'::character varying NOT NULL,
    discussion_summary text,
    action_points text,
    next_meeting_date date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_next_meeting CHECK (((next_meeting_date IS NULL) OR (next_meeting_date > meeting_date))),
    CONSTRAINT mentor_meetings_duration_minutes_check CHECK ((duration_minutes > 0)),
    CONSTRAINT mentor_meetings_mode_check CHECK (((mode)::text = ANY ((ARRAY['In-Person'::character varying, 'Online'::character varying, 'Phone'::character varying])::text[]))),
    CONSTRAINT mentor_meetings_status_check CHECK (((status)::text = ANY ((ARRAY['scheduled'::character varying, 'completed'::character varying, 'missed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE mentor_meetings; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.mentor_meetings IS 'Lightweight 1:1 mentor-student meeting log. Not an approval-workflow meeting — use the shared meetings table for formal scheduled meetings.';


--
-- Name: mentor_meetings_mentor_meeting_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.mentor_meetings_mentor_meeting_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: mentor_meetings_mentor_meeting_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.mentor_meetings_mentor_meeting_id_seq OWNED BY public.mentor_meetings.mentor_meeting_id;


--
-- Name: non_teaching_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.non_teaching_staff (
    staff_id bigint NOT NULL,
    employee_id character varying(50) NOT NULL,
    name character varying(150) NOT NULL,
    email character varying(150),
    phone character varying(20),
    gender character varying(20),
    designation character varying(100) NOT NULL,
    staff_dept_id integer,
    qualification character varying(150),
    joining_date date,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT non_teaching_staff_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'INACTIVE'::character varying])::text[])))
);


--
-- Name: non_teaching_staff_staff_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.non_teaching_staff_staff_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: non_teaching_staff_staff_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.non_teaching_staff_staff_id_seq OWNED BY public.non_teaching_staff.staff_id;


--
-- Name: notifications; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notifications (
    notification_id bigint NOT NULL,
    user_id bigint NOT NULL,
    title character varying(255) NOT NULL,
    message text NOT NULL,
    read_status character varying(10) DEFAULT 'Unread'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT notifications_read_status_check CHECK (((read_status)::text = ANY ((ARRAY['Unread'::character varying, 'Read'::character varying])::text[])))
);


--
-- Name: notifications_notification_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notifications_notification_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notifications_notification_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notifications_notification_id_seq OWNED BY public.notifications.notification_id;


--
-- Name: parents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.parents (
    parent_id bigint NOT NULL,
    name character varying(150) NOT NULL,
    email character varying(150),
    phone character varying(20),
    password_hash character varying(255),
    user_id bigint,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT parents_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying])::text[])))
);


--
-- Name: TABLE parents; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.parents IS 'Parent / guardian identity. password_hash set on onboarding; user_id linked when a portal account is created.';


--
-- Name: parents_parent_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.parents_parent_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: parents_parent_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.parents_parent_id_seq OWNED BY public.parents.parent_id;


--
-- Name: placement_drives; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.placement_drives (
    drive_id bigint NOT NULL,
    company_name character varying(200) NOT NULL,
    company_sector character varying(100),
    visit_date date NOT NULL,
    registration_deadline date,
    department_id bigint,
    academic_year character varying(20) NOT NULL,
    job_role character varying(200),
    package_lpa numeric(8,2),
    package_stipend numeric(8,2),
    drive_type character varying(30) DEFAULT 'on_campus'::character varying NOT NULL,
    eligibility_cgpa numeric(4,2),
    eligibility_notes text,
    coordinator_id bigint,
    status character varying(20) DEFAULT 'upcoming'::character varying NOT NULL,
    venue character varying(200),
    jd_url character varying(500),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT placement_drives_drive_type_check CHECK (((drive_type)::text = ANY ((ARRAY['on_campus'::character varying, 'off_campus'::character varying, 'virtual'::character varying, 'internship'::character varying, 'ppo'::character varying])::text[]))),
    CONSTRAINT placement_drives_eligibility_cgpa_check CHECK (((eligibility_cgpa >= (0)::numeric) AND (eligibility_cgpa <= (10)::numeric))),
    CONSTRAINT placement_drives_package_lpa_check CHECK ((package_lpa >= (0)::numeric)),
    CONSTRAINT placement_drives_package_stipend_check CHECK ((package_stipend >= (0)::numeric)),
    CONSTRAINT placement_drives_status_check CHECK (((status)::text = ANY ((ARRAY['upcoming'::character varying, 'active'::character varying, 'completed'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE placement_drives; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.placement_drives IS 'Company recruitment drives. department_id = NULL means institution-wide.';


--
-- Name: placement_drives_drive_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.placement_drives_drive_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: placement_drives_drive_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.placement_drives_drive_id_seq OWNED BY public.placement_drives.drive_id;


--
-- Name: placements; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.placements (
    placement_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    drive_id bigint,
    company_name character varying(200) NOT NULL,
    job_role character varying(200),
    package_lpa numeric(8,2),
    offer_date date,
    joining_date date,
    placement_type character varying(30) NOT NULL,
    status character varying(30) DEFAULT 'offered'::character varying NOT NULL,
    academic_year character varying(20) NOT NULL,
    offer_letter_url character varying(500),
    is_primary boolean DEFAULT true NOT NULL,
    remarks text,
    recorded_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_placement_dates CHECK (((joining_date IS NULL) OR (offer_date IS NULL) OR (joining_date >= offer_date))),
    CONSTRAINT placements_package_lpa_check CHECK ((package_lpa >= (0)::numeric)),
    CONSTRAINT placements_placement_type_check CHECK (((placement_type)::text = ANY ((ARRAY['on_campus'::character varying, 'off_campus'::character varying, 'internship'::character varying, 'ppo'::character varying, 'lateral'::character varying])::text[]))),
    CONSTRAINT placements_status_check CHECK (((status)::text = ANY ((ARRAY['offered'::character varying, 'accepted'::character varying, 'declined'::character varying, 'joined'::character varying, 'revoked'::character varying])::text[])))
);


--
-- Name: TABLE placements; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.placements IS 'Individual student placement outcomes. Multiple records per student are allowed (multiple offers). is_primary = TRUE flags the accepted offer.';


--
-- Name: placements_placement_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.placements_placement_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: placements_placement_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.placements_placement_id_seq OWNED BY public.placements.placement_id;


--
-- Name: programs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.programs (
    program_id bigint NOT NULL,
    program_name character varying(100) NOT NULL,
    program_code character varying(20) NOT NULL,
    department_id bigint NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: programs_program_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.programs_program_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: programs_program_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.programs_program_id_seq OWNED BY public.programs.program_id;


--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refresh_tokens (
    token_id bigint NOT NULL,
    user_id bigint NOT NULL,
    token_hash character varying(255) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: refresh_tokens_token_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.refresh_tokens_token_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: refresh_tokens_token_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.refresh_tokens_token_id_seq OWNED BY public.refresh_tokens.token_id;


--
-- Name: request_approvals; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.request_approvals (
    approval_id bigint NOT NULL,
    request_id bigint NOT NULL,
    approval_level smallint NOT NULL,
    approver_faculty_id bigint,
    approver_user_id bigint,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    remarks text,
    decided_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_approver_identity CHECK ((((approver_faculty_id IS NOT NULL) AND (approver_user_id IS NULL)) OR ((approver_faculty_id IS NULL) AND (approver_user_id IS NOT NULL)) OR ((approver_faculty_id IS NULL) AND (approver_user_id IS NULL) AND ((status)::text = 'pending'::text)))),
    CONSTRAINT request_approvals_approval_level_check CHECK ((approval_level >= 1)),
    CONSTRAINT request_approvals_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'approved'::character varying, 'rejected'::character varying, 'delegated'::character varying])::text[])))
);


--
-- Name: TABLE request_approvals; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.request_approvals IS 'Multi-level approval chain per request. Backend orchestrates level advancement.';


--
-- Name: request_approvals_approval_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.request_approvals_approval_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: request_approvals_approval_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.request_approvals_approval_id_seq OWNED BY public.request_approvals.approval_id;


--
-- Name: request_types; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.request_types (
    request_type_id bigint NOT NULL,
    type_name character varying(100) NOT NULL,
    applies_to character varying(20) NOT NULL,
    description text,
    is_active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT request_types_applies_to_check CHECK (((applies_to)::text = ANY ((ARRAY['student'::character varying, 'faculty'::character varying, 'both'::character varying])::text[])))
);


--
-- Name: TABLE request_types; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.request_types IS 'Master list of request categories. Add new types here without schema changes.';


--
-- Name: request_types_request_type_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.request_types_request_type_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: request_types_request_type_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.request_types_request_type_id_seq OWNED BY public.request_types.request_type_id;


--
-- Name: requests; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.requests (
    request_id bigint NOT NULL,
    request_type_id bigint NOT NULL,
    requester_student_id character varying(50),
    requester_faculty_id bigint,
    subject character varying(255) NOT NULL,
    description text,
    supporting_document_url character varying(500),
    from_date date,
    to_date date,
    status character varying(30) DEFAULT 'submitted'::character varying NOT NULL,
    final_decision_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_request_dates CHECK (((to_date IS NULL) OR (from_date IS NULL) OR (to_date >= from_date))),
    CONSTRAINT chk_request_requester CHECK ((((requester_student_id IS NOT NULL) AND (requester_faculty_id IS NULL)) OR ((requester_student_id IS NULL) AND (requester_faculty_id IS NOT NULL)))),
    CONSTRAINT requests_status_check CHECK (((status)::text = ANY ((ARRAY['submitted'::character varying, 'under_review'::character varying, 'approved'::character varying, 'rejected'::character varying, 'withdrawn'::character varying, 'cancelled'::character varying])::text[])))
);


--
-- Name: TABLE requests; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.requests IS 'General-purpose request submissions. Requester is a student OR faculty.';


--
-- Name: requests_request_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.requests_request_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: requests_request_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.requests_request_id_seq OWNED BY public.requests.request_id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.roles (
    role_id bigint NOT NULL,
    role_name character varying(100) NOT NULL,
    description text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: roles_role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.roles_role_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: roles_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.roles_role_id_seq OWNED BY public.roles.role_id;


--
-- Name: schedules; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schedules (
    schedule_id bigint NOT NULL,
    user_id character varying(50) NOT NULL,
    user_role character varying(20) NOT NULL,
    title character varying(200) NOT NULL,
    description text,
    date date NOT NULL,
    start_time time without time zone,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT schedules_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'completed'::character varying])::text[]))),
    CONSTRAINT schedules_user_role_check CHECK (((user_role)::text = ANY ((ARRAY['admin'::character varying, 'hod'::character varying, 'faculty'::character varying])::text[])))
);


--
-- Name: TABLE schedules; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.schedules IS 'Personal schedules and calendar events for users across all portals';


--
-- Name: COLUMN schedules.user_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.schedules.user_id IS 'The employee_id or user identifier from the auth token';


--
-- Name: COLUMN schedules.user_role; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.schedules.user_role IS 'Portal role: admin, hod, or faculty';


--
-- Name: COLUMN schedules.status; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.schedules.status IS 'Status: pending (default) or completed';


--
-- Name: schedules_schedule_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.schedules_schedule_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: schedules_schedule_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.schedules_schedule_id_seq OWNED BY public.schedules.schedule_id;


--
-- Name: sections; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sections (
    section_id bigint NOT NULL,
    section_name character varying(10) NOT NULL,
    semester_id bigint NOT NULL,
    department_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sections_section_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.sections_section_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: sections_section_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.sections_section_id_seq OWNED BY public.sections.section_id;


--
-- Name: semesters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.semesters (
    semester_id bigint NOT NULL,
    semester_number integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT semesters_semester_number_check CHECK (((semester_number >= 1) AND (semester_number <= 8)))
);


--
-- Name: semesters_semester_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.semesters_semester_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: semesters_semester_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.semesters_semester_id_seq OWNED BY public.semesters.semester_id;


--
-- Name: settings; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.settings (
    setting_id bigint NOT NULL,
    user_id bigint NOT NULL,
    theme character varying(20) DEFAULT 'light'::character varying,
    language character varying(20) DEFAULT 'en'::character varying,
    notification_enabled boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: settings_setting_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.settings_setting_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: settings_setting_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.settings_setting_id_seq OWNED BY public.settings.setting_id;


--
-- Name: staff_departments; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_departments (
    staff_dept_id integer NOT NULL,
    name character varying(150) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: staff_departments_staff_dept_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.staff_departments_staff_dept_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: staff_departments_staff_dept_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.staff_departments_staff_dept_id_seq OWNED BY public.staff_departments.staff_dept_id;


--
-- Name: student_parents; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.student_parents (
    sp_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    parent_id bigint NOT NULL,
    relationship character varying(50) DEFAULT 'Guardian'::character varying NOT NULL,
    is_primary boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT student_parents_relationship_check CHECK (((relationship)::text = ANY ((ARRAY['Father'::character varying, 'Mother'::character varying, 'Guardian'::character varying, 'Sibling'::character varying, 'Other'::character varying])::text[])))
);


--
-- Name: TABLE student_parents; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.student_parents IS 'Many-to-many child ↔ guardian mapping. is_primary flags the main contact.';


--
-- Name: student_parents_sp_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.student_parents_sp_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_parents_sp_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.student_parents_sp_id_seq OWNED BY public.student_parents.sp_id;


--
-- Name: student_risk_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.student_risk_records (
    risk_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    risk_category character varying(80) NOT NULL,
    risk_level character varying(20) DEFAULT 'Medium'::character varying NOT NULL,
    reason text NOT NULL,
    identified_by bigint,
    identified_date date DEFAULT CURRENT_DATE NOT NULL,
    review_status character varying(20) DEFAULT 'open'::character varying NOT NULL,
    resolution_notes text,
    resolved_date date,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_resolved_date CHECK (((resolved_date IS NULL) OR (resolved_date >= identified_date))),
    CONSTRAINT student_risk_records_review_status_check CHECK (((review_status)::text = ANY ((ARRAY['open'::character varying, 'under_review'::character varying, 'resolved'::character varying, 'closed'::character varying])::text[]))),
    CONSTRAINT student_risk_records_risk_category_check CHECK (((risk_category)::text = ANY ((ARRAY['Academic'::character varying, 'Attendance'::character varying, 'Behavioral'::character varying, 'Financial'::character varying, 'Health'::character varying, 'Disciplinary'::character varying, 'Placement'::character varying, 'Other'::character varying])::text[]))),
    CONSTRAINT student_risk_records_risk_level_check CHECK (((risk_level)::text = ANY ((ARRAY['Low'::character varying, 'Medium'::character varying, 'High'::character varying, 'Critical'::character varying])::text[])))
);


--
-- Name: TABLE student_risk_records; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.student_risk_records IS 'Actionable risk flags for students. Performance data itself lives in attendance, ia_marks and exam_results.';


--
-- Name: student_risk_records_risk_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.student_risk_records_risk_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_risk_records_risk_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.student_risk_records_risk_id_seq OWNED BY public.student_risk_records.risk_id;


--
-- Name: student_transfers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.student_transfers (
    transfer_id bigint NOT NULL,
    student_id character varying(50) NOT NULL,
    old_program_id bigint,
    old_department_id bigint,
    old_semester_id bigint,
    old_section_id bigint,
    new_program_id bigint NOT NULL,
    new_department_id bigint NOT NULL,
    new_semester_id bigint NOT NULL,
    new_section_id bigint NOT NULL,
    reason character varying(500),
    document_url character varying(500),
    transfer_date date DEFAULT CURRENT_DATE NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT chk_transfer_different_target CHECK (((new_program_id <> old_program_id) OR (new_department_id <> old_department_id) OR (new_semester_id <> old_semester_id) OR (new_section_id <> old_section_id) OR (old_program_id IS NULL) OR (old_department_id IS NULL) OR (old_semester_id IS NULL) OR (old_section_id IS NULL)))
);


--
-- Name: student_transfers_transfer_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.student_transfers_transfer_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: student_transfers_transfer_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.student_transfers_transfer_id_seq OWNED BY public.student_transfers.transfer_id;


--
-- Name: students; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.students (
    library_id character varying(50) NOT NULL,
    usn character varying(50),
    name character varying(150) NOT NULL,
    email character varying(150),
    phone character varying(20),
    gender character varying(10) NOT NULL,
    program_id bigint NOT NULL,
    department_id bigint NOT NULL,
    semester_id bigint NOT NULL,
    section_id bigint NOT NULL,
    academic_year character varying(20) NOT NULL,
    status character varying(20) DEFAULT 'Enrolled'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    is_cr boolean DEFAULT false NOT NULL,
    CONSTRAINT students_gender_check CHECK (((gender)::text = ANY ((ARRAY['Male'::character varying, 'Female'::character varying, 'Other'::character varying])::text[]))),
    CONSTRAINT students_status_check CHECK (((status)::text = ANY ((ARRAY['Enrolled'::character varying, 'On Leave'::character varying, 'Transferred'::character varying, 'Inactive'::character varying])::text[])))
);


--
-- Name: COLUMN students.is_cr; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.students.is_cr IS 'Denormalized cache. cr_assignments is the authoritative source. Backend must keep this in sync when cr_assignments changes.';


--
-- Name: subjects; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.subjects (
    subject_id bigint NOT NULL,
    subject_code character varying(20) NOT NULL,
    subject_name character varying(100) NOT NULL,
    credits integer,
    program_id bigint NOT NULL,
    semester_id bigint NOT NULL,
    department_id bigint NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: subjects_subject_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.subjects_subject_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: subjects_subject_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.subjects_subject_id_seq OWNED BY public.subjects.subject_id;


--
-- Name: timetable; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.timetable (
    timetable_id bigint NOT NULL,
    class_id bigint NOT NULL,
    day_of_week character varying(10) NOT NULL,
    period integer NOT NULL,
    room_number character varying(20),
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT timetable_day_of_week_check CHECK (((day_of_week)::text = ANY ((ARRAY['Monday'::character varying, 'Tuesday'::character varying, 'Wednesday'::character varying, 'Thursday'::character varying, 'Friday'::character varying, 'Saturday'::character varying])::text[]))),
    CONSTRAINT timetable_period_check CHECK (((period >= 1) AND (period <= 8)))
);


--
-- Name: timetable_timetable_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.timetable_timetable_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: timetable_timetable_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.timetable_timetable_id_seq OWNED BY public.timetable.timetable_id;


--
-- Name: user_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_roles (
    user_role_id bigint NOT NULL,
    user_id bigint NOT NULL,
    role_id bigint NOT NULL,
    scope_department_id bigint,
    scope_section_id bigint,
    scope_academic_year character varying(20),
    is_active boolean DEFAULT true NOT NULL,
    assigned_by bigint,
    assigned_at timestamp with time zone DEFAULT now() NOT NULL,
    deactivated_at timestamp with time zone,
    notes text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: TABLE user_roles; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON TABLE public.user_roles IS 'Normalised multi-role assignments. Additive alongside users.role_id. Backend authorization must enforce scope restrictions — this table alone does not grant access.';


--
-- Name: COLUMN user_roles.scope_department_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.user_roles.scope_department_id IS 'NULL = institution-wide. Set for HOD, Dean, Mentor etc.';


--
-- Name: COLUMN user_roles.scope_section_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.user_roles.scope_section_id IS 'NULL = whole department. Set for CR, Class Teacher.';


--
-- Name: COLUMN user_roles.scope_academic_year; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.user_roles.scope_academic_year IS 'NULL = all years. Set for time-boxed assignments.';


--
-- Name: user_roles_user_role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_roles_user_role_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_roles_user_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_roles_user_role_id_seq OWNED BY public.user_roles.user_role_id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    user_id bigint NOT NULL,
    username character varying(50) NOT NULL,
    email character varying(150) NOT NULL,
    password_hash character varying(255) NOT NULL,
    role_id bigint,
    faculty_id bigint,
    student_id character varying(50),
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    last_login timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'inactive'::character varying, 'suspended'::character varying])::text[])))
);


--
-- Name: users_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.users_user_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: users_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.users_user_id_seq OWNED BY public.users.user_id;


--
-- Name: v_admission_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_admission_summary AS
 SELECT aa.program_id,
    p.program_name,
    p.program_code,
    aa.academic_year,
    count(*) AS total_applications,
    count(*) FILTER (WHERE ((aa.status)::text = 'applied'::text)) AS applied,
    count(*) FILTER (WHERE ((aa.status)::text = 'shortlisted'::text)) AS shortlisted,
    count(*) FILTER (WHERE ((aa.status)::text = 'counselling'::text)) AS in_counselling,
    count(*) FILTER (WHERE ((aa.status)::text = 'admitted'::text)) AS admitted,
    count(*) FILTER (WHERE ((aa.status)::text = 'rejected'::text)) AS rejected,
    count(*) FILTER (WHERE ((aa.status)::text = 'withdrawn'::text)) AS withdrawn
   FROM (public.admission_applications aa
     JOIN public.programs p ON ((p.program_id = aa.program_id)))
  GROUP BY aa.program_id, p.program_name, p.program_code, aa.academic_year;


--
-- Name: VIEW v_admission_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_admission_summary IS 'Application funnel per program per year. Used by Principal and MD portals.';


--
-- Name: v_department_headcount; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_department_headcount AS
 SELECT d.department_id,
    d.department_name,
    d.department_code,
    d.is_active AS department_is_active,
    count(DISTINCT f.faculty_id) AS total_faculty,
    count(DISTINCT f.faculty_id) FILTER (WHERE ((f.status)::text = 'ACTIVE'::text)) AS active_faculty,
    count(DISTINCT f.faculty_id) FILTER (WHERE ((f.status)::text = 'INACTIVE'::text)) AS inactive_faculty,
    count(DISTINCT f.faculty_id) FILTER (WHERE ((f.status)::text = 'ON_LEAVE'::text)) AS faculty_on_leave,
    count(DISTINCT f.faculty_id) FILTER (WHERE (f.is_hod = true)) AS hod_count,
    count(DISTINCT s.library_id) AS total_students,
    count(DISTINCT s.library_id) FILTER (WHERE ((s.status)::text = 'Enrolled'::text)) AS enrolled_students,
    count(DISTINCT s.library_id) FILTER (WHERE ((s.status)::text = 'On Leave'::text)) AS students_on_leave,
    count(DISTINCT s.library_id) FILTER (WHERE ((s.status)::text = 'Inactive'::text)) AS inactive_students
   FROM ((public.departments d
     LEFT JOIN public.faculty f ON ((f.department_id = d.department_id)))
     LEFT JOIN public.students s ON ((s.department_id = d.department_id)))
  GROUP BY d.department_id, d.department_name, d.department_code, d.is_active;


--
-- Name: VIEW v_department_headcount; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_department_headcount IS 'Per-department faculty and student headcounts by status. Used by HOD, Dean, Principal and MD dashboards.';


--
-- Name: v_department_performance_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_department_performance_summary AS
 SELECT d.department_id,
    d.department_name,
    d.department_code,
    c.academic_year,
    count(DISTINCT s.library_id) AS total_students,
    round(avg(att_agg.attendance_pct), 2) AS avg_attendance_pct,
    round(avg(im.average), 2) AS avg_ia_average
   FROM ((((public.departments d
     JOIN public.students s ON ((s.department_id = d.department_id)))
     JOIN public.classes c ON (((c.section_id = s.section_id) AND (c.semester_id = s.semester_id))))
     LEFT JOIN LATERAL ( SELECT round((((count(*) FILTER (WHERE ((a.status)::text = 'Present'::text)))::numeric * 100.0) / (NULLIF(count(*), 0))::numeric), 2) AS attendance_pct
           FROM public.attendance a
          WHERE (((a.student_id)::text = (s.library_id)::text) AND (a.class_id = c.class_id))) att_agg ON (true))
     LEFT JOIN public.ia_marks im ON ((((im.student_id)::text = (s.library_id)::text) AND (im.class_id = c.class_id))))
  GROUP BY d.department_id, d.department_name, d.department_code, c.academic_year;


--
-- Name: VIEW v_department_performance_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_department_performance_summary IS 'Per-department per-year attendance and IA averages. Used by Dean and Principal dashboards for academic quality monitoring.';


--
-- Name: v_fee_collection_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_fee_collection_summary AS
 SELECT fs.program_id,
    p.program_name,
    p.program_code,
    fs.academic_year,
    fs.fee_category,
    sum(fs.amount) AS total_billed,
    COALESCE(sum(fp.amount_paid) FILTER (WHERE ((fp.status)::text = 'completed'::text)), (0)::numeric) AS total_collected,
    (sum(fs.amount) - COALESCE(sum(fp.amount_paid) FILTER (WHERE ((fp.status)::text = 'completed'::text)), (0)::numeric)) AS outstanding
   FROM ((public.fee_structures fs
     JOIN public.programs p ON ((p.program_id = fs.program_id)))
     LEFT JOIN public.fee_payments fp ON ((fp.fee_structure_id = fs.fee_structure_id)))
  WHERE (fs.is_active = true)
  GROUP BY fs.program_id, p.program_name, p.program_code, fs.academic_year, fs.fee_category;


--
-- Name: VIEW v_fee_collection_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_fee_collection_summary IS 'Per-program per-year fee billing vs collection. Outstanding = billed - completed payments. Used by Principal and MD portals.';


--
-- Name: v_placement_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_placement_summary AS
 SELECT d.department_id,
    d.department_name,
    d.department_code,
    p.academic_year,
    count(DISTINCT p.student_id) AS students_placed,
    count(DISTINCT p.placement_id) AS total_offers,
    count(DISTINCT p.placement_id) FILTER (WHERE ((p.placement_type)::text = 'on_campus'::text)) AS on_campus,
    count(DISTINCT p.placement_id) FILTER (WHERE ((p.placement_type)::text = 'off_campus'::text)) AS off_campus,
    count(DISTINCT p.placement_id) FILTER (WHERE ((p.placement_type)::text = 'internship'::text)) AS internships,
    round(avg(p.package_lpa) FILTER (WHERE (p.package_lpa IS NOT NULL)), 2) AS avg_package_lpa,
    max(p.package_lpa) AS highest_package_lpa,
    min(p.package_lpa) FILTER (WHERE (p.package_lpa > (0)::numeric)) AS lowest_package_lpa
   FROM ((public.placements p
     JOIN public.students s ON (((s.library_id)::text = (p.student_id)::text)))
     JOIN public.departments d ON ((d.department_id = s.department_id)))
  WHERE ((p.status)::text = ANY ((ARRAY['offered'::character varying, 'accepted'::character varying, 'joined'::character varying])::text[]))
  GROUP BY d.department_id, d.department_name, d.department_code, p.academic_year;


--
-- Name: VIEW v_placement_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_placement_summary IS 'Per-department per-year placement statistics. Excludes declined and revoked offers. Used by placement coordinator, HOD, Dean, Principal and MD portals.';


--
-- Name: v_hod_department_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_hod_department_summary AS
 SELECT hc.department_id,
    hc.department_name,
    hc.department_code,
    hc.total_faculty,
    hc.active_faculty,
    hc.faculty_on_leave,
    hc.total_students,
    hc.enrolled_students,
    dp.academic_year AS perf_academic_year,
    dp.avg_attendance_pct,
    dp.avg_ia_average,
    ps.students_placed,
    ps.avg_package_lpa
   FROM ((public.v_department_headcount hc
     LEFT JOIN LATERAL ( SELECT v_department_performance_summary.academic_year,
            v_department_performance_summary.avg_attendance_pct,
            v_department_performance_summary.avg_ia_average
           FROM public.v_department_performance_summary
          WHERE (v_department_performance_summary.department_id = hc.department_id)
          ORDER BY v_department_performance_summary.academic_year DESC
         LIMIT 1) dp ON (true))
     LEFT JOIN LATERAL ( SELECT v_placement_summary.academic_year,
            v_placement_summary.students_placed,
            v_placement_summary.avg_package_lpa
           FROM public.v_placement_summary
          WHERE (v_placement_summary.department_id = hc.department_id)
          ORDER BY v_placement_summary.academic_year DESC
         LIMIT 1) ps ON (true));


--
-- Name: VIEW v_hod_department_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_hod_department_summary IS 'Composite per-department summary for the HOD dashboard. Combines headcounts, latest-year attendance/IA averages, and placement stats.';


--
-- Name: v_ia_marks_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_ia_marks_summary AS
 SELECT im.student_id,
    s.name AS student_name,
    s.usn,
    im.class_id,
    c.academic_year,
    c.subject_id,
    sub.subject_code,
    sub.subject_name,
    c.section_id,
    sec.section_name,
    c.semester_id,
    sem.semester_number,
    d.department_id,
    d.department_code,
    im.ia1,
    im.ia2,
    im.ia3,
    im.average,
    iss1.status AS ia1_submission_status,
    iss2.status AS ia2_submission_status,
    iss3.status AS ia3_submission_status
   FROM (((((((((public.ia_marks im
     JOIN public.students s ON (((s.library_id)::text = (im.student_id)::text)))
     JOIN public.classes c ON ((c.class_id = im.class_id)))
     JOIN public.subjects sub ON ((sub.subject_id = c.subject_id)))
     JOIN public.sections sec ON ((sec.section_id = c.section_id)))
     JOIN public.semesters sem ON ((sem.semester_id = c.semester_id)))
     JOIN public.departments d ON ((d.department_id = sub.department_id)))
     LEFT JOIN public.ia_submission_status iss1 ON (((iss1.class_id = im.class_id) AND (iss1.ia_number = 1) AND ((iss1.academic_year)::text = (c.academic_year)::text))))
     LEFT JOIN public.ia_submission_status iss2 ON (((iss2.class_id = im.class_id) AND (iss2.ia_number = 2) AND ((iss2.academic_year)::text = (c.academic_year)::text))))
     LEFT JOIN public.ia_submission_status iss3 ON (((iss3.class_id = im.class_id) AND (iss3.ia_number = 3) AND ((iss3.academic_year)::text = (c.academic_year)::text))));


--
-- Name: VIEW v_ia_marks_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_ia_marks_summary IS 'Per-student per-class IA marks with submission workflow status. average is the DB-generated column from ia_marks.';


--
-- Name: v_mentor_student_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_mentor_student_summary AS
 SELECT ma.faculty_id,
    f.name AS mentor_name,
    f.employee_id,
    d.department_id,
    d.department_code,
    ma.academic_year,
    count(DISTINCT ma.student_id) AS total_mentees,
    count(DISTINCT sr.student_id) AS mentees_at_risk,
    count(DISTINCT sr.student_id) FILTER (WHERE ((sr.risk_level)::text = 'Critical'::text)) AS critical_risk,
    count(DISTINCT mm.mentor_meeting_id) AS total_meetings,
    count(DISTINCT mm.mentor_meeting_id) FILTER (WHERE ((mm.status)::text = 'scheduled'::text)) AS upcoming_meetings
   FROM ((((public.mentor_assignments ma
     JOIN public.faculty f ON ((f.faculty_id = ma.faculty_id)))
     JOIN public.departments d ON ((d.department_id = f.department_id)))
     LEFT JOIN public.student_risk_records sr ON ((((sr.student_id)::text = (ma.student_id)::text) AND ((sr.review_status)::text = ANY ((ARRAY['open'::character varying, 'under_review'::character varying])::text[])))))
     LEFT JOIN public.mentor_meetings mm ON (((mm.faculty_id = ma.faculty_id) AND ((mm.student_id)::text = (ma.student_id)::text))))
  WHERE (ma.is_active = true)
  GROUP BY ma.faculty_id, f.name, f.employee_id, d.department_id, d.department_code, ma.academic_year;


--
-- Name: VIEW v_mentor_student_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_mentor_student_summary IS 'Per-mentor summary: active mentee count, at-risk count, meeting count. Used by mentor portal dashboard and HOD oversight.';


--
-- Name: v_student_attendance_summary; Type: VIEW; Schema: public; Owner: -
--

CREATE VIEW public.v_student_attendance_summary AS
 SELECT a.student_id,
    s.name AS student_name,
    s.usn,
    a.class_id,
    c.academic_year,
    c.subject_id,
    sub.subject_code,
    sub.subject_name,
    c.faculty_id,
    f.name AS faculty_name,
    c.section_id,
    sec.section_name,
    c.semester_id,
    sem.semester_number,
    d.department_id,
    d.department_code,
    count(*) AS total_sessions,
    count(*) FILTER (WHERE ((a.status)::text = 'Present'::text)) AS present_count,
    count(*) FILTER (WHERE ((a.status)::text = 'Absent'::text)) AS absent_count,
    round((((count(*) FILTER (WHERE ((a.status)::text = 'Present'::text)))::numeric * 100.0) / (NULLIF(count(*), 0))::numeric), 2) AS attendance_percentage
   FROM (((((((public.attendance a
     JOIN public.students s ON (((s.library_id)::text = (a.student_id)::text)))
     JOIN public.classes c ON ((c.class_id = a.class_id)))
     JOIN public.subjects sub ON ((sub.subject_id = c.subject_id)))
     JOIN public.faculty f ON ((f.faculty_id = c.faculty_id)))
     JOIN public.sections sec ON ((sec.section_id = c.section_id)))
     JOIN public.semesters sem ON ((sem.semester_id = c.semester_id)))
     JOIN public.departments d ON ((d.department_id = sub.department_id)))
  GROUP BY a.student_id, s.name, s.usn, a.class_id, c.academic_year, c.subject_id, sub.subject_code, sub.subject_name, c.faculty_id, f.name, c.section_id, sec.section_name, c.semester_id, sem.semester_number, d.department_id, d.department_code;


--
-- Name: VIEW v_student_attendance_summary; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON VIEW public.v_student_attendance_summary IS 'Per-student per-class attendance counts and percentage. Filter by student_id, department_code, academic_year as needed.';


--
-- Name: academic_settings setting_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_settings ALTER COLUMN setting_id SET DEFAULT nextval('public.academic_settings_setting_id_seq'::regclass);


--
-- Name: achievements achievement_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.achievements ALTER COLUMN achievement_id SET DEFAULT nextval('public.achievements_achievement_id_seq'::regclass);


--
-- Name: activities activity_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities ALTER COLUMN activity_id SET DEFAULT nextval('public.activities_activity_id_seq'::regclass);


--
-- Name: administrative_tasks task_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administrative_tasks ALTER COLUMN task_id SET DEFAULT nextval('public.administrative_tasks_task_id_seq'::regclass);


--
-- Name: admission_applications application_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admission_applications ALTER COLUMN application_id SET DEFAULT nextval('public.admission_applications_application_id_seq'::regclass);


--
-- Name: announcements announcement_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcements ALTER COLUMN announcement_id SET DEFAULT nextval('public.announcements_announcement_id_seq'::regclass);


--
-- Name: assignment_submissions submission_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_submissions ALTER COLUMN submission_id SET DEFAULT nextval('public.assignment_submissions_submission_id_seq'::regclass);


--
-- Name: assignments assignment_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments ALTER COLUMN assignment_id SET DEFAULT nextval('public.assignments_assignment_id_seq'::regclass);


--
-- Name: attendance attendance_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance ALTER COLUMN attendance_id SET DEFAULT nextval('public.attendance_attendance_id_seq'::regclass);


--
-- Name: audit_logs audit_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN audit_id SET DEFAULT nextval('public.audit_logs_audit_id_seq'::regclass);


--
-- Name: class_teacher_assignments cta_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.class_teacher_assignments ALTER COLUMN cta_id SET DEFAULT nextval('public.class_teacher_assignments_cta_id_seq'::regclass);


--
-- Name: classes class_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes ALTER COLUMN class_id SET DEFAULT nextval('public.classes_class_id_seq'::regclass);


--
-- Name: coordinator_assignments coordinator_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coordinator_assignments ALTER COLUMN coordinator_id SET DEFAULT nextval('public.coordinator_assignments_coordinator_id_seq'::regclass);


--
-- Name: cr_assignments cr_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cr_assignments ALTER COLUMN cr_id SET DEFAULT nextval('public.cr_assignments_cr_id_seq'::regclass);


--
-- Name: departments department_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments ALTER COLUMN department_id SET DEFAULT nextval('public.departments_department_id_seq'::regclass);


--
-- Name: exam_results result_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_results ALTER COLUMN result_id SET DEFAULT nextval('public.exam_results_result_id_seq'::regclass);


--
-- Name: faculty faculty_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty ALTER COLUMN faculty_id SET DEFAULT nextval('public.faculty_faculty_id_seq'::regclass);


--
-- Name: faculty_documents document_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_documents ALTER COLUMN document_id SET DEFAULT nextval('public.faculty_documents_document_id_seq'::regclass);


--
-- Name: fee_payments payment_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_payments ALTER COLUMN payment_id SET DEFAULT nextval('public.fee_payments_payment_id_seq'::regclass);


--
-- Name: fee_structures fee_structure_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_structures ALTER COLUMN fee_structure_id SET DEFAULT nextval('public.fee_structures_fee_structure_id_seq'::regclass);


--
-- Name: ia_marks ia_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_marks ALTER COLUMN ia_id SET DEFAULT nextval('public.ia_marks_ia_id_seq'::regclass);


--
-- Name: ia_submission_status submission_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_submission_status ALTER COLUMN submission_id SET DEFAULT nextval('public.ia_submission_status_submission_id_seq'::regclass);


--
-- Name: lab_bookings booking_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings ALTER COLUMN booking_id SET DEFAULT nextval('public.lab_bookings_booking_id_seq'::regclass);


--
-- Name: laboratories lab_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratories ALTER COLUMN lab_id SET DEFAULT nextval('public.laboratories_lab_id_seq'::regclass);


--
-- Name: meeting_action_items action_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_action_items ALTER COLUMN action_id SET DEFAULT nextval('public.meeting_action_items_action_id_seq'::regclass);


--
-- Name: meeting_approvals approval_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_approvals ALTER COLUMN approval_id SET DEFAULT nextval('public.meeting_approvals_approval_id_seq'::regclass);


--
-- Name: meeting_documents document_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_documents ALTER COLUMN document_id SET DEFAULT nextval('public.meeting_documents_document_id_seq'::regclass);


--
-- Name: meeting_minutes minutes_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes ALTER COLUMN minutes_id SET DEFAULT nextval('public.meeting_minutes_minutes_id_seq'::regclass);


--
-- Name: meeting_notifications notification_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_notifications ALTER COLUMN notification_id SET DEFAULT nextval('public.meeting_notifications_notification_id_seq'::regclass);


--
-- Name: meeting_participants participant_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants ALTER COLUMN participant_id SET DEFAULT nextval('public.meeting_participants_participant_id_seq'::regclass);


--
-- Name: meetings meeting_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings ALTER COLUMN meeting_id SET DEFAULT nextval('public.meetings_meeting_id_seq'::regclass);


--
-- Name: mentor_activities mentor_activity_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_activities ALTER COLUMN mentor_activity_id SET DEFAULT nextval('public.mentor_activities_mentor_activity_id_seq'::regclass);


--
-- Name: mentor_assignments mentor_assignment_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_assignments ALTER COLUMN mentor_assignment_id SET DEFAULT nextval('public.mentor_assignments_mentor_assignment_id_seq'::regclass);


--
-- Name: mentor_meetings mentor_meeting_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_meetings ALTER COLUMN mentor_meeting_id SET DEFAULT nextval('public.mentor_meetings_mentor_meeting_id_seq'::regclass);


--
-- Name: non_teaching_staff staff_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.non_teaching_staff ALTER COLUMN staff_id SET DEFAULT nextval('public.non_teaching_staff_staff_id_seq'::regclass);


--
-- Name: notifications notification_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications ALTER COLUMN notification_id SET DEFAULT nextval('public.notifications_notification_id_seq'::regclass);


--
-- Name: parents parent_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parents ALTER COLUMN parent_id SET DEFAULT nextval('public.parents_parent_id_seq'::regclass);


--
-- Name: placement_drives drive_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placement_drives ALTER COLUMN drive_id SET DEFAULT nextval('public.placement_drives_drive_id_seq'::regclass);


--
-- Name: placements placement_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placements ALTER COLUMN placement_id SET DEFAULT nextval('public.placements_placement_id_seq'::regclass);


--
-- Name: programs program_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.programs ALTER COLUMN program_id SET DEFAULT nextval('public.programs_program_id_seq'::regclass);


--
-- Name: refresh_tokens token_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens ALTER COLUMN token_id SET DEFAULT nextval('public.refresh_tokens_token_id_seq'::regclass);


--
-- Name: request_approvals approval_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_approvals ALTER COLUMN approval_id SET DEFAULT nextval('public.request_approvals_approval_id_seq'::regclass);


--
-- Name: request_types request_type_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_types ALTER COLUMN request_type_id SET DEFAULT nextval('public.request_types_request_type_id_seq'::regclass);


--
-- Name: requests request_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.requests ALTER COLUMN request_id SET DEFAULT nextval('public.requests_request_id_seq'::regclass);


--
-- Name: roles role_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles ALTER COLUMN role_id SET DEFAULT nextval('public.roles_role_id_seq'::regclass);


--
-- Name: schedules schedule_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules ALTER COLUMN schedule_id SET DEFAULT nextval('public.schedules_schedule_id_seq'::regclass);


--
-- Name: sections section_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections ALTER COLUMN section_id SET DEFAULT nextval('public.sections_section_id_seq'::regclass);


--
-- Name: semesters semester_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semesters ALTER COLUMN semester_id SET DEFAULT nextval('public.semesters_semester_id_seq'::regclass);


--
-- Name: settings setting_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings ALTER COLUMN setting_id SET DEFAULT nextval('public.settings_setting_id_seq'::regclass);


--
-- Name: staff_departments staff_dept_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_departments ALTER COLUMN staff_dept_id SET DEFAULT nextval('public.staff_departments_staff_dept_id_seq'::regclass);


--
-- Name: student_parents sp_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_parents ALTER COLUMN sp_id SET DEFAULT nextval('public.student_parents_sp_id_seq'::regclass);


--
-- Name: student_risk_records risk_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_risk_records ALTER COLUMN risk_id SET DEFAULT nextval('public.student_risk_records_risk_id_seq'::regclass);


--
-- Name: student_transfers transfer_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers ALTER COLUMN transfer_id SET DEFAULT nextval('public.student_transfers_transfer_id_seq'::regclass);


--
-- Name: subjects subject_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects ALTER COLUMN subject_id SET DEFAULT nextval('public.subjects_subject_id_seq'::regclass);


--
-- Name: timetable timetable_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timetable ALTER COLUMN timetable_id SET DEFAULT nextval('public.timetable_timetable_id_seq'::regclass);


--
-- Name: user_roles user_role_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles ALTER COLUMN user_role_id SET DEFAULT nextval('public.user_roles_user_role_id_seq'::regclass);


--
-- Name: users user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users ALTER COLUMN user_id SET DEFAULT nextval('public.users_user_id_seq'::regclass);


--
-- Data for Name: academic_settings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.academic_settings (setting_id, academic_year, current_semester_type, created_at, updated_at) FROM stdin;
1	2025-26	ODD	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
\.


--
-- Data for Name: achievements; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.achievements (achievement_id, student_id, faculty_id, title, level, type, "position", certificate_url, achievement_date, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: activities; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.activities (activity_id, student_id, faculty_id, activity_type, title, description, academic_year, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: administrative_tasks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.administrative_tasks (task_id, title, description, assigned_to_faculty_id, assigned_to_user_id, created_by_faculty_id, created_by_user_id, department_id, priority, status, due_date, completed_at, notes, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: admission_applications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.admission_applications (application_id, applicant_name, email, phone, date_of_birth, gender, program_id, academic_year, applied_at, status, merit_rank, category, qualifying_exam, qualifying_marks, qualifying_percent, documents_url, remarks, enrolled_student_id, processed_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: announcements; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.announcements (announcement_id, title, body, section_id, department_id, author_faculty_id, author_user_id, priority, is_active, expires_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: assignment_submissions; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.assignment_submissions (submission_id, assignment_id, student_id, submitted_at, file_url, marks, remarks) FROM stdin;
\.


--
-- Data for Name: assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.assignments (assignment_id, class_id, title, description, due_date, marks, attachment_url, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: attendance; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.attendance (attendance_id, student_id, class_id, attendance_date, status, remarks, created_at) FROM stdin;
\.


--
-- Data for Name: audit_logs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.audit_logs (audit_id, user_id, action, module, record_id, old_value, new_value, created_at, department_id, performed_by_employee_id) FROM stdin;
1	\N	ASSIGN_ROLE	faculty	FAC002	\N	{"roles": ["CULTURAL_COORDINATOR"]}	2026-11-06 06:25:36.602843+05:30	1	FAC001
2	\N	ASSIGN_ROLE	faculty	FAC001	\N	{"roles": ["PLACEMENT_COORDINATOR"]}	2026-11-06 06:26:21.607999+05:30	1	FAC001
\.


--
-- Data for Name: class_teacher_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.class_teacher_assignments (cta_id, faculty_id, section_id, academic_year, start_date, end_date, is_active, assigned_by, notes, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: classes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.classes (class_id, semester_id, section_id, subject_id, faculty_id, academic_year, class_teacher_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: coordinator_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.coordinator_assignments (coordinator_id, faculty_id, role_id, department_id, assigned_date, remarks, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: cr_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.cr_assignments (cr_id, student_id, section_id, academic_year, start_date, end_date, is_active, appointed_by, notes, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: departments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.departments (department_id, department_name, department_code, hod_faculty_id, is_active, created_at, updated_at) FROM stdin;
3	Computer Science and Engineering - Data Science	CSE-DS	\N	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
4	Computer Science and Engineering - Cyber Security	CSE-CY	\N	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
7	Civil Engineering	CIVIL	\N	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
8	Mechanical Engineering	MECHANICAL	\N	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
1	Computer Science and Engineering	CSE	1	t	2026-09-18 23:36:20.135677+05:30	2026-09-20 14:31:26.291788+05:30
2	Computer Science and Engineering - AI	CSE-AI	5	t	2026-09-18 23:36:20.135677+05:30	2026-09-20 14:31:26.323239+05:30
6	Electronics and Communication Engineering	ECE	6	t	2026-09-18 23:36:20.135677+05:30	2026-09-20 14:31:26.325375+05:30
5	Information Science and Engineering	ISE	7	t	2026-09-18 23:36:20.135677+05:30	2026-09-20 14:31:26.32874+05:30
\.


--
-- Data for Name: exam_results; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.exam_results (result_id, student_id, subject_id, semester_id, academic_year, exam_type, attempt_number, marks_obtained, max_marks, grade, result_status, published_at, entered_by, remarks, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: faculty; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.faculty (faculty_id, employee_id, name, email, phone, designation, qualification, specialization, experience_years, department_id, photo_url, username, password_hash, coordinator_roles, is_hod, status, created_at, updated_at) FROM stdin;
3	FAC003	Prof. Amit Patel	amit.patel@svce.edu	9876543212	Assistant Professor	M.Tech in Computer Science	Software Engineering, Web Technologies	8	1	\N	amit.patel	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	\N	f	ACTIVE	2026-09-20 14:31:26.274347+05:30	2026-09-20 14:31:26.274347+05:30
4	FAC004	Dr. Sunita Reddy	sunita.reddy@svce.edu	9876543213	Associate Professor	Ph.D in Information Technology	Cyber Security, Network Security	10	1	\N	sunita.reddy	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	placement_coordinator	f	ACTIVE	2026-09-20 14:31:26.277852+05:30	2026-09-20 14:31:26.277852+05:30
5	FAC005	Dr. Arvind Menon	arvind.menon@svce.edu	9876543214	Professor & HOD	Ph.D in Artificial Intelligence	Deep Learning, Neural Networks	14	2	\N	arvind.menon	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	\N	t	ACTIVE	2026-09-20 14:31:26.280228+05:30	2026-09-20 14:31:26.280228+05:30
6	FAC006	Dr. Lakshmi Iyer	lakshmi.iyer@svce.edu	9876543215	Professor & HOD	Ph.D in Electronics	VLSI Design, Embedded Systems	16	6	\N	lakshmi.iyer	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	timetable_coordinator	t	ACTIVE	2026-09-20 14:31:26.282268+05:30	2026-09-20 14:31:26.282268+05:30
7	FAC007	Dr. Venkat Rao	venkat.rao@svce.edu	9876543216	Professor & HOD	Ph.D in Information Science	Database Systems, Cloud Computing	13	5	\N	venkat.rao	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	\N	t	ACTIVE	2026-09-20 14:31:26.285813+05:30	2026-09-20 14:31:26.285813+05:30
8	FAC008	Prof. Meera Singh	meera.singh@svce.edu	9876543217	Assistant Professor	M.Tech in Computer Science	Mobile Computing, IoT	6	1	\N	meera.singh	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	cultural_coordinator	f	ACTIVE	2026-09-20 14:31:26.288251+05:30	2026-09-20 14:31:26.288251+05:30
2	FAC002	Dr. Priya Sharma	priya.sharma@svce.edu	9876543211	Associate Professor	Ph.D in Computer Science	Data Science, Big Data Analytics	12	1	\N	priya.sharma	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	exam_coordinator,CULTURAL_COORDINATOR	f	ACTIVE	2026-09-20 14:31:26.272364+05:30	2026-11-06 06:25:34.758521+05:30
1	FAC001	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	9876543210	Professor & HOD	Ph.D in Computer Science	Artificial Intelligence, Machine Learning	15	1	\N	rajesh.kumar	$2b$10$HyxNhM67DG61.lWDedkMU.egOW6AfgAEHRW9nSQ8kMQ3WnySiFDs.	timetable_coordinator,PLACEMENT_COORDINATOR	t	ACTIVE	2026-09-20 14:31:26.192808+05:30	2026-11-06 06:26:24.021799+05:30
\.


--
-- Data for Name: faculty_documents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.faculty_documents (document_id, employee_id, document_name, file_path, file_type, file_size, uploaded_at) FROM stdin;
\.


--
-- Data for Name: faculty_subjects; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.faculty_subjects (faculty_id, subject_id, assigned_at) FROM stdin;
\.


--
-- Data for Name: fee_payments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.fee_payments (payment_id, student_id, fee_structure_id, amount_paid, payment_date, payment_mode, transaction_ref, receipt_number, receipt_url, status, remarks, processed_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: fee_structures; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.fee_structures (fee_structure_id, academic_year, program_id, department_id, semester_id, fee_category, amount, due_date, description, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: ia_marks; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.ia_marks (ia_id, student_id, class_id, ia1, ia2, ia3, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: ia_submission_status; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.ia_submission_status (submission_id, class_id, ia_number, academic_year, status, submitted_by, submitted_at, approved_by, approved_at, remarks, submission_history, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: lab_bookings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.lab_bookings (booking_id, lab_id, booking_date, start_time, end_time, faculty_id, class_id, purpose, status, approved_by, approved_at, remarks, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: laboratories; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.laboratories (lab_id, lab_name, lab_code, department_id, capacity, location, equipment_notes, is_active, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: meeting_action_items; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.meeting_action_items (action_id, meeting_id, description, assigned_to_user_id, assignee_name, due_date, priority, status, completion_notes, completed_at, created_by_user_id, created_at, updated_by_user_id, updated_at) FROM stdin;
\.


--
-- Data for Name: meeting_approvals; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.meeting_approvals (approval_id, meeting_id, approver_user_id, approver_name, approval_status, approval_decision_at, rejection_reason, required_at) FROM stdin;
1	42	1	Admin	pending	\N	\N	2026-10-14 03:35:40.745537+05:30
2	43	1	Admin	approved	2026-10-14 03:39:23.303351+05:30	Live API verification	2026-10-14 03:39:22.862683+05:30
3	44	103	Dr. Rajesh Kumar	approved	2026-10-14 04:09:12.642757+05:30	\N	2026-10-14 03:47:20.600275+05:30
4	45	1	Admin	approved	2026-10-14 04:11:57.90159+05:30	\N	2026-10-14 03:51:55.664905+05:30
5	47	1	Admin	pending	\N	\N	2026-10-14 04:31:38.93681+05:30
6	48	103	Dr. Rajesh Kumar	pending	\N	\N	2026-10-14 04:32:49.367286+05:30
\.


--
-- Data for Name: meeting_documents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.meeting_documents (document_id, meeting_id, original_filename, stored_filename, file_path, file_size, mime_type, document_type, description, uploaded_by_user_id, uploaded_at) FROM stdin;
1	36	prompt engineering.pdf	1791802208558-prompt_engineering.pdf	meeting-documents/1791802208558-prompt_engineering.pdf	217477	application/pdf	attachment	Meeting attachment	1	2026-10-12 16:20:09.593551+05:30
\.


--
-- Data for Name: meeting_minutes; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.meeting_minutes (minutes_id, meeting_id, summary, decisions_made, key_discussions, recorded_by_user_id, recorded_at, last_updated_by_user_id, updated_at) FROM stdin;
\.


--
-- Data for Name: meeting_notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.meeting_notifications (notification_id, meeting_id, recipient_user_id, recipient_employee_id, notification_type, message, created_at, read_at) FROM stdin;
1	50	188	FAC002	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: Department Meeting, on 2026-10-16 at 15:00 for 120 minutes, at Conference Room B. Monthly department review meeting	2026-10-14 06:31:50.871153+05:30	\N
2	50	177	FAC003	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: Department Meeting, on 2026-10-16 at 15:00 for 120 minutes, at Conference Room B. Monthly department review meeting	2026-10-14 06:31:50.871153+05:30	\N
3	51	188	FAC002	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: Offline Team Meeting, on 2026-10-17 at 10:00 for 60 minutes, at Lab A101. Testing notification system	2026-10-14 06:35:19.201664+05:30	\N
4	51	177	FAC003	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: Offline Team Meeting, on 2026-10-17 at 10:00 for 60 minutes, at Lab A101. Testing notification system	2026-10-14 06:35:19.201664+05:30	\N
5	52	\N	FAC004	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: erp, on 2026-10-14 at 08:00 for 30 minutes, at l314.	2026-10-14 07:01:11.241924+05:30	\N
6	52	\N	FAC008	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: erp, on 2026-10-14 at 08:00 for 30 minutes, at l314.	2026-10-14 07:01:11.241924+05:30	\N
7	53	103	FAC001	offline_meeting_arranged	admin (Admin) has arranged an offline meeting: erp, on 2026-10-14 at 08:00 for 56 minutes, at 231.	2026-10-14 07:02:30.166856+05:30	\N
8	54	188	FAC002	offline_meeting_arranged	Dr. Priya Sharma (Faculty) has arranged an offline meeting: ss, on 2026-10-14 at 08:00 for 56 minutes, at 345.	2026-10-14 07:04:36.302817+05:30	\N
9	54	103	FAC001	offline_meeting_arranged	Dr. Priya Sharma (Faculty) has arranged an offline meeting: ss, on 2026-10-14 at 08:00 for 56 minutes, at 345.	2026-10-14 07:04:36.302817+05:30	\N
10	55	\N	FAC008	offline_meeting_arranged	Dr. Priya Sharma (Faculty) has arranged an offline meeting: erp, on 2026-10-14 at 08:00 for 45 minutes, at l314.	2026-10-14 07:24:25.849746+05:30	\N
11	56	103	FAC001	offline_meeting_arranged	Dr. Priya Sharma (Faculty) has arranged an offline meeting: erp, on 2026-10-14 at 08:00 for 34 minutes, at 234.	2026-10-14 07:28:02.714907+05:30	\N
12	56	188	FAC002	offline_meeting_arranged	Dr. Priya Sharma (Faculty) has arranged an offline meeting: erp, on 2026-10-14 at 08:00 for 34 minutes, at 234.	2026-10-14 07:28:02.714907+05:30	\N
13	56	\N	FAC008	offline_meeting_arranged	Dr. Priya Sharma (Faculty) has arranged an offline meeting: erp, on 2026-10-14 at 08:00 for 34 minutes, at 234.	2026-10-14 07:28:02.714907+05:30	\N
14	57	103	FAC001	offline_meeting_arranged	admin (Admin) has arranged an offline meeting: errrrr, on 2026-10-14 at 23:00 for 45 minutes, at l314.	2026-10-14 22:11:25.750307+05:30	\N
15	57	177	FAC003	offline_meeting_arranged	admin (Admin) has arranged an offline meeting: errrrr, on 2026-10-14 at 23:00 for 45 minutes, at l314.	2026-10-14 22:11:25.750307+05:30	\N
16	58	177	FAC003	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: errrrrrrrrrrr, on 2026-10-14 at 23:00, at 787.	2026-10-14 22:12:31.362236+05:30	\N
17	59	177	FAC003	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: sd, on 2026-10-14 at 23:00, at 232.	2026-10-14 22:13:23.465269+05:30	\N
18	60	103	FAC001	offline_meeting_arranged	Prof. Amit Patel (Faculty) has arranged an offline meeting: we, on 2026-10-14 at 23:00, at 343.	2026-10-14 22:14:26.221371+05:30	\N
19	61	188	FAC002	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: vhnnb, on 2026-11-05 at 07:00, at v.	2026-11-05 06:11:18.929203+05:30	\N
20	61	\N	FAC004	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: vhnnb, on 2026-11-05 at 07:00, at v.	2026-11-05 06:11:18.929203+05:30	\N
21	61	177	FAC003	offline_meeting_arranged	Dr. Rajesh Kumar (HOD) has arranged an offline meeting: vhnnb, on 2026-11-05 at 07:00, at v.	2026-11-05 06:11:18.929203+05:30	\N
\.


--
-- Data for Name: meeting_participants; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.meeting_participants (participant_id, meeting_id, participant_user_id, participant_name, participant_email, availability_status, availability_response_at, unavailable_reason, is_required, invited_at) FROM stdin;
1	6	\N	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 10:21:37.21948+05:30
2	6	\N	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-12 10:21:37.21948+05:30
3	7	\N	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-12 10:26:34.895225+05:30
4	7	\N	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-12 10:26:34.895225+05:30
5	7	\N	Dr. Sunita Reddy	sunita.reddy@svce.edu	pending	\N	\N	t	2026-10-12 10:26:34.895225+05:30
6	21	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 12:42:54.929559+05:30
7	22	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 12:42:58.469671+05:30
8	23	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 12:43:00.001496+05:30
9	24	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 12:44:08.999426+05:30
10	24	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-12 12:44:08.999426+05:30
11	25	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 12:44:11.362097+05:30
12	25	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-12 12:44:11.362097+05:30
13	26	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 12:45:29.950489+05:30
14	26	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-12 12:45:29.950489+05:30
15	27	\N	Dr. Sunita Reddy	sunita.reddy@svce.edu	pending	\N	\N	t	2026-10-12 13:14:18.252745+05:30
16	28	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-12 13:15:16.204028+05:30
17	29	\N	Dr. Venkat Rao	venkat.rao@svce.edu	pending	\N	\N	t	2026-10-12 13:23:25.947693+05:30
18	30	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 13:30:07.101541+05:30
19	30	\N	Dr. Venkat Rao	venkat.rao@svce.edu	pending	\N	\N	t	2026-10-12 13:30:07.101541+05:30
20	30	\N	Dr. Lakshmi Iyer	lakshmi.iyer@svce.edu	pending	\N	\N	t	2026-10-12 13:30:07.101541+05:30
21	31	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 13:49:47.202314+05:30
22	31	\N	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-12 13:49:47.202314+05:30
23	32	\N	Dr. Lakshmi Iyer	lakshmi.iyer@svce.edu	pending	\N	\N	t	2026-10-12 13:58:52.407087+05:30
24	32	\N	Dr. Arvind Menon	arvind.menon@svce.edu	pending	\N	\N	t	2026-10-12 13:58:52.407087+05:30
25	32	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 13:58:52.407087+05:30
26	32	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-12 13:58:52.407087+05:30
27	32	\N	Dr. Sunita Reddy	sunita.reddy@svce.edu	pending	\N	\N	t	2026-10-12 13:58:52.407087+05:30
28	33	\N	Dr. Lakshmi Iyer	lakshmi.iyer@svce.edu	pending	\N	\N	t	2026-10-12 14:00:51.525251+05:30
29	33	\N	Dr. Arvind Menon	arvind.menon@svce.edu	pending	\N	\N	t	2026-10-12 14:00:51.525251+05:30
30	33	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-12 14:00:51.525251+05:30
31	33	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 14:00:51.525251+05:30
35	35	\N	Dr. Arvind Menon	arvind.menon@svce.edu	pending	\N	\N	t	2026-10-12 14:34:00.526501+05:30
36	35	\N	Dr. Venkat Rao	venkat.rao@svce.edu	pending	\N	\N	t	2026-10-12 14:34:00.526501+05:30
37	35	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-12 14:34:00.526501+05:30
38	35	\N	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-12 14:34:00.526501+05:30
39	36	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 15:06:19.816924+05:30
40	36	\N	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-12 15:06:19.816924+05:30
41	37	\N	Dr. Arvind Menon	arvind.menon@svce.edu	pending	\N	\N	t	2026-10-12 15:19:55.5181+05:30
42	37	\N	Dr. Sunita Reddy	sunita.reddy@svce.edu	pending	\N	\N	t	2026-10-12 15:19:55.5181+05:30
43	37	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 15:19:55.5181+05:30
44	38	\N	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-12 15:22:20.677985+05:30
45	38	\N	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-12 15:22:20.677985+05:30
46	39	\N	Dr. Arvind Menon	arvind.menon@svce.edu	pending	\N	\N	t	2026-10-12 15:27:31.522594+05:30
47	40	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-12 17:00:34.679917+05:30
48	41	\N	Dr. Lakshmi Iyer	lakshmi.iyer@svce.edu	pending	\N	\N	t	2026-10-13 22:42:01.24245+05:30
50	42	\N	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 03:35:41.160391+05:30
51	43	\N	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 03:39:22.862683+05:30
52	44	\N	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-14 03:47:20.600275+05:30
56	45	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 04:10:48.109471+05:30
57	46	\N	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-14 04:23:34.19356+05:30
58	47	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-14 04:31:38.93681+05:30
59	48	188	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-14 04:32:49.367286+05:30
60	48	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 04:32:49.367286+05:30
61	50	188	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-14 06:31:50.871153+05:30
62	50	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 06:31:50.871153+05:30
63	51	188	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-14 06:35:19.201664+05:30
64	51	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 06:35:19.201664+05:30
65	52	\N	Dr. Sunita Reddy	sunita.reddy@svce.edu	pending	\N	\N	t	2026-10-14 07:01:11.241924+05:30
66	52	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-14 07:01:11.241924+05:30
67	53	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-14 07:02:30.166856+05:30
68	54	188	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-14 07:04:36.302817+05:30
69	54	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-14 07:04:36.302817+05:30
70	55	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-14 07:24:25.849746+05:30
71	56	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-14 07:28:02.714907+05:30
72	56	188	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-10-14 07:28:02.714907+05:30
73	56	\N	Prof. Meera Singh	meera.singh@svce.edu	pending	\N	\N	t	2026-10-14 07:28:02.714907+05:30
74	57	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-14 22:11:25.750307+05:30
75	57	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 22:11:25.750307+05:30
76	58	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 22:12:31.362236+05:30
77	59	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-10-14 22:13:23.465269+05:30
78	60	103	Dr. Rajesh Kumar	rajesh.kumar@svce.edu	pending	\N	\N	t	2026-10-14 22:14:26.221371+05:30
79	61	188	Dr. Priya Sharma	priya.sharma@svce.edu	pending	\N	\N	t	2026-11-05 06:11:18.929203+05:30
80	61	\N	Dr. Sunita Reddy	sunita.reddy@svce.edu	pending	\N	\N	t	2026-11-05 06:11:18.929203+05:30
81	61	177	Prof. Amit Patel	amit.patel@svce.edu	pending	\N	\N	t	2026-11-05 06:11:18.929203+05:30
\.


--
-- Data for Name: meetings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.meetings (meeting_id, title, agenda, requester_user_id, department_id, meeting_date, start_time, duration_minutes, status, deleted_at, meeting_url, meeting_provider, availability_deadline, approval_deadline, confirmed_at, created_at, updated_at, original_meeting_id, reschedule_reason, meeting_type, location) FROM stdin;
3	erp	\N	1	1	2026-10-12	08:55:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791774935860-ufxk2c920	jitsi	\N	\N	\N	2026-10-12 08:45:35.848685+05:30	2026-10-12 08:45:35.848685+05:30	\N	\N	online	\N
4	erp	updates	1	1	2026-10-12	10:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791778569360-4x98h1glj	jitsi	\N	\N	\N	2026-10-12 09:46:09.24066+05:30	2026-10-12 09:46:09.24066+05:30	\N	\N	online	\N
5	erp	updates	1	1	2026-10-12	10:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791778602941-sr1jxt40y	jitsi	\N	\N	\N	2026-10-12 09:46:42.931199+05:30	2026-10-12 09:46:42.931199+05:30	\N	\N	online	\N
7	HOD Weekly Review	Weekly department review meeting	103	1	2026-10-16	09:30:00	120	pending_availability	\N	https://meet.jit.si/svce-meeting-1791780994899-6il6ccnqk	jitsi	\N	\N	\N	2026-10-12 10:26:34.895225+05:30	2026-10-12 10:26:34.895225+05:30	\N	\N	online	\N
8	erp	\N	1	1	2026-10-12	11:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791781525256-0zet0moj8	jitsi	\N	\N	\N	2026-10-12 10:35:25.24587+05:30	2026-10-12 10:35:25.24587+05:30	\N	\N	online	\N
9	erp	\N	1	1	2026-10-12	11:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791781526474-tvhio09sh	jitsi	\N	\N	\N	2026-10-12 10:35:26.474119+05:30	2026-10-12 10:35:26.474119+05:30	\N	\N	online	\N
10	erp	\N	1	1	2026-10-12	11:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791781528113-bs1ty4wvv	jitsi	\N	\N	\N	2026-10-12 10:35:28.112756+05:30	2026-10-12 10:35:28.112756+05:30	\N	\N	online	\N
11	erp	\N	1	1	2026-10-12	11:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791781570505-7efw7dq0e	jitsi	\N	\N	\N	2026-10-12 10:36:10.492693+05:30	2026-10-12 10:36:10.492693+05:30	\N	\N	online	\N
12	erp	\N	1	1	2026-10-12	11:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791782734602-0mu829zai	jitsi	\N	\N	\N	2026-10-12 10:55:34.594709+05:30	2026-10-12 10:55:34.594709+05:30	\N	\N	online	\N
13	erp	\N	1	1	2026-10-12	11:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791782735660-9h5hynntv	jitsi	\N	\N	\N	2026-10-12 10:55:35.661038+05:30	2026-10-12 10:55:35.661038+05:30	\N	\N	online	\N
14	erp	\N	1	1	2026-10-12	11:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791782736762-n8mehp55z	jitsi	\N	\N	\N	2026-10-12 10:55:36.761871+05:30	2026-10-12 10:55:36.761871+05:30	\N	\N	online	\N
15	erp	\N	1	1	2026-10-12	12:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791783507931-quwct9f7k	jitsi	\N	\N	\N	2026-10-12 11:08:27.921994+05:30	2026-10-12 11:08:27.921994+05:30	\N	\N	online	\N
16	erp	\N	1	1	2026-10-12	12:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791783512859-22r6hktkh	jitsi	\N	\N	\N	2026-10-12 11:08:32.858341+05:30	2026-10-12 11:08:32.858341+05:30	\N	\N	online	\N
17	erp	\N	1	1	2026-10-12	12:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791783692714-1on0zh1qx	jitsi	\N	\N	\N	2026-10-12 11:11:32.702227+05:30	2026-10-12 11:11:32.702227+05:30	\N	\N	online	\N
18	erp	\N	1	1	2026-10-12	12:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791783697437-wr4oyckfz	jitsi	\N	\N	\N	2026-10-12 11:11:37.437569+05:30	2026-10-12 11:11:37.437569+05:30	\N	\N	online	\N
19	erp	\N	1	1	2026-10-12	12:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791783698683-0nstdchm3	jitsi	\N	\N	\N	2026-10-12 11:11:38.68337+05:30	2026-10-12 11:11:38.68337+05:30	\N	\N	online	\N
20	erp	\N	1	1	2026-10-12	12:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791783833001-6b0psi9gz	jitsi	\N	\N	\N	2026-10-12 11:13:52.999159+05:30	2026-10-12 11:13:52.999159+05:30	\N	\N	online	\N
21	erp	\N	1	1	2026-10-12	13:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791789174931-o7gab4fli	jitsi	\N	\N	\N	2026-10-12 12:42:54.929559+05:30	2026-10-12 12:42:54.929559+05:30	\N	\N	online	\N
22	erp	\N	1	1	2026-10-12	13:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791789178470-48l9kbt9l	jitsi	\N	\N	\N	2026-10-12 12:42:58.469671+05:30	2026-10-12 12:42:58.469671+05:30	\N	\N	online	\N
23	erp	\N	1	1	2026-10-12	13:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791789180002-vye98a1qr	jitsi	\N	\N	\N	2026-10-12 12:43:00.001496+05:30	2026-10-12 12:43:00.001496+05:30	\N	\N	online	\N
24	erp	updates	1	1	2026-10-12	13:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791789249002-jx8pp8npq	jitsi	\N	\N	\N	2026-10-12 12:44:08.999426+05:30	2026-10-12 12:44:08.999426+05:30	\N	\N	online	\N
25	erp	updates	1	1	2026-10-12	13:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791789251366-zzrrkupzq	jitsi	\N	\N	\N	2026-10-12 12:44:11.362097+05:30	2026-10-12 12:44:11.362097+05:30	\N	\N	online	\N
26	erp	updates	1	1	2026-10-12	13:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791789329960-3jybilngj	jitsi	\N	\N	\N	2026-10-12 12:45:29.950489+05:30	2026-10-12 12:45:29.950489+05:30	\N	\N	online	\N
27	erp	\N	1	1	2026-10-12	14:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791791058254-uhvwyn1ny	jitsi	\N	\N	\N	2026-10-12 13:14:18.252745+05:30	2026-10-12 13:14:18.252745+05:30	\N	\N	online	\N
28	erp	\N	1	1	2026-10-12	14:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791791116204-e0ownzpe5	jitsi	\N	\N	\N	2026-10-12 13:15:16.204028+05:30	2026-10-12 13:15:16.204028+05:30	\N	\N	online	\N
29	erp	\N	1	1	2026-10-12	00:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791791605955-0o26x4mlr	jitsi	\N	\N	\N	2026-10-12 13:23:25.947693+05:30	2026-10-12 13:23:25.947693+05:30	\N	\N	online	\N
30	erp	\N	1	1	2026-10-12	14:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791792007104-904h7nm01	jitsi	\N	\N	\N	2026-10-12 13:30:07.101541+05:30	2026-10-12 13:30:07.101541+05:30	\N	\N	online	\N
32	erp	\N	1	1	2026-10-12	14:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791793732408-oyli08tut	jitsi	\N	\N	\N	2026-10-12 13:58:52.407087+05:30	2026-10-12 13:58:52.407087+05:30	\N	\N	online	\N
35	erp	\N	1	1	2026-10-12	15:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791795840535-9ny6hit3j	jitsi	\N	\N	\N	2026-10-12 14:34:00.526501+05:30	2026-10-12 14:34:00.526501+05:30	\N	\N	online	\N
37	erp	\N	1	1	2026-10-12	01:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791798595519-6j1xrb2hl	jitsi	\N	\N	\N	2026-10-12 15:19:55.5181+05:30	2026-10-12 15:19:55.5181+05:30	\N	\N	online	\N
6	Test Meeting	Testing meeting creation	1	1	2026-10-13	10:00:00	60	completed	\N	https://meet.jit.si/svce-meeting-1791780697222-7iu1pxqt7	jitsi	\N	\N	\N	2026-10-12 10:21:37.21948+05:30	2026-10-12 15:20:34.112004+05:30	\N	\N	online	\N
34	Admin Portal Fix Test	Testing all the implemented fixes	1	1	2026-10-14	14:00:00	90	completed	\N	https://meet.jit.si/svce-meeting-1791795107438-cp5l3qgya	jitsi	\N	\N	\N	2026-10-12 14:21:47.279181+05:30	2026-10-12 15:21:41.564402+05:30	\N	\N	online	\N
38	erpppp	\N	1	1	2026-10-12	16:00:00	60	completed	\N	https://meet.jit.si/svce-meeting-1791798740678-opskof2tc	jitsi	\N	\N	\N	2026-10-12 15:22:20.677985+05:30	2026-10-12 15:23:34.051022+05:30	\N	\N	online	\N
33	erp	\N	1	1	2026-10-12	14:00:00	60	completed	\N	https://meet.jit.si/svce-meeting-1791793851526-qqfes6lq6	jitsi	\N	\N	\N	2026-10-12 14:00:51.525251+05:30	2026-10-12 15:27:04.311236+05:30	\N	\N	online	\N
39	errrr	\N	1	1	2026-10-12	16:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791799051526-kl6t166ri	jitsi	\N	\N	\N	2026-10-12 15:27:31.522594+05:30	2026-10-12 15:27:31.522594+05:30	\N	\N	online	\N
31	Test Meeting Admin Portal	Testing the fixed meeting creation	1	1	2026-10-15	10:30:00	60	completed	\N	https://meet.jit.si/svce-meeting-1791793187204-mc7j7wtze	jitsi	\N	\N	\N	2026-10-12 13:49:47.202314+05:30	2026-10-12 15:28:07.341665+05:30	\N	\N	online	\N
36	API Fix Verification Test	Testing the fixed API response handling	1	1	2026-10-17	15:00:00	60	completed	\N	https://meet.jit.si/svce-meeting-1791797779827-pdx94kvn0	jitsi	\N	\N	\N	2026-10-12 15:06:19.816924+05:30	2026-10-12 16:17:27.306633+05:30	\N	\N	online	\N
40	err	\N	1	1	2026-10-20	17:25:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791804634682-sria9c1wx	jitsi	\N	\N	\N	2026-10-12 17:00:34.679917+05:30	2026-10-12 17:00:34.679917+05:30	\N	\N	online	\N
41	erp	\N	1	1	2026-10-14	17:25:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791911521244-apeb9jadl	jitsi	\N	\N	\N	2026-10-13 22:42:01.24245+05:30	2026-10-13 22:42:01.24245+05:30	\N	\N	online	\N
42	Workflow verification edited 1791929140729	Edited through live API workflow verification	103	1	2026-10-20	11:00:00	50	pending_availability	\N	https://meet.jit.si/svce-meeting-1791929140747-1dp4c6ba0	jitsi	\N	\N	\N	2026-10-14 03:35:40.745537+05:30	2026-10-14 03:35:41.160391+05:30	\N	\N	online	\N
43	Approval verification 1791929362843	HOD approval endpoint verification	103	1	2026-10-21	12:15:00	30	confirmed	\N	https://meet.jit.si/svce-meeting-1791929362863-53y7e11td	jitsi	\N	\N	\N	2026-10-14 03:39:22.862683+05:30	2026-10-14 03:39:23.303351+05:30	\N	\N	online	\N
44	Faculty browser verification meeting	\N	177	1	2026-10-22	14:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791929840604-xrua95fm9	jitsi	\N	\N	\N	2026-10-14 03:47:20.600275+05:30	2026-10-14 04:09:12.642757+05:30	\N	\N	online	\N
45	HOD browser workflow edited	\N	103	1	2026-10-22	04:00:00	60	in_progress	\N	https://meet.jit.si/svce-meeting-1791930115667-hzjqznbzv	jitsi	\N	\N	\N	2026-10-14 03:51:55.664905+05:30	2026-10-14 04:12:14.735288+05:30	\N	\N	online	\N
46	Admin browser workflow verification	\N	1	1	2026-10-23	05:00:00	60	confirmed	\N	https://meet.jit.si/svce-meeting-1791932014203-nfsl2rx66	jitsi	\N	\N	\N	2026-10-14 04:23:34.19356+05:30	2026-10-14 04:23:34.19356+05:30	\N	\N	online	\N
47	erp	\N	103	1	2026-10-14	17:25:00	60	pending_availability	\N	https://meet.jit.si/svce-meeting-1791932498940-andjqzdbo	jitsi	\N	\N	\N	2026-10-14 04:31:38.93681+05:30	2026-10-14 04:31:38.93681+05:30	\N	\N	online	\N
48	erp	\N	188	1	2026-10-13	09:00:00	60	pending_availability	\N	https://meet.jit.si/svce-meeting-1791932569368-xft6ufbk0	jitsi	\N	\N	\N	2026-10-14 04:32:49.367286+05:30	2026-10-14 04:32:49.367286+05:30	\N	\N	online	\N
49	Test Offline Meeting	Testing offline meeting creation	103	1	2026-10-15	14:30:00	90	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 06:15:54.010933+05:30	2026-10-14 06:15:54.010933+05:30	\N	\N	offline	Conference Room A
50	Department Meeting	Monthly department review meeting	103	1	2026-10-16	15:00:00	120	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 06:31:50.871153+05:30	2026-10-14 06:31:50.871153+05:30	\N	\N	offline	Conference Room B
51	Offline Team Meeting	Testing notification system	103	1	2026-10-17	10:00:00	60	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 06:35:19.201664+05:30	2026-10-14 06:35:19.201664+05:30	\N	\N	offline	Lab A101
52	erp	\N	103	1	2026-10-14	08:00:00	30	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 07:01:11.241924+05:30	2026-10-14 07:01:11.241924+05:30	\N	\N	offline	l314
53	erp	\N	1	1	2026-10-14	08:00:00	56	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 07:02:30.166856+05:30	2026-10-14 07:02:30.166856+05:30	\N	\N	offline	231
54	ss	\N	188	1	2026-10-14	08:00:00	56	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 07:04:36.302817+05:30	2026-10-14 07:04:36.302817+05:30	\N	\N	offline	345
55	erp	\N	188	1	2026-10-14	08:00:00	45	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 07:24:25.849746+05:30	2026-10-14 07:24:25.849746+05:30	\N	\N	offline	l314
56	erp	\N	188	1	2026-10-14	08:00:00	34	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 07:28:02.714907+05:30	2026-10-14 07:28:02.714907+05:30	\N	\N	offline	234
57	errrrr	\N	1	1	2026-10-14	23:00:00	45	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 22:11:25.750307+05:30	2026-10-14 22:11:25.750307+05:30	\N	\N	offline	l314
58	errrrrrrrrrrr	\N	103	1	2026-10-14	23:00:00	\N	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 22:12:31.362236+05:30	2026-10-14 22:12:31.362236+05:30	\N	\N	offline	787
59	sd	\N	103	1	2026-10-14	23:00:00	\N	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 22:13:23.465269+05:30	2026-10-14 22:13:23.465269+05:30	\N	\N	offline	232
60	we	\N	177	1	2026-10-14	23:00:00	\N	confirmed	\N	\N	jitsi	\N	\N	\N	2026-10-14 22:14:26.221371+05:30	2026-10-14 22:14:26.221371+05:30	\N	\N	offline	343
61	vhnnb	\N	103	1	2026-11-05	07:00:00	\N	confirmed	\N	\N	jitsi	\N	\N	\N	2026-11-05 06:11:18.929203+05:30	2026-11-05 06:11:18.929203+05:30	\N	\N	offline	v
\.


--
-- Data for Name: mentor_activities; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.mentor_activities (mentor_activity_id, faculty_id, student_id, activity_type, description, recorded_date, requires_followup, followup_date, followup_done, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: mentor_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.mentor_assignments (mentor_assignment_id, faculty_id, student_id, academic_year, start_date, end_date, is_active, assigned_by, notes, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: mentor_meetings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.mentor_meetings (mentor_meeting_id, faculty_id, student_id, meeting_date, meeting_time, duration_minutes, mode, status, discussion_summary, action_points, next_meeting_date, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: non_teaching_staff; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.non_teaching_staff (staff_id, employee_id, name, email, phone, gender, designation, staff_dept_id, qualification, joining_date, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notifications (notification_id, user_id, title, message, read_status, created_at) FROM stdin;
\.


--
-- Data for Name: parents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.parents (parent_id, name, email, phone, password_hash, user_id, status, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: placement_drives; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.placement_drives (drive_id, company_name, company_sector, visit_date, registration_deadline, department_id, academic_year, job_role, package_lpa, package_stipend, drive_type, eligibility_cgpa, eligibility_notes, coordinator_id, status, venue, jd_url, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: placements; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.placements (placement_id, student_id, drive_id, company_name, job_role, package_lpa, offer_date, joining_date, placement_type, status, academic_year, offer_letter_url, is_primary, remarks, recorded_by, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: programs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.programs (program_id, program_name, program_code, department_id, is_active, created_at, updated_at) FROM stdin;
1	Bachelor of Engineering	BE	1	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
2	Master of Computer Applications	MCA	1	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
3	Master of Business Administration	MBA	1	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
4	Master of Technology	MTECH	1	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
\.


--
-- Data for Name: refresh_tokens; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.refresh_tokens (token_id, user_id, token_hash, expires_at, revoked, created_at) FROM stdin;
\.


--
-- Data for Name: request_approvals; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.request_approvals (approval_id, request_id, approval_level, approver_faculty_id, approver_user_id, status, remarks, decided_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: request_types; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.request_types (request_type_id, type_name, applies_to, description, is_active, created_at) FROM stdin;
1	Leave	both	Leave of absence request	t	2026-12-20 21:54:36.82397+05:30
2	Bonafide	student	Bonafide certificate request	t	2026-12-20 21:54:36.82397+05:30
3	NOC	both	No Objection Certificate	t	2026-12-20 21:54:36.82397+05:30
4	Fee Waiver	student	Fee reduction or waiver request	t	2026-12-20 21:54:36.82397+05:30
5	Transfer	student	Inter-section or inter-department transfer	t	2026-12-20 21:54:36.82397+05:30
6	Scholarship	student	Scholarship application	t	2026-12-20 21:54:36.82397+05:30
7	Resource Request	faculty	Lab equipment or resource request	t	2026-12-20 21:54:36.82397+05:30
8	Duty Leave	faculty	Official duty leave for events/conferences	t	2026-12-20 21:54:36.82397+05:30
9	Other	both	General administrative request	t	2026-12-20 21:54:36.82397+05:30
\.


--
-- Data for Name: requests; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.requests (request_id, request_type_id, requester_student_id, requester_faculty_id, subject, description, supporting_document_url, from_date, to_date, status, final_decision_at, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.roles (role_id, role_name, description, created_at, updated_at) FROM stdin;
1	super_admin	Full system access — college registrar	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
2	admin	Admin ERP access — student registry management	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
3	hod	Head of Department — HOD portal full access	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
4	faculty	Faculty member — Faculty ERP access	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
5	timetable_coordinator	Manages department timetable	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
6	exam_coordinator	Manages examinations and marks	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
7	cultural_coordinator	Manages cultural events and activities	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
8	placement_coordinator	Manages placement activities	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
690	student	Student portal access — own academic records	2026-12-20 21:54:33.644607+05:30	2026-12-20 21:54:33.644607+05:30
691	cr	Class Representative — class-level coordination	2026-12-20 21:54:33.644607+05:30	2026-12-20 21:54:33.644607+05:30
692	parent	Parent / guardian portal — linked child records	2026-12-20 21:54:33.644607+05:30	2026-12-20 21:54:33.644607+05:30
693	mentor	Faculty mentor — assigned mentee management	2026-12-20 21:54:33.644607+05:30	2026-12-20 21:54:33.644607+05:30
694	dean	Dean of a school/faculty — academic quality oversight	2026-12-20 21:54:33.644607+05:30	2026-12-20 21:54:33.644607+05:30
695	principal	Principal — institution-wide academic and administrative oversight	2026-12-20 21:54:33.644607+05:30	2026-12-20 21:54:33.644607+05:30
696	md	Managing Director — management-level institutional visibility	2026-12-20 21:54:33.644607+05:30	2026-12-20 21:54:33.644607+05:30
\.


--
-- Data for Name: schedules; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.schedules (schedule_id, user_id, user_role, title, description, date, start_time, status, created_at, updated_at) FROM stdin;
1	1	admin	erp	meeting	2026-10-11	15:00:00	pending	2026-10-11 14:49:10.270789+05:30	2026-10-11 14:49:10.270789+05:30
\.


--
-- Data for Name: sections; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.sections (section_id, section_name, semester_id, department_id, created_at, updated_at) FROM stdin;
1	A	1	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
2	A	2	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
3	A	3	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
4	A	4	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
5	A	5	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
6	A	6	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
7	A	7	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
8	A	8	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
9	B	1	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
10	B	2	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
11	B	3	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
12	B	4	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
13	B	5	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
14	B	6	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
15	B	7	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
16	B	8	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
17	C	1	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
18	C	2	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
19	C	3	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
20	C	4	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
21	C	5	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
22	C	6	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
23	C	7	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
24	C	8	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
25	D	1	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
26	D	2	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
27	D	3	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
28	D	4	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
29	D	5	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
30	D	6	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
31	D	7	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
32	D	8	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
\.


--
-- Data for Name: semesters; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.semesters (semester_id, semester_number, created_at, updated_at) FROM stdin;
1	1	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
2	2	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
3	3	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
4	4	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
5	5	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
6	6	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
7	7	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
8	8	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
\.


--
-- Data for Name: settings; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.settings (setting_id, user_id, theme, language, notification_enabled, created_at, updated_at) FROM stdin;
1	1	light	en	t	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
\.


--
-- Data for Name: staff_departments; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.staff_departments (staff_dept_id, name, is_active, sort_order, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: student_parents; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.student_parents (sp_id, student_id, parent_id, relationship, is_primary, created_at) FROM stdin;
\.


--
-- Data for Name: student_risk_records; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.student_risk_records (risk_id, student_id, risk_category, risk_level, reason, identified_by, identified_date, review_status, resolution_notes, resolved_date, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: student_transfers; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.student_transfers (transfer_id, student_id, old_program_id, old_department_id, old_semester_id, old_section_id, new_program_id, new_department_id, new_semester_id, new_section_id, reason, document_url, transfer_date, created_at) FROM stdin;
\.


--
-- Data for Name: students; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.students (library_id, usn, name, email, phone, gender, program_id, department_id, semester_id, section_id, academic_year, status, created_at, updated_at, is_cr) FROM stdin;
555555555555	555555555	as	\N	1234556677	Female	1	7	1	1	555	Enrolled	2026-09-19 00:05:37.60955+05:30	2026-09-19 00:05:37.60955+05:30	f
245	14241	er	\N	3784475483	Female	1	1	1	9	26-27	Enrolled	2026-09-19 14:56:36.79592+05:30	2026-09-19 14:56:36.79592+05:30	f
2341	1231	weee	\N	1243446754	Female	1	1	1	9	26-27	Enrolled	2026-09-19 14:58:39.887256+05:30	2026-09-19 14:58:39.887256+05:30	f
2344	214435	subhi	\N	1234567898	Female	1	2	1	17	25-26	Enrolled	2026-09-19 15:01:32.895475+05:30	2026-09-19 15:01:32.895475+05:30	f
213434	43122343	subhi	\N	9187719234	Female	1	1	1	1	2024-2025	Enrolled	2026-09-19 15:03:25.825459+05:30	2026-09-19 15:03:25.825459+05:30	f
56676	5467986	hhh	\N	6875755658	Female	3	2	1	1	26	Enrolled	2026-09-19 15:04:14.572248+05:30	2026-09-19 15:04:14.572248+05:30	f
\.


--
-- Data for Name: subjects; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.subjects (subject_id, subject_code, subject_name, credits, program_id, semester_id, department_id, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: timetable; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.timetable (timetable_id, class_id, day_of_week, period, room_number, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: user_roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.user_roles (user_role_id, user_id, role_id, scope_department_id, scope_section_id, scope_academic_year, is_active, assigned_by, assigned_at, deactivated_at, notes, created_at, updated_at) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.users (user_id, username, email, password_hash, role_id, faculty_id, student_id, status, last_login, created_at, updated_at) FROM stdin;
1	admin	admin@svce.edu	$2b$10$sTEWPHN82n8UpjoMfg4XfOy6GMOdNOBOmfdb1SoNpuKz4/E58kemO	2	\N	\N	active	\N	2026-09-18 23:36:20.135677+05:30	2026-09-18 23:36:20.135677+05:30
103	rajesh.kumar	rajesh.kumar@svce.edu	faculty_placeholder	4	1	\N	active	\N	2026-10-12 10:26:34.895225+05:30	2026-10-12 10:26:34.895225+05:30
177	amit.patel	amit.patel@svce.edu	faculty_placeholder	4	3	\N	active	\N	2026-10-14 03:47:20.600275+05:30	2026-10-14 03:47:20.600275+05:30
188	priya.sharma	priya.sharma@svce.edu	faculty_placeholder	4	2	\N	active	\N	2026-10-14 04:32:49.367286+05:30	2026-10-14 04:32:49.367286+05:30
\.


--
-- Name: academic_settings_setting_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.academic_settings_setting_id_seq', 115, true);


--
-- Name: achievements_achievement_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.achievements_achievement_id_seq', 1, false);


--
-- Name: activities_activity_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.activities_activity_id_seq', 1, false);


--
-- Name: administrative_tasks_task_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.administrative_tasks_task_id_seq', 1, false);


--
-- Name: admission_applications_application_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.admission_applications_application_id_seq', 1, false);


--
-- Name: announcements_announcement_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.announcements_announcement_id_seq', 1, false);


--
-- Name: assignment_submissions_submission_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.assignment_submissions_submission_id_seq', 1, false);


--
-- Name: assignments_assignment_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.assignments_assignment_id_seq', 1, false);


--
-- Name: attendance_attendance_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.attendance_attendance_id_seq', 1, false);


--
-- Name: audit_logs_audit_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.audit_logs_audit_id_seq', 2, true);


--
-- Name: class_teacher_assignments_cta_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.class_teacher_assignments_cta_id_seq', 1, false);


--
-- Name: classes_class_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.classes_class_id_seq', 1, false);


--
-- Name: coordinator_assignments_coordinator_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.coordinator_assignments_coordinator_id_seq', 1, false);


--
-- Name: cr_assignments_cr_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.cr_assignments_cr_id_seq', 1, false);


--
-- Name: departments_department_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.departments_department_id_seq', 689, true);


--
-- Name: exam_results_result_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.exam_results_result_id_seq', 1, false);


--
-- Name: faculty_documents_document_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.faculty_documents_document_id_seq', 1, false);


--
-- Name: faculty_faculty_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.faculty_faculty_id_seq', 8, true);


--
-- Name: fee_payments_payment_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.fee_payments_payment_id_seq', 1, false);


--
-- Name: fee_structures_fee_structure_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.fee_structures_fee_structure_id_seq', 1, false);


--
-- Name: ia_marks_ia_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.ia_marks_ia_id_seq', 1, false);


--
-- Name: ia_submission_status_submission_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.ia_submission_status_submission_id_seq', 1, false);


--
-- Name: lab_bookings_booking_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.lab_bookings_booking_id_seq', 1, false);


--
-- Name: laboratories_lab_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.laboratories_lab_id_seq', 1, false);


--
-- Name: meeting_action_items_action_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.meeting_action_items_action_id_seq', 1, false);


--
-- Name: meeting_approvals_approval_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.meeting_approvals_approval_id_seq', 6, true);


--
-- Name: meeting_documents_document_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.meeting_documents_document_id_seq', 1, true);


--
-- Name: meeting_minutes_minutes_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.meeting_minutes_minutes_id_seq', 1, false);


--
-- Name: meeting_notifications_notification_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.meeting_notifications_notification_id_seq', 21, true);


--
-- Name: meeting_participants_participant_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.meeting_participants_participant_id_seq', 81, true);


--
-- Name: meetings_meeting_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.meetings_meeting_id_seq', 61, true);


--
-- Name: mentor_activities_mentor_activity_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.mentor_activities_mentor_activity_id_seq', 1, false);


--
-- Name: mentor_assignments_mentor_assignment_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.mentor_assignments_mentor_assignment_id_seq', 1, false);


--
-- Name: mentor_meetings_mentor_meeting_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.mentor_meetings_mentor_meeting_id_seq', 1, false);


--
-- Name: non_teaching_staff_staff_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.non_teaching_staff_staff_id_seq', 1, false);


--
-- Name: notifications_notification_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.notifications_notification_id_seq', 1, false);


--
-- Name: parents_parent_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.parents_parent_id_seq', 1, false);


--
-- Name: placement_drives_drive_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.placement_drives_drive_id_seq', 1, false);


--
-- Name: placements_placement_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.placements_placement_id_seq', 1, false);


--
-- Name: programs_program_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.programs_program_id_seq', 361, true);


--
-- Name: refresh_tokens_token_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.refresh_tokens_token_id_seq', 1, false);


--
-- Name: request_approvals_approval_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.request_approvals_approval_id_seq', 1, false);


--
-- Name: request_types_request_type_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.request_types_request_type_id_seq', 27, true);


--
-- Name: requests_request_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.requests_request_id_seq', 1, false);


--
-- Name: roles_role_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.roles_role_id_seq', 696, true);


--
-- Name: schedules_schedule_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.schedules_schedule_id_seq', 1, true);


--
-- Name: sections_section_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.sections_section_id_seq', 2657, true);


--
-- Name: semesters_semester_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.semesters_semester_id_seq', 689, true);


--
-- Name: settings_setting_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.settings_setting_id_seq', 197, true);


--
-- Name: staff_departments_staff_dept_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.staff_departments_staff_dept_id_seq', 1, false);


--
-- Name: student_parents_sp_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.student_parents_sp_id_seq', 1, false);


--
-- Name: student_risk_records_risk_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.student_risk_records_risk_id_seq', 1, false);


--
-- Name: student_transfers_transfer_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.student_transfers_transfer_id_seq', 1, false);


--
-- Name: subjects_subject_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.subjects_subject_id_seq', 1, false);


--
-- Name: timetable_timetable_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.timetable_timetable_id_seq', 1, false);


--
-- Name: user_roles_user_role_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.user_roles_user_role_id_seq', 4, true);


--
-- Name: users_user_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.users_user_id_seq', 202, true);


--
-- Name: academic_settings academic_settings_academic_year_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_settings
    ADD CONSTRAINT academic_settings_academic_year_key UNIQUE (academic_year);


--
-- Name: academic_settings academic_settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.academic_settings
    ADD CONSTRAINT academic_settings_pkey PRIMARY KEY (setting_id);


--
-- Name: achievements achievements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_pkey PRIMARY KEY (achievement_id);


--
-- Name: activities activities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_pkey PRIMARY KEY (activity_id);


--
-- Name: administrative_tasks administrative_tasks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administrative_tasks
    ADD CONSTRAINT administrative_tasks_pkey PRIMARY KEY (task_id);


--
-- Name: admission_applications admission_applications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admission_applications
    ADD CONSTRAINT admission_applications_pkey PRIMARY KEY (application_id);


--
-- Name: announcements announcements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_pkey PRIMARY KEY (announcement_id);


--
-- Name: assignment_submissions assignment_submissions_assignment_id_student_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_submissions
    ADD CONSTRAINT assignment_submissions_assignment_id_student_id_key UNIQUE (assignment_id, student_id);


--
-- Name: assignment_submissions assignment_submissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_submissions
    ADD CONSTRAINT assignment_submissions_pkey PRIMARY KEY (submission_id);


--
-- Name: assignments assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_pkey PRIMARY KEY (assignment_id);


--
-- Name: attendance attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_pkey PRIMARY KEY (attendance_id);


--
-- Name: attendance attendance_student_id_class_id_attendance_date_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_student_id_class_id_attendance_date_key UNIQUE (student_id, class_id, attendance_date);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (audit_id);


--
-- Name: class_teacher_assignments class_teacher_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.class_teacher_assignments
    ADD CONSTRAINT class_teacher_assignments_pkey PRIMARY KEY (cta_id);


--
-- Name: classes classes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_pkey PRIMARY KEY (class_id);


--
-- Name: classes classes_semester_id_section_id_subject_id_academic_year_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_semester_id_section_id_subject_id_academic_year_key UNIQUE (semester_id, section_id, subject_id, academic_year);


--
-- Name: coordinator_assignments coordinator_assignments_faculty_id_role_id_department_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coordinator_assignments
    ADD CONSTRAINT coordinator_assignments_faculty_id_role_id_department_id_key UNIQUE (faculty_id, role_id, department_id);


--
-- Name: coordinator_assignments coordinator_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coordinator_assignments
    ADD CONSTRAINT coordinator_assignments_pkey PRIMARY KEY (coordinator_id);


--
-- Name: cr_assignments cr_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cr_assignments
    ADD CONSTRAINT cr_assignments_pkey PRIMARY KEY (cr_id);


--
-- Name: departments departments_department_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_department_code_key UNIQUE (department_code);


--
-- Name: departments departments_department_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_department_name_key UNIQUE (department_name);


--
-- Name: departments departments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT departments_pkey PRIMARY KEY (department_id);


--
-- Name: exam_results exam_results_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_results
    ADD CONSTRAINT exam_results_pkey PRIMARY KEY (result_id);


--
-- Name: faculty_documents faculty_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_documents
    ADD CONSTRAINT faculty_documents_pkey PRIMARY KEY (document_id);


--
-- Name: faculty faculty_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty
    ADD CONSTRAINT faculty_email_key UNIQUE (email);


--
-- Name: faculty faculty_employee_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty
    ADD CONSTRAINT faculty_employee_id_key UNIQUE (employee_id);


--
-- Name: faculty faculty_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty
    ADD CONSTRAINT faculty_pkey PRIMARY KEY (faculty_id);


--
-- Name: faculty_subjects faculty_subjects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_subjects
    ADD CONSTRAINT faculty_subjects_pkey PRIMARY KEY (faculty_id, subject_id);


--
-- Name: faculty faculty_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty
    ADD CONSTRAINT faculty_username_key UNIQUE (username);


--
-- Name: fee_payments fee_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_payments
    ADD CONSTRAINT fee_payments_pkey PRIMARY KEY (payment_id);


--
-- Name: fee_structures fee_structures_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_structures
    ADD CONSTRAINT fee_structures_pkey PRIMARY KEY (fee_structure_id);


--
-- Name: ia_marks ia_marks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_marks
    ADD CONSTRAINT ia_marks_pkey PRIMARY KEY (ia_id);


--
-- Name: ia_marks ia_marks_student_id_class_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_marks
    ADD CONSTRAINT ia_marks_student_id_class_id_key UNIQUE (student_id, class_id);


--
-- Name: ia_submission_status ia_submission_status_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_submission_status
    ADD CONSTRAINT ia_submission_status_pkey PRIMARY KEY (submission_id);


--
-- Name: lab_bookings lab_bookings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_pkey PRIMARY KEY (booking_id);


--
-- Name: laboratories laboratories_lab_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratories
    ADD CONSTRAINT laboratories_lab_code_key UNIQUE (lab_code);


--
-- Name: laboratories laboratories_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratories
    ADD CONSTRAINT laboratories_pkey PRIMARY KEY (lab_id);


--
-- Name: meeting_action_items meeting_action_items_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_action_items
    ADD CONSTRAINT meeting_action_items_pkey PRIMARY KEY (action_id);


--
-- Name: meeting_approvals meeting_approvals_meeting_id_approver_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_approvals
    ADD CONSTRAINT meeting_approvals_meeting_id_approver_user_id_key UNIQUE (meeting_id, approver_user_id);


--
-- Name: meeting_approvals meeting_approvals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_approvals
    ADD CONSTRAINT meeting_approvals_pkey PRIMARY KEY (approval_id);


--
-- Name: meeting_documents meeting_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_documents
    ADD CONSTRAINT meeting_documents_pkey PRIMARY KEY (document_id);


--
-- Name: meeting_minutes meeting_minutes_meeting_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_meeting_id_key UNIQUE (meeting_id);


--
-- Name: meeting_minutes meeting_minutes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_pkey PRIMARY KEY (minutes_id);


--
-- Name: meeting_notifications meeting_notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_notifications
    ADD CONSTRAINT meeting_notifications_pkey PRIMARY KEY (notification_id);


--
-- Name: meeting_participants meeting_participants_meeting_id_participant_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants
    ADD CONSTRAINT meeting_participants_meeting_id_participant_user_id_key UNIQUE (meeting_id, participant_user_id);


--
-- Name: meeting_participants meeting_participants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants
    ADD CONSTRAINT meeting_participants_pkey PRIMARY KEY (participant_id);


--
-- Name: meetings meetings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_pkey PRIMARY KEY (meeting_id);


--
-- Name: mentor_activities mentor_activities_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_activities
    ADD CONSTRAINT mentor_activities_pkey PRIMARY KEY (mentor_activity_id);


--
-- Name: mentor_assignments mentor_assignments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_assignments
    ADD CONSTRAINT mentor_assignments_pkey PRIMARY KEY (mentor_assignment_id);


--
-- Name: mentor_meetings mentor_meetings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_meetings
    ADD CONSTRAINT mentor_meetings_pkey PRIMARY KEY (mentor_meeting_id);


--
-- Name: non_teaching_staff non_teaching_staff_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.non_teaching_staff
    ADD CONSTRAINT non_teaching_staff_email_key UNIQUE (email);


--
-- Name: non_teaching_staff non_teaching_staff_employee_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.non_teaching_staff
    ADD CONSTRAINT non_teaching_staff_employee_id_key UNIQUE (employee_id);


--
-- Name: non_teaching_staff non_teaching_staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.non_teaching_staff
    ADD CONSTRAINT non_teaching_staff_pkey PRIMARY KEY (staff_id);


--
-- Name: notifications notifications_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (notification_id);


--
-- Name: parents parents_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parents
    ADD CONSTRAINT parents_email_key UNIQUE (email);


--
-- Name: parents parents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parents
    ADD CONSTRAINT parents_pkey PRIMARY KEY (parent_id);


--
-- Name: placement_drives placement_drives_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placement_drives
    ADD CONSTRAINT placement_drives_pkey PRIMARY KEY (drive_id);


--
-- Name: placements placements_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placements
    ADD CONSTRAINT placements_pkey PRIMARY KEY (placement_id);


--
-- Name: programs programs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_pkey PRIMARY KEY (program_id);


--
-- Name: programs programs_program_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_program_code_key UNIQUE (program_code);


--
-- Name: programs programs_program_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_program_name_key UNIQUE (program_name);


--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (token_id);


--
-- Name: refresh_tokens refresh_tokens_token_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_token_hash_key UNIQUE (token_hash);


--
-- Name: request_approvals request_approvals_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_approvals
    ADD CONSTRAINT request_approvals_pkey PRIMARY KEY (approval_id);


--
-- Name: request_approvals request_approvals_request_id_approval_level_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_approvals
    ADD CONSTRAINT request_approvals_request_id_approval_level_key UNIQUE (request_id, approval_level);


--
-- Name: request_types request_types_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_types
    ADD CONSTRAINT request_types_pkey PRIMARY KEY (request_type_id);


--
-- Name: request_types request_types_type_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_types
    ADD CONSTRAINT request_types_type_name_key UNIQUE (type_name);


--
-- Name: requests requests_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.requests
    ADD CONSTRAINT requests_pkey PRIMARY KEY (request_id);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (role_id);


--
-- Name: roles roles_role_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_role_name_key UNIQUE (role_name);


--
-- Name: schedules schedules_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schedules
    ADD CONSTRAINT schedules_pkey PRIMARY KEY (schedule_id);


--
-- Name: sections sections_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_pkey PRIMARY KEY (section_id);


--
-- Name: sections sections_section_name_semester_id_department_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_section_name_semester_id_department_id_key UNIQUE (section_name, semester_id, department_id);


--
-- Name: semesters semesters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semesters
    ADD CONSTRAINT semesters_pkey PRIMARY KEY (semester_id);


--
-- Name: semesters semesters_semester_number_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.semesters
    ADD CONSTRAINT semesters_semester_number_key UNIQUE (semester_number);


--
-- Name: settings settings_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (setting_id);


--
-- Name: settings settings_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_user_id_key UNIQUE (user_id);


--
-- Name: staff_departments staff_departments_name_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_departments
    ADD CONSTRAINT staff_departments_name_key UNIQUE (name);


--
-- Name: staff_departments staff_departments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_departments
    ADD CONSTRAINT staff_departments_pkey PRIMARY KEY (staff_dept_id);


--
-- Name: student_parents student_parents_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_parents
    ADD CONSTRAINT student_parents_pkey PRIMARY KEY (sp_id);


--
-- Name: student_parents student_parents_student_id_parent_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_parents
    ADD CONSTRAINT student_parents_student_id_parent_id_key UNIQUE (student_id, parent_id);


--
-- Name: student_risk_records student_risk_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_risk_records
    ADD CONSTRAINT student_risk_records_pkey PRIMARY KEY (risk_id);


--
-- Name: student_transfers student_transfers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_pkey PRIMARY KEY (transfer_id);


--
-- Name: students students_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_email_key UNIQUE (email);


--
-- Name: students students_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_pkey PRIMARY KEY (library_id);


--
-- Name: students students_usn_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_usn_key UNIQUE (usn);


--
-- Name: subjects subjects_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_pkey PRIMARY KEY (subject_id);


--
-- Name: subjects subjects_subject_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_subject_code_key UNIQUE (subject_code);


--
-- Name: timetable timetable_class_id_day_of_week_period_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timetable
    ADD CONSTRAINT timetable_class_id_day_of_week_period_key UNIQUE (class_id, day_of_week, period);


--
-- Name: timetable timetable_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timetable
    ADD CONSTRAINT timetable_pkey PRIMARY KEY (timetable_id);


--
-- Name: exam_results uq_exam_result; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_results
    ADD CONSTRAINT uq_exam_result UNIQUE (student_id, subject_id, academic_year, exam_type, attempt_number);


--
-- Name: ia_submission_status uq_ia_submission; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_submission_status
    ADD CONSTRAINT uq_ia_submission UNIQUE (class_id, ia_number, academic_year);


--
-- Name: user_roles uq_user_roles_active; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT uq_user_roles_active UNIQUE (user_id, role_id, scope_department_id, scope_section_id, scope_academic_year);


--
-- Name: user_roles user_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_pkey PRIMARY KEY (user_role_id);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (user_id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: idx_achievements_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_achievements_student ON public.achievements USING btree (student_id);


--
-- Name: idx_achievements_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_achievements_type ON public.achievements USING btree (type);


--
-- Name: idx_action_items_assignee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_action_items_assignee ON public.meeting_action_items USING btree (assigned_to_user_id);


--
-- Name: idx_action_items_due_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_action_items_due_date ON public.meeting_action_items USING btree (due_date);


--
-- Name: idx_action_items_meeting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_action_items_meeting ON public.meeting_action_items USING btree (meeting_id);


--
-- Name: idx_action_items_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_action_items_status ON public.meeting_action_items USING btree (status);


--
-- Name: idx_activities_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_faculty ON public.activities USING btree (faculty_id);


--
-- Name: idx_activities_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_student ON public.activities USING btree (student_id);


--
-- Name: idx_activities_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_activities_type ON public.activities USING btree (activity_type);


--
-- Name: idx_admission_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_admission_email ON public.admission_applications USING btree (email);


--
-- Name: idx_admission_program; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_admission_program ON public.admission_applications USING btree (program_id);


--
-- Name: idx_admission_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_admission_status ON public.admission_applications USING btree (status);


--
-- Name: idx_admission_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_admission_year ON public.admission_applications USING btree (academic_year);


--
-- Name: idx_ann_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ann_active ON public.announcements USING btree (is_active, created_at DESC);


--
-- Name: idx_ann_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ann_department ON public.announcements USING btree (department_id) WHERE (department_id IS NOT NULL);


--
-- Name: idx_ann_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ann_section ON public.announcements USING btree (section_id) WHERE (section_id IS NOT NULL);


--
-- Name: idx_approvals_approver; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_approver ON public.meeting_approvals USING btree (approver_user_id);


--
-- Name: idx_approvals_meeting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_meeting ON public.meeting_approvals USING btree (meeting_id);


--
-- Name: idx_approvals_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_approvals_status ON public.meeting_approvals USING btree (approval_status);


--
-- Name: idx_assignments_class; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assignments_class ON public.assignments USING btree (class_id);


--
-- Name: idx_assignments_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_assignments_status ON public.assignments USING btree (status);


--
-- Name: idx_attendance_class; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_class ON public.attendance USING btree (class_id);


--
-- Name: idx_attendance_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_date ON public.attendance USING btree (attendance_date);


--
-- Name: idx_attendance_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_attendance_student ON public.attendance USING btree (student_id);


--
-- Name: idx_audit_action; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_action ON public.audit_logs USING btree (action);


--
-- Name: idx_audit_created; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_created ON public.audit_logs USING btree (created_at);


--
-- Name: idx_audit_logs_department_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_department_id ON public.audit_logs USING btree (department_id);


--
-- Name: idx_audit_logs_performed_by_employee_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_logs_performed_by_employee_id ON public.audit_logs USING btree (performed_by_employee_id);


--
-- Name: idx_audit_module; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_module ON public.audit_logs USING btree (module);


--
-- Name: idx_audit_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_audit_user ON public.audit_logs USING btree (user_id);


--
-- Name: idx_classes_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_classes_faculty ON public.classes USING btree (faculty_id);


--
-- Name: idx_classes_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_classes_section ON public.classes USING btree (section_id);


--
-- Name: idx_classes_semester; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_classes_semester ON public.classes USING btree (semester_id);


--
-- Name: idx_classes_subject; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_classes_subject ON public.classes USING btree (subject_id);


--
-- Name: idx_coordinator_dept; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_coordinator_dept ON public.coordinator_assignments USING btree (department_id);


--
-- Name: idx_coordinator_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_coordinator_faculty ON public.coordinator_assignments USING btree (faculty_id);


--
-- Name: idx_cr_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cr_active ON public.cr_assignments USING btree (is_active);


--
-- Name: idx_cr_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cr_section ON public.cr_assignments USING btree (section_id);


--
-- Name: idx_cr_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cr_student ON public.cr_assignments USING btree (student_id);


--
-- Name: idx_cta_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cta_faculty ON public.class_teacher_assignments USING btree (faculty_id);


--
-- Name: idx_cta_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cta_section ON public.class_teacher_assignments USING btree (section_id);


--
-- Name: idx_cta_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_cta_year ON public.class_teacher_assignments USING btree (academic_year);


--
-- Name: idx_documents_meeting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_meeting ON public.meeting_documents USING btree (meeting_id);


--
-- Name: idx_documents_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_documents_type ON public.meeting_documents USING btree (document_type);


--
-- Name: idx_drive_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_drive_date ON public.placement_drives USING btree (visit_date);


--
-- Name: idx_drive_dept; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_drive_dept ON public.placement_drives USING btree (department_id);


--
-- Name: idx_drive_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_drive_status ON public.placement_drives USING btree (status);


--
-- Name: idx_drive_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_drive_year ON public.placement_drives USING btree (academic_year);


--
-- Name: idx_exam_published; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exam_published ON public.exam_results USING btree (published_at) WHERE (published_at IS NOT NULL);


--
-- Name: idx_exam_semester; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exam_semester ON public.exam_results USING btree (semester_id);


--
-- Name: idx_exam_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exam_status ON public.exam_results USING btree (result_status);


--
-- Name: idx_exam_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exam_student ON public.exam_results USING btree (student_id);


--
-- Name: idx_exam_subject; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exam_subject ON public.exam_results USING btree (subject_id);


--
-- Name: idx_exam_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exam_type ON public.exam_results USING btree (exam_type);


--
-- Name: idx_exam_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_exam_year ON public.exam_results USING btree (academic_year);


--
-- Name: idx_faculty_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_faculty_department ON public.faculty USING btree (department_id);


--
-- Name: idx_faculty_documents_employee_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_faculty_documents_employee_id ON public.faculty_documents USING btree (employee_id);


--
-- Name: idx_faculty_employee_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_faculty_employee_id ON public.faculty USING btree (employee_id);


--
-- Name: idx_faculty_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_faculty_status ON public.faculty USING btree (status);


--
-- Name: idx_faculty_subjects_subject; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_faculty_subjects_subject ON public.faculty_subjects USING btree (subject_id);


--
-- Name: idx_faculty_username; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_faculty_username ON public.faculty USING btree (username);


--
-- Name: idx_fee_pay_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fee_pay_date ON public.fee_payments USING btree (payment_date);


--
-- Name: idx_fee_pay_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fee_pay_status ON public.fee_payments USING btree (status);


--
-- Name: idx_fee_pay_structure; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fee_pay_structure ON public.fee_payments USING btree (fee_structure_id);


--
-- Name: idx_fee_pay_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fee_pay_student ON public.fee_payments USING btree (student_id);


--
-- Name: idx_fee_struct_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fee_struct_active ON public.fee_structures USING btree (is_active);


--
-- Name: idx_fee_struct_program; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fee_struct_program ON public.fee_structures USING btree (program_id);


--
-- Name: idx_fee_struct_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_fee_struct_year ON public.fee_structures USING btree (academic_year);


--
-- Name: idx_ia_marks_class; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ia_marks_class ON public.ia_marks USING btree (class_id);


--
-- Name: idx_ia_marks_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ia_marks_student ON public.ia_marks USING btree (student_id);


--
-- Name: idx_ia_sub_class; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ia_sub_class ON public.ia_submission_status USING btree (class_id);


--
-- Name: idx_ia_sub_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ia_sub_status ON public.ia_submission_status USING btree (status);


--
-- Name: idx_ia_sub_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_ia_sub_year ON public.ia_submission_status USING btree (academic_year);


--
-- Name: idx_lab_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lab_active ON public.laboratories USING btree (is_active);


--
-- Name: idx_lab_booking_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lab_booking_date ON public.lab_bookings USING btree (booking_date);


--
-- Name: idx_lab_booking_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lab_booking_faculty ON public.lab_bookings USING btree (faculty_id);


--
-- Name: idx_lab_booking_lab; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lab_booking_lab ON public.lab_bookings USING btree (lab_id);


--
-- Name: idx_lab_booking_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lab_booking_status ON public.lab_bookings USING btree (status);


--
-- Name: idx_lab_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_lab_department ON public.laboratories USING btree (department_id);


--
-- Name: idx_meeting_notifications_employee_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_meeting_notifications_employee_unique ON public.meeting_notifications USING btree (meeting_id, recipient_employee_id) WHERE (recipient_employee_id IS NOT NULL);


--
-- Name: idx_meeting_notifications_recipient_employee; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meeting_notifications_recipient_employee ON public.meeting_notifications USING btree (recipient_employee_id, created_at DESC);


--
-- Name: idx_meeting_notifications_recipient_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meeting_notifications_recipient_user ON public.meeting_notifications USING btree (recipient_user_id, created_at DESC);


--
-- Name: idx_meeting_notifications_user_unique; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_meeting_notifications_user_unique ON public.meeting_notifications USING btree (meeting_id, recipient_user_id) WHERE ((recipient_employee_id IS NULL) AND (recipient_user_id IS NOT NULL));


--
-- Name: idx_meetings_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meetings_active ON public.meetings USING btree (meeting_id) WHERE ((status)::text <> 'deleted'::text);


--
-- Name: idx_meetings_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meetings_date ON public.meetings USING btree (meeting_date);


--
-- Name: idx_meetings_date_time; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meetings_date_time ON public.meetings USING btree (meeting_date, start_time);


--
-- Name: idx_meetings_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meetings_department ON public.meetings USING btree (department_id);


--
-- Name: idx_meetings_requester; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meetings_requester ON public.meetings USING btree (requester_user_id);


--
-- Name: idx_meetings_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meetings_status ON public.meetings USING btree (status);


--
-- Name: idx_meetings_type_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_meetings_type_date ON public.meetings USING btree (meeting_type, meeting_date);


--
-- Name: idx_mentor_act_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_act_date ON public.mentor_activities USING btree (recorded_date);


--
-- Name: idx_mentor_act_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_act_faculty ON public.mentor_activities USING btree (faculty_id);


--
-- Name: idx_mentor_act_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_act_student ON public.mentor_activities USING btree (student_id);


--
-- Name: idx_mentor_act_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_act_type ON public.mentor_activities USING btree (activity_type);


--
-- Name: idx_mentor_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_active ON public.mentor_assignments USING btree (is_active);


--
-- Name: idx_mentor_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_faculty ON public.mentor_assignments USING btree (faculty_id);


--
-- Name: idx_mentor_mtg_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_mtg_date ON public.mentor_meetings USING btree (meeting_date);


--
-- Name: idx_mentor_mtg_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_mtg_faculty ON public.mentor_meetings USING btree (faculty_id);


--
-- Name: idx_mentor_mtg_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_mtg_student ON public.mentor_meetings USING btree (student_id);


--
-- Name: idx_mentor_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_student ON public.mentor_assignments USING btree (student_id);


--
-- Name: idx_mentor_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_mentor_year ON public.mentor_assignments USING btree (academic_year);


--
-- Name: idx_non_teaching_staff_dept; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_non_teaching_staff_dept ON public.non_teaching_staff USING btree (staff_dept_id);


--
-- Name: idx_non_teaching_staff_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_non_teaching_staff_status ON public.non_teaching_staff USING btree (status);


--
-- Name: idx_notifications_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_status ON public.notifications USING btree (read_status);


--
-- Name: idx_notifications_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id);


--
-- Name: idx_parents_email; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_parents_email ON public.parents USING btree (email);


--
-- Name: idx_parents_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_parents_status ON public.parents USING btree (status);


--
-- Name: idx_participants_availability; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_participants_availability ON public.meeting_participants USING btree (availability_status);


--
-- Name: idx_participants_meeting; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_participants_meeting ON public.meeting_participants USING btree (meeting_id);


--
-- Name: idx_participants_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_participants_user ON public.meeting_participants USING btree (participant_user_id);


--
-- Name: idx_placement_drive; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_placement_drive ON public.placements USING btree (drive_id);


--
-- Name: idx_placement_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_placement_status ON public.placements USING btree (status);


--
-- Name: idx_placement_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_placement_student ON public.placements USING btree (student_id);


--
-- Name: idx_placement_year; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_placement_year ON public.placements USING btree (academic_year);


--
-- Name: idx_refresh_tokens_expires; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refresh_tokens_expires ON public.refresh_tokens USING btree (expires_at);


--
-- Name: idx_refresh_tokens_user; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_refresh_tokens_user ON public.refresh_tokens USING btree (user_id);


--
-- Name: idx_req_approval_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_req_approval_faculty ON public.request_approvals USING btree (approver_faculty_id);


--
-- Name: idx_req_approval_request; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_req_approval_request ON public.request_approvals USING btree (request_id);


--
-- Name: idx_req_approval_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_req_approval_status ON public.request_approvals USING btree (status);


--
-- Name: idx_request_faculty; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_request_faculty ON public.requests USING btree (requester_faculty_id);


--
-- Name: idx_request_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_request_status ON public.requests USING btree (status);


--
-- Name: idx_request_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_request_student ON public.requests USING btree (requester_student_id);


--
-- Name: idx_request_type; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_request_type ON public.requests USING btree (request_type_id);


--
-- Name: idx_risk_identified; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_risk_identified ON public.student_risk_records USING btree (identified_by);


--
-- Name: idx_risk_level; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_risk_level ON public.student_risk_records USING btree (risk_level);


--
-- Name: idx_risk_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_risk_status ON public.student_risk_records USING btree (review_status);


--
-- Name: idx_risk_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_risk_student ON public.student_risk_records USING btree (student_id);


--
-- Name: idx_schedules_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_date ON public.schedules USING btree (date);


--
-- Name: idx_schedules_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_status ON public.schedules USING btree (status);


--
-- Name: idx_schedules_user_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_user_date ON public.schedules USING btree (user_id, date);


--
-- Name: idx_schedules_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schedules_user_id ON public.schedules USING btree (user_id);


--
-- Name: idx_student_parents_parent; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_student_parents_parent ON public.student_parents USING btree (parent_id);


--
-- Name: idx_student_parents_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_student_parents_student ON public.student_parents USING btree (student_id);


--
-- Name: idx_students_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_department ON public.students USING btree (department_id);


--
-- Name: idx_students_is_cr; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_is_cr ON public.students USING btree (is_cr) WHERE (is_cr = true);


--
-- Name: idx_students_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_name ON public.students USING btree (name);


--
-- Name: idx_students_program; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_program ON public.students USING btree (program_id);


--
-- Name: idx_students_section; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_section ON public.students USING btree (section_id);


--
-- Name: idx_students_semester; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_semester ON public.students USING btree (semester_id);


--
-- Name: idx_students_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_status ON public.students USING btree (status);


--
-- Name: idx_students_usn; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_usn ON public.students USING btree (usn);


--
-- Name: idx_subjects_department; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subjects_department ON public.subjects USING btree (department_id);


--
-- Name: idx_subjects_program; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subjects_program ON public.subjects USING btree (program_id);


--
-- Name: idx_subjects_semester; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_subjects_semester ON public.subjects USING btree (semester_id);


--
-- Name: idx_submissions_assignment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_submissions_assignment ON public.assignment_submissions USING btree (assignment_id);


--
-- Name: idx_submissions_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_submissions_student ON public.assignment_submissions USING btree (student_id);


--
-- Name: idx_task_assignee_fac; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_assignee_fac ON public.administrative_tasks USING btree (assigned_to_faculty_id);


--
-- Name: idx_task_assignee_usr; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_assignee_usr ON public.administrative_tasks USING btree (assigned_to_user_id);


--
-- Name: idx_task_due; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_due ON public.administrative_tasks USING btree (due_date);


--
-- Name: idx_task_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_task_status ON public.administrative_tasks USING btree (status);


--
-- Name: idx_timetable_class; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_timetable_class ON public.timetable USING btree (class_id);


--
-- Name: idx_transfers_date; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_transfers_date ON public.student_transfers USING btree (transfer_date);


--
-- Name: idx_transfers_student; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_transfers_student ON public.student_transfers USING btree (student_id);


--
-- Name: idx_user_roles_active; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_roles_active ON public.user_roles USING btree (is_active);


--
-- Name: idx_user_roles_dept; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_roles_dept ON public.user_roles USING btree (scope_department_id);


--
-- Name: idx_user_roles_role_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_roles_role_id ON public.user_roles USING btree (role_id);


--
-- Name: idx_user_roles_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_user_roles_user_id ON public.user_roles USING btree (user_id);


--
-- Name: uq_cr_active_section; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_cr_active_section ON public.cr_assignments USING btree (section_id, academic_year) WHERE (is_active = true);


--
-- Name: uq_cta_active_section_year; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_cta_active_section_year ON public.class_teacher_assignments USING btree (section_id, academic_year) WHERE (is_active = true);


--
-- Name: uq_fee_struct_no_sem; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_fee_struct_no_sem ON public.fee_structures USING btree (academic_year, program_id, fee_category) WHERE (semester_id IS NULL);


--
-- Name: uq_fee_struct_with_sem; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_fee_struct_with_sem ON public.fee_structures USING btree (academic_year, program_id, semester_id, fee_category) WHERE (semester_id IS NOT NULL);


--
-- Name: uq_mentor_active_student_year; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_mentor_active_student_year ON public.mentor_assignments USING btree (student_id, academic_year) WHERE (is_active = true);


--
-- Name: uq_user_roles_null_scope; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX uq_user_roles_null_scope ON public.user_roles USING btree (user_id, role_id) WHERE ((scope_department_id IS NULL) AND (scope_section_id IS NULL) AND (scope_academic_year IS NULL));


--
-- Name: INDEX uq_user_roles_null_scope; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON INDEX public.uq_user_roles_null_scope IS 'Prevents a user from holding the same institution-wide (un-scoped) role twice. Complements the existing UNIQUE constraint which cannot prevent NULL-scope duplicates due to standard NULL != NULL comparison.';


--
-- Name: meeting_action_items action_items_updated_at_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER action_items_updated_at_trigger BEFORE UPDATE ON public.meeting_action_items FOR EACH ROW EXECUTE FUNCTION public.update_meeting_action_items_updated_at();


--
-- Name: meetings meetings_updated_at_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER meetings_updated_at_trigger BEFORE UPDATE ON public.meetings FOR EACH ROW EXECUTE FUNCTION public.update_meeting_updated_at();


--
-- Name: meeting_minutes minutes_updated_at_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER minutes_updated_at_trigger BEFORE UPDATE ON public.meeting_minutes FOR EACH ROW EXECUTE FUNCTION public.update_meeting_minutes_updated_at();


--
-- Name: schedules schedules_updated_at_trigger; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER schedules_updated_at_trigger BEFORE UPDATE ON public.schedules FOR EACH ROW EXECUTE FUNCTION public.update_schedules_updated_at();


--
-- Name: admission_applications trg_admission_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_admission_updated_at BEFORE UPDATE ON public.admission_applications FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: announcements trg_ann_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_ann_updated_at BEFORE UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: cr_assignments trg_cr_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_cr_updated_at BEFORE UPDATE ON public.cr_assignments FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: class_teacher_assignments trg_cta_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_cta_updated_at BEFORE UPDATE ON public.class_teacher_assignments FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: placement_drives trg_drive_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_drive_updated_at BEFORE UPDATE ON public.placement_drives FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: exam_results trg_exam_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_exam_updated_at BEFORE UPDATE ON public.exam_results FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: fee_payments trg_fee_pay_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_fee_pay_updated_at BEFORE UPDATE ON public.fee_payments FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: fee_structures trg_fee_struct_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_fee_struct_updated_at BEFORE UPDATE ON public.fee_structures FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: activities trg_guard_activity_student_id; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_guard_activity_student_id BEFORE INSERT OR UPDATE OF student_id, activity_type ON public.activities FOR EACH ROW EXECUTE FUNCTION public.fn_guard_activity_student_id();


--
-- Name: ia_submission_status trg_ia_sub_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_ia_sub_updated_at BEFORE UPDATE ON public.ia_submission_status FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: lab_bookings trg_lab_booking_overlap; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_lab_booking_overlap BEFORE INSERT OR UPDATE OF lab_id, booking_date, start_time, end_time, status ON public.lab_bookings FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_lab_booking_overlap();


--
-- Name: lab_bookings trg_lab_booking_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_lab_booking_updated_at BEFORE UPDATE ON public.lab_bookings FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: laboratories trg_lab_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_lab_updated_at BEFORE UPDATE ON public.laboratories FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: mentor_activities trg_mentor_activities_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_mentor_activities_updated_at BEFORE UPDATE ON public.mentor_activities FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: mentor_assignments trg_mentor_assignments_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_mentor_assignments_updated_at BEFORE UPDATE ON public.mentor_assignments FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: mentor_meetings trg_mentor_meetings_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_mentor_meetings_updated_at BEFORE UPDATE ON public.mentor_meetings FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: parents trg_parents_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_parents_updated_at BEFORE UPDATE ON public.parents FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: placements trg_placement_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_placement_updated_at BEFORE UPDATE ON public.placements FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: timetable trg_prevent_faculty_double_booking; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_prevent_faculty_double_booking BEFORE INSERT OR UPDATE OF class_id, day_of_week, period ON public.timetable FOR EACH ROW EXECUTE FUNCTION public.fn_prevent_faculty_double_booking();


--
-- Name: request_approvals trg_req_approval_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_req_approval_updated_at BEFORE UPDATE ON public.request_approvals FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: requests trg_request_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_request_updated_at BEFORE UPDATE ON public.requests FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: student_risk_records trg_risk_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_risk_updated_at BEFORE UPDATE ON public.student_risk_records FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: academic_settings trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.academic_settings FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: achievements trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.achievements FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: activities trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.activities FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: assignments trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.assignments FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: classes trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.classes FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: coordinator_assignments trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.coordinator_assignments FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: departments trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.departments FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: faculty trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.faculty FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: ia_marks trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.ia_marks FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: programs trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.programs FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: roles trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.roles FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: sections trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.sections FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: semesters trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.semesters FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: settings trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: students trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: subjects trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.subjects FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: timetable trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.timetable FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: users trg_set_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: administrative_tasks trg_task_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_task_updated_at BEFORE UPDATE ON public.administrative_tasks FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: user_roles trg_user_roles_updated_at; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_user_roles_updated_at BEFORE UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();


--
-- Name: cr_assignments trg_validate_cr_assignment; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_validate_cr_assignment BEFORE INSERT OR UPDATE OF student_id, section_id ON public.cr_assignments FOR EACH ROW EXECUTE FUNCTION public.fn_validate_cr_assignment();


--
-- Name: students trg_validate_student_section; Type: TRIGGER; Schema: public; Owner: -
--

CREATE TRIGGER trg_validate_student_section BEFORE INSERT OR UPDATE OF semester_id, section_id ON public.students FOR EACH ROW EXECUTE FUNCTION public.fn_validate_student_section();


--
-- Name: achievements achievements_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: achievements achievements_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.achievements
    ADD CONSTRAINT achievements_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: activities activities_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: activities activities_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.activities
    ADD CONSTRAINT activities_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: administrative_tasks administrative_tasks_assigned_to_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administrative_tasks
    ADD CONSTRAINT administrative_tasks_assigned_to_faculty_id_fkey FOREIGN KEY (assigned_to_faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: administrative_tasks administrative_tasks_assigned_to_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administrative_tasks
    ADD CONSTRAINT administrative_tasks_assigned_to_user_id_fkey FOREIGN KEY (assigned_to_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: administrative_tasks administrative_tasks_created_by_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administrative_tasks
    ADD CONSTRAINT administrative_tasks_created_by_faculty_id_fkey FOREIGN KEY (created_by_faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: administrative_tasks administrative_tasks_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administrative_tasks
    ADD CONSTRAINT administrative_tasks_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: administrative_tasks administrative_tasks_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.administrative_tasks
    ADD CONSTRAINT administrative_tasks_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE SET NULL;


--
-- Name: admission_applications admission_applications_enrolled_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admission_applications
    ADD CONSTRAINT admission_applications_enrolled_student_id_fkey FOREIGN KEY (enrolled_student_id) REFERENCES public.students(library_id) ON DELETE SET NULL;


--
-- Name: admission_applications admission_applications_processed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admission_applications
    ADD CONSTRAINT admission_applications_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: admission_applications admission_applications_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.admission_applications
    ADD CONSTRAINT admission_applications_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(program_id) ON DELETE RESTRICT;


--
-- Name: announcements announcements_author_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_author_faculty_id_fkey FOREIGN KEY (author_faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: announcements announcements_author_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_author_user_id_fkey FOREIGN KEY (author_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: announcements announcements_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE SET NULL;


--
-- Name: announcements announcements_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.announcements
    ADD CONSTRAINT announcements_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(section_id) ON DELETE SET NULL;


--
-- Name: assignment_submissions assignment_submissions_assignment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_submissions
    ADD CONSTRAINT assignment_submissions_assignment_id_fkey FOREIGN KEY (assignment_id) REFERENCES public.assignments(assignment_id) ON DELETE CASCADE;


--
-- Name: assignment_submissions assignment_submissions_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignment_submissions
    ADD CONSTRAINT assignment_submissions_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: assignments assignments_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.assignments
    ADD CONSTRAINT assignments_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(class_id) ON DELETE RESTRICT;


--
-- Name: attendance attendance_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(class_id) ON DELETE RESTRICT;


--
-- Name: attendance attendance_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.attendance
    ADD CONSTRAINT attendance_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: audit_logs audit_logs_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id);


--
-- Name: audit_logs audit_logs_performed_by_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_performed_by_employee_id_fkey FOREIGN KEY (performed_by_employee_id) REFERENCES public.faculty(employee_id);


--
-- Name: audit_logs audit_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: class_teacher_assignments class_teacher_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.class_teacher_assignments
    ADD CONSTRAINT class_teacher_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: class_teacher_assignments class_teacher_assignments_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.class_teacher_assignments
    ADD CONSTRAINT class_teacher_assignments_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE RESTRICT;


--
-- Name: class_teacher_assignments class_teacher_assignments_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.class_teacher_assignments
    ADD CONSTRAINT class_teacher_assignments_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(section_id) ON DELETE RESTRICT;


--
-- Name: classes classes_class_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_class_teacher_id_fkey FOREIGN KEY (class_teacher_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: classes classes_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE RESTRICT;


--
-- Name: classes classes_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(section_id) ON DELETE RESTRICT;


--
-- Name: classes classes_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_semester_id_fkey FOREIGN KEY (semester_id) REFERENCES public.semesters(semester_id) ON DELETE RESTRICT;


--
-- Name: classes classes_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.classes
    ADD CONSTRAINT classes_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(subject_id) ON DELETE RESTRICT;


--
-- Name: coordinator_assignments coordinator_assignments_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coordinator_assignments
    ADD CONSTRAINT coordinator_assignments_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE CASCADE;


--
-- Name: coordinator_assignments coordinator_assignments_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coordinator_assignments
    ADD CONSTRAINT coordinator_assignments_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE CASCADE;


--
-- Name: coordinator_assignments coordinator_assignments_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.coordinator_assignments
    ADD CONSTRAINT coordinator_assignments_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE CASCADE;


--
-- Name: cr_assignments cr_assignments_appointed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cr_assignments
    ADD CONSTRAINT cr_assignments_appointed_by_fkey FOREIGN KEY (appointed_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: cr_assignments cr_assignments_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cr_assignments
    ADD CONSTRAINT cr_assignments_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(section_id) ON DELETE RESTRICT;


--
-- Name: cr_assignments cr_assignments_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cr_assignments
    ADD CONSTRAINT cr_assignments_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: exam_results exam_results_entered_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_results
    ADD CONSTRAINT exam_results_entered_by_fkey FOREIGN KEY (entered_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: exam_results exam_results_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_results
    ADD CONSTRAINT exam_results_semester_id_fkey FOREIGN KEY (semester_id) REFERENCES public.semesters(semester_id) ON DELETE RESTRICT;


--
-- Name: exam_results exam_results_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_results
    ADD CONSTRAINT exam_results_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE RESTRICT;


--
-- Name: exam_results exam_results_subject_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.exam_results
    ADD CONSTRAINT exam_results_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES public.subjects(subject_id) ON DELETE RESTRICT;


--
-- Name: faculty faculty_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty
    ADD CONSTRAINT faculty_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: faculty_documents faculty_documents_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_documents
    ADD CONSTRAINT faculty_documents_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.faculty(employee_id) ON DELETE CASCADE;


--
-- Name: faculty_subjects faculty_subjects_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_subjects
    ADD CONSTRAINT faculty_subjects_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE CASCADE;


--
-- Name: fee_payments fee_payments_fee_structure_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_payments
    ADD CONSTRAINT fee_payments_fee_structure_id_fkey FOREIGN KEY (fee_structure_id) REFERENCES public.fee_structures(fee_structure_id) ON DELETE RESTRICT;


--
-- Name: fee_payments fee_payments_processed_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_payments
    ADD CONSTRAINT fee_payments_processed_by_fkey FOREIGN KEY (processed_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: fee_payments fee_payments_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_payments
    ADD CONSTRAINT fee_payments_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE RESTRICT;


--
-- Name: fee_structures fee_structures_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_structures
    ADD CONSTRAINT fee_structures_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE SET NULL;


--
-- Name: fee_structures fee_structures_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_structures
    ADD CONSTRAINT fee_structures_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(program_id) ON DELETE RESTRICT;


--
-- Name: fee_structures fee_structures_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.fee_structures
    ADD CONSTRAINT fee_structures_semester_id_fkey FOREIGN KEY (semester_id) REFERENCES public.semesters(semester_id) ON DELETE SET NULL;


--
-- Name: departments fk_departments_hod_faculty; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.departments
    ADD CONSTRAINT fk_departments_hod_faculty FOREIGN KEY (hod_faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: faculty_subjects fk_faculty_subjects_subject; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.faculty_subjects
    ADD CONSTRAINT fk_faculty_subjects_subject FOREIGN KEY (subject_id) REFERENCES public.subjects(subject_id) ON DELETE CASCADE;


--
-- Name: users fk_users_faculty; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT fk_users_faculty FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: users fk_users_student; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT fk_users_student FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE SET NULL;


--
-- Name: ia_marks ia_marks_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_marks
    ADD CONSTRAINT ia_marks_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(class_id) ON DELETE RESTRICT;


--
-- Name: ia_marks ia_marks_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_marks
    ADD CONSTRAINT ia_marks_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: ia_submission_status ia_submission_status_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_submission_status
    ADD CONSTRAINT ia_submission_status_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: ia_submission_status ia_submission_status_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_submission_status
    ADD CONSTRAINT ia_submission_status_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(class_id) ON DELETE RESTRICT;


--
-- Name: ia_submission_status ia_submission_status_submitted_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.ia_submission_status
    ADD CONSTRAINT ia_submission_status_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: lab_bookings lab_bookings_approved_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: lab_bookings lab_bookings_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(class_id) ON DELETE SET NULL;


--
-- Name: lab_bookings lab_bookings_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE RESTRICT;


--
-- Name: lab_bookings lab_bookings_lab_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.lab_bookings
    ADD CONSTRAINT lab_bookings_lab_id_fkey FOREIGN KEY (lab_id) REFERENCES public.laboratories(lab_id) ON DELETE RESTRICT;


--
-- Name: laboratories laboratories_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.laboratories
    ADD CONSTRAINT laboratories_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: meeting_action_items meeting_action_items_assigned_to_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_action_items
    ADD CONSTRAINT meeting_action_items_assigned_to_user_id_fkey FOREIGN KEY (assigned_to_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: meeting_action_items meeting_action_items_created_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_action_items
    ADD CONSTRAINT meeting_action_items_created_by_user_id_fkey FOREIGN KEY (created_by_user_id) REFERENCES public.users(user_id) ON DELETE RESTRICT;


--
-- Name: meeting_action_items meeting_action_items_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_action_items
    ADD CONSTRAINT meeting_action_items_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(meeting_id) ON DELETE RESTRICT;


--
-- Name: meeting_action_items meeting_action_items_updated_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_action_items
    ADD CONSTRAINT meeting_action_items_updated_by_user_id_fkey FOREIGN KEY (updated_by_user_id) REFERENCES public.users(user_id) ON DELETE RESTRICT;


--
-- Name: meeting_approvals meeting_approvals_approver_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_approvals
    ADD CONSTRAINT meeting_approvals_approver_user_id_fkey FOREIGN KEY (approver_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: meeting_approvals meeting_approvals_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_approvals
    ADD CONSTRAINT meeting_approvals_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(meeting_id) ON DELETE RESTRICT;


--
-- Name: meeting_documents meeting_documents_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_documents
    ADD CONSTRAINT meeting_documents_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(meeting_id) ON DELETE RESTRICT;


--
-- Name: meeting_documents meeting_documents_uploaded_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_documents
    ADD CONSTRAINT meeting_documents_uploaded_by_user_id_fkey FOREIGN KEY (uploaded_by_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: meeting_minutes meeting_minutes_last_updated_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_last_updated_by_user_id_fkey FOREIGN KEY (last_updated_by_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: meeting_minutes meeting_minutes_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(meeting_id) ON DELETE RESTRICT;


--
-- Name: meeting_minutes meeting_minutes_recorded_by_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_minutes
    ADD CONSTRAINT meeting_minutes_recorded_by_user_id_fkey FOREIGN KEY (recorded_by_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: meeting_notifications meeting_notifications_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_notifications
    ADD CONSTRAINT meeting_notifications_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(meeting_id) ON DELETE CASCADE;


--
-- Name: meeting_notifications meeting_notifications_recipient_employee_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_notifications
    ADD CONSTRAINT meeting_notifications_recipient_employee_id_fkey FOREIGN KEY (recipient_employee_id) REFERENCES public.faculty(employee_id) ON DELETE CASCADE;


--
-- Name: meeting_notifications meeting_notifications_recipient_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_notifications
    ADD CONSTRAINT meeting_notifications_recipient_user_id_fkey FOREIGN KEY (recipient_user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: meeting_participants meeting_participants_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants
    ADD CONSTRAINT meeting_participants_meeting_id_fkey FOREIGN KEY (meeting_id) REFERENCES public.meetings(meeting_id) ON DELETE RESTRICT;


--
-- Name: meeting_participants meeting_participants_participant_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meeting_participants
    ADD CONSTRAINT meeting_participants_participant_user_id_fkey FOREIGN KEY (participant_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: meetings meetings_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: meetings meetings_original_meeting_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_original_meeting_id_fkey FOREIGN KEY (original_meeting_id) REFERENCES public.meetings(meeting_id) ON DELETE SET NULL;


--
-- Name: meetings meetings_requester_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.meetings
    ADD CONSTRAINT meetings_requester_user_id_fkey FOREIGN KEY (requester_user_id) REFERENCES public.users(user_id) ON DELETE RESTRICT;


--
-- Name: mentor_activities mentor_activities_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_activities
    ADD CONSTRAINT mentor_activities_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE RESTRICT;


--
-- Name: mentor_activities mentor_activities_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_activities
    ADD CONSTRAINT mentor_activities_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: mentor_assignments mentor_assignments_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_assignments
    ADD CONSTRAINT mentor_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: mentor_assignments mentor_assignments_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_assignments
    ADD CONSTRAINT mentor_assignments_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE RESTRICT;


--
-- Name: mentor_assignments mentor_assignments_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_assignments
    ADD CONSTRAINT mentor_assignments_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: mentor_meetings mentor_meetings_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_meetings
    ADD CONSTRAINT mentor_meetings_faculty_id_fkey FOREIGN KEY (faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE RESTRICT;


--
-- Name: mentor_meetings mentor_meetings_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.mentor_meetings
    ADD CONSTRAINT mentor_meetings_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: non_teaching_staff non_teaching_staff_staff_dept_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.non_teaching_staff
    ADD CONSTRAINT non_teaching_staff_staff_dept_id_fkey FOREIGN KEY (staff_dept_id) REFERENCES public.staff_departments(staff_dept_id) ON DELETE SET NULL;


--
-- Name: notifications notifications_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: parents parents_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.parents
    ADD CONSTRAINT parents_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: placement_drives placement_drives_coordinator_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placement_drives
    ADD CONSTRAINT placement_drives_coordinator_id_fkey FOREIGN KEY (coordinator_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: placement_drives placement_drives_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placement_drives
    ADD CONSTRAINT placement_drives_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE SET NULL;


--
-- Name: placements placements_drive_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placements
    ADD CONSTRAINT placements_drive_id_fkey FOREIGN KEY (drive_id) REFERENCES public.placement_drives(drive_id) ON DELETE SET NULL;


--
-- Name: placements placements_recorded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placements
    ADD CONSTRAINT placements_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: placements placements_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.placements
    ADD CONSTRAINT placements_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE RESTRICT;


--
-- Name: programs programs_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.programs
    ADD CONSTRAINT programs_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: request_approvals request_approvals_approver_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_approvals
    ADD CONSTRAINT request_approvals_approver_faculty_id_fkey FOREIGN KEY (approver_faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: request_approvals request_approvals_approver_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_approvals
    ADD CONSTRAINT request_approvals_approver_user_id_fkey FOREIGN KEY (approver_user_id) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: request_approvals request_approvals_request_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.request_approvals
    ADD CONSTRAINT request_approvals_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.requests(request_id) ON DELETE CASCADE;


--
-- Name: requests requests_request_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.requests
    ADD CONSTRAINT requests_request_type_id_fkey FOREIGN KEY (request_type_id) REFERENCES public.request_types(request_type_id) ON DELETE RESTRICT;


--
-- Name: requests requests_requester_faculty_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.requests
    ADD CONSTRAINT requests_requester_faculty_id_fkey FOREIGN KEY (requester_faculty_id) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: requests requests_requester_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.requests
    ADD CONSTRAINT requests_requester_student_id_fkey FOREIGN KEY (requester_student_id) REFERENCES public.students(library_id) ON DELETE SET NULL;


--
-- Name: sections sections_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: sections sections_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sections
    ADD CONSTRAINT sections_semester_id_fkey FOREIGN KEY (semester_id) REFERENCES public.semesters(semester_id) ON DELETE RESTRICT;


--
-- Name: settings settings_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: student_parents student_parents_parent_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_parents
    ADD CONSTRAINT student_parents_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES public.parents(parent_id) ON DELETE CASCADE;


--
-- Name: student_parents student_parents_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_parents
    ADD CONSTRAINT student_parents_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: student_risk_records student_risk_records_identified_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_risk_records
    ADD CONSTRAINT student_risk_records_identified_by_fkey FOREIGN KEY (identified_by) REFERENCES public.faculty(faculty_id) ON DELETE SET NULL;


--
-- Name: student_risk_records student_risk_records_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_risk_records
    ADD CONSTRAINT student_risk_records_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: student_transfers student_transfers_new_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_new_department_id_fkey FOREIGN KEY (new_department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: student_transfers student_transfers_new_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_new_program_id_fkey FOREIGN KEY (new_program_id) REFERENCES public.programs(program_id) ON DELETE RESTRICT;


--
-- Name: student_transfers student_transfers_new_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_new_section_id_fkey FOREIGN KEY (new_section_id) REFERENCES public.sections(section_id) ON DELETE RESTRICT;


--
-- Name: student_transfers student_transfers_new_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_new_semester_id_fkey FOREIGN KEY (new_semester_id) REFERENCES public.semesters(semester_id) ON DELETE RESTRICT;


--
-- Name: student_transfers student_transfers_old_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_old_department_id_fkey FOREIGN KEY (old_department_id) REFERENCES public.departments(department_id) ON DELETE SET NULL;


--
-- Name: student_transfers student_transfers_old_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_old_program_id_fkey FOREIGN KEY (old_program_id) REFERENCES public.programs(program_id) ON DELETE SET NULL;


--
-- Name: student_transfers student_transfers_old_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_old_section_id_fkey FOREIGN KEY (old_section_id) REFERENCES public.sections(section_id) ON DELETE SET NULL;


--
-- Name: student_transfers student_transfers_old_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_old_semester_id_fkey FOREIGN KEY (old_semester_id) REFERENCES public.semesters(semester_id) ON DELETE SET NULL;


--
-- Name: student_transfers student_transfers_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.student_transfers
    ADD CONSTRAINT student_transfers_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(library_id) ON DELETE CASCADE;


--
-- Name: students students_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: students students_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(program_id) ON DELETE RESTRICT;


--
-- Name: students students_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_section_id_fkey FOREIGN KEY (section_id) REFERENCES public.sections(section_id) ON DELETE RESTRICT;


--
-- Name: students students_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_semester_id_fkey FOREIGN KEY (semester_id) REFERENCES public.semesters(semester_id) ON DELETE RESTRICT;


--
-- Name: subjects subjects_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(department_id) ON DELETE RESTRICT;


--
-- Name: subjects subjects_program_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_program_id_fkey FOREIGN KEY (program_id) REFERENCES public.programs(program_id) ON DELETE RESTRICT;


--
-- Name: subjects subjects_semester_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.subjects
    ADD CONSTRAINT subjects_semester_id_fkey FOREIGN KEY (semester_id) REFERENCES public.semesters(semester_id) ON DELETE RESTRICT;


--
-- Name: timetable timetable_class_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.timetable
    ADD CONSTRAINT timetable_class_id_fkey FOREIGN KEY (class_id) REFERENCES public.classes(class_id) ON DELETE RESTRICT;


--
-- Name: user_roles user_roles_assigned_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES public.users(user_id) ON DELETE SET NULL;


--
-- Name: user_roles user_roles_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE RESTRICT;


--
-- Name: user_roles user_roles_scope_department_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_scope_department_id_fkey FOREIGN KEY (scope_department_id) REFERENCES public.departments(department_id) ON DELETE SET NULL;


--
-- Name: user_roles user_roles_scope_section_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_scope_section_id_fkey FOREIGN KEY (scope_section_id) REFERENCES public.sections(section_id) ON DELETE SET NULL;


--
-- Name: user_roles user_roles_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_roles
    ADD CONSTRAINT user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(user_id) ON DELETE CASCADE;


--
-- Name: users users_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(role_id) ON DELETE SET NULL;


--
-- PostgreSQL database dump complete
--

\unrestrict wkDhQAQdPtBTcrCFZINaaXDKxx1kLlMxp22fsyFLU25zzS66xcPIyOUHNulsktB

