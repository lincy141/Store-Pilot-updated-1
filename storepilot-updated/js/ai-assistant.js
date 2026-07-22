// ============================================================
// STOREPILOT AI ASSISTANT
// Works fully offline using data already loaded in app.js
// (products, customers, suppliers, invoices, getExpiryInfo, escapeHtml, col, db).
// If a backend with an OpenAI key is reachable at AI_BACKEND_URL, it is used
// for more natural replies; otherwise this falls back to the local engine
// below automatically — nothing breaks if the backend/key is absent.
// ============================================================

const AI_BACKEND_URL = "http://localhost:5000";
let aiChatHistory = [];
let aiStorageKey = "storepilot-ai-chat"; // becomes user-specific once initAIAssistant runs
let aiRecognition = null;
let aiListening = false;

// ---------- Called from app.js once the shop owner is authenticated ----------
window.initAIAssistant = function (uid) {
  aiStorageKey = `storepilot-ai-chat-${uid}`;
  loadAIChatHistory();
  renderAIChatHistory();
};

// ============================================================
// WIDGET OPEN/CLOSE
// ============================================================
const aiFab = document.getElementById("aiFab");
const aiPanel = document.getElementById("aiPanel");
aiFab.addEventListener("click", () => {
  aiPanel.classList.add("show");
  aiFab.classList.add("hidden");
  document.getElementById("aiQuestion").focus();
});
document.getElementById("aiCloseBtn").addEventListener("click", () => {
  aiPanel.classList.remove("show");
  aiFab.classList.remove("hidden");
});
document.getElementById("aiClearBtn").addEventListener("click", () => {
  if (!confirm("Clear the whole chat history?")) return;
  aiChatHistory = [];
  saveAIChatHistory();
  renderAIChatHistory();
});

// ---------- Quick-suggestion chips ----------
document.getElementById("aiSuggestions").addEventListener("click", (e) => {
  if (!e.target.classList.contains("ai-chip")) return;
  document.getElementById("aiQuestion").value = e.target.dataset.q;
  handleAskAI();
});

// ============================================================
// CHAT HISTORY (persisted in localStorage per shop)
// ============================================================
function loadAIChatHistory() {
  try {
    aiChatHistory = JSON.parse(localStorage.getItem(aiStorageKey)) || [];
  } catch (e) {
    aiChatHistory = [];
  }
}
function saveAIChatHistory() {
  // keep last 40 messages so localStorage doesn't grow unbounded
  localStorage.setItem(aiStorageKey, JSON.stringify(aiChatHistory.slice(-40)));
}
function renderAIChatHistory() {
  const box = document.getElementById("aiChatBox");
  box.innerHTML = aiChatHistory.length
    ? aiChatHistory.map(m => chatBubbleHtml(m.role, m.text)).join("")
    : `<div class="ai-reply">👋 Hi! Ask me about your sales, profit, stock, or say "give me business tips".</div>`;
  box.scrollTop = box.scrollHeight;
}
function chatBubbleHtml(role, text) {
  const cls = role === "user" ? "ai-message" : "ai-reply";
  const prefix = role === "user" ? "🧑 " : "";
  return `<div class="${cls}">${prefix}${escapeHtml(text).replace(/\n/g, "<br>")}</div>`;
}

// ============================================================
// TYPING ANIMATION
// ============================================================
function showTypingIndicator() {
  const box = document.getElementById("aiChatBox");
  const el = document.createElement("div");
  el.className = "ai-typing";
  el.id = "aiTypingIndicator";
  el.innerHTML = "<span></span><span></span><span></span>";
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
}
function removeTypingIndicator() {
  const el = document.getElementById("aiTypingIndicator");
  if (el) el.remove();
}

// ============================================================
// VOICE INPUT (Web Speech API)
// ============================================================
const aiMicBtn = document.getElementById("aiMicBtn");
const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognitionAPI) {
  aiRecognition = new SpeechRecognitionAPI();
  aiRecognition.lang = "en-IN";
  aiRecognition.interimResults = false;
  aiRecognition.maxAlternatives = 1;

  aiRecognition.onresult = (e) => {
    document.getElementById("aiQuestion").value = e.results[0][0].transcript;
  };
  aiRecognition.onend = () => {
    aiListening = false;
    aiMicBtn.classList.remove("listening");
  };
  aiRecognition.onerror = () => {
    aiListening = false;
    aiMicBtn.classList.remove("listening");
  };

  aiMicBtn.addEventListener("click", () => {
    if (aiListening) {
      aiRecognition.stop();
      return;
    }
    aiListening = true;
    aiMicBtn.classList.add("listening");
    aiRecognition.start();
  });
} else {
  aiMicBtn.addEventListener("click", () => alert("Voice input isn't supported in this browser — try Chrome."));
}

