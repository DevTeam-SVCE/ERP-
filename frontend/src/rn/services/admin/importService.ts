// @ts-nocheck
import axiosInstance from '../../api/axiosInstance';

// Bulk import through POST /api/admin/imports/:kind (CSV or XLSX, first row =
// headers). The backend checks every row first and writes all rows or none.
//   dryRun: true  → only check; the answer lists the errors per row
//   dryRun: false → import (fails with IMPORT_HAS_ERRORS and nothing written
//                   when any row is wrong)
// kind: 'students' | 'faculty' | 'parents'

// Columns the backend reads (adminPortalService SPECS / REQUIRED), with one
// example row each, for the "Download template" button.
export const IMPORT_TEMPLATES = {
  students: {
    columns: ['libraryId', 'usn', 'name', 'gender', 'email', 'phone', 'programCode', 'departmentCode',
      'semester', 'section', 'academicYear', 'admissionYear', 'admissionQuota'],
    required: ['libraryId', 'name', 'gender', 'programCode', 'departmentCode', 'semester', 'section', 'academicYear'],
    example: ['1sv25ec001', '1SV25EC001', 'Shivani Rao', 'Female', 'shivani@example.com', '9876543210', 'BE', 'ECE',
      '1', 'A', '2025-26', '2025-26', 'KCET'],
    notes: 'gender: Male / Female / Other · programCode: BE, MCA, MBA, MTECH · departmentCode: CSE, CSE-AI, CSE-DS, CSE-CY, ISE, ECE, CIVIL, MECHANICAL · section: A, B … · academicYear like 2025-26 · admissionQuota: KCET, COMEDK, Management, NRI, SNQ, Lateral, Other',
  },
  faculty: {
    columns: ['employeeId', 'name', 'email', 'phone', 'designation', 'departmentCode', 'username'],
    required: ['employeeId', 'name', 'email', 'designation', 'departmentCode'],
    example: ['ECE-F10', 'Dr. Meera Iyer', 'meera.iyer@svce.edu', '9845012345', 'Assistant Professor', 'ECE', 'meera.iyer'],
    notes: 'departmentCode: CSE, CSE-AI, CSE-DS, CSE-CY, ISE, ECE, CIVIL, MECHANICAL · username is optional (default: employeeId in lower case) · logins are created from Accounts afterwards',
  },
};

const csvCell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export const templateCsv = (kind) => {
  const t = IMPORT_TEMPLATES[kind];
  return [t.columns, t.example].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';
};

export const importFile = async (kind, file, { dryRun }) => {
  const form = new FormData();
  form.append('file', file, file.name);
  // Content-Type left to the browser so the multipart boundary is set.
  return axiosInstance.post(`/admin/imports/${kind}${dryRun ? '?dryRun=true' : ''}`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  });
};
