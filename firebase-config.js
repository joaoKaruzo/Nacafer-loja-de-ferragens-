/* ═══════════════════════════════════════════════════════════════
   NACAFER — firebase-config.js
   ─────────────────────────────────────────────────────────────
   Inicializa o Firebase usando a versão CDN (compat), que funciona
   direto em arquivos HTML simples sem precisar de Node.js, npm
   ou ferramentas de build.

   Inclua ESTE ARQUIVO em TODAS as páginas, sempre ANTES do
   script.js, junto com os SDKs do Firebase via CDN:

   <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
   <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
   <script src="firebase-config.js"></script>
   <script src="script.js"></script>
═══════════════════════════════════════════════════════════════ */

const firebaseConfig = {
  apiKey: "AIzaSyAEeZiGu8kBIUfBev97JG8qXMJzpqIEFRU",
  authDomain: "nacafer-dc81a.firebaseapp.com",
  projectId: "nacafer-dc81a",
  storageBucket: "nacafer-dc81a.firebasestorage.app",
  messagingSenderId: "939457500869",
  appId: "1:939457500869:web:155df45341867d7b5d82ac"
};

/* Inicializa o app Firebase (versão compat) */
firebase.initializeApp(firebaseConfig);

/* Referência global ao Firestore — usada pelo script.js e admin.html */
const db = firebase.firestore();

/* Nome da coleção onde os produtos ficam salvos */
const PRODUTOS_COLLECTION = 'produtos';