// ============================================================
// ASK BUTTON / ENTER KEY
// ============================================================
document.getElementById("askAI").addEventListener("click", handleAskAI);
document.getElementById("aiQuestion").addEventListener("keydown", (e) => {
  if (e.key === "Enter") handleAskAI();
});

async function handleAskAI() {
  const input = document.getElementById("aiQuestion");
  const question = input.value.trim();
  if (!question) return;
  input.value = "";

  aiChatHistory.push({ role: "user", text: question });
  saveAIChatHistory();
  renderAIChatHistory();
  showTypingIndicator();

  const context = buildBusinessContext();
  let reply;

  try {
    reply = await tryBackendAI(question, context);
  } catch (e) {
    reply = null; // fall through to local engine below
  }
  if (!reply) {
    reply = analyzeQuestionLocally(question);
  }

  // small delay so the typing animation feels natural rather than instant
  setTimeout(() => {
    removeTypingIndicator();
    aiChatHistory.push({ role: "ai", text: reply });
    saveAIChatHistory();
    renderAIChatHistory();
  }, 450);
}

// ---------- Try the optional backend/OpenAI route first ----------
async function tryBackendAI(question, context) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${AI_BACKEND_URL}/ai-ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, context }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.fallback) return null; // backend told us: no key / error, use local engine
    return data.reply || null;
  } catch (e) {
    clearTimeout(timeout);
    return null; // backend not running / unreachable — silently use local engine
  }
}

// ============================================================
// BUSINESS CONTEXT (used by both local engine and, optionally, OpenAI)
// ============================================================
function buildBusinessContext() {
  const today = rangeTotals(1);
  const last7 = rangeTotals(7);
  const prev7 = rangeTotals(7, 7);
  const last30 = rangeTotals(30);

  return {
    totalProducts: products.length,
    totalCustomers: customers.length,
    lowStockCount: products.filter(p => p.stock <= (p.lowStockLimit || 5)).length,
    todayRevenue: today.revenue,
    todayProfit: today.profit,
    todayInvoices: today.count,
    last7Revenue: last7.revenue,
    last7Profit: last7.profit,
    prev7Revenue: prev7.revenue,
    last30Revenue: last30.revenue,
    topProducts: topSellingProducts(7, 5),
    lowStockList: lowStockPrediction().slice(0, 5),
    expiringList: products
      .map(p => ({ name: p.name, info: getExpiryInfo(p.expiryDate) }))
      .filter(x => x.info && x.info.daysLeft <= 7)
      .map(x => ({ name: x.name, daysLeft: x.info.daysLeft }))
  };
}

// ---------- Revenue/profit/invoice-count over a rolling window ----------
// offsetDays lets us compute "the 7 days before that" for growth comparisons
function rangeTotals(days, offsetDays = 0) {
  const end = new Date(); end.setDate(end.getDate() - offsetDays); end.setHours(23, 59, 59, 999);
  const start = new Date(end); start.setDate(start.getDate() - days + 1); start.setHours(0, 0, 0, 0);

  const inRange = invoices.filter(inv => {
    if (!inv.createdAt || !inv.createdAt.toDate) return false;
    const d = inv.createdAt.toDate();
    return d >= start && d <= end;
  });

  const revenue = inRange.reduce((s, i) => s + (i.total || 0), 0);
  const profit = inRange.reduce((s, inv) => {
    const p = (inv.items || []).reduce((sum, it) => sum + ((it.price - (it.costPrice || 0)) * it.qty), 0);
    return s + p - (inv.discountAmount || 0);
  }, 0);
  return { revenue, profit, count: inRange.length };
}

function topSellingProducts(days, limit) {
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - days);
  const soldQty = {};
  invoices.forEach(inv => {
    if (!inv.createdAt || !inv.createdAt.toDate || inv.createdAt.toDate() < cutoff) return;
    (inv.items || []).forEach(it => { soldQty[it.name] = (soldQty[it.name] || 0) + it.qty; });
  });
  return Object.entries(soldQty).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name, qty]) => ({ name, qty }));
}

