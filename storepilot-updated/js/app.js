// ============================================================
// GLOBAL STATE
// ============================================================
let currentUser = null;
let products = [];
let customers = [];
let suppliers = [];
let invoices = [];
let salesChart, categoryChart, revenueChart;

// ============================================================
// AUTH GUARD
// ============================================================
auth.onAuthStateChanged(async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }
  currentUser = user;
  const shopDoc = await db.collection("shops").doc(user.uid).get();
  const shopName = shopDoc.exists ? shopDoc.data().shopName : "My Store";
  document.getElementById("shopNameTag").textContent = shopName;
  document.getElementById("rcptShopName").textContent = shopName;
  loadAllData();
  if (window.initAIAssistant) window.initAIAssistant(currentUser.uid);
  if (window.initBusinessSections) window.initBusinessSections(currentUser.uid, user.email);
});

document.getElementById("logoutBtn").addEventListener("click", () => auth.signOut());

// ============================================================
// NAVIGATION
// ============================================================
document.querySelectorAll(".nav-item[data-view], .nav-item[data-target]").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    btn.classList.add("active");
    const targetId = btn.dataset.target || ("view-" + btn.dataset.view);
    document.getElementById(targetId).classList.add("active");
    if (btn.dataset.view === "reports") renderRevenueChart();
  });
});

// "AI Assistant" sidebar item opens the floating AI panel instead of switching views
document.getElementById("navAIAssistant").addEventListener("click", () => {
  document.getElementById("aiFab").click();
});

// ============================================================
// DARK MODE
// ============================================================
const darkToggle = document.getElementById("darkToggle");
function setDark(on) {
  document.body.classList.toggle("dark", on);
  darkToggle.classList.toggle("on", on);
  localStorage.setItem("storepilot-dark", on ? "1" : "0");
}
setDark(localStorage.getItem("storepilot-dark") === "1");
darkToggle.addEventListener("click", () => setDark(!document.body.classList.contains("dark")));

// ============================================================
// DATA LOADING (Firestore, scoped per shop owner uid)
// ============================================================
function col(name) {
  return db.collection("shops").doc(currentUser.uid).collection(name);
}

async function loadAllData() {
  await Promise.all([loadProducts(), loadCustomers(), loadSuppliers(), loadInvoices()]);
  renderDashboard();
}

async function loadProducts() {
  const snap = await col("products").orderBy("name").get();
  products = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderProductsTable(products);
  fillCustomerSelect();
}
async function loadCustomers() {
  const snap = await col("customers").orderBy("name").get();
  customers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderCustomersTable();
  fillCustomerSelect();
}
async function loadSuppliers() {
  const snap = await col("suppliers").orderBy("name").get();
  suppliers = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderSuppliersTable();
}
async function loadInvoices() {
  const snap = await col("invoices").orderBy("createdAt", "desc").limit(50).get();
  invoices = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderInvoicesTable();
}

// ============================================================
// MODAL HELPERS
// ============================================================
const modalBg = document.getElementById("modalBg");
const modalContent = document.getElementById("modalContent");
function openModal(html) { modalContent.innerHTML = html; modalBg.classList.add("show"); }
function closeModal() { modalBg.classList.remove("show"); modalContent.innerHTML = ""; }
modalBg.addEventListener("click", (e) => { if (e.target === modalBg) closeModal(); });

