const axios = require("axios");

async function sendWhatsAppMessage(customerName, customerPhone, amount) {
  console.log("📩 Sending WhatsApp...");
  console.log("Customer:", customerName);
  console.log("Phone:", customerPhone);
  console.log("Amount:", amount);

  try {
    const url = `https://graph.facebook.com/v25.0/${process.env.PHONE_NUMBER_ID}/messages`;

    const response = await axios.post(
      url,
      {
        messaging_product: "whatsapp",
        to: customerPhone,
        type: "text",
        text: {
          body: `Hi ${customerName} 👋

Thank you for shopping with StorePilot.

🧾 Order Confirmed
💰 Amount: ₹${amount}

We appreciate your business! 😊`
        }
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          "Content-Type": "application/json"
        }
      }
    );

    console.log("✅ WhatsApp message sent successfully!");
    console.log(response.data);

    return response.data;

  } catch (err) {
  console.error("❌ WhatsApp API Error:");

  if (err.response) {
    console.error(err.response.data);
  } else {
    console.error(err.message);
  }

  throw err;
}
}

module.exports = sendWhatsAppMessage;