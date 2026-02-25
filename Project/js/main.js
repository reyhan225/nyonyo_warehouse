/**
 * NYONYO WAREHOUSE — main.js
 * Arsitektur modular dengan state management terpusat,
 * modal dialog, search/filter realtime, dan stat chips.
 */

import { auth, provider, db } from "./firebase.js";

import {
  signInWithPopup,
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  collection,
  addDoc,
  onSnapshot,
  serverTimestamp,
  query,
  orderBy,
  doc,
  updateDoc,
  deleteDoc,
  increment,
  where,
  getDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* ============================================================
   CONFIG
============================================================ */

const CONFIG = Object.freeze({
  ADMIN_EMAILS:      ["reyhanmuhamadrizki1@gmail.com"],
  HISTORY_DAYS:      7,
  TOAST_DURATION_MS: 3200,
  CHART_COLOR:       "rgba(56,189,248,0.75)",
  CHART_BORDER:      "rgba(56,189,248,1)",
});

/* ============================================================
   STATE — satu sumber kebenaran untuk data produk & filter
============================================================ */

const state = {
  products:       [],   // [{id, ...data}] — cache snapshot terakhir
  searchQuery:    "",
  filterCategory: "",
};

/* ============================================================
   DOM — referensi elemen, hanya diambil sekali
============================================================ */

/** Wrapper getElementById dengan peringatan jika elemen tidak ditemukan. */
function getElementById(id) {
  const el = document.getElementById(id);
  if (!el) console.warn(`[DOM] Elemen #${id} tidak ditemukan.`);
  return el;
}

const DOM = {
  // Auth
  loginBtn:         getElementById("loginBtn"),
  logoutBtn:        getElementById("logoutBtn"),
  userEmail:        getElementById("userEmail"),
  userAvatar:       getElementById("userAvatar"),
  adminSection:     getElementById("adminSection"),

  // Form produk
  productForm:      getElementById("productForm"),
  productName:      getElementById("productName"),
  productQty:       getElementById("productQty"),
  productPrice:     getElementById("productPrice"),
  productStatus:    getElementById("productStatus"),
  productLocation:  getElementById("productLocation"),
  productCategory:  getElementById("productCategory"),

  // Kategori
  newCategoryInput: getElementById("newCategoryName"),
  addCategoryBtn:   getElementById("addCategoryBtn"),

  // Tabel & list
  productList:      getElementById("productList"),
  historyList:      getElementById("historyList"),

  // Filter
  searchInput:      getElementById("searchInput"),
  filterCategory:   getElementById("filterCategory"),

  // Stat chips
  statTotalItems:   getElementById("statTotalItems"),
  statTotalQty:     getElementById("statTotalQty"),
  statTotalValue:   getElementById("statTotalValue"),

  // Total aset banner
  totalAssetEl:     getElementById("totalAssetValue"),

  // Export
  exportCSVBtn:     getElementById("exportCSV"),
  exportExcelBtn:   getElementById("exportExcel"),

  // Chart
  stockChartCanvas: getElementById("stockChart"),
};

/* ============================================================
   UTILS
============================================================ */

/** Memformat angka ke format Rupiah Indonesia. */
function formatRupiah(value) {
  return "Rp\u00A0" + Number(value || 0).toLocaleString("id-ID");
}

/** Memparse string harga berformat titik (misal "1.500.000") ke number. */
function parsePrice(str) {
  return Number(String(str).replace(/\D/g, "")) || 0;
}

/** Mencegah XSS dengan meng-escape karakter HTML berbahaya. */
function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/** Memformat timestamp Firestore ke locale Indonesia. */
function formatDate(timestamp) {
  if (!timestamp) return "-";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return date.toLocaleString("id-ID", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

/** Memotong teks panjang dengan ellipsis. */
function truncate(str, max = 24) {
  const s = String(str ?? "");
  return s.length > max ? s.slice(0, max) + "…" : s || "-";
}

/** Menghasilkan string tanggal YYYYMMDD untuk nama file export. */
function dateStamp() {
  return new Date().toISOString().slice(0, 10).replace(/-/g, "");
}

/* ============================================================
   TOAST NOTIFICATION
============================================================ */

/**
 * Menampilkan notifikasi toast non-blocking di pojok layar.
 * @param {string} message
 * @param {"success"|"error"|"info"|"warning"} type
 */
function showToast(message, type = "info") {
  document.getElementById("toast")?.remove();

  const colorMap = {
    success: "#4ade80",
    error:   "#f87171",
    warning: "#fbbf24",
    info:    "#38bdf8",
  };
  const iconMap = { success: "✓", error: "✕", warning: "⚠", info: "ℹ" };

  const toast = Object.assign(document.createElement("div"), {
    id:          "toast",
    textContent: `${iconMap[type] ?? "ℹ"} ${message}`,
  });

  Object.assign(toast.style, {
    position:       "fixed",
    bottom:         "28px",
    right:          "28px",
    background:     "#111827",
    color:          colorMap[type] ?? colorMap.info,
    border:         `1px solid ${colorMap[type] ?? colorMap.info}44`,
    padding:        "12px 18px",
    borderRadius:   "10px",
    fontSize:       "13px",
    fontFamily:     "var(--font-body, sans-serif)",
    fontWeight:     "500",
    zIndex:         "9999",
    boxShadow:      "0 8px 24px rgba(0,0,0,0.4)",
    backdropFilter: "blur(12px)",
    transition:     "opacity 0.35s ease, transform 0.35s ease",
    transform:      "translateY(8px)",
    opacity:        "0",
    maxWidth:       "340px",
    lineHeight:     "1.4",
  });

  document.body.appendChild(toast);
  requestAnimationFrame(() => {
    toast.style.opacity   = "1";
    toast.style.transform = "translateY(0)";
  });

  setTimeout(() => {
    toast.style.opacity   = "0";
    toast.style.transform = "translateY(8px)";
    setTimeout(() => toast.remove(), 380);
  }, CONFIG.TOAST_DURATION_MS);
}

/* ============================================================
   MODAL — menggantikan prompt() & confirm() bawaan browser
============================================================ */

let modalStylesInjected = false;

function injectModalStyles() {
  if (modalStylesInjected) return;
  modalStylesInjected = true;
  const style = document.createElement("style");
  style.textContent = `
    @keyframes modalFadeIn  { from{opacity:0} to{opacity:1} }
    @keyframes modalSlideUp { from{transform:translateY(16px);opacity:0} to{transform:translateY(0);opacity:1} }
    .modal-overlay { animation: modalFadeIn 0.2s ease; }
    .modal-box {
      background:#111827; border:1px solid rgba(255,255,255,0.08);
      border-radius:18px; padding:28px 28px 24px;
      max-width:380px; width:100%;
      box-shadow:0 24px 64px rgba(0,0,0,0.6);
      animation:modalSlideUp 0.25s cubic-bezier(0.34,1.56,0.64,1);
      text-align:center;
    }
    .modal-icon {
      width:52px;height:52px;border-radius:14px;
      display:grid;place-items:center;font-size:22px;margin:0 auto 16px;
    }
    .modal-icon--danger  { background:rgba(248,113,113,0.15); }
    .modal-icon--success { background:rgba(74,222,128,0.15);  }
    .modal-icon--warning { background:rgba(251,191,36,0.15);  }
    .modal-title {
      font-family:var(--font-display,sans-serif);font-size:16px;
      font-weight:700;color:#f0f6fc;margin-bottom:8px;letter-spacing:-0.3px;
    }
    .modal-msg { font-size:13px;color:#8899b0;margin-bottom:24px;line-height:1.5; }
    .modal-input-group { text-align:left;margin-bottom:20px; }
    .modal-label { display:block;font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#4a5f7a;margin-bottom:6px; }
    .modal-input {
      width:100%;padding:10px 14px;border-radius:8px;
      border:1px solid rgba(255,255,255,0.08);
      background:#0d1220;color:#f0f6fc;
      font-size:20px;font-weight:700;text-align:center;transition:border-color 0.2s;
    }
    .modal-input:focus { outline:none;border-color:rgba(99,179,237,0.6);box-shadow:0 0 0 3px rgba(56,189,248,0.1); }
    .modal-actions { display:flex;gap:10px; }
    .modal-btn {
      flex:1;padding:10px;border:none;border-radius:9px;
      font-size:13px;font-weight:600;cursor:pointer;transition:opacity 0.2s,transform 0.15s;
    }
    .modal-btn:hover { opacity:0.85;transform:translateY(-1px); }
    .modal-btn--cancel  { background:rgba(255,255,255,0.06);color:#8899b0; }
    .modal-btn--danger  { background:rgba(248,113,113,0.2);color:#f87171;border:1px solid rgba(248,113,113,0.3); }
    .modal-btn--success { background:rgba(74,222,128,0.2);color:#4ade80;border:1px solid rgba(74,222,128,0.3); }
    .modal-btn--warning { background:rgba(251,191,36,0.2);color:#fbbf24;border:1px solid rgba(251,191,36,0.3); }
  `;
  document.head.appendChild(style);
}

function createModalOverlay() {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  Object.assign(overlay.style, {
    position: "fixed", inset: "0",
    background: "rgba(8,12,20,0.75)", backdropFilter: "blur(6px)",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: "10000", padding: "20px",
  });
  return overlay;
}

/**
 * Menampilkan modal konfirmasi hapus.
 * @returns {Promise<boolean>}
 */
function showConfirm(title, message) {
  return new Promise((resolve) => {
    injectModalStyles();
    const overlay = createModalOverlay();
    overlay.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-icon modal-icon--danger">🗑</div>
        <h3 id="modal-title" class="modal-title">${escapeHTML(title)}</h3>
        <p class="modal-msg">${escapeHTML(message)}</p>
        <div class="modal-actions">
          <button class="modal-btn modal-btn--cancel">Batal</button>
          <button class="modal-btn modal-btn--danger">Ya, Hapus</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector(".modal-btn--danger").focus();
    overlay.querySelector(".modal-btn--cancel").onclick = () => { overlay.remove(); resolve(false); };
    overlay.querySelector(".modal-btn--danger").onclick = () => { overlay.remove(); resolve(true);  };
    overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { overlay.remove(); resolve(false); } });
  });
}

/**
 * Menampilkan modal input angka untuk stok.
 * @param {"increase"|"decrease"} type
 * @returns {Promise<number|null>}
 */
function showInputModal(title, label, type = "increase") {
  return new Promise((resolve) => {
    injectModalStyles();
    const overlay  = createModalOverlay();
    const iconMap  = { increase: "➕", decrease: "➖" };
    const clsMap   = { increase: "modal-icon--success modal-btn--success", decrease: "modal-icon--warning modal-btn--warning" };
    const [iconCls, btnCls] = clsMap[type].split(" ");

    overlay.innerHTML = `
      <div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-icon ${iconCls}">${iconMap[type]}</div>
        <h3 id="modal-title" class="modal-title">${escapeHTML(title)}</h3>
        <div class="modal-input-group">
          <label class="modal-label" for="modal-input">${escapeHTML(label)}</label>
          <input id="modal-input" type="number" min="1" placeholder="0" class="modal-input" autocomplete="off"/>
        </div>
        <div class="modal-actions">
          <button class="modal-btn modal-btn--cancel">Batal</button>
          <button class="modal-btn ${btnCls}">Simpan</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const input   = overlay.querySelector("#modal-input");
    const saveBtn = overlay.querySelector(`.${btnCls}`);
    input.focus();

    const submit = () => {
      const val = Number(input.value);
      if (!val || val <= 0) { input.style.borderColor = "#f87171"; input.focus(); return; }
      overlay.remove();
      resolve(val);
    };

    saveBtn.onclick = submit;
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
    overlay.querySelector(".modal-btn--cancel").onclick = () => { overlay.remove(); resolve(null); };
    overlay.addEventListener("keydown", (e) => { if (e.key === "Escape") { overlay.remove(); resolve(null); } });
  });
}

/* ============================================================
   AUTH
============================================================ */

DOM.loginBtn?.addEventListener("click", async () => {
  try {
    DOM.loginBtn.textContent = "Memuat…";
    DOM.loginBtn.disabled    = true;
    await signInWithPopup(auth, provider);
  } catch (err) {
    showToast("Login gagal: " + err.message, "error");
    DOM.loginBtn.textContent = "Login Google";
    DOM.loginBtn.disabled    = false;
  }
});

DOM.logoutBtn?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    showToast("Berhasil logout.", "info");
  } catch (err) {
    showToast("Logout gagal: " + err.message, "error");
  }
});

onAuthStateChanged(auth, (user) => {
  const loggedIn    = Boolean(user);
  const isAdminUser = loggedIn && CONFIG.ADMIN_EMAILS.includes(user.email);

  if (DOM.userEmail)    DOM.userEmail.textContent    = loggedIn ? user.email : "Belum login";
  if (DOM.userAvatar)   DOM.userAvatar.textContent   = loggedIn ? user.email.charAt(0).toUpperCase() : "?";
  if (DOM.adminSection) DOM.adminSection.style.display = isAdminUser ? "block" : "none";

  if (DOM.loginBtn) {
    DOM.loginBtn.style.display = loggedIn ? "none" : "inline-flex";
    DOM.loginBtn.disabled      = false;
    DOM.loginBtn.textContent   = "Login Google";
  }
  if (DOM.logoutBtn) DOM.logoutBtn.style.display = loggedIn ? "inline-flex" : "none";
});

/* ============================================================
   FORMAT HARGA — input real-time
============================================================ */

DOM.productPrice?.addEventListener("input", (e) => {
  const raw      = e.target.value.replace(/\D/g, "");
  e.target.value = raw.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
});

/* ============================================================
   HISTORY HELPER
============================================================ */

async function addHistory(action, productName, change) {
  if (!auth.currentUser) return;
  try {
    await addDoc(collection(db, "history"), {
      action,
      productName,
      change:    String(change),
      user:      auth.currentUser.email,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("[History] Gagal mencatat riwayat:", err);
  }
}

/* ============================================================
   KATEGORI
============================================================ */

DOM.addCategoryBtn?.addEventListener("click", async () => {
  const name = DOM.newCategoryInput?.value.trim();
  if (!name) { showToast("Nama kategori tidak boleh kosong.", "error"); return; }
  try {
    await addDoc(collection(db, "categories"), { name });
    if (DOM.newCategoryInput) DOM.newCategoryInput.value = "";
    showToast(`Kategori "${name}" ditambahkan.`, "success");
  } catch (err) {
    showToast("Gagal menambah kategori: " + err.message, "error");
  }
});

onSnapshot(collection(db, "categories"), (snapshot) => {
  const categories = [];
  snapshot.forEach((d) => categories.push(d.data().name));
  categories.sort((a, b) => a.localeCompare(b, "id"));

  // Sync ke select form
  if (DOM.productCategory) {
    DOM.productCategory.innerHTML = `<option value="" disabled selected>Pilih Kategori</option>`;
    categories.forEach((name) => {
      DOM.productCategory.appendChild(Object.assign(document.createElement("option"), { value: name, textContent: name }));
    });
  }

  // Sync ke select filter (pertahankan pilihan aktif)
  if (DOM.filterCategory) {
    const prev = DOM.filterCategory.value;
    DOM.filterCategory.innerHTML = `<option value="">Semua Kategori</option>`;
    categories.forEach((name) => {
      DOM.filterCategory.appendChild(Object.assign(document.createElement("option"), { value: name, textContent: name }));
    });
    DOM.filterCategory.value = prev;
  }
});

/* ============================================================
   PRODUK — TAMBAH
============================================================ */

DOM.productForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!auth.currentUser) { showToast("Silakan login terlebih dahulu.", "error"); return; }

  const name     = DOM.productName?.value.trim()     ?? "";
  const qty      = Number(DOM.productQty?.value      ?? 0);
  const price    = parsePrice(DOM.productPrice?.value ?? "");
  const status   = DOM.productStatus?.value          ?? "Aktif";
  const location = DOM.productLocation?.value.trim() ?? "";
  const category = DOM.productCategory?.value        ?? "";

  // Validasi
  if (!name)     { showToast("Nama produk wajib diisi.", "error");    return; }
  if (!category) { showToast("Kategori wajib dipilih.", "error");     return; }
  if (!location) { showToast("Lokasi wajib diisi.", "error");         return; }
  if (qty < 0)   { showToast("Jumlah tidak boleh negatif.", "error"); return; }

  const submitBtn = DOM.productForm.querySelector("[type=submit]");
  if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Menyimpan…"; }

  try {
    await addDoc(collection(db, "products"), {
      name, qty, price, status, location, category,
      createdAt: serverTimestamp(),
      createdBy: auth.currentUser.email,
    });
    await addHistory("Tambah Produk", name, `+${qty}`);
    DOM.productForm.reset();
    showToast(`Produk "${name}" berhasil ditambahkan.`, "success");
  } catch (err) {
    showToast("Gagal menambah produk: " + err.message, "error");
  } finally {
    if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "＋  Tambah Barang"; }
  }
});

/* ============================================================
   PRODUK — REALTIME SNAPSHOT
============================================================ */

onSnapshot(
  query(collection(db, "products"), orderBy("createdAt", "desc")),
  (snapshot) => {
    state.products = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderProductTable();
    updateStatChips();
    updateChart();
  }
);

/* ============================================================
   RENDER TABEL PRODUK (dengan filter aktif)
============================================================ */

function renderProductTable() {
  if (!DOM.productList) return;

  const q   = state.searchQuery.toLowerCase();
  const cat = state.filterCategory;

  const filtered = state.products.filter((p) => {
    const matchSearch = !q
      || p.name?.toLowerCase().includes(q)
      || p.category?.toLowerCase().includes(q)
      || p.location?.toLowerCase().includes(q);
    const matchCat = !cat || p.category === cat;
    return matchSearch && matchCat;
  });

  if (filtered.length === 0) {
    DOM.productList.innerHTML = `
      <tr><td colspan="8" class="empty-state">
        <div class="icon">📭</div>
        <p>${state.searchQuery
          ? `Tidak ada hasil untuk "<strong>${escapeHTML(state.searchQuery)}</strong>"`
          : "Belum ada produk. Tambahkan produk pertama kamu!"
        }</p>
      </td></tr>`;
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach((data) => {
    const row = document.createElement("tr");
    row.dataset.id = data.id;
    row.innerHTML  = `
      <td title="${escapeHTML(data.name)}">${escapeHTML(truncate(data.name, 28))}</td>
      <td>${data.qty ?? 0}</td>
      <td>${formatRupiah(data.price)}</td>
      <td><span class="status-badge ${getStatusClass(data.status)}">${escapeHTML(data.status || "-")}</span></td>
      <td>${escapeHTML(data.location || "-")}</td>
      <td>${escapeHTML(data.category || "-")}</td>
      <td title="${escapeHTML(data.createdBy || "")}">${escapeHTML(truncate(data.createdBy || "-", 22))}</td>
      <td class="action-buttons">
        <button data-action="increase" data-id="${data.id}" data-name="${escapeHTML(data.name)}" title="Tambah Stok">➕</button>
        <button data-action="decrease" data-id="${data.id}" data-name="${escapeHTML(data.name)}" title="Kurangi Stok">➖</button>
        <button data-action="delete"   data-id="${data.id}" data-name="${escapeHTML(data.name)}" title="Hapus Produk">🗑</button>
      </td>`;
    fragment.appendChild(row);
  });

  DOM.productList.innerHTML = "";
  DOM.productList.appendChild(fragment);
}

function getStatusClass(status) {
  return { "Aktif": "active", "Dipinjam": "low", "Rusak": "empty", "Dijual": "low" }[status] ?? "";
}

/* ============================================================
   STAT CHIPS
============================================================ */

function updateStatChips() {
  const totalItems = state.products.length;
  const totalQty   = state.products.reduce((a, p) => a + (Number(p.qty)   || 0), 0);
  const totalValue = state.products.reduce((a, p) => a + (Number(p.price) || 0) * (Number(p.qty) || 0), 0);

  if (DOM.statTotalItems) DOM.statTotalItems.textContent = totalItems;
  if (DOM.statTotalQty)   DOM.statTotalQty.textContent   = totalQty.toLocaleString("id-ID");
  if (DOM.statTotalValue) DOM.statTotalValue.textContent  = formatRupiah(totalValue);
  if (DOM.totalAssetEl)   DOM.totalAssetEl.textContent    = formatRupiah(totalValue);
}

/* ============================================================
   SEARCH & FILTER
============================================================ */

DOM.searchInput?.addEventListener("input", (e) => {
  state.searchQuery = e.target.value.trim();
  renderProductTable();
});

DOM.filterCategory?.addEventListener("change", (e) => {
  state.filterCategory = e.target.value;
  renderProductTable();
});

/* ============================================================
   AKSI STOK — Event Delegation
============================================================ */

DOM.productList?.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;
  if (!auth.currentUser) { showToast("Silakan login terlebih dahulu.", "error"); return; }
  const { action, id, name } = btn.dataset;
  if (action === "increase") increaseStock(id, name);
  else if (action === "decrease") decreaseStock(id, name);
  else if (action === "delete")   deleteProduct(id, name);
});

async function increaseStock(id, name) {
  const amount = await showInputModal(`Tambah Stok: ${truncate(name, 20)}`, "Jumlah yang ditambahkan", "increase");
  if (!amount) return;
  try {
    await updateDoc(doc(db, "products", id), { qty: increment(amount) });
    await addHistory("Stok Masuk", name, `+${amount}`);
    showToast(`Stok "${truncate(name, 20)}" bertambah ${amount}.`, "success");
  } catch (err) {
    showToast("Gagal menambah stok: " + err.message, "error");
  }
}

async function decreaseStock(id, name) {
  const amount = await showInputModal(`Kurangi Stok: ${truncate(name, 20)}`, "Jumlah yang dikurangi", "decrease");
  if (!amount) return;
  try {
    const snap       = await getDoc(doc(db, "products", id));
    const currentQty = snap.data()?.qty ?? 0;
    if (amount > currentQty) {
      showToast(`Stok tidak cukup. Stok saat ini: ${currentQty} unit.`, "warning");
      return;
    }
    await updateDoc(doc(db, "products", id), { qty: increment(-amount) });
    await addHistory("Stok Keluar", name, `-${amount}`);
    showToast(`Stok "${truncate(name, 20)}" berkurang ${amount}.`, "success");
  } catch (err) {
    showToast("Gagal mengurangi stok: " + err.message, "error");
  }
}

async function deleteProduct(id, name) {
  const confirmed = await showConfirm(
    "Hapus Produk?",
    `"${truncate(name, 30)}" akan dihapus secara permanen dan tidak bisa dikembalikan.`
  );
  if (!confirmed) return;
  try {
    await deleteDoc(doc(db, "products", id));
    await addHistory("Hapus Produk", name, "-");
    showToast(`Produk "${truncate(name, 20)}" berhasil dihapus.`, "success");
  } catch (err) {
    showToast("Gagal menghapus produk: " + err.message, "error");
  }
}

/* ============================================================
   RIWAYAT
============================================================ */

const historyStart = new Date();
historyStart.setDate(historyStart.getDate() - CONFIG.HISTORY_DAYS);

onSnapshot(
  query(
    collection(db, "history"),
    where("createdAt", ">=", historyStart),
    orderBy("createdAt", "desc")
  ),
  (snapshot) => {
    if (!DOM.historyList) return;

    if (snapshot.empty) {
      DOM.historyList.innerHTML = `
        <tr><td colspan="5" class="empty-state">
          <div class="icon">📋</div>
          <p>Belum ada riwayat dalam ${CONFIG.HISTORY_DAYS} hari terakhir.</p>
        </td></tr>`;
      return;
    }

    const fragment = document.createDocumentFragment();
    snapshot.forEach((docSnap) => {
      const data       = docSnap.data();
      const changeStr  = String(data.change ?? "-");
      const changeClass = changeStr.startsWith("+")
        ? "change-positive"
        : changeStr.startsWith("-") ? "change-negative" : "";

      const row = document.createElement("tr");
      row.innerHTML = `
        <td style="white-space:nowrap;font-size:12px;">${formatDate(data.createdAt)}</td>
        <td>${escapeHTML(data.action)}</td>
        <td>${escapeHTML(truncate(data.productName, 24))}</td>
        <td class="${changeClass}" style="font-weight:700;">${escapeHTML(changeStr)}</td>
        <td style="font-size:12px;">${escapeHTML(truncate(data.user, 22))}</td>`;
      fragment.appendChild(row);
    });

    DOM.historyList.innerHTML = "";
    DOM.historyList.appendChild(fragment);
  }
);

/* ============================================================
   CHART
============================================================ */

const stockChart = DOM.stockChartCanvas
  ? new Chart(DOM.stockChartCanvas, {
      type: "bar",
      data: {
        labels:   [],
        datasets: [{
          label:           "Total Stok per Kategori",
          data:            [],
          backgroundColor: CONFIG.CHART_COLOR,
          borderColor:     CONFIG.CHART_BORDER,
          borderWidth:     1,
          borderRadius:    6,
          borderSkipped:   false,
        }],
      },
      options: {
        responsive:          true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#111827",
            borderColor:     "rgba(255,255,255,0.08)",
            borderWidth:     1,
            titleColor:      "#f0f6fc",
            bodyColor:       "#8899b0",
            padding:         12,
            callbacks: {
              label: (ctx) => `  ${ctx.parsed.y.toLocaleString("id-ID")} unit`,
            },
          },
        },
        scales: {
          x: { ticks: { color: "#8899b0", font: { size: 12 } }, grid: { color: "rgba(255,255,255,0.04)" } },
          y: { beginAtZero: true, ticks: { color: "#8899b0", font: { size: 12 }, stepSize: 1 }, grid: { color: "rgba(255,255,255,0.06)" } },
        },
      },
    })
  : null;

function updateChart() {
  if (!stockChart) return;

  // Hitung stok per kategori, urutkan dari terbesar
  const map = {};
  state.products.forEach(({ category, qty }) => {
    const key = category || "Lainnya";
    map[key]  = (map[key] || 0) + (Number(qty) || 0);
  });
  const sorted = Object.entries(map).sort(([, a], [, b]) => b - a);

  stockChart.data.labels           = sorted.map(([k]) => k);
  stockChart.data.datasets[0].data = sorted.map(([, v]) => v);
  stockChart.update("active");
}

/* ============================================================
   EXPORT — SHARED CONFIG & HELPERS
============================================================ */

/** Nama gudang yang tampil di header laporan. */
const REPORT_NAME = "NYONYO WAREHOUSE";

/** Kolom tabel yang diekspor (label + key dari state.products). */
const EXPORT_COLUMNS = [
  { label: "No.",            key: null },           // diisi otomatis (nomor urut)
  { label: "Nama Barang",    key: "name" },
  { label: "Jumlah (Qty)",   key: "qty" },
  { label: "Harga Beli",     key: "price" },
  { label: "Total Nilai",    key: null },            // qty * price, dihitung otomatis
  { label: "Status",         key: "status" },
  { label: "Lokasi",         key: "location" },
  { label: "Kategori",       key: "category" },
  { label: "Ditambahkan Oleh", key: "createdBy" },
];

/**
 * Menyiapkan baris data dari state.products untuk export.
 * @returns {{ rows: any[][], totalQty: number, totalValue: number }}
 */
function prepareExportData() {
  let totalQty   = 0;
  let totalValue = 0;

  const rows = state.products.map((p, i) => {
    const qty   = Number(p.qty)   || 0;
    const price = Number(p.price) || 0;
    const nilai = qty * price;

    totalQty   += qty;
    totalValue += nilai;

    return [
      i + 1,            // No.
      p.name     || "-",
      qty,
      price,
      nilai,
      p.status   || "-",
      p.location || "-",
      p.category || "-",
      p.createdBy || "-",
    ];
  });

  return { rows, totalQty, totalValue };
}

/** Trigger download file dari Blob. */
function triggerDownload(blob, filename) {
  const url  = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ============================================================
   EXPORT — EXCEL (.xlsx) dengan template lengkap
============================================================ */

DOM.exportExcelBtn?.addEventListener("click", () => {
  if (state.products.length === 0) {
    showToast("Tidak ada data untuk diekspor.", "error");
    return;
  }

  try {
    const { rows, totalQty, totalValue } = prepareExportData();
    const stamp     = new Date().toLocaleString("id-ID");
    const filename  = `nyonyo-warehouse-${dateStamp()}.xlsx`;

    /* ---- Susun array of arrays (aoa) ---- */
    const aoa = [];

    // Baris 1: Nama laporan (akan di-merge)
    aoa.push([REPORT_NAME]);
    // Baris 2: Subtitle tanggal
    aoa.push([`Laporan Inventori — Diekspor pada ${stamp}`]);
    // Baris 3: Diekspor oleh
    aoa.push([`Oleh: ${auth.currentUser?.email ?? "—"}`]);
    // Baris 4: kosong (spacer)
    aoa.push([]);
    // Baris 5: Header kolom
    aoa.push(EXPORT_COLUMNS.map((c) => c.label));
    // Baris 6+: Data
    rows.forEach((row) => aoa.push(row));
    // Spacer
    aoa.push([]);
    // Baris summary
    aoa.push(["", "TOTAL", totalQty, "", totalValue, "", "", "", ""]);
    aoa.push(["", `Total ${state.products.length} jenis barang`]);

    /* ---- Buat worksheet ---- */
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    /* ---- Merge cells header ---- */
    const colCount = EXPORT_COLUMNS.length;
    const lastCol  = XLSX.utils.encode_col(colCount - 1);

    ws["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } }, // Nama laporan
      { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } }, // Subtitle
      { s: { r: 2, c: 0 }, e: { r: 2, c: colCount - 1 } }, // Oleh
    ];

    /* ---- Column widths (auto-fit estimasi) ---- */
    ws["!cols"] = [
      { wch: 5  },  // No.
      { wch: 28 },  // Nama Barang
      { wch: 12 },  // Qty
      { wch: 16 },  // Harga Beli
      { wch: 18 },  // Total Nilai
      { wch: 12 },  // Status
      { wch: 18 },  // Lokasi
      { wch: 16 },  // Kategori
      { wch: 28 },  // Ditambahkan Oleh
    ];

    /* ---- Styling per-sel ---- */

    // Helper: set style ke sel (buat jika belum ada)
    const styleCell = (cellAddr, style) => {
      if (!ws[cellAddr]) ws[cellAddr] = { t: "s", v: "" };
      ws[cellAddr].s = style;
    };

    // Warna tema
    const COLOR_HEADER_BG  = "0D1220"; // bg-surface
    const COLOR_HEADER_FG  = "38BDF8"; // accent
    const COLOR_TITLE_FG   = "F0F6FC"; // text-primary
    const COLOR_ROW_ODD    = "111827"; // bg-card
    const COLOR_ROW_EVEN   = "141E2E"; // bg-card-hover
    const COLOR_SUMMARY_BG = "0D1A2D"; // sedikit beda
    const COLOR_SUMMARY_FG = "38BDF8";
    const COLOR_TEXT        = "8899B0"; // text-secondary
    const COLOR_TEXT_MAIN   = "F0F6FC";
    const COLOR_BORDER      = "1F2937";

    const borderStyle = {
      top:    { style: "thin", color: { rgb: COLOR_BORDER } },
      bottom: { style: "thin", color: { rgb: COLOR_BORDER } },
      left:   { style: "thin", color: { rgb: COLOR_BORDER } },
      right:  { style: "thin", color: { rgb: COLOR_BORDER } },
    };

    // Baris 1 (index 0): Judul utama
    styleCell("A1", {
      font:      { name: "Arial", bold: true, sz: 16, color: { rgb: COLOR_HEADER_FG } },
      fill:      { fgColor: { rgb: COLOR_HEADER_BG } },
      alignment: { horizontal: "center", vertical: "center" },
    });

    // Baris 2 (index 1): Subtitle
    styleCell("A2", {
      font:      { name: "Arial", sz: 10, color: { rgb: COLOR_TEXT } },
      fill:      { fgColor: { rgb: COLOR_HEADER_BG } },
      alignment: { horizontal: "center" },
    });

    // Baris 3 (index 2): Oleh
    styleCell("A3", {
      font:      { name: "Arial", sz: 10, color: { rgb: COLOR_TEXT } },
      fill:      { fgColor: { rgb: COLOR_HEADER_BG } },
      alignment: { horizontal: "center" },
    });

    // Baris 5 (index 4): Header kolom
    const headerRowIdx = 4;
    EXPORT_COLUMNS.forEach((_, ci) => {
      const addr = XLSX.utils.encode_cell({ r: headerRowIdx, c: ci });
      styleCell(addr, {
        font:      { name: "Arial", bold: true, sz: 10, color: { rgb: COLOR_HEADER_FG } },
        fill:      { fgColor: { rgb: COLOR_HEADER_BG } },
        alignment: { horizontal: "center", vertical: "center", wrapText: true },
        border:    borderStyle,
      });
    });

    // Baris data (mulai index 5)
    const dataStartRow = 5;
    rows.forEach((row, ri) => {
      const isOdd   = ri % 2 === 0;
      const bgColor = isOdd ? COLOR_ROW_ODD : COLOR_ROW_EVEN;

      row.forEach((_, ci) => {
        const addr = XLSX.utils.encode_cell({ r: dataStartRow + ri, c: ci });
        const isNumber = ci === 2 || ci === 3 || ci === 4; // Qty, Harga, Total Nilai

        styleCell(addr, {
          font:      { name: "Arial", sz: 10, color: { rgb: ci === 1 ? COLOR_TEXT_MAIN : COLOR_TEXT } },
          fill:      { fgColor: { rgb: bgColor } },
          alignment: { horizontal: isNumber ? "right" : "left", vertical: "center" },
          border:    borderStyle,
          numFmt:    isNumber && ci !== 2 ? `"Rp "#,##0` : undefined,
        });
      });
    });

    // Baris summary (2 baris setelah data + 1 spacer)
    const summaryRowIdx = dataStartRow + rows.length + 1;
    [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach((ci) => {
      const addr = XLSX.utils.encode_cell({ r: summaryRowIdx, c: ci });
      styleCell(addr, {
        font:      { name: "Arial", bold: true, sz: 10, color: { rgb: COLOR_SUMMARY_FG } },
        fill:      { fgColor: { rgb: COLOR_SUMMARY_BG } },
        alignment: { horizontal: ci === 2 || ci === 4 ? "right" : "left", vertical: "center" },
        border:    borderStyle,
        numFmt:    ci === 4 ? `"Rp "#,##0` : undefined,
      });
    });

    // Row heights
    ws["!rows"] = [
      { hpt: 30 },  // Judul
      { hpt: 16 },  // Subtitle
      { hpt: 16 },  // Oleh
      { hpt: 8  },  // Spacer
      { hpt: 22 },  // Header kolom
    ];

    /* ---- Buat workbook & export ---- */
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Inventori");

    // Sheet kedua: summary ringkas
    const wsSummary = XLSX.utils.aoa_to_sheet([
      ["RINGKASAN INVENTORI"],
      [`Diekspor: ${stamp}`],
      [],
      ["Metrik",          "Nilai"],
      ["Total Jenis Barang", state.products.length],
      ["Total Unit Stok",    totalQty],
      ["Total Nilai Aset",   totalValue],
    ]);

    wsSummary["!cols"] = [{ wch: 24 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan");

    XLSX.writeFile(wb, filename, { bookType: "xlsx", type: "binary", cellStyles: true });
    showToast("Export Excel berhasil! 📊", "success");

  } catch (err) {
    console.error("[Export Excel]", err);
    showToast("Gagal ekspor Excel: " + err.message, "error");
  }
});

