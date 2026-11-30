const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const serviceAccount = require("./serviceAccountKey.json");

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();

async function deleteCollection(collectionName) {
  const BATCH_SIZE = 500;
  let totalDeleted = 0;

  while (true) {
    const snapshot = await db.collection(collectionName).limit(BATCH_SIZE).get();
    if (snapshot.empty) break;

    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

    totalDeleted += snapshot.docs.length;
    console.log(`Deleted ${totalDeleted} from "${collectionName}"...`);
  }

  console.log(`Done! "${collectionName}" cleared.`);
}

async function main() {
  await deleteCollection('requests');
  await deleteCollection('tracking');
  await deleteCollection('users');
  console.log('\nAll collections cleared!');
}

main().catch(console.error);
