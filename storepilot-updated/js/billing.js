let cart = []; // { productId, name, price, qty, stock }
let lastInvoice = null; // most recently generated invoice, used for WhatsApp share

document.getElementById("rcptDate").textContent = new Date().toLocaleDateString();

// ---------- Search products for billing ----------
const billSearch = document.getElementById("billSearch");
billSearch.addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  const resultsBox = document.getElementById("billSearchResults");
  if (!q) { resultsBox.innerHTML = ""; return; }
  const matches = products.filter(p =>
    p.name.toLowerCase().includes(q) || (p.barcode || "").toLowerCase() === q
  ).slice(0, 8);
  resultsBox.innerHTML = matches.length
    ? matches.map(p => `
      <div class="cart-item">
        <div style="display:flex;align-items:center;gap:10px;">
          ${p.imageBase64 ? `<img class="product-thumb" src="${p.imageBase64}">` : `<div class="product-thumb-empty">📦</div>`}
          <div>
            <div>${escapeHtml(p.name)}</div>
            <div style="font-size:11.5px;color:var(--ink-soft);">₹${p.price.toFixed(2)} · ${p.stock} in stock</div>
          </div>
        </div>
        <button class="btn btn-sm btn-acc" onclick="addToCart('${p.id}')" ${p.stock <= 0 ? "disabled" : ""}>Add</button>
      </div>`).join("")
    : `<div class="empty-state" style="padding:10px;">No matching product</div>`;
});

window.addToCart = (productId) => {
  const p = products.find(x => x.id === productId);
  if (!p || p.stock <= 0) return;
  const existing = cart.find(c => c.productId === productId);
  if (existing) {
    if (existing.qty < p.stock) existing.qty++;
  } else {
    cart.push({ productId: p.id, name: p.name, price: p.price, costPrice: p.costPrice || 0, imageBase64: p.imageBase64 || null, qty: 1, stock: p.stock });
  }
  renderCart();
};

document.getElementById("discountType").addEventListener("change", renderCart);
document.getElementById("discountValue").addEventListener("input", renderCart);

document.getElementById("billCustomerSelect").addEventListener("change", (e) => {
  const customer = customers.find(c => c.id === e.target.value);
  document.getElementById("whatsappNumber").value = customer ? (customer.phone || "") : "";
});

