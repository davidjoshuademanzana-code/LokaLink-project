const express = require('express');
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const cors = require('cors');

initializeApp({
  credential: cert(JSON.parse(process.env.SERVICE_ACCOUNT_KEY)),
});

const auth = getAuth();
const db = getFirestore();

const app = express();
app.use(cors({
  origin: ['https://lokalink-project.web.app', 'https://lokalink---san-jose.web.app', 'http://localhost:5000', 'http://127.0.0.1:5000'],
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type']
}));
app.use(express.json());

app.post('/api/reset-password', async (req, res) => {
  try {
    const { phone, newPassword } = req.body;

    if (!phone || !newPassword) {
      return res.status(400).json({ error: 'Phone and new password are required' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const usersSnap = await db.collection('users').where('phone', '==', phone).limit(1).get();

    if (usersSnap.empty) {
      return res.status(404).json({ error: 'No account found with this phone number' });
    }

    const userEmail = usersSnap.docs[0].data().loginEmail;

    if (!userEmail) {
      return res.status(400).json({ error: 'No email associated with this account' });
    }

    const userRecord = await auth.getUserByEmail(userEmail);
    await auth.updateUser(userRecord.uid, { password: newPassword });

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
