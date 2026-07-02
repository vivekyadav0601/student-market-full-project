const storageKeys = {
  session: "campusMarket.session",
};

const API_BASE = window.location.protocol === "file:" ? "http://localhost:3000" : "";

const categoryArt = {
  Books: "assets/books.svg",
  Electronics: "assets/laptop.svg",
  Furniture: "assets/chair.svg",
  Transport: "assets/bicycle.svg",
  Notes: "assets/notes.svg",
  Other: "assets/box.svg",
};

const state = {
  authMode: "login",
  currentUser: getJson(storageKeys.session, null)?.user || null,
  token: getJson(storageKeys.session, null)?.token || null,
  products: [],
  cart: [],
  wishlist: [],
  pendingAfterLogin: null,
  editingProductId: null,
  activeChatProduct: null,
  activeReviewProduct: null,
  pendingReserveProductId: null,
  pendingAcceptOrderId: null,
  accountData: null,
  accountTab: "details",
  googleClientId: "",
  googleReady: false,
};

const elements = {
  authBtn: document.querySelector("#authBtn"),
  accountBtn: document.querySelector("#accountBtn"),
  accountInitials: document.querySelector("#accountInitials"),
  accountModal: document.querySelector("#accountModal"),
  accountAvatar: document.querySelector("#accountAvatar"),
  accountSummary: document.querySelector("#accountSummary"),
  accountContent: document.querySelector("#accountContent"),
  authModal: document.querySelector("#authModal"),
  authForm: document.querySelector("#authForm"),
  authTitle: document.querySelector("#authTitle"),
  authSubmit: document.querySelector("#authSubmit"),
  authToggle: document.querySelector("#authToggle"),
  googleSignInButton: document.querySelector("#googleSignInButton"),
  googleUnavailable: document.querySelector("#googleUnavailable"),
  nameInput: document.querySelector("#nameInput"),
  emailInput: document.querySelector("#emailInput"),
  passwordInput: document.querySelector("#passwordInput"),
  listingModal: document.querySelector("#listingModal"),
  listingForm: document.querySelector("#listingForm"),
  listingAddBtn: document.querySelector("#listingAddBtn"),
  productGrid: document.querySelector("#productGrid"),
  searchInput: document.querySelector("#searchInput"),
  categoryFilter: document.querySelector("#categoryFilter"),
  typeFilter: document.querySelector("#typeFilter"),
  cityFilter: document.querySelector("#cityFilter"),
  minPriceFilter: document.querySelector("#minPriceFilter"),
  maxPriceFilter: document.querySelector("#maxPriceFilter"),
  sortFilter: document.querySelector("#sortFilter"),
  resultCount: document.querySelector("#resultCount"),
  sellBtn: document.querySelector("#sellBtn"),
  heroSellBtn: document.querySelector("#heroSellBtn"),
  footerSellBtn: document.querySelector("#footerSellBtn"),
  footerCartBtn: document.querySelector("#footerCartBtn"),
  footerAuthBtn: document.querySelector("#footerAuthBtn"),
  browseBtn: document.querySelector("#browseBtn"),
  heroBrowseBtn: document.querySelector("#heroBrowseBtn"),
  cartBtn: document.querySelector("#cartBtn"),
  cartModal: document.querySelector("#cartModal"),
  cartItems: document.querySelector("#cartItems"),
  cartCount: document.querySelector("#cartCount"),
  cartTotal: document.querySelector("#cartTotal"),
  checkoutBtn: document.querySelector("#checkoutBtn"),
  reserveModal: document.querySelector("#reserveModal"),
  reserveForm: document.querySelector("#reserveForm"),
  sellerAcceptModal: document.querySelector("#sellerAcceptModal"),
  sellerAcceptForm: document.querySelector("#sellerAcceptForm"),
  sellerPickupLocation: document.querySelector("#sellerPickupLocation"),
  sellerPickupTime: document.querySelector("#sellerPickupTime"),
  sellerPickupNote: document.querySelector("#sellerPickupNote"),
  chatModal: document.querySelector("#chatModal"),
  chatForm: document.querySelector("#chatForm"),
  chatTitle: document.querySelector("#chatTitle"),
  chatSubtitle: document.querySelector("#chatSubtitle"),
  chatMessages: document.querySelector("#chatMessages"),
  chatText: document.querySelector("#chatText"),
  reviewModal: document.querySelector("#reviewModal"),
  reviewForm: document.querySelector("#reviewForm"),
  reviewTitle: document.querySelector("#reviewTitle"),
  reviewSubtitle: document.querySelector("#reviewSubtitle"),
  reviewRating: document.querySelector("#reviewRating"),
  reviewComment: document.querySelector("#reviewComment"),
  adminTab: document.querySelector("#adminTab"),
  toast: document.querySelector("#toast"),
};

function getJson(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function setJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong.");
  }
  return data;
}

function formatPrice(product) {
  const suffix = product.type === "Rent" ? "/day" : "";
  return `Rs ${Number(product.price).toLocaleString("en-IN")}${suffix}`;
}

function formatRating(summary = {}) {
  if (!summary.count) return "No reviews yet";
  return `${Number(summary.average).toFixed(1)} stars (${summary.count})`;
}

function normalizeStatus(status = "") {
  return String(status || "Available").replace(/\s+/g, "-").toLowerCase();
}

