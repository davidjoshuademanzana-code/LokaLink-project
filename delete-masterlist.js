const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const serviceAccount = require("./serviceAccountKey.json");

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();

async function deleteMasterlist() {
  const COLLECTION = "masterlist";
  const BATCH_SIZE = 500;
  let totalDeleted = 0;

  while (true) {
    const snapshot = await db.collection(COLLECTION).limit(BATCH_SIZE).get();

    if (snapshot.empty) break;

    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    totalDeleted += snapshot.docs.length;
    console.log(`Deleted ${totalDeleted} records so far...`);
  }

  console.log(`\nDone! All ${totalDeleted} records deleted from "${COLLECTION}" collection.`);
}

deleteMasterlist().catch((err) => {
  console.error("Delete failed:", err);
  process.exit(1);
});
