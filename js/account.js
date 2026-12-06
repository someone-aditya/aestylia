/**
 * AESTYLIA — Customer Authentication, Account & Firestore Sync Engine
 * Free-tier Firebase Web Modular SDK v11 (GitHub Pages compatible, zero build step).
 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
    getAuth,
    onAuthStateChanged,
    setPersistence,
    browserLocalPersistence,
    browserSessionPersistence,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    sendPasswordResetEmail,
    verifyPasswordResetCode,
    confirmPasswordReset,
    sendEmailVerification,
    applyActionCode,
    updateProfile,
    updatePassword,
    reauthenticateWithCredential,
    reauthenticateWithPopup,
    EmailAuthProvider,
    deleteUser
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
    getFirestore,
    doc,
    collection,
    getDoc,
    getDocFromServer,
    getDocs,
    setDoc,
    updateDoc,
    deleteDoc,
    writeBatch,
    query,
    where,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

const WISHLIST_KEY = 'aestylia-wishlist';
const BAG_KEY = 'aestylia-bag';
const RESEND_COOLDOWN_KEY = 'aestylia-verify-cooldown';
const RESET_COOLDOWN_KEY = 'aestylia-reset-cooldown';
const COOLDOWN_SECONDS = 60;
const VALID_CATALOG_IDS = ['core', 'graphic', 'oversized'];
const VALID_SIZES = ['S', 'M', 'L', 'XL'];

const OperationType = Object.freeze({
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write'
});

let firebaseApp = null;
let auth = null;
let db = null;
let firebaseReady = false;
let firebaseInitError = '';
let currentUser = null;
let currentProfile = null;
let authResolved = false;
let isSyncingStore = false;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

/* ----------------------------------------------------------
   STRUCTURED FIRESTORE ERROR HANDLER
---------------------------------------------------------- */
function handleFirestoreError(error, operationType, path) {
    const user = auth ? auth.currentUser : null;
    const errInfo = {
        error: error instanceof Error ? error.message : String(error),
        authInfo: {
            userId: user ? user.uid : null,
            email: user ? user.email : null,
            emailVerified: user ? user.emailVerified : null,
            isAnonymous: user ? user.isAnonymous : null,
            tenantId: user ? user.tenantId : null,
            providerInfo: (user && Array.isArray(user.providerData))
                ? user.providerData.map((p) => ({
                    providerId: p.providerId,
                    email: p.email
                }))
                : []
        },
        operationType,
        path
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
}

/* ----------------------------------------------------------
   SECURITY & SANITIZATION HELPERS
---------------------------------------------------------- */
function escapeText(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeRedirectUrl(rawUrl, fallback = 'account.html') {
    if (!rawUrl || typeof rawUrl !== 'string') return fallback;
    const trimmed = rawUrl.trim();
    if (!trimmed) return fallback;
    if (
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('//') ||
        trimmed.startsWith('/') ||
        trimmed.includes('\\') ||
        /^(javascript|data|vbscript):/i.test(trimmed)
    ) {
        return fallback;
    }

    const allowedPages = [
        'account.html',
        'index.html',
        'shop.html',
        'style-studio.html',
        'drops.html',
        'lookbook.html',
        'journal.html',
        'product.html',
        'cart.html',
        'about.html',
        'contact.html',
        'privacy.html',
        'terms.html'
    ];

    try {
        const parsed = new URL(trimmed, window.location.origin + '/');
        if (parsed.origin !== window.location.origin) return fallback;
        const base = parsed.pathname.split('/').pop() || '';
        if (!allowedPages.includes(base)) return fallback;
        return base + parsed.search + parsed.hash;
    } catch {
        return fallback;
    }
}

function buildActionUrl(pagePath) {
    try {
        return new URL(pagePath, window.location.href).toString();
    } catch {
        return window.location.origin + '/' + pagePath;
    }
}

function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim()) && String(email || '').length <= 254;
}

function evaluatePasswordStrength(password) {
    const val = String(password || '');
    const checks = {
        length: val.length >= 8,
        mixedCase: /[a-z]/.test(val) && /[A-Z]/.test(val),
        number: /\d/.test(val),
        special: /[^A-Za-z0-9]/.test(val)
    };
    let score = 0;
    if (checks.length) score += 1;
    if (checks.mixedCase) score += 1;
    if (checks.number) score += 1;
    if (checks.special) score += 1;

    let label = 'Weak';
    let tier = 'weak';
    if (val.length === 0) {
        label = 'Enter password';
        tier = 'empty';
    } else if (score <= 1 || val.length < 8) {
        label = 'Weak';
        tier = 'weak';
    } else if (score === 2) {
        label = 'Fair';
        tier = 'fair';
    } else if (score === 3) {
        label = 'Strong';
        tier = 'strong';
    } else {
        label = 'Very strong';
        tier = 'very-strong';
    }

    return { score, label, tier, checks };
}

function formatDate(isoOrTimestamp) {
    if (!isoOrTimestamp) return 'Unavailable';
    try {
        let d;
        if (typeof isoOrTimestamp.toDate === 'function') {
            d = isoOrTimestamp.toDate();
        } else {
            d = new Date(isoOrTimestamp);
        }
        if (Number.isNaN(d.getTime())) return 'Unavailable';
        return d.toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    } catch {
        return 'Unavailable';
    }
}

function getRemainingCooldown(storageKey) {
    try {
        const until = Number(localStorage.getItem(storageKey) || '0');
        const diff = Math.ceil((until - Date.now()) / 1000);
        return diff > 0 ? diff : 0;
    } catch {
        return 0;
    }
}

function startCooldown(storageKey, seconds = COOLDOWN_SECONDS) {
    try {
        localStorage.setItem(storageKey, String(Date.now() + seconds * 1000));
    } catch {
        // Ignore storage restrictions
    }
}

function mapAuthError(error, context = 'auth') {
    const code = error && error.code ? String(error.code) : '';
    switch (code) {
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
            return 'The email or password you entered is incorrect. Please check and try again.';
        case 'auth/invalid-email':
            return 'Please enter a valid email address.';
        case 'auth/email-already-in-use':
            return 'An AESTYLIA account with this email already exists. Try signing in instead.';
        case 'auth/weak-password':
            return 'Please choose a stronger password with at least 8 characters.';
        case 'auth/too-many-requests':
            return 'Too many attempts detected. Please wait a few minutes before trying again.';
        case 'auth/network-request-failed':
            return 'Network connection interrupted. Check your connection and try again.';
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request':
            return 'Google sign-in was cancelled before completion.';
        case 'auth/popup-blocked':
            return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
        case 'auth/unauthorized-domain':
            return 'This domain is not yet authorized in Firebase Authentication settings. Add this domain under Authentication > Settings > Authorized domains.';
        case 'auth/operation-not-allowed':
            if (context === 'google') {
                return 'Google sign-in is not currently enabled in Firebase Console.';
            }
            return 'Email & Password sign-in is not yet enabled in the Firebase Console. Enable it under Authentication > Sign-in method > Email/Password, or use Continue with Google.';
        case 'auth/expired-action-code':
            return 'This verification or recovery link has expired. Please request a fresh one.';
        case 'auth/invalid-action-code':
            return 'This link is invalid or has already been used. Please request a new one.';
        case 'auth/requires-recent-login':
            return 'For your security, please re-authenticate or sign in again before completing this sensitive change.';
        case 'auth/user-disabled':
            return 'This account has been disabled. Contact support if you believe this is an error.';
        default:
            return (error && error.message) ? error.message : 'Unable to complete the request right now. Please try again.';
    }
}

function getAppBridge() {
    return window.AESTYLIA_APP || null;
}

function showToast(title, msg) {
    const bridge = getAppBridge();
    if (bridge && typeof bridge.showToast === 'function') {
        bridge.showToast(title, msg);
    }
}

/* ----------------------------------------------------------
   FIREBASE INITIALIZATION & CONNECTION TEST
---------------------------------------------------------- */
async function initFirebase() {
    try {
        const response = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
        if (!response.ok) {
            throw new Error('Firebase configuration file not found.');
        }
        const config = await response.json();
        if (!config || !config.apiKey || !config.projectId || config.projectId === 'remixed-project-id') {
            throw new Error('Firebase project configuration is incomplete.');
        }

        firebaseApp = initializeApp(config);
        auth = getAuth(firebaseApp);
        db = config.firestoreDatabaseId
            ? getFirestore(firebaseApp, config.firestoreDatabaseId)
            : getFirestore(firebaseApp);

        firebaseReady = true;
        void testConnection();
    } catch (err) {
        firebaseReady = false;
        firebaseInitError = err instanceof Error ? err.message : 'Authentication service unavailable.';
        console.warn('AESTYLIA Auth init notice:', firebaseInitError);
    }
}

async function testConnection() {
    if (!db) return;
    try {
        await getDocFromServer(doc(db, 'test', 'connection'));
    } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
            console.error('Please check your Firebase configuration.');
        }
    }
}

/* ----------------------------------------------------------
   GUEST & CLOUD WISHLIST + BAG SYNCHRONIZATION
---------------------------------------------------------- */
function getLocalWishlist() {
    try {
        const raw = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
        if (!Array.isArray(raw)) return [];
        const seen = new Set();
        return raw.filter((id) => {
            if (typeof id !== 'string' || !VALID_CATALOG_IDS.includes(id) || seen.has(id)) return false;
            seen.add(id);
            return true;
        });
    } catch {
        return [];
    }
}

function saveLocalWishlist(ids) {
    const clean = [];
    const seen = new Set();
    (Array.isArray(ids) ? ids : []).forEach((id) => {
        if (VALID_CATALOG_IDS.includes(id) && !seen.has(id)) {
            seen.add(id);
            clean.push(id);
        }
    });
    try {
        localStorage.setItem(WISHLIST_KEY, JSON.stringify(clean));
    } catch {
        // Ignore storage error
    }
    const bridge = getAppBridge();
    if (bridge && typeof bridge.refreshWishlistButtons === 'function') {
        bridge.refreshWishlistButtons(clean);
    }
    return clean;
}

function getLocalBag() {
    const bridge = getAppBridge();
    if (bridge && typeof bridge.getBag === 'function') {
        return bridge.getBag();
    }
    try {
        const raw = JSON.parse(localStorage.getItem(BAG_KEY) || '[]');
        return Array.isArray(raw) ? raw : [];
    } catch {
        return [];
    }
}

function saveLocalBag(items) {
    const bridge = getAppBridge();
    if (bridge && typeof bridge.saveBag === 'function') {
        bridge.saveBag(items, { fromSync: true });
        return;
    }
    try {
        localStorage.setItem(BAG_KEY, JSON.stringify(items));
    } catch {
        // Ignore storage error
    }
}

const inflightProfilePromises = new Map();

async function ensureUserProfile(user, extra = {}) {
    if (!db || !user || !user.emailVerified) return null;
    if (inflightProfilePromises.has(user.uid)) {
        return inflightProfilePromises.get(user.uid);
    }

    const work = (async () => {
        const userPath = `users/${user.uid}`;
        const userRef = doc(db, 'users', user.uid);

        try {
            const snap = await getDoc(userRef);
            if (snap.exists()) {
                const data = snap.data();
                currentProfile = data;
                return data;
            }

            const safeName = String(extra.fullName || user.displayName || (user.email ? user.email.split('@')[0] : 'AESTYLIA Member'))
                .trim()
                .slice(0, 100) || 'AESTYLIA Member';
            const safeEmail = String(user.email || '').trim().slice(0, 254);
            const safePhone = String(extra.phone || '').trim().slice(0, 24);

            const payload = {
                uid: user.uid,
                full_name: safeName,
                email: safeEmail,
                phone: safePhone,
                role: 'customer',
                terms_accepted: true,
                marketing_opt_in: Boolean(extra.marketingOptIn),
                created_at: serverTimestamp(),
                updated_at: serverTimestamp()
            };

            await setDoc(userRef, payload);
            const createdSnap = await getDoc(userRef);
            currentProfile = createdSnap.exists() ? createdSnap.data() : payload;
            return currentProfile;
        } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, userPath);
            return null;
        } finally {
            inflightProfilePromises.delete(user.uid);
        }
    })();

    inflightProfilePromises.set(user.uid, work);
    return work;
}

async function fetchWishlistIds(uid) {
    if (!db || !uid) return [];
    const colPath = `users/${uid}/wishlist`;
    try {
        const q = query(collection(db, 'users', uid, 'wishlist'), where('user_id', '==', uid));
        const snap = await getDocs(q);
        const ids = [];
        snap.forEach((d) => {
            const data = d.data();
            if (data && VALID_CATALOG_IDS.includes(data.product_id)) {
                ids.push(data.product_id);
            }
        });
        return ids;
    } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colPath);
        return [];
    }
}

async function syncWishlistOnLogin(user) {
    if (!db || !user || !user.emailVerified) return;
    const guestIds = getLocalWishlist();
    const colPath = `users/${user.uid}/wishlist`;
    let cloudIds = [];

    try {
        cloudIds = await fetchWishlistIds(user.uid);
        const missingInCloud = guestIds.filter((id) => !cloudIds.includes(id));

        if (missingInCloud.length > 0) {
            const batch = writeBatch(db);
            missingInCloud.forEach((productId) => {
                const ref = doc(db, 'users', user.uid, 'wishlist', productId);
                batch.set(ref, {
                    user_id: user.uid,
                    product_id: productId,
                    created_at: serverTimestamp()
                });
            });
            await batch.commit();
        }

        const merged = Array.from(new Set([...cloudIds, ...guestIds]));
        isSyncingStore = true;
        saveLocalWishlist(merged);
        isSyncingStore = false;
    } catch (err) {
        isSyncingStore = false;
        handleFirestoreError(err, OperationType.WRITE, colPath);
    }
}

