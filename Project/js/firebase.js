// js/firebase.js

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCk_9zFTS5CRgmIcuswG_gvpLVWx2PcF58",
  authDomain: "stok-gudang-divisi-pp.firebaseapp.com",
  projectId: "stok-gudang-divisi-pp",
  storageBucket: "stok-gudang-divisi-pp.firebasestorage.app",
  messagingSenderId: "838303987838",
  appId: "1:838303987838:web:e16829f449925469ae002f"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const provider = new GoogleAuthProvider();