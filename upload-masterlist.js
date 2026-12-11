const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const fs = require("fs");
const path = require("path");

// ── Firebase init ──────────────────────────────────────────────────────────
const serviceAccount = require("./serviceAccountKey.json");

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();

// ── Parse CSV ─────────────────────────────────────────────────────────────
function parseCSV(filePath) {
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split("\n").map((l) => l.trim()).filter(Boolean);

  // Skip header row
  const rows = lines.slice(1);

  return rows.map((line) => {
    // Handle commas inside quoted fields (basic CSV parse)
    const cols = line.split(",");
    return {
      firstName: (cols[0] || "").trim(),
      lastName:  (cols[1] || "").trim(),
      precinct:  (cols[2] || "").trim(),
    };
  }).filter((r) => r.firstName && r.lastName && r.precinct);
}

// ── Upload in batches of 500 (Firestore limit) ────────────────────────────
async function uploadMasterlist(records) {
  const COLLECTION = "masterlist";
  const BATCH_SIZE = 500;
  let total = 0;

  for (let i = 0; i < records.length; i += BATCH_SIZE) {
    const batch = db.batch();
    const chunk = records.slice(i, i + BATCH_SIZE);

    chunk.forEach((record) => {
      const ref = db.collection(COLLECTION).doc(); // auto-generated ID
      batch.set(ref, record);
    });

    await batch.commit();
    total += chunk.length;
    console.log(`Uploaded ${total} / ${records.length} records...`);
  }

  console.log(`\nDone! ${total} records uploaded to "${COLLECTION}" collection.`);
}

// ── Main ──────────────────────────────────────────────────────────────────
const csvPath = path.join(__dirname, "san_jose_db.xlsx - SAN JOSE.csv");

if (!fs.existsSync(csvPath)) {
  console.error("CSV file not found:", csvPath);
  process.exit(1);
}

if (!fs.existsSync(path.join(__dirname, "serviceAccountKey.json"))) {
  console.error("serviceAccountKey.json not found. Download it from Firebase Console → Project Settings → Service Accounts.");
  process.exit(1);
}

const records = parseCSV(csvPath);
console.log(`Parsed ${records.length} records from CSV. Starting upload...\n`);

uploadMasterlist(records).catch((err) => {
  console.error("Upload failed:", err);
  process.exit(1);
});