// ============================================================
// PRODUCTS
// ============================================================
function renderProductsTable(list) {
  const body = document.getElementById("productsTableBody");
  document.getElementById("productsEmpty").style.display = list.length ? "none" : "block";
  body.innerHTML = list.map(p => {
    const low = p.stock <= (p.lowStockLimit || 5);
    const expiryInfo = getExpiryInfo(p.expiryDate);
    return `<tr>
      <td>${p.imageBase64 ? `<img class="product-thumb" src="${p.imageBase64}">` : `<div class="product-thumb-empty">📦</div>`}</td>
      <td>${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.category || "—")}</td>
      <td class="mono">${escapeHtml(p.barcode || "—")}</td>
      <td class="price">₹${Number(p.price).toFixed(2)}</td>
      <td class="stock-count">${p.stock}</td>
      <td>${expiryInfo ? `<span class="badge ${expiryInfo.badgeClass}">${expiryInfo.label}</span>` : "—"}</td>
      <td><span class="badge ${low ? "low" : "ok"}">${low ? "Low stock" : "In stock"}</span></td>
      <td class="row-actions">
        <button class="icon-btn" onclick="viewProductHistory('${p.id}')" title="History">🕒</button>
        <button class="icon-btn" onclick="editProduct('${p.id}')">✏️</button>
        <button class="icon-btn" onclick="deleteProduct('${p.id}')">🗑️</button>
      </td>
    </tr>`;
  }).join("");
}

document.getElementById("productSearch").addEventListener("input", (e) => {
  const q = e.target.value.toLowerCase();
  renderProductsTable(products.filter(p =>
    p.name.toLowerCase().includes(q) || (p.barcode || "").toLowerCase().includes(q)
  ));
});

function productForm(p = {}) {
  const supplierOptions = suppliers.map(s =>
    `<option value="${s.id}" ${p.supplierId === s.id ? "selected" : ""}>${escapeHtml(s.name)}</option>`
  ).join("");
  return `
    <h3>${p.id ? "Edit product" : "Add product"}</h3>

    <div class="img-upload-row">
      <div class="img-preview" id="imgPreview">${p.imageBase64 ? `<img src="${p.imageBase64}">` : "📷"}</div>
      <div>
        <input type="file" id="f_image" accept="image/*" style="font-size:12px;">
        <div style="font-size:11px;color:var(--ink-soft);margin-top:4px;">Product photo — shown on billing screen</div>
      </div>
    </div>

    <div class="field"><label>Name</label><input id="f_name" value="${p.name || ""}"></div>
    <div class="grid2">
      <div class="field"><label>Category</label><input id="f_category" value="${p.category || ""}"></div>
      <div class="field"><label>Batch number</label><input id="f_batch" value="${p.batchNumber || ""}"></div>
    </div>

    <div class="field"><label>Barcode</label>
      <div class="barcode-row">
        <input id="f_barcode" value="${p.barcode || ""}">
        <button type="button" class="btn btn-sm" id="genBarcodeBtn">🔢 Generate</button>
        <button type="button" class="btn btn-sm" id="scanBarcodeBtn">📷 Scan</button>
      </div>
    </div>

    <div class="grid2">
      <div class="field"><label>Cost price (₹)</label><input id="f_cost" type="number" step="0.01" value="${p.costPrice ?? ""}"></div>
      <div class="field"><label>Sale price (₹)</label><input id="f_price" type="number" step="0.01" value="${p.price ?? ""}"></div>
    </div>
    <div class="grid2">
      <div class="field"><label>Stock qty</label><input id="f_stock" type="number" value="${p.stock ?? ""}"></div>
      <div class="field"><label>Low stock alert limit</label><input id="f_lowLimit" type="number" value="${p.lowStockLimit ?? 5}"></div>
    </div>
    <div class="field"><label>Expiry date</label><input id="f_expiry" type="date" value="${p.expiryDate || ""}"></div>
    <div class="field"><label>Supplier</label>
      <select id="f_supplier" style="width:100%;padding:10px;border-radius:9px;border:1px solid var(--line);background:var(--paper);color:var(--ink);">
        <option value="">No supplier linked</option>
        ${supplierOptions}
      </select>
    </div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveProductBtn">Save</button>
    </div>`;
}

function wireProductFormExtras() {
  let pendingImage = document.getElementById("imgPreview").querySelector("img")?.src || null;

  document.getElementById("f_image").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    pendingImage = await compressImageToBase64(file);
    document.getElementById("imgPreview").innerHTML = `<img src="${pendingImage}">`;
  });

  document.getElementById("genBarcodeBtn").addEventListener("click", () => {
    document.getElementById("f_barcode").value = generateBarcode();
  });

  document.getElementById("scanBarcodeBtn").addEventListener("click", () => {
    openScanner((code) => { document.getElementById("f_barcode").value = code; });
  });

  window.__getPendingImage = () => pendingImage;
}

