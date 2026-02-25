import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
15import {
16  getAuth,
17  GoogleAuthProvider,
18} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
19import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
20
21// 👇 Ganti semua nilai di bawah ini dengan konfigurasi Firebase kamu
22const firebaseConfig = {
23  apiKey:            "YOUR_API_KEY",
24  authDomain:        "YOUR_PROJECT_ID.firebaseapp.com",
25  projectId:         "YOUR_PROJECT_ID",
26  storageBucket:     "YOUR_PROJECT_ID.appspot.com",
27  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
28  appId:             "YOUR_APP_ID",
29};
30
31const app = initializeApp(firebaseConfig);
32
33export const auth     = getAuth(app);
34export const provider = new GoogleAuthProvider();
35export const db       = getFirestore(app);
