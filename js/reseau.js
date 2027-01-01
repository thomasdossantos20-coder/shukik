/* =====================================================================
   SHUKIK : jouer à deux téléphones.
   Pas de serveur à nous : les deux téléphones se parlent à travers des relais
   MQTT publics (websocket chiffré). Le code du salon donne le canal et la clé :
   les messages sont chiffrés avant de partir.

   Les deux moteurs partent de la même graine et rejouent le même journal de
   coups. On n'échange donc que les coups. Chacun annonce toutes les 3 s où il en
   est ; celui qui a de l'avance renvoie ce qui manque. Un message perdu, un
   écran verrouillé ou une page rechargée se rattrapent tout seuls.

   S.Reseau.creer(profil, format) ; S.Reseau.rejoindre(code, profil)
   S.Reseau.reprendre() ; S.Reseau.pret() ; S.Reseau.quitter()
   S.Reseau.ecouter(fn) : fn(vue, sujet), sujet = 'maj' | 'partie'
   ===================================================================== */
(function (S) {
  'use strict';
  const VERSION = 2; // à augmenter dès que les règles ou le format des coups changent
  const RELAIS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
  const LETTRES = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LONG = 6; // sans I, L, O, 0, 1 : le code se dicte
  const CLE = 'shukik.salon', BAT = 3000, ABSENT = 10000, MUET = 12000, DUREE = 3 * 3600e3, MAX = 2000;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const hasard = n => { const t = crypto.getRandomValues(new Uint8Array(n * 4)); return Array.from(t).filter(x => x < 248).slice(0, n).map(x => LETTRES[x % LETTRES.length]).join('').padEnd(n, 'A'); };
  const hex = b => Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
  const possible = () => !!(window.WebSocket && window.crypto && crypto.subtle);

  /* ---------- MQTT 3.1.1, le strict nécessaire : s'abonner et publier (QoS 0) ---------- */
  function relais(url, canal, recu, change) {
    let ws = null, tampon = new Uint8Array(0), ouvert = false, fini = false, essai = 0, vu = 0, t = 0;
    const texte = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255].concat(Array.from(b)); };
    function paquet(tete, corps) {
      const l = []; let n = corps.length;
      do { let o = n % 128; n = Math.floor(n / 128); if (n) o |= 128; l.push(o); } while (n);
      const p = new Uint8Array(1 + l.length + corps.length); p[0] = tete; p.set(l, 1); p.set(corps, 1 + l.length);
      try { ws.send(p); } catch (e) { /* fermé entre-temps */ }
    }
    function ouvrir() {
      if (fini) return; clearTimeout(t); tampon = new Uint8Array(0); vu = Date.now();
      let w; try { w = ws = new WebSocket(url, 'mqtt'); } catch (e) { return plusTard(); }
      w.binaryType = 'arraybuffer';
      w.onopen = () => { if (w === ws) paquet(0x10, texte('MQTT').concat([4, 2, 0, 60], texte('shk' + hasard(12)))); };
      w.onmessage = e => {
        if (w !== ws || !(e.data instanceof ArrayBuffer)) return; vu = Date.now();
        const a = new Uint8Array(tampon.length + e.data.byteLength); a.set(tampon); a.set(new Uint8Array(e.data), tampon.length); tampon = a; lire();
      };
      w.onclose = w.onerror = () => { if (w === ws) perdu(); };
    }
    function perdu() {
      const w = ws; ws = null; if (w) { w.onclose = w.onerror = w.onmessage = null; try { w.close(); } catch (e) { /* déjà fermé */ } }
      if (ouvert) { ouvert = false; change(); }
      plusTard();
    }
    function plusTard() { if (fini) return; clearTimeout(t); t = setTimeout(ouvrir, Math.min(8000, 600 * Math.pow(1.7, essai++))); }
    function lire() {
      for (;;) {
        let n = 0, k = 1, i = 1, o;
        do { if (i >= tampon.length) return; o = tampon[i++]; n += (o & 127) * k; k *= 128; if (i > 5) return perdu(); } while (o & 128);
        if (n > 200000) return perdu();
        if (tampon.length < i + n) return;
        const type = tampon[0] >> 4, c = tampon.slice(i, i + n); tampon = tampon.slice(i + n);
        if (type === 2) { if (c[1] !== 0) return perdu(); paquet(0x82, [0, 1].concat(texte(canal), [0])); }
        else if (type === 9) { if (c[2] === 128) return perdu(); ouvert = true; essai = 0; change(); }
        else if (type === 3) recu(c.slice(2 + (c[0] << 8 | c[1])));
      }
    }
    ouvrir();
    return {
      get ouvert() { return ouvert; },
      publier(b) { if (ouvert) paquet(0x30, texte(canal).concat(Array.from(b))); },
      // on reçoit ses propres messages : un relais muet est un relais mort (téléphone réveillé)
      verifier() { if (ws && Date.now() - vu > MUET) { essai = 0; perdu(); } },
      reveiller() { if (!ws) { essai = 0; ouvrir(); } },
      fermer() { fini = true; clearTimeout(t); if (ws) { const w = ws; ws = null; w.onclose = w.onerror = w.onmessage = null; try { if (w.readyState === 1) { w.send(new Uint8Array([0xe0, 0])); } w.close(); } catch (e) { /* déjà fermé */ } } ouvert = false; }
    };
  }

  /* ---------- le salon ---------- */
  let sa = null, liens = [], cle = null, bat = 0, attentes = [], jeton = 0, avantBat = 0, enPause = false;
  const ecoutes = [];
  const dire = sujet => { const v = vue(); ecoutes.forEach(f => { try { f(v, sujet || 'maj'); } catch (e) { console.error('SHUKIK, réseau', e); } }); };

  function profilPropre(p) {
    p = p && typeof p === 'object' ? p : {};
    const g = p.avatar && p.avatar.genre === 'm' ? 'm' : 'f';
    let a = null; try { a = S.Avatar && S.Avatar.propre(Object.assign({}, p.avatar, { genre: g })); } catch (e) { /* avatar illisible */ }
    return { name: String(p.name == null ? '' : p.name).replace(/\s+/g, ' ').trim().slice(0, 12), avatar: a || (S.Avatar ? S.Avatar.presets(g)[0] : { genre: g }) };
  }
  const entier = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  function coupPropre(a) {
    if (!a || ['play', 'discard', 'pass', 'corner', 'roll'].indexOf(a.type) < 0) return null;
    const r = { type: a.type };
    if (entier(a.card, 0, 1e6)) r.card = a.card;
    if (entier(a.lane, -1, 1)) r.lane = a.lane;
    if (a.target && entier(a.target.row, -20, 20) && entier(a.target.lane, -1, 1)) r.target = { row: a.target.row, lane: a.target.lane };
    return r;
  }
  function garder() { try { if (sa) sessionStorage.setItem(CLE, JSON.stringify(Object.assign({}, sa, { le: Date.now() }))); else sessionStorage.removeItem(CLE); } catch (e) { /* stockage refusé */ } }

  function vue() {
    if (!sa) return null;
    const la = !!sa.autre && !sa.autre.parti && Date.now() - sa.autre.vu < ABSENT;
    return {
      code: sa.code, moi: sa.role, format: sa.format, relie: liens.some(l => l.ouvert), erreur: sa.erreur || null,
      autre: sa.autre ? { name: sa.autre.p.name || 'Joueur ' + (2 - sa.role), avatar: sa.autre.p.avatar, la: la, parti: !!sa.autre.parti, pause: la && !!sa.autre.pause, veut: sa.autre.veut > sa.no } : null,
      veux: sa.veut > sa.no, no: sa.no, depuis: sa.depuis
    };
  }

  async function ouvrir(etat) {
    fermerLiens(); const j = ++jeton; sa = etat; sa.depuis = Date.now(); garder();
    const base = await crypto.subtle.importKey('raw', enc.encode(sa.code), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('shukik-salon'), iterations: 60000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const canal = 'shukik/v1/' + hex(await crypto.subtle.digest('SHA-256', enc.encode('canal ' + sa.code))).slice(0, 32);
    if (j !== jeton) return;
    cle = k; liens = RELAIS.map(u => relais(u, canal, b => { if (j === jeton) recevoir(b, j); }, () => { if (j === jeton) { battre(); dire(); } }));
    let la = null;
    bat = setInterval(() => {
      liens.forEach(l => l.verifier());
      if (Date.now() - avantBat > BAT - 100) battre();
      const v = vue(), c = v.relie + '|' + (v.autre && v.autre.la) + '|' + (Date.now() - sa.depuis > 14000); if (c !== la) { la = c; dire(); }
    }, 1000);
    dire();
  }
  function fermerLiens() { clearInterval(bat); liens.forEach(l => l.fermer()); liens = []; cle = null; jeton++; }

  async function envoyer(o) {
    if (!cle || !sa) return; const l = liens;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, cle, enc.encode(JSON.stringify(Object.assign({ v: VERSION, de: sa.id, r: sa.role }, o)))));
    const b = new Uint8Array(12 + c.length); b.set(iv); b.set(c, 12);
    l.forEach(x => x.publier(b));
  }
  function battre() {
    if (!sa) return; avantBat = Date.now();
    const o = { t: 'b', p: sa.profil, no: sa.no, n: sa.journal.length, veut: sa.veut, z: enPause ? 1 : 0 };
    if (sa.role === 0) { o.inv = sa.autre && !sa.autre.parti ? sa.autre.id : null; o.f = sa.format; o.g = sa.graine; o.s = sa.debut; }
    return envoyer(o);
  }
  const coups = i => envoyer({ t: 'c', no: sa.no, i: i, a: sa.journal.slice(i, i + 200) });

  async function recevoir(b, j) {
    let o; try { o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, cle, b.slice(12)))); } catch (e) { return; }
    if (j !== jeton || !sa || !o || o.de === sa.id || typeof o.de !== 'string' || o.r === sa.role) return;
    if (o.v !== VERSION) { erreur('version'); return; }
    const connu = sa.autre && sa.autre.id === o.de;

    if (o.t === 'x') { if (connu && !sa.autre.parti) { sa.autre.parti = true; garder(); dire(); } return; }

    if (o.t === 'b') {
      if (!connu) {
        // un troisième ne prend la place que si l'invité ne répond plus (lien rouvert dans un autre navigateur)
        if (sa.role === 0 && sa.autre && !sa.autre.parti && Date.now() - sa.autre.vu < ABSENT) return;
        if (sa.role === 1 && o.inv !== sa.id) { if (o.inv) { if (!sa.autre) erreur('plein'); return void 0; } if (!sa.autre) battre(); return; }
        sa.autre = { id: o.de, vu: 0, veut: 0 };
      } else if (sa.role === 1 && o.inv && o.inv !== sa.id) { erreur('plein'); return; }
      const a = sa.autre, etait = connu && !a.parti && Date.now() - a.vu < ABSENT, p = JSON.stringify(profilPropre(o.p)), avant = JSON.stringify(a.p) + a.veut + sa.format + !!a.pause;
      a.vu = Date.now(); a.parti = false; a.p = JSON.parse(p); a.veut = entier(o.veut, 0, 1e6) ? o.veut : 0; a.pause = o.z === 1; sa.erreur = null;
      if (sa.role === 1) {
        if (!S.MATCH.formats[o.f]) { erreur('version'); return; }
        sa.format = o.f;
        if (entier(o.no, 1, 1e6) && o.no !== sa.no && entier(o.g, 0, 4294967295) && entier(o.s, 0, 1)) {
          sa.no = o.no; sa.graine = o.g; sa.debut = o.s; sa.journal = []; sa.annonce = false; sa.vise = entier(o.n, 0, MAX) ? o.n : 0; attentes = [];
        }
        lancerSiPret();
      } else lancerSiDeux();
      if (o.no === sa.no && sa.no && entier(o.n, 0, MAX) && o.n < sa.journal.length) coups(o.n);
      if (!etait) battre();
      if (!etait || avant !== p + a.veut + sa.format + a.pause) { garder(); dire(); }
      return;
    }

    if (o.t === 'c' && connu && o.no === sa.no && Array.isArray(o.a) && entier(o.i, 0, MAX) && o.i <= sa.journal.length) {
      sa.autre.vu = Date.now(); let neuf = false;
      o.a.forEach((c, k) => { if (o.i + k !== sa.journal.length || sa.journal.length >= MAX) return; const x = coupPropre(c); if (x) { sa.journal.push(x); neuf = true; } });
      if (neuf) { garder(); servir(); lancerSiPret(); battre(); }
    }
  }
  function erreur(e) { if (sa.erreur !== e) { sa.erreur = e; dire(); } }

  // l'hôte tire la graine dès que les deux ont dit oui
  function lancerSiDeux() {
    const a = sa.autre; if (sa.role !== 0 || !a || a.parti || sa.veut <= sa.no || a.veut <= sa.no) return;
    sa.no++; const t = crypto.getRandomValues(new Uint32Array(2)); sa.graine = t[0]; sa.debut = t[1] & 1; sa.journal = []; sa.vise = 0; sa.annonce = false; attentes = [];
    garder(); battre(); lancerSiPret();
  }
  function lancerSiPret() { // en reprise, on attend d'abord tout le journal
    if (!sa.no || sa.annonce || !sa.autre || sa.journal.length < (sa.vise || 0)) return;
    sa.annonce = true; sa.veut = Math.max(sa.veut, sa.no); garder(); dire('partie');
  }
  function servir() { attentes = attentes.filter(x => { if (x.i >= sa.journal.length) return true; x.r(sa.journal[x.i]); return false; }); }

  const neuf = (code, role, profil, format) => ({ code: code, role: role, id: hasard(12), profil: profilPropre(profil), format: format, autre: null, no: 0, veut: role, graine: 0, debut: 0, journal: [], vise: 0, annonce: false, erreur: null });

  // de quoi jouer la partie en cours : lu par S.Match
  function partie() {
    if (!sa || !sa.no || !sa.autre) return null;
    const no = sa.no, ici = () => sa && sa.no === no, J = [null, null];
    J[sa.role] = sa.profil; J[1 - sa.role] = sa.autre.p;
    return {
      mode: 'ligne', format: sa.format, seed: sa.graine, starter: sa.debut,
      players: J.map((j, i) => ({ name: j.name || 'Joueur ' + (i + 1), avatar: j.avatar })),
      net: {
        moi: sa.role, reprise: sa.journal.length,
        coup: i => ici() ? sa.journal[i] : undefined,
        attendre: i => new Promise(r => { if (!ici()) return; if (sa.journal[i]) r(sa.journal[i]); else attentes.push({ i: i, r: r }); }),
        jouer(i, a) { if (!ici() || i !== sa.journal.length) return; sa.journal.push(coupPropre(a)); garder(); coups(i); }
      }
    };
  }

  function reveil() { if (!sa || document.hidden) return; liens.forEach(l => { l.verifier(); l.reveiller(); }); battre(); dire(); }
  document.addEventListener('visibilitychange', reveil); addEventListener('online', reveil); addEventListener('pageshow', reveil);

  S.Reseau = {
    possible: possible,
    propre: t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LONG),
    valable: c => c.length === LONG && Array.from(c).every(x => LETTRES.indexOf(x) >= 0),
    creer: (profil, format) => ouvrir(neuf(hasard(LONG), 0, profil, format)),
    rejoindre: (code, profil) => ouvrir(neuf(code, 1, profil, Object.keys(S.MATCH.formats)[0])),
    // après un rechargement de la page : même salon, même place, même match. code : ne reprendre que ce salon
    reprendre(code) {
      let e = null; try { e = JSON.parse(sessionStorage.getItem(CLE) || 'null'); } catch (x) { /* illisible */ }
      if (!e || !possible() || Date.now() - e.le > DUREE || !Array.isArray(e.journal) || !S.MATCH.formats[e.format] || (code && e.code !== code)) return false;
      e.annonce = false; e.erreur = null; e.vise = e.journal.length; if (e.autre) e.autre.vu = 0;
      ouvrir(e).then(() => { if (sa === e) lancerSiPret(); }); return true;
    },
    pret() { if (!sa) return; sa.veut = sa.no + 1; garder(); if (sa.role === 0) lancerSiDeux(); battre(); dire(); },
    quitter() { if (!sa) return; const f = envoyer({ t: 'x' }), l = liens, i = bat; liens = []; clearInterval(i); jeton++; sa = null; attentes = []; garder(); const fin = () => setTimeout(() => l.forEach(x => x.fermer()), 300); f.then(fin, fin); },
    pause(b) { if (enPause !== !!b) { enPause = !!b; battre(); } },
    lien: () => sa ? location.origin + location.pathname + '?salon=' + sa.code : '',
    partie: partie, get vue() { return vue(); },
    ecouter(f) { ecoutes.push(f); return () => { const i = ecoutes.indexOf(f); if (i >= 0) ecoutes.splice(i, 1); }; }
  };
})(window.SHUKIK);
