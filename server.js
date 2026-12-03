const express = require('express');
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const cors = require('cors');

const serviceAccount = require("./serviceAccountKey.json");

console.log('Initializing Firebase Admin with service account...');

// Initialize Firebase Admin (same as check-masterlist.js)
initializeApp({
  credential: cert(serviceAccount),
});

console.log('Firebase Admin initialized successfully');

const auth = getAuth();
const db = getFirestore();

console.log('Auth and Firestore instances created');

const app = express();
app.use(cors());
app.use(express.json());

// Password reset endpoint
app.post('/api/reset-password', async (req, res) => {
  try {
    console.log('Password reset request received:', req.body);
    const { phone, newPassword } = req.body;

    if (!phone || !newPassword) {
      console.log('Missing phone or password');
      return res.status(400).json({ error: 'Phone and new password are required' });
    }

    if (newPassword.length < 8) {
      console.log('Password too short');
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    console.log('Looking up phone mapping for:', phone);
    // Find user by phone number
    const phoneMapping = await db.collection('phoneToEmail').doc(phone).get();

    if (!phoneMapping.exists) {
      console.log('Phone mapping not found');
      return res.status(404).json({ error: 'No account found with this phone number' });
    }

    const userEmail = phoneMapping.data().email;
    console.log('Found email:', userEmail);

    if (!userEmail) {
      console.log('No email in phone mapping');
      return res.status(400).json({ error: 'No email associated with this account' });
    }

    console.log('Getting user by email:', userEmail);
    // Get user by email
    const userRecord = await auth.getUserByEmail(userEmail);
    console.log('Found user:', userRecord.uid);

    console.log('Updating password for user:', userRecord.uid);
    // Update user password using admin SDK
    await auth.updateUser(userRecord.uid, {
      password: newPassword
    });

    console.log('Password updated successfully');
    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Password reset error:', error);
    res.status(500).json({ error: error.message || 'Failed to reset password' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
