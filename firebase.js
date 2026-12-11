import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

const firebaseConfig = {
    apiKey: "AIzaSyB8Vc5HV8LYhn8ziNnO1EGLeR5wqUnuPKk",
    authDomain: "lokalink-project.firebaseapp.com",
    projectId: "lokalink-project",
    storageBucket: "lokalink-project.firebasestorage.app",
    messagingSenderId: "555186914537",
    appId: "1:555186914537:web:76dc076f8bcaca787bdc78",
    measurementId: "G-KWJVJQDT0B"
};

const isFirebaseConfigured = !Object.values(firebaseConfig).some(function (v) { return String(v).indexOf('PASTE_') === 0; });

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Admin portal uses its own app instance so staff and resident logins don't sign each other out.
const adminApp = initializeApp(firebaseConfig, "admin");
const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);

export { app, db, auth, adminApp, adminDb, adminAuth, isFirebaseConfigured };
