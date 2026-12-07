require("dotenv").config();

const express = require("express");
const cron = require("node-cron");
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_KEY = process.env.TORN_API_KEY;
const PLAYER_ID = "3457222";
const TEMPLATE_PATH = path.join(__dirname, "assets", "template.webp");
const OUTPUT_PATH = path.join(__dirname, "public", "aeb-profile.png");
const PUBLIC_DIR = path.join(__dirname, "public");
const CRON_EXPRESSION = "0 1 * * *"; // 01:00 TCT; TCT is UTC.

fs.mkdirSync(PUBLIC_DIR, { recursive: true });

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function getLastAction() {
  if (!API_KEY) throw new Error("TORN_API_KEY is missing.");

  const url = new URL(`https://api.torn.com/user/${PLAYER_ID}`);
  url.searchParams.set("selections", "profile");
  url.searchParams.set("key", API_KEY);

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Torn API HTTP ${response.status}`);

  const data = await response.json();
  if (data.error) {
    throw new Error(`Torn API error ${data.error.code}: ${data.error.error}`);
  }

  const relative = data.last_action && data.last_action.relative;
  if (!relative) throw new Error("Torn API response did not include last_action.relative.");
  return relative;
}

async function updateImage() {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error("Missing assets/template.png. Add the 708x531 profile screenshot to the assets folder.");
  }

  const lastAction = await getLastAction();
  const meta = await sharp(TEMPLATE_PATH).metadata();
  const width = meta.width;
  const height = meta.height;

  // Calibrated for the supplied 708x531 screenshot.
  // This rectangle covers only the Last action value cell.
  const box = {
    left: Math.round(width * 0.382),
    top: Math.round(height * 0.865),
    width: Math.round(width * 0.39),
    height: Math.round(height * 0.055)
  };

  const svg = Buffer.from(`
    <svg width="${box.width}" height="${box.height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="100%" height="100%" fill="#303030"/>
      <text x="10" y="21" font-family="Arial, Helvetica, sans-serif"
            font-size="12" fill="#e6e6e6">${escapeXml(lastAction)}</text>
    </svg>
  `);

  await sharp(TEMPLATE_PATH)
    .composite([{ input: svg, left: box.left, top: box.top }])
    .png()
    .toFile(OUTPUT_PATH);

  fs.writeFileSync(
    path.join(PUBLIC_DIR, "status.json"),
    JSON.stringify({
      playerId: PLAYER_ID,
      lastAction,
      updatedAt: new Date().toISOString()
    }, null, 2)
  );

  console.log(`[${new Date().toISOString()}] Updated Last action: ${lastAction}`);
  return lastAction;
}

app.use(express.static(PUBLIC_DIR));

app.get("/", (_req, res) => {
  res.type("text").send("Aeb Updater is running. Generated image: /aeb-profile.png");
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, playerId: PLAYER_ID, schedule: "Daily at 01:00 TCT (UTC)" });
});

app.get("/update-now", async (_req, res) => {
  try {
    const lastAction = await updateImage();
    res.json({ ok: true, lastAction });
  } catch (error) {
    console.error(error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

if (process.argv.includes("--update-now")) {
  updateImage()
    .then(() => process.exit(0))
    .catch(error => {
      console.error(error);
      process.exit(1);
    });
} else {
  updateImage().catch(error => console.error("Initial image update failed:", error.message));

  cron.schedule(CRON_EXPRESSION, () => {
    updateImage().catch(error => console.error("Scheduled update failed:", error.message));
  }, { timezone: "Etc/UTC" });

  app.listen(PORT, () => {
    console.log(`Aeb Updater listening on port ${PORT}`);
    console.log("Daily refresh scheduled for 01:00 TCT (UTC).");
  });
}
