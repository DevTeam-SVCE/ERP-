// Demo accounts. Replace with a real backend login later.
// The role decides which portal opens after login.
export const ACCOUNTS = [
  { email: "cr@svcengg.edu.in", password: "Cr@12345", role: "cr" },
  { email: "1ve24cs080@svcengg.edu.in", password: "Cr@12345", role: "cr" },
  { email: "labtech@svcengg.edu.in", password: "Lab@12345", role: "lab" },
  { email: "md@svcengg.edu.in", password: "Md@12345", role: "md" },
  { email: "dean@svcengg.edu.in", password: "Dean@12345", role: "dean" },
  { email: "faculty@svcengg.edu.in", password: "Faculty@12345", role: "faculty" },
  { email: "ananya.rao@svce.ac.in", password: "Faculty@12345", role: "faculty" },
  { email: "student@svcengg.edu.in", password: "Student@12345", role: "student" },
  { email: "nisarga.l@svce.ac.in", password: "Student@12345", role: "student" },
  { email: "principal@svcengg.edu.in", password: "Principal@12345", role: "principal" },
  { email: "principal@svce.edu.in", password: "Principal@12345", role: "principal" },
];

// Where each role lands after login.
export const HOME = { cr: "/", lab: "/lab", md: "/md", dean: "/dean", faculty: "/faculty", student: "/student", principal: "/principal" };
export const homeFor = (role) => HOME[role] || "/login";

// Passwords changed from the Change Password screen are remembered in this browser (demo only).
const KEY = "erp-pw";
const overrides = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
};

export function authenticate(email, password) {
  const e = email.trim().toLowerCase();
  const acc = ACCOUNTS.find((a) => a.email === e);
  if (!acc) return null;
  return (overrides()[e] ?? acc.password) === password ? acc : null;
}

export function updatePassword(email, newPassword) {
  const e = email.trim().toLowerCase();
  const role = ACCOUNTS.find((a) => a.email === e)?.role;
  const next = overrides();
  ACCOUNTS.filter((a) => a.role === role).forEach((a) => { next[a.email] = newPassword; });
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}
