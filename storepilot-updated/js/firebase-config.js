const firebaseConfig = {
  apiKey: "AIzaSyBSjqRR-09H8Jx2pWTnuXYnMKqHJIlkkao",
  authDomain: "storepilot-6b64a.firebaseapp.com",
  projectId: "storepilot-6b64a",
  storageBucket: "storepilot-6b64a.firebasestorage.app",
  messagingSenderId: "974801637651",
  appId: "1:974801637651:web:6daa86a0b5c18668a60ae6"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();