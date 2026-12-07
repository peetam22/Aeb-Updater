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


function renderBitmapText(value, scale = 1.5) {
  const glyphs = {
    "0":["01110","10001","10011","10101","11001","10001","01110"],"1":["00100","01100","00100","00100","00100","00100","01110"],
    "2":["01110","10001","00001","00010","00100","01000","11111"],"3":["11110","00001","00001","01110","00001","00001","11110"],
    "4":["00010","00110","01010","10010","11111","00010","00010"],"5":["11111","10000","10000","11110","00001","00001","11110"],
    "6":["01110","10000","10000","11110","10001","10001","01110"],"7":["11111","00001","00010","00100","01000","01000","01000"],
    "8":["01110","10001","10001","01110","10001","10001","01110"],"9":["01110","10001","10001","01111","00001","00001","01110"],
    "a":["00000","01110","00001","01111","10001","10011","01101"],"b":["10000","10000","10110","11001","10001","10001","11110"],
    "c":["00000","01110","10001","10000","10000","10001","01110"],"d":["00001","00001","01101","10011","10001","10001","01111"],
    "e":["00000","01110","10001","11111","10000","10001","01110"],"f":["00110","01001","01000","11100","01000","01000","01000"],
    "g":["00000","01111","10001","10001","01111","00001","01110"],"h":["10000","10000","10110","11001","10001","10001","10001"],
    "i":["00100","00000","01100","00100","00100","00100","01110"],"j":["00010","00000","00110","00010","00010","10010","01100"],
    "k":["10000","10000","10010","10100","11000","10100","10010"],"l":["01100","00100","00100","00100","00100","00100","01110"],
    "m":["00000","11010","10101","10101","10101","10101","10101"],"n":["00000","10110","11001","10001","10001","10001","10001"],
    "o":["00000","01110","10001","10001","10001","10001","01110"],"p":["00000","11110","10001","10001","11110","10000","10000"],
    "q":["00000","01111","10001","10001","01111","00001","00001"],"r":["00000","10110","11001","10000","10000","10000","10000"],
    "s":["00000","01111","10000","01110","00001","00001","11110"],"t":["01000","01000","11100","01000","01000","01001","00110"],
    "u":["00000","10001","10001","10001","10001","10011","01101"],"v":["00000","10001","10001","10001","10001","01010","00100"],
    "w":["00000","10001","10001","10101","10101","10101","01010"],"x":["00000","10001","01010","00100","01010","10001","10001"],
    "y":["00000","10001","10001","10001","01111","00001","01110"],"z":["00000","11111","00010","00100","01000","10000","11111"],
    ".":["00000","00000","00000","00000","00000","00110","00110"],":":["00000","00110","00110","00000","00110","00110","00000"],
    "-":["00000","00000","00000","11111","00000","00000","00000"]," ":["00000","00000","00000","00000","00000","00000","00000"]
  };
  let x = 0;
  const rects = [];
  for (const char of String(value).toLowerCase()) {
    const glyph = glyphs[char] || glyphs[" "];
    for (let row = 0; row < 7; row++) for (let col = 0; col < 5; col++) {
      if (glyph[row][col] === "1") rects.push(`<rect x="${(x + col) * scale}" y="${row * scale}" width="${scale}" height="${scale}"/>`);
    }
    x += 6;
  }
  return rects.join("");
}

async function updateImage() {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error("Missing assets/template.webp. Add the original profile screenshot to the assets folder.");
  }

  const lastAction = await getLastAction();
  const meta = await sharp(TEMPLATE_PATH).metadata();
  const width = meta.width;
  const height = meta.height;

  // Calibrated for the actual 395x375 template.webp.
  // Cover only the value portion of the Last action row.
  const box = {
    left: 114,
    top: 343,
    width: Math.max(1, width - 119),
    height: 24
  };

  const svg = Buffer.from(`
    <svg width="${box.width}" height="${box.height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="100%" height="100%" fill="#333333"/>
      <g transform="translate(9,6)" fill="#e6e6e6">${renderBitmapText(lastAction, 1.5)}</g>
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
