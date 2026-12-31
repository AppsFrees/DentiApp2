import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  serverTimestamp,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCoOHAoZCDRm3Bqwh2LPEaoId_z7xwD9b4",
  authDomain: "dentiapp-aa568.firebaseapp.com",
  projectId: "dentiapp-aa568",
  storageBucket: "dentiapp-aa568.firebasestorage.app",
  messagingSenderId: "757768073109",
  appId: "1:757768073109:web:f87730659f4f35bca3909c",
  measurementId: "G-TVTG18QJQJ"
};

const TRIAL_DAYS = 14;
const CACHE_KEY = "denti_auth_sub_cache_v1";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let currentProfile = null;
let activeMode = "login";

function errText(err) {
  const c = err?.code || "";
  if (c === "auth/invalid-credential" || c === "auth/wrong-password" || c === "auth/user-not-found")
    return "Correo o contraseña incorrectos.";
  if (c === "auth/email-already-in-use") return "Ese correo ya está registrado.";
  if (c === "auth/weak-password") return "La contraseña debe tener al menos 6 caracteres.";
  if (c === "auth/invalid-email") return "Ingresa un correo electrónico válido.";
  if (c === "auth/too-many-requests") return "Demasiados intentos. Espera unos minutos.";
  if (c === "permission-denied") return "Permiso denegado. Verifica las reglas de Firestore.";
  return err?.message || "No se pudo completar la operación.";
}

function toMs(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  const d = new Date(ts).getTime();
  return Number.isFinite(d) ? d : 0;
}

function formatDate(ms) {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" });
}

function saveCache(uid, profile) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      uid,
      email: profile.email || "",
      name: profile.name || "",
      role: profile.role || "user",
      status: profile.status || "trial",
      plan: profile.plan || "trial",
      expiresAtMs: toMs(profile.expiresAt),
      savedAt: Date.now()
    }));
  } catch {}
}

function loadCache(uid) {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    return raw && raw.uid === uid ? raw : null;
  } catch { return null; }
}

function injectStyles() {
  if (document.getElementById("denti-auth-styles")) return;
  const s = document.createElement("style");
  s.id = "denti-auth-styles";
  s.textContent = `
    #denti-auth-overlay{position:fixed;inset:0;z-index:200000;background:linear-gradient(155deg,#0f2933 0%,#124e66 55%,#0d9488 100%);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif}
    #denti-auth-overlay.hidden{display:none!important}
    .da-card{width:100%;max-width:400px;background:#fff;border-radius:22px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.35);color:#1e293b}
    .da-logo{display:flex;align-items:center;gap:10px;margin-bottom:14px}
    .da-badge{width:42px;height:42px;border-radius:12px;background:linear-gradient(135deg,#0d9488,#0284c7);color:#fff;display:grid;place-items:center;font-weight:900;font-size:18px}
    .da-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#f1f5f9;padding:4px;border-radius:12px;margin-bottom:14px}
    .da-tab{border:0;background:transparent;padding:9px;border-radius:9px;font-size:12px;font-weight:700;color:#64748b;cursor:pointer;min-height:36px}
    .da-tab.active{background:#fff;color:#0f172a;box-shadow:0 1px 4px rgba(0,0,0,.08)}
    .da-field{margin-bottom:10px}
    .da-field label{display:block;font-size:11px;font-weight:700;color:#475569;margin-bottom:4px}
    .da-field input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:11px;padding:10px 12px;font-size:14px;outline:none}
    .da-field input:focus{border-color:#0d9488;box-shadow:0 0 0 3px rgba(13,148,136,.15)}
    .da-btn{width:100%;border:0;border-radius:12px;padding:12px;font-size:14px;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#0d9488,#0284c7);color:#fff;margin-top:6px}
    .da-btn:disabled{opacity:.6;cursor:wait}
    .da-link{display:block;text-align:center;margin-top:10px;font-size:12px;color:#0284c7;font-weight:600;background:none;border:0;width:100%;cursor:pointer}
    .da-msg{font-size:12px;padding:8px 10px;border-radius:10px;margin-top:8px;display:none}
    .da-msg.err{display:block;background:#fee2e2;color:#991b1b}
    .da-msg.ok{display:block;background:#dcfce7;color:#166534}
    #denti-sub-bar{position:fixed;top:8px;right:8px;z-index:9995;display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.94);border:1px solid #e2e8f0;border-radius:999px;padding:4px 8px;box-shadow:0 4px 14px rgba(15,23,42,.12);font:600 11px system-ui,sans-serif;color:#334155;backdrop-filter:blur(8px)}
    #denti-sub-bar.hidden{display:none!important}
    #denti-sub-bar button{border:0;border-radius:999px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;min-height:26px}
    #denti-admin-modal{position:fixed;inset:0;z-index:200001;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:12px}
    #denti-admin-modal.hidden{display:none!important}
    .da-admin-card{width:100%;max-width:680px;max-height:86vh;overflow:auto;background:#fff;border-radius:18px;padding:18px;font-family:system-ui,sans-serif}
    .da-user-row{border:1px solid #e2e8f0;border-radius:12px;padding:10px;margin-bottom:8px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;font-size:12px}
    .da-mini-btn{border:0;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;min-height:30px}
    @media print{#denti-auth-overlay,#denti-sub-bar,#denti-admin-modal{display:none!important}}
  `;
  document.head.appendChild(s);
}

