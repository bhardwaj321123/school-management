// Average stars, shown only when enough people have rated.
import { query } from './db.js';

// With one or two ratings, an average would give away what one person chose.
export const MIN_RATINGS = 3;

// Returns a Map: user id -> { stars, count }. People with too few ratings are left out.
// A parent's score for their own child is saved but not counted.
export async function averageStars(userIds) {
  if (userIds.length === 0) return new Map();
  const rows = await query(
    `SELECT r.about_id, CAST(ROUND(AVG(r.stars), 1) AS DOUBLE) AS stars, COUNT(DISTINCT r.author_id) AS count
     FROM ratings r
     LEFT JOIN parent_students own ON own.parent_id = r.author_id AND own.student_id = r.about_id
     WHERE own.parent_id IS NULL AND r.about_id IN (${userIds.map(() => '?').join(', ')})
     GROUP BY r.about_id
     HAVING count >= ?`,
    [...userIds, MIN_RATINGS]
  );
  return new Map(rows.map(({ about_id: id, stars, count }) => [id, { stars, count }]));
}
