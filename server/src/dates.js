// Dates are plain 'YYYY-MM-DD' strings, so they can be compared with < and >.

// Today's date at the school, wherever the server is running.
export function today() {
  const timeZone = process.env.SCHOOL_TIMEZONE || 'Asia/Kolkata';
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

// The time at the school as 'HH:MM', which can also be compared with < and >.
export function timeNow() {
  const timeZone = process.env.SCHOOL_TIMEZONE || 'Asia/Kolkata';
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(new Date());
}

// 1 = Monday to 7 = Sunday.
export function weekdayOf(date) {
  return new Date(date).getUTCDay() || 7;
}
