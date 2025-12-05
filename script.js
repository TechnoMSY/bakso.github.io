const STORAGE_KEYS = {
  USERS: "bakso_users",
  PRODUCTS: "bakso_products",
  ORDERS: "bakso_orders",
  SESSION: "bakso_session",
};

const API_ENDPOINTS = {
  USERS: "data/users.json",
  REGISTER: "register.php",
};

const DEFAULT_ADMINS = [
  {
    username: "admin",
    password: "admin123",
    fullName: "Admin Utama",
    role: "admin",
  },
];

const DEFAULT_PRODUCTS = [
  {
    id: crypto.randomUUID(),
    name: "Bakso Urat Pedas",
    price: 18000,
    image:
      "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=500&q=60",
    description: "Bakso urat kenyal dengan kuah gurih pedas.",
  },
  {
    id: crypto.randomUUID(),
    name: "Bakso Telur",
    price: 22000,
    image:
      "https://images.unsplash.com/photo-1514996937319-344454492b37?auto=format&fit=crop&w=500&q=60",
    description: "Bakso isi telur dengan sambal kecap spesial.",
  },
];

let users = [];
let products = [];
let orders = [];
let currentUser = null;
let currentSession = null;
let hasMigratedOrders = false;
let usersFetchPromise = null;

function loadData() {
  users = JSON.parse(localStorage.getItem(STORAGE_KEYS.USERS)) || DEFAULT_ADMINS;
  products =
    JSON.parse(localStorage.getItem(STORAGE_KEYS.PRODUCTS)) || DEFAULT_PRODUCTS;
  orders = JSON.parse(localStorage.getItem(STORAGE_KEYS.ORDERS)) || [];
  migrateOrders();
  currentSession =
    JSON.parse(localStorage.getItem(STORAGE_KEYS.SESSION)) || null;
  matchSessionUser();
}

function saveData() {
  localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(products));
  localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
}

function matchSessionUser() {
  if (!currentSession) {
    currentUser = null;
    return;
  }
  currentUser =
    users.find(
      (user) =>
        user.username === currentSession.username &&
        user.role === currentSession.role
    ) || null;
}

function createProductSnapshot(product) {
  return {
    id: product.id,
    name: product.name,
    price: product.price,
    image: product.image,
    description: product.description,
  };
}

function migrateOrders() {
  let updated = false;
  orders = orders.map((order) => {
    if (order.productSnapshot) return order;
    const product = products.find((item) => item.id === order.productId);
    if (!product) return order;
    updated = true;
    return {
      ...order,
      productSnapshot: createProductSnapshot(product),
    };
  });
  if (updated && !hasMigratedOrders) {
    hasMigratedOrders = true;
    saveData();
  }
}

function saveSession(user) {
  const payload = {
    username: user.username,
    role: user.role,
  };
  localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(payload));
  currentSession = payload;
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEYS.SESSION);
  currentSession = null;
}

function ensureAdminExists() {
  const hasAdmin = users.some((user) => user.role === "admin");
  if (!hasAdmin) {
    users = [DEFAULT_ADMINS[0], ...users];
  }
}

