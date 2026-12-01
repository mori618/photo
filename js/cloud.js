// Googleログインとクラウドセーブ（Firebase Authentication + Cloud Firestore の無料枠）
// ログインしていない間は何もしない＝ゲストは端末内保存だけで遊べる。
import { firebaseConfig } from './firebase-config.js';
import * as save from './storage.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.14.1';
export const cloudEnabled = !!firebaseConfig;

let fb = null;
let user = null;
let status = 'guest'; // guest | syncing | synced | error
let ready = false;
const listeners = new Set();
let pushTimer = null;

export function onCloudChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = () => listeners.forEach((fn) => fn({ user, status }));
const setStatus = (s) => {
  status = s;
  emit();
};

export const getUser = () => user;
export const getStatus = () => status;
export const isReady = () => ready;

export async function initCloud() {
  if (!cloudEnabled) return;
  try {
    const [appM, authM, fsM] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-auth.js`),
      import(`${SDK}/firebase-firestore.js`),
    ]);
    const app = appM.initializeApp(firebaseConfig);
    const auth = authM.getAuth(app);
    const db = fsM.getFirestore(app);
    fb = { auth, db, authM, fsM };
    authM.getRedirectResult(auth).catch(() => {});
    authM.onAuthStateChanged(auth, async (u) => {
      user = u;
      ready = true;
      if (u) await pull();
      else setStatus('guest');
    });
    save.subscribe((reason) => {
      if (!user || reason === 'cloud') return;
      schedulePush(reason === 'clear' ? 300 : 1500);
    });
    // アプリを閉じる前に送っておく
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && pushTimer) {
        clearTimeout(pushTimer);
        pushTimer = null;
        push();
      }
    });
  } catch (e) {
    console.warn('クラウドセーブを初期化できませんでした', e);
    ready = true;
    setStatus('error');
  }
}

function ref() {
  return fb.fsM.doc(fb.db, 'saves', user.uid);
}

// クラウドのデータを取ってきて端末のデータと合わせ、合わせた結果を送り返す
async function pull() {
  setStatus('syncing');
  try {
    const snap = await fb.fsM.getDoc(ref());
    if (snap.exists()) save.mergeIn(snap.data(), 'cloud');
    await push();
  } catch (e) {
    console.warn('クラウドから読み込めませんでした', e);
    setStatus('error');
  }
}

function schedulePush(delay) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    push();
  }, delay);
}

async function push() {
  if (!user) return;
  setStatus('syncing');
  try {
    const s = save.snapshot();
    await fb.fsM.setDoc(ref(), {
      cleared: s.cleared,
      settings: s.settings,
      updatedAt: s.updatedAt || Date.now(),
      serverTime: fb.fsM.serverTimestamp(),
    });
    setStatus('synced');
  } catch (e) {
    console.warn('クラウドに保存できませんでした', e);
    setStatus('error');
  }
}

export async function signIn() {
  if (!fb) return;
  const provider = new fb.authM.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await fb.authM.signInWithPopup(fb.auth, provider);
  } catch (e) {
    if (e?.code === 'auth/popup-blocked' || e?.code === 'auth/operation-not-supported-in-this-environment') {
      await fb.authM.signInWithRedirect(fb.auth, provider);
    } else if (e?.code !== 'auth/popup-closed-by-user' && e?.code !== 'auth/cancelled-popup-request') {
      throw e;
    }
  }
}

export async function signOut() {
  if (!fb) return;
  clearTimeout(pushTimer);
  if (pushTimer) await push();
  pushTimer = null;
  await fb.authM.signOut(fb.auth);
}

// セーブ消去のときはクラウド側も空にする（合わせると元に戻ってしまうため）
export async function overwriteCloud() {
  if (user) await push();
}