document.getElementById("addProductBtn").addEventListener("click", () => {
  openModal(productForm());
  wireProductFormExtras();
  document.getElementById("saveProductBtn").addEventListener("click", () => saveProduct());
});

window.editProduct = (id) => {
  const p = products.find(x => x.id === id);
  openModal(productForm(p));
  wireProductFormExtras();
  document.getElementById("saveProductBtn").addEventListener("click", () => saveProduct(id));
};

async function saveProduct(id) {
  const data = {
    name: document.getElementById("f_name").value.trim(),
    category: document.getElementById("f_category").value.trim(),
    batchNumber: document.getElementById("f_batch").value.trim(),
    barcode: document.getElementById("f_barcode").value.trim(),
    costPrice: parseFloat(document.getElementById("f_cost").value) || 0,
    price: parseFloat(document.getElementById("f_price").value) || 0,
    stock: parseInt(document.getElementById("f_stock").value) || 0,
    lowStockLimit: parseInt(document.getElementById("f_lowLimit").value) || 5,
    expiryDate: document.getElementById("f_expiry").value || null,
    supplierId: document.getElementById("f_supplier").value || null,
    imageBase64: window.__getPendingImage ? window.__getPendingImage() : null,
  };
  if (!data.name) return alert("Product name is required.");
  if (id) {
    await col("products").doc(id).update(data);
    await logHistory(id, "Edited", `${data.name} updated`);
  } else {
    const ref = await col("products").add(data);
    await logHistory(ref.id, "Created", `${data.name} added to inventory`);
  }
  closeModal();
  await loadProducts();
  renderDashboard();
}

window.deleteProduct = async (id) => {
  if (!confirm("Delete this product?")) return;
  await col("products").doc(id).delete();
  await loadProducts();
  renderDashboard();
};

// ============================================================
// CUSTOMERS
// ============================================================
function renderCustomersTable() {
  const body = document.getElementById("customersTableBody");
  document.getElementById("customersEmpty").style.display = customers.length ? "none" : "block";
  body.innerHTML = customers.map(c => `<tr>
    <td>${escapeHtml(c.name)}</td><td class="mono">${escapeHtml(c.phone || "—")}</td>
    <td>${escapeHtml(c.address || "—")}</td>
    <td class="mono">⭐ ${c.loyaltyPoints || 0}</td>
    <td class="row-actions">
      <button class="icon-btn" onclick="editCustomer('${c.id}')">✏️</button>
      <button class="icon-btn" onclick="deleteCustomer('${c.id}')">🗑️</button>
    </td></tr>`).join("");
}
function fillCustomerSelect() {
  const sel = document.getElementById("billCustomerSelect");
  const current = sel.value;
  sel.innerHTML = `<option value="">Walk-in customer</option>` +
    customers.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  sel.value = current;
}
function customerForm(c = {}) {
  return `
    <h3>${c.id ? "Edit customer" : "Add customer"}</h3>
    <div class="field"><label>Name</label><input id="f_cname" value="${c.name || ""}"></div>
    <div class="field"><label>Phone</label><input id="f_cphone" value="${c.phone || ""}"></div>
    <div class="field"><label>Address</label><input id="f_caddr" value="${c.address || ""}"></div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveCustomerBtn">Save</button>
    </div>`;
}
document.getElementById("addCustomerBtn").addEventListener("click", () => {
  openModal(customerForm());
  document.getElementById("saveCustomerBtn").addEventListener("click", () => saveCustomer());
});
window.editCustomer = (id) => {
  const c = customers.find(x => x.id === id);
  openModal(customerForm(c));
  document.getElementById("saveCustomerBtn").addEventListener("click", () => saveCustomer(id));
};
async function saveCustomer(id) {
  const data = {
    name: document.getElementById("f_cname").value.trim(),
    phone: document.getElementById("f_cphone").value.trim(),
    address: document.getElementById("f_caddr").value.trim(),
  };
  if (!data.name) return alert("Customer name is required.");
  if (id) await col("customers").doc(id).update(data);
  else await col("customers").add(data);
  closeModal();
  await loadCustomers();
  renderDashboard();
}
window.deleteCustomer = async (id) => {
  if (!confirm("Delete this customer?")) return;
  await col("customers").doc(id).delete();
  await loadCustomers();
};

