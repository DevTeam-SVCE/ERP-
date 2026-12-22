const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n) => String(n).padStart(2, '0');

export const TODAY = '2026-11-02';
export const parseDate = (s) => new Date(`${s}T00:00:00`);
export const fmtShort = (s) => {
  const d = parseDate(s);
  return `${DAYS[d.getDay()]}, ${pad(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtDM = (s) => {
  const d = parseDate(s);
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]}`;
};
export const fmtDMY = (s) => `${fmtDM(s)} ${parseDate(s).getFullYear()}`;
export const weekday = (s) => (s ? DAYS_FULL[parseDate(s).getDay()] : '');

const minutesFor = (remind) => {
  const n = parseInt(remind, 10) || 0;
  if (/day/i.test(remind)) return n * 1440;
  if (/hour/i.test(remind)) return n * 60;
  return n;
};
export const reminderAt = (date, time, remind) => {
  if (!date || !time) return '';
  const d = new Date(`${date}T${time}`);
  d.setMinutes(d.getMinutes() - minutesFor(remind));
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const shortChannel = (c) => c.replace(' notification', '');

export const relLabel = (date) => {
  const diff = Math.round((parseDate(date) - parseDate(TODAY)) / 86400000);
  if (diff === 0) return 'Due today';
  if (diff === 1) return 'Due tomorrow';
  if (diff > 1) return `Due in ${diff} days`;
  return `${Math.abs(diff)} days overdue`;
};
export const clock12 = () => {
  const d = new Date();
  const h = d.getHours();
  return `${pad(h % 12 || 12)}:${pad(d.getMinutes())} ${h >= 12 ? 'PM' : 'AM'}`;
};