async function setCloudWishlistItem(productId, shouldSave) {
    if (!db || !currentUser || !currentUser.emailVerified) return;
    if (!VALID_CATALOG_IDS.includes(productId)) return;

    const itemPath = `users/${currentUser.uid}/wishlist/${productId}`;
    const ref = doc(db, 'users', currentUser.uid, 'wishlist', productId);
    try {
        await ensureUserProfile(currentUser);
        if (shouldSave) {
            const existingSnap = await getDoc(ref);
            if (!existingSnap.exists()) {
                await setDoc(ref, {
                    user_id: currentUser.uid,
                    product_id: productId,
                    created_at: serverTimestamp()
                });
            }
        } else {
            await deleteDoc(ref);
        }
    } catch (err) {
        handleFirestoreError(err, shouldSave ? OperationType.CREATE : OperationType.DELETE, itemPath);
    }
}

async function fetchCloudBag(uid) {
    if (!db || !uid) return [];
    const colPath = `users/${uid}/bag`;
    try {
        const q = query(collection(db, 'users', uid, 'bag'), where('user_id', '==', uid));
        const snap = await getDocs(q);
        const items = [];
        const catalog = window.AESTYLIA_PRODUCTS || [];
        snap.forEach((d) => {
            const data = d.data();
            if (!data || !VALID_CATALOG_IDS.includes(data.product_id) || !VALID_SIZES.includes(data.size)) return;
            const prod = catalog.find((p) => p.id === data.product_id);
            items.push({
                id: data.product_id,
                name: prod ? prod.name : 'AESTYLIA PIECE',
                price: prod ? prod.price : 0,
                size: data.size,
                quantity: Math.min(20, Math.max(1, Number(data.quantity) || 1))
            });
        });
        return items;
    } catch (err) {
        handleFirestoreError(err, OperationType.LIST, colPath);
        return [];
    }
}

async function syncBagOnLogin(user) {
    if (!db || !user || !user.emailVerified) return;
    const colPath = `users/${user.uid}/bag`;
    const guestBag = getLocalBag();

    try {
        const cloudBag = await fetchCloudBag(user.uid);
        const mergedMap = new Map();

        cloudBag.forEach((item) => {
            mergedMap.set(`${item.id}_${item.size}`, { ...item });
        });

        let needsCloudWrite = false;
        guestBag.forEach((item) => {
            if (!VALID_CATALOG_IDS.includes(item.id) || !VALID_SIZES.includes(item.size)) return;
            const key = `${item.id}_${item.size}`;
            const qty = Math.min(20, Math.max(1, Number(item.quantity) || 1));
            if (mergedMap.has(key)) {
                const existing = mergedMap.get(key);
                const nextQty = Math.min(20, Math.max(existing.quantity, qty));
                if (nextQty !== existing.quantity) {
                    existing.quantity = nextQty;
                    needsCloudWrite = true;
                }
            } else {
                mergedMap.set(key, { ...item, quantity: qty });
                needsCloudWrite = true;
            }
        });

        const mergedList = Array.from(mergedMap.values());
        if (needsCloudWrite && mergedList.length > 0) {
            const batch = writeBatch(db);
            mergedList.forEach((item) => {
                const itemKey = `${item.id}_${item.size}`;
                const ref = doc(db, 'users', user.uid, 'bag', itemKey);
                batch.set(ref, {
                    user_id: user.uid,
                    product_id: item.id,
                    size: item.size,
                    quantity: Math.min(20, Math.max(1, Number(item.quantity) || 1)),
                    updated_at: serverTimestamp()
                });
            });
            await batch.commit();
        }

        if (mergedList.length > 0) {
            isSyncingStore = true;
            saveLocalBag(mergedList);
            isSyncingStore = false;
        }
    } catch (err) {
        isSyncingStore = false;
        handleFirestoreError(err, OperationType.WRITE, colPath);
    }
}

async function pushLocalBagToCloud(bagItems) {
    if (!db || !currentUser || !currentUser.emailVerified || isSyncingStore) return;
    const colPath = `users/${currentUser.uid}/bag`;
    try {
        await ensureUserProfile(currentUser);
        const q = query(collection(db, 'users', currentUser.uid, 'bag'), where('user_id', '==', currentUser.uid));
        const existingSnap = await getDocs(q);
        const desiredKeys = new Set();
        const batch = writeBatch(db);

        (Array.isArray(bagItems) ? bagItems : []).forEach((item) => {
            if (!item || !VALID_CATALOG_IDS.includes(item.id) || !VALID_SIZES.includes(item.size)) return;
            const key = `${item.id}_${item.size}`;
            desiredKeys.add(key);
            const ref = doc(db, 'users', currentUser.uid, 'bag', key);
            batch.set(ref, {
                user_id: currentUser.uid,
                product_id: item.id,
                size: item.size,
                quantity: Math.min(20, Math.max(1, Number(item.quantity) || 1)),
                updated_at: serverTimestamp()
            });
        });

        existingSnap.forEach((d) => {
            if (!desiredKeys.has(d.id)) {
                batch.delete(d.ref);
            }
        });

        await batch.commit();
    } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, colPath);
    }
}

/* ----------------------------------------------------------
   GLOBAL NAVIGATION & AUTH STATE UI
---------------------------------------------------------- */
function updateAccountNavUI(user) {
    const firstName = user
        ? String(user.displayName || (user.email ? user.email.split('@')[0] : 'ACCOUNT')).trim().split(/\s+/)[0].slice(0, 14).toUpperCase()
        : '';

    document.querySelectorAll('[data-account-link]').forEach((link) => {
        if (user) {
            link.setAttribute('href', 'account.html');
            link.classList.add('is-signed-in');
            link.setAttribute('aria-label', `My AESTYLIA account (${firstName || 'Signed in'})`);
            const labelEl = link.querySelector('[data-account-label]');
            if (labelEl) labelEl.textContent = firstName ? firstName : 'ACCOUNT';
        } else {
            link.setAttribute('href', 'login.html');
            link.classList.remove('is-signed-in');
            link.setAttribute('aria-label', 'Sign in to AESTYLIA account');
            const labelEl = link.querySelector('[data-account-label]');
            if (labelEl) labelEl.textContent = 'ACCOUNT';
        }
    });

    document.querySelectorAll('[data-drawer-account-slot]').forEach((slot) => {
        slot.innerHTML = '';
        if (user) {
            const links = [
                { href: 'account.html', label: 'My Account' },
                { href: 'account.html?tab=orders', label: 'My Orders' },
                { href: 'account.html?tab=wishlist', label: 'Wishlist' },
                { href: 'account.html?tab=addresses', label: 'Saved Addresses' }
            ];
            links.forEach((entry) => {
                const a = document.createElement('a');
                a.href = entry.href;
                a.className = 'drawer-sub-link';
                a.innerHTML = `${escapeText(entry.label)} <span>↗</span>`;
                slot.appendChild(a);
            });
        } else {
            const links = [
                { href: 'login.html', label: 'Sign In' },
                { href: 'signup.html', label: 'Create Account' }
            ];
            links.forEach((entry) => {
                const a = document.createElement('a');
                a.href = entry.href;
                a.className = 'drawer-sub-link';
                a.innerHTML = `${escapeText(entry.label)} <span>↗</span>`;
                slot.appendChild(a);
            });
        }
    });
}

function wirePasswordToggles() {
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-toggle-password');
            const input = targetId ? document.getElementById(targetId) : null;
            if (!input) return;
            const willShow = input.type === 'password';
            input.type = willShow ? 'text' : 'password';
            btn.setAttribute('aria-pressed', willShow ? 'true' : 'false');
            btn.setAttribute('aria-label', willShow ? 'Hide password' : 'Show password');
            const labelNode = btn.querySelector('[data-pw-label]');
            if (labelNode) {
                labelNode.textContent = willShow ? 'HIDE' : 'SHOW';
            } else {
                btn.textContent = willShow ? 'HIDE' : 'SHOW';
            }
        });
    });
}

function bindStrengthMeter(passwordInput, meterRoot) {
    if (!passwordInput || !meterRoot) return;
    const barFill = meterRoot.querySelector('[data-strength-fill]');
    const textEl = meterRoot.querySelector('[data-strength-label]');
    const reqNodes = {
        length: meterRoot.querySelector('[data-req="length"]'),
        mixedCase: meterRoot.querySelector('[data-req="mixedCase"]'),
        number: meterRoot.querySelector('[data-req="number"]'),
        special: meterRoot.querySelector('[data-req="special"]')
    };

    function update() {
        const result = evaluatePasswordStrength(passwordInput.value);
        meterRoot.dataset.tier = result.tier;
        if (barFill) {
            const pct = result.tier === 'empty' ? 0 : Math.max(20, (result.score / 4) * 100);
            barFill.style.width = `${pct}%`;
        }
        if (textEl) {
            textEl.textContent = result.label;
        }
        Object.keys(reqNodes).forEach((key) => {
            const node = reqNodes[key];
            if (node) node.classList.toggle('is-met', Boolean(result.checks[key]));
        });
    }

    passwordInput.addEventListener('input', update);
    update();
}

function setFormStatus(el, text, tone = 'notice') {
    if (!el) return;
    if (!text) {
        el.hidden = true;
        el.textContent = '';
        el.className = 'auth-status';
        return;
    }
    el.hidden = false;
    el.className = `auth-status is-${tone}`;
    el.textContent = text;
}

function setFieldError(input, errorId, message) {
    const errEl = errorId ? document.getElementById(errorId) : null;
    if (input) {
        input.classList.toggle('is-invalid', Boolean(message));
        input.setAttribute('aria-invalid', message ? 'true' : 'false');
    }
    if (errEl) errEl.textContent = message || '';
}

function setButtonLoading(btn, loading, loadingLabel) {
    if (!btn) return;
    if (loading) {
        if (!btn.dataset.origLabel) btn.dataset.origLabel = btn.textContent.trim();
        btn.disabled = true;
        btn.classList.add('is-loading');
        if (loadingLabel) btn.textContent = loadingLabel;
    } else {
        btn.disabled = false;
        btn.classList.remove('is-loading');
        if (btn.dataset.origLabel) btn.textContent = btn.dataset.origLabel;
    }
}

/* ----------------------------------------------------------
   GOOGLE SIGN-IN FLOW
---------------------------------------------------------- */
async function triggerGoogleSignIn(btn, statusEl, redirectTarget) {
    if (!firebaseReady || !auth) {
        setFormStatus(statusEl, firebaseInitError || 'Authentication is unavailable right now.', 'error');
        return;
    }

    setFormStatus(statusEl, '');
    setButtonLoading(btn, true, 'CONNECTING TO GOOGLE...');
    try {
        await setPersistence(auth, browserLocalPersistence);
        const cred = await signInWithPopup(auth, googleProvider);
        if (cred && cred.user && cred.user.emailVerified) {
            await ensureUserProfile(cred.user);
            await syncWishlistOnLogin(cred.user);
            await syncBagOnLogin(cred.user);
        }
        window.location.href = sanitizeRedirectUrl(redirectTarget, 'account.html');
    } catch (err) {
        setFormStatus(statusEl, mapAuthError(err, 'google'), 'error');
        setButtonLoading(btn, false);
    }
}

/* ----------------------------------------------------------
   PAGE CONTROLLER: LOGIN (login.html)
---------------------------------------------------------- */
function initLoginPage() {
    const form = document.getElementById('login-form');
    if (!form) return;

    const params = new URLSearchParams(window.location.search);
    const redirectTarget = sanitizeRedirectUrl(params.get('redirect'), 'account.html');

    const emailInput = document.getElementById('login-email');
    const passwordInput = document.getElementById('login-password');
    const rememberInput = document.getElementById('login-remember');
    const submitBtn = document.getElementById('login-submit');
    const googleBtn = document.getElementById('google-signin-btn');
    const statusEl = document.getElementById('login-status');
    const signupLink = document.getElementById('login-to-signup');

    if (signupLink && params.get('redirect')) {
        signupLink.href = `signup.html?redirect=${encodeURIComponent(redirectTarget)}`;
    }

    if (params.get('verified') === '1') {
        setFormStatus(statusEl, 'Email verified successfully. Sign in to access your AESTYLIA account.', 'success');
    } else if (params.get('reset') === '1') {
        setFormStatus(statusEl, 'Password updated. Sign in with your new credentials.', 'success');
    } else if (params.get('deleted') === '1') {
        setFormStatus(statusEl, 'Your account has been permanently removed.', 'notice');
    }

    [
        { input: emailInput, errId: 'error-login-email' },
        { input: passwordInput, errId: 'error-login-password' }
    ].forEach(({ input, errId }) => {
        if (!input) return;
        input.addEventListener('input', () => setFieldError(input, errId, ''));
    });

    if (googleBtn) {
        googleBtn.addEventListener('click', () => triggerGoogleSignIn(googleBtn, statusEl, redirectTarget));
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setFormStatus(statusEl, '');

        const email = emailInput ? emailInput.value.trim() : '';
        const password = passwordInput ? passwordInput.value : '';
        let valid = true;

        if (!validateEmail(email)) {
            setFieldError(emailInput, 'error-login-email', 'Please enter a valid email address.');
            valid = false;
        }
        if (!password) {
            setFieldError(passwordInput, 'error-login-password', 'Please enter your password.');
            valid = false;
        }
        if (!valid) return;

        if (!firebaseReady || !auth) {
            setFormStatus(statusEl, firebaseInitError || 'Authentication service is unavailable.', 'error');
            return;
        }

        setButtonLoading(submitBtn, true, 'SIGNING IN...');
        try {
            const persistence = (!rememberInput || rememberInput.checked)
                ? browserLocalPersistence
                : browserSessionPersistence;
            await setPersistence(auth, persistence);
            const cred = await signInWithEmailAndPassword(auth, email, password);

            if (cred.user && !cred.user.emailVerified) {
                window.location.href = 'reset-password.html?mode=pendingVerify';
                return;
            }

            if (cred.user && cred.user.emailVerified) {
                await ensureUserProfile(cred.user);
                await syncWishlistOnLogin(cred.user);
                await syncBagOnLogin(cred.user);
            }
            window.location.href = redirectTarget;
        } catch (err) {
            setFormStatus(statusEl, mapAuthError(err, 'email'), 'error');
            setButtonLoading(submitBtn, false);
        }
    });
}