// ============================================================
// SUPPLIERS
// ============================================================
function renderSuppliersTable() {
  const body = document.getElementById("suppliersTableBody");
  document.getElementById("suppliersEmpty").style.display = suppliers.length ? "none" : "block";
  body.innerHTML = suppliers.map(s => {
    const linked = products.filter(p => p.supplierId === s.id);
    const low = linked.filter(p => p.stock <= (p.lowStockLimit || 5));
    return `<tr>
      <td>${escapeHtml(s.name)}</td><td class="mono">${escapeHtml(s.phone || "—")}</td>
      <td>${escapeHtml(s.supplies || "—")}</td>
      <td class="mono">${linked.length}</td>
      <td>${low.length ? `<span class="badge low">${low.length} low</span>` : `<span class="badge ok">OK</span>`}</td>
      <td class="row-actions">
        <button class="btn btn-sm" onclick="createPurchaseOrder('${s.id}')" ${low.length ? "" : "disabled"}>📄 PO</button>
        <button class="icon-btn" onclick="editSupplier('${s.id}')">✏️</button>
        <button class="icon-btn" onclick="deleteSupplier('${s.id}')">🗑️</button>
      </td></tr>`;
  }).join("");
}

// ---- Purchase order generation (PDF) for a supplier's low-stock products ----
window.createPurchaseOrder = (supplierId) => {
  const supplier = suppliers.find(s => s.id === supplierId);
  const items = products.filter(p => p.supplierId === supplierId && p.stock <= (p.lowStockLimit || 5));
  if (!items.length) return alert("No low-stock items linked to this supplier.");

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pw = doc.internal.pageSize.getWidth();

  doc.setFont("helvetica", "bold"); doc.setFontSize(16);
  doc.text("Purchase Order", 40, 45);
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`Supplier: ${supplier.name}${supplier.phone ? " · " + supplier.phone : ""}`, 40, 65);
  doc.text(`Date: ${new Date().toLocaleDateString()}`, pw - 40, 65, { align: "right" });

  let y = 95;
  doc.setFont("helvetica", "bold");
  doc.text("Item", 40, y); doc.text("Current stock", pw - 220, y);
  doc.text("Reorder to", pw - 120, y); doc.text("Qty needed", pw - 40, y, { align: "right" });
  y += 10; doc.setLineDashPattern([2, 2], 0); doc.line(40, y, pw - 40, y); y += 20;

  doc.setFont("helvetica", "normal");
  items.forEach(p => {
    const target = (p.lowStockLimit || 5) * 3; // simple reorder-to target
    const needed = Math.max(target - p.stock, 1);
    doc.text(p.name, 40, y);
    doc.text(String(p.stock), pw - 220, y);
    doc.text(String(target), pw - 120, y);
    doc.text(String(needed), pw - 40, y, { align: "right" });
    y += 20;
  });

  doc.save(`purchase-order-${supplier.name.replace(/\s+/g, "-")}.pdf`);
};
function supplierForm(s = {}) {
  return `
    <h3>${s.id ? "Edit supplier" : "Add supplier"}</h3>
    <div class="field"><label>Name</label><input id="f_sname" value="${s.name || ""}"></div>
    <div class="field"><label>Phone</label><input id="f_sphone" value="${s.phone || ""}"></div>
    <div class="field"><label>Supplies (e.g. dairy, snacks)</label><input id="f_ssupplies" value="${s.supplies || ""}"></div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveSupplierBtn">Save</button>
    </div>`;
}
document.getElementById("addSupplierBtn").addEventListener("click", () => {
  openModal(supplierForm());
  document.getElementById("saveSupplierBtn").addEventListener("click", () => saveSupplier());
});
window.editSupplier = (id) => {
  const s = suppliers.find(x => x.id === id);
  openModal(supplierForm(s));
  document.getElementById("saveSupplierBtn").addEventListener("click", () => saveSupplier(id));
};
async function saveSupplier(id) {
  const data = {
    name: document.getElementById("f_sname").value.trim(),
    phone: document.getElementById("f_sphone").value.trim(),
    supplies: document.getElementById("f_ssupplies").value.trim(),
  };
  if (!data.name) return alert("Supplier name is required.");
  if (id) await col("suppliers").doc(id).update(data);
  else await col("suppliers").add(data);
  closeModal();
  await loadSuppliers();
}
window.deleteSupplier = async (id) => {
  if (!confirm("Delete this supplier?")) return;
  await col("suppliers").doc(id).delete();
  await loadSuppliers();
};

