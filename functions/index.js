const { onRequest } = require("firebase-functions/v2/https");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const admin = require("firebase-admin");

admin.initializeApp();
const auth = getAuth();
const db = getFirestore();

exports.resetPassword = onRequest({ cors: true }, async (req, res) => {
  // Set CORS headers
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    const { phone, newPassword } = req.body;

    if (!phone || !newPassword) {
      return res.status(400).json({ error: 'Phone and new password are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    // Find user by phone number
    const phoneMapping = await db.collection('phoneToEmail').doc(phone).get();

    if (!phoneMapping.exists) {
      return res.status(404).json({ error: 'No account found with this phone number' });
    }

    const userEmail = phoneMapping.data().email;

    if (!userEmail) {
      return res.status(400).json({ error: 'No email associated with this account' });
    }

    // Get user by email
    const userRecord = await auth.getUserByEmail(userEmail);

    // Update user password using admin SDK
    await auth.updateUser(userRecord.uid, {
      password: newPassword
    });

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ error: error.message || 'Failed to reset password' });
  }
});
