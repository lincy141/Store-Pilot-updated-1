// ============================================================
// STOREPILOT — BUSINESS PROFILE MODULES
// Store Profile, Experience, Customer Trust, Gallery, Certificates,
// Product Quality, Settings — all rendered as sections inside app.html,
// using the same nav/view system, modal helpers, and Firestore scoping
// (col(), db, currentUser, openModal/closeModal, escapeHtml,
// compressImageToBase64) already defined in app.js.
// ============================================================

let shopEmailForSettings = "";

window.initBusinessSections = function (uid, email) {
  shopEmailForSettings = email || "";
  loadStoreProfile();
  loadMilestones();
  loadTestimonials();
  loadGallery();
  loadCertificates();
  loadQualityStandards();
  loadSettings();
};

// ============================================================
// STORE PROFILE
// ============================================================
let pendingLogoImage = null;

document.getElementById("profileLogoInput").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  pendingLogoImage = await compressImageToBase64(file);
  document.getElementById("profileLogoPreview").innerHTML = `<img src="${pendingLogoImage}">`;
});

async function loadStoreProfile() {
  const doc = await db.collection("shops").doc(currentUser.uid).get();
  const d = doc.exists ? doc.data() : {};
  document.getElementById("profileShopName").value = d.shopName || "";
  document.getElementById("profileOwnerName").value = d.ownerName || "";
  document.getElementById("profilePhone").value = d.phone || "";
  document.getElementById("profileGST").value = d.gstNumber || "";
  document.getElementById("profileAddress").value = d.address || "";
  document.getElementById("profileHours").value = d.businessHours || "";
  document.getElementById("profileInstagram").value = d.instagram || "";
  document.getElementById("profileWhatsappNum").value = d.whatsappBusinessNumber || "";
  pendingLogoImage = d.logoBase64 || null;
  document.getElementById("profileLogoPreview").innerHTML = pendingLogoImage ? `<img src="${pendingLogoImage}">` : "🏪";
}

document.getElementById("saveProfileBtn").addEventListener("click", async () => {
  const btn = document.getElementById("saveProfileBtn");
  btn.disabled = true; btn.textContent = "Saving...";
  const data = {
    shopName: document.getElementById("profileShopName").value.trim() || "My Store",
    ownerName: document.getElementById("profileOwnerName").value.trim(),
    phone: document.getElementById("profilePhone").value.trim(),
    gstNumber: document.getElementById("profileGST").value.trim(),
    address: document.getElementById("profileAddress").value.trim(),
    businessHours: document.getElementById("profileHours").value.trim(),
    instagram: document.getElementById("profileInstagram").value.trim(),
    whatsappBusinessNumber: document.getElementById("profileWhatsappNum").value.trim(),
    logoBase64: pendingLogoImage || null
  };
  await db.collection("shops").doc(currentUser.uid).set(data, { merge: true });
  // keep the shop name shown elsewhere in the app (dashboard, receipt) in sync
  document.getElementById("shopNameTag").textContent = data.shopName;
  document.getElementById("rcptShopName").textContent = data.shopName;
  btn.disabled = false; btn.textContent = "Save profile";
  alert("Store profile saved.");
});

// ============================================================
// EXPERIENCE (milestones / timeline)
// ============================================================
let milestones = [];

async function loadMilestones() {
  const snap = await col("milestones").orderBy("year", "desc").get();
  milestones = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderMilestones();
}

function renderMilestones() {
  const box = document.getElementById("milestoneTimeline");
  document.getElementById("milestoneEmpty").style.display = milestones.length ? "none" : "block";
  box.innerHTML = milestones.map(m => `
    <div class="milestone-item">
      <div class="milestone-year">${escapeHtml(m.year || "")}</div>
      <div>
        <div class="milestone-title">${escapeHtml(m.title)}</div>
        <div class="milestone-desc">${escapeHtml(m.description || "")}</div>
      </div>
      <div class="row-actions">
        <button class="icon-btn" onclick="editMilestone('${m.id}')">✏️</button>
        <button class="icon-btn" onclick="deleteMilestone('${m.id}')">🗑️</button>
      </div>
    </div>`).join("");
}

