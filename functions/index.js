const { onRequest } = require("firebase-functions/v2/https");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const admin = require("firebase-admin");

admin.initializeApp();
const auth = getAuth();
const db = getFirestore();

exports.resetPassword = onRequest({ cors: true }, async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
  try {
    const { phone, newPassword } = req.body;
    if (!phone || !newPassword) return res.status(400).json({ error: 'Phone and new password are required' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const phoneMapping = await db.collection('phoneToEmail').doc(phone).get();
    if (!phoneMapping.exists) return res.status(404).json({ error: 'No account found with this phone number' });
    const userEmail = phoneMapping.data().email;
    if (!userEmail) return res.status(400).json({ error: 'No email associated with this account' });
    const userRecord = await auth.getUserByEmail(userEmail);
    await auth.updateUser(userRecord.uid, { password: newPassword });
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ error: error.message || 'Failed to reset password' });
  }
});

// Delete user account fully (Auth + Firestore) — called by admin
exports.deleteUserAccount = onRequest({ cors: true }, async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
  try {
    const { uid, email } = req.body;
    if (!uid && !email) return res.status(400).json({ error: 'uid or email required' });
    let userUid = uid;
    if (!userUid && email) {
      try {
        const userRecord = await auth.getUserByEmail(email);
        userUid = userRecord.uid;
      } catch(e) {
        return res.json({ success: true, message: 'No Auth account found, nothing to delete' });
      }
    }
    // Delete from Firebase Auth
    await auth.deleteUser(userUid);
    // Delete from Firestore
    try { await db.collection('users').doc(userUid).delete(); } catch(e) {}
    // Delete from requests
    const reqSnap = await db.collection('requests').where('uid', '==', userUid).get();
    const batch = db.batch();
    reqSnap.docs.forEach(d => batch.delete(d.ref));
    await batch.commit();
    res.json({ success: true, message: 'Account fully deleted' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: error.message || 'Failed to delete account' });
  }
});

// Check if email/phone is orphaned in Auth but not in Firestore
exports.checkOrphanedAuth = onRequest({ cors: true }, async (req, res) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }
  if (req.method !== 'POST') { res.status(405).json({ error: 'Method not allowed' }); return; }
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'email required' });
    // Check if email exists in Firebase Auth
    let authUser = null;
    try { authUser = await auth.getUserByEmail(email); } catch(e) {}
    if (!authUser) return res.json({ orphaned: false, exists: false });
    // Check if Firestore doc exists
    const firestoreSnap = await db.collection('users').doc(authUser.uid).get();
    if (!firestoreSnap.exists) {
      // Orphaned — delete from Auth and allow re-registration
      await auth.deleteUser(authUser.uid);
      return res.json({ orphaned: true, cleaned: true });
    }
    return res.json({ orphaned: false, exists: true });
  } catch (error) {
    console.error('Orphan check error:', error);
    res.status(500).json({ error: error.message });
  }
});
