let mode = "login"; // or "signup"

const form = document.getElementById("authForm");
const errorBox = document.getElementById("authError");
const switchBtn = document.getElementById("switchBtn");
const switchText = document.getElementById("switchText");
const nameField = document.getElementById("nameField");
const submitBtn = document.getElementById("submitBtn");

switchBtn.addEventListener("click", () => {
  mode = mode === "login" ? "signup" : "login";
  const isSignup = mode === "signup";
  nameField.style.display = isSignup ? "block" : "none";
  submitBtn.textContent = isSignup ? "Create account" : "Sign in";
  switchText.textContent = isSignup ? "Already have an account?" : "New to StorePilot?";
  switchBtn.textContent = isSignup ? "Sign in instead" : "Create an account";
  errorBox.style.display = "none";
});

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.style.display = "block";
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("emailInput").value.trim();
  const password = document.getElementById("passInput").value;
  const shopName = document.getElementById("nameInput").value.trim();

  submitBtn.disabled = true;
  submitBtn.textContent = "Please wait...";

  try {
    if (mode === "signup") {
      const cred = await auth.createUserWithEmailAndPassword(email, password);
      await db.collection("shops").doc(cred.user.uid).set({
        shopName: shopName || "My Store",
        email,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } else {
      await auth.signInWithEmailAndPassword(email, password);
    }
    window.location.href = "app.html";
  } catch (err) {
    showError(friendlyError(err.code) || err.message);
    submitBtn.disabled = false;
    submitBtn.textContent = mode === "signup" ? "Create account" : "Sign in";
  }
});

function friendlyError(code) {
  const map = {
    "auth/email-already-in-use": "That email is already registered — try signing in instead.",
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/user-not-found": "No account found with that email.",
    "auth/wrong-password": "Incorrect password. Try again.",
    "auth/invalid-credential": "Email or password is incorrect."
  };
  return map[code];
}

// If already logged in, skip straight to app
auth.onAuthStateChanged((user) => {
  if (user && window.location.pathname.includes("login.html")) {
    window.location.href = "app.html";
  }
});
