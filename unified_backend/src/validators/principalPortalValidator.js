const { param, query } = require('express-validator');

const year = query('academicYear').optional().matches(/^\d{4}-\d{2}$/).withMessage('Use an academic year like 2026-27');
const dept = query('departmentId').optional().isInt({ min: 1 }).toInt();
const paging = [query('page').optional().isInt({ min: 1, max: 10000 }).toInt(), query('pageSize').optional().isInt({ min: 1, max: 200 }).toInt()];

module.exports = {
  year: [year],
  department: [param('departmentId').isInt({ min: 1 }).toInt(), year],
  fees: [year, dept, query('groupBy').optional().isIn(['department', 'program', 'head'])],
  defaulters: [year, dept, ...paging, query('minOverdue').optional().isFloat({ min: 0, max: 1e10 }).toFloat()],
};
