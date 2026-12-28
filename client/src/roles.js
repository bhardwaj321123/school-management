// The same groups as in server/src/middleware/auth.js. Here they only decide what is shown.
export const isStaff = (user) => ['admin', 'principal', 'teacher'].includes(user.role);
export const isLeader = (user) => ['admin', 'principal'].includes(user.role);
export const canEdit = (user) => ['admin', 'teacher'].includes(user.role);