// ============================================================
// INVOICES TABLE (Reports)
// ============================================================
function renderInvoicesTable() {
  const body = document.getElementById("invoicesTableBody");
  body.innerHTML = invoices.map(inv => `<tr>
    <td class="invoice-num">#${inv.invoiceNo}</td>
    <td>${escapeHtml(inv.customerName || "Walk-in")}</td>
    <td>${inv.items.length} item(s)</td>
    <td class="price">₹${inv.total.toFixed(2)}</td>
    <td>${inv.createdAt && inv.createdAt.toDate ? inv.createdAt.toDate().toLocaleDateString() : "—"}</td>
  </tr>`).join("");
}

function renderRevenueChart() {
  const ctx = document.getElementById("revenueChart");
  const days = last30DaysLabels();
  const totalsByDay = days.map(d => sumInvoicesOnDate(d));
  if (revenueChart) revenueChart.destroy();
  revenueChart = new Chart(ctx, {
    type: "line",
    data: { labels: days.map(d => d.slice(5)), datasets: [{
      label: "Revenue (₹)", data: totalsByDay, borderColor: "#1F6F54",
      backgroundColor: "rgba(31,111,84,.12)", fill: true, tension: .3
    }]},
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });
}

// ============================================================
// DASHBOARD
// ============================================================
function renderDashboard() {
  document.getElementById("statProducts").textContent = products.length;
  const lowStock = products.filter(p => p.stock <= (p.lowStockLimit || 5));
  document.getElementById("statLowStock").textContent = lowStock.length;
  document.getElementById("statCustomers").textContent = customers.length;

  const todayStr = new Date().toDateString();
  const todaysInvoices = invoices.filter(inv => inv.createdAt && inv.createdAt.toDate && inv.createdAt.toDate().toDateString() === todayStr);
  const todayTotal = todaysInvoices.reduce((s, i) => s + i.total, 0);
  document.getElementById("statTodaySales").textContent = "₹" + todayTotal.toFixed(2);
  document.getElementById("statTodayCount").textContent = todaysInvoices.length + " invoice(s)";

  const todayProfit = todaysInvoices.reduce((sum, inv) => {
    const invProfit = (inv.items || []).reduce((s, it) => s + ((it.price - (it.costPrice || 0)) * it.qty), 0);
    return sum + invProfit - (inv.discountAmount || 0);
  }, 0);
  document.getElementById("statTodayProfit").textContent = "₹" + todayProfit.toFixed(2);

  const lowBody = document.querySelector("#lowStockTable tbody");
  lowBody.innerHTML = lowStock.length ? lowStock.map(p => `<tr>
    <td>${escapeHtml(p.name)}</td><td>${escapeHtml(p.category || "—")}</td>
    <td class="stock-count" style="color:var(--red)">${p.stock}</td><td>${p.lowStockLimit || 5}</td>
  </tr>`).join("") : `<tr><td colspan="4" style="text-align:center;color:var(--ink-soft);">All stocked up 🎉</td></tr>`;

  renderSalesChart();
  renderCategoryChart();
  renderExpiryTable();
  renderNotifications();
  renderPredictionTable();
}

