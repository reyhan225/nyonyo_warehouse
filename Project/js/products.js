import { db } from "./firebase.js";
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export function subscribeProducts(callback) {
  const q = query(collection(db, "products"), orderBy("name"));

  return onSnapshot(q, (snapshot) => {
    const products = snapshot.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));
    callback(products);
  });
}

export function addProduct(data) {
  return addDoc(collection(db, "products"), {
    ...data,
    createdAt: serverTimestamp()
  });
}

export function updateProduct(id, data) {
  return updateDoc(doc(db, "products", id), data);
}

export function deleteProduct(id) {
  return deleteDoc(doc(db, "products", id));
}