window.changeQty = (productId, delta) => {
  const item = cart.find(c => c.productId === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(c => c.productId !== productId);
  else if (item.qty > item.stock) item.qty = item.stock;
  renderCart();
};

window.removeFromCart = (productId) => {
  cart = cart.filter(c => c.productId !== productId);
  renderCart();
};

function renderCart() {
  const box = document.getElementById("cartItems");
  box.innerHTML = cart.length ? cart.map(c => `
    <div class="cart-item">
      <div style="display:flex;align-items:center;gap:10px;">
        ${c.imageBase64 ? `<img class="product-thumb" src="${c.imageBase64}">` : `<div class="product-thumb-empty">📦</div>`}
        <div>
          <div>${escapeHtml(c.name)}</div>
          <div style="font-size:11.5px;color:var(--ink-soft);">₹${c.price.toFixed(2)} each</div>
        </div>
      </div>
      <div class="qty-ctrl">
        <button onclick="changeQty('${c.productId}', -1)">−</button>
        <span class="mono">${c.qty}</span>
        <button onclick="changeQty('${c.productId}', 1)">+</button>
        <button class="icon-btn" onclick="removeFromCart('${c.productId}')">🗑️</button>
      </div>
    </div>`).join("") : `<div class="empty-state">Cart is empty — search a product above.</div>`;

  const shareBtn = document.getElementById("shareWhatsappBtn");
  shareBtn.disabled = true;
  shareBtn.textContent = "📤 Share bill on WhatsApp";

  renderReceipt();
}

function getBillTotals() {
  const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const discType = document.getElementById("discountType").value;
  const discVal = parseFloat(document.getElementById("discountValue").value) || 0;
  let discountAmount = 0;
  if (discType === "percent") discountAmount = subtotal * (discVal / 100);
  else if (discType === "flat") discountAmount = discVal;
  discountAmount = Math.max(0, Math.min(discountAmount, subtotal));
  const total = subtotal - discountAmount;
  const pointsEarned = Math.floor(total / 100); // 1 point per ₹100 spent
  return { subtotal, discountAmount, total, pointsEarned };
}

function renderReceipt() {
  const linesBox = document.getElementById("receiptLines");
  linesBox.innerHTML = cart.length ? cart.map(c => `
    <div class="receipt-row"><span>${escapeHtml(c.name)} × ${c.qty}</span><span class="mono">₹${(c.price * c.qty).toFixed(2)}</span></div>
  `).join("") : `<div class="empty-state" style="padding:14px;">No items added</div>`;

  const { subtotal, discountAmount, total, pointsEarned } = getBillTotals();
  const subRow = document.getElementById("rcptSubtotalRow");
  const discRow = document.getElementById("rcptDiscountRow");
  subRow.style.display = cart.length ? "flex" : "none";
  document.getElementById("rcptSubtotal").textContent = "₹" + subtotal.toFixed(2);
  discRow.style.display = discountAmount > 0 ? "flex" : "none";
  document.getElementById("rcptDiscount").textContent = "−₹" + discountAmount.toFixed(2);
  document.getElementById("receiptTotal").textContent = "₹" + total.toFixed(2);
  document.getElementById("rcptPoints").textContent = pointsEarned;
}

// ---------- Generate invoice ----------
document.getElementById("generateInvoiceBtn").addEventListener("click", async () => {
  if (!cart.length) return alert("Add at least one item to the cart first.");
  const btn = document.getElementById("generateInvoiceBtn");
  btn.disabled = true;
  btn.textContent = "Generating...";

  try {
    const custId = document.getElementById("billCustomerSelect").value;
    const customer = customers.find(c => c.id === custId);
    const { subtotal, discountAmount, total, pointsEarned } = getBillTotals();

    // sequential invoice number via transaction on the shop doc
    const shopRef = db.collection("shops").doc(currentUser.uid);
    const invoiceNo = await db.runTransaction(async (t) => {
      const doc = await t.get(shopRef);
      const next = ((doc.data() && doc.data().invoiceCounter) || 0) + 1;
      t.update(shopRef, { invoiceCounter: next });
      return next;
    });

    const invoiceData = {
      invoiceNo,
      customerName: customer ? customer.name : "Walk-in customer",
      customerPhone: document.getElementById("whatsappNumber").value.trim(),
      items: cart.map(c => ({ name: c.name, price: c.price, costPrice: c.costPrice || 0, qty: c.qty })),
      subtotal,
      discountAmount,
      total,
      pointsEarned,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    await col("invoices").add(invoiceData);

    // deduct stock
    await Promise.all(cart.map(c => {
      const newStock = Math.max(0, (products.find(p => p.id === c.productId).stock) - c.qty);
      return col("products").doc(c.productId).update({ stock: newStock });
    }));

    // audit log: record the sale against each product
    cart.forEach(c => logHistory(c.productId, "Sold", `${c.qty} unit(s) sold in invoice #${invoiceNo}`));

    // award loyalty points to the selected customer
    if (customer && pointsEarned > 0) {
      await col("customers").doc(customer.id).update({
        loyaltyPoints: firebase.firestore.FieldValue.increment(pointsEarned)
      });
    }

    downloadInvoicePDF(invoiceData);
    lastInvoice = invoiceData;
    console.log("🚀 Sending request to backend...");
try {
  await fetch("http://localhost:5000/send-whatsapp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: invoiceData.customerName,
      phone: invoiceData.customerPhone,
      total: invoiceData.total
    })
  });

  console.log("WhatsApp request sent");

} catch (err) {
  console.error(err);
}
    cart = [];
    document.getElementById("discountType").value = "none";
    document.getElementById("discountValue").value = 0;
    renderCart();
    document.getElementById("shareWhatsappBtn").disabled = false; // re-enable after renderCart() clears it
    await loadProducts();
    await loadCustomers();
    await loadInvoices();
    renderDashboard();
  } catch (err) {
    alert("Couldn't generate invoice: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Generate PDF invoice";
  }
});

