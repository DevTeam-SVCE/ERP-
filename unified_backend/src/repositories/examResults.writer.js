/**
 * The ONLY code path allowed to write exam_results (D5).
 *
 * University results come from the exam module (integration) or a controlled
 * admin import — faculty never type them into the ERP. The database enforces
 * this: trg_guard_exam_results (z_027) rejects any INSERT / UPDATE / DELETE on
 * exam_results unless the transaction has declared its writer with
 *   set_config('erp.exam_results_writer', 'exam_module' | 'admin_import', true)
 * and stamps that writer into exam_results.source.
 *
 * Usage (Phase 3 integration / import services):
 *   await withExamResultsWriter('exam_module', async (client) => {
 *     await client.query('INSERT INTO exam_results (...) VALUES (...)', [...]);
 *   }, { actorUserId });
 *
 * Follow-up (CHANGELOG_BACKEND.md): a separate PostgreSQL role that alone has
 * INSERT/UPDATE/DELETE on exam_results, used through its own pool.
 */

const { pool } = require('../config/db');

const WRITERS = Object.freeze(['exam_module', 'admin_import']);

/**
 * Run fn(client) inside a transaction declared as an exam_results writer.
 * The flag is transaction-local (set_config(..., true)), so it can never leak
 * to another request that later reuses the pooled connection.
 *
 * @param {'exam_module'|'admin_import'} writer
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @param {{ actorUserId?: number|null }} [opts]
 * @returns {Promise<T>}
 * @template T
 */
async function withExamResultsWriter(writer, fn, { actorUserId = null } = {}) {
  if (!WRITERS.includes(writer)) {
    throw new Error(`exam_results writer must be one of: ${WRITERS.join(', ')}`);
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('erp.exam_results_writer', $1, true)", [writer]);
    if (actorUserId != null) {
      await client.query("SELECT set_config('erp.actor_user_id', $1, true)", [String(actorUserId)]);
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { withExamResultsWriter, EXAM_RESULTS_WRITERS: WRITERS };