function ensureUI() {
  injectStyles();
  if (!document.getElementById("denti-auth-overlay")) {
    const ov = document.createElement("div");
    ov.id = "denti-auth-overlay";
    ov.className = "hidden";
    ov.innerHTML = `<div class="da-card" id="denti-auth-card"></div>`;
    document.body.appendChild(ov);
  }
  if (!document.getElementById("denti-sub-bar")) {
    const bar = document.createElement("div");
    bar.id = "denti-sub-bar";
    bar.className = "hidden";
    document.body.appendChild(bar);
  }
  if (!document.getElementById("denti-admin-modal")) {
    const am = document.createElement("div");
    am.id = "denti-admin-modal";
    am.className = "hidden";
    am.innerHTML = `<div class="da-admin-card" id="denti-admin-card"></div>`;
    document.body.appendChild(am);
  }
}

function showAuthForm(mode = "login", notice = "") {
  activeMode = mode;
  ensureUI();
  const ov = document.getElementById("denti-auth-overlay");
  const card = document.getElementById("denti-auth-card");
  ov.classList.remove("hidden");
  document.getElementById("denti-sub-bar")?.classList.add("hidden");

  const isReg = mode === "register";
  const isReset = mode === "reset";

  card.innerHTML = `
    <div class="da-logo">
      <div class="da-badge">D</div>
      <div>
        <div style="font-weight:800;font-size:17px;color:#0f172a">DentiApp2</div>
        <div style="font-size:11px;color:#64748b">Acceso con cuenta y suscripción</div>
      </div>
    </div>
    ${isReset ? "" : `
    <div class="da-tabs">
      <button type="button" class="da-tab ${mode === "login" ? "active" : ""}" id="daTabLogin">Iniciar sesión</button>
      <button type="button" class="da-tab ${mode === "register" ? "active" : ""}" id="daTabReg">Crear cuenta</button>
    </div>`}
    <form id="daForm">
      ${isReg ? `<div class="da-field"><label>Nombre o Clínica</label><input id="daName" type="text" placeholder="Ej: Clínica Sonrisa" required></div>` : ""}
      <div class="da-field"><label>Correo electrónico</label><input id="daEmail" type="email" placeholder="doctor@clinica.com" required autocomplete="email"></div>
      ${isReset ? "" : `<div class="da-field"><label>Contraseña</label><input id="daPass" type="password" placeholder="Mínimo 6 caracteres" required autocomplete="${isReg ? "new-password" : "current-password"}"></div>`}
      <button type="submit" class="da-btn" id="daSubmit">${isReset ? "Enviar enlace de recuperación" : isReg ? `Crear cuenta (${TRIAL_DAYS} días gratis)` : "Entrar"}</button>
      <div class="da-msg ${notice ? "ok" : ""}" id="daMsg">${notice}</div>
    </form>
    ${isReset
      ? `<button type="button" class="da-link" id="daBackLogin">Volver a iniciar sesión</button>`
      : `<button type="button" class="da-link" id="daForgot">¿Olvidaste tu contraseña?</button>`}
  `;

  card.querySelector("#daTabLogin")?.addEventListener("click", () => showAuthForm("login"));
  card.querySelector("#daTabReg")?.addEventListener("click", () => showAuthForm("register"));
  card.querySelector("#daForgot")?.addEventListener("click", () => showAuthForm("reset"));
  card.querySelector("#daBackLogin")?.addEventListener("click", () => showAuthForm("login"));
  card.querySelector("#daForm")?.addEventListener("submit", handleAuthSubmit);
}

