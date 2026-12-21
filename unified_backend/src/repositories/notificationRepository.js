/**
 * The caller's own notifications (any portal). Always filtered by user_id.
 */

const { query } = require('../config/db');

async function list(userId, { page, pageSize, unreadOnly }) {
  const { rows } = await query(
    `SELECT notification_id, title, message, read_status, category, entity_type, entity_id, created_at,
            COUNT(*) OVER () AS total
       FROM notifications
      WHERE user_id = $1 AND ($2::boolean IS NOT TRUE OR read_status = 'Unread')
      ORDER BY created_at DESC, notification_id DESC
      LIMIT $3 OFFSET $4`,
    [userId, !!unreadOnly, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

async function unreadCount(userId) {
  const { rows } = await query(
    "SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND read_status = 'Unread'",
    [userId],
  );
  return rows[0].n;
}

/** Marks the given ids (or all, when ids is null) read; only the caller's own rows. */
async function markRead(userId, ids) {
  const { rowCount } = await query(
    `UPDATE notifications SET read_status = 'Read'
      WHERE user_id = $1 AND read_status = 'Unread'
        AND ($2::bigint[] IS NULL OR notification_id = ANY($2::bigint[]))`,
    [userId, ids],
  );
  return rowCount;
}

async function audit(userId, action, details) {
  await query(
    `INSERT INTO audit_logs (user_id, action, module, record_id, new_value)
     VALUES ($1, $2, 'notifications', $3, $4::jsonb)`,
    [userId, action, String(userId), JSON.stringify(details || {})],
  );
}

module.exports = { list, unreadCount, markRead, audit };
