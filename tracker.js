// tracker.js
// SHEINVERSE MEN STOCK TRACKER
// Immediate stock alerts + hourly heartbeat
// Tc: O(n)
// Sc: O(n)

require("dotenv").config();
const axios = require("axios");
const fs = require("fs");

// ================= CONFIG =================
const MEN_CATEGORY_API =
  "https://www.sheinindia.in/api/category/sverse-5939-37961" +
  "?fields=SITE&currentPage=0&pageSize=40&format=json" +
  "&query=%3Arelevance%3Agenderfilter%3AMen" +
  "&classifier=intent&gridColumns=5" +
  "&facets=genderfilter%3AMen" +
  "&advfilter=true&platform=Desktop&displayRatings=true&store=shein";

const PRODUCT_API = "https://www.sheinindia.in/api/product/get";
const BASE_URL = "https://www.sheinindia.in";

const BOT_TOKEN = process.env.TG_BOT_TOKEN;
const CHAT_ID = process.env.TG_CHAT_ID;

const CACHE_FILE = "./stock_state.json";
const HEARTBEAT_INTERVAL = 60 * 60 * 1000; // 1 hour

// ================= CACHE =================
function loadCache() {
  if (!fs.existsSync(CACHE_FILE)) {
    return { products: {}, lastHeartbeatSentAt: 0 };
  }
  return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
}

function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
}

// ================= AXIOS =================
const client = axios.create({
  timeout: 12000,
  headers: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
    Accept: "application/json, text/plain, */*",
    "Accept-Language": "en-IN,en;q=0.9",
    Referer: "https://www.sheinindia.in/",
    Origin: "https://www.sheinindia.in",
  },
});

// ================= TELEGRAM =================
async function sendTelegram(message) {
  await axios.get(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    params: { chat_id: CHAT_ID, text: message },
  });
}

// ================= MAIN =================
async function main() {
  console.log("🚀 Sheinverse MEN tracker started");

  const now = Date.now();
  const cache = loadCache();

  // 1️⃣ Fetch MEN category
  const catRes = await client.get(MEN_CATEGORY_API);
  const products = catRes.data?.products || [];

  // 2️⃣ Check stock for ALL products
  for (const p of products) {
    try {
      const res = await client.get(PRODUCT_API, {
        params: { productCode: p.code },
      });

      const product = res.data?.products?.[0];
      const qty = product?.fnlColorVariantData?.maxQuantity ?? 0;

      const prevInStock = cache.products[p.code]?.inStock ?? false;
      const nowInStock = qty > 0;

      // 🔔 IMMEDIATE STOCK ALERT
      if (!prevInStock && nowInStock) {
        await sendTelegram(
          `✅ MEN ITEM IN STOCK\n\n${product.name}\nQty: ${qty}\n${BASE_URL}${product.url}`,
        );
      }

      cache.products[p.code] = {
        inStock: nowInStock,
        lastQty: qty,
      };
    } catch {
      // ignore individual failures
    }
  }

  // 3️⃣ HOURLY HEARTBEAT (BOT STATUS)
  if (now - cache.lastHeartbeatSentAt >= HEARTBEAT_INTERVAL) {
    await sendTelegram("🟢 Sheinverse MEN bot is running normally.");
    cache.lastHeartbeatSentAt = now;
  }

  // 4️⃣ Save state
  saveCache(cache);

  console.log("✅ Tracker finished");
}

// ================= RUN =================
main().catch(async (err) => {
  console.error("❌ Fatal error:", err.message);
  await sendTelegram(`❌ Tracker error:\n${err.message}`);
});