function milestoneForm(m = {}) {
  return `
    <h3>${m.id ? "Edit milestone" : "Add milestone"}</h3>
    <div class="field"><label>Year</label><input id="f_myear" value="${m.year || ""}" placeholder="e.g. 2021"></div>
    <div class="field"><label>Title</label><input id="f_mtitle" value="${m.title || ""}" placeholder="e.g. Store opened in Salem"></div>
    <div class="field"><label>Description</label><input id="f_mdesc" value="${m.description || ""}"></div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveMilestoneBtn">Save</button>
    </div>`;
}
document.getElementById("addMilestoneBtn").addEventListener("click", () => {
  openModal(milestoneForm());
  document.getElementById("saveMilestoneBtn").addEventListener("click", () => saveMilestone());
});
window.editMilestone = (id) => {
  const m = milestones.find(x => x.id === id);
  openModal(milestoneForm(m));
  document.getElementById("saveMilestoneBtn").addEventListener("click", () => saveMilestone(id));
};
async function saveMilestone(id) {
  const data = {
    year: document.getElementById("f_myear").value.trim(),
    title: document.getElementById("f_mtitle").value.trim(),
    description: document.getElementById("f_mdesc").value.trim()
  };
  if (!data.title) return alert("Please add a title.");
  if (id) await col("milestones").doc(id).update(data);
  else await col("milestones").add(data);
  closeModal();
  await loadMilestones();
}
window.deleteMilestone = async (id) => {
  if (!confirm("Delete this milestone?")) return;
  await col("milestones").doc(id).delete();
  await loadMilestones();
};

// ============================================================
// CUSTOMER TRUST (testimonials)
// ============================================================
let testimonials = [];

async function loadTestimonials() {
  const snap = await col("testimonials").orderBy("createdAt", "desc").get();
  testimonials = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderTestimonials();
}

function renderTestimonials() {
  document.getElementById("testimonialEmpty").style.display = testimonials.length ? "none" : "block";
  document.getElementById("trustCount").textContent = testimonials.length;
  const avg = testimonials.length
    ? (testimonials.reduce((s, t) => s + (t.rating || 0), 0) / testimonials.length).toFixed(1)
    : "—";
  document.getElementById("trustAvgRating").textContent = avg;
  document.getElementById("trustLoyalCount").textContent = customers.filter(c => (c.loyaltyPoints || 0) > 0).length;

  document.getElementById("testimonialGrid").innerHTML = testimonials.map(t => `
    <div class="testimonial-card">
      <div class="row-actions">
        <button class="icon-btn" onclick="editTestimonial('${t.id}')">✏️</button>
        <button class="icon-btn" onclick="deleteTestimonial('${t.id}')">🗑️</button>
      </div>
      <div class="testimonial-stars">${"⭐".repeat(t.rating || 0)}${"☆".repeat(5 - (t.rating || 0))}</div>
      <div class="testimonial-comment">"${escapeHtml(t.comment)}"</div>
      <div class="testimonial-name">— ${escapeHtml(t.customerName)}</div>
    </div>`).join("");
}

