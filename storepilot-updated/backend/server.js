const express = require("express");
const cors = require("cors");
require("dotenv").config();

const sendWhatsApp = require("./whatsapp");

const app = express();

app.use(cors());
app.use(express.json());

// Test Route
app.get("/", (req, res) => {
  console.log("🔥 TEST ROUTE HIT");
  res.send("StorePilot Backend Working");
});

// WhatsApp Send Route
app.post("/send-whatsapp", async (req, res) => {
  console.log("📩 Request received:", req.body);
  const { name, phone, total } = req.body;

  try {
    await sendWhatsApp(name, phone, total);

    res.json({
      success: true,
      message: "WhatsApp message sent successfully"
    });

  } catch (err) {

    res.status(500).json({
      success: false,
      error: err.message
    });

  }
});

// AI Assistant Route (optional OpenAI integration — falls back to local analysis on the frontend if this fails or no key is set)
app.post("/ai-ask", async (req, res) => {
  const { question, context } = req.body;
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    // No key configured — tell the frontend to use its built-in local analysis
    return res.json({ fallback: true, reason: "no_api_key" });
  }

  try {
    const axios = require("axios");
    const systemPrompt =
      "You are StorePilot's business assistant for a small Indian retail shop. " +
      "Answer briefly and practically using ONLY the business data JSON provided. " +
      "Use ₹ for amounts. If the data doesn't cover the question, say so honestly.";

    const response = await axios.post(
      "https://api.openai.com/v1/chat/completions",
      {
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Business data: ${JSON.stringify(context)}\n\nQuestion: ${question}` }
        ],
        max_tokens: 300
      },
      { headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" } }
    );

    const reply = response.data.choices[0].message.content.trim();
    res.json({ fallback: false, reply });
  } catch (err) {
    console.error("❌ AI Assistant API error:", err.message);
    res.json({ fallback: true, reason: "api_error" });
  }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});