/* ----------------------------------------------------------
   PAGE CONTROLLER: SIGNUP (signup.html)
---------------------------------------------------------- */
function initSignupPage() {
    const form = document.getElementById('signup-form');
    if (!form) return;

    const params = new URLSearchParams(window.location.search);
    const redirectTarget = sanitizeRedirectUrl(params.get('redirect'), 'account.html');

    const nameInput = document.getElementById('signup-name');
    const emailInput = document.getElementById('signup-email');
    const passwordInput = document.getElementById('signup-password');
    const confirmInput = document.getElementById('signup-confirm');
    const termsInput = document.getElementById('signup-terms');
    const marketingInput = document.getElementById('signup-marketing');
    const strengthMeter = document.getElementById('signup-strength');
    const submitBtn = document.getElementById('signup-submit');
    const googleBtn = document.getElementById('google-signup-btn');
    const statusEl = document.getElementById('signup-status');
    const loginLink = document.getElementById('signup-to-login');
    const pendingBox = document.getElementById('signup-verification-panel');
    const pendingEmailEl = document.getElementById('pending-verify-email');
    const pendingResendBtn = document.getElementById('pending-resend-btn');
    const pendingStatusEl = document.getElementById('pending-verify-status');

    if (loginLink && params.get('redirect')) {
        loginLink.href = `login.html?redirect=${encodeURIComponent(redirectTarget)}`;
    }

    bindStrengthMeter(passwordInput, strengthMeter);

    [
        { input: nameInput, errId: 'error-signup-name' },
        { input: emailInput, errId: 'error-signup-email' },
        { input: passwordInput, errId: 'error-signup-password' },
        { input: confirmInput, errId: 'error-signup-confirm' }
    ].forEach(({ input, errId }) => {
        if (!input) return;
        input.addEventListener('input', () => setFieldError(input, errId, ''));
    });

    if (termsInput) {
        termsInput.addEventListener('change', () => setFieldError(termsInput, 'error-signup-terms', ''));
    }

    if (confirmInput && passwordInput) {
        confirmInput.addEventListener('input', () => {
            if (confirmInput.value && confirmInput.value !== passwordInput.value) {
                setFieldError(confirmInput, 'error-signup-confirm', 'Passwords do not match yet.');
            } else {
                setFieldError(confirmInput, 'error-signup-confirm', '');
            }
        });
    }

    if (googleBtn) {
        googleBtn.addEventListener('click', () => triggerGoogleSignIn(googleBtn, statusEl, redirectTarget));
    }

    if (pendingResendBtn) {
        pendingResendBtn.addEventListener('click', async () => {
            if (!auth || !auth.currentUser) {
                setFormStatus(pendingStatusEl, 'Sign in again to resend your verification email.', 'error');
                return;
            }
            const remaining = getRemainingCooldown(RESEND_COOLDOWN_KEY);
            if (remaining > 0) {
                setFormStatus(pendingStatusEl, `Please wait ${remaining}s before requesting another verification email.`, 'notice');
                return;
            }
            setButtonLoading(pendingResendBtn, true, 'SENDING...');
            try {
                await sendEmailVerification(auth.currentUser, {
                    url: buildActionUrl('login.html?verified=1')
                });
                startCooldown(RESEND_COOLDOWN_KEY);
                setFormStatus(pendingStatusEl, 'Verification email resent. Check your inbox and spam folder.', 'success');
            } catch (err) {
                setFormStatus(pendingStatusEl, mapAuthError(err), 'error');
            } finally {
                setButtonLoading(pendingResendBtn, false);
            }
        });
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setFormStatus(statusEl, '');

        const fullName = nameInput ? nameInput.value.trim() : '';
        const email = emailInput ? emailInput.value.trim() : '';
        const password = passwordInput ? passwordInput.value : '';
        const confirm = confirmInput ? confirmInput.value : '';
        const termsAccepted = Boolean(termsInput && termsInput.checked);
        let valid = true;

        if (fullName.length < 2 || fullName.length > 100) {
            setFieldError(nameInput, 'error-signup-name', 'Please enter your full name (2–100 characters).');
            valid = false;
        }
        if (!validateEmail(email)) {
            setFieldError(emailInput, 'error-signup-email', 'Please enter a valid email address.');
            valid = false;
        }
        const strength = evaluatePasswordStrength(password);
        if (!strength.checks.length || strength.score < 2) {
            setFieldError(passwordInput, 'error-signup-password', 'Use at least 8 characters combining letters, numbers, or symbols.');
            valid = false;
        }
        if (confirm !== password) {
            setFieldError(confirmInput, 'error-signup-confirm', 'Passwords must match.');
            valid = false;
        }
        if (!termsAccepted) {
            setFieldError(termsInput, 'error-signup-terms', 'Please acknowledge the account terms & privacy notice to continue.');
            valid = false;
        }
        if (!valid) return;

        if (!firebaseReady || !auth) {
            setFormStatus(statusEl, firebaseInitError || 'Authentication service is unavailable.', 'error');
            return;
        }

        setButtonLoading(submitBtn, true, 'CREATING ACCOUNT...');
        try {
            const cred = await createUserWithEmailAndPassword(auth, email, password);
            if (cred.user) {
                await updateProfile(cred.user, { displayName: fullName });
                if (marketingInput && marketingInput.checked) {
                    try {
                        sessionStorage.setItem('aestylia-signup-mkt', '1');
                    } catch {
                        // Ignore storage errors
                    }
                }
                await sendEmailVerification(cred.user, {
                    url: buildActionUrl('login.html?verified=1')
                });
                startCooldown(RESEND_COOLDOWN_KEY);
            }

            if (pendingBox) {
                form.hidden = true;
                const altEl = document.getElementById('signup-alt-block');
                if (altEl) altEl.hidden = true;
                pendingBox.hidden = false;
                if (pendingEmailEl) pendingEmailEl.textContent = email;
            } else {
                window.location.href = 'reset-password.html?mode=pendingVerify';
            }
        } catch (err) {
            setFormStatus(statusEl, mapAuthError(err, 'email'), 'error');
            setButtonLoading(submitBtn, false);
        }
    });
}

/* ----------------------------------------------------------
   PAGE CONTROLLER: FORGOT PASSWORD (forgot-password.html)
---------------------------------------------------------- */
function initForgotPasswordPage() {
    const form = document.getElementById('forgot-form');
    if (!form) return;

    const emailInput = document.getElementById('forgot-email');
    const submitBtn = document.getElementById('forgot-submit');
    const statusEl = document.getElementById('forgot-status');

    if (emailInput) {
        emailInput.addEventListener('input', () => setFieldError(emailInput, 'error-forgot-email', ''));
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        setFormStatus(statusEl, '');

        const email = emailInput ? emailInput.value.trim() : '';
        if (!validateEmail(email)) {
            setFieldError(emailInput, 'error-forgot-email', 'Please enter a valid registered email address.');
            return;
        }

        const remaining = getRemainingCooldown(RESET_COOLDOWN_KEY);
        if (remaining > 0) {
            setFormStatus(statusEl, `Please wait ${remaining}s before sending another recovery request.`, 'notice');
            return;
        }

        if (!firebaseReady || !auth) {
            setFormStatus(statusEl, firebaseInitError || 'Authentication service is unavailable.', 'error');
            return;
        }

        setButtonLoading(submitBtn, true, 'SENDING RECOVERY LINK...');
        try {
            await sendPasswordResetEmail(auth, email, {
                url: buildActionUrl('login.html?reset=1')
            });
            startCooldown(RESET_COOLDOWN_KEY);
            setFormStatus(
                statusEl,
                'If an AESTYLIA account is registered for that email address, a password recovery link has been sent. Please check your inbox and spam folder.',
                'success'
            );
            form.reset();
        } catch (err) {
            const code = err && err.code ? err.code : '';
            if (code === 'auth/user-not-found') {
                // Privacy-preserving response: never enumerate whether an account exists
                startCooldown(RESET_COOLDOWN_KEY);
                setFormStatus(
                    statusEl,
                    'If an AESTYLIA account is registered for that email address, a password recovery link has been sent. Please check your inbox and spam folder.',
                    'success'
                );
                form.reset();
            } else {
                setFormStatus(statusEl, mapAuthError(err), 'error');
            }
        } finally {
            setButtonLoading(submitBtn, false);
        }
    });
}

/* ----------------------------------------------------------
   PAGE CONTROLLER: RESET PASSWORD & EMAIL VERIFICATION HANDLER
---------------------------------------------------------- */
async function initResetPasswordPage() {
    const root = document.getElementById('auth-action-root');
    if (!root) return;

    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode') || '';
    const oobCode = params.get('oobCode') || '';

    const resetSection = document.getElementById('action-reset-section');
    const verifySection = document.getElementById('action-verify-section');
    const pendingSection = document.getElementById('action-pending-section');
    const invalidSection = document.getElementById('action-invalid-section');
    const invalidMsg = document.getElementById('action-invalid-msg');

    function showOnly(target) {
        [resetSection, verifySection, pendingSection, invalidSection].forEach((sec) => {
            if (sec) sec.hidden = sec !== target;
        });
    }

    if (mode === 'pendingVerify') {
        showOnly(pendingSection);
        const emailLabel = document.getElementById('pending-page-email');
        const statusEl = document.getElementById('pending-page-status');
        const resendBtn = document.getElementById('pending-page-resend');
        const refreshBtn = document.getElementById('pending-page-refresh');
        const logoutBtn = document.getElementById('pending-page-logout');

        onAuthStateChanged(auth, (user) => {
            if (!user) {
                window.location.href = 'login.html';
                return;
            }
            if (user.emailVerified) {
                window.location.href = 'account.html';
                return;
            }
            if (emailLabel) emailLabel.textContent = user.email || '';
        });

        if (resendBtn) {
            resendBtn.addEventListener('click', async () => {
                if (!auth || !auth.currentUser) return;
                const remaining = getRemainingCooldown(RESEND_COOLDOWN_KEY);
                if (remaining > 0) {
                    setFormStatus(statusEl, `Please wait ${remaining}s before resending.`, 'notice');
                    return;
                }
                setButtonLoading(resendBtn, true, 'SENDING...');
                try {
                    await sendEmailVerification(auth.currentUser, {
                        url: buildActionUrl('login.html?verified=1')
                    });
                    startCooldown(RESEND_COOLDOWN_KEY);
                    setFormStatus(statusEl, 'Verification email dispatched. Check your inbox.', 'success');
                } catch (err) {
                    setFormStatus(statusEl, mapAuthError(err), 'error');
                } finally {
                    setButtonLoading(resendBtn, false);
                }
            });
        }

        if (refreshBtn) {
            refreshBtn.addEventListener('click', async () => {
                if (!auth || !auth.currentUser) return;
                setButtonLoading(refreshBtn, true, 'CHECKING...');
                try {
                    await auth.currentUser.reload();
                    await auth.currentUser.getIdToken(true);
                    if (auth.currentUser.emailVerified) {
                        await ensureUserProfile(auth.currentUser);
                        await syncWishlistOnLogin(auth.currentUser);
                        await syncBagOnLogin(auth.currentUser);
                        window.location.href = 'account.html';
                    } else {
                        setFormStatus(statusEl, 'Verification is still pending. Open the link from your email inbox, then check again.', 'notice');
                    }
                } catch (err) {
                    setFormStatus(statusEl, mapAuthError(err), 'error');
                } finally {
                    setButtonLoading(refreshBtn, false);
                }
            });
        }

        if (logoutBtn) {
            logoutBtn.addEventListener('click', async () => {
                if (auth) await signOut(auth);
                window.location.href = 'login.html';
            });
        }
        return;
    }

    if (!firebaseReady || !auth) {
        showOnly(invalidSection);
        if (invalidMsg) invalidMsg.textContent = firebaseInitError || 'Authentication service is unavailable.';
        return;
    }

    if (mode === 'verifyEmail' && oobCode) {
        showOnly(verifySection);
        const verifyTitle = document.getElementById('verify-outcome-title');
        const verifyDesc = document.getElementById('verify-outcome-desc');
        const verifyCta = document.getElementById('verify-outcome-cta');

        try {
            await applyActionCode(auth, oobCode);
            if (auth.currentUser) {
                await auth.currentUser.reload();
                await auth.currentUser.getIdToken(true);
            }
            if (verifyTitle) verifyTitle.textContent = 'EMAIL VERIFIED.';
            if (verifyDesc) verifyDesc.textContent = 'Your email address is now verified. You have full access to your AESTYLIA account, saved addresses, and synced wishlist.';
            if (verifyCta) {
                verifyCta.href = auth.currentUser ? 'account.html' : 'login.html?verified=1';
                verifyCta.textContent = auth.currentUser ? 'ENTER MY ACCOUNT ↗' : 'SIGN IN TO CONTINUE ↗';
            }
        } catch (err) {
            if (verifyTitle) verifyTitle.textContent = 'VERIFICATION LINK EXPIRED.';
            if (verifyDesc) verifyDesc.textContent = mapAuthError(err);
            if (verifyCta) {
                verifyCta.href = 'login.html';
                verifyCta.textContent = 'RETURN TO SIGN IN ↗';
            }
        }
        return;
    }

    if (mode === 'resetPassword' && oobCode) {
        try {
            const email = await verifyPasswordResetCode(auth, oobCode);
            showOnly(resetSection);

            const emailNotice = document.getElementById('reset-account-email');
            const form = document.getElementById('reset-form');
            const passInput = document.getElementById('reset-password');
            const confirmInput = document.getElementById('reset-confirm');
            const strengthMeter = document.getElementById('reset-strength');
            const submitBtn = document.getElementById('reset-submit');
            const statusEl = document.getElementById('reset-status');

            if (emailNotice) emailNotice.textContent = `Resetting password for ${email}`;
            bindStrengthMeter(passInput, strengthMeter);

            if (passInput) passInput.addEventListener('input', () => setFieldError(passInput, 'error-reset-password', ''));
            if (confirmInput) confirmInput.addEventListener('input', () => setFieldError(confirmInput, 'error-reset-confirm', ''));

            if (form) {
                form.addEventListener('submit', async (event) => {
                    event.preventDefault();
                    setFormStatus(statusEl, '');

                    const newPass = passInput ? passInput.value : '';
                    const confirm = confirmInput ? confirmInput.value : '';
                    const strength = evaluatePasswordStrength(newPass);

                    if (!strength.checks.length || strength.score < 2) {
                        setFieldError(passInput, 'error-reset-password', 'Choose a stronger password (at least 8 characters with letters and numbers).');
                        return;
                    }
                    if (newPass !== confirm) {
                        setFieldError(confirmInput, 'error-reset-confirm', 'Passwords must match.');
                        return;
                    }

                    setButtonLoading(submitBtn, true, 'UPDATING PASSWORD...');
                    try {
                        await confirmPasswordReset(auth, oobCode, newPass);
                        setFormStatus(statusEl, 'Your password has been updated. Redirecting to sign in...', 'success');
                        setTimeout(() => {
                            window.location.href = 'login.html?reset=1';
                        }, 1200);
                    } catch (err) {
                        setFormStatus(statusEl, mapAuthError(err), 'error');
                        setButtonLoading(submitBtn, false);
                    }
                });
            }
        } catch (err) {
            showOnly(invalidSection);
            if (invalidMsg) invalidMsg.textContent = mapAuthError(err);
        }
        return;
    }

    // No valid action code present — show honest guidance instead of dead screen
    showOnly(invalidSection);
    if (invalidMsg) {
        invalidMsg.textContent = 'No active password recovery or email verification token was found in this URL. Request a fresh link if you need access.';
    }
}