// ---------- Low stock + predicted days until stockout, based on recent sales velocity ----------
function lowStockPrediction() {
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 14);
  const soldQty = {};
  invoices.forEach(inv => {
    if (!inv.createdAt || !inv.createdAt.toDate || inv.createdAt.toDate() < cutoff) return;
    (inv.items || []).forEach(it => { soldQty[it.name] = (soldQty[it.name] || 0) + it.qty; });
  });
  return products
    .filter(p => p.stock <= (p.lowStockLimit || 5))
    .map(p => {
      const soldLast14 = soldQty[p.name] || 0;
      const dailyRate = soldLast14 / 14;
      const daysLeft = dailyRate > 0 ? Math.round(p.stock / dailyRate) : null;
      return { name: p.name, stock: p.stock, daysLeft };
    })
    .sort((a, b) => (a.daysLeft ?? 999) - (b.daysLeft ?? 999));
}

// ---------- Profitability per product (all-time from cost/sale price on file) ----------
function profitByProduct() {
  return products
    .map(p => ({ name: p.name, margin: (p.price || 0) - (p.costPrice || 0), price: p.price, costPrice: p.costPrice || 0 }))
    .filter(p => p.costPrice > 0)
    .sort((a, b) => b.margin - a.margin);
}

// ---------- AI-style business tips generated from current data patterns ----------
function generateBusinessTips() {
  const tips = [];
  const low = lowStockPrediction();
  const fastRunningOut = low.filter(p => p.daysLeft !== null && p.daysLeft <= 5);
  if (fastRunningOut.length) {
    tips.push(`⚠️ ${fastRunningOut.map(p => p.name).slice(0, 3).join(", ")} will likely run out within 5 days at current sales pace — reorder soon.`);
  }

  const margins = profitByProduct();
  if (margins.length) {
    const thin = margins.filter(p => p.margin > 0 && p.margin / p.price < 0.1);
    if (thin.length) tips.push(`💰 ${thin.length} product(s) have a thin profit margin (under 10%) — consider a small price review, e.g. ${thin[0].name}.`);
    if (margins[0].margin > 0) tips.push(`⭐ ${margins[0].name} is your most profitable item per unit (₹${margins[0].margin.toFixed(2)} margin) — worth promoting more.`);
  }

  const top = topSellingProducts(30, 3);
  if (top.length) tips.push(`🔥 Best sellers this month: ${top.map(t => t.name).join(", ")}. Keep these well stocked.`);

  const soldNamesLast30 = new Set(topSellingProducts(30, 999).map(t => t.name));
  const stale = products.filter(p => !soldNamesLast30.has(p.name) && p.stock > 0);
  if (stale.length) tips.push(`🐢 ${stale.length} product(s) haven't sold in the last 30 days (e.g. ${stale[0].name}) — a small discount could help clear that stock.`);

  const week = rangeTotals(7), prevWeek = rangeTotals(7, 7);
  if (prevWeek.revenue > 0) {
    const growth = ((week.revenue - prevWeek.revenue) / prevWeek.revenue) * 100;
    tips.push(growth >= 0
      ? `📈 Sales are up ${growth.toFixed(0)}% vs the previous week — good momentum, keep it going.`
      : `📉 Sales dipped ${Math.abs(growth).toFixed(0)}% vs the previous week — maybe a small promotion could help.`);
  }

  if (!tips.length) tips.push("Not enough sales history yet for tailored tips — keep billing for a few more days and check back!");
  return tips;
}