async function handleAuthSubmit(e) {
  e.preventDefault();
  const msg = document.getElementById("daMsg");
  const btn = document.getElementById("daSubmit");
  const email = document.getElementById("daEmail")?.value.trim() || "";
  const pass = document.getElementById("daPass")?.value || "";
  const name = document.getElementById("daName")?.value.trim() || "";
  msg.className = "da-msg";
  btn.disabled = true;

  try {
    if (activeMode === "reset") {
      await sendPasswordResetEmail(auth, email);
      msg.className = "da-msg ok";
      msg.textContent = "Listo, revisa tu correo para restablecer la contraseña.";
    } else if (activeMode === "register") {
      const cred = await createUserWithEmailAndPassword(auth, email, pass);
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + TRIAL_DAYS * 86400000));
      await setDoc(doc(db, "users", cred.user.uid), {
        email: cred.user.email,
        name: name || cred.user.email.split("@")[0],
        role: "user",
        plan: "trial",
        status: "trial",
        createdAt: serverTimestamp(),
        expiresAt
      });
    } else {
      await signInWithEmailAndPassword(auth, email, pass);
    }
  } catch (err) {
    msg.className = "da-msg err";
    msg.textContent = errText(err);
  } finally {
    btn.disabled = false;
  }
}

function showExpiredScreen(profile) {
  ensureUI();
  const ov = document.getElementById("denti-auth-overlay");
  const card = document.getElementById("denti-auth-card");
  ov.classList.remove("hidden");
  document.getElementById("denti-sub-bar")?.classList.add("hidden");

  const expText = formatDate(toMs(profile?.expiresAt));
  card.innerHTML = `
    <div class="da-logo">
      <div class="da-badge" style="background:linear-gradient(135deg,#e11d48,#f59e0b)">!</div>
      <div>
        <div style="font-weight:800;font-size:17px;color:#0f172a">Suscripción vencida</div>
        <div style="font-size:11px;color:#64748b">${profile?.email || ""}</div>
      </div>
    </div>
    <p style="font-size:13px;color:#475569;line-height:1.45;margin:0 0 12px">
      Tu acceso venció el <strong>${expText}</strong>. Tus pacientes, odontogramas y presupuestos siguen intactos y se desbloquearán apenas renueves tu plan.
    </p>
    <button type="button" class="da-btn" id="daRetrySub">Ya pagué, verificar acceso</button>
    <button type="button" class="da-link" id="daLogoutExp" style="color:#e11d48">Cerrar sesión</button>
  `;
  card.querySelector("#daRetrySub")?.addEventListener("click", () => currentUser && evaluateAccess(currentUser));
  card.querySelector("#daLogoutExp")?.addEventListener("click", () => signOut(auth));
}

function showSubBar(profile) {
  ensureUI();
  const bar = document.getElementById("denti-sub-bar");
  bar.classList.remove("hidden");
  const expMs = toMs(profile?.expiresAt);
  const daysLeft = expMs ? Math.max(0, Math.ceil((expMs - Date.now()) / 86400000)) : null;
  const isAdmin = profile?.role === "admin";
  const label = isAdmin
    ? "Admin"
    : profile?.status === "trial"
      ? `Prueba: ${daysLeft ?? 0}d`
      : `Activo${daysLeft !== null ? ` · ${daysLeft}d` : ""}`;

  bar.innerHTML = `
    <span>${label}</span>
    ${isAdmin ? `<button type="button" id="daOpenAdmin" style="background:#0f766e;color:#fff">Cuentas</button>` : ""}
    <button type="button" id="daLogoutTop" style="background:#f1f5f9;color:#334155">Salir</button>
  `;
  bar.querySelector("#daOpenAdmin")?.addEventListener("click", openAdminPanel);
  bar.querySelector("#daLogoutTop")?.addEventListener("click", () => signOut(auth));
}

