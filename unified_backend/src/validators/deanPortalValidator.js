const { param, query } = require('express-validator');

const year = query('academicYear').optional().matches(/^\d{4}-\d{2}$/).withMessage('Use an academic year like 2026-27');
const paging = [query('page').optional().isInt({ min: 1, max: 10000 }).toInt(), query('pageSize').optional().isInt({ min: 1, max: 200 }).toInt()];
const dept = query('departmentId').optional().isInt({ min: 1 }).toInt();

module.exports = {
  dashboard: [year],
  department: [param('departmentId').isInt({ min: 1 }).toInt(), year],
  section: [param('sectionId').isInt({ min: 1 }).toInt(), year],
  workflows: [year, dept, ...paging,
    query('status').optional().isIn(['open', 'submitted_to_hod', 'returned_to_class_teacher', 'approved', 'reopened']),
    query('kind').optional().isIn(['IA', 'ATTENDANCE'])],
  eligibility: [year, dept, ...paging, query('sectionId').optional().isInt({ min: 1 }).toInt(),
    query('result').optional().isIn(['Eligible', 'Condonation', 'Not Eligible', 'Not Eligible – non-academic hold', 'Marks pending'])],
  results: [year, dept, query('groupBy').optional().isIn(['department', 'semester', 'subject'])],
};
