// Writes down who did what, for the admin's Activity page.
import { query } from './db.js';

export async function log(user, text) {
  await query('INSERT INTO activity_log (user_id, text) VALUES (?, ?)', [user.id, text.slice(0, 500)]);
}