function orderTimeline(status = "") {
  const steps = ["Request Sent", "Seller Accepted", "Pickup Scheduled", "Product Delivered"];
  const indexByStatus = {
    "Request Sent": 0,
    "Seller Accepted": 1,
    Reserved: 1,
    "Pickup Scheduled": 2,
    "Product Delivered": 3,
    Completed: 3,
    Sold: 3,
  };
  const doneThrough = indexByStatus[status] ?? 0;
  return steps
    .map((step, index) => `<span class="${index <= doneThrough ? "done" : ""}">${escapeHtml(step)}</span>`)
    .join("");
}

function sellerContactForOrder(order) {
  if (order.status === "Request Sent") return "Shown after seller accepts";
  return order.items?.[0]?.sellerContact || "Use chat with seller";
}

function productImage(product) {
  return product.images?.[0] || product.imageData || categoryArt[product.category] || categoryArt.Other;
}

function productSellerId(product) {
  return product.sellerId || product.sellerKey || `starter-${String(product.seller || "seller").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}

function hasPurchased(product) {
  const sellerId = productSellerId(product);
  return Boolean(
    state.accountData?.orders?.some((order) =>
      order.items?.some((item) => item.id === product.id && String(item.sellerId || "") === sellerId)
    )
  );
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => elements.toast.classList.remove("show"), 4200);
}

function getInitials(name = "") {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "SM";
}

function openAuth(mode = "login") {
  state.authMode = mode;
  elements.authTitle.textContent = mode === "login" ? "Login" : "Register";
  elements.authSubmit.textContent = mode === "login" ? "Login" : "Create Account";
  elements.authToggle.textContent = mode === "login" ? "Create a new account" : "Already have an account? Login";
  elements.nameInput.parentElement.style.display = mode === "login" ? "none" : "grid";
  elements.nameInput.required = mode === "register";
  elements.authModal.showModal();
  renderGoogleButton();
}

function updateAuthUi() {
  elements.authBtn.textContent = state.currentUser ? "Logout" : "Login";
  elements.accountBtn.hidden = !state.currentUser;
  if (state.currentUser) {
    const initials = getInitials(state.currentUser.name);
    elements.accountInitials.textContent = initials;
    if (elements.accountAvatar) elements.accountAvatar.textContent = initials;
  }
}

function requireLogin(next) {
  if (!state.currentUser || !state.token) {
    state.pendingAfterLogin = next;
    showToast("Please login or register first.");
    openAuth("login");
    return;
  }
  next();
}

function filteredProducts() {
  const search = elements.searchInput.value.trim().toLowerCase();
  const category = elements.categoryFilter.value;
  const type = elements.typeFilter.value;
  const city = elements.cityFilter.value.trim().toLowerCase();
  const minPrice = Number(elements.minPriceFilter.value || 0);
  const maxPrice = Number(elements.maxPriceFilter.value || 0);

  const filtered = state.products.filter((product) => {
    if (product.status === "Sold") return false;
    const price = Number(product.price);
    const matchesSearch =
      !search ||
      product.name.toLowerCase().includes(search) ||
      product.description.toLowerCase().includes(search) ||
      product.location.toLowerCase().includes(search) ||
      String(product.city || "").toLowerCase().includes(search) ||
      String(product.college || "").toLowerCase().includes(search) ||
      String(product.seller || "").toLowerCase().includes(search);
    const matchesCategory = category === "all" || product.category === category;
    const matchesType = type === "all" || product.type === type;
    const matchesCity = !city || String(product.city || "").toLowerCase().includes(city);
    const matchesMin = !minPrice || price >= minPrice;
    const matchesMax = !maxPrice || price <= maxPrice;
    return matchesSearch && matchesCategory && matchesType && matchesCity && matchesMin && matchesMax;
  });

  const sort = elements.sortFilter.value;
  return filtered.sort((a, b) => {
    if (sort === "price-low") return Number(a.price) - Number(b.price);
    if (sort === "price-high") return Number(b.price) - Number(a.price);
    if (sort === "rating") return Number(b.sellerRating?.average || 0) - Number(a.sellerRating?.average || 0);
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}

function renderProducts() {
  const products = filteredProducts();
  elements.resultCount.textContent = `${products.length} listing${products.length === 1 ? "" : "s"}`;

  if (!products.length) {
    elements.productGrid.innerHTML = `
      <div class="empty-state">
        <h3>No listings found</h3>
        <p class="muted">Try a different search or list the first product in this category.</p>
      </div>
    `;
    return;
  }

  elements.productGrid.innerHTML = products
    .map(
      (product) => {
        const wished = state.wishlist.includes(product.id);
        const images = product.images?.length ? product.images : product.imageData ? [product.imageData] : [];
        return `
        <article class="product-card ${product.status === "Sold" ? "is-sold" : ""}">
          <div class="product-art">
            <img alt="${escapeHtml(product.name)}" src="${productImage(product)}" />
            ${images.length > 1 ? `<span class="image-count">${images.length} photos</span>` : ""}
          </div>
          <div class="product-body">
            <div class="product-top">
              <h3>${escapeHtml(product.name)}</h3>
              <span class="badge ${product.type === "Rent" ? "rent" : ""}">${product.type}</span>
            </div>
            <p class="muted">${escapeHtml(product.description)}</p>
            <div class="price">${formatPrice(product)}</div>
            <span class="status-pill ${normalizeStatus(product.status)}">${escapeHtml(product.status || "Available")}</span>
            <div class="product-meta">
              <span>${escapeHtml(product.city || "Lucknow")}</span>
              <span>${escapeHtml(product.college || "SRMU")}</span>
            </div>
            <div class="product-meta">
              <span>${escapeHtml(product.location)}</span>
              <span>Seller: ${escapeHtml(product.seller)}</span>
            </div>
            <p class="muted seller-rating">Seller rating: ${escapeHtml(formatRating(product.sellerRating))}</p>
            <div class="product-actions">
              <button class="primary-btn" data-add-cart="${product.id}" ${product.status !== "Available" ? "disabled" : ""}>${product.status === "Available" ? "Reserve Item" : escapeHtml(product.status || "Unavailable")}</button>
              <button class="secondary-btn" data-wishlist="${product.id}">${wished ? "Saved" : "Wishlist"}</button>
              <button class="secondary-btn" data-chat-product="${product.id}">Chat</button>
              <button class="secondary-btn" data-review-product="${product.id}">Review</button>
            </div>
          </div>
        </article>
      `;
      }
    )
    .join("");
}

function renderCart() {
  const cartProducts = state.cart.map((id) => state.products.find((product) => product.id === id)).filter(Boolean);

  elements.cartCount.textContent = String(cartProducts.length);
  elements.cartTotal.textContent = `Rs ${cartProducts.reduce((sum, product) => sum + Number(product.price), 0).toLocaleString("en-IN")}`;

  if (!cartProducts.length) {
    elements.cartItems.innerHTML = `<p class="muted">Your cart is empty.</p>`;
    return;
  }

  elements.cartItems.innerHTML = cartProducts
    .map(
      (product) => `
        <div class="cart-item">
          <div>
            <h3>${escapeHtml(product.name)}</h3>
            <span class="muted">${product.type} - ${formatPrice(product)}</span>
          </div>
          <button class="secondary-btn" data-remove-cart="${product.id}">Remove</button>
        </div>
      `
    )
    .join("");
}

async function loadProducts() {
  const data = await api("/api/products");
  state.products = data.products;
  renderProducts();
}

async function loadCart() {
  if (!state.token) {
    state.cart = [];
    renderCart();
    return;
  }
  try {
    const data = await api("/api/cart");
    state.cart = data.cart;
  } catch {
    state.cart = [];
  }
  renderCart();
}

async function loadWishlist() {
  if (!state.token) {
    state.wishlist = [];
    renderProducts();
    return;
  }
  try {
    const data = await api("/api/wishlist");
    state.wishlist = data.wishlist;
  } catch {
    state.wishlist = [];
  }
  renderProducts();
}

async function loadAccount() {
  const data = await api("/api/me");
  state.accountData = data;
  renderAccount();
  return data;
}

function renderAccount() {
  if (!state.currentUser) return;
  const data = state.accountData || { user: state.currentUser, listings: [], orders: [] };
  elements.accountAvatar.classList.add("logo-avatar");
  elements.accountAvatar.innerHTML = `<img src="assets/student-market-icon.png" alt="" />`;
  elements.accountSummary.textContent = `${data.user.name} - ${data.user.email}`;
  if (elements.adminTab) elements.adminTab.hidden = !data.isAdmin;
  if (state.accountTab === "admin" && !data.isAdmin) state.accountTab = "details";
  document.querySelectorAll("[data-account-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.accountTab === state.accountTab);
  });

  if (state.accountTab === "details") {
    const requests = data.sellerRequests || [];
    elements.accountContent.innerHTML = `
      <div class="account-card">
        <div class="account-row"><span>Name</span><strong>${escapeHtml(data.user.name)}</strong></div>
        <div class="account-row"><span>Email</span><strong>${escapeHtml(data.user.email)}</strong></div>
        <div class="account-row"><span>Sign in</span><strong>${escapeHtml(data.user.provider === "google" ? "Google" : "Email and password")}</strong></div>
      </div>
      <h3 class="account-section-title">Seller Notifications</h3>
      ${
        requests.length
          ? requests
              .map(
                (order) => `
                  <div class="account-card order-card">
                    <h3>Someone wants your product</h3>
                    <p><strong>${escapeHtml(order.buyerName)}</strong> wants to buy "${escapeHtml(order.items[0]?.name || "your product")}"</p>
                    <p class="muted">${new Date(order.createdAt).toLocaleString()}</p>
                    <div class="listing-actions">
                      <button class="secondary-btn" type="button" data-accept-order="${order.id}">Accept Request</button>
                      <button class="secondary-btn danger" type="button" data-order-action="${order.id}" data-order-value="reject">Reject Request</button>
                      <button class="secondary-btn" type="button" data-order-chat="${order.id}">Chat Buyer</button>
                      <button class="secondary-btn" type="button" data-order-action="${order.id}" data-order-value="mark-sold">Mark as Sold</button>
                    </div>
                  </div>
                `
              )
              .join("")
          : `<div class="account-card"><p class="muted">No new reservation requests yet.</p></div>`
      }
    `;
    return;
  }

  if (state.accountTab === "orders") {
    const orders = data.orders || [];
    elements.accountContent.innerHTML = orders.length
      ? orders
          .map(
            (order) => `
              <div class="account-card order-card">
                <div class="order-main">
                  <img src="${escapeHtml(order.items[0]?.imageData || categoryArt.Other)}" alt="${escapeHtml(order.items[0]?.name || "Order item")}" />
                  <div>
                    <h3>${escapeHtml(order.items.map((item) => item.name).join(", "))}</h3>
                    <p class="muted">Seller: ${escapeHtml(order.items[0]?.seller || "Seller")}</p>
                    <p class="muted">Seller contact: ${escapeHtml(sellerContactForOrder(order))}</p>
                    <p><strong>Rs ${Number(order.total).toLocaleString("en-IN")}</strong></p>
                    <span class="status-pill ${normalizeStatus(order.status)}">${escapeHtml(order.status)}</span>
                  </div>
                </div>
                <div class="pickup-box">
                  <h4>Pickup Details</h4>
                  <p><strong>Location:</strong> ${escapeHtml(order.pickup?.location || order.items[0]?.location || "Discuss in chat")}</p>
                  <p><strong>Preferred Time:</strong> ${escapeHtml(order.pickup?.time || "Discuss in chat")}</p>
                  <p><strong>Extra Note:</strong> ${escapeHtml(order.pickup?.note || "No note added")}</p>
                </div>
                <div class="order-timeline">${orderTimeline(order.status)}</div>
                <div class="listing-actions">
                  <button class="secondary-btn" type="button" data-order-chat="${order.id}">Chat Seller</button>
                  <button class="secondary-btn" type="button" data-order-action="${order.id}" data-order-value="received">Received Product</button>
                </div>
              </div>
            `
          )
          .join("")
      : `<div class="account-card"><p class="muted">No orders yet. Checkout from your cart to create one.</p></div>`;
    return;
  }

  if (state.accountTab === "wishlist") {
    const wishlistProducts = (data.wishlist || []).map((id) => state.products.find((product) => product.id === id)).filter(Boolean);
    elements.accountContent.innerHTML = wishlistProducts.length
      ? wishlistProducts
          .map(
            (product) => `
              <div class="account-card">
                <h3>${escapeHtml(product.name)}</h3>
                <p class="muted">${escapeHtml(product.city || "")} - ${escapeHtml(product.college || "")} - ${formatPrice(product)}</p>
                <div class="listing-actions">
                  <button class="secondary-btn" type="button" data-add-cart="${product.id}">Add to Cart</button>
                  <button class="secondary-btn" type="button" data-wishlist="${product.id}">Remove</button>
                </div>
              </div>
            `
          )
          .join("")
      : `<div class="account-card"><p class="muted">Your wishlist is empty.</p></div>`;
    return;
  }

  if (state.accountTab === "chats") {
    const messages = data.chats || [];
    elements.accountContent.innerHTML = messages.length
      ? messages
          .map(
            (message) => `
              <div class="account-card">
                <h3>${escapeHtml(message.productName || "Chat")}</h3>
                <p class="muted">${escapeHtml(message.senderName)} to ${escapeHtml(message.receiverName)} - ${new Date(message.createdAt).toLocaleString()}</p>
                <p>${escapeHtml(message.text)}</p>
                <div class="listing-actions">
                  <button class="secondary-btn" type="button" data-reply-message="${message.id}">Reply</button>
                </div>
              </div>
            `
          )
          .join("")
      : `<div class="account-card"><p class="muted">No chats yet. Start one from any product card.</p></div>`;
    return;
  }

  if (state.accountTab === "admin") {
    const admin = data.admin || {};
    const products = admin.products || [];
    const reviews = admin.reviews || [];
    const chats = admin.chats || [];
    elements.accountContent.innerHTML = `
      <div class="admin-dashboard">
        <div class="admin-stat"><strong>${products.length}</strong><span>Listings</span></div>
        <div class="admin-stat"><strong>${reviews.length}</strong><span>Reviews</span></div>
        <div class="admin-stat"><strong>${chats.length}</strong><span>Chats</span></div>
      </div>
      <h3 class="account-section-title">Listings Control</h3>
      ${
        products.length
          ? products
              .map(
                (product) => `
                  <div class="account-card">
                    <h3>${escapeHtml(product.name)}</h3>
                    <p class="muted">${escapeHtml(product.seller)} - ${escapeHtml(product.city || "")} - ${escapeHtml(product.status || "Available")}</p>
                    <div class="listing-actions">
                      <button class="secondary-btn" type="button" data-status-listing="${product.id}" data-status-value="Available">Available</button>
                      <button class="secondary-btn" type="button" data-status-listing="${product.id}" data-status-value="Sold">Sold</button>
                      <button class="secondary-btn danger" type="button" data-delete-listing="${product.id}">Remove</button>
                    </div>
                  </div>
                `
              )
              .join("")
          : `<div class="account-card"><p class="muted">No listings to manage.</p></div>`
      }
      <h3 class="account-section-title">Reviews Control</h3>
      ${
        reviews.length
          ? reviews
              .map(
                (review) => `
                  <div class="account-card">
                    <h3>${escapeHtml(review.sellerName)} - ${escapeHtml(review.rating)} stars</h3>
                    <p class="muted">${escapeHtml(review.productName || "Product")} by ${escapeHtml(review.reviewerName)}</p>
                    <p>${escapeHtml(review.comment)}</p>
                    <div class="listing-actions">
                      <button class="secondary-btn danger" type="button" data-delete-review="${encodeURIComponent(review.sellerId)}:${encodeURIComponent(review.id)}">Remove Review</button>
                    </div>
                  </div>
                `
              )
              .join("")
          : `<div class="account-card"><p class="muted">No reviews yet.</p></div>`
      }
    `;
    return;
  }

  const listings = data.listings || [];
  elements.accountContent.innerHTML = listings.length
    ? listings
        .map(
          (product) => `
            <div class="account-card">
              <h3>${escapeHtml(product.name)}</h3>
              <p class="muted">${escapeHtml(product.category)} - ${escapeHtml(product.type)} - ${formatPrice(product)} - ${escapeHtml(product.status || "Available")}</p>
              <p>${escapeHtml(product.description)}</p>
              <div class="listing-actions">
                <button class="secondary-btn" type="button" data-edit-listing="${product.id}">Update</button>
                <button class="secondary-btn" type="button" data-status-listing="${product.id}" data-status-value="Available">Available</button>
                <button class="secondary-btn" type="button" data-status-listing="${product.id}" data-status-value="Sold">Sold</button>
                <button class="secondary-btn" type="button" data-delete-listing="${product.id}">Remove</button>
              </div>
            </div>
          `
        )
        .join("")
    : `<div class="account-card"><p class="muted">You have not listed any products yet.</p></div>`;
}

async function openAccount() {
  requireLogin(async () => {
    try {
      state.accountTab = "details";
      await loadAccount();
      elements.accountModal.showModal();
    } catch (error) {
      showToast(error.message);
    }
  });
}

function openReserveRequest(productId = null) {
  state.pendingReserveProductId = productId;
  elements.reserveModal.showModal();
}

function openSellerAccept(orderId) {
  state.pendingAcceptOrderId = orderId;
  elements.sellerPickupLocation.value = "";
  elements.sellerPickupTime.value = "";
  elements.sellerPickupNote.value = "";
  elements.sellerAcceptModal.showModal();
}

async function addToCart(productId, startReserve = false) {
  requireLogin(async () => {
    try {
      const data = await api("/api/cart", {
        method: "POST",
        body: JSON.stringify({ productId }),
      });
      state.cart = data.cart;
      renderCart();
      if (startReserve) {
        showToast("Added to cart. Send the request to the seller for this product.");
        openReserveRequest(productId);
      } else {
        showToast("Added to cart.");
      }
    } catch (error) {
      showToast(error.message);
    }
  });
}

async function toggleWishlist(productId) {
  requireLogin(async () => {
    try {
      const inWishlist = state.wishlist.includes(productId);
      const data = await api(inWishlist ? `/api/wishlist/${encodeURIComponent(productId)}` : "/api/wishlist", {
        method: inWishlist ? "DELETE" : "POST",
        body: inWishlist ? undefined : JSON.stringify({ productId }),
      });
      state.wishlist = data.wishlist;
      renderProducts();
      if (state.accountData) await loadAccount();
      showToast(inWishlist ? "Removed from wishlist." : "Saved to wishlist.");
    } catch (error) {
      showToast(error.message);
    }
  });
}

async function removeFromCart(productId) {
  try {
    const data = await api(`/api/cart/${encodeURIComponent(productId)}`, { method: "DELETE" });
    state.cart = data.cart;
    renderCart();
  } catch (error) {
    showToast(error.message);
  }
}

function openListingEditor(product) {
  state.editingProductId = product?.id || null;
  document.querySelector("#productName").value = product?.name || "";
  document.querySelector("#productCategory").value = product?.category || "Books";
  document.querySelector("#productType").value = product?.type || "Sell";
  document.querySelector("#productPrice").value = product?.price || "";
  document.querySelector("#productLocation").value = product?.location || "";
  document.querySelector("#productCollege").value = product?.college || "";
  document.querySelector("#productCity").value = product?.city || "";
  document.querySelector("#sellerPhone").value = product?.sellerPhone || "";
  document.querySelector("#productDescription").value = product?.description || "";
  document.querySelector("#productImage").value = "";
  elements.listingModal.querySelector("h2").textContent = product ? "Update Product" : "List a Product";
  elements.listingModal.querySelector('button[type="submit"]').textContent = product ? "Save Changes" : "Publish Listing";
  elements.listingModal.showModal();
}

function openChat(product, replyMessage = null) {
  state.activeChatProduct = product || {
    id: replyMessage?.productId || "",
    name: replyMessage?.productName || "General chat",
    sellerId: replyMessage?.senderId === state.currentUser?.id ? replyMessage?.receiverId : replyMessage?.senderId,
    seller: replyMessage?.senderId === state.currentUser?.id ? replyMessage?.receiverName : replyMessage?.senderName,
  };
  if (product) {
    state.activeChatProduct = { ...product, sellerId: productSellerId(product) };
  }
  elements.chatTitle.textContent = `Chat about ${state.activeChatProduct.name}`;
  elements.chatSubtitle.textContent = `Message ${state.activeChatProduct.seller || "seller"} directly.`;
  const messages = (state.accountData?.chats || []).filter(
    (message) =>
      message.productId === state.activeChatProduct.id &&
      (message.senderId === state.activeChatProduct.sellerId || message.receiverId === state.activeChatProduct.sellerId)
  );
  elements.chatMessages.innerHTML = messages.length
    ? messages
        .map(
          (message) => `
            <div class="chat-bubble ${message.senderId === state.currentUser?.id ? "mine" : ""}">
              <strong>${escapeHtml(message.senderName)}</strong>
              <p>${escapeHtml(message.text)}</p>
            </div>
          `
        )
        .join("")
    : `<p class="muted">No messages yet.</p>`;
  if (!elements.chatModal.open) elements.chatModal.showModal();
}

function findOrder(orderId) {
  const data = state.accountData || {};
  const allOrders = [...(data.orders || []), ...(data.sellerRequests || []), ...(data.admin?.orders || [])];
  return allOrders.find((order) => order.id === orderId);
}

function openOrderChat(order) {
  const item = order.items?.[0] || {};
  const isBuyer = order.buyerId === state.currentUser?.id;
  openChat({
    id: item.id || order.id,
    name: item.name || "Reservation request",
    sellerId: isBuyer ? item.sellerId : order.buyerId,
    seller: isBuyer ? item.seller || "Seller" : order.buyerName || "Buyer",
  });
}

function openReview(product) {
  state.activeReviewProduct = product;
  elements.reviewTitle.textContent = `Review ${product.seller}`;
  elements.reviewSubtitle.textContent = `For ${product.name}`;
  elements.reviewForm.reset();
  elements.reviewModal.showModal();
}

function closeListingEditor() {
  state.editingProductId = null;
  elements.listingForm.reset();
  elements.listingModal.querySelector("h2").textContent = "List a Product";
  elements.listingModal.querySelector('button[type="submit"]').textContent = "Publish Listing";
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" };
    return entities[char];
  });
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read the selected image."));
    reader.readAsDataURL(file);
  });
}

async function loadPublicConfig() {
  try {
    const data = await api("/api/config");
    state.googleClientId = data.googleClientId || "";
  } catch {
    state.googleClientId = "";
  }
}

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("Could not load Google sign-in."));
    document.head.appendChild(script);
  });
}

async function renderGoogleButton() {
  elements.googleSignInButton.innerHTML = "";
  elements.googleUnavailable.hidden = Boolean(state.googleClientId);
  if (!state.googleClientId) return;

  try {
    await loadGoogleScript();
    window.google.accounts.id.initialize({
      client_id: state.googleClientId,
      callback: handleGoogleCredential,
    });
    window.google.accounts.id.renderButton(elements.googleSignInButton, {
      theme: "outline",
      size: "large",
      width: Math.min(420, elements.googleSignInButton.clientWidth || 360),
      text: state.authMode === "login" ? "signin_with" : "signup_with",
    });
    state.googleReady = true;
  } catch (error) {
    elements.googleUnavailable.hidden = false;
    elements.googleUnavailable.textContent = error.message;
  }
}

async function handleGoogleCredential(response) {
  try {
    const data = await api("/api/google-login", {
      method: "POST",
      body: JSON.stringify({ credential: response.credential }),
    });
    completeLogin(data);
  } catch (error) {
    showToast(error.message);
  }
}

async function completeLogin(data) {
  state.currentUser = data.user;
  state.token = data.token;
  setJson(storageKeys.session, { user: state.currentUser, token: state.token });
  elements.authForm.reset();
  elements.authModal.close();
  updateAuthUi();
  await loadCart();
  await loadWishlist();
  showToast(`Welcome, ${state.currentUser.name}.`);

  if (state.pendingAfterLogin) {
    const next = state.pendingAfterLogin;
    state.pendingAfterLogin = null;
    next();
  }
}

elements.authBtn.addEventListener("click", async () => {
  if (state.currentUser) {
    try {
      await api("/api/logout", { method: "POST" });
    } catch {
      // Logging out locally is still useful if the server session already expired.
    }
    state.currentUser = null;
    state.token = null;
    state.cart = [];
    state.wishlist = [];
    state.accountData = null;
    localStorage.removeItem(storageKeys.session);
    updateAuthUi();
    renderCart();
    renderProducts();
    showToast("Logged out.");
    return;
  }
  openAuth("login");
});

elements.authToggle.addEventListener("click", () => {
  openAuth(state.authMode === "login" ? "register" : "login");
});

elements.authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = {
    name: elements.nameInput.value.trim(),
    email: elements.emailInput.value.trim().toLowerCase(),
    password: elements.passwordInput.value,
  };

  try {
    const data = await api(state.authMode === "register" ? "/api/register" : "/api/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    await completeLogin(data);
  } catch (error) {
    showToast(error.message);
  }
});

elements.listingForm.addEventListener("submit", (event) => {
  event.preventDefault();
  requireLogin(async () => {
    const wasEditing = Boolean(state.editingProductId);
    const existingProduct = state.products.find((product) => product.id === state.editingProductId);
    const imageInput = document.querySelector("#productImage");
    const imageFiles = [...(imageInput.files || [])].slice(0, 5);
    let imageData = existingProduct?.imageData || "";
    let images = existingProduct?.images?.length ? existingProduct.images : imageData ? [imageData] : [];

    if (imageFiles.length) {
      if (imageFiles.some((file) => !file.type.startsWith("image/"))) {
        showToast("Please choose a valid image file.");
        return;
      }
      if (imageFiles.some((file) => file.size > 2 * 1024 * 1024)) {
        showToast("Each product image must be smaller than 2 MB.");
        return;
      }

      try {
        images = await Promise.all(imageFiles.map(readFileAsDataUrl));
        imageData = images[0] || "";
      } catch (error) {
        showToast(error.message);
        return;
      }
    }

    const product = {
      name: document.querySelector("#productName").value.trim(),
      category: document.querySelector("#productCategory").value,
      type: document.querySelector("#productType").value,
      price: Number(document.querySelector("#productPrice").value),
      location: document.querySelector("#productLocation").value.trim(),
      college: document.querySelector("#productCollege").value.trim(),
      city: document.querySelector("#productCity").value.trim(),
      sellerPhone: document.querySelector("#sellerPhone").value.trim(),
      description: document.querySelector("#productDescription").value.trim(),
      imageData,
      images,
    };

    try {
      const data = await api(state.editingProductId ? `/api/products/${encodeURIComponent(state.editingProductId)}` : "/api/products", {
        method: state.editingProductId ? "PUT" : "POST",
        body: JSON.stringify(product),
      });
      if (wasEditing) {
        state.products = state.products.map((item) => (item.id === data.product.id ? data.product : item));
      } else {
        state.products.unshift(data.product);
      }
      closeListingEditor();
      elements.listingModal.close();
      renderProducts();
      if (state.accountData) await loadAccount();
      showToast(wasEditing ? "Your listing is updated." : "Your listing is saved in the database.");
      document.querySelector("#listings").scrollIntoView({ behavior: "smooth" });
    } catch (error) {
      showToast(error.message);
    }
  });
});

elements.productGrid.addEventListener("click", (event) => {
  const cartButton = event.target.closest("[data-add-cart]");
  if (cartButton) {
    addToCart(cartButton.dataset.addCart, true);
    return;
  }

  const wishlistButton = event.target.closest("[data-wishlist]");
  if (wishlistButton) {
    toggleWishlist(wishlistButton.dataset.wishlist);
    return;
  }

  const chatButton = event.target.closest("[data-chat-product]");
  if (chatButton) {
    const product = state.products.find((item) => item.id === chatButton.dataset.chatProduct);
    if (!product) return;
    requireLogin(async () => {
      if (productSellerId(product) === state.currentUser.id) {
        showToast("This is your own listing.");
        return;
      }
      if (!state.accountData) await loadAccount();
      openChat(product);
    });
    return;
  }

  const reviewButton = event.target.closest("[data-review-product]");
  if (reviewButton) {
    const product = state.products.find((item) => item.id === reviewButton.dataset.reviewProduct);
    if (!product) return;
    requireLogin(async () => {
      if (productSellerId(product) === state.currentUser.id) {
        showToast("You cannot review your own listing.");
        return;
      }
      if (!state.accountData) await loadAccount();
      if (!hasPurchased(product)) {
        showToast("Buy this item before reviewing the seller.");
        return;
      }
      openReview(product);
    });
  }
});

elements.accountBtn.addEventListener("click", openAccount);

elements.accountModal.addEventListener("click", async (event) => {
  const tabButton = event.target.closest("[data-account-tab]");
  if (tabButton) {
    state.accountTab = tabButton.dataset.accountTab;
    renderAccount();
    return;
  }

  const editButton = event.target.closest("[data-edit-listing]");
  if (editButton) {
    const product = state.products.find((item) => item.id === editButton.dataset.editListing);
    if (product) openListingEditor(product);
    return;
  }

  const cartButton = event.target.closest("[data-add-cart]");
  if (cartButton) {
    addToCart(cartButton.dataset.addCart);
    return;
  }

  const wishlistButton = event.target.closest("[data-wishlist]");
  if (wishlistButton) {
    toggleWishlist(wishlistButton.dataset.wishlist);
    return;
  }

  const replyButton = event.target.closest("[data-reply-message]");
  if (replyButton) {
    const message = state.accountData?.chats?.find((item) => item.id === replyButton.dataset.replyMessage);
    if (message) openChat(null, message);
    return;
  }

  const orderChatButton = event.target.closest("[data-order-chat]");
  if (orderChatButton) {
    const order = findOrder(orderChatButton.dataset.orderChat);
    if (order) openOrderChat(order);
    return;
  }

  const acceptOrderButton = event.target.closest("[data-accept-order]");
  if (acceptOrderButton) {
    openSellerAccept(acceptOrderButton.dataset.acceptOrder);
    return;
  }

  const orderActionButton = event.target.closest("[data-order-action]");
  if (orderActionButton) {
    try {
      await api(`/api/orders/${encodeURIComponent(orderActionButton.dataset.orderAction)}`, {
        method: "PUT",
        body: JSON.stringify({ action: orderActionButton.dataset.orderValue }),
      });
      await loadProducts();
      await loadAccount();
      renderCart();
      showToast("Order updated.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }

  const deleteButton = event.target.closest("[data-delete-listing]");
  if (deleteButton) {
    try {
      await api(`/api/products/${encodeURIComponent(deleteButton.dataset.deleteListing)}`, { method: "DELETE" });
      state.products = state.products.filter((product) => product.id !== deleteButton.dataset.deleteListing);
      await loadAccount();
      renderProducts();
      showToast("Listing removed.");
    } catch (error) {
      showToast(error.message);
    }
    return;
  }

  const statusButton = event.target.closest("[data-status-listing]");
  if (statusButton) {
    const product = state.products.find((item) => item.id === statusButton.dataset.statusListing);
    if (!product) return;
    try {
      const data = await api(`/api/products/${encodeURIComponent(product.id)}`, {
        method: "PUT",
        body: JSON.stringify({ ...product, status: statusButton.dataset.statusValue }),
      });
      state.products = state.products.map((item) => (item.id === data.product.id ? data.product : item));
      await loadAccount();
      renderProducts();
      showToast(`Listing marked ${data.product.status}.`);
    } catch (error) {
      showToast(error.message);
    }
    return;
  }

  const reviewDeleteButton = event.target.closest("[data-delete-review]");
  if (reviewDeleteButton) {
    const [sellerId, reviewId] = reviewDeleteButton.dataset.deleteReview.split(":").map(decodeURIComponent);
    try {
      await api(`/api/reviews/${encodeURIComponent(sellerId)}/${encodeURIComponent(reviewId)}`, { method: "DELETE" });
      await loadAccount();
      await loadProducts();
      showToast("Review removed.");
    } catch (error) {
      showToast(error.message);
    }
  }
});

document.querySelector(".market-preview").addEventListener("click", (event) => {
  const button = event.target.closest("[data-preview-cart]");
  if (button) addToCart(button.dataset.previewCart);
});

elements.cartItems.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-cart]");
  if (button) removeFromCart(button.dataset.removeCart);
});

elements.chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.activeChatProduct) return;
  try {
    const data = await api("/api/chats", {
      method: "POST",
      body: JSON.stringify({
        receiverId: state.activeChatProduct.sellerId,
        receiverName: state.activeChatProduct.seller,
        productId: state.activeChatProduct.id,
        productName: state.activeChatProduct.name,
        text: elements.chatText.value.trim(),
      }),
    });
    elements.chatText.value = "";
    if (!state.accountData) state.accountData = { chats: [] };
    state.accountData.chats = [...(state.accountData.chats || []), data.message];
    openChat(state.activeChatProduct);
    showToast("Message sent.");
  } catch (error) {
    showToast(error.message);
  }
});

elements.reviewForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!state.activeReviewProduct) return;
  try {
    await api("/api/reviews", {
      method: "POST",
      body: JSON.stringify({
        sellerId: productSellerId(state.activeReviewProduct),
        sellerName: state.activeReviewProduct.seller,
        productId: state.activeReviewProduct.id,
        productName: state.activeReviewProduct.name,
        rating: Number(elements.reviewRating.value),
        comment: elements.reviewComment.value.trim(),
      }),
    });
    elements.reviewModal.close();
    await loadProducts();
    showToast("Review submitted.");
  } catch (error) {
    showToast(error.message);
  }
});

[elements.searchInput, elements.categoryFilter, elements.typeFilter, elements.cityFilter, elements.minPriceFilter, elements.maxPriceFilter, elements.sortFilter].forEach((element) => {
  element.addEventListener("input", renderProducts);
});

[elements.sellBtn, elements.heroSellBtn, elements.footerSellBtn, elements.listingAddBtn].forEach((button) => {
  button.addEventListener("click", () => requireLogin(() => openListingEditor(null)));
});

[elements.browseBtn, elements.heroBrowseBtn].forEach((button) => {
  button.addEventListener("click", () => document.querySelector("#listings").scrollIntoView({ behavior: "smooth" }));
});

elements.footerCartBtn.addEventListener("click", () => {
  renderCart();
  elements.cartModal.showModal();
});

elements.footerAuthBtn.addEventListener("click", () => {
  if (state.currentUser) {
    showToast(`You are logged in as ${state.currentUser.name}.`);
    return;
  }
  openAuth("login");
});

elements.cartBtn.addEventListener("click", () => {
  renderCart();
  elements.cartModal.showModal();
});

elements.checkoutBtn.addEventListener("click", () => {
  requireLogin(async () => {
    if (!state.cart.length) {
      showToast("Add something to the cart first.");
      return;
    }
    openReserveRequest();
  });
});

elements.reserveForm.addEventListener("submit", (event) => {
  event.preventDefault();
  requireLogin(async () => {
    try {
      const data = await api("/api/checkout", { method: "POST" });
      state.cart = data.cart;
      await loadProducts();
      renderCart();
      elements.reserveModal.close();
      elements.cartModal.close();
      if (state.accountData) await loadAccount();
      const productNames = data.order.items.map((item) => item.name).join(", ");
      showToast(`Request sent to seller for ${productNames}. Pickup/contact details appear after confirmation.`);
    } catch (error) {
      showToast(error.message);
    }
  });
});

elements.sellerAcceptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!state.pendingAcceptOrderId) return;
  requireLogin(async () => {
    try {
      await api(`/api/orders/${encodeURIComponent(state.pendingAcceptOrderId)}`, {
        method: "PUT",
        body: JSON.stringify({
          action: "accept",
          pickupLocation: elements.sellerPickupLocation.value.trim(),
          pickupTime: elements.sellerPickupTime.value.trim(),
          pickupNote: elements.sellerPickupNote.value.trim(),
        }),
      });
      state.pendingAcceptOrderId = null;
      elements.sellerAcceptModal.close();
      await loadProducts();
      await loadAccount();
      showToast("Request accepted. Pickup details are now visible to the buyer.");
    } catch (error) {
      showToast(error.message);
    }
  });
});

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => document.querySelector(`#${button.dataset.close}`).close());
});

elements.listingModal.addEventListener("close", closeListingEditor);

loadPublicConfig().then(() => {
  updateAuthUi();
  loadProducts().catch((error) => showToast(error.message));
  loadCart();
  loadWishlist();
});