function downloadInvoicePDF(inv) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "pt", format: "a5" });
  const shopName = document.getElementById("rcptShopName").textContent;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(shopName, pageWidth / 2, 40, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Invoice #${inv.invoiceNo}`, 40, 65);
  doc.text(new Date().toLocaleString(), pageWidth - 40, 65, { align: "right" });
  doc.text(`Customer: ${inv.customerName}`, 40, 82);

  doc.setLineDashPattern([2, 2], 0);
  doc.line(40, 95, pageWidth - 40, 95);

  let y = 115;
  doc.setFont("helvetica", "bold");
  doc.text("Item", 40, y);
  doc.text("Qty", pageWidth - 160, y);
  doc.text("Price", pageWidth - 110, y);
  doc.text("Amount", pageWidth - 40, y, { align: "right" });
  y += 12;
  doc.setLineDashPattern([2, 2], 0);
  doc.line(40, y, pageWidth - 40, y);
  y += 16;

  doc.setFont("helvetica", "normal");
  inv.items.forEach(item => {
    doc.text(item.name, 40, y);
    doc.text(String(item.qty), pageWidth - 160, y);
    doc.text(item.price.toFixed(2), pageWidth - 110, y);
    doc.text((item.price * item.qty).toFixed(2), pageWidth - 40, y, { align: "right" });
    y += 18;
  });

  doc.setLineDashPattern([2, 2], 0);
  doc.line(40, y, pageWidth - 40, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  if (inv.subtotal !== undefined) {
    doc.text("Subtotal", 40, y);
    doc.text(`Rs. ${inv.subtotal.toFixed(2)}`, pageWidth - 40, y, { align: "right" });
    y += 16;
  }
  if (inv.discountAmount) {
    doc.text("Discount", 40, y);
    doc.text(`− Rs. ${inv.discountAmount.toFixed(2)}`, pageWidth - 40, y, { align: "right" });
    y += 16;
  }

  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Total", 40, y);
  doc.text(`Rs. ${inv.total.toFixed(2)}`, pageWidth - 40, y, { align: "right" });

  if (inv.pointsEarned) {
    y += 20;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Loyalty points earned: ${inv.pointsEarned}`, 40, y);
  }

  y += 26;
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.text("Thank you for shopping with us!", pageWidth / 2, y, { align: "center" });

  doc.save(`invoice-${inv.invoiceNo}.pdf`);
}

// ---------- Share bill on WhatsApp ----------
document.getElementById("shareWhatsappBtn").addEventListener("click", () => {
  if (!lastInvoice) return;
  const shopName = document.getElementById("rcptShopName").textContent;
  const inv = lastInvoice;

  const lines = inv.items.map(it => `${it.name} x${it.qty} — ₹${(it.price * it.qty).toFixed(2)}`).join("\n");
  let msg = `*${shopName}*\nInvoice #${inv.invoiceNo}\n\n${lines}\n`;
  if (inv.discountAmount) msg += `\nDiscount: −₹${inv.discountAmount.toFixed(2)}`;
  msg += `\n*Total: ₹${inv.total.toFixed(2)}*`;
  if (inv.pointsEarned) msg += `\n⭐ Loyalty points earned: ${inv.pointsEarned}`;
  msg += `\n\nThank you for shopping with us!\n(PDF invoice was downloaded separately — attach it here if needed.)`;

  const phone = (inv.customerPhone || "").replace(/\D/g, ""); // digits only
  const url = phone
    ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
    : `https://wa.me/?text=${encodeURIComponent(msg)}`; // no number → user picks a contact
  window.open(url, "_blank");
});