function formatCurrency(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

async function handleLogin(event) {
  event.preventDefault();
  if (usersFetchPromise) {
    try {
      await usersFetchPromise;
    } catch (error) {
      console.error("Gagal sinkron data pengguna:", error);
    }
  }

  const role = document.getElementById("loginRole").value;
  const username = document.getElementById("loginUsername").value.trim();
  const password = document.getElementById("loginPassword").value.trim();

  const user = users.find(
    (u) => u.username === username && u.password === password && u.role === role
  );

  if (!user) {
    alert("Akun tidak ditemukan atau salah role/password.");
    return;
  }

  currentUser = user;
  saveSession(user);
  document.getElementById("loginForm").reset();
  if (user.role === "admin") {
    window.location.href = "admin.html";
  } else {
    window.location.href = "pembeli.html";
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const form = event.target;
  const formData = new FormData(form);

  try {
    const response = await fetch(API_ENDPOINTS.REGISTER, {
      method: "POST",
      body: formData,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      throw new Error(result?.message || "Registrasi gagal, coba lagi.");
    }
    alert(result.message || "Registrasi berhasil, silakan login.");
    form.reset();
    usersFetchPromise = fetchUsersFromServer();
    await usersFetchPromise;
  } catch (error) {
    alert(error.message || "Registrasi gagal, periksa koneksi Anda.");
  }
}

function handleAddProduct(event) {
  event.preventDefault();
  const name = document.getElementById("productName").value.trim();
  const price = parseInt(document.getElementById("productPrice").value, 10);
  const image = document.getElementById("productImage").value.trim();
  const description = document
    .getElementById("productDescription")
    .value.trim();

  if (!Number.isFinite(price) || price <= 0) {
    alert("Harga tidak valid.");
    return;
  }

  const newProduct = {
    id: crypto.randomUUID(),
    name,
    price,
    image,
    description,
  };

  products.unshift(newProduct);
  saveData();
  document.getElementById("productForm").reset();
  renderProductLists();
}

function handleBuy(productId) {
  if (!currentUser) return;
  const product = products.find((item) => item.id === productId);
  if (!product) return;
  const productSnapshot = createProductSnapshot(product);

  const order = {
    id: crypto.randomUUID(),
    productId,
    buyer: currentUser.username,
    date: new Date().toISOString(),
    productSnapshot,
  };

  orders.unshift(order);
  saveData();
  renderOrders();
  alert(`Berhasil membeli ${product.name}`);
}

function renderProductCard(product, isAdminView = false) {
  const template = document
    .getElementById("productTemplate")
    .content.cloneNode(true);
  const card = template.querySelector(".product-card");
  const actionButton = card.querySelector("button");
  card.querySelector("img").src = product.image;
  card.querySelector("img").alt = product.name;
  card.querySelector("h4").textContent = product.name;
  card.querySelector(".description").textContent = product.description;
  card.querySelector(".price").textContent = formatCurrency(product.price);

  if (isAdminView) {
    actionButton.textContent = "Hapus Menu";
    actionButton.classList.add("ghost");
    actionButton.addEventListener("click", () => deleteProduct(product.id));
  } else {
    actionButton.textContent = "Beli Sekarang";
    actionButton.addEventListener("click", () => handleBuy(product.id));
  }

  return template;
}

function renderProductLists() {
  const adminList = document.getElementById("adminProductList");
  const userList = document.getElementById("userProductList");

  if (adminList) {
    adminList.innerHTML = "";
    products.forEach((product) =>
      adminList.appendChild(renderProductCard(product, true))
    );
  }

  if (userList) {
    userList.innerHTML = "";
    products.forEach((product) =>
      userList.appendChild(renderProductCard(product, false))
    );
  }
}

function renderOrders() {
  const list = document.getElementById("orderHistory");
  if (!list) return;
  list.innerHTML = "";

  const userOrders = orders.filter(
    (order) => order.buyer === currentUser?.username
  );

  userOrders.forEach((order) => {
    const snapshot = order.productSnapshot;
    if (!snapshot) return;
    const li = document.createElement("li");
    li.className = "order-card";
    const date = new Date(order.date);

    li.innerHTML = `
      <div class="order-card__info">
        <img src="${snapshot.image}" alt="${snapshot.name}" />
        <div>
          <p class="eyebrow">${date.toLocaleDateString("id-ID", {
            dateStyle: "medium",
          })}</p>
          <h4>${snapshot.name}</h4>
          <p>${formatCurrency(snapshot.price)}</p>
        </div>
      </div>
    `;

    const actionGroup = document.createElement("div");
    actionGroup.className = "order-card__actions";

    const detailBtn = document.createElement("button");
    detailBtn.type = "button";
    detailBtn.className = "ghost";
    detailBtn.textContent = "Detail";
    detailBtn.addEventListener("click", () => openOrderDetail(order));

    actionGroup.appendChild(detailBtn);
    li.appendChild(actionGroup);
    list.appendChild(li);
  });

  const latestText = userOrders.length
    ? new Date(userOrders[0].date).toLocaleString("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Belum ada pesanan";

  const favoriteMap = userOrders.reduce((acc, order) => {
    const product = products.find((item) => item.id === order.productId);
    if (!product) return acc;
    acc[product.name] = (acc[product.name] || 0) + 1;
    return acc;
  }, {});

  const favoriteEntry = Object.entries(favoriteMap).sort((a, b) => b[1] - a[1])[0];
  const favoriteText = favoriteEntry ? `${favoriteEntry[0]} (${favoriteEntry[1]}x)` : "Belum ada data";

  const orderCountEl = document.getElementById("orderCount");
  if (orderCountEl) orderCountEl.textContent = userOrders.length;

  const lastOrderEl = document.getElementById("lastOrder");
  if (lastOrderEl) lastOrderEl.textContent = latestText;

  const favoriteEl = document.getElementById("favoriteMenu");
  if (favoriteEl) favoriteEl.textContent = favoriteText;

  const orderBadge = document.getElementById("orderBadge");
  if (orderBadge) orderBadge.textContent = `${userOrders.length} pesanan`;
}

function deleteProduct(productId) {
  if (!confirm("Yakin ingin menghapus menu ini?")) return;
  products = products.filter((product) => product.id !== productId);
  saveData();
  renderProductLists();
}

function logout() {
  currentUser = null;
  clearSession();
  window.location.href = "index.html";
}

function requireRole(role) {
  if (!currentUser || currentUser.role !== role) {
    window.location.href = "index.html";
    return false;
  }
  return true;
}

function bindEvents() {
  const loginForm = document.getElementById("loginForm");
  if (loginForm) loginForm.addEventListener("submit", handleLogin);

  const registerForm = document.getElementById("registerForm");
  if (registerForm) registerForm.addEventListener("submit", handleRegister);

  const productForm = document.getElementById("productForm");
  if (productForm) productForm.addEventListener("submit", handleAddProduct);

  document
    .querySelectorAll('[data-action="logout"]')
    .forEach((btn) => btn.addEventListener("click", logout));
}

function fillOrderDetail(order) {
  const modal = document.getElementById("orderDetailModal");
  if (!modal) return;
  const snapshot = order.productSnapshot;
  if (!snapshot) return;

  modal.querySelector('[data-detail="image"]').src = snapshot.image;
  modal.querySelector('[data-detail="image"]').alt = snapshot.name;
  modal.querySelector('[data-detail="name"]').textContent = snapshot.name;
  modal.querySelector('[data-detail="price"]').textContent = formatCurrency(
    snapshot.price
  );
  modal.querySelector('[data-detail="description"]').textContent =
    snapshot.description;
  modal.querySelector('[data-detail="order-id"]').textContent = order.id;
  modal.querySelector('[data-detail="order-date"]').textContent =
    new Date(order.date).toLocaleString("id-ID", {
      dateStyle: "full",
      timeStyle: "short",
    });
}

function openOrderDetail(order) {
  const modal = document.getElementById("orderDetailModal");
  if (!modal) return;
  fillOrderDetail(order);
  modal.classList.add("open");
  document.body.classList.add("modal-open");
}

function closeOrderDetail() {
  const modal = document.getElementById("orderDetailModal");
  if (!modal) return;
  modal.classList.remove("open");
  document.body.classList.remove("modal-open");
}

function bindOrderDetailControls() {
  const modal = document.getElementById("orderDetailModal");
  if (!modal) return;
  modal
    .querySelectorAll('[data-close-modal="order"]')
    .forEach((el) => el.addEventListener("click", closeOrderDetail));
  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeOrderDetail();
    }
  });
}

async function fetchUsersFromServer() {
  try {
    const response = await fetch(`${API_ENDPOINTS.USERS}?_=${Date.now()}`, {
      headers: {
        "Cache-Control": "no-cache",
      },
    });
    if (!response.ok) {
      throw new Error("Gagal mengambil data pengguna.");
    }
    const data = await response.json();
    if (!Array.isArray(data)) {
      throw new Error("Format data pengguna tidak valid.");
    }
    users = data;
    ensureAdminExists();
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    matchSessionUser();
  } catch (error) {
    console.warn(error.message);
    ensureAdminExists();
  }
}

function hydrateAdminPage() {
  if (!requireRole("admin")) return;
  const adminNameEl = document.getElementById("adminName");
  if (adminNameEl) adminNameEl.textContent = currentUser.fullName;
  renderProductLists();
}

function hydrateBuyerPage() {
  if (!requireRole("pembeli")) return;
  const buyerNameEl = document.getElementById("buyerName");
  if (buyerNameEl) buyerNameEl.textContent = currentUser.fullName;
  renderProductLists();
  renderOrders();
  bindOrderDetailControls();
}

function init() {
  loadData();
  ensureAdminExists();
  usersFetchPromise = fetchUsersFromServer();
  bindEvents();

  const page = document.body?.dataset?.page || "login";
  const hydrate = () => {
    if (page === "admin") {
      hydrateAdminPage();
    } else if (page === "pembeli") {
      hydrateBuyerPage();
    }
  };

  if (usersFetchPromise) {
    usersFetchPromise.finally(hydrate);
  } else {
    hydrate();
  }
}

document.addEventListener("DOMContentLoaded", init);