function renderSalesChart() {
  const ctx = document.getElementById("salesChart");
  const days = last7DaysLabels();
  const totals = days.map(d => sumInvoicesOnDate(d));
  if (salesChart) salesChart.destroy();
  salesChart = new Chart(ctx, {
    type: "bar",
    data: { labels: days.map(d => d.slice(5)), datasets: [{
      label: "Sales (₹)", data: totals, backgroundColor: "#1F6F54", borderRadius: 6
    }]},
    options: { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
  });
}

function renderCategoryChart() {
  const ctx = document.getElementById("categoryChart");
  const counts = {};
  products.forEach(p => { const c = p.category || "Uncategorized"; counts[c] = (counts[c] || 0) + 1; });
  if (categoryChart) categoryChart.destroy();
  categoryChart = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: Object.keys(counts),
      datasets: [{ data: Object.values(counts), backgroundColor: ["#1F6F54", "#E8A63D", "#6B8478", "#C1443C", "#8FBFAE", "#D9C08A"] }]
    },
    options: { plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 11 } } } } }
  });
}

// ============================================================
// PRODUCT IMAGE (compressed base64, stored directly in Firestore)
// ============================================================
function compressImageToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxSize = 240;
        let { width, height } = img;
        if (width > height && width > maxSize) { height *= maxSize / width; width = maxSize; }
        else if (height > maxSize) { width *= maxSize / height; height = maxSize; }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ============================================================
// BARCODE — generate unique code + camera scanner
// ============================================================
function generateBarcode() {
  // 13-digit unique-ish code: timestamp tail + random digits (EAN-13 style length)
  const ts = Date.now().toString().slice(-8);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return ts + rand;
}

let html5QrInstance = null;
function openScanner(onDetected) {
  const bg = document.getElementById("scannerBg");
  bg.classList.add("show");
  const box = document.getElementById("scannerBox");
  box.innerHTML = "";
  html5QrInstance = new Html5Qrcode("scannerBox");
  html5QrInstance.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: 220 },
    (decodedText) => {
      onDetected(decodedText);
      closeScanner();
    },
    () => {}
  ).catch(() => {
    box.innerHTML = `<div class="empty-state" style="color:#fff;">Couldn't access camera. Check browser permissions.</div>`;
  });
}
function closeScanner() {
  document.getElementById("scannerBg").classList.remove("show");
  if (html5QrInstance) {
    html5QrInstance.stop().then(() => html5QrInstance.clear()).catch(() => {});
    html5QrInstance = null;
  }
}
document.getElementById("scannerCloseBtn").addEventListener("click", closeScanner);
document.getElementById("scannerBg").addEventListener("click", (e) => {
  if (e.target.id === "scannerBg") closeScanner();
});

// Billing screen's own scan button — scans then searches the product
document.getElementById("billScanBtn").addEventListener("click", () => {
  openScanner((code) => {
    document.getElementById("billSearch").value = code;
    document.getElementById("billSearch").dispatchEvent(new Event("input"));
  });
});

// ============================================================
// EXPIRY HELPERS
// ============================================================
function getExpiryInfo(expiryDate) {
  if (!expiryDate) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  const daysLeft = Math.round((exp - today) / 86400000);
  if (daysLeft < 0) return { label: "Expired", badgeClass: "low", daysLeft };
  if (daysLeft <= 7) return { label: `${daysLeft}d left`, badgeClass: "expiring", daysLeft };
  return { label: exp.toLocaleDateString(), badgeClass: "ok", daysLeft };
}