/* ----------------------------------------------------------
   PAGE CONTROLLER: CUSTOMER ACCOUNT DASHBOARD (account.html)
---------------------------------------------------------- */
function initAccountDashboard() {
    const shell = document.getElementById('account-dashboard');
    if (!shell) return;

    const gateEl = document.getElementById('account-auth-gate');
    const contentEl = document.getElementById('account-content');
    const firstNameEl = document.getElementById('acct-first-name');
    const memberEmailEl = document.getElementById('acct-member-email');
    const verifyBanner = document.getElementById('acct-verify-banner');
    const verifyStatusBadge = document.getElementById('acct-verify-badge');
    const resendVerifyBtn = document.getElementById('acct-resend-verify');
    const refreshVerifyBtn = document.getElementById('acct-refresh-verify');
    const verifyBannerMsg = document.getElementById('acct-verify-msg');
    const signOutBtns = document.querySelectorAll('[data-signout-btn]');

    const validTabs = ['overview', 'orders', 'wishlist', 'profile', 'addresses', 'settings', 'security'];
    const params = new URLSearchParams(window.location.search);
    let activeTab = validTabs.includes(params.get('tab')) ? params.get('tab') : 'overview';

    let cachedAddresses = [];
    let editingAddressId = null;

    function switchTab(tabName) {
        if (!validTabs.includes(tabName)) tabName = 'overview';
        activeTab = tabName;

        document.querySelectorAll('[data-acct-tab]').forEach((btn) => {
            const match = btn.getAttribute('data-acct-tab') === tabName;
            btn.classList.toggle('is-active', match);
            btn.setAttribute('aria-selected', match ? 'true' : 'false');
        });

        document.querySelectorAll('[data-acct-panel]').forEach((panel) => {
            const match = panel.getAttribute('data-acct-panel') === tabName;
            panel.hidden = !match;
        });

        const url = new URL(window.location.href);
        url.searchParams.set('tab', tabName);
        window.history.replaceState({}, '', url.toString());
    }

    document.querySelectorAll('[data-acct-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            switchTab(btn.getAttribute('data-acct-tab'));
        });
    });

    document.querySelectorAll('[data-acct-jump]').forEach((btn) => {
        btn.addEventListener('click', () => {
            switchTab(btn.getAttribute('data-acct-jump'));
        });
    });

    signOutBtns.forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!auth) return;
            await signOut(auth);
            window.location.href = 'login.html';
        });
    });

    if (resendVerifyBtn) {
        resendVerifyBtn.addEventListener('click', async () => {
            if (!auth || !auth.currentUser) return;
            const remaining = getRemainingCooldown(RESEND_COOLDOWN_KEY);
            if (remaining > 0) {
                setFormStatus(verifyBannerMsg, `Wait ${remaining}s before sending another verification email.`, 'notice');
                return;
            }
            setButtonLoading(resendVerifyBtn, true, 'SENDING...');
            try {
                await sendEmailVerification(auth.currentUser, {
                    url: buildActionUrl('login.html?verified=1')
                });
                startCooldown(RESEND_COOLDOWN_KEY);
                setFormStatus(verifyBannerMsg, 'Verification email sent. Check your inbox and spam folder.', 'success');
            } catch (err) {
                setFormStatus(verifyBannerMsg, mapAuthError(err), 'error');
            } finally {
                setButtonLoading(resendVerifyBtn, false);
            }
        });
    }

    if (refreshVerifyBtn) {
        refreshVerifyBtn.addEventListener('click', async () => {
            if (!auth || !auth.currentUser) return;
            setButtonLoading(refreshVerifyBtn, true, 'CHECKING...');
            try {
                await auth.currentUser.reload();
                await auth.currentUser.getIdToken(true);
                if (auth.currentUser.emailVerified) {
                    setFormStatus(verifyBannerMsg, 'Email verified! Loading your synced account data...', 'success');
                    await hydrateAccountData(auth.currentUser);
                } else {
                    setFormStatus(verifyBannerMsg, 'Email is still unverified. Click the link in your email first.', 'notice');
                }
            } catch (err) {
                setFormStatus(verifyBannerMsg, mapAuthError(err), 'error');
            } finally {
                setButtonLoading(refreshVerifyBtn, false);
            }
        });
    }

    /* ----- Wishlist Tab Renderer ----- */
    function renderDashboardWishlist(ids) {
        const grid = document.getElementById('acct-wishlist-grid');
        const overviewCount = document.getElementById('ov-wishlist-count');
        const catalog = window.AESTYLIA_PRODUCTS || [];
        const bridge = getAppBridge();
        const formatPrice = bridge && typeof bridge.formatPrice === 'function'
            ? bridge.formatPrice
            : (v) => '₹' + Number(v || 0).toLocaleString('en-IN');

        if (overviewCount) {
            overviewCount.textContent = `${ids.length} ${ids.length === 1 ? 'Piece' : 'Pieces'}`;
        }
        if (!grid) return;
        grid.innerHTML = '';

        const matched = ids
            .map((id) => catalog.find((p) => p.id === id))
            .filter(Boolean);

        if (matched.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'acct-empty-state';
            empty.innerHTML =
                '<p class="eyebrow">WISHLIST</p>' +
                '<h3>NOTHING SAVED YET.</h3>' +
                '<p>Discover pieces worth keeping.</p>' +
                '<a href="shop.html" class="btn btn-primary">EXPLORE THE COLLECTION <span class="btn-arrow" aria-hidden="true">↗</span></a>';
            grid.appendChild(empty);
            return;
        }

        matched.forEach((prod) => {
            const card = document.createElement('article');
            card.className = 'acct-wishlist-card';

            const mediaLink = document.createElement('a');
            mediaLink.href = `product.html?id=${encodeURIComponent(prod.id)}`;
            mediaLink.className = 'acct-wishlist-media';
            const img = document.createElement('img');
            img.src = prod.image;
            img.alt = prod.imageAlt;
            mediaLink.appendChild(img);

            const body = document.createElement('div');
            body.className = 'acct-wishlist-body';

            const eyebrow = document.createElement('p');
            eyebrow.className = 'eyebrow';
            eyebrow.textContent = `${prod.index} · ${prod.collectionLabel}`;

            const titleRow = document.createElement('div');
            titleRow.className = 'acct-wishlist-title-row';
            const h4 = document.createElement('h4');
            const titleLink = document.createElement('a');
            titleLink.href = `product.html?id=${encodeURIComponent(prod.id)}`;
            titleLink.textContent = prod.name;
            h4.appendChild(titleLink);
            const price = document.createElement('span');
            price.className = 'tabular';
            price.textContent = formatPrice(prod.price);
            titleRow.append(h4, price);

            const sizeRow = document.createElement('div');
            sizeRow.className = 'acct-wishlist-controls';
            const sizeLabel = document.createElement('label');
            sizeLabel.className = 'sr-only';
            sizeLabel.textContent = `Size for ${prod.name}`;
            const sizeSelect = document.createElement('select');
            sizeSelect.className = 'sort-select acct-size-select';
            sizeSelect.setAttribute('aria-label', `Select size for ${prod.name}`);
            (prod.sizes || VALID_SIZES).forEach((s) => {
                const opt = document.createElement('option');
                opt.value = s;
                opt.textContent = `Size ${s}`;
                sizeSelect.appendChild(opt);
            });

            const moveBtn = document.createElement('button');
            moveBtn.type = 'button';
            moveBtn.className = 'btn btn-primary acct-btn-sm';
            moveBtn.textContent = 'MOVE TO BAG';
            moveBtn.addEventListener('click', async () => {
                if (bridge && typeof bridge.addItemToBag === 'function') {
                    bridge.addItemToBag(prod.id, sizeSelect.value, 1);
                }
                const next = getLocalWishlist().filter((x) => x !== prod.id);
                saveLocalWishlist(next);
                await setCloudWishlistItem(prod.id, false);
                renderDashboardWishlist(next);
            });

            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'btn btn-outline-dark acct-btn-sm';
            removeBtn.textContent = 'REMOVE';
            removeBtn.addEventListener('click', async () => {
                const next = getLocalWishlist().filter((x) => x !== prod.id);
                saveLocalWishlist(next);
                await setCloudWishlistItem(prod.id, false);
                showToast('REMOVED FROM WISHLIST', prod.name);
                renderDashboardWishlist(next);
            });

            sizeRow.append(sizeSelect, moveBtn, removeBtn);
            body.append(eyebrow, titleRow, sizeRow);
            card.append(mediaLink, body);
            grid.appendChild(card);
        });
    }

    /* ----- Orders Tab Renderer (Real Only; Never Fake) ----- */
    let cachedOrders = [];
    let ordersControlsWired = false;
    const orderModal = document.getElementById('acct-order-modal');
    const orderBackdrop = document.getElementById('acct-order-backdrop');
    const orderModalClose = document.getElementById('acct-order-modal-close');
    const orderModalStatus = document.getElementById('acct-order-modal-status');
    const orderModalTitle = document.getElementById('acct-order-modal-title');
    const orderModalBody = document.getElementById('acct-order-modal-body');
    const orderModalActions = document.getElementById('acct-order-modal-actions');

    function closeOrderModal() {
        if (orderModal) {
            orderModal.classList.remove('is-open');
            orderModal.hidden = true;
        }
        if (orderBackdrop) orderBackdrop.classList.remove('is-open');
    }

    function toExportableOrder(ord) {
        const total = typeof ord.total === 'number' ? ord.total : Number(ord.subtotal || 0);
        const subtotal = typeof ord.subtotal === 'number' ? ord.subtotal : total;
        return {
            order_number: ord.order_number || ord.id,
            created_at_display: formatDate(ord.created_at),
            status: ord.status || 'pending',
            payment_method: ord.payment_method || 'whatsapp_inquiry',
            items_summary: ord.items_summary || '',
            subtotal,
            discount_amount: typeof ord.discount_amount === 'number' ? ord.discount_amount : 0,
            promo_code: ord.promo_code || '',
            total,
            shipping_name: ord.shipping_name || '',
            shipping_phone: ord.shipping_phone || '',
            shipping_email: ord.shipping_email || '',
            shipping_address: ord.shipping_address || ''
        };
    }

    function handleReorderOrder(ord) {
        if (window.AESTYLIA_APP && typeof window.AESTYLIA_APP.reorderSummaryToBag === 'function') {
            const added = window.AESTYLIA_APP.reorderSummaryToBag(ord.items_summary || '');
            if (added > 0) {
                return;
            }
        }
        window.location.href = 'shop.html';
    }

    function openOrderModal(ord) {
        if (!orderModal || !orderModalBody) return;
        const orderRef = ord.order_number || ord.id;
        const statusText = String(ord.status || 'pending').toUpperCase();
        if (orderModalStatus) orderModalStatus.textContent = statusText;
        if (orderModalTitle) orderModalTitle.textContent = `ORDER #${orderRef}`;

        orderModalBody.innerHTML = '';
        const rows = [
            ['PLACED ON', formatDate(ord.created_at)],
            ['PAYMENT CHANNEL', String(ord.payment_method || 'whatsapp_inquiry').replace(/_/g, ' ').toUpperCase()],
            ['ITEMS', ord.items_summary || 'See order confirmation reference'],
            ['TOTAL', `${ord.currency || '₹'}${(typeof ord.total === 'number' ? ord.total : Number(ord.subtotal || 0)).toLocaleString('en-IN')}${ord.promo_code ? ` (Promo: ${ord.promo_code})` : ''}`],
            ['RECIPIENT', [ord.shipping_name, ord.shipping_phone, ord.shipping_email].filter(Boolean).join(' · ') || '—'],
            ['DELIVERY ADDRESS', ord.shipping_address || '—']
        ];

        rows.forEach(([label, value]) => {
            const row = document.createElement('div');
            const dt = document.createElement('p');
            dt.className = 'eyebrow';
            dt.textContent = label;
            const dd = document.createElement('p');
            dd.style.marginTop = '4px';
            dd.style.color = 'var(--black)';
            dd.textContent = value;
            row.append(dt, dd);
            orderModalBody.appendChild(row);
        });

        if (orderModalActions) {
            orderModalActions.innerHTML = '';

            const reorderBtn = document.createElement('button');
            reorderBtn.type = 'button';
            reorderBtn.className = 'btn btn-primary acct-btn-sm';
            reorderBtn.textContent = 'REORDER TO BAG';
            reorderBtn.addEventListener('click', () => {
                handleReorderOrder(ord);
                closeOrderModal();
            });

            const dlBtn = document.createElement('button');
            dlBtn.type = 'button';
            dlBtn.className = 'btn btn-outline-dark acct-btn-sm';
            dlBtn.textContent = 'DOWNLOAD .TXT';
            dlBtn.addEventListener('click', () => {
                if (window.AESTYLIA_PAYMENT && typeof window.AESTYLIA_PAYMENT.downloadOrderSummaryText === 'function') {
                    window.AESTYLIA_PAYMENT.downloadOrderSummaryText(toExportableOrder(ord));
                }
            });

            const printBtn = document.createElement('button');
            printBtn.type = 'button';
            printBtn.className = 'acct-inline-link';
            printBtn.textContent = 'PRINT RECEIPT';
            printBtn.addEventListener('click', () => window.print());

            const supportLink = document.createElement('a');
            supportLink.className = 'acct-inline-link';
            supportLink.href = `contact.html?order=${encodeURIComponent(orderRef)}`;
            supportLink.textContent = 'ORDER SUPPORT ↗';

            orderModalActions.append(reorderBtn, dlBtn, printBtn, supportLink);
        }

        orderModal.hidden = false;
        requestAnimationFrame(() => {
            orderModal.classList.add('is-open');
            if (orderBackdrop) orderBackdrop.classList.add('is-open');
        });
    }

    function drawOrdersList() {
        const listEl = document.getElementById('acct-orders-list');
        const toolbarEl = document.getElementById('acct-orders-toolbar');
        const showingEl = document.getElementById('acct-orders-showing');
        const filterEl = document.getElementById('acct-orders-filter');
        if (!listEl) return;

        listEl.innerHTML = '';
        if (cachedOrders.length === 0) {
            if (toolbarEl) toolbarEl.hidden = true;
            const empty = document.createElement('div');
            empty.className = 'acct-empty-state';
            empty.innerHTML =
                '<p class="eyebrow">ORDER HISTORY</p>' +
                '<h3>NO ORDERS YET.</h3>' +
                '<p>Your next favourite piece is waiting.</p>' +
                '<a href="shop.html" class="btn btn-primary">SHOP NOW <span class="btn-arrow" aria-hidden="true">↗</span></a>';
            listEl.appendChild(empty);
            return;
        }

        if (toolbarEl) toolbarEl.hidden = false;
        const statusFilter = filterEl ? filterEl.value : 'all';
        const filtered = statusFilter === 'all'
            ? cachedOrders
            : cachedOrders.filter((o) => String(o.status || 'pending').toLowerCase() === statusFilter);

        if (showingEl) {
            showingEl.textContent = statusFilter === 'all'
                ? `${cachedOrders.length} ${cachedOrders.length === 1 ? 'ORDER' : 'ORDERS'}`
                : `SHOWING ${filtered.length} OF ${cachedOrders.length} ORDERS`;
        }

        if (filtered.length === 0) {
            const emptyFilter = document.createElement('div');
            emptyFilter.className = 'acct-empty-state';
            const ey = document.createElement('p');
            ey.className = 'eyebrow';
            ey.textContent = 'FILTERED ORDERS';
            const h3 = document.createElement('h3');
            h3.textContent = 'NO MATCHING ORDERS.';
            const p = document.createElement('p');
            p.textContent = `No orders currently have status "${statusFilter.toUpperCase()}".`;
            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = 'btn btn-outline-dark';
            resetBtn.textContent = 'SHOW ALL ORDERS';
            resetBtn.addEventListener('click', () => {
                if (filterEl) filterEl.value = 'all';
                drawOrdersList();
            });
            emptyFilter.append(ey, h3, p, resetBtn);
            listEl.appendChild(emptyFilter);
            return;
        }

        filtered.forEach((ord) => {
            const orderRef = ord.order_number || ord.id;
            const card = document.createElement('article');
            card.className = 'acct-order-card';

            const top = document.createElement('div');
            top.className = 'acct-order-top';
            const num = document.createElement('strong');
            num.textContent = `ORDER #${orderRef}`;
            const status = document.createElement('span');
            status.className = 'eyebrow';
            status.textContent = String(ord.status || 'pending').toUpperCase();
            top.append(num, status);

            const meta = document.createElement('div');
            meta.className = 'acct-order-meta';
            const dateSpan = document.createElement('span');
            dateSpan.textContent = `Placed ${formatDate(ord.created_at)}`;
            const amount = typeof ord.total === 'number' ? ord.total : Number(ord.subtotal || 0);
            const totalSpan = document.createElement('strong');
            totalSpan.className = 'tabular';
            totalSpan.textContent = `${ord.currency || '₹'}${amount.toLocaleString('en-IN')}`;
            meta.append(dateSpan, totalSpan);

            card.append(top, meta);

            if (ord.items_summary) {
                const summaryP = document.createElement('p');
                summaryP.style.fontSize = '13px';
                summaryP.style.marginTop = '8px';
                summaryP.style.color = 'var(--charcoal)';
                summaryP.textContent = ord.items_summary;
                card.appendChild(summaryP);
            }

            if (ord.shipping_address) {
                const addrP = document.createElement('p');
                addrP.style.fontSize = '12px';
                addrP.style.marginTop = '4px';
                addrP.style.color = 'var(--grey)';
                addrP.textContent = `Deliver to: ${ord.shipping_name || ''} — ${ord.shipping_address}`;
                card.appendChild(addrP);
            }

            const actions = document.createElement('div');
            actions.className = 'acct-order-actions';

            const detailsBtn = document.createElement('button');
            detailsBtn.type = 'button';
            detailsBtn.className = 'btn btn-outline-dark acct-btn-sm';
            detailsBtn.textContent = 'VIEW DETAILS';
            detailsBtn.addEventListener('click', () => openOrderModal(ord));

            const reorderBtn = document.createElement('button');
            reorderBtn.type = 'button';
            reorderBtn.className = 'btn btn-primary acct-btn-sm';
            reorderBtn.textContent = 'REORDER TO BAG';
            reorderBtn.addEventListener('click', () => handleReorderOrder(ord));

            const dlBtn = document.createElement('button');
            dlBtn.type = 'button';
            dlBtn.className = 'acct-inline-link';
            dlBtn.textContent = 'DOWNLOAD .TXT';
            dlBtn.addEventListener('click', () => {
                if (window.AESTYLIA_PAYMENT && typeof window.AESTYLIA_PAYMENT.downloadOrderSummaryText === 'function') {
                    window.AESTYLIA_PAYMENT.downloadOrderSummaryText(toExportableOrder(ord));
                }
            });

            const supportLink = document.createElement('a');
            supportLink.className = 'acct-inline-link';
            supportLink.href = `contact.html?order=${encodeURIComponent(orderRef)}`;
            supportLink.textContent = 'SUPPORT ↗';

            actions.append(detailsBtn, reorderBtn, dlBtn, supportLink);
            card.appendChild(actions);
            listEl.appendChild(card);
        });
    }

    if (!ordersControlsWired) {
        ordersControlsWired = true;
        const filterEl = document.getElementById('acct-orders-filter');
        if (filterEl) filterEl.addEventListener('change', drawOrdersList);
        if (orderModalClose) orderModalClose.addEventListener('click', closeOrderModal);
        if (orderBackdrop) orderBackdrop.addEventListener('click', closeOrderModal);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && orderModal && !orderModal.hidden) {
                closeOrderModal();
            }
        });
    }

    async function renderOrders(user) {
        const listEl = document.getElementById('acct-orders-list');
        const ovCount = document.getElementById('ov-orders-count');
        if (!listEl) return;

        let orders = [];
        if (db && user && user.emailVerified) {
            const path = `users/${user.uid}/orders`;
            try {
                const q = query(collection(db, 'users', user.uid, 'orders'), where('user_id', '==', user.uid));
                const snap = await getDocs(q);
                snap.forEach((d) => orders.push({ id: d.id, ...d.data() }));
            } catch (err) {
                handleFirestoreError(err, OperationType.LIST, path);
            }
        }

        orders.sort((a, b) => {
            const ta = a.created_at && typeof a.created_at.toMillis === 'function' ? a.created_at.toMillis() : 0;
            const tb = b.created_at && typeof b.created_at.toMillis === 'function' ? b.created_at.toMillis() : 0;
            return tb - ta;
        });

        cachedOrders = orders;
        if (ovCount) ovCount.textContent = `${orders.length} ${orders.length === 1 ? 'Order' : 'Orders'}`;
        drawOrdersList();
    }

    /* ----- Addresses Tab Renderer & CRUD ----- */
    async function loadAddresses(user) {
        const listEl = document.getElementById('acct-addresses-list');
        const ovCount = document.getElementById('ov-addresses-count');
        if (!listEl) return;

        cachedAddresses = [];
        if (db && user && user.emailVerified) {
            const colPath = `users/${user.uid}/addresses`;
            try {
                const q = query(collection(db, 'users', user.uid, 'addresses'), where('user_id', '==', user.uid));
                const snap = await getDocs(q);
                snap.forEach((d) => cachedAddresses.push({ id: d.id, ...d.data() }));
                cachedAddresses.sort((a, b) => Number(b.is_default) - Number(a.is_default));
            } catch (err) {
                handleFirestoreError(err, OperationType.LIST, colPath);
            }
        }

        if (ovCount) ovCount.textContent = `${cachedAddresses.length} Saved`;
        listEl.innerHTML = '';

        if (user && !user.emailVerified) {
            const locked = document.createElement('div');
            locked.className = 'acct-empty-state';
            locked.innerHTML =
                '<p class="eyebrow">EMAIL VERIFICATION REQUIRED</p>' +
                '<h3>VERIFY TO SAVE ADDRESSES.</h3>' +
                '<p>Confirm your email address using the banner above to manage saved delivery addresses.</p>';
            listEl.appendChild(locked);
            return;
        }

        if (cachedAddresses.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'acct-empty-state';
            empty.innerHTML =
                '<p class="eyebrow">ADDRESS BOOK</p>' +
                '<h3>NO SAVED ADDRESSES.</h3>' +
                '<p>Add a primary or studio address for faster future checkouts.</p>';
            listEl.appendChild(empty);
            return;
        }

        cachedAddresses.forEach((addr) => {
            const card = document.createElement('article');
            card.className = `acct-address-card${addr.is_default ? ' is-default' : ''}`;

            const head = document.createElement('div');
            head.className = 'acct-address-head';
            const labelEl = document.createElement('strong');
            labelEl.textContent = addr.label || 'Address';
            head.appendChild(labelEl);

            if (addr.is_default) {
                const defTag = document.createElement('span');
                defTag.className = 'acct-default-tag';
                defTag.textContent = 'DEFAULT';
                head.appendChild(defTag);
            }

            const lines = document.createElement('div');
            lines.className = 'acct-address-lines';
            [
                addr.full_name,
                addr.address_line_1,
                addr.address_line_2,
                `${addr.city}, ${addr.state} ${addr.postal_code}`,
                addr.country,
                `Phone: ${addr.phone}`
            ].filter(Boolean).forEach((line) => {
                const p = document.createElement('p');
                p.textContent = line;
                lines.appendChild(p);
            });

            const actions = document.createElement('div');
            actions.className = 'acct-address-actions';

            if (!addr.is_default) {
                const setDefBtn = document.createElement('button');
                setDefBtn.type = 'button';
                setDefBtn.className = 'acct-inline-link';
                setDefBtn.textContent = 'SET AS DEFAULT';
                setDefBtn.addEventListener('click', async () => {
                    await setDefaultAddress(user, addr.id);
                });
                actions.appendChild(setDefBtn);
            }

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'acct-inline-link';
            editBtn.textContent = 'EDIT';
            editBtn.addEventListener('click', () => openAddressForm(addr));
            actions.appendChild(editBtn);

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'acct-inline-link is-danger';
            delBtn.textContent = 'DELETE';

            const confirmWrap = document.createElement('span');
            confirmWrap.className = 'acct-inline-confirm';
            confirmWrap.hidden = true;
            const confirmText = document.createElement('span');
            confirmText.textContent = 'Confirm delete?';
            const confirmYes = document.createElement('button');
            confirmYes.type = 'button';
            confirmYes.className = 'acct-inline-link is-danger';
            confirmYes.textContent = 'YES, DELETE';
            const confirmNo = document.createElement('button');
            confirmNo.type = 'button';
            confirmNo.className = 'acct-inline-link';
            confirmNo.textContent = 'CANCEL';
            confirmWrap.append(confirmText, confirmYes, confirmNo);

            delBtn.addEventListener('click', () => {
                delBtn.hidden = true;
                confirmWrap.hidden = false;
            });
            confirmNo.addEventListener('click', () => {
                confirmWrap.hidden = true;
                delBtn.hidden = false;
            });
            confirmYes.addEventListener('click', async () => {
                await deleteAddressRecord(user, addr.id);
            });

            actions.append(delBtn, confirmWrap);
            card.append(head, lines, actions);
            listEl.appendChild(card);
        });
    }

    async function setDefaultAddress(user, targetId) {
        if (!db || !user || !user.emailVerified) return;
        const path = `users/${user.uid}/addresses/${targetId}`;
        try {
            const batch = writeBatch(db);
            cachedAddresses.forEach((addr) => {
                if (addr.id === targetId || addr.is_default) {
                    const ref = doc(db, 'users', user.uid, 'addresses', addr.id);
                    batch.update(ref, {
                        is_default: addr.id === targetId,
                        updated_at: serverTimestamp()
                    });
                }
            });
            await batch.commit();
            showToast('ADDRESS UPDATED', 'Default delivery address updated.');
            await loadAddresses(user);
        } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, path);
        }
    }

    async function deleteAddressRecord(user, addressId) {
        if (!db || !user || !user.emailVerified) return;
        const path = `users/${user.uid}/addresses/${addressId}`;
        try {
            await deleteDoc(doc(db, 'users', user.uid, 'addresses', addressId));
            showToast('ADDRESS REMOVED', 'Saved address deleted.');
            await loadAddresses(user);
        } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, path);
        }
    }

    const addrFormWrap = document.getElementById('acct-address-form-wrap');
    const addrForm = document.getElementById('acct-address-form');
    const addrFormTitle = document.getElementById('acct-address-form-title');
    const addrNewBtn = document.getElementById('acct-new-address-btn');
    const addrCancelBtn = document.getElementById('acct-address-cancel');
    const addrStatusEl = document.getElementById('acct-address-status');

    function openAddressForm(existing = null) {
        if (!addrFormWrap || !addrForm) return;
        editingAddressId = existing ? existing.id : null;
        if (addrFormTitle) addrFormTitle.textContent = existing ? 'EDIT ADDRESS' : 'ADD NEW ADDRESS';
        setFormStatus(addrStatusEl, '');

        const fields = {
            label: document.getElementById('addr-label'),
            fullName: document.getElementById('addr-fullname'),
            phone: document.getElementById('addr-phone'),
            line1: document.getElementById('addr-line1'),
            line2: document.getElementById('addr-line2'),
            city: document.getElementById('addr-city'),
            state: document.getElementById('addr-state'),
            postal: document.getElementById('addr-postal'),
            country: document.getElementById('addr-country'),
            isDefault: document.getElementById('addr-default')
        };

        if (fields.label) fields.label.value = existing ? (existing.label || '') : 'Home';
        if (fields.fullName) fields.fullName.value = existing ? (existing.full_name || '') : (currentUser?.displayName || '');
        if (fields.phone) fields.phone.value = existing ? (existing.phone || '') : (currentProfile?.phone || '');
        if (fields.line1) fields.line1.value = existing ? (existing.address_line_1 || '') : '';
        if (fields.line2) fields.line2.value = existing ? (existing.address_line_2 || '') : '';
        if (fields.city) fields.city.value = existing ? (existing.city || '') : '';
        if (fields.state) fields.state.value = existing ? (existing.state || '') : '';
        if (fields.postal) fields.postal.value = existing ? (existing.postal_code || '') : '';
        if (fields.country) fields.country.value = existing ? (existing.country || '') : 'India';
        if (fields.isDefault) fields.isDefault.checked = existing ? Boolean(existing.is_default) : cachedAddresses.length === 0;

        addrFormWrap.hidden = false;
        if (fields.label) fields.label.focus();
    }

    if (addrNewBtn) {
        addrNewBtn.addEventListener('click', () => {
            if (!currentUser || !currentUser.emailVerified) {
                setFormStatus(addrStatusEl, 'Verify your email address first to save addresses.', 'error');
                if (addrFormWrap) addrFormWrap.hidden = false;
                return;
            }
            openAddressForm(null);
        });
    }

    if (addrCancelBtn && addrFormWrap) {
        addrCancelBtn.addEventListener('click', () => {
            addrFormWrap.hidden = true;
            editingAddressId = null;
        });
    }

    if (addrForm) {
        addrForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!db || !currentUser || !currentUser.emailVerified) {
                setFormStatus(addrStatusEl, 'Please verify your email address before saving addresses.', 'error');
                return;
            }

            const label = (document.getElementById('addr-label')?.value || '').trim();
            const fullName = (document.getElementById('addr-fullname')?.value || '').trim();
            const phone = (document.getElementById('addr-phone')?.value || '').trim();
            const line1 = (document.getElementById('addr-line1')?.value || '').trim();
            const line2 = (document.getElementById('addr-line2')?.value || '').trim();
            const city = (document.getElementById('addr-city')?.value || '').trim();
            const state = (document.getElementById('addr-state')?.value || '').trim();
            const postal = (document.getElementById('addr-postal')?.value || '').trim();
            const country = (document.getElementById('addr-country')?.value || '').trim();
            const makeDefault = Boolean(document.getElementById('addr-default')?.checked);

            if (label.length < 1 || label.length > 40) return setFormStatus(addrStatusEl, 'Label must be 1–40 characters.', 'error');
            if (fullName.length < 2 || fullName.length > 100) return setFormStatus(addrStatusEl, 'Full name must be 2–100 characters.', 'error');
            if (phone.length < 6 || phone.length > 24) return setFormStatus(addrStatusEl, 'Please enter a valid phone number (6–24 characters).', 'error');
            if (line1.length < 4 || line1.length > 160) return setFormStatus(addrStatusEl, 'Address Line 1 must be 4–160 characters.', 'error');
            if (line2.length > 160) return setFormStatus(addrStatusEl, 'Address Line 2 cannot exceed 160 characters.', 'error');
            if (city.length < 2 || city.length > 80) return setFormStatus(addrStatusEl, 'Please enter a valid city.', 'error');
            if (state.length < 2 || state.length > 80) return setFormStatus(addrStatusEl, 'Please enter a valid state or region.', 'error');
            if (postal.length < 3 || postal.length > 20) return setFormStatus(addrStatusEl, 'Please enter a valid postal code.', 'error');
            if (country.length < 2 || country.length > 80) return setFormStatus(addrStatusEl, 'Please enter a valid country.', 'error');

            const saveBtn = document.getElementById('acct-address-save');
            setButtonLoading(saveBtn, true, 'SAVING...');
            setFormStatus(addrStatusEl, '');

            const addressId = editingAddressId || `addr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
            const addrPath = `users/${currentUser.uid}/addresses/${addressId}`;

            try {
                await ensureUserProfile(currentUser);
                const batch = writeBatch(db);

                if (makeDefault) {
                    cachedAddresses.forEach((other) => {
                        if (other.id !== addressId && other.is_default) {
                            batch.update(doc(db, 'users', currentUser.uid, 'addresses', other.id), {
                                is_default: false,
                                updated_at: serverTimestamp()
                            });
                        }
                    });
                }

                const ref = doc(db, 'users', currentUser.uid, 'addresses', addressId);
                if (editingAddressId) {
                    batch.update(ref, {
                        label,
                        full_name: fullName,
                        phone,
                        address_line_1: line1,
                        address_line_2: line2,
                        city,
                        state,
                        postal_code: postal,
                        country,
                        is_default: makeDefault,
                        updated_at: serverTimestamp()
                    });
                } else {
                    batch.set(ref, {
                        user_id: currentUser.uid,
                        label,
                        full_name: fullName,
                        phone,
                        address_line_1: line1,
                        address_line_2: line2,
                        city,
                        state,
                        postal_code: postal,
                        country,
                        is_default: makeDefault,
                        created_at: serverTimestamp(),
                        updated_at: serverTimestamp()
                    });
                }

                await batch.commit();
                addrForm.reset();
                addrFormWrap.hidden = true;
                editingAddressId = null;
                showToast('ADDRESS SAVED', `${label} added to your address book.`);
                await loadAddresses(currentUser);
            } catch (err) {
                setFormStatus(addrStatusEl, mapAuthError(err), 'error');
                handleFirestoreError(err, editingAddressId ? OperationType.UPDATE : OperationType.CREATE, addrPath);
            } finally {
                setButtonLoading(saveBtn, false);
            }
        });
    }

    /* ----- Profile Form ----- */
    const profileForm = document.getElementById('acct-profile-form');
    const profNameInput = document.getElementById('prof-name');
    const profEmailInput = document.getElementById('prof-email');
    const profPhoneInput = document.getElementById('prof-phone');
    const profMarketingInput = document.getElementById('prof-marketing-optin');
    const profVerifyText = document.getElementById('prof-verify-text');
    const profStatusEl = document.getElementById('acct-profile-status');

    function renderActivityFeed() {
        const listEl = document.getElementById('acct-activity-list');
        if (!listEl) return;
        const bridge = getAppBridge();
        const items = bridge && typeof bridge.getActivityLog === 'function' ? bridge.getActivityLog() : [];
        if (!items.length) {
            listEl.innerHTML = '<p style="font-size:13px; color:var(--grey);">No recent storefront notifications or wardrobe actions recorded yet.</p>';
            return;
        }
        listEl.innerHTML = '';
        items.forEach((entry) => {
            const row = document.createElement('div');
            row.className = 'acct-activity-item';
            const copy = document.createElement('div');
            const strong = document.createElement('strong');
            strong.textContent = entry.title || 'Activity';
            const desc = document.createElement('span');
            desc.textContent = entry.detail ? ` — ${entry.detail}` : '';
            const meta = document.createElement('span');
            meta.className = 'acct-activity-meta';
            meta.textContent = entry.timestamp || '';
            copy.append(strong, desc, meta);

            const disBtn = document.createElement('button');
            disBtn.type = 'button';
            disBtn.className = 'acct-activity-dismiss';
            disBtn.setAttribute('aria-label', 'Dismiss notification');
            disBtn.textContent = '×';
            disBtn.addEventListener('click', () => {
                if (bridge && typeof bridge.dismissActivityItem === 'function') {
                    bridge.dismissActivityItem(entry.id);
                    renderActivityFeed();
                }
            });
            row.append(copy, disBtn);
            listEl.appendChild(row);
        });
    }

    const activityClearBtn = document.getElementById('acct-activity-clear');
    if (activityClearBtn) {
        activityClearBtn.addEventListener('click', () => {
            const bridge = getAppBridge();
            if (bridge && typeof bridge.clearActivityLog === 'function') {
                bridge.clearActivityLog();
                renderActivityFeed();
                showToast('ACTIVITY CLEARED', 'Notification feed reset.');
            }
        });
    }
    window.addEventListener('aestylia:activity-changed', renderActivityFeed);

    if (profileForm) {
        profileForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!currentUser) return;
            setFormStatus(profStatusEl, '');

            const fullName = profNameInput ? profNameInput.value.trim() : '';
            const phone = profPhoneInput ? profPhoneInput.value.trim() : '';
            const marketingOptIn = Boolean(profMarketingInput && profMarketingInput.checked);
            if (fullName.length < 1 || fullName.length > 100) {
                setFormStatus(profStatusEl, 'Please enter your name (1–100 characters).', 'error');
                return;
            }
            if (phone.length > 24) {
                setFormStatus(profStatusEl, 'Phone number cannot exceed 24 characters.', 'error');
                return;
            }

            const saveBtn = document.getElementById('prof-save-btn');
            setButtonLoading(saveBtn, true, 'SAVING...');
            try {
                await updateProfile(currentUser, { displayName: fullName });
                if (db && currentUser.emailVerified) {
                    const userPath = `users/${currentUser.uid}`;
                    await ensureUserProfile(currentUser, { fullName, phone, marketingOptIn });
                    try {
                        await updateDoc(doc(db, 'users', currentUser.uid), {
                            full_name: fullName,
                            phone,
                            marketing_opt_in: marketingOptIn,
                            updated_at: serverTimestamp()
                        });
                        if (currentProfile) {
                            currentProfile.full_name = fullName;
                            currentProfile.phone = phone;
                            currentProfile.marketing_opt_in = marketingOptIn;
                        }
                    } catch (fsErr) {
                        handleFirestoreError(fsErr, OperationType.UPDATE, userPath);
                    }
                }
                if (firstNameEl) {
                    firstNameEl.textContent = fullName.split(/\s+/)[0].toUpperCase();
                }
                updateAccountNavUI(currentUser);
                const bridge = getAppBridge();
                if (bridge && typeof bridge.recordActivity === 'function') {
                    bridge.recordActivity('Profile & dispatch preferences updated', marketingOptIn ? 'Release alerts opted in' : 'Release alerts opted out');
                }
                setFormStatus(profStatusEl, 'Profile and dispatch preferences saved.', 'success');
                showToast('PROFILE UPDATED', 'Your account details are up to date.');
            } catch (err) {
                setFormStatus(profStatusEl, mapAuthError(err), 'error');
            } finally {
                setButtonLoading(saveBtn, false);
            }
        });
    }

    const settingsForm = document.getElementById('acct-settings-form');
    const settingsStatusEl = document.getElementById('acct-settings-status');
    const settingsMarketingEl = document.getElementById('settings-marketing-optin');
    if (settingsForm) {
        settingsForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!currentUser) return;
            setFormStatus(settingsStatusEl, '');
            const marketingOptIn = Boolean(settingsMarketingEl && settingsMarketingEl.checked);
            const saveBtn = document.getElementById('settings-save-btn');
            setButtonLoading(saveBtn, true, 'SAVING...');
            try {
                if (db && currentUser.emailVerified) {
                    const userPath = `users/${currentUser.uid}`;
                    await ensureUserProfile(currentUser, { marketingOptIn });
                    try {
                        await updateDoc(doc(db, 'users', currentUser.uid), {
                            marketing_opt_in: marketingOptIn,
                            updated_at: serverTimestamp()
                        });
                        if (currentProfile) currentProfile.marketing_opt_in = marketingOptIn;
                    } catch (fsErr) {
                        handleFirestoreError(fsErr, OperationType.UPDATE, userPath);
                    }
                }
                if (profMarketingInput) profMarketingInput.checked = marketingOptIn;
                const bridge = getAppBridge();
                if (bridge && typeof bridge.recordActivity === 'function') {
                    bridge.recordActivity('Account preferences updated', marketingOptIn ? 'Release alerts opted in' : 'Release alerts opted out');
                }
                setFormStatus(settingsStatusEl, 'Account settings saved.', 'success');
                showToast('SETTINGS SAVED', 'Preferences updated.');
            } catch (err) {
                setFormStatus(settingsStatusEl, mapAuthError(err), 'error');
            } finally {
                setButtonLoading(saveBtn, false);
            }
        });
    }

    /* ----- Account Security Form (Password Change, Recovery, Delete) ----- */
    const changePwForm = document.getElementById('acct-password-form');
    const googlePwNote = document.getElementById('acct-google-security-note');
    const newPwInput = document.getElementById('sec-new-password');
    const curPwInput = document.getElementById('sec-current-password');
    const confPwInput = document.getElementById('sec-confirm-password');
    const secStrengthMeter = document.getElementById('sec-strength');
    const secPwStatus = document.getElementById('acct-password-status');
    const secResetBtn = document.getElementById('sec-send-reset-btn');
    const secResetStatus = document.getElementById('sec-reset-status');
    const deleteTriggerBtn = document.getElementById('acct-delete-trigger');
    const deleteConfirmPanel = document.getElementById('acct-delete-panel');
    const deleteCancelBtn = document.getElementById('acct-delete-cancel');
    const deleteForm = document.getElementById('acct-delete-form');
    const deletePwRow = document.getElementById('acct-delete-pw-row');
    const deletePwInput = document.getElementById('acct-delete-pw');
    const deleteStatusEl = document.getElementById('acct-delete-status');

    bindStrengthMeter(newPwInput, secStrengthMeter);

    if (changePwForm) {
        changePwForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!currentUser || !currentUser.email) return;
            setFormStatus(secPwStatus, '');

            const curPw = curPwInput ? curPwInput.value : '';
            const newPw = newPwInput ? newPwInput.value : '';
            const confPw = confPwInput ? confPwInput.value : '';

            if (!curPw) return setFormStatus(secPwStatus, 'Enter your current password to continue.', 'error');
            const strength = evaluatePasswordStrength(newPw);
            if (!strength.checks.length || strength.score < 2) {
                return setFormStatus(secPwStatus, 'New password must be at least 8 characters with letters and numbers.', 'error');
            }
            if (newPw !== confPw) {
                return setFormStatus(secPwStatus, 'New passwords do not match.', 'error');
            }

            const btn = document.getElementById('sec-password-submit');
            setButtonLoading(btn, true, 'UPDATING...');
            try {
                const credential = EmailAuthProvider.credential(currentUser.email, curPw);
                await reauthenticateWithCredential(currentUser, credential);
                await updatePassword(currentUser, newPw);
                changePwForm.reset();
                setFormStatus(secPwStatus, 'Your password has been updated securely.', 'success');
                showToast('SECURITY UPDATED', 'Password updated successfully.');
            } catch (err) {
                setFormStatus(secPwStatus, mapAuthError(err), 'error');
            } finally {
                setButtonLoading(btn, false);
            }
        });
    }

    if (secResetBtn) {
        secResetBtn.addEventListener('click', async () => {
            if (!auth || !currentUser || !currentUser.email) return;
            const remaining = getRemainingCooldown(RESET_COOLDOWN_KEY);
            if (remaining > 0) {
                setFormStatus(secResetStatus, `Wait ${remaining}s before sending another reset email.`, 'notice');
                return;
            }
            setButtonLoading(secResetBtn, true, 'SENDING...');
            try {
                await sendPasswordResetEmail(auth, currentUser.email, {
                    url: buildActionUrl('login.html?reset=1')
                });
                startCooldown(RESET_COOLDOWN_KEY);
                setFormStatus(secResetStatus, `Password reset link sent to ${currentUser.email}.`, 'success');
            } catch (err) {
                setFormStatus(secResetStatus, mapAuthError(err), 'error');
            } finally {
                setButtonLoading(secResetBtn, false);
            }
        });
    }

    if (deleteTriggerBtn && deleteConfirmPanel) {
        deleteTriggerBtn.addEventListener('click', () => {
            deleteConfirmPanel.hidden = false;
            deleteTriggerBtn.hidden = true;
        });
    }
    if (deleteCancelBtn && deleteConfirmPanel && deleteTriggerBtn) {
        deleteCancelBtn.addEventListener('click', () => {
            deleteConfirmPanel.hidden = true;
            deleteTriggerBtn.hidden = false;
            setFormStatus(deleteStatusEl, '');
        });
    }

    if (deleteForm) {
        deleteForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!currentUser) return;
            setFormStatus(deleteStatusEl, '');

            const delBtn = document.getElementById('acct-delete-confirm-btn');
            setButtonLoading(delBtn, true, 'REMOVING ACCOUNT...');
            try {
                const hasPasswordProvider = (currentUser.providerData || []).some((p) => p.providerId === 'password');
                if (hasPasswordProvider && currentUser.email) {
                    const pw = deletePwInput ? deletePwInput.value : '';
                    if (!pw) {
                        setFormStatus(deleteStatusEl, 'Please enter your current password to confirm account deletion.', 'error');
                        setButtonLoading(delBtn, false);
                        return;
                    }
                    const credential = EmailAuthProvider.credential(currentUser.email, pw);
                    await reauthenticateWithCredential(currentUser, credential);
                } else {
                    await reauthenticateWithPopup(currentUser, googleProvider);
                }

                // Clean up owner Firestore reviews, subcollections & profile doc before deleting auth user
                if (db && currentUser.emailVerified) {
                    const uid = currentUser.uid;
                    const batch = writeBatch(db);
                    const [wishSnap, bagSnap, addrSnap, revSnap] = await Promise.all([
                        getDocs(query(collection(db, 'users', uid, 'wishlist'), where('user_id', '==', uid))),
                        getDocs(query(collection(db, 'users', uid, 'bag'), where('user_id', '==', uid))),
                        getDocs(query(collection(db, 'users', uid, 'addresses'), where('user_id', '==', uid))),
                        getDocs(query(collection(db, 'product_reviews'), where('user_id', '==', uid)))
                    ]);
                    wishSnap.forEach((d) => batch.delete(d.ref));
                    bagSnap.forEach((d) => batch.delete(d.ref));
                    addrSnap.forEach((d) => batch.delete(d.ref));
                    revSnap.forEach((d) => batch.delete(d.ref));
                    batch.delete(doc(db, 'users', uid));
                    await batch.commit();
                }

                await deleteUser(currentUser);
                window.location.href = 'login.html?deleted=1';
            } catch (err) {
                setFormStatus(deleteStatusEl, mapAuthError(err), 'error');
                setButtonLoading(delBtn, false);
            }
        });
    }

    /* ----- Hydrate Authenticated Dashboard Data ----- */
    async function hydrateAccountData(user) {
        const displayName = (currentProfile && currentProfile.full_name) || user.displayName || 'Member';
        const first = String(displayName).trim().split(/\s+/)[0].toUpperCase();
        if (firstNameEl) firstNameEl.textContent = first;
        if (memberEmailEl) memberEmailEl.textContent = user.email || '';

        const createdEl = document.getElementById('ov-created-date');
        if (createdEl) createdEl.textContent = formatDate(user.metadata && user.metadata.creationTime);

        const ovProvider = document.getElementById('ov-provider-label');
        const hasPassword = (user.providerData || []).some((p) => p.providerId === 'password');
        const hasGoogle = (user.providerData || []).some((p) => p.providerId === 'google.com');
        if (ovProvider) {
            ovProvider.textContent = hasGoogle && !hasPassword ? 'Google Sign-In' : hasGoogle ? 'Google & Email' : 'Email & Password';
        }

        if (changePwForm && googlePwNote) {
            changePwForm.hidden = !hasPassword;
            googlePwNote.hidden = hasPassword;
        }
        if (deletePwRow) {
            deletePwRow.hidden = !hasPassword;
        }

        const isVerified = Boolean(user.emailVerified);
        if (verifyBanner) verifyBanner.hidden = isVerified;
        if (verifyStatusBadge) {
            verifyStatusBadge.textContent = isVerified ? 'VERIFIED' : 'UNVERIFIED';
            verifyStatusBadge.className = `acct-status-tag ${isVerified ? 'is-verified' : 'is-unverified'}`;
        }
        if (profVerifyText) {
            profVerifyText.textContent = isVerified ? 'Verified email address' : 'Pending verification';
        }

        if (isVerified) {
            let mkt = false;
            try {
                mkt = sessionStorage.getItem('aestylia-signup-mkt') === '1';
                sessionStorage.removeItem('aestylia-signup-mkt');
            } catch {
                mkt = false;
            }
            const profile = await ensureUserProfile(user, { marketingOptIn: mkt });
            if (profNameInput) profNameInput.value = (profile && profile.full_name) || user.displayName || '';
            if (profPhoneInput) profPhoneInput.value = (profile && profile.phone) || '';
            if (profMarketingInput) profMarketingInput.checked = Boolean(profile && profile.marketing_opt_in);
        } else {
            if (profNameInput) profNameInput.value = user.displayName || '';
            if (profPhoneInput) profPhoneInput.value = '';
            if (profMarketingInput) profMarketingInput.checked = false;
        }
        if (profEmailInput) profEmailInput.value = user.email || '';

        const settingsEmailEl = document.getElementById('settings-auth-email');
        const settingsMethodEl = document.getElementById('settings-auth-method');
        const settingsVerifyEl = document.getElementById('settings-verify-state');
        const settingsMarketingEl = document.getElementById('settings-marketing-optin');
        if (settingsEmailEl) settingsEmailEl.textContent = user.email || '—';
        if (settingsMethodEl && ovProvider) settingsMethodEl.textContent = ovProvider.textContent;
        if (settingsVerifyEl) settingsVerifyEl.textContent = isVerified ? 'Verified' : 'Pending email verification';
        if (settingsMarketingEl) {
            settingsMarketingEl.checked = Boolean(
                (currentProfile && currentProfile.marketing_opt_in) ||
                (profMarketingInput && profMarketingInput.checked)
            );
        }

        const bagCountEl = document.getElementById('ov-bag-count');
        const bag = getLocalBag();
        const totalBag = bag.reduce((sum, item) => sum + Math.max(1, Number(item.quantity) || 1), 0);
        if (bagCountEl) bagCountEl.textContent = `${totalBag} ${totalBag === 1 ? 'Item' : 'Items'}`;

        renderDashboardWishlist(getLocalWishlist());
        renderActivityFeed();
        await Promise.all([renderOrders(user), loadAddresses(user)]);
    }

    switchTab(activeTab);

    // Watch auth resolution strictly: redirect signed-out visitors away from protected dashboard
    if (!firebaseReady || !auth) {
        window.location.href = 'login.html?redirect=account.html';
        return;
    }

    let activeHydratePromise = Promise.resolve();

    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = `login.html?redirect=${encodeURIComponent(`account.html?tab=${activeTab}`)}`;
            return;
        }
        if (gateEl) gateEl.hidden = true;
        if (contentEl) contentEl.hidden = false;
        activeHydratePromise = (async () => {
            if (typeof window.__aestyliaSyncPromise?.then === 'function') {
                await window.__aestyliaSyncPromise;
            }
            await hydrateAccountData(user);
        })();
        await activeHydratePromise;
    });
}

/* ----------------------------------------------------------
   PRODUCT REVIEWS ENGINE (PDP — /product_reviews)
---------------------------------------------------------- */
function initProductReviews() {
    const section = document.getElementById('product-reviews-section');
    if (!section) return;

    const avgEl = document.getElementById('reviews-avg-score');
    const countEl = document.getElementById('reviews-total-count');
    const listEl = document.getElementById('reviews-list');
    const authPromptEl = document.getElementById('review-auth-prompt');
    const authSignInLink = document.getElementById('review-signin-link');
    const formWrapEl = document.getElementById('review-form-wrap');
    const form = document.getElementById('review-form');
    const titleInput = document.getElementById('review-title');
    const commentInput = document.getElementById('review-comment');
    const statusEl = document.getElementById('review-form-status');
    const submitBtn = document.getElementById('review-submit-btn');
    const starBtns = section.querySelectorAll('[data-star-rating]');

    const filterRatingEl = document.getElementById('reviews-filter-rating');
    const sortSelectEl = document.getElementById('reviews-sort-select');
    const filterStatusEl = document.getElementById('reviews-filter-status');

    const params = new URLSearchParams(window.location.search);
    const rawId = params.get('id') || 'core';
    const productId = VALID_CATALOG_IDS.includes(rawId) ? rawId : 'core';
    let selectedRating = 5;
    let allLoadedReviews = [];
    let latestReviewUser = null;

    function updateStarPicker(val) {
        selectedRating = Math.max(1, Math.min(5, Number(val) || 5));
        starBtns.forEach((btn) => {
            const starVal = Number(btn.getAttribute('data-star-rating') || 0);
            const active = starVal <= selectedRating;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', starVal === selectedRating ? 'true' : 'false');
        });
    }

    starBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            updateStarPicker(Number(btn.getAttribute('data-star-rating')));
        });
    });
    updateStarPicker(5);

    if (authSignInLink) {
        authSignInLink.href = `login.html?redirect=${encodeURIComponent(`product.html?id=${productId}#product-reviews-section`)}`;
    }

    function updateAuthGateUI(user) {
        if (!authPromptEl || !formWrapEl) return;
        if (user && user.emailVerified) {
            authPromptEl.hidden = true;
            formWrapEl.hidden = false;
        } else if (user && !user.emailVerified) {
            authPromptEl.hidden = false;
            formWrapEl.hidden = true;
            const msgP = authPromptEl.querySelector('p.review-auth-note');
            if (msgP) {
                msgP.textContent = 'Please verify your email address in Account Settings before submitting a review.';
            }
            if (authSignInLink) {
                authSignInLink.href = 'account.html';
                authSignInLink.textContent = 'VERIFY ACCOUNT ↗';
            }
        } else {
            authPromptEl.hidden = false;
            formWrapEl.hidden = true;
            const msgP = authPromptEl.querySelector('p.review-auth-note');
            if (msgP) {
                msgP.textContent = 'Sign in with a verified AESTYLIA account to share feedback on this piece. Unauthenticated visitors cannot submit reviews.';
            }
            if (authSignInLink) {
                authSignInLink.href = `login.html?redirect=${encodeURIComponent(`product.html?id=${productId}#product-reviews-section`)}`;
                authSignInLink.textContent = 'SIGN IN TO REVIEW ↗';
            }
        }
    }

    function applyReviewFiltersAndRender() {
        const allPublished = allLoadedReviews.filter((d) => d.status === 'published');
        if (avgEl) {
            if (allPublished.length > 0) {
                const mean = allPublished.reduce((s, d) => s + Number(d.rating || 0), 0) / allPublished.length;
                avgEl.textContent = `${mean.toFixed(1)} / 5`;
            } else {
                avgEl.textContent = 'No ratings yet';
            }
        }
        if (countEl) {
            countEl.textContent = `${allPublished.length} published ${allPublished.length === 1 ? 'review' : 'reviews'}`;
        }

        const ratingFilter = filterRatingEl ? filterRatingEl.value : 'all';
        const sortBy = sortSelectEl ? sortSelectEl.value : 'newest';

        let filtered = allLoadedReviews.slice();
        if (ratingFilter === '5') {
            filtered = filtered.filter((r) => Number(r.rating) === 5);
        } else if (ratingFilter === '4') {
            filtered = filtered.filter((r) => Number(r.rating) >= 4);
        } else if (ratingFilter === '3') {
            filtered = filtered.filter((r) => Number(r.rating) >= 3);
        }

        filtered.sort((a, b) => {
            const ta = a.created_at && typeof a.created_at.toMillis === 'function' ? a.created_at.toMillis() : 0;
            const tb = b.created_at && typeof b.created_at.toMillis === 'function' ? b.created_at.toMillis() : 0;
            const ra = Number(a.rating || 0);
            const rb = Number(b.rating || 0);
            if (sortBy === 'highest') return rb - ra || tb - ta;
            if (sortBy === 'lowest') return ra - rb || tb - ta;
            return tb - ta;
        });

        if (filterStatusEl) {
            if (allLoadedReviews.length === 0) {
                filterStatusEl.textContent = 'ALL PUBLISHED FEEDBACK';
            } else if (ratingFilter === 'all') {
                filterStatusEl.textContent = `SHOWING ${filtered.length} ${filtered.length === 1 ? 'REVIEW' : 'REVIEWS'}`;
            } else {
                filterStatusEl.textContent = `SHOWING ${filtered.length} OF ${allLoadedReviews.length} REVIEWS`;
            }
        }

        if (!listEl) return;
        if (allLoadedReviews.length === 0) {
            listEl.innerHTML = `
                <div class="review-empty-card">
                    <p class="eyebrow">DROP 001 FEEDBACK</p>
                    <h3>0 REVIEWS SO FAR</h3>
                    <p>Be the first verified member to share perspective on fit, fabric feel, and everyday styling for this piece.</p>
                </div>
            `;
            return;
        }

        if (filtered.length === 0) {
            listEl.innerHTML = `
                <div class="review-empty-card">
                    <p class="eyebrow">FILTERED FEEDBACK</p>
                    <h3>NO REVIEWS MATCH THIS FILTER</h3>
                    <p>Try resetting the rating selector to inspect all submitted feedback for this piece.</p>
                    <button type="button" class="btn btn-outline-dark acct-btn-sm" id="reviews-reset-filter-btn" style="margin-top:12px;">RESET FILTER</button>
                </div>
            `;
            const resetBtn = document.getElementById('reviews-reset-filter-btn');
            if (resetBtn && filterRatingEl) {
                resetBtn.addEventListener('click', () => {
                    filterRatingEl.value = 'all';
                    applyReviewFiltersAndRender();
                });
            }
            return;
        }

        listEl.innerHTML = filtered.map((rev) => {
            const ratingInt = Math.max(1, Math.min(5, Number(rev.rating) || 5));
            const stars = '★'.repeat(ratingInt) + '☆'.repeat(5 - ratingInt);
            const isOwnerDoc = Boolean(latestReviewUser && rev.user_id === latestReviewUser.uid);
            const badgeHTML = rev.verified_purchase === true
                ? '<span class="review-status-tag is-verified">VERIFIED PURCHASE</span>'
                : rev.status === 'pending'
                    ? '<span class="review-status-tag is-pending">PENDING MODERATION · VISIBLE ONLY TO YOU</span>'
                    : '';
            const deleteBtnHTML = isOwnerDoc && latestReviewUser.emailVerified
                ? `<button type="button" class="acct-inline-link is-danger" data-delete-review="${escapeText(rev.id)}">DELETE REVIEW</button>`
                : '';

            return `
                <article class="review-card">
                    <div class="review-card-head">
                        <span class="review-stars" aria-label="${ratingInt} out of 5 stars">${stars}</span>
                        ${badgeHTML}
                    </div>
                    <h4>${escapeText(rev.title)}</h4>
                    <p>${escapeText(rev.comment)}</p>
                    <div class="review-card-foot">
                        <span>${escapeText(rev.author_name)} · ${escapeText(formatDate(rev.created_at))}</span>
                        ${deleteBtnHTML}
                    </div>
                </article>
            `;
        }).join('');
    }

    if (filterRatingEl) filterRatingEl.addEventListener('change', applyReviewFiltersAndRender);
    if (sortSelectEl) sortSelectEl.addEventListener('change', applyReviewFiltersAndRender);

    async function loadProductReviews(user) {
        latestReviewUser = user;
        updateAuthGateUI(user);
        if (!db || !firebaseReady) {
            allLoadedReviews = [];
            applyReviewFiltersAndRender();
            return;
        }

        try {
            const queries = [
                getDocs(query(
                    collection(db, 'product_reviews'),
                    where('product_id', '==', productId),
                    where('status', '==', 'published')
                ))
            ];
            if (user) {
                queries.push(
                    getDocs(query(
                        collection(db, 'product_reviews'),
                        where('product_id', '==', productId),
                        where('user_id', '==', user.uid)
                    ))
                );
            }

            const snapshots = await Promise.all(queries);
            const byId = new Map();
            snapshots.forEach((snap) => {
                snap.forEach((d) => {
                    byId.set(d.id, { id: d.id, ...d.data() });
                });
            });

            allLoadedReviews = Array.from(byId.values()).sort((a, b) => {
                const ta = a.created_at && typeof a.created_at.toMillis === 'function' ? a.created_at.toMillis() : 0;
                const tb = b.created_at && typeof b.created_at.toMillis === 'function' ? b.created_at.toMillis() : 0;
                return tb - ta;
            });
            applyReviewFiltersAndRender();
        } catch (err) {
            allLoadedReviews = [];
            applyReviewFiltersAndRender();
            handleFirestoreError(err, OperationType.LIST, 'product_reviews');
        }
    }

    if (listEl) {
        listEl.addEventListener('click', async (event) => {
            if (!(event.target instanceof Element)) return;
            const delBtn = event.target.closest('[data-delete-review]');
            if (!delBtn || !db || !currentUser || !currentUser.emailVerified) return;
            const revId = delBtn.getAttribute('data-delete-review');
            if (!revId) return;

            delBtn.disabled = true;
            delBtn.textContent = 'DELETING...';
            try {
                await deleteDoc(doc(db, 'product_reviews', revId));
                showToast('REVIEW REMOVED', 'Your review has been deleted.');
                await loadProductReviews(currentUser);
            } catch (err) {
                delBtn.disabled = false;
                delBtn.textContent = 'DELETE REVIEW';
                handleFirestoreError(err, OperationType.DELETE, `product_reviews/${revId}`);
            }
        });
    }

    if (form) {
        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            if (!db || !currentUser || !currentUser.emailVerified) {
                setFormStatus(statusEl, 'Please sign in with a verified account to submit a review.', 'error');
                return;
            }

            const title = (titleInput ? titleInput.value : '').trim();
            const comment = (commentInput ? commentInput.value : '').trim();
            const authorRaw = (currentProfile && currentProfile.full_name) || currentUser.displayName || 'Member';
            const authorName = authorRaw.trim().slice(0, 60) || 'Member';

            if (title.length < 2 || title.length > 80) {
                setFormStatus(statusEl, 'Headline must be between 2 and 80 characters.', 'error');
                if (titleInput) titleInput.focus();
                return;
            }
            if (comment.length < 10 || comment.length > 600) {
                setFormStatus(statusEl, 'Please share between 10 and 600 characters in your review.', 'error');
                if (commentInput) commentInput.focus();
                return;
            }
            if (authorName.length < 2) {
                setFormStatus(statusEl, 'Please update your profile name to at least 2 characters before reviewing.', 'error');
                return;
            }

            setButtonLoading(submitBtn, true, 'SUBMITTING...');
            setFormStatus(statusEl, '');
            const revId = `rev_${productId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
            const revPath = `product_reviews/${revId}`;

            try {
                await ensureUserProfile(currentUser);
                await setDoc(doc(db, 'product_reviews', revId), {
                    user_id: currentUser.uid,
                    product_id: productId,
                    author_name: authorName,
                    rating: selectedRating,
                    title,
                    comment,
                    verified_purchase: false,
                    status: 'pending',
                    created_at: serverTimestamp()
                });
                form.reset();
                updateStarPicker(5);
                setFormStatus(statusEl, 'Review submitted for moderation. It is currently visible to you only while pending review.', 'success');
                showToast('REVIEW SUBMITTED', 'Pending moderation.');
                await loadProductReviews(currentUser);
            } catch (err) {
                setFormStatus(statusEl, mapAuthError(err), 'error');
                handleFirestoreError(err, OperationType.CREATE, revPath);
            } finally {
                setButtonLoading(submitBtn, false);
            }
        });
    }

    if (firebaseReady && auth) {
        onAuthStateChanged(auth, (user) => {
            loadProductReviews(user);
        });
    } else {
        loadProductReviews(null);
    }
}