async function openAdminPanel() {
  ensureUI();
  const modal = document.getElementById("denti-admin-modal");
  const card = document.getElementById("denti-admin-card");
  modal.classList.remove("hidden");
  card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><strong>Panel de Suscripciones (Admin)</strong><button type="button" class="da-mini-btn" id="daCloseAdmin" style="background:#e2e8f0">Cerrar</button></div><div id="daUsersList">Cargando usuarios...</div>`;
  card.querySelector("#daCloseAdmin")?.addEventListener("click", () => modal.classList.add("hidden"));

  try {
    const snap = await getDocs(collection(db, "users"));
    const listEl = card.querySelector("#daUsersList");
    const rows = [];
    snap.forEach(d => rows.push({ id: d.id, ...d.data() }));
    if (!rows.length) { listEl.textContent = "Sin usuarios registrados aún."; return; }
    listEl.innerHTML = rows.map(u => {
      const expMs = toMs(u.expiresAt);
      const isExp = u.role !== "admin" && (u.status === "expired" || (expMs && expMs < Date.now()));
      return `
        <div class="da-user-row">
          <div>
            <strong>${u.name || "Sin nombre"}</strong> <span style="color:#64748b">(${u.email || u.id})</span><br>
            <span style="color:${isExp ? "#dc2626" : "#059669"};font-weight:700">${u.role === "admin" ? "ADMIN" : isExp ? "VENCIDO" : (u.status || "").toUpperCase()}</span>
            · Vence: ${formatDate(expMs)}
          </div>
          ${u.role === "admin" ? "" : `
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            <button type="button" class="da-mini-btn" data-uid="${u.id}" data-days="30" style="background:#059669;color:#fff">+30d</button>
            <button type="button" class="da-mini-btn" data-uid="${u.id}" data-days="90" style="background:#0284c7;color:#fff">+90d</button>
            <button type="button" class="da-mini-btn" data-uid="${u.id}" data-days="365" style="background:#7c3aed;color:#fff">+1 año</button>
            <button type="button" class="da-mini-btn" data-uid="${u.id}" data-suspend="1" style="background:#e11d48;color:#fff">Bloquear</button>
          </div>`}
        </div>`;
    }).join("");

    listEl.querySelectorAll("button[data-uid]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const uid = btn.dataset.uid;
        try {
          if (btn.dataset.suspend) {
            await updateDoc(doc(db, "users", uid), { status: "expired" });
          } else {
            const days = Number(btn.dataset.days) || 30;
            const user = rows.find(r => r.id === uid);
            const baseMs = Math.max(Date.now(), toMs(user?.expiresAt));
            const newExp = Timestamp.fromDate(new Date(baseMs + days * 86400000));
            await updateDoc(doc(db, "users", uid), { status: "active", plan: days >= 365 ? "anual" : "mensual", expiresAt: newExp });
          }
          openAdminPanel();
        } catch (err) {
          alert(errText(err));
        }
      });
    });
  } catch (err) {
    card.querySelector("#daUsersList").textContent = errText(err);
  }
}

async function evaluateAccess(user) {
  let profile = null;
  try {
    const ref = doc(db, "users", user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const expiresAt = Timestamp.fromDate(new Date(Date.now() + TRIAL_DAYS * 86400000));
      profile = {
        email: user.email,
        name: user.email.split("@")[0],
        role: "user",
        plan: "trial",
        status: "trial",
        createdAt: serverTimestamp(),
        expiresAt
      };
      await setDoc(ref, profile);
    } else {
      profile = snap.data();
    }
    saveCache(user.uid, profile);
  } catch (err) {
    const cached = loadCache(user.uid);
    if (cached) profile = { ...cached, expiresAt: new Date(cached.expiresAtMs) };
    else {
      showAuthForm("login");
      const msg = document.getElementById("daMsg");
      if (msg) { msg.className = "da-msg err"; msg.textContent = errText(err); }
      return;
    }
  }

  currentProfile = profile;
  const expMs = toMs(profile.expiresAt);
  const valid = profile.role === "admin" || ((profile.status === "active" || profile.status === "trial") && (!expMs || expMs > Date.now()));
  if (valid) {
    document.getElementById("denti-auth-overlay")?.classList.add("hidden");
    showSubBar(profile);
  } else {
    showExpiredScreen(profile);
  }
}

ensureUI();
onAuthStateChanged(auth, user => {
  currentUser = user;
  if (!user) {
    currentProfile = null;
    showAuthForm("login");
  } else {
    evaluateAccess(user);
  }
});
