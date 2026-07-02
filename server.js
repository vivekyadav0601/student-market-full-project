const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
require("dotenv").config();
const { Pool } = require("pg");

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;

const starterProducts = [
  {
    id: "book-maths-1",
    name: "Engineering Mathematics Books",
    category: "Books",
    type: "Sell",
    price: 1200,
    location: "Library gate",
    description: "Semester 1 and 2 set, clean pages with solved examples marked.",
    seller: "Aarav",
    sellerId: null,
    imageData: "",
  },
  {
    id: "laptop-m1-1",
    name: "MacBook Air M1",
    category: "Electronics",
    type: "Rent",
    price: 900,
    location: "Computer lab block",
    description: "Available for weekly rent for projects and presentations.",
    seller: "Nisha",
    sellerId: null,
    imageData: "",
  },
  {
    id: "table-chair-1",
    name: "Study Table and Chair",
    category: "Furniture",
    type: "Sell",
    price: 2400,
    location: "Hostel C",
    description: "Compact table with a sturdy chair, ideal for hostel rooms.",
    seller: "Kabir",
    sellerId: null,
    imageData: "",
  },
  {
    id: "cycle-campus-1",
    name: "Campus Bicycle",
    category: "Transport",
    type: "Sell",
    price: 3500,
    location: "Sports complex",
    description: "Recently serviced, includes lock and basket.",
    seller: "Meera",
    sellerId: null,
    imageData: "",
  },
  {
    id: "notes-dsa-1",
    name: "Data Structures Notes",
    category: "Notes",
    type: "Sell",
    price: 250,
    location: "Academic block",
    description: "Neat handwritten notes with important exam questions.",
    seller: "Dev",
    sellerId: null,
    imageData: "",
  },
  {
    id: "calculator-1",
    name: "Scientific Calculator",
    category: "Electronics",
    type: "Rent",
    price: 80,
    location: "Exam hall entrance",
    description: "Rent per day during exam week. Works perfectly.",
    seller: "Isha",
    sellerId: null,
    imageData: "",
  },
];

function buildPoolConfig() {
  const sslMode = String(process.env.DB_SSL || "").toLowerCase();
  const shouldUseSsl = sslMode === "true" || sslMode === "1" || sslMode === "require";

  if (process.env.DATABASE_URL) {
    return {
      connectionString: process.env.DATABASE_URL,
      ssl: shouldUseSsl ? { rejectUnauthorized: false } : undefined,
    };
  }

  return {
    host: process.env.PGHOST || "127.0.0.1",
    port: Number(process.env.PGPORT || 5432),
    database: process.env.PGDATABASE || "campus_market",
    user: process.env.PGUSER || "postgres",
    password: process.env.PGPASSWORD || "",
    ssl: shouldUseSsl ? { rejectUnauthorized: false } : undefined,
  };
}

const pool = new Pool(buildPoolConfig());

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, user) {
  const attempted = hashPassword(password, user.password_salt);
  return crypto.timingSafeEqual(Buffer.from(attempted.hash, "hex"), Buffer.from(user.password_hash, "hex"));
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    ...headers,
  });
  res.end(JSON.stringify(body));
}

function parseJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 4_000_000) {
        req.destroy();
        reject(new Error("Request body too large"));
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
  });
}

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token UUID PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      type TEXT NOT NULL,
      price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      image_data TEXT NOT NULL DEFAULT '',
      seller TEXT NOT NULL,
      seller_id UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, product_id)
    );
  `);

  const countResult = await pool.query("SELECT COUNT(*)::int AS count FROM products");
  if (countResult.rows[0].count > 0) return;

  const insertProductSql = `
    INSERT INTO products (
      id, name, category, type, price, location, description, image_data, seller, seller_id
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
  `;

  for (const product of starterProducts) {
    await pool.query(insertProductSql, [
      product.id,
      product.name,
      product.category,
      product.type,
      product.price,
      product.location,
      product.description,
      product.imageData,
      product.seller,
      product.sellerId,
    ]);
  }
}

async function getSessionUser(req) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;

  const result = await pool.query(
    `
      SELECT u.id, u.name, u.email, u.password_salt, u.password_hash
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = $1
    `,
    [token]
  );

  return result.rows[0] || null;
}

function serveStatic(req, res) {
  const urlPath = new URL(req.url, `http://${req.headers.host}`).pathname;
  const requested = urlPath === "/" ? "/index.html" : urlPath;
  const filePath = path.normalize(path.join(ROOT, requested));

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const ext = path.extname(filePath);
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
  };

  res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    if (req.method === "GET" && url.pathname === "/api/products") {
      const result = await pool.query(
        `
          SELECT
            id,
            name,
            category,
            type,
            price,
            location,
            description,
            image_data AS "imageData",
            seller,
            seller_id AS "sellerId",
            created_at AS "createdAt"
          FROM products
          ORDER BY created_at DESC, id DESC
        `
      );
      return send(res, 200, { products: result.rows });
    }

    if (req.method === "POST" && url.pathname === "/api/register") {
      const { name, email, password } = await parseJson(req);
      const cleanEmail = String(email || "").trim().toLowerCase();
      const cleanName = String(name || "").trim();

      if (!cleanName || !cleanEmail || String(password || "").length < 6) {
        return send(res, 400, { message: "Name, valid email, and 6 character password are required." });
      }

      const existing = await pool.query("SELECT id FROM users WHERE email = $1", [cleanEmail]);
      if (existing.rowCount > 0) {
        return send(res, 409, { message: "An account with this email already exists." });
      }

      const userId = crypto.randomUUID();
      const token = crypto.randomUUID();
      const passwordParts = hashPassword(password);

      await pool.query(
        `
          INSERT INTO users (id, name, email, password_salt, password_hash)
          VALUES ($1, $2, $3, $4, $5)
        `,
        [userId, cleanName, cleanEmail, passwordParts.salt, passwordParts.hash]
      );

      await pool.query("INSERT INTO sessions (token, user_id) VALUES ($1, $2)", [token, userId]);
      return send(res, 201, { user: { id: userId, name: cleanName, email: cleanEmail }, token });
    }

    if (req.method === "POST" && url.pathname === "/api/login") {
      const { email, password } = await parseJson(req);
      const result = await pool.query(
        `
          SELECT id, name, email, password_salt, password_hash
          FROM users
          WHERE email = $1
        `,
        [String(email || "").trim().toLowerCase()]
      );

      const user = result.rows[0];
      if (!user || !verifyPassword(String(password || ""), user)) {
        return send(res, 401, { message: "Invalid email or password." });
      }

      const token = crypto.randomUUID();
      await pool.query("INSERT INTO sessions (token, user_id) VALUES ($1, $2)", [token, user.id]);
      return send(res, 200, { user: publicUser(user), token });
    }

    if (req.method === "POST" && url.pathname === "/api/logout") {
      const auth = req.headers.authorization || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (token) {
        await pool.query("DELETE FROM sessions WHERE token = $1", [token]);
      }
      return send(res, 200, { ok: true });
    }

    const user = await getSessionUser(req);
    if (!user) return send(res, 401, { message: "Please login first." });

    if (req.method === "POST" && url.pathname === "/api/products") {
      const productInput = await parseJson(req);
      const product = {
        id: crypto.randomUUID(),
        name: String(productInput.name || "").trim(),
        category: String(productInput.category || "Other"),
        type: String(productInput.type || "Sell"),
        price: Number(productInput.price),
        location: String(productInput.location || "").trim(),
        description: String(productInput.description || "").trim(),
        imageData: String(productInput.imageData || "").trim(),
        seller: user.name,
        sellerId: user.id,
      };

      if (!product.name || !product.location || !product.description || !Number.isFinite(product.price) || product.price <= 0) {
        return send(res, 400, { message: "Complete product details are required." });
      }

      await pool.query(
        `
          INSERT INTO products (
            id, name, category, type, price, location, description, image_data, seller, seller_id
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        `,
        [
          product.id,
          product.name,
          product.category,
          product.type,
          product.price,
          product.location,
          product.description,
          product.imageData,
          product.seller,
          product.sellerId,
        ]
      );

      return send(res, 201, { product });
    }

    if (req.method === "GET" && url.pathname === "/api/cart") {
      const result = await pool.query(
        `
          SELECT product_id AS id
          FROM cart_items
          WHERE user_id = $1
          ORDER BY created_at DESC
        `,
        [user.id]
      );
      return send(res, 200, { cart: result.rows.map((row) => row.id) });
    }

    if (req.method === "POST" && url.pathname === "/api/cart") {
      const { productId } = await parseJson(req);
      const productResult = await pool.query("SELECT id FROM products WHERE id = $1", [productId]);
      if (productResult.rowCount === 0) {
        return send(res, 404, { message: "Product not found." });
      }

      await pool.query(
        `
          INSERT INTO cart_items (user_id, product_id)
          VALUES ($1, $2)
          ON CONFLICT (user_id, product_id) DO NOTHING
        `,
        [user.id, productId]
      );

      const cartResult = await pool.query(
        "SELECT product_id AS id FROM cart_items WHERE user_id = $1 ORDER BY created_at DESC",
        [user.id]
      );
      return send(res, 200, { cart: cartResult.rows.map((row) => row.id) });
    }

    if (req.method === "DELETE" && url.pathname.startsWith("/api/cart/")) {
      const productId = decodeURIComponent(url.pathname.replace("/api/cart/", ""));
      await pool.query("DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2", [user.id, productId]);

      const cartResult = await pool.query(
        "SELECT product_id AS id FROM cart_items WHERE user_id = $1 ORDER BY created_at DESC",
        [user.id]
      );
      return send(res, 200, { cart: cartResult.rows.map((row) => row.id) });
    }

    if (req.method === "POST" && url.pathname === "/api/checkout") {
      await pool.query("DELETE FROM cart_items WHERE user_id = $1", [user.id]);
      return send(res, 200, { ok: true, cart: [] });
    }

    send(res, 404, { message: "API route not found." });
  } catch (error) {
    console.error(error);
    send(res, 500, { message: error.message || "Server error." });
  }
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    });
    res.end();
    return;
  }

  if (req.url.startsWith("/api/")) {
    handleApi(req, res);
    return;
  }

  serveStatic(req, res);
});

async function start() {
  await initializeDatabase();
  server.listen(PORT, () => {
    console.log(`Student Market running at http://localhost:${PORT}`);
  });
}

start().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