function renderExpiryTable() {
  const soon = products
    .map(p => ({ p, info: getExpiryInfo(p.expiryDate) }))
    .filter(x => x.info && x.info.daysLeft <= 7)
    .sort((a, b) => a.info.daysLeft - b.info.daysLeft);

  document.getElementById("statExpiring").textContent = soon.length;

  const body = document.querySelector("#expiryTable tbody");
  body.innerHTML = soon.length ? soon.map(({ p, info }) => `<tr>
    <td>${escapeHtml(p.name)}</td><td class="mono">${escapeHtml(p.batchNumber || "—")}</td>
    <td>${p.expiryDate}</td>
    <td><span class="badge ${info.daysLeft < 0 ? "low" : "expiring"}">${info.label}</span></td>
  </tr>`).join("") : `<tr><td colspan="4" style="text-align:center;color:var(--ink-soft);">Nothing expiring soon 👍</td></tr>`;
}

// ============================================================
// PRODUCT HISTORY / AUDIT LOG
// ============================================================
async function logHistory(productId, action, detail) {
  try {
    await col("products").doc(productId).collection("history").add({
      action, detail, at: firebase.firestore.FieldValue.serverTimestamp()
    });
  } catch (e) { /* non-critical */ }
}

window.viewProductHistory = async (productId) => {
  const p = products.find(x => x.id === productId);
  openModal(`<h3>🕒 History — ${escapeHtml(p ? p.name : "")}</h3><div id="historyList" style="max-height:340px;overflow:auto;">Loading...</div>
    <div class="modal-actions"><button class="btn" onclick="closeModal()">Close</button></div>`);
  const snap = await col("products").doc(productId).collection("history").orderBy("at", "desc").limit(30).get();
  const items = snap.docs.map(d => d.data());
  document.getElementById("historyList").innerHTML = items.length ? items.map(h => `
    <div class="history-item">
      <div class="history-dot"></div>
      <div>
        <div><strong>${escapeHtml(h.action)}</strong> — ${escapeHtml(h.detail || "")}</div>
        <div class="history-meta">${h.at && h.at.toDate ? h.at.toDate().toLocaleString() : "just now"}</div>
      </div>
    </div>`).join("") : `<div class="empty-state">No history recorded yet.</div>`;
};

