require("dotenv").config();
const express = require("express");
const env = process.env;
const PORT = env.PORT || 3000;
const { Pool } = require("pg");

const app = express();

app.use(express.json());

const urlDatabase = {};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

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

app.post("/shorten", (req, res) => {
  const { url } = req.body;

  if (!url || !url.startsWith("http")) {
    return res.status(400).json({ error: "Please provide a valid URL!" });
  }

  const slug = genSlug();
  urlDatabase[slug] = url;

  console.log(`[SAVED] ${slug} -> ${url}`);

  res.status(201).json({
    slug,
    shortUrl: `http://localhost:${PORT}/${slug}`,
    originalUrl: url,
  });
});

app.get("/:slug", (req, res) => {
  const { slug } = req.params;
  const originalUrl = urlDatabase[slug];

  if (!originalUrl) {
    res.status(404).json({ error: "Short link not found!" });
  }

  console.log(`[REDIRECT] ${slug} -> ${originalUrl}`);

  res.redirect(302, originalUrl);
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
