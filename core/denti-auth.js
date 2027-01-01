import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut, EmailAuthProvider, reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc, deleteDoc,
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
const CACHE_KEY = "denti_auth_sub_cache_v1"; const SYNC_COOLDOWN_MS = 10000; const ADMIN_UNLOCK_MS = 5 * 60 * 1000; let adminUnlockedUntil = 0; let lastSyncAt = 0;

let paymentConfig = {
  yapeNumber: "",
  plinNumber: "",
  holderName: "",
  whatsappNumber: "",
  mercadoPagoMonthlyUrl: "",
  mercadoPagoAnnualUrl: "",
  monthlyPrice: "S/ 49 / mes",
  annualPrice: "S/ 490 / año"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let currentProfile = null; window.DentiCloud = null;
let activeMode = "login";

function esc(val) {
  return String(val ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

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

async function loadPaymentConfig() {
  try {
    const snap = await getDoc(doc(db, "config", "payments"));
    if (snap.exists()) {
      const data = snap.data() || {};
      paymentConfig = {
        ...paymentConfig,
        yapeNumber: typeof data.yapeNumber === "string" ? data.yapeNumber : paymentConfig.yapeNumber,
        plinNumber: typeof data.plinNumber === "string" ? data.plinNumber : paymentConfig.plinNumber,
        holderName: typeof data.holderName === "string" ? data.holderName : paymentConfig.holderName,
        whatsappNumber: typeof data.whatsappNumber === "string" ? data.whatsappNumber : paymentConfig.whatsappNumber,
        mercadoPagoMonthlyUrl: typeof data.mercadoPagoMonthlyUrl === "string" && data.mercadoPagoMonthlyUrl.trim() ? data.mercadoPagoMonthlyUrl.trim() : (typeof data.mercadoPagoUrl === "string" && data.mercadoPagoUrl.trim() ? data.mercadoPagoUrl.trim() : paymentConfig.mercadoPagoMonthlyUrl),
        mercadoPagoAnnualUrl: typeof data.mercadoPagoAnnualUrl === "string" ? data.mercadoPagoAnnualUrl.trim() : paymentConfig.mercadoPagoAnnualUrl,
        monthlyPrice: typeof data.monthlyPrice === "string" && data.monthlyPrice.trim() ? data.monthlyPrice : paymentConfig.monthlyPrice,
        annualPrice: typeof data.annualPrice === "string" && data.annualPrice.trim() ? data.annualPrice : paymentConfig.annualPrice
      };
    }
  } catch {}
  return paymentConfig;
}

function injectStyles() {
  if (document.getElementById("denti-auth-styles")) return;
  const s = document.createElement("style");
  s.id = "denti-auth-styles";
  s.textContent = `
    #denti-auth-overlay{position:fixed;inset:0;z-index:200000;background:linear-gradient(155deg,#0f2933 0%,#124e66 55%,#0d9488 100%);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif}
    #denti-auth-overlay.hidden{display:none!important}
    .da-card{width:100%;max-width:440px;max-height:92vh;overflow:auto;background:#fff;border-radius:22px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.35);color:#1e293b}
    .da-logo{display:flex;align-items:center;gap:10px;margin-bottom:14px}
    .da-badge{width:42px;height:42px;border-radius:12px;background:linear-gradient(135deg,#0d9488,#0284c7);color:#fff;display:grid;place-items:center;font-weight:900;font-size:18px;flex-shrink:0}
    .da-tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#f1f5f9;padding:4px;border-radius:12px;margin-bottom:14px}
    .da-tab{border:0;background:transparent;padding:9px;border-radius:9px;font-size:12px;font-weight:700;color:#64748b;cursor:pointer;min-height:36px}
    .da-tab.active{background:#fff;color:#0f172a;box-shadow:0 1px 4px rgba(0,0,0,.08)}
    .da-field{margin-bottom:10px}
    .da-field label{display:block;font-size:11px;font-weight:700;color:#475569;margin-bottom:4px}
    .da-field input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:11px;padding:10px 12px;font-size:14px;outline:none}
    .da-field input:focus{border-color:#0d9488;box-shadow:0 0 0 3px rgba(13,148,136,.15)}
    .da-btn{width:100%;border:0;border-radius:12px;padding:12px;font-size:14px;font-weight:800;cursor:pointer;background:linear-gradient(135deg,#0d9488,#0284c7);color:#fff;margin-top:6px}
    .da-btn:disabled{opacity:.6;cursor:not-allowed}
    .da-link{display:block;text-align:center;margin-top:10px;font-size:12px;color:#0284c7;font-weight:600;background:none;border:0;width:100%;cursor:pointer}
    .da-msg{font-size:12px;padding:8px 10px;border-radius:10px;margin-top:8px;display:none}
    .da-msg.err{display:block;background:#fee2e2;color:#991b1b}
    .da-msg.ok{display:block;background:#dcfce7;color:#166534}
    .da-plan-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}
    .da-plan-opt{border:2px solid #e2e8f0;border-radius:12px;padding:9px 10px;background:#f8fafc;cursor:pointer;text-align:left;transition:.15s}
    .da-plan-opt.active{border-color:#0d9488;background:#f0fdfa}
    .da-plan-opt strong{display:block;font-size:12px;color:#0f172a}
    .da-plan-opt span{font-size:12px;font-weight:700;color:#0f766e}
    .da-holder{font-size:11px;color:#475569;background:#f1f5f9;border-radius:9px;padding:6px 10px;margin-bottom:10px;text-align:center}
    .da-pay-list{display:flex;flex-direction:column;gap:8px;margin-bottom:10px}
    .da-pay-card{border:1px solid #e2e8f0;border-radius:12px;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;background:#fff}
    .da-pay-card.yape{border-left:4px solid #7c3aed;background:#faf5ff}
    .da-pay-card.plin{border-left:4px solid #0d9488;background:#f0fdfa}
    .da-pay-card.mp{border-left:4px solid #0284c7;background:#f0f9ff;flex-direction:column;align-items:stretch}
    .da-pay-card.wa{border-left:4px solid #16a34a;background:#f0fdf4;flex-direction:column;align-items:stretch}
    .da-pay-title{font-size:12px;font-weight:800}
    .da-pay-sub{font-size:12px;color:#334155;margin-top:2px;word-break:break-word}
    .da-pay-note{font-size:11px;color:#64748b;margin-top:2px}
    .da-copy-btn{border:0;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;color:#fff;white-space:nowrap;flex-shrink:0}
    .da-pay-action{width:100%;border:0;border-radius:10px;padding:9px 12px;font-size:12px;font-weight:800;cursor:pointer;color:#fff;text-align:center;text-decoration:none;box-sizing:border-box;display:block}
    .da-pay-action:disabled{opacity:.55;cursor:not-allowed}
    #denti-sub-bar{position:fixed;top:8px;right:8px;z-index:9995;display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.94);border:1px solid #e2e8f0;border-radius:999px;padding:4px 8px;box-shadow:0 4px 14px rgba(15,23,42,.12);font:600 11px system-ui,sans-serif;color:#334155;backdrop-filter:blur(8px)}
    #denti-sub-bar.hidden{display:none!important}
    #denti-sub-bar button{border:0;border-radius:999px;padding:4px 9px;font-size:11px;font-weight:700;cursor:pointer;min-height:26px}
    #denti-admin-modal,#denti-renewal-modal{position:fixed;inset:0;z-index:200001;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;padding:12px}
    #denti-admin-modal.hidden,#denti-renewal-modal.hidden{display:none!important}
    .da-admin-card{width:100%;max-width:680px;max-height:86vh;overflow:auto;background:#fff;border-radius:18px;padding:18px;font-family:system-ui,sans-serif;color:#1e293b}
    .da-user-row{border:1px solid #e2e8f0;border-radius:12px;padding:10px;margin-bottom:8px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:center;font-size:12px}
    .da-mini-btn{border:0;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:700;cursor:pointer;min-height:30px}
    .da-pay-config{border:1px solid #cbd5e1;border-radius:12px;padding:10px 12px;margin-bottom:14px;background:#f8fafc}
    .da-pay-config summary{font-size:13px;font-weight:800;color:#0f172a;cursor:pointer;user-select:none}
    .da-cfg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:10px}
    .da-cfg-grid label{display:block;font-size:11px;font-weight:700;color:#475569;margin-bottom:3px}
    .da-cfg-grid input{width:100%;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:9px;padding:8px 10px;font-size:12px}
    @media print{#denti-auth-overlay,#denti-sub-bar,#denti-admin-modal,#denti-renewal-modal{display:none!important}}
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
  if (!document.getElementById("denti-renewal-modal")) {
    const rm = document.createElement("div");
    rm.id = "denti-renewal-modal";
    rm.className = "hidden";
    rm.innerHTML = `<div class="da-card" id="denti-renewal-card"></div>`;
    document.body.appendChild(rm);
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

function renderSubscriptionCard(card, profile, { asModal = false, onClose = null } = {}) {
  let selectedPlan = "Mensual";
  const expText = formatDate(toMs(profile?.expiresAt));
  const email = profile?.email || currentUser?.email || "";
  const yape = (paymentConfig.yapeNumber || "").trim();
  const plin = (paymentConfig.plinNumber || "").trim();
  const holder = (paymentConfig.holderName || "").trim();
  const waDigits = (paymentConfig.whatsappNumber || "").replace(/\D+/g, "");

  card.innerHTML = `
    <div class="da-logo">
      <div class="da-badge" style="background:${asModal ? "linear-gradient(135deg,#0d9488,#0284c7)" : "linear-gradient(135deg,#e11d48,#f59e0b)"}">${asModal ? "D" : "!"}</div>
      <div>
        <div style="font-weight:800;font-size:17px;color:#0f172a">${asModal ? "Tu plan y renovación" : "Suscripción vencida"}</div>
        <div style="font-size:11px;color:#64748b">${esc(email)}</div>
      </div>
    </div>
    <p style="font-size:12.5px;color:#475569;line-height:1.45;margin:0 0 10px">
      ${asModal
        ? `Tu acceso está vigente hasta el <strong>${esc(expText)}</strong>. Elige un plan y método de pago para renovar o extender tu suscripción.`
        : `Tu acceso venció el <strong>${esc(expText)}</strong>. Tus pacientes, odontogramas y presupuestos siguen intactos y se desbloquearán apenas renueves tu plan.`}
    </p>
    <div class="da-plan-grid">
      <button type="button" class="da-plan-opt active" data-plan="Mensual">
        <strong>Plan Mensual</strong>
        <span>${esc(paymentConfig.monthlyPrice)}</span>
      </button>
      <button type="button" class="da-plan-opt" data-plan="Anual">
        <strong>Plan Anual</strong>
        <span>${esc(paymentConfig.annualPrice)}</span>
      </button>
    </div>
    ${holder ? `<div class="da-holder">Titular: <strong>${esc(holder)}</strong></div>` : ""}
    <div class="da-pay-list">
      <div class="da-pay-card yape">
        <div>
          <div class="da-pay-title" style="color:#6d28d9">Yape</div>
          <div class="da-pay-sub">${yape ? `<strong>${esc(yape)}</strong>` : "<em>Pide el número por WhatsApp</em>"}</div>
        </div>
        ${yape ? `<button type="button" class="da-copy-btn" data-copy="${esc(yape)}" style="background:#7c3aed">Copiar</button>` : ""}
      </div>
      <div class="da-pay-card plin">
        <div>
          <div class="da-pay-title" style="color:#0f766e">Plin</div>
          <div class="da-pay-sub">${plin ? `<strong>${esc(plin)}</strong>` : "<em>Pide el número por WhatsApp</em>"}</div>
        </div>
        ${plin ? `<button type="button" class="da-copy-btn" data-copy="${esc(plin)}" style="background:#0d9488">Copiar</button>` : ""}
      </div>
      <div class="da-pay-card mp">
        <div class="da-pay-title" style="color:#0369a1">Mercado Pago</div>
        <div id="daMpSlot"></div>
      </div>
      <div class="da-pay-card wa">
        <div class="da-pay-title" style="color:#15803d">WhatsApp</div>
        <button type="button" class="da-pay-action" data-wa-send="1" style="background:#16a34a;margin-top:6px">Enviar comprobante por WhatsApp</button>
      </div>
    </div>
    <button type="button" class="da-btn" data-retry-sub="1">Ya pagué, verificar acceso</button>
    ${asModal
      ? `<button type="button" class="da-link" data-close-modal="1" style="color:#475569">Cerrar</button>`
      : `<button type="button" class="da-link" data-logout-exp="1" style="color:#e11d48">Cerrar sesión</button>`}
  `;

  const updateMpButton = () => {
    const mpSlot = card.querySelector("#daMpSlot");
    if (!mpSlot) return;
    const isAnnual = selectedPlan === "Anual";
    const mpUrl = ((isAnnual ? paymentConfig.mercadoPagoAnnualUrl : paymentConfig.mercadoPagoMonthlyUrl) || "").trim();
    const label = isAnnual ? "Pagar Anual con Mercado Pago" : "Pagar Mensual con Mercado Pago";
    if (mpUrl) {
      mpSlot.innerHTML = `<a class="da-pay-action" href="${esc(mpUrl)}" target="_blank" rel="noopener noreferrer" style="background:#0284c7;margin-top:6px">${label}</a>`;
    } else {
      mpSlot.innerHTML = `<button type="button" class="da-pay-action" disabled style="background:#64748b;margin-top:6px">${label}</button><div class="da-pay-note">Enlace disponible al pedirlo por WhatsApp</div>`;
    }
  };
  updateMpButton();

  card.querySelectorAll(".da-plan-opt").forEach(btn => {
    btn.addEventListener("click", () => {
      selectedPlan = btn.dataset.plan || "Mensual";
      card.querySelectorAll(".da-plan-opt").forEach(b => b.classList.toggle("active", b === btn));
      updateMpButton();
    });
  });

  card.querySelectorAll(".da-copy-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const val = btn.dataset.copy || "";
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        const prev = btn.textContent;
        btn.textContent = "Copiado";
        setTimeout(() => { btn.textContent = prev; }, 1400);
      } catch {
        prompt("Copia este número:", val);
      }
    });
  });

  card.querySelector("[data-wa-send]")?.addEventListener("click", () => {
    if (!waDigits) {
      alert("Aún no hay un número de WhatsApp configurado. El administrador debe agregarlo en Cuentas → Datos de cobro.");
      return;
    }
    const price = selectedPlan === "Anual" ? paymentConfig.annualPrice : paymentConfig.monthlyPrice;
    const msg = `Hola, quiero renovar mi suscripción de DentiApp2.\nCorreo: ${email}\nPlan: ${selectedPlan} (${price})\nAdjunto mi comprobante de pago.`;
    window.open(`https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  });

  card.querySelector("[data-retry-sub]")?.addEventListener("click", async () => {
    if (currentUser) await evaluateAccess(currentUser);
    if (asModal && onClose) onClose();
  });

  card.querySelector("[data-close-modal]")?.addEventListener("click", () => {
    if (onClose) onClose();
  });

  card.querySelector("[data-logout-exp]")?.addEventListener("click", () => signOut(auth));
}

function showExpiredScreen(profile) {
  ensureUI();
  const ov = document.getElementById("denti-auth-overlay");
  const card = document.getElementById("denti-auth-card");
  ov.classList.remove("hidden");
  document.getElementById("denti-sub-bar")?.classList.add("hidden");
  renderSubscriptionCard(card, profile, { asModal: false });
}

async function openRenewalModal() {
  ensureUI();
  await loadPaymentConfig();
  const modal = document.getElementById("denti-renewal-modal");
  const card = document.getElementById("denti-renewal-card");
  modal.classList.remove("hidden");
  renderSubscriptionCard(card, currentProfile || { email: currentUser?.email || "" }, {
    asModal: true,
    onClose: () => modal.classList.add("hidden")
  });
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
    ${!isAdmin ? `<button type="button" id="daOpenPlan" style="background:#0284c7;color:#fff">Plan</button>` : ""}
    ${isAdmin ? `<button type="button" id="daOpenAdmin" style="background:#0f766e;color:#fff">Cuentas</button>` : ""}
    <button type="button" id="daSyncNow" title="Sincronizar con la nube" style="background:#e0f2fe;color:#0369a1;padding:2px 7px">↻</button><button type="button" id="daLogoutTop" style="background:#f1f5f9;color:#334155">Salir</button>
  `;
  bar.querySelector("#daOpenPlan")?.addEventListener("click", openRenewalModal);
  bar.querySelector("#daOpenAdmin")?.addEventListener("click", openAdminPanel);
  bar.querySelector("#daSyncNow")?.addEventListener("click", () => window.DentiCloud?.syncNow()); bar.querySelector("#daLogoutTop")?.addEventListener("click", () => signOut(auth));
}

async function openAdminPanel() {
  ensureUI();
  const modal = document.getElementById("denti-admin-modal");
  const card = document.getElementById("denti-admin-card");
  modal.classList.remove("hidden"); if (Date.now() > adminUnlockedUntil) { card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><strong>Confirmar contraseña de Administrador</strong><button type="button" class="da-mini-btn" id="daCancelAdminAuth" style="background:#e2e8f0">Cerrar</button></div><p style="font-size:12px;color:#475569;margin:0 0 10px">Por seguridad, vuelve a ingresar tu contraseña para abrir el panel de cuentas.</p><form id="daAdminAuthForm"><div class="da-field"><input id="daAdminPass" type="password" placeholder="Tu contraseña" required maxlength="128" autocomplete="current-password"></div><button type="submit" class="da-btn">Desbloquear panel</button><div class="da-msg" id="daAdminAuthMsg"></div></form>`; card.querySelector("#daCancelAdminAuth")?.addEventListener("click", () => modal.classList.add("hidden")); card.querySelector("#daAdminAuthForm")?.addEventListener("submit", async ev => { ev.preventDefault(); const pass = card.querySelector("#daAdminPass")?.value || ""; const m = card.querySelector("#daAdminAuthMsg"); try { await reauthenticateWithCredential(currentUser, EmailAuthProvider.credential(currentUser.email, pass)); adminUnlockedUntil = Date.now() + ADMIN_UNLOCK_MS; openAdminPanel(); } catch (err) { m.className = "da-msg err"; m.textContent = errText(err); } }); return; }
  await loadPaymentConfig();

  card.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <strong>Panel de Suscripciones (Admin)</strong>
      <button type="button" class="da-mini-btn" id="daCloseAdmin" style="background:#e2e8f0">Cerrar</button>
    </div>
    <details class="da-pay-config">
      <summary>Datos de cobro (Yape / Plin / Mercado Pago / WhatsApp)</summary>
      <div class="da-cfg-grid">
        <div><label>Número Yape</label><input id="cfgYape" type="text" value="${esc(paymentConfig.yapeNumber)}" placeholder="Ej: 999 888 777"></div>
        <div><label>Número Plin</label><input id="cfgPlin" type="text" value="${esc(paymentConfig.plinNumber)}" placeholder="Ej: 999 888 777"></div>
        <div><label>Nombre del titular</label><input id="cfgHolder" type="text" value="${esc(paymentConfig.holderName)}" placeholder="Nombre o razón social"></div>
        <div><label>WhatsApp (con código país)</label><input id="cfgWa" type="text" value="${esc(paymentConfig.whatsappNumber)}" placeholder="Ej: 51999888777"></div>
        <div><label>Mercado Pago — Link pago Mensual</label><input id="daCfgMpMonthly" type="url" value="${esc(paymentConfig.mercadoPagoMonthlyUrl)}" placeholder="https://mpago.la/..."></div>
        <div><label>Mercado Pago — Link pago Anual</label><input id="daCfgMpAnnual" type="url" value="${esc(paymentConfig.mercadoPagoAnnualUrl)}" placeholder="https://mpago.la/..."></div>
        <div><label>Precio mensual</label><input id="cfgMonthly" type="text" value="${esc(paymentConfig.monthlyPrice)}" placeholder="S/ 49 / mes"></div>
        <div><label>Precio anual</label><input id="cfgAnnual" type="text" value="${esc(paymentConfig.annualPrice)}" placeholder="S/ 490 / año"></div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;margin-top:10px;flex-wrap:wrap">
        <button type="button" class="da-mini-btn" id="daSavePayCfg" style="background:#0f766e;color:#fff;padding:8px 14px">Guardar datos de cobro</button>
        <span id="daCfgMsg" style="font-size:12px;font-weight:600"></span>
      </div>
    </details>
    <div id="daUsersList">Cargando usuarios...</div>
  `;

  card.querySelector("#daCloseAdmin")?.addEventListener("click", () => modal.classList.add("hidden"));
  card.querySelector("#daSavePayCfg")?.addEventListener("click", async () => {
    const saveBtn = card.querySelector("#daSavePayCfg");
    const cfgMsg = card.querySelector("#daCfgMsg");
    const payload = {
      yapeNumber: card.querySelector("#cfgYape")?.value.trim() || "",
      plinNumber: card.querySelector("#cfgPlin")?.value.trim() || "",
      holderName: card.querySelector("#cfgHolder")?.value.trim() || "",
      whatsappNumber: card.querySelector("#cfgWa")?.value.trim() || "",
      mercadoPagoMonthlyUrl: card.querySelector("#daCfgMpMonthly")?.value.trim() || "",
      mercadoPagoAnnualUrl: card.querySelector("#daCfgMpAnnual")?.value.trim() || "",
      monthlyPrice: card.querySelector("#cfgMonthly")?.value.trim() || "S/ 49 / mes",
      annualPrice: card.querySelector("#cfgAnnual")?.value.trim() || "S/ 490 / año",
      updatedAt: serverTimestamp()
    };
    saveBtn.disabled = true;
    cfgMsg.style.color = "#475569";
    cfgMsg.textContent = "Guardando...";
    try {
      await setDoc(doc(db, "config", "payments"), payload, { merge: true });
      paymentConfig = {
        ...paymentConfig,
        yapeNumber: payload.yapeNumber,
        plinNumber: payload.plinNumber,
        holderName: payload.holderName,
        whatsappNumber: payload.whatsappNumber,
        mercadoPagoMonthlyUrl: payload.mercadoPagoMonthlyUrl,
        mercadoPagoAnnualUrl: payload.mercadoPagoAnnualUrl,
        monthlyPrice: payload.monthlyPrice,
        annualPrice: payload.annualPrice
      };
      cfgMsg.style.color = "#15803d";
      cfgMsg.textContent = "Datos de cobro guardados.";
    } catch (err) {
      cfgMsg.style.color = "#dc2626";
      cfgMsg.textContent = errText(err);
    } finally {
      saveBtn.disabled = false;
    }
  });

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
            <strong>${esc(u.name || "Sin nombre")}</strong> <span style="color:#64748b">(${esc(u.email || u.id)})</span><br>
            <span style="color:${isExp ? "#dc2626" : "#059669"};font-weight:700">${u.role === "admin" ? "ADMIN" : isExp ? "VENCIDO" : esc((u.status || "").toUpperCase())}</span>
            · Vence: ${formatDate(expMs)}
          </div>
          ${u.role === "admin" ? "" : `
          <div style="display:flex;gap:4px;flex-wrap:wrap">
            <button type="button" class="da-mini-btn" data-uid="${esc(u.id)}" data-days="30" style="background:#059669;color:#fff">+30d</button>
            <button type="button" class="da-mini-btn" data-uid="${esc(u.id)}" data-days="90" style="background:#0284c7;color:#fff">+90d</button>
            <button type="button" class="da-mini-btn" data-uid="${esc(u.id)}" data-days="365" style="background:#7c3aed;color:#fff">+1 año</button>
            <button type="button" class="da-mini-btn" data-uid="${esc(u.id)}" data-suspend="1" style="background:#e11d48;color:#fff">Bloquear</button>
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

const SYNC_STORES = ["patients", "appointments", "budgets", "clinicalRecords", "settings"]; function sanitizeForCloud(obj) { const clean = JSON.parse(JSON.stringify(obj)); const walk = v => { if (!v || typeof v !== "object") return v; if (Array.isArray(v)) return v.map(walk); for (const k of Object.keys(v)) { if (typeof v[k] === "string" && v[k].startsWith("data:image/") && v[k].length > 300000) delete v[k]; else if (v[k] && typeof v[k] === "object") v[k] = walk(v[k]); } return v; }; return walk(clean); } function setupCloudSync(user) { window.DentiCloud = { uid: user.uid, async push(store, record) { if (!SYNC_STORES.includes(store) || !record) return; const id = String(record.id || record.key || ""); if (!id) return; await setDoc(doc(db, "clinics", user.uid, store, id), { ...sanitizeForCloud(record), _cloudUpdatedAt: Date.now() }, { merge: true }); }, async remove(store, id) { if (!SYNC_STORES.includes(store) || !id) return; await deleteDoc(doc(db, "clinics", user.uid, store, String(id))); }, async syncNow() { if (!window.DentiDB) return; if (Date.now() - lastSyncAt < SYNC_COOLDOWN_MS) return; lastSyncAt = Date.now(); const toTs = r => Number(r?._cloudUpdatedAt || Date.parse(r?.updatedAt || r?.createdAt || "") || 0); for (const store of SYNC_STORES) { const locals = (await window.DentiDB?.getAll(store)) || []; const snap = await getDocs(collection(db, "clinics", user.uid, store)); const localMap = new Map(); for (const r of locals) { const id = String(r?.id || r?.key || ""); if (id) localMap.set(id, r); } const cloudMap = new Map(); snap.forEach(d => { const data = d.data(); const id = String(data?.id || data?.key || d.id || ""); if (id) cloudMap.set(id, data); }); for (const [id, cloudDoc] of cloudMap) { const localDoc = localMap.get(id); if (!localDoc || toTs(cloudDoc) > toTs(localDoc)) { await window.DentiDB.put(store, cloudDoc, { skipCloud: true }); } } for (const [id, localDoc] of localMap) { const cloudDoc = cloudMap.get(id); if (!cloudDoc || toTs(localDoc) > toTs(cloudDoc)) { await setDoc(doc(db, "clinics", user.uid, store, id), { ...sanitizeForCloud(localDoc), _cloudUpdatedAt: toTs(localDoc) || Date.now() }, { merge: true }); } } } try { window.renderAppointmentsList?.(); } catch {} try { window.updateDashboardStats?.(); } catch {} try { window.renderPatientDirectory?.(); } catch {} try { window.renderPatientsTable?.(); } catch {} window.dispatchEvent(new CustomEvent("denti-cloud-synced", { detail: { uid: user.uid, at: Date.now() } })); const bar = document.getElementById("denti-sub-bar"); if (bar) { let badge = bar.querySelector("#daSyncBadge"); if (!badge) { badge = document.createElement("span"); badge.id = "daSyncBadge"; badge.style.cssText = "font-size:11px;color:#0369a1;margin-left:4px"; bar.prepend(badge); } badge.textContent = "☁ Sincronizado"; setTimeout(() => { if (badge.isConnected) badge.remove(); }, 2500); } } }; } async function evaluateAccess(user) {
  await loadPaymentConfig();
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
    showSubBar(profile); setupCloudSync(user); window.DentiCloud.syncNow().catch(() => {});
  } else {
    showExpiredScreen(profile);
  }
}

ensureUI();
onAuthStateChanged(auth, user => {
  currentUser = user;
  if (!user) {
    currentProfile = null; window.DentiCloud = null;
    showAuthForm("login");
  } else {
    evaluateAccess(user);
  }
});