// ============================================================
// EXCEL IMPORT / EXPORT
// ============================================================
document.getElementById("exportExcelBtn").addEventListener("click", () => {
  const rows = products.map(p => ({
    Name: p.name, Category: p.category || "", Barcode: p.barcode || "",
    CostPrice: p.costPrice || 0, Price: p.price || 0, Stock: p.stock || 0,
    LowStockLimit: p.lowStockLimit || 5, ExpiryDate: p.expiryDate || "", BatchNumber: p.batchNumber || ""
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Products");
  XLSX.writeFile(wb, "storepilot-products.xlsx");
});

document.getElementById("importExcelBtn").addEventListener("click", () => {
  document.getElementById("importExcelInput").click();
});
document.getElementById("importExcelInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const data = await file.arrayBuffer();
  const wb = XLSX.read(data, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet);
  if (!rows.length) return alert("No rows found in that file.");
  if (!confirm(`Import ${rows.length} product(s) from this file?`)) return;

  const batch = db.batch();
  rows.forEach(r => {
    const ref = col("products").doc();
    batch.set(ref, {
      name: String(r.Name || r.name || "Unnamed"),
      category: String(r.Category || r.category || ""),
      barcode: String(r.Barcode || r.barcode || ""),
      costPrice: parseFloat(r.CostPrice || r.costPrice) || 0,
      price: parseFloat(r.Price || r.price) || 0,
      stock: parseInt(r.Stock || r.stock) || 0,
      lowStockLimit: parseInt(r.LowStockLimit || r.lowStockLimit) || 5,
      expiryDate: r.ExpiryDate || r.expiryDate || null,
      batchNumber: String(r.BatchNumber || r.batchNumber || ""),
      supplierId: null, imageBase64: null
    });
  });
  await batch.commit();
  e.target.value = "";
  await loadProducts();
  renderDashboard();
  alert(`Imported ${rows.length} product(s) successfully.`);
});

// ============================================================
// NOTIFICATIONS (low stock + expiry + supplier reminders)
// ============================================================
const notifBell = document.getElementById("notifBell");
const notifDropdown = document.getElementById("notifDropdown");
notifBell.addEventListener("click", (e) => {
  e.stopPropagation();
  notifDropdown.classList.toggle("show");
});
document.addEventListener("click", () => notifDropdown.classList.remove("show"));

function renderNotifications() {
  const notifs = [];
  products.filter(p => p.stock <= (p.lowStockLimit || 5)).forEach(p =>
    notifs.push({ ic: "📦", text: `${p.name} is low on stock (${p.stock} left)`, meta: "Inventory" }));
  products.forEach(p => {
    const info = getExpiryInfo(p.expiryDate);
    if (info && info.daysLeft <= 7) notifs.push({ ic: "⏰", text: `${p.name} ${info.daysLeft < 0 ? "has expired" : `expires in ${info.daysLeft} day(s)`}`, meta: "Expiry" });
  });
  suppliers.forEach(s => {
    const linkedLow = products.filter(p => p.supplierId === s.id && p.stock <= (p.lowStockLimit || 5));
    if (linkedLow.length) notifs.push({ ic: "🚚", text: `Reorder ${linkedLow.length} item(s) from ${s.name}`, meta: "Supplier reminder" });
  });

  notifBell.querySelector ? null : null;
  document.getElementById("notifBadge").style.display = notifs.length ? "block" : "none";
  document.getElementById("notifBadge").textContent = notifs.length;
  notifDropdown.innerHTML = notifs.length
    ? notifs.map(n => `<div class="notif-item"><span class="ic">${n.ic}</span><div><div>${escapeHtml(n.text)}</div><div class="meta">${n.meta}</div></div></div>`).join("")
    : `<div class="notif-empty">You're all caught up 🎉</div>`;
}

// ============================================================
// AI DEMAND PREDICTION (simple heuristic — moving average + growth factor)
// ============================================================
function renderPredictionTable() {
  const sevenDaysAgo = new Date(); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const soldQty = {};
  invoices.forEach(inv => {
    if (!inv.createdAt || !inv.createdAt.toDate || inv.createdAt.toDate() < sevenDaysAgo) return;
    (inv.items || []).forEach(it => { soldQty[it.name] = (soldQty[it.name] || 0) + it.qty; });
  });
  const rows = Object.entries(soldQty).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const body = document.querySelector("#predictionTable tbody");
  body.innerHTML = rows.length ? rows.map(([name, qty]) => `<tr>
    <td>${escapeHtml(name)}</td><td class="mono">${qty}</td>
    <td class="mono">${Math.round(qty * 1.1)}</td>
  </tr>`).join("") : `<tr><td colspan="3" style="text-align:center;color:var(--ink-soft);">Not enough sales data yet — keep billing to unlock predictions.</td></tr>`;
}

// ============================================================
// UTILS
// ============================================================
function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
}
function last7DaysLabels() {
  const arr = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    arr.push(d.toISOString().slice(0, 10));
  }
  return arr;
}
function last30DaysLabels() {
  const arr = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    arr.push(d.toISOString().slice(0, 10));
  }
  return arr;
}
function sumInvoicesOnDate(dateStr) {
  return invoices
    .filter(inv => inv.createdAt && inv.createdAt.toDate && inv.createdAt.toDate().toISOString().slice(0, 10) === dateStr)
    .reduce((s, i) => s + i.total, 0);
}
const askBtn = document.getElementById("askAI");

askBtn.addEventListener("click", () => {

    const question = document.getElementById("aiQuestion").value;

    const chat = document.getElementById("aiChatBox");

    chat.innerHTML += `
        <div class="ai-message">
            🧑 ${question}
        </div>
    `;

});