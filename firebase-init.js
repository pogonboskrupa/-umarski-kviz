// SDK se učitava tek kad je Firebase podešen i ima mreže, da kviz bez interneta
// ne bi čekao na skripte s gstatic.com.
const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.13.2/firebase-";
let db = null;
let auth = null;
let firebaseLoading = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.onload = resolve;
    el.onerror = () => {
      el.remove();
      reject(new Error(`Skripta nije učitana: ${src}`));
    };
    document.head.appendChild(el);
  });
}

// Vraća true kad je baza spremna. Nakon neuspjeha se može pozvati ponovo.
function connectFirebase(modules = ["app", "firestore"]) {
  if (!FIREBASE_CONFIGURED || !navigator.onLine) return Promise.resolve(false);
  if (!firebaseLoading) {
    firebaseLoading = (async () => {
      for (const name of modules) await loadScript(`${FIREBASE_SDK}${name}-compat.js`);
      firebase.initializeApp(firebaseConfig);
      if (modules.includes("auth")) auth = firebase.auth();
      db = firebase.firestore();
      return true;
    })().catch((err) => {
      console.error("Firebase nije dostupan.", err);
      firebaseLoading = null;
      return false;
    });
  }
  return firebaseLoading;
}
