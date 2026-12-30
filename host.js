// Runs before the tracker and tells it where to save: this device, or Firebase once config.js is filled in.
(() => {
  const config = self.FIREBASE_CONFIG;
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js'));
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear entries when space runs low

  if (!config) { self.trackerHost = { sync: false }; return; }

  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
  let user, store, F;

  async function signedIn() {
    const [A, U, firestore] = await Promise.all(['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
    F = firestore;
    const app = A.initializeApp(config), auth = U.getAuth(app);
    // Firestore keeps its own copy on the device, so the app opens and shows your year offline.
    store = F.initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
    });
    await auth.authStateReady();
    user = auth.currentUser || await askToSignIn(() => U.signInWithPopup(auth, new U.GoogleAuthProvider()));
    addSignOut(async () => { await U.signOut(auth); location.reload(); });
  }

  function askToSignIn(signIn) {
    return new Promise(done => {
      const box = document.createElement('dialog');
      box.setAttribute('aria-labelledby', 'signT');
      box.style.width = 'min(420px,calc(100vw - 24px))';
      box.innerHTML = `<h2 id="signT">Sign in to sync</h2>
        <p class="caption" style="margin:10px 0 20px">Use the same Google account on your phone and laptop, and your tracker stays the same on both.</p>
        <button class="btn main" style="width:100%">Continue with Google</button>
        <p role="alert" style="color:var(--rose);margin-top:12px"></p>`;
      const button = box.querySelector('button'), problem = box.querySelector('[role=alert]');
      box.addEventListener('cancel', e => e.preventDefault());
      button.onclick = async () => {
        button.disabled = true; problem.textContent = '';
        try { const result = await signIn(); box.close(); box.remove(); done(result.user); }
        catch (e) {
          problem.textContent = {
            'auth/popup-closed-by-user': 'The sign-in window was closed. Try again.',
            'auth/cancelled-popup-request': 'The sign-in window was closed. Try again.',
            'auth/popup-blocked': 'Your browser blocked the sign-in window. Allow pop-ups for this page, then try again.',
            'auth/network-request-failed': 'You need to be online to sign in.',
            'auth/unauthorized-domain': 'This web address isn’t on the authorised domains list in Firebase yet.',
          }[e.code] || `Sign-in didn’t work (${e.code || e.message}). Try again.`;
        }
        button.disabled = false;
      };
      document.body.append(box); box.showModal();
    });
  }

  function addSignOut(signOut) {
    const row = document.createElement('div'), text = document.createElement('p'), button = document.createElement('button');
    text.textContent = `Signed in as ${user.email}.`;
    button.className = 'btn'; button.textContent = 'Sign out'; button.onclick = signOut;
    row.append(text, button);
    document.querySelector('#backup .stack').append(row);
  }

  // The tracker expects one error name for a full quota, whichever storage is behind it.
  const named = write => write.catch(e => { throw e.code === 'resource-exhausted' ? { code: 'quota_exceeded' } : e; });
  const db = {
    collection(path) {
      const col = F.collection(store, path);
      return {
        doc(id) {
          const ref = F.doc(col, id);
          return {
            set: data => named(F.setDoc(ref, data)),
            // Firestore's own update() replaces nested maps. A merging set changes only the fields sent.
            update: data => named(F.setDoc(ref, data, { merge: true })),
            delete: () => named(F.deleteDoc(ref)),
          };
        },
        // Metadata changes are needed to learn that a cached copy has been confirmed by the server.
        onSnapshot: (next, error) => F.onSnapshot(col, { includeMetadataChanges: true }, next, error),
      };
    },
  };

  self.trackerHost = {
    sync: true,
    signedIn,
    use: async name => name === 'db' ? db : name === 'user' ? { id: () => user.uid } : name === 'downloads' ? {} : null,
    why: e => e?.code === 'permission-denied'
      ? 'This Google account isn’t allowed to use this tracker. Open Back up to sign out, then use the right account.'
      : navigator.onLine ? `Your saved data can’t be reached (${e?.code || e?.message}). Reload to try again.`
      : 'You need to be online the first time you open this app.',
  };
})();