function testimonialForm(t = {}) {
  return `
    <h3>${t.id ? "Edit testimonial" : "Add testimonial"}</h3>
    <div class="field"><label>Customer name</label><input id="f_tname" value="${t.customerName || ""}"></div>
    <div class="field"><label>Rating (1–5)</label><input id="f_trating" type="number" min="1" max="5" value="${t.rating || 5}"></div>
    <div class="field"><label>Comment</label><input id="f_tcomment" value="${t.comment || ""}"></div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveTestimonialBtn">Save</button>
    </div>`;
}
document.getElementById("addTestimonialBtn").addEventListener("click", () => {
  openModal(testimonialForm());
  document.getElementById("saveTestimonialBtn").addEventListener("click", () => saveTestimonial());
});
window.editTestimonial = (id) => {
  const t = testimonials.find(x => x.id === id);
  openModal(testimonialForm(t));
  document.getElementById("saveTestimonialBtn").addEventListener("click", () => saveTestimonial(id));
};
async function saveTestimonial(id) {
  const data = {
    customerName: document.getElementById("f_tname").value.trim(),
    rating: Math.max(1, Math.min(5, parseInt(document.getElementById("f_trating").value) || 5)),
    comment: document.getElementById("f_tcomment").value.trim()
  };
  if (!data.customerName || !data.comment) return alert("Please fill in the customer name and comment.");
  if (id) await col("testimonials").doc(id).update(data);
  else await col("testimonials").add({ ...data, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
  closeModal();
  await loadTestimonials();
}
window.deleteTestimonial = async (id) => {
  if (!confirm("Delete this testimonial?")) return;
  await col("testimonials").doc(id).delete();
  await loadTestimonials();
};

// ============================================================
// GALLERY
// ============================================================
let galleryImages = [];

async function loadGallery() {
  const snap = await col("galleryImages").orderBy("createdAt", "desc").get();
  galleryImages = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderGallery();
}
function renderGallery() {
  document.getElementById("galleryEmpty").style.display = galleryImages.length ? "none" : "block";
  document.getElementById("galleryGrid").innerHTML = galleryImages.map(g => `
    <div class="gallery-item">
      <button class="del-btn" onclick="deleteGalleryImage('${g.id}')">🗑️</button>
      <img src="${g.imageBase64}">
      ${g.caption ? `<div class="cap">${escapeHtml(g.caption)}</div>` : ""}
    </div>`).join("");
}
document.getElementById("addGalleryBtn").addEventListener("click", () => {
  openModal(`
    <h3>Add photo</h3>
    <div class="field"><label>Photo</label><input type="file" id="f_gimage" accept="image/*"></div>
    <div class="field"><label>Caption (optional)</label><input id="f_gcaption"></div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveGalleryBtn">Add</button>
    </div>`);
  document.getElementById("saveGalleryBtn").addEventListener("click", async () => {
    const file = document.getElementById("f_gimage").files[0];
    if (!file) return alert("Please choose a photo.");
    const imageBase64 = await compressImageToBase64(file);
    const caption = document.getElementById("f_gcaption").value.trim();
    await col("galleryImages").add({ imageBase64, caption, createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    closeModal();
    await loadGallery();
  });
});
window.deleteGalleryImage = async (id) => {
  if (!confirm("Remove this photo?")) return;
  await col("galleryImages").doc(id).delete();
  await loadGallery();
};

// ============================================================
// CERTIFICATES
// ============================================================
let certificates = [];

async function loadCertificates() {
  const snap = await col("certificates").orderBy("createdAt", "desc").get();
  certificates = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderCertificates();
}
function renderCertificates() {
  const body = document.getElementById("certificatesTableBody");
  document.getElementById("certificatesEmpty").style.display = certificates.length ? "none" : "block";
  body.innerHTML = certificates.map(c => `<tr>
    <td>${c.imageBase64 ? `<img class="product-thumb" src="${c.imageBase64}">` : `<div class="product-thumb-empty">📜</div>`}</td>
    <td>${escapeHtml(c.name)}</td>
    <td>${escapeHtml(c.issuer || "—")}</td>
    <td>${c.expiryDate || "—"}</td>
    <td class="row-actions">
      <button class="icon-btn" onclick="deleteCertificate('${c.id}')">🗑️</button>
    </td></tr>`).join("");
}
document.getElementById("addCertificateBtn").addEventListener("click", () => {
  openModal(`
    <h3>Add certificate</h3>
    <div class="field"><label>Certificate photo (e.g. FSSAI, GST, shop license)</label><input type="file" id="f_cfile" accept="image/*"></div>
    <div class="field"><label>Name</label><input id="f_cname2" placeholder="e.g. FSSAI License"></div>
    <div class="field"><label>Issued by</label><input id="f_cissuer" placeholder="e.g. Food Safety Dept."></div>
    <div class="field"><label>Expiry date</label><input id="f_cexpiry" type="date"></div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveCertificateBtn">Add</button>
    </div>`);
  document.getElementById("saveCertificateBtn").addEventListener("click", async () => {
    const name = document.getElementById("f_cname2").value.trim();
    if (!name) return alert("Please give the certificate a name.");
    const file = document.getElementById("f_cfile").files[0];
    const imageBase64 = file ? await compressImageToBase64(file) : null;
    await col("certificates").add({
      name,
      issuer: document.getElementById("f_cissuer").value.trim(),
      expiryDate: document.getElementById("f_cexpiry").value || null,
      imageBase64,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    closeModal();
    await loadCertificates();
  });
});
window.deleteCertificate = async (id) => {
  if (!confirm("Delete this certificate?")) return;
  await col("certificates").doc(id).delete();
  await loadCertificates();
};

// ============================================================
// PRODUCT QUALITY (standards checklist)
// ============================================================
let qualityStandards = [];

async function loadQualityStandards() {
  const snap = await col("qualityStandards").orderBy("createdAt", "desc").get();
  qualityStandards = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  renderQualityStandards();
}
function renderQualityStandards() {
  document.getElementById("qualityEmpty").style.display = qualityStandards.length ? "none" : "block";
  document.getElementById("qualityList").innerHTML = qualityStandards.map(q => `
    <div class="quality-item">
      <span class="qic">✅</span>
      <div>
        <div><strong>${escapeHtml(q.title)}</strong></div>
        <div style="font-size:12.5px;color:var(--ink-soft);">${escapeHtml(q.description || "")}</div>
      </div>
      <div class="row-actions">
        <button class="icon-btn" onclick="deleteQualityStandard('${q.id}')">🗑️</button>
      </div>
    </div>`).join("");
}
document.getElementById("addQualityBtn").addEventListener("click", () => {
  openModal(`
    <h3>Add quality standard</h3>
    <div class="field"><label>Title</label><input id="f_qtitle" placeholder="e.g. Cold chain maintained for dairy"></div>
    <div class="field"><label>Description (optional)</label><input id="f_qdesc"></div>
    <div class="modal-actions">
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn btn-acc" id="saveQualityBtn">Add</button>
    </div>`);
  document.getElementById("saveQualityBtn").addEventListener("click", async () => {
    const title = document.getElementById("f_qtitle").value.trim();
    if (!title) return alert("Please add a title.");
    await col("qualityStandards").add({
      title, description: document.getElementById("f_qdesc").value.trim(),
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    closeModal();
    await loadQualityStandards();
  });
});
window.deleteQualityStandard = async (id) => {
  if (!confirm("Remove this standard?")) return;
  await col("qualityStandards").doc(id).delete();
  await loadQualityStandards();
};

// ============================================================
// SETTINGS
// ============================================================
async function loadSettings() {
  const doc = await db.collection("shops").doc(currentUser.uid).get();
  const d = doc.exists ? doc.data() : {};
  document.getElementById("settingsCurrency").value = d.currencySymbol || "₹";
  document.getElementById("settingsLowStock").value = d.defaultLowStockLimit || 5;
  document.getElementById("settingsInvoicePrefix").value = d.invoicePrefix || "";
  document.getElementById("settingsAccountEmail").textContent = shopEmailForSettings;
  setToggle("notifyLowStockToggle", d.notifyLowStock !== false); // default ON
  setToggle("notifyExpiryToggle", d.notifyExpiry !== false); // default ON
}
function setToggle(id, on) {
  document.getElementById(id).classList.toggle("on", on);
}
["notifyLowStockToggle", "notifyExpiryToggle"].forEach(id => {
  document.getElementById(id).addEventListener("click", (e) => {
    e.target.classList.toggle("on");
  });
});
document.getElementById("saveSettingsBtn").addEventListener("click", async () => {
  const btn = document.getElementById("saveSettingsBtn");
  btn.disabled = true; btn.textContent = "Saving...";
  await db.collection("shops").doc(currentUser.uid).set({
    currencySymbol: document.getElementById("settingsCurrency").value.trim() || "₹",
    defaultLowStockLimit: parseInt(document.getElementById("settingsLowStock").value) || 5,
    invoicePrefix: document.getElementById("settingsInvoicePrefix").value.trim(),
    notifyLowStock: document.getElementById("notifyLowStockToggle").classList.contains("on"),
    notifyExpiry: document.getElementById("notifyExpiryToggle").classList.contains("on")
  }, { merge: true });
  btn.disabled = false; btn.textContent = "Save settings";
  alert("Settings saved.");
});