// ============================================================
// LOCAL NATURAL-LANGUAGE ENGINE (no API key needed)
// Simple keyword-based intent matching — understands English + common
// Tanglish terms so it works the way Lincy actually talks to it.
// ============================================================
function analyzeQuestionLocally(question) {
  const q = question.toLowerCase();

  const has = (...words) => words.some(w => q.includes(w));

  // --- Business tips / advice ---
  if (has("tip", "advice", "suggest", "improve", "grow", "help me", "recommend")) {
    return generateBusinessTips().map(t => "• " + t).join("\n");
  }

  // --- Profit ---
  if (has("profit", "margin", "laabam", "lost", "loss")) {
    if (has("today")) {
      const t = rangeTotals(1);
      return `Today's profit is ₹${t.profit.toFixed(2)} from ${t.count} invoice(s).`;
    }
    if (has("week")) {
      const t = rangeTotals(7);
      return `This week's profit so far is ₹${t.profit.toFixed(2)} from ${t.count} invoice(s).`;
    }
    if (has("month")) {
      const t = rangeTotals(30);
      return `Profit over the last 30 days is ₹${t.profit.toFixed(2)} from ${t.count} invoice(s).`;
    }
    const margins = profitByProduct();
    if (!margins.length) return "I don't have cost price data yet — add cost prices to your products to see profit analysis.";
    return `Your most profitable product is ${margins[0].name} (₹${margins[0].margin.toFixed(2)} margin/unit). ` +
      `Today's overall profit is ₹${rangeTotals(1).profit.toFixed(2)}.`;
  }

  // --- Sales / revenue ---
  if (has("sale", "sales", "revenue", "turnover", "vitpanai", "income")) {
    if (has("today")) {
      const t = rangeTotals(1);
      return `Today's sales are ₹${t.revenue.toFixed(2)} across ${t.count} invoice(s).`;
    }
    if (has("week")) {
      const t = rangeTotals(7), prev = rangeTotals(7, 7);
      let msg = `This week's sales: ₹${t.revenue.toFixed(2)} (${t.count} invoices).`;
      if (prev.revenue > 0) {
        const growth = ((t.revenue - prev.revenue) / prev.revenue * 100).toFixed(0);
        msg += ` That's ${growth >= 0 ? "up" : "down"} ${Math.abs(growth)}% vs last week.`;
      }
      return msg;
    }
    if (has("month")) {
      const t = rangeTotals(30);
      return `Sales over the last 30 days: ₹${t.revenue.toFixed(2)} across ${t.count} invoice(s).`;
    }
    const t = rangeTotals(1);
    return `Today's sales are ₹${t.revenue.toFixed(2)} across ${t.count} invoice(s). Ask me "this week" or "this month" for a wider view.`;
  }

  // --- Low stock / inventory ---
  if (has("low stock", "stock out", "reorder", "restock", "inventory", "saaman")) {
    const low = lowStockPrediction();
    if (!low.length) return "Nothing is low on stock right now — you're all stocked up 🎉";
    const lines = low.slice(0, 6).map(p =>
      `${p.name}: ${p.stock} left${p.daysLeft !== null ? ` (~${p.daysLeft} day(s) left at current sales pace)` : ""}`
    );
    return `${low.length} product(s) are low on stock:\n` + lines.join("\n");
  }

  // --- Expiry ---
  if (has("expir", "expiry", "expiring")) {
    const soon = products
      .map(p => ({ name: p.name, info: getExpiryInfo(p.expiryDate) }))
      .filter(x => x.info && x.info.daysLeft <= 7);
    if (!soon.length) return "Nothing is expiring in the next 7 days 👍";
    return `${soon.length} product(s) expiring soon:\n` + soon.map(x =>
      x.info.daysLeft < 0 ? `${x.name}: already expired` : `${x.name}: ${x.info.daysLeft} day(s) left`
    ).join("\n");
  }

  // --- Top / best-selling products ---
  if (has("top", "best sell", "best-sell", "popular", "most sold")) {
    const top = topSellingProducts(7, 5);
    if (!top.length) return "Not enough sales data yet this week to rank products.";
    return "Top sellers this week:\n" + top.map((t, i) => `${i + 1}. ${t.name} — ${t.qty} sold`).join("\n");
  }

  // --- Demand prediction ---
  if (has("predict", "forecast", "demand", "next week")) {
    const top = topSellingProducts(7, 5);
    if (!top.length) return "Not enough sales history yet to predict demand — keep billing for a few more days.";
    return "Simple demand forecast for next week:\n" +
      top.map(t => `${t.name}: sold ${t.qty} last 7 days → expect ~${Math.round(t.qty * 1.1)} next week`).join("\n");
  }

  // --- Customers ---
  if (has("customer")) {
    if (!customers.length) return "You don't have any customers saved yet.";
    const withPoints = [...customers].sort((a, b) => (b.loyaltyPoints || 0) - (a.loyaltyPoints || 0));
    return `You have ${customers.length} customer(s) on file. ` +
      (withPoints[0] && withPoints[0].loyaltyPoints
        ? `Top loyalty customer: ${withPoints[0].name} with ${withPoints[0].loyaltyPoints} points.`
        : "");
  }

  // --- Products count ---
  if (has("how many product", "total product")) {
    return `You have ${products.length} product(s) in your catalog, ${products.filter(p => p.stock <= (p.lowStockLimit || 5)).length} of which are low on stock.`;
  }

  // --- Fallback / help ---
  return "I can help with: today's/weekly/monthly sales, profit analysis, low stock & reorder predictions, expiring products, top sellers, demand forecasts, and business tips. Try tapping one of the suggestion chips above, or ask me directly!";
}
