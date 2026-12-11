const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const serviceAccount = require("./serviceAccountKey.json");

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();

async function check() {
  // Search for MERLYN by firstName only
  const snap1 = await db.collection("masterlist")
    .where("firstName", "==", "MERLYN")
    .get();
  console.log("firstName=MERLYN count:", snap1.size);
  snap1.forEach(doc => console.log("  ", JSON.stringify(doc.data())));

  // Search by lastName only
  const snap2 = await db.collection("masterlist")
    .where("lastName", "==", "ABONADO")
    .get();
  console.log("\nlastName=ABONADO count:", snap2.size);
  snap2.forEach(doc => console.log("  ", JSON.stringify(doc.data())));

  // Search by precinct only
  const snap3 = await db.collection("masterlist")
    .where("precinct", "==", "0126A")
    .limit(3)
    .get();
  console.log("\nprecinct=0126A count:", snap3.size);
  snap3.forEach(doc => console.log("  ", JSON.stringify(doc.data())));
}

check().catch(console.error);
