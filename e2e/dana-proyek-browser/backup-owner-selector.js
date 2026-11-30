'use strict';

/**
 * Pilih pemilik Dana Titipan yang masih mempunyai rekening sumber nyata.
 * Dipisahkan dari browser harness agar drift backup dapat diuji tanpa data pribadi.
 */
function selectOwnerWithAccount(owners, accounts) {
  const rows = Array.isArray(owners) ? owners : [];
  const accs = Array.isArray(accounts) ? accounts : [];
  for (const owner of rows) {
    if (!owner || owner.ownerId == null || String(owner.ownerId) === 'SELF' || !(Number(owner.akunTitipanTotal) > 0)) continue;
    const account = accs.find((acc) => acc && acc.id != null && Array.isArray(acc.owners)
      && acc.owners.some((row) => row && String(row.ownerId) === String(owner.ownerId)));
    if (account) return { id: String(owner.ownerId), name: String(owner.ownerName || owner.name || owner.ownerId), accountId: String(account.id) };
  }
  return null;
}

module.exports = { selectOwnerWithAccount };
