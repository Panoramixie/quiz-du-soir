/* Quiz du soir : version hébergée hors de Claude.
 * Donne à la page la même interface que les pages Claude (claude.use("db" | "user" | "assets")),
 * branchée sur Firebase : Firestore pour les données, connexion anonyme pour reconnaître
 * chaque appareil. Tout vit sous rooms/<code de la salle>/ : sans le code, rien ne se lit.
 */
(() => {
  const V = "10.12.2", BASE = `https://www.gstatic.com/firebasejs/${V}/`;
  const KEY = "qds-salle";
  const norm = s => String(s || "").toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const params = new URLSearchParams(location.search);
  let room = norm(params.get("salle")) || (() => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } })();
  let boot = null, gateDone = null, chefHash = "";

  /* L'animateur principal se fait reconnaître par un code à lui, différent du code de la salle.
   * Seule son empreinte (SHA-256 de « salle:code ») est rangée dans rooms/<salle>/meta/salle.adm.
   * C'est une protection entre amis : elle se joue dans la page, pas dans les règles de la base. */
  const CHEF_KEY = "qds-chef";
  const hash = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(room + ":" + norm(s))))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
  window.QDS_CHEF = false;
  window.QDS_CHEF_LOGIN = async code => {
    if (!chefHash || !norm(code) || await hash(code) !== chefHash) return false;
    try { localStorage.setItem(CHEF_KEY, norm(code)); } catch {}
    window.QDS_CHEF = true; return true;
  };
  window.QDS_CHEF_LOGOUT = () => { try { localStorage.removeItem(CHEF_KEY); } catch {} window.QDS_CHEF = false; };

  window.QDS_SITE = true;
  window.QDS_IMG = true;
  window.QDS_LEAVE = () => { try { localStorage.removeItem(KEY); } catch {} location.href = location.pathname; };

  function loadFirebase() {
    if (boot) return boot;
    boot = (async () => {
      const cfg = window.QDS_CONFIG;
      if (!cfg || !cfg.projectId) throw new Error("config manquante (config.js)");
      const [appM, authM, fs] = await Promise.all([
        import(BASE + "firebase-app.js"), import(BASE + "firebase-auth.js"), import(BASE + "firebase-firestore.js")]);
      const app = appM.initializeApp(cfg);
      const auth = authM.getAuth(app);
      const user = auth.currentUser || await new Promise((res, rej) => {
        const un = authM.onAuthStateChanged(auth, u => { if (u) { un(); res(u); } });
        authM.signInAnonymously(auth).catch(e => { un(); rej(e); });
      });
      return { fs, db: fs.getFirestore(app), uid: user.uid };
    })();
    return boot;
  }

  /* ---------- l'écran du code de la salle ---------- */
  function gate() {
    if (gateDone) return gateDone;
    gateDone = new Promise(resolve => {
      const tryRoom = async (code, show) => {
        const F = await loadFirebase();
        const snap = await F.fs.getDoc(F.fs.doc(F.db, `rooms/${code}/meta/salle`));
        if (!snap.exists()) { if (show) show("Code inconnu. Vérifie-le auprès de la personne qui t’a invité·e."); return false; }
        room = code; window.QDS_ROOM = code;
        chefHash = (snap.data() || {}).adm || "";
        let saved = ""; try { saved = localStorage.getItem(CHEF_KEY) || ""; } catch {}
        window.QDS_CHEF = !!(saved && chefHash && await hash(saved) === chefHash);
        try { localStorage.setItem(KEY, code); } catch {}
        if (params.has("salle")) history.replaceState(null, "", location.pathname);
        return true;
      };
      const open = (msg) => {
        const ov = document.createElement("div");
        ov.id = "qds-gate";
        ov.innerHTML = `<style>#qds-gate{position:fixed;inset:0;z-index:50;background:#0d5c66;color:#f1fbfa;display:grid;place-items:center;padding:16px;font:17px/1.5 "Atkinson Hyperlegible",system-ui,sans-serif}
#qds-gate form{width:min(440px,100%);display:grid;gap:14px}#qds-gate h1{font:800 clamp(34px,7vw,48px)/1.05 "Schibsted Grotesk",system-ui,sans-serif;margin:0}
#qds-gate input{font:700 22px/1.2 "Atkinson Hyperlegible",system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:12px 14px;border-radius:12px;border:2px solid rgba(255,255,255,.5);background:#fff;color:#0b2429;width:100%;min-height:52px}
#qds-gate button{min-height:52px;border-radius:12px;border:0;background:#cf3a32;color:#fff;font:700 18px "Atkinson Hyperlegible",system-ui,sans-serif;cursor:pointer}
#qds-gate p{margin:0}#qds-gate .err{color:#ffd0cb;font-weight:700;min-height:1.5em}#qds-gate button:focus-visible,#qds-gate input:focus-visible{outline:3px solid #ff8a80;outline-offset:2px}</style>
<form><h1>Quiz du soir</h1><p>Tape le code de la salle que ton groupe t’a donné. Il ne sera demandé qu’une fois sur cet appareil.</p>
<label for="qds-code" style="font-weight:700">Code de la salle</label><input id="qds-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-EFGH">
<p class="err" role="alert"></p><button type="submit">Entrer</button></form>`;
        document.body.append(ov);
        const input = ov.querySelector("input"), err = ov.querySelector(".err"), btn = ov.querySelector("button");
        if (msg) err.textContent = msg;
        input.value = room;
        input.focus();
        ov.querySelector("form").addEventListener("submit", async e => {
          e.preventDefault();
          const code = norm(input.value);
          if (code.length < 8) { err.textContent = "Le code fait au moins 8 caractères."; return; }
          btn.disabled = true; err.textContent = "Vérification…";
          try {
            if (await tryRoom(code, m => err.textContent = m)) { ov.remove(); resolve(true); }
          } catch (x) { err.textContent = explain(x); }
          btn.disabled = false;
        });
      };
      const start = async () => {
        if (room.length >= 8) {
          try { if (await tryRoom(room)) return resolve(true); }
          catch (x) { return open(explain(x)); }
        }
        open(room ? "Ce code n’ouvre aucune salle." : "");
      };
      if (document.body) start(); else addEventListener("DOMContentLoaded", start);
    });
    return gateDone;
  }
  function explain(x) {
    const c = String(x && (x.code || x.message) || x);
    if (/admin-restricted|operation-not-allowed|configuration-not-found/.test(c)) return "La connexion anonyme n’est pas activée dans Firebase (Authentication › Anonyme).";
    if (/permission-denied/.test(c)) return "La base refuse l’accès : les règles Firestore ne sont pas encore posées.";
    if (/config manquante/.test(c)) return "Le site n’est pas encore relié à Firebase (config.js).";
    return "Connexion impossible pour le moment (" + c + "). Réessaie.";
  }
  async function ready() { await gate(); return loadFirebase(); }

  /* ---------- db : même forme que celle des pages Claude ---------- */
  const meta = m => ({ fromCache: !!m.fromCache, hasPendingWrites: !!m.hasPendingWrites });
  const sdoc = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: meta(s.metadata) });
  const squery = q => ({ docs: q.docs.map(sdoc), size: q.size, empty: q.empty, docChanges: () => q.docChanges(), metadata: meta(q.metadata) });
  const P = p => `rooms/${room}/${p}`;
  const err = e => ({ code: e && e.code === "resource-exhausted" ? "quota_exceeded" : "unavailable", message: String(e && e.message || e) });
  function docRef(F, path) {
    const r = F.fs.doc(F.db, P(path));
    return {
      id: r.id, path,
      get: async () => sdoc(await F.fs.getDoc(r)),
      set: d => F.fs.setDoc(r, d).catch(e => { throw err(e); }),
      update: d => F.fs.updateDoc(r, d).catch(e => { throw err(e); }),
      delete: () => F.fs.deleteDoc(r).catch(e => { throw err(e); }),
      onSnapshot: (next, fail) => F.fs.onSnapshot(r, s => next(sdoc(s)), e => fail && fail(err(e))),
    };
  }
  function colRef(F, path, cons = []) {
    const c = F.fs.collection(F.db, P(path)), q = cons.length ? F.fs.query(c, ...cons) : c;
    const self = {
      path,
      doc: id => docRef(F, path + "/" + (id || F.fs.doc(c).id)),
      add: async d => { const r = self.doc(); await r.set(d); return r; },
      where: (f, o, v) => colRef(F, path, [...cons, F.fs.where(f, o, v)]),
      orderBy: (f, d) => colRef(F, path, [...cons, F.fs.orderBy(f, d || "asc")]),
      limit: n => colRef(F, path, [...cons, F.fs.limit(n)]),
      get: async () => squery(await F.fs.getDocs(q)),
      onSnapshot: (next, fail) => F.fs.onSnapshot(q, s => next(squery(s)), e => fail && fail(err(e))),
    };
    return self;
  }

  /* ---------- images : rangées dans la base, sous imgs/<id> ---------- */
  const imgCache = new Map();
  function imgData(id) {
    if (!imgCache.has(id)) imgCache.set(id, ready().then(F => F.fs.getDoc(F.fs.doc(F.db, P("imgs/" + id)))).then(s => s.exists() ? s.data().d : ""));
    return imgCache.get(id);
  }
  const hydrate = root => root.querySelectorAll && root.querySelectorAll("img[data-img]:not([src])").forEach(img => {
    imgData(img.dataset.img).then(d => { if (d) img.src = d; else img.alt = "Image introuvable"; });
  });
  const mo = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches?.("img[data-img]") ? hydrate(n.parentNode) : hydrate(n)))));
  const watch = () => { mo.observe(document.body, { childList: true, subtree: true }); hydrate(document.body); };
  if (document.body) watch(); else addEventListener("DOMContentLoaded", watch);

  function fileToDataUrl(file) {
    const read = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
    if (file.type === "image/svg+xml") return read(file);
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        let w = img.naturalWidth, h = img.naturalHeight, max = 1600, q = 0.85, out = "";
        for (let k = 0; k < 6; k++) {
          const s = Math.min(1, max / Math.max(w, h)), cv = document.createElement("canvas");
          cv.width = Math.round(w * s); cv.height = Math.round(h * s);
          const cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
          out = cv.toDataURL("image/jpeg", q);
          if (out.length < 900000) break;
          max = Math.round(max * 0.8); q = Math.max(0.6, q - 0.08);
        }
        URL.revokeObjectURL(url); res(out);
      };
      img.onerror = e => { URL.revokeObjectURL(url); rej(e); };
      img.src = url;
    });
  }

  const caps = {
    db: async () => { const F = await ready(); return { doc: p => docRef(F, p), collection: p => colRef(F, p) }; },
    user: async () => {
      const F = await ready();
      return {
        id: async () => F.uid, me: async () => ({ id: F.uid }),
        isOwner: async () => false, canEdit: async () => true, can: async () => true,
        profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: "" }])),
      };
    },
    assets: async () => {
      const F = await ready();
      return {
        upload: async file => {
          const d = await fileToDataUrl(file);
          const id = F.fs.doc(F.fs.collection(F.db, P("imgs"))).id;
          await F.fs.setDoc(F.fs.doc(F.db, P("imgs/" + id)), { d });
          imgCache.set(id, Promise.resolve(d));
          return { id, url: d };
        },
      };
    },
  };
  /* ---------- nouvelle version du site : proposer de recharger ---------- */
  const myVersion = () => (document.querySelector('meta[name="qds-version"]') || {}).content || "";
  async function checkVersion() {
    try {
      if (document.getElementById("qds-update") || !myVersion()) return;
      const t = await (await fetch(location.pathname + "?v=" + Date.now(), { cache: "no-store" })).text();
      const m = t.match(/name="qds-version" content="([^"]+)"/);
      if (!m || m[1] === myVersion()) return;
      const bar = document.createElement("div");
      bar.id = "qds-update";
      bar.setAttribute("role", "status");
      bar.style.cssText = "position:fixed;left:0;right:0;top:0;z-index:40;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;padding:10px 16px;background:#cf3a32;color:#fff;font:700 16px/1.3 'Atkinson Hyperlegible',system-ui,sans-serif";
      bar.innerHTML = '<span>Une nouvelle version du quiz est disponible.</span><button type="button" style="min-height:40px;padding:6px 16px;border-radius:10px;border:2px solid #fff;background:#fff;color:#cf3a32;font:inherit;cursor:pointer">Recharger</button>';
      bar.querySelector("button").addEventListener("click", () => location.reload());
      document.body.append(bar);
    } catch {}
  }
  setInterval(checkVersion, 90000);

  window.claude = { use: name => (caps[name] ? caps[name]().catch(e => { console.error(e); return null; }) : Promise.resolve(null)) };
  window.QDS_READY = ready;
})();
