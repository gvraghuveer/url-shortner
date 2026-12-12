require("dotenv").config();
const express = require("express");
const env = process.env;
const PORT = env.PORT || 3000;
const { Pool } = require("pg");
const { createClient } = require("redis");

const app = express();

app.use(express.json());

const urlDatabase = {};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const redisClient = createClient({
  url: process.env.REDIS_URL,
});

redisClient.on("error", (err) => console.error("[REDIS ERROR]", err));

(async () => {
  await redisClient.connect();
  console.log("Connected to Redis!");
})();

function genSlug(length = 6) {
  const chars =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let slug = "";
  for (let i = 0; i < length; i++) {
    const randInd = Math.floor(Math.random() * chars.length);
    slug += chars[randInd];
  }

  return slug;
}

app.post("/shorten", async (req, res) => {
  const { url } = req.body;

  if (!url || !url.startsWith("http")) {
    return res.status(400).json({ error: "Please provide a valid URL!" });
  }

  let attempts = 0;

  while (attempts < 5) {
    const slug = genSlug();
    try {
      const result = await pool.query(
        "INSERT INTO urls (slug, long_url) VALUES ($1, $2) RETURNING slug, long_url, created_at",
        [slug, url],
      );

      const saved = result.rows[0];
      console.log(`[DB SAVED] ${saved.slug} -> ${saved.long_url}`);

      return res.status(201).json({
        slug: saved.slug,
        shortUrl: `http://localhost:${PORT}/${saved.slug}`,
        originalUrl: saved.long_url,
      });
    } catch (error) {
      if (error.code === "23505") {
        attempts++;
        console.warn(
          `[WARN] Slug ${slug} already existing, retrying (${attempts}/5)...`,
        );
        continue;
      }

      console.error("[DB ERROR]", error);
      return res.status(500).json({ error: "Database error" });
    }
  }

  res
    .status(500)
    .json({ error: "Failed to generate a unique slug. Try again." });
});

app.get("/:slug", async (req, res) => {
  const { slug } = req.params;
  const cacheKey = `slug:${slug}`;
  try {
    const cachedUrl = await redisClient.get(cacheKey);
    if(cachedUrl){
      console.log(`[CACHE HIT] ${slug} -> ${cachedUrl}`);
      return res.redirect(302, cachedUrl);
    }

    console.log(`[CACHE MISS] Checking Postgres for ${slug}...`);

    const result = await pool.query(
      "SELECT long_url FROM urls WHERE slug = $1",
      [slug],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Short link not found!" });
    }

    const originalUrl = result.rows[0].long_url;
    await redisClient.setEx(cacheKey, 86400, originalUrl);

    console.log(`[DB REDIRECT] ${slug} -> ${originalUrl}`);

    res.redirect(302, originalUrl);
  } catch (error) {
    console.error("[ERROR]", error);
    res.status(500).json({ error: "Server error" });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
