/**
 * Lists portal accounts that share an email or mobile number.
 *
 *   mongosh "<connection string>" scripts/user-duplicates.mongosh.js
 *
 * This only reads. Decide which account to keep, then delete the others in
 * User Management. Once none are left, run it again with APPLY to normalize
 * old emails and mobiles and create the unique indexes:
 *
 *   mongosh "<connection string>" --eval "var APPLY = true" scripts/user-duplicates.mongosh.js
 */
const apply = typeof APPLY !== 'undefined' && APPLY === true;

// Same rules as normalizeEmail() and normalizeIndianMobile() on the server
const cleanEmail = (v) => String(v ?? '').trim().toLowerCase();
const cleanMobile = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) return d.slice(2);
  if (d.length === 11 && d.startsWith('0')) return d.slice(1);
  return d;
};

const users = db.users
  .find({}, { fullName: 1, email: 1, phoneNumber: 1, role: 1, createdAt: 1 })
  .sort({ _id: 1 })
  .toArray();

let duplicates = 0;
for (const [label, keyOf] of [
  ['email', (u) => cleanEmail(u.email)],
  ['mobile', (u) => cleanMobile(u.phoneNumber)],
]) {
  const groups = {};
  for (const u of users) (groups[keyOf(u)] ??= []).push(u);
  for (const [key, group] of Object.entries(groups)) {
    if (group.length < 2) continue;
    duplicates++;
    print(`\nSame ${label}: ${key}`);
    group.forEach((u, i) =>
      print(
        `  ${u._id}  ${u.role}  ${u.fullName}  ${u.email}  ${u.phoneNumber}` +
          `  created ${u.createdAt?.toISOString?.() ?? '-'}` +
          (i === 0 ? '  <- login uses this one' : ''),
      ),
    );
  }
}
print(`\n${users.length} accounts, ${duplicates} duplicate groups.`);

if (apply && duplicates > 0) {
  print('Nothing changed: resolve the duplicates above first.');
} else if (apply) {
  let changed = 0;
  for (const u of users) {
    const email = cleanEmail(u.email);
    const phoneNumber = cleanMobile(u.phoneNumber);
    if (email !== u.email || phoneNumber !== u.phoneNumber) {
      db.users.updateOne({ _id: u._id }, { $set: { email, phoneNumber } });
      changed++;
    }
  }
  // Same definitions as user.entity.ts
  db.users.createIndex(
    { email: 1 },
    { unique: true, collation: { locale: 'en', strength: 2 } },
  );
  db.users.createIndex({ phoneNumber: 1 }, { unique: true });
  print(`Normalized ${changed} accounts. Unique indexes are active.`);
}
