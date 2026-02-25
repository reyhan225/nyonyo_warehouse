import { auth, provider } from "./firebase.js";
import { signInWithPopup, signOut, onAuthStateChanged } 
from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export function initAuth(onUserChange) {
  onAuthStateChanged(auth, (user) => {
    onUserChange(user);
  });
}

export function login() {
  return signInWithPopup(auth, provider);
}

export function logout() {
  return signOut(auth);
}