/* ----------------------------------------------------------
   STORE-WIDE EVENT LISTENERS & AUTH BOOT
---------------------------------------------------------- */
function bindGlobalStoreEvents() {
    window.addEventListener('aestylia:wishlist-toggle', async (event) => {
        const detail = event && event.detail ? event.detail : null;
        if (!detail || !detail.productId) return;
        await setCloudWishlistItem(detail.productId, Boolean(detail.saved));
    });

    window.addEventListener('aestylia:bag-changed', async (event) => {
        const detail = event && event.detail ? event.detail : null;
        if (!detail || detail.fromSync) return;
        await pushLocalBagToCloud(detail.bag || []);
    });
}

async function bootAccountModule() {
    wirePasswordToggles();
    bindGlobalStoreEvents();
    updateAccountNavUI(null);

    const pageType = document.body ? document.body.dataset.page : '';
    if (pageType === 'login') initLoginPage();
    if (pageType === 'signup') initSignupPage();
    if (pageType === 'forgot-password') initForgotPasswordPage();

    await initFirebase();

    if (firebaseReady && auth) {
        onAuthStateChanged(auth, async (user) => {
            currentUser = user;
            currentProfile = null;
            authResolved = true;
            updateAccountNavUI(user);

            // Redirect signed-in verified users away from login/signup directly to destination
            if (user && user.emailVerified && (pageType === 'login' || pageType === 'signup')) {
                const params = new URLSearchParams(window.location.search);
                const target = sanitizeRedirectUrl(params.get('redirect'), 'account.html');
                window.location.href = target;
                return;
            }

            if (user && user.emailVerified) {
                window.__aestyliaSyncPromise = (async () => {
                    await ensureUserProfile(user);
                    await syncWishlistOnLogin(user);
                    await syncBagOnLogin(user);
                })();
                await window.__aestyliaSyncPromise;
            } else {
                window.__aestyliaSyncPromise = Promise.resolve();
            }
        });
    } else {
        authResolved = true;
    }

    initProductReviews();
    if (pageType === 'reset-password') initResetPasswordPage();
    if (pageType === 'account') initAccountDashboard();
}

