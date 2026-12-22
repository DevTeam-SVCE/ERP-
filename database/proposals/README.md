# Proposals — not applied

SQL here is **never run by the bootstrap** (it reads `database/migrations`
only). A proposal is copied into `database/migrations` as the next
`z_0NN_…` file once approved.

| File | What | Check first |
|---|---|---|
| `normalise_student_academic_year.sql` | `students.academic_year` → `YYYY-YY` where there is one reading ("2024-2025" → "2024-25", "26-27" → "2026-27"); old values kept in `student_academic_year_fixes` (undo); the rest listed for a person; `CHECK … NOT VALID` for new writes. | `npm run check:academic-year` (read-only) lists what it would change. The admin student form must send `YYYY-YY` first. |
