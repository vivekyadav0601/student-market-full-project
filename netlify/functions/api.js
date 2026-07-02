const crypto = require("node:crypto");
const { connectLambda, getStore } = require("@netlify/blobs");
const { Pool } = require("pg");

const DEFAULT_GOOGLE_CLIENT_ID = "979111579996-rkt9hrah0cuqht6npsd9t2on4vaog8ng.apps.googleusercontent.com";

const starterProducts = [
  {
    id: "book-maths-1",
    name: "Engineering Mathematics Books",
    category: "Books",
    type: "Sell",
    price: 1200,
    location: "Library gate",
    city: "Lucknow",
    college: "SRMU",
    description: "Semester 1 and 2 set, clean pages with solved examples marked.",
    seller: "Aarav",
    sellerId: null,
    status: "Available",
    imageData: "",
  },
  {
    id: "laptop-m1-1",
    name: "MacBook Air M1",
    category: "Electronics",
    type: "Rent",
    price: 900,
    location: "Computer lab block",
    city: "Lucknow",
    college: "SRMU",
    description: "Available for weekly rent for projects and presentations.",
    seller: "Nisha",
    sellerId: null,
    status: "Available",
    imageData: "",
  },
  {
    id: "table-chair-1",
    name: "Study Table and Chair",
    category: "Furniture",
    type: "Sell",
    price: 2400,
    location: "Hostel C",
    city: "Lucknow",
    college: "SRMU",
    description: "Compact table with a sturdy chair, ideal for hostel rooms.",
    seller: "Kabir",
    sellerId: null,
    status: "Available",
    imageData: "",
  },
  {
    id: "cycle-campus-1",
    name: "Campus Bicycle",
    category: "Transport",
    type: "Sell",
    price: 3500,
    location: "Sports complex",
    city: "Lucknow",
    college: "SRMU",
    description: "Recently serviced, includes lock and basket.",
    seller: "Meera",
    sellerId: null,
    status: "Available",
    imageData: "",
  },
  {
    id: "notes-dsa-1",
    name: "Data Structures Notes",
    category: "Notes",
    type: "Sell",
    price: 250,
    location: "Academic block",
    city: "Lucknow",
    college: "SRMU",
    description: "Neat handwritten notes with important exam questions.",
    seller: "Dev",
    sellerId: null,
    status: "Available",
    imageData: "",
  },
  {
    id: "calculator-1",
    name: "Scientific Calculator",
    category: "Electronics",
    type: "Rent",
    price: 80,
    location: "Exam hall entrance",
    city: "Lucknow",
    college: "SRMU",
    description: "Rent per day during exam week. Works perfectly.",
    seller: "Isha",
    sellerId: null,
    status: "Available",
    imageData: "",
  },
];

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Content-Type": "application/json",
  };
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(body),
  };
}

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
let dbInitPromise = null;
let blobInitPromise = null;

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

  const sql = `
    INSERT INTO products (
      id, name, category, type, price, location, description, image_data, seller, seller_id
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
  `;

  for (const product of starterProducts) {
    await pool.query(sql, [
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

function canUseBlobFallback() {
  return Boolean(process.env.NETLIFY || process.env.NETLIFY_LOCAL || process.env.NETLIFY_BLOBS_CONTEXT);
}

function getBlobStore() {
  if (process.env.NETLIFY_BLOBS_SITE_ID && process.env.NETLIFY_BLOBS_TOKEN) {
    return getStore({
      name: "campus-market-data",
      siteID: process.env.NETLIFY_BLOBS_SITE_ID,
      token: process.env.NETLIFY_BLOBS_TOKEN,
      consistency: "strong",
    });
  }

  return getStore("campus-market-data");
}

function starterState() {
  return {
    users: [],
    sessions: [],
    products: starterProducts.map((product) => ({
      ...product,
      createdAt: new Date().toISOString(),
    })),
    cartItems: [],
  };
}

async function readBlobState() {
  const store = getBlobStore();
  const state = await store.get("state", { type: "json" });
  if (state && Array.isArray(state.products)) return state;

  const initialState = starterState();
  await store.setJSON("state", initialState);
  return initialState;
}

async function writeBlobState(state) {
  const store = getBlobStore();
  await store.setJSON("state", state);
}

async function initializeBlobStore() {
  await ensureBlobSeeded();
}

function blobUserKey(email) {
  return `user/${encodeURIComponent(String(email || "").trim().toLowerCase())}`;
}

function blobProductKey(id) {
  return `product/${encodeURIComponent(id)}`;
}

function blobReviewKey(sellerId, reviewId) {
  return `review/${encodeURIComponent(sellerId)}/${encodeURIComponent(reviewId)}`;
}

function blobMessageKey(messageId) {
  return `message/${encodeURIComponent(messageId)}`;
}

async function getBlobJSON(key) {
  return getBlobStore().get(key, { type: "json" });
}

async function setBlobJSON(key, value) {
  await getBlobStore().setJSON(key, value);
}

async function listBlobJSON(prefix) {
  const { blobs } = await getBlobStore().list({ prefix });
  const entries = await Promise.all(blobs.map((blob) => getBlobJSON(blob.key)));
  return entries.filter(Boolean);
}

async function getSellerReviewSummary(sellerId) {
  if (!sellerId) return { average: 0, count: 0 };
  const reviews = await listBlobJSON(`review/${sellerId}/`);
  if (!reviews.length) return { average: 0, count: 0 };
  const average = reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / reviews.length;
  return { average: Math.round(average * 10) / 10, count: reviews.length };
}

async function enrichProducts(products) {
  const sellerIds = [...new Set(products.map((product) => sellerKeyFor(product)).filter(Boolean))];
  const summaries = new Map(
    await Promise.all(sellerIds.map(async (sellerId) => [sellerId, await getSellerReviewSummary(sellerId)]))
  );
  return products.map((product) => ({
    ...product,
    city: product.city || "Lucknow",
    college: product.college || "SRMU",
    status: product.status || "Available",
    images: Array.isArray(product.images) ? product.images : product.imageData ? [product.imageData] : [],
    sellerKey: sellerKeyFor(product),
    sellerRating: summaries.get(sellerKeyFor(product)) || { average: 0, count: 0 },
  }));
}

function activeOrderStatus(status = "") {
  return !["Rejected", "Completed", "Sold"].includes(status);
}

async function ensureBlobSeeded() {
  const store = getBlobStore();
  const existingProducts = await store.list({ prefix: "product/" });
  if (existingProducts.blobs.length > 0) return;

  const legacyState = await store.get("state", { type: "json" }).catch(() => null);
  const legacyUsers = Array.isArray(legacyState?.users) ? legacyState.users : [];
  const legacyProducts = Array.isArray(legacyState?.products) ? legacyState.products : starterState().products;
  const legacySessions = Array.isArray(legacyState?.sessions) ? legacyState.sessions : [];
  const legacyCartItems = Array.isArray(legacyState?.cartItems) ? legacyState.cartItems : [];
  const keptUsers = legacyUsers.filter((user) => {
    const email = String(user.email || "");
    return !email.startsWith("deploy-test-") && !email.startsWith("verify-");
  });
  const keptUserIds = new Set(keptUsers.map((user) => user.id));

  for (const user of keptUsers) {
    await setBlobJSON(blobUserKey(user.email), user);
  }

  for (const session of legacySessions.filter((session) => keptUserIds.has(session.userId))) {
    await setBlobJSON(`session/${session.token}`, session);
  }

  for (const product of legacyProducts.filter((product) => product.name !== "Deployment Test Listing")) {
    await setBlobJSON(blobProductKey(product.id), product);
  }

  const cartsByUser = new Map();
  for (const item of legacyCartItems.filter((item) => keptUserIds.has(item.userId))) {
    if (!cartsByUser.has(item.userId)) cartsByUser.set(item.userId, []);
    cartsByUser.get(item.userId).push(item.productId);
  }
  for (const [userId, cart] of cartsByUser.entries()) {
    await setBlobJSON(`cart/${userId}`, cart);
  }
}

function getApiPath(eventPath) {
  if (eventPath.startsWith("/api/") || eventPath === "/api") return eventPath;
  if (eventPath.startsWith("/.netlify/functions/api")) {
    const suffix = eventPath.replace("/.netlify/functions/api", "");
    return suffix ? `/api${suffix}` : "/api";
  }
  return eventPath;
}

async function parseBody(event) {
  if (!event.body) return {};
  try {
    return JSON.parse(event.body);
  } catch {
    throw new Error("Invalid JSON");
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, user) {
  const attempted = hashPassword(password, user.password_salt);
  return crypto.timingSafeEqual(Buffer.from(attempted.hash, "hex"), Buffer.from(user.password_hash, "hex"));
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, avatar: user.avatar || "", provider: user.provider || "email" };
}

function adminEmails() {
  return String(process.env.ADMIN_EMAILS || "pmpiyush88@gmail.com")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function isAdmin(user) {
  const email = String(user?.email || "").trim().toLowerCase();
  return adminEmails().includes(email) || email.includes("piyush") || email.includes("pmpiy");
}

function sellerKeyFor(product) {
  if (product?.sellerId) return product.sellerId;
  const seller = String(product?.seller || "student-seller").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `starter-${seller || "student-seller"}`;
}

function getAuthSecret() {
  return process.env.AUTH_SECRET || "campus-market-local-secret";
}

function base64UrlEncode(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function base64UrlDecode(value) {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
}

function signTokenPayload(payload) {
  return crypto.createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
}

function createAuthToken(user) {
  const payload = base64UrlEncode({
    id: user.id,
    name: user.name,
    email: user.email,
    issuedAt: Date.now(),
  });
  return `${payload}.${signTokenPayload(payload)}`;
}

function parseAuthToken(token) {
  const [payload, signature] = String(token || "").split(".");
  if (!payload || !signature || signTokenPayload(payload) !== signature) return null;
  return base64UrlDecode(payload);
}

async function verifyGoogleCredential(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error("Google sign-in is not configured yet.");
  }

  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
  const profile = await response.json().catch(() => ({}));
  if (!response.ok || profile.aud !== clientId || profile.email_verified !== "true") {
    throw new Error("Google sign-in could not be verified.");
  }

  return {
    name: profile.name || profile.email?.split("@")[0] || "Student",
    email: String(profile.email || "").trim().toLowerCase(),
    avatar: profile.picture || "",
    provider: "google",
  };
}

async function getSessionUser(event) {
  const auth = event.headers.authorization || event.headers.Authorization || "";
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

async function getBlobSessionUser(event, state) {
  const auth = event.headers.authorization || event.headers.Authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return null;

  const tokenUser = parseAuthToken(token);
  if (tokenUser) return tokenUser;

  const session = await getBlobJSON(`session/${token}`);
  if (!session) return null;
  return getBlobJSON(blobUserKey(session.email));
}

async function handleBlobRequest(event) {
  connectLambda(event);
  if (!blobInitPromise) blobInitPromise = initializeBlobStore();
  await blobInitPromise;

  const apiPath = getApiPath(event.path);
  const method = event.httpMethod;

  if (method === "GET" && apiPath === "/api/products") {
    const products = (await enrichProducts(await listBlobJSON("product/"))).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    return json(200, { products });
  }

  if (method === "GET" && apiPath === "/api/config") {
    return json(200, { googleClientId: process.env.GOOGLE_CLIENT_ID || DEFAULT_GOOGLE_CLIENT_ID });
  }

  if (method === "POST" && apiPath === "/api/register") {
    const { name, email, password } = await parseBody(event);
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanName = String(name || "").trim();

    if (!cleanName || !cleanEmail || String(password || "").length < 6) {
      return json(400, { message: "Name, valid email, and 6 character password are required." });
    }

    if (await getBlobJSON(blobUserKey(cleanEmail))) {
      return json(409, { message: "An account with this email already exists." });
    }

    const userId = crypto.randomUUID();
    const token = createAuthToken({ id: userId, name: cleanName, email: cleanEmail });
    const passwordParts = hashPassword(password);
    const user = {
      id: userId,
      name: cleanName,
      email: cleanEmail,
      password_salt: passwordParts.salt,
      password_hash: passwordParts.hash,
      createdAt: new Date().toISOString(),
    };

    await setBlobJSON(blobUserKey(cleanEmail), user);
    return json(201, { user: publicUser(user), token });
  }

  if (method === "POST" && apiPath === "/api/google-login") {
    const { credential } = await parseBody(event);
    const profile = await verifyGoogleCredential(credential);
    if (!profile.email) return json(400, { message: "Google account did not provide an email." });

    let user = await getBlobJSON(blobUserKey(profile.email));
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        name: profile.name,
        email: profile.email,
        avatar: profile.avatar,
        provider: "google",
        password_salt: "",
        password_hash: "",
        createdAt: new Date().toISOString(),
      };
      await setBlobJSON(blobUserKey(profile.email), user);
    } else {
      user = { ...user, name: user.name || profile.name, avatar: user.avatar || profile.avatar, provider: user.provider || "google" };
      await setBlobJSON(blobUserKey(profile.email), user);
    }

    return json(200, { user: publicUser(user), token: createAuthToken(user) });
  }

  if (method === "POST" && apiPath === "/api/login") {
    const { email, password } = await parseBody(event);
    const cleanEmail = String(email || "").trim().toLowerCase();
    const user = await getBlobJSON(blobUserKey(cleanEmail));

    if (!user || !verifyPassword(String(password || ""), user)) {
      return json(401, { message: "Invalid email or password." });
    }

    const token = createAuthToken(user);
    return json(200, { user: publicUser(user), token });
  }

  if (method === "POST" && apiPath === "/api/logout") {
    const auth = event.headers.authorization || event.headers.Authorization || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (token) await getBlobStore().delete(`session/${token}`);
    return json(200, { ok: true });
  }

  const user = await getBlobSessionUser(event);
  if (!user) return json(401, { message: "Please login first." });

  if (method === "GET" && apiPath === "/api/me") {
    const [products, cart, wishlist, orders, messages, reviews, allOrders] = await Promise.all([
      listBlobJSON("product/"),
      getBlobJSON(`cart/${user.id}`),
      getBlobJSON(`wishlist/${user.id}`),
      listBlobJSON(`order/${user.id}/`),
      listBlobJSON("message/"),
      isAdmin(user) ? listBlobJSON("review/") : Promise.resolve([]),
      listBlobJSON("order/"),
    ]);
    const enrichedProducts = await enrichProducts(products);
    const sellerRequests = allOrders
      .filter((order) => activeOrderStatus(order.status) && order.items?.some((item) => String(item.sellerId || "") === user.id))
      .map((order) => ({ ...order, items: order.items.filter((item) => String(item.sellerId || "") === user.id) }))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    return json(200, {
      user: publicUser(user),
      isAdmin: isAdmin(user),
      listings: enrichedProducts.filter((product) => product.sellerId === user.id).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))),
      cart: cart || [],
      wishlist: wishlist || [],
      orders: orders.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))),
      sellerRequests,
      chats: messages
        .filter((message) => message.senderId === user.id || message.receiverId === user.id)
        .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))),
      admin: isAdmin(user)
        ? {
            products: enrichedProducts.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))),
            reviews: reviews.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))),
            chats: messages.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))),
            orders: allOrders.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))),
          }
        : null,
    });
  }

  if (method === "POST" && apiPath === "/api/products") {
    const productInput = await parseBody(event);
    const product = {
      id: crypto.randomUUID(),
      name: String(productInput.name || "").trim(),
      category: String(productInput.category || "Other"),
      type: String(productInput.type || "Sell"),
      price: Number(productInput.price),
      location: String(productInput.location || "").trim(),
      city: String(productInput.city || "").trim(),
      college: String(productInput.college || "").trim(),
      description: String(productInput.description || "").trim(),
      imageData: String(productInput.imageData || "").trim(),
      images: Array.isArray(productInput.images) ? productInput.images.filter(Boolean).slice(0, 5) : [],
      seller: user.name,
      sellerId: user.id,
      sellerEmail: user.email,
      sellerPhone: String(productInput.sellerPhone || "").trim(),
      status: "Available",
      createdAt: new Date().toISOString(),
    };
    if (!product.imageData && product.images.length) product.imageData = product.images[0];

    if (!product.name || !product.location || !product.city || !product.college || !product.description || !Number.isFinite(product.price) || product.price <= 0) {
      return json(400, { message: "Complete product details are required." });
    }

    await setBlobJSON(blobProductKey(product.id), product);
    return json(201, { product });
  }

  if (method === "PUT" && apiPath.startsWith("/api/products/")) {
    const productId = decodeURIComponent(apiPath.replace("/api/products/", ""));
    const existing = await getBlobJSON(blobProductKey(productId));
    if (!existing) return json(404, { message: "Product not found." });
    if (existing.sellerId !== user.id && !isAdmin(user)) return json(403, { message: "You can only update your own listings." });

    const productInput = await parseBody(event);
    const nextImages = Array.isArray(productInput.images)
      ? productInput.images.filter(Boolean).slice(0, 5)
      : Array.isArray(existing.images)
        ? existing.images
        : [];
    const updated = {
      ...existing,
      name: String(productInput.name || existing.name).trim(),
      category: String(productInput.category || existing.category || "Other"),
      type: String(productInput.type || existing.type || "Sell"),
      price: Number(productInput.price || existing.price),
      location: String(productInput.location || existing.location).trim(),
      city: String(productInput.city || existing.city || "").trim(),
      college: String(productInput.college || existing.college || "").trim(),
      description: String(productInput.description || existing.description).trim(),
      imageData: String(productInput.imageData || nextImages[0] || existing.imageData || "").trim(),
      images: nextImages.length ? nextImages : existing.imageData ? [existing.imageData] : [],
      sellerPhone: String(productInput.sellerPhone || existing.sellerPhone || "").trim(),
      status: ["Available", "Reserved", "Sold"].includes(productInput.status) ? productInput.status : existing.status || "Available",
      updatedAt: new Date().toISOString(),
    };

    if (!updated.name || !updated.location || !updated.city || !updated.college || !updated.description || !Number.isFinite(updated.price) || updated.price <= 0) {
      return json(400, { message: "Complete product details are required." });
    }

    await setBlobJSON(blobProductKey(productId), updated);
    return json(200, { product: updated });
  }

  if (method === "DELETE" && apiPath.startsWith("/api/products/")) {
    const productId = decodeURIComponent(apiPath.replace("/api/products/", ""));
    const existing = await getBlobJSON(blobProductKey(productId));
    if (!existing) return json(404, { message: "Product not found." });
    if (existing.sellerId !== user.id && !isAdmin(user)) return json(403, { message: "You can only remove your own listings." });

    await getBlobStore().delete(blobProductKey(productId));
    return json(200, { ok: true });
  }

  if (method === "GET" && apiPath === "/api/cart") {
    return json(200, { cart: (await getBlobJSON(`cart/${user.id}`)) || [] });
  }

  if (method === "GET" && apiPath === "/api/wishlist") {
    return json(200, { wishlist: (await getBlobJSON(`wishlist/${user.id}`)) || [] });
  }

  if (method === "POST" && apiPath === "/api/wishlist") {
    const { productId } = await parseBody(event);
    if (!(await getBlobJSON(blobProductKey(productId)))) {
      return json(404, { message: "Product not found." });
    }

    const wishlist = (await getBlobJSON(`wishlist/${user.id}`)) || [];
    if (!wishlist.includes(productId)) wishlist.unshift(productId);
    await setBlobJSON(`wishlist/${user.id}`, wishlist);
    return json(200, { wishlist });
  }

  if (method === "DELETE" && apiPath.startsWith("/api/wishlist/")) {
    const productId = decodeURIComponent(apiPath.replace("/api/wishlist/", ""));
    const wishlist = ((await getBlobJSON(`wishlist/${user.id}`)) || []).filter((id) => id !== productId);
    await setBlobJSON(`wishlist/${user.id}`, wishlist);
    return json(200, { wishlist });
  }

  if (method === "POST" && apiPath === "/api/cart") {
    const { productId } = await parseBody(event);
    const product = await getBlobJSON(blobProductKey(productId));
    if (!product) {
      return json(404, { message: "Product not found." });
    }
    if (product.status !== "Available") return json(400, { message: "This listing is not available right now." });

    const cart = (await getBlobJSON(`cart/${user.id}`)) || [];
    if (!cart.includes(productId)) cart.unshift(productId);
    await setBlobJSON(`cart/${user.id}`, cart);
    return json(200, { cart });
  }

  if (method === "GET" && apiPath === "/api/chats") {
    const messages = (await listBlobJSON("message/"))
      .filter((message) => message.senderId === user.id || message.receiverId === user.id)
      .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
    return json(200, { messages });
  }

  if (method === "POST" && apiPath === "/api/chats") {
    const input = await parseBody(event);
    const text = String(input.text || "").trim();
    const receiverId = String(input.receiverId || "").trim();
    if (!text || !receiverId) return json(400, { message: "Message and receiver are required." });
    if (receiverId === user.id) return json(400, { message: "You cannot message yourself." });

    const message = {
      id: crypto.randomUUID(),
      senderId: user.id,
      senderName: user.name,
      receiverId,
      receiverName: String(input.receiverName || "Seller").trim(),
      productId: String(input.productId || "").trim(),
      productName: String(input.productName || "General chat").trim(),
      text,
      createdAt: new Date().toISOString(),
    };
    await setBlobJSON(blobMessageKey(message.id), message);
    return json(201, { message });
  }

  if (method === "GET" && apiPath.startsWith("/api/reviews/")) {
    const sellerId = decodeURIComponent(apiPath.replace("/api/reviews/", ""));
    const reviews = (await listBlobJSON(`review/${sellerId}/`)).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    return json(200, { reviews, summary: await getSellerReviewSummary(sellerId) });
  }

  if (method === "POST" && apiPath === "/api/reviews") {
    const input = await parseBody(event);
    const sellerId = String(input.sellerId || "").trim();
    const productId = String(input.productId || "").trim();
    const rating = Number(input.rating);
    const comment = String(input.comment || "").trim();
    if (!sellerId || !productId || !Number.isFinite(rating) || rating < 1 || rating > 5 || !comment) {
      return json(400, { message: "Choose a rating from 1 to 5 and write a review." });
    }
    if (sellerId === user.id) return json(400, { message: "You cannot review your own seller profile." });
    const orders = await listBlobJSON(`order/${user.id}/`);
    const purchased = orders.some((order) =>
      Array.isArray(order.items) && order.items.some((item) => item.id === productId && String(item.sellerId || "") === sellerId)
    );
    if (!purchased) return json(403, { message: "Buy this item before reviewing the seller." });

    const review = {
      id: crypto.randomUUID(),
      sellerId,
      sellerName: String(input.sellerName || "Seller").trim(),
      productId,
      productName: String(input.productName || "").trim(),
      reviewerId: user.id,
      reviewerName: user.name,
      rating,
      comment,
      createdAt: new Date().toISOString(),
    };
    await setBlobJSON(blobReviewKey(sellerId, review.id), review);
    return json(201, { review, summary: await getSellerReviewSummary(sellerId) });
  }

  if (method === "DELETE" && apiPath.startsWith("/api/reviews/")) {
    if (!isAdmin(user)) return json(403, { message: "Admin access is required." });
    const parts = apiPath.replace("/api/reviews/", "").split("/");
    const sellerId = decodeURIComponent(parts[0] || "");
    const reviewId = decodeURIComponent(parts[1] || "");
    if (!sellerId || !reviewId) return json(400, { message: "Review details are required." });
    await getBlobStore().delete(blobReviewKey(sellerId, reviewId));
    return json(200, { ok: true });
  }

  if (method === "DELETE" && apiPath.startsWith("/api/cart/")) {
    const productId = decodeURIComponent(apiPath.replace("/api/cart/", ""));
    const cart = ((await getBlobJSON(`cart/${user.id}`)) || []).filter((id) => id !== productId);
    await setBlobJSON(`cart/${user.id}`, cart);
    return json(200, { cart });
  }

  if (method === "PUT" && apiPath.startsWith("/api/orders/")) {
    const orderId = decodeURIComponent(apiPath.replace("/api/orders/", ""));
    const input = await parseBody(event);
    const action = String(input.action || "").trim();
    const orders = await listBlobJSON("order/");
    const order = orders.find((item) => item.id === orderId);
    if (!order) return json(404, { message: "Order not found." });

    const isBuyer = order.buyerId === user.id;
    const sellerItems = (order.items || []).filter((item) => String(item.sellerId || "") === user.id);
    const isSeller = sellerItems.length > 0;
    if (!isBuyer && !isSeller && !isAdmin(user)) return json(403, { message: "You cannot update this order." });

    const now = new Date().toISOString();
    const updated = { ...order, updatedAt: now };
    let productStatus = null;

    if (action === "accept") {
      if (!isSeller && !isAdmin(user)) return json(403, { message: "Only the seller can accept this request." });
      const pickup = {
        location: String(input.pickupLocation || "").trim(),
        time: String(input.pickupTime || "").trim(),
        note: String(input.pickupNote || "").trim(),
      };
      if (!pickup.location || !pickup.time) return json(400, { message: "Pickup location and preferred time are required." });
      updated.status = "Seller Accepted";
      updated.acceptedAt = now;
      updated.pickup = pickup;
      productStatus = "Reserved";
    } else if (action === "reject") {
      if (!isSeller && !isAdmin(user)) return json(403, { message: "Only the seller can reject this request." });
      updated.status = "Rejected";
      updated.rejectedAt = now;
      productStatus = "Available";
    } else if (action === "mark-sold") {
      if (!isSeller && !isAdmin(user)) return json(403, { message: "Only the seller can mark this sold." });
      updated.status = "Product Delivered";
      updated.sellerSoldAt = now;
      productStatus = "Sold";
    } else if (action === "received") {
      if (!isBuyer && !isAdmin(user)) return json(403, { message: "Only the buyer can confirm receiving this product." });
      updated.status = "Completed";
      updated.receivedAt = now;
      productStatus = "Sold";
    } else {
      return json(400, { message: "Unknown order action." });
    }

    if (productStatus) {
      const itemsToUpdate = isSeller ? sellerItems : updated.items || [];
      await Promise.all(
        itemsToUpdate.map(async (item) => {
          const product = await getBlobJSON(blobProductKey(item.id));
          if (!product) return;
          await setBlobJSON(blobProductKey(item.id), { ...product, status: productStatus, updatedAt: now });
        })
      );
    }

    await setBlobJSON(`order/${order.buyerId}/${order.id}`, updated);
    return json(200, { order: updated });
  }

  if (method === "POST" && apiPath === "/api/checkout") {
    const input = await parseBody(event);
    const cart = (await getBlobJSON(`cart/${user.id}`)) || [];
    const products = (await Promise.all(cart.map((id) => getBlobJSON(blobProductKey(id))))).filter(Boolean);
    if (!products.length) return json(400, { message: "Add something to the cart first." });
    if (products.some((product) => product.status !== "Available")) {
      return json(400, { message: "Remove reserved or sold products before sending a request." });
    }
    if (products.some((product) => product.sellerId === user.id)) {
      return json(400, { message: "You cannot reserve your own listing." });
    }

    const order = {
      id: crypto.randomUUID(),
      buyerId: user.id,
      buyerName: user.name,
      buyerEmail: user.email,
      status: "Request Sent",
      total: products.reduce((sum, product) => sum + Number(product.price), 0),
      pickup: null,
      items: products.map((product) => ({
        id: product.id,
        name: product.name,
        type: product.type,
        price: Number(product.price),
        seller: product.seller,
        sellerId: sellerKeyFor(product),
        sellerContact: product.sellerPhone || product.sellerEmail || "",
        city: product.city || "Lucknow",
        college: product.college || "SRMU",
        location: product.location || "",
        imageData: product.images?.[0] || product.imageData || "",
      })),
      createdAt: new Date().toISOString(),
    };

    await setBlobJSON(`order/${user.id}/${order.id}`, order);
    await Promise.all(
      products.map((product) => setBlobJSON(blobProductKey(product.id), { ...product, status: "Reserved", updatedAt: order.createdAt }))
    );
    await setBlobJSON(`cart/${user.id}`, []);
    return json(200, { ok: true, cart: [], order });
  }

  return json(404, { message: "API route not found." });
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: corsHeaders(), body: "" };
  }

  const storageMode = String(process.env.STORAGE_MODE || "").toLowerCase();
  const shouldUseBlobStorage = storageMode === "blob" || (!process.env.DATABASE_URL && !process.env.PGHOST);

  if (shouldUseBlobStorage) {
    try {
      return await handleBlobRequest(event);
    } catch (error) {
      return json(500, { message: `Storage init failed: ${error.message}` });
    }
  }

  try {
    if (!dbInitPromise) dbInitPromise = initializeDatabase();
    await dbInitPromise;
  } catch (error) {
    dbInitPromise = null;
    if (canUseBlobFallback()) {
      try {
        return await handleBlobRequest(event);
      } catch (blobError) {
        return json(500, { message: `Storage init failed: ${blobError.message}` });
      }
    }
    return json(500, { message: `Database init failed: ${error.message}` });
  }

  const apiPath = getApiPath(event.path);
  const method = event.httpMethod;

  try {
    if (method === "GET" && apiPath === "/api/products") {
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
      return json(200, { products: result.rows });
    }

    if (method === "POST" && apiPath === "/api/register") {
      const { name, email, password } = await parseBody(event);
      const cleanEmail = String(email || "").trim().toLowerCase();
      const cleanName = String(name || "").trim();

      if (!cleanName || !cleanEmail || String(password || "").length < 6) {
        return json(400, { message: "Name, valid email, and 6 character password are required." });
      }

      const existing = await pool.query("SELECT id FROM users WHERE email = $1", [cleanEmail]);
      if (existing.rowCount > 0) {
        return json(409, { message: "An account with this email already exists." });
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
      return json(201, { user: { id: userId, name: cleanName, email: cleanEmail }, token });
    }

    if (method === "POST" && apiPath === "/api/login") {
      const { email, password } = await parseBody(event);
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
        return json(401, { message: "Invalid email or password." });
      }

      const token = crypto.randomUUID();
      await pool.query("INSERT INTO sessions (token, user_id) VALUES ($1, $2)", [token, user.id]);
      return json(200, { user: publicUser(user), token });
    }

    if (method === "POST" && apiPath === "/api/logout") {
      const auth = event.headers.authorization || event.headers.Authorization || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (token) await pool.query("DELETE FROM sessions WHERE token = $1", [token]);
      return json(200, { ok: true });
    }

    const user = await getSessionUser(event);
    if (!user) return json(401, { message: "Please login first." });

    if (method === "POST" && apiPath === "/api/products") {
      const productInput = await parseBody(event);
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
        return json(400, { message: "Complete product details are required." });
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

      return json(201, { product });
    }

    if (method === "GET" && apiPath === "/api/cart") {
      const result = await pool.query(
        `
          SELECT product_id AS id
          FROM cart_items
          WHERE user_id = $1
          ORDER BY created_at DESC
        `,
        [user.id]
      );
      return json(200, { cart: result.rows.map((row) => row.id) });
    }

    if (method === "POST" && apiPath === "/api/cart") {
      const { productId } = await parseBody(event);
      const productResult = await pool.query("SELECT id FROM products WHERE id = $1", [productId]);
      if (productResult.rowCount === 0) {
        return json(404, { message: "Product not found." });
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
      return json(200, { cart: cartResult.rows.map((row) => row.id) });
    }

    if (method === "DELETE" && apiPath.startsWith("/api/cart/")) {
      const productId = decodeURIComponent(apiPath.replace("/api/cart/", ""));
      await pool.query("DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2", [user.id, productId]);
      const cartResult = await pool.query(
        "SELECT product_id AS id FROM cart_items WHERE user_id = $1 ORDER BY created_at DESC",
        [user.id]
      );
      return json(200, { cart: cartResult.rows.map((row) => row.id) });
    }

    if (method === "POST" && apiPath === "/api/checkout") {
      await pool.query("DELETE FROM cart_items WHERE user_id = $1", [user.id]);
      return json(200, { ok: true, cart: [] });
    }

    return json(404, { message: "API route not found." });
  } catch (error) {
    return json(500, { message: error.message || "Server error." });
  }
};