window.AESTYLIA_ACCOUNT = {
    getAuthState: function () {
        return {
            firebaseReady: Boolean(firebaseReady),
            authResolved: Boolean(authResolved),
            signedIn: Boolean(currentUser),
            verified: Boolean(currentUser && currentUser.emailVerified),
            uid: currentUser ? currentUser.uid : '',
            email: currentUser && currentUser.email ? currentUser.email : '',
            name: (currentProfile && currentProfile.full_name) || (currentUser && currentUser.displayName) || ''
        };
    },
    getAddresses: async function () {
        if (!firebaseReady || !db || !currentUser || !currentUser.emailVerified) return [];
        try {
            const q = query(collection(db, 'users', currentUser.uid, 'addresses'), where('user_id', '==', currentUser.uid));
            const snap = await getDocs(q);
            const list = [];
            snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
            list.sort((a, b) => Number(b.is_default) - Number(a.is_default));
            return list;
        } catch (err) {
            handleFirestoreError(err, OperationType.LIST, `users/${currentUser.uid}/addresses`);
            return [];
        }
    },
    createOrder: async function (orderPayload) {
        if (!firebaseReady || !db || !currentUser || !currentUser.emailVerified) {
            return { ok: false, reason: 'unauthenticated' };
        }
        const safeId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
        const orderPath = `users/${currentUser.uid}/orders/${safeId}`;
        try {
            await ensureUserProfile(currentUser);
            const docData = {
                user_id: currentUser.uid,
                order_number: String(orderPayload.order_number || '').slice(0, 20),
                status: 'pending',
                payment_method: String(orderPayload.payment_method || 'whatsapp_inquiry'),
                subtotal: Math.round(Number(orderPayload.subtotal) || 0),
                discount_amount: Math.round(Number(orderPayload.discount_amount) || 0),
                total: Math.round(Number(orderPayload.total) || 0),
                promo_code: String(orderPayload.promo_code || '').slice(0, 32),
                currency: '₹',
                items_count: Math.max(1, Math.round(Number(orderPayload.items_count) || 1)),
                items_summary: String(orderPayload.items_summary || '').slice(0, 800),
                shipping_name: String(orderPayload.shipping_name || '').slice(0, 100),
                shipping_phone: String(orderPayload.shipping_phone || '').slice(0, 24),
                shipping_email: String(orderPayload.shipping_email || '').slice(0, 254),
                shipping_address: String(orderPayload.shipping_address || '').slice(0, 400),
                created_at: serverTimestamp()
            };
            await setDoc(doc(db, 'users', currentUser.uid, 'orders', safeId), docData);
            return { ok: true, id: safeId, source: 'firestore' };
        } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, orderPath);
            return { ok: false, reason: 'firestore_error', error: mapAuthError(err) };
        }
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootAccountModule);
} else {
    bootAccountModule();
}