/* ============================================================
   EXPORT — CSV dengan template header & summary
============================================================ */

DOM.exportCSVBtn?.addEventListener("click", () => {
  if (state.products.length === 0) {
    showToast("Tidak ada data untuk diekspor.", "error");
    return;
  }

  try {
    const { rows, totalQty, totalValue } = prepareExportData();
    const stamp    = new Date().toLocaleString("id-ID");
    const filename = `nyonyo-warehouse-${dateStamp()}.csv`;

    /** Escape & quote satu nilai CSV. */
    const q = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;

    const lines = [];

    // ── Header metadata ──────────────────────────────
    lines.push(q(REPORT_NAME));
    lines.push(q(`Laporan Inventori — Diekspor pada ${stamp}`));
    lines.push(q(`Oleh: ${auth.currentUser?.email ?? "—"}`));
    lines.push(""); // spacer

    // ── Header kolom ─────────────────────────────────
    lines.push(EXPORT_COLUMNS.map((c) => q(c.label)).join(","));

    // ── Data rows ────────────────────────────────────
    rows.forEach((row) => {
      lines.push(row.map((cell) => q(cell)).join(","));
    });

    // ── Spacer + Summary ─────────────────────────────
    lines.push("");
    lines.push([q(""), q("TOTAL"), q(totalQty), q(""), q(`Rp ${totalValue.toLocaleString("id-ID")}`), q(""), q(""), q(""), q("")].join(","));
    lines.push([q(""), q(`Total ${state.products.length} jenis barang`)].join(","));

    const BOM  = "\uFEFF"; // UTF-8 BOM agar Excel baca karakter Indonesia benar
    const blob = new Blob([BOM + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });

    triggerDownload(blob, filename);
    showToast("Export CSV berhasil! 📄", "success");

  } catch (err) {
    console.error("[Export CSV]", err);
    showToast("Gagal ekspor CSV: " + err.message, "error");
  }
});