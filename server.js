import express from "express";
import cors from "cors";
import vision from "@google-cloud/vision";

const app = express();

// Allow your Expo app to call this
app.use(cors());
app.use(express.json({ limit: "10mb" })); // base64 images can be large

// We store the service account JSON in an env var on Render
const rawCreds = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
if (!rawCreds) {
  console.error("Missing GOOGLE_SERVICE_ACCOUNT_JSON env var.");
}

let client = null;
function getClient() {
  if (client) return client;
  if (!rawCreds) throw new Error("OCR server not configured: missing credentials env var.");

  const creds = JSON.parse(rawCreds);

  // Create Vision client using explicit credentials (no file needed)
  client = new vision.ImageAnnotatorClient({
    credentials: {
      client_email: creds.client_email,
      private_key: creds.private_key,
    },
    projectId: creds.project_id,
  });

  return client;
}

app.get("/healthz", (_req, res) => res.json({ ok: true }));

app.post("/ocr", async (req, res) => {
  try {
    const { imageBase64 } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return res.status(400).json({ error: "Missing imageBase64" });
    }

    // Vision wants bytes; client lib accepts {image: {content: base64}}
    const c = getClient();
    const [result] = await c.textDetection({
      image: { content: imageBase64 },
    });

    // Prefer fullTextAnnotation when available
    const text =
      result?.fullTextAnnotation?.text ||
      (result?.textAnnotations?.[0]?.description ?? "");

    res.json({ text: text || "" });
  } catch (err) {
    console.error("OCR error:", err);
    res.status(500).json({ error: err?.message || "OCR failed" });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log("OCR server listening on", port));
