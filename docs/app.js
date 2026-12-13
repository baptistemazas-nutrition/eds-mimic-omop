const C = { encre: "#0f1d3a", gris: "#5b6472", clair: "#8a93a1", ligne: "#e4e1da", piste: "#eef0f4", orange: "#d55e00", bleu: "#0072b2",
  ciel: "#56b4e9", ambre: "#e69f00", vert: "#009e73", rose: "#cc79a7", prune: "#8e4b80", ocre: "#9a7b1c", rea: "#eceef3", nutri: "#efe4cc" };
const fr = new Intl.NumberFormat("fr-FR");
const $ = s => document.querySelector(s);
const somme = (l, f) => l.reduce((a, x) => a + f(x), 0);
const echapper = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let D, S = [], rendues = new Set(), volet = "hypo", strate = "hopital", quiMaillon = null, quiFiltre = "a-traiter", quiGarde = new Set(), QUI = {};

const SEUIL = 5, petit = n => n > 0 && n < SEUIL, MASQUE = SEUIL === 2 ? "1" : SEUIL === 3 ? "1 ou 2" : `1 à ${SEUIL - 1}`;
const eff = n => petit(n) ? `< ${SEUIL}` : fr.format(n);
const pct = (a, b) => b ? `${Math.round(100 * a / b)} %` : "—";
const part = (a, b) => petit(a) ? `< ${SEUIL}` : `${fr.format(a)} sur ${fr.format(b)} (${pct(a, b)})`;
const gl = v => v == null ? "—" : v.toFixed(2).replace(".", ",");
const jour = j => `J${Math.floor(j)} · ${String(Math.floor((j - Math.floor(j)) * 24)).padStart(2, "0")} h`;
const vegaLocale = { number: { decimal: ",", thousands: " ", grouping: [3], currency: ["", " €"] } };
const VC = { font: "Source Sans 3, system-ui, sans-serif", background: null, view: { stroke: null },
  axis: { labelColor: C.gris, titleColor: C.gris, labelFontSize: 12, titleFontSize: 12, titleFontWeight: 600, gridColor: "#efede7",
          domainColor: C.ligne, tickColor: C.ligne, labelFont: "Source Sans 3, system-ui, sans-serif", titleFont: "Source Sans 3, system-ui, sans-serif" },
  legend: { disable: true }, text: { font: "Source Sans 3, system-ui, sans-serif" } };
const largeur = (sel, marge) => Math.max(240, $(sel).clientWidth - marge);
const dessiner = (cible, spec) => vegaEmbed(cible, { $schema: "https://vega.github.io/schema/vega-lite/v5.json", config: VC, ...spec },
  { actions: false, renderer: "svg", formatLocale: vegaLocale.number });

const POSOLOGIE = { PRN: "si besoin", "Q15MIN:PRN": "toutes les 15 min si besoin", ASDIR: "selon protocole", BREAKFAST: "au petit-déjeuner", LUNCH: "au déjeuner",
  DINNER: "au dîner", HS: "au coucher", QHS: "au coucher", ONCE: "une fois", INFUSION: "perfusion continue", "TITRATE TO": "à adapter",
  DAILY: "une fois par jour", BID: "deux fois par jour", TID: "trois fois par jour", QID: "quatre fois par jour", Q6H: "toutes les 6 h", Q8H: "toutes les 8 h", Q12H: "toutes les 12 h" };

function legende(el, items) {
  el.innerHTML = items.map(([lib, coul, forme = ""]) => `<span><i class="${forme}" style="background:${coul}"></i>${lib}</span>`).join("");
}

function kpi(classe, val, lib, det, ratio) {
  return `<div class="carte kpi ${classe}"><div class="val">${val}</div><div class="lib">${lib}</div><div class="det">${det}</div>
    ${ratio == null ? "" : `<div class="jauge"><i style="width:${Math.round(100 * ratio)}%"></i></div>`}</div>`;
}

function barres(el, lignes, note = !el.closest("#indicateurs")) {
  const cache = lignes.some(l => l[0] !== null && petit(l[1]));
  el.innerHTML = lignes.filter(l => l[0] === null || l[2] !== 0).map(([titre, a, b, foc, q]) => titre === null ? `<p class="petit" style="margin-top:6px">${a}</p>` :
    `<${q ? `button type="button" data-q="${q}" title="Voir ces patients"` : "div"} class="barre-h ${foc ? "foc" : ""} ${petit(a) ? "masque" : ""}${q ? " clic" : ""}"><span>${titre}${q ? ' <small class="voir-p">voir les patients</small>' : ""}</span><i><em style="width:${petit(a) || !b ? 0 : Math.round(100 * a / b)}%"></em></i><b>${part(a, b)}</b></${q ? "button" : "div"}>`).join("")
    + (cache && note ? `<p class="petit">« &lt; ${SEUIL} » : effectif de ${MASQUE}, masqué.</p>` : "");
}

const rat = (a, b) => petit(a) || !b ? null : a / b;

const patientsDe = g => new Set(g.map(s => s.patient)).size;
const nomPatient = s => `Patient ${s.num}`;
const nomService = s => D.meta.services[s.service]?.[0] ?? "Urgences";
const sexeAge = s => `${s.sexe === "F" ? "Femme" : "Homme"}, ${s.age}&nbsp;ans`;

let CASC = { maillons: [], lignes: [] }, ouverte = false, quiGroupe = null, GRP = [], bullesEcoutees = false;
const ef = n => eff(n).replace(" ", " "), pc = (a, b) => pct(a, b).replace(" ", " "), nbTxt = n => petit(n) ? `moins de ${SEUIL}` : fr.format(n);
const peu = (a, b) => b > 0 && a / b < .5, accorde = (n, u) => n < 2 ? u.replace(/s(?= |$)/g, "") : u;
const bulle = (id, def) => `<div class="c-bulle" id="${id}" role="note" hidden><b class="c-bulle-t">Comment c'est calculé</b><dl>${def.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join("")}</dl></div>`;

const maillon = (it, t) => {
  const m = it.n, cls = `c-ligne${it.racine ? " racine" : ""}${it.enfants ? " parent" : ""}${it.suite ? " suite" : ""}`;
  if (it.racine) return `<div class="${cls}" style="--d:${it.d}"><div class="c-gout"><i class="c-pop" aria-hidden="true"></i></div>
    <div class="c-carte"><div class="c-txt"><span class="c-sur">Point de départ</span><b class="c-titre">${m.lib}</b>${m.det ? `<span class="c-parmi">${m.det}</span>` : ""}</div>
      <div class="c-piste">${it.piste ? '<span class="c-barre base"><i style="--p:100"></i></span><span class="c-sous">la base, 100&nbsp;%</span>' : ""}</div>
      <div class="c-chiffre"><b>${fr.format(m.n)}</b><span>${m.unite}</span></div></div></div>`;
  const k = String(m.i), ouvert = quiMaillon === k, v = mesure(m.a, m.b), id = `def-${volet}-${k}`;
  const barre = v.peu ? "" : v.masque ? `<i class="c-int" style="--lo:${(100 * v.lo).toFixed(2)};--hi:${(100 * v.hi).toFixed(2)}"></i>` : `<i style="--p:${(100 * v.lo).toFixed(2)}"></i>`;
  const sous = v.peu ? `moins de ${SEUIL} ${m.unite}` : v.masque ? `moins de ${SEUIL} ${m.unite} sur ${fr.format(m.b)}` : `<b>${fr.format(m.a)}</b> ${accorde(m.a, m.unite)} sur ${fr.format(m.b)}`;
  return `<div class="${cls}${ouvert ? " ouvert" : ""}" style="--d:${it.d}" data-m="${k}"><div class="c-gout"><span class="c-rang" aria-hidden="true">${m.rang}</span></div>
    <div class="c-carte"><div class="c-txt"><h4 class="c-titre"><button type="button" class="c-ouvrir" aria-expanded="${ouvert}" aria-controls="qui"><span class="vh">Indicateur ${m.rang}&nbsp;: </span>${m.titre}</button><button type="button" class="c-info" aria-expanded="false" aria-controls="${id}" title="Comment cet indicateur est calculé"><span aria-hidden="true">i</span><span class="vh">Comment cet indicateur est calculé</span></button></h4>
        <span class="c-parmi">${m.parmi}</span>${m.plus ? `<span class="c-plus">${m.plus}</span>` : ""}</div>
      <div class="c-piste"><span class="c-barre">${barre}</span><span class="c-sous">${sous}</span></div>
      <div class="c-chiffre"><b>${v.peu ? "—" : v.masque ? `&lt;&nbsp;${SEUIL}` : pc(m.a, m.b)}</b><span class="c-voir" aria-hidden="true">${ouvert ? "Patients&nbsp;▴" : "Patients&nbsp;▾"}</span></div>
      ${bulle(id, m.def)}</div></div>`;
};
function ouvrirQui(k) {
  quiMaillon = quiMaillon === k ? null : k; quiFiltre = QUI[k]?.info ? "tous" : "a-traiter"; quiGarde.clear(); quiGroupe = null;
  if (quiMaillon == null || CASC.maillons[k]?.ind == null) strate = "hopital";
  rendreVolet();
  const q = $("#qui");
  if (quiMaillon != null && q.getBoundingClientRect().top > innerHeight * .6) q.scrollIntoView({ behavior: "smooth", block: "start" });
}
function phares(maillons, racines = [], constats = [], prudence = "") {
  maillons.forEach((m, i) => { m.i = i; if (m.qui) QUI[i] = m.qui; });
  if (quiMaillon === "cle") { const c = INDICATEURS[volet].findIndex(x => x.cle), i = maillons.findIndex(m => m.ind === c); quiMaillon = i < 0 ? null : String(i); }
  const L = [], visite = (n, d, racine, dernier) => {
    const kids = racine ? maillons.filter(m => m.de == null && m.racine === n.j) : maillons.filter(m => m.de === n.i);
    L.push({ n, d, racine, suite: !dernier, enfants: kids.length > 0, nouvel: racine && L.length > 0 });
    kids.forEach((m, x) => visite(m, d + 1, false, x === kids.length - 1));
  };
  racines.forEach((r, j) => { r.j = j; visite(r, 0, true, true); });
  const bande = (A, B) => {
    const m = B.n;
    if (B.racine) return null;
    if (A.racine) return m.de == null && m.racine === A.n.j && m.b === A.n.n ? { p: 1, meme: true } : null;
    if (m.de === A.n.i) { const v = mesure(A.n.a, A.n.b); return v.hi == null ? null : { p: v.hi }; }
    return m.de != null && m.de === A.n.de && m.b === A.n.b ? { p: 1, meme: true } : null;
  };
  const liens = L.map((B, t) => t ? bande(L[t - 1], B) : null);
  L.forEach((it, t) => { if (it.racine) it.piste = !!liens[t + 1]; });
  CASC = { maillons, lignes: L };
  $("#phares").innerHTML = L.map((it, t) => (t ? `<div class="c-lien${it.nouvel ? " large" : ""}" style="--d:${L[t - 1].d};--dd:${it.d - L[t - 1].d}" aria-hidden="true">${liens[t] ? `<i class="c-zoom${liens[t].meme ? " meme" : ""}" style="--p:${(100 * liens[t].p).toFixed(2)}"></i>` : ""}</div>` : "") + maillon(it, t)).join("");
  $("#phares").querySelectorAll(".c-ouvrir").forEach(b => b.onclick = () => ouvrirQui(b.closest("[data-m]").dataset.m));
  $("#phares").querySelectorAll(".c-info").forEach(b => b.onclick = e => { e.stopPropagation(); basculerBulle(b); });
  const [nom, , , , q, pq] = VOLETS[volet], axe = AXES.find(a => a[2].includes(volet)), casc = maillons.some(m => m.de != null);
  $("#ind-fam").innerHTML = `<p class="fam-fil"><span>${axe[0]} · ${axe[1]}</span><span aria-hidden="true">›</span><b>${nom}</b></p><h2>${q}</h2><p class="fam-pq"><b>Pourquoi&nbsp;?</b> ${pq}</p>`;
  $("#ind-constats").hidden = !constats.length;
  $("#ind-constats").innerHTML = `<p class="k-t">Constats clés</p><ul>${constats.map(c => `<li>${c}</li>`).join("")}</ul>${prudence ? `<p class="k-p">${prudence}</p>` : ""}`;
  $("#ind-liste").textContent = `Les ${EN_MOTS[maillons.length]} indicateurs${casc ? ", en cascade" : ""}`;
  $("#casc-lecture").innerHTML = LECTURE[volet];
  codesMimic();
  $("#casc-legende").innerHTML = [liens.some(x => x && !x.meme) && '<span><i class="lg-zoom"></i>se calcule parmi les cas de l\'indicateur au-dessus</span>',
    liens.some(x => x?.meme) && '<span><i class="lg-meme"></i>même base que la ligne au-dessus</span>',
    maillons.some(m => mesure(m.a, m.b).masque) && `<span><i class="lg-masque"></i>«&nbsp;&lt;&nbsp;${SEUIL}&nbsp;»&nbsp;: effectif de ${MASQUE}, masqué</span>`,
    '<span><i class="lg-info">i</i>comment l\'indicateur est calculé</span>', "<span>un clic sur un indicateur ouvre ses patients, sa fiche pratique et ses vues par service</span>"].filter(Boolean).join("");
}
const fermerBulles = () => document.querySelectorAll("#indicateurs .c-bulle:not([hidden])").forEach(x => {
  x.hidden = true; const b = document.querySelector(`[aria-controls="${x.id}"]`); b?.setAttribute("aria-expanded", "false"); b?.closest(".c-ligne")?.classList.remove("bulle"); });
function basculerBulle(b) {
  const el = document.getElementById(b.getAttribute("aria-controls")), ouvrir = el.hidden;
  fermerBulles();
  if (ouvrir) { el.hidden = false; b.setAttribute("aria-expanded", "true"); b.closest(".c-ligne").classList.add("bulle"); }
}
function ecouteBulles() {
  if (bullesEcoutees) return;
  bullesEcoutees = true;
  document.addEventListener("click", e => { if (!e.target.closest(".c-info, .c-bulle")) fermerBulles(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && document.querySelector("#indicateurs .c-bulle:not([hidden])")) { e.stopPropagation(); fermerBulles(); } }, true);
}
function rendreVolet() { QUI = {}; VOLETS[volet][3](); panneau(); }
function panneau() {
  const el = $("#qui"), M = QUI[quiMaillon], m = CASC.maillons[quiMaillon];
  el.hidden = !M;
  if (!M) return;
  const vues = m?.ind != null;
  if (!vues) strate = "hopital";
  const fiches = (FICHES_FAM[volet]).map(f => `<a class="fiche-lien" href="fiches/${f}.pdf" target="_blank" rel="noopener">Fiche pratique · ${FICHES[f]}<span aria-hidden="true">&nbsp;↗</span><span class="vh"> (PDF, nouvel onglet)</span></a>`).join("");
  $("#qui-entete").innerHTML = `<div class="qe-tete">${m ? `<span class="c-rang" aria-hidden="true">${m.rang}</span>` : ""}
      <div class="qe-id"><span class="qe-sur">${m ? `Indicateur ${m.rang} sur ${CASC.maillons.length} · ${VOLETS[volet][0]}` : `${VOLETS[volet][0]} · détail`}</span><h3>${m ? m.titre : M.titre}</h3>${m ? `<p class="qe-parmi">${m.parmi}</p>` : ""}</div>
      <button type="button" class="qe-x" aria-label="Fermer le détail">×</button></div>
    <div class="qe-pf${m ? "" : " sans-rang"}">${m?.pourquoi ? `<p class="qe-pq"><b>Pourquoi&nbsp;?</b> ${m.pourquoi}</p>` : ""}<p class="qe-fiches">${fiches}</p></div>
    <div class="qe-barre">${vues ? `<div class="qe-g"><span class="qe-l" id="lbl-vue">Voir</span><div class="seg" role="group" aria-labelledby="lbl-vue">${Object.entries(STRATES).map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${k === strate}">${l}</button>`).join("")}</div></div>` : ""}
      <div class="qe-g"${strate === "hopital" ? "" : " hidden"}><span class="qe-l" id="lbl-filtre">Patients</span><div class="seg" id="qui-filtres" role="group" aria-labelledby="lbl-filtre"></div></div></div>`;
  $("#qui-entete .qe-x").onclick = () => ouvrirQui(quiMaillon);
  $("#qui-entete").querySelectorAll("[data-v]").forEach(b => b.onclick = () => { strate = b.dataset.v; quiGroupe = null; panneau(); });
  $("#qui-corps").hidden = strate !== "hopital";
  $("#vue-strates").hidden = strate === "hopital";
  if (strate === "hopital") liste(M); else vueStrates(m);
}

const ADO = { metformine: "Metformine", sulfamide: "Sulfamide", idpp4: "iDPP-4", isglt2: "iSGLT2", aglp1: "aGLP-1", glitazone: "Glitazone" };
const oui = (v, o = "oui", n = "non") => v ? `<span class="v-ok">✓ ${o}</span>` : `<span class="v-ko"><i class="pt"></i>${n}</span>`;
const partiel = (k, n, o, non) => k >= n ? `<span class="v-ok">✓ ${o}</span>` : k ? `<span class="v-ko">${k} sur ${n}</span>` : `<span class="v-ko"><i class="pt"></i>${non}</span>`;
const traitement = s => {
  const l = [s.insuline && "insuline", ...(s.classes || []).filter(k => ADO[k]).map(k => ADO[k].toLowerCase())].filter(Boolean);
  if (s.ado && l.length === (s.insuline ? 1 : 0)) l.push("antidiabétique oral");
  return l.join(", ") || "aucun antidiabétique";
};
const AUTRES_TT = { statine: "statine", iec_ara2: "IEC ou ARA2" };
const traitementTout = s => { const au = (s.classes || []).filter(k => AUTRES_TT[k]).map(k => AUTRES_TT[k]); return traitement(s) + (au.length ? ` · ${au.join(", ")}` : ""); };
const sulfa70 = s => s.age >= 70 && aClasse(s, "sulfamide");
const libTerrain = s => s.terrain === "pas de diabète connu" ? "Pas de diabète connu" : s.terrain === "diabète documenté" ? (/^type/.test(s.type ?? "") ? `Diabète de ${s.type}` : "Diabète documenté") : "HbA1c ≥ 6,5&nbsp;% sans diabète codé";
const comorbidites = s => [s.cv && "maladie cardiovasculaire", s.ic && "insuffisance cardiaque", s.mrc && "maladie rénale chronique",
  ...(s.complications || []).filter(k => k === "oeil" || k === "neuro").map(k => k === "oeil" ? "rétinopathie" : "neuropathie"),
  s.imc >= 30 && s.imc < 100 && "situation d'obésité"].filter(Boolean);
const caract = (s, koT) => { const co = comorbidites(s);
  return `<div class="car"><span class="car-a">${sexeAge(s)}</span><span>${libTerrain(s)}${co.length ? `<span class="car-co"> · ${co.join(", ")}</span>` : ""}</span>
    <span class="car-t${koT ? " ko-in" : ""}">${traitementTout(s)}${koT ? ` · <b>${koT}</b>` : ""}</span></div>`; };
const COL_PATIENT = ["Patient", s => `<b class="lien-p">${nomPatient(s)}</b><br><span class="petit">séjour ${s.rang} sur ${s.sejours}</span>`];
const COL_SERVICE = ["Service", s => `${nomService(s)}${s.rea ? '<br><span class="petit">et réanimation</span>' : ""}`];

const NUM_SERVICE = { MED: 21, CMED: 22, NMED: 23, OMED: 24, PSYCH: 25, SURG: 31, CSURG: 32, NSURG: 33, VSURG: 34, TSURG: 35, ORTHO: 36, TRAUM: 37, GYN: 38 };
const contact = s => { const n = NUM_SERVICE[s.service] ?? 11, nom = nomService(s);
  return { nom, inf: `01 99 00 ${n} 10`, med: `01 99 00 ${n} 20`, mail: `${nom.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "-")}@hopital.example` }; };
const tel = n => `tel:+33${n.replace(/\s/g, "").slice(1)}`;
const SUIVI_CLE = "ilot-suivi";
let SUIVI = {};
try { SUIVI = JSON.parse(localStorage.getItem(SUIVI_CLE) || "{}") || {}; } catch (e) { SUIVI = {}; }
const sauverSuivi = () => { try { localStorage.setItem(SUIVI_CLE, JSON.stringify(SUIVI)); } catch (e) { } };
const cleSuivi = s => `sejour:${s.id}`;
const horodate = t => { const d = new Date(t); return `le ${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ")}`; };
let minuteurToast;
function toast(m) { const t = $("#toast"); t.innerHTML = m; t.hidden = false; clearTimeout(minuteurToast); minuteurToast = setTimeout(() => t.hidden = true, 5000); }

const FILTRES = [["a-traiter", "À traiter"], ["traitees", "Traitées"], ["tous", "Tous"]];
function liste(M) {
  const el = $("#qui-corps"), seg = $("#qui-filtres"), L = quiGroupe ? M.lignes.filter(quiGroupe.f) : M.lignes, avecM = !!CASC.maillons[quiMaillon];
  const revoir = s => M.revoir ? !!M.revoir(s) : M.cols.some(c => c[2]?.(s)), fait = s => !!SUIVI[cleSuivi(s)]?.traitee;
  const n = { "a-traiter": L.filter(s => revoir(s) && !fait(s)).length, traitees: L.filter(s => revoir(s) && fait(s)).length, tous: L.length };
  const garde = s => quiFiltre === "tous" || quiGarde.has(s.id) || (revoir(s) && (quiFiltre === "traitees") === fait(s));
  const vis = L.filter(garde).sort((a, b) => revoir(b) - revoir(a) || (M.tri ? M.tri(a, b) : 0));
  const cols = [COL_PATIENT, COL_SERVICE, ["Caractéristiques du patient", s => caract(s, M.koTraitement?.(s))], ...M.cols];
  if (seg) {
    seg.innerHTML = FILTRES.map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${quiFiltre === k}">${l} <b>${n[k]}</b></button>`).join("");
    seg.querySelectorAll("button").forEach(b => b.onclick = () => { quiFiltre = b.dataset.f; quiGarde.clear(); liste(M); });
  }
  el.innerHTML = `<div class="qui-tete"><div>${avecM ? `<h4>${M.titre}</h4>` : ""}<span class="petit">${M.note}&nbsp;; un clic sur un patient ouvre le détail de son séjour.</span></div>
      ${quiGroupe ? `<button type="button" class="filtre-g" data-sans-g><span>Filtre&nbsp;: ${quiGroupe.nom}</span><span aria-hidden="true">×</span><span class="vh">, retirer ce filtre</span></button>` : ""}</div>
    <div class="tableau"><table class="t-qui"><thead><tr>${cols.map(([t]) => `<th>${t}</th>`).join("")}<th>Contacter le service</th><th>Suivi</th></tr></thead><tbody>${vis.map(s => {
      const k = SUIVI[cleSuivi(s)] || {}, ct = contact(s), r = revoir(s);
      return `<tr class="${r ? "a-revoir" : "sans-alerte"}${k.traitee ? " faite" : ""}" data-id="${s.id}">${cols.map(([, f, ko]) => `<td${ko?.(s) ? ' class="ko"' : ""}>${f(s)}</td>`).join("")}
        <td class="act"><div class="contacts"><button type="button" class="b-ecrire" data-act="ecrire">✉ Écrire</button><a class="b-tel" href="${tel(ct.inf)}" data-act="appel" title="Poste de soins, ${ct.nom}">☎ ${ct.inf}</a>${k.contact ? `<span class="journal">✓ ${k.contact.type === "message" ? "message envoyé" : "appel"} ${horodate(k.contact.t)}</span>` : ""}</div></td>
        <td class="act">${r ? `<button type="button" class="etat${k.traitee ? " ok" : ""}" data-act="etat" aria-pressed="${!!k.traitee}">${k.traitee ? "✓ Traitée" : "À traiter"}</button>${k.traitee ? `<span class="journal">${horodate(k.traitee)}</span>` : ""}` : '<span class="petit">rien à signaler</span>'}</td></tr>`; }).join("")
      || `<tr><td class="vide" colspan="${cols.length + 2}">${quiFiltre === "a-traiter" ? "Plus rien à traiter&nbsp;: toutes les alertes de cette liste ont été traitées." : "Aucune alerte traitée pour l'instant."}</td></tr>`}</tbody></table></div>
    <div class="qui-pied"><p class="petit legende-ko"><i></i>critère non rempli, à voir avec le service. Les contacts et les alertes traitées restent enregistrés dans ce navigateur.</p><button type="button" class="lien-btn" data-raz>Remettre le suivi à zéro</button></div>`;
  el.querySelector("[data-sans-g]")?.addEventListener("click", () => { quiGroupe = null; liste(M); });
  el.querySelector("[data-raz]").onclick = () => { L.forEach(x => delete SUIVI[cleSuivi(x)]); sauverSuivi(); quiGarde.clear(); liste(M); };
  el.querySelectorAll("tbody tr[data-id]").forEach(tr => {
    const s = S.find(x => x.id === +tr.dataset.id);
    tr.onclick = e => { if (!e.target.closest("td.act")) ouvrirPatient(s.patient, s.rang); };
    tr.querySelectorAll("[data-act]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      const k = SUIVI[cleSuivi(s)] ??= {};
      if (b.dataset.act === "etat") {
        k.traitee = k.traitee ? null : Date.now(); sauverSuivi(); quiGarde.add(s.id); liste(M);
        toast(k.traitee ? `${nomPatient(s)}, séjour ${s.rang}&nbsp;: marqué comme traité, pour tous les indicateurs.` : `${nomPatient(s)}, séjour ${s.rang}&nbsp;: remis à traiter.`);
      } else if (b.dataset.act === "appel") { k.contact = { type: "appel", t: Date.now() }; sauverSuivi(); setTimeout(() => liste(M), 400); }
      else ouvrirContact(s, M);
    });
  });
}

const FICHES = { hypoglycemie: "Hypoglycémie : conduite à tenir", hyperglycemie: "Hyperglycémie : conduite à tenir", depistage: "Dépistage d'un diabète méconnu", "suivi-diabete": "Suivi du patient diabétique", algorithme: "Prise en charge du diabète de type 2" };
const FICHE_VOLET = { hypo: "hypoglycemie", hyper: "hyperglycemie", depistage: "depistage", diabete: "suivi-diabete" };
const POINTS = [[s => s.insuline && !s.protocole, () => msgProtocole, "hypoglycemie"],
  [s => s.severes > s.severes_resucrees || s.severes > s.severes_controlees, () => msgHypo, "hypoglycemie"],
  [s => s.sup250 && !s.insuline_6h, () => msgHyper, "hyperglycemie"],
  [s => critereDepistage(s) && !s.insuline && !s.ado, () => msgDepistage, "depistage"],
  [s => estDiabetique(s) && !s.hba1c, () => msgA1c, "suivi-diabete"],
  [s => estDiabetique(s) && s.a1c != null && s.a1c > cibleA1c(s), () => msgCible, "suivi-diabete"],
  [s => estDiabetique(s) && ldlHaut(s) && !aClasse(s, "statine"), () => msgStatine, "suivi-diabete"]];
const pointsDe = s => POINTS.filter(([ok]) => ok(s)).map(([, m, f]) => ({ m: m(), f }));
const corps = (s, m) => m(s).slice(entete(s).length).replace(SIGNATURE, "").replace(joint, "").trim();
const messageSejour = (s, M) => {
  const P = pointsDe(s);
  if (P.length < 2) return M.message(s);
  return `${entete(s).replace(/, $/, "")}, plusieurs points à revoir :\n\n${P.map((p, i) => `${i + 1}. ${corps(s, p.m).replace(/^./, x => x.toUpperCase())}`).join("\n\n")}\n\nLes fiches pratiques correspondantes sont jointes.${SIGNATURE}`;
};
function ouvrirContact(s, M) {
  const ct = contact(s), dlg = $("#contact"), P = pointsDe(s), defauts = new Set([M.fiche ?? FICHE_VOLET[volet], ...(P.length > 1 ? P.map(p => p.f) : [])]);
  dlg.innerHTML = `<form method="dialog" class="dlg">
    <div class="dlg-tete"><div><span class="surtitre">Contacter le service</span><h3>${ct.nom}</h3><span class="petit">${nomPatient(s)} · séjour ${s.rang} · ${sexeAge(s)}</span></div><button value="fermer" class="dlg-x" aria-label="Fermer">×</button></div>
    <div class="dlg-coord"><a href="${tel(ct.inf)}"><b>☎ ${ct.inf}</b><span>Poste de soins · infirmier ou infirmière</span></a><a href="${tel(ct.med)}"><b>☎ ${ct.med}</b><span>Médecin du service</span></a><span><b>✉ ${ct.mail}</b><span>Secrétariat médical</span></span></div>
    <label class="dlg-champ"><span>Votre message${P.length > 1 ? ` <em class="dlg-cumul">${P.length} points regroupés, tous indicateurs confondus</em>` : ""}</span><textarea rows="${P.length > 1 ? 16 : 11}">${echapper(messageSejour(s, M))}</textarea></label>
    <fieldset class="dlg-fiches"><legend>Joindre une fiche pratique</legend>${Object.entries(FICHES).map(([k, t]) => `<label><input type="checkbox" value="${k}"${defauts.has(k) ? " checked" : ""}><span>${t}</span><a href="fiches/${k}.pdf" target="_blank" rel="noopener">voir ↗</a></label>`).join("")}</fieldset>
    <p class="petit dlg-note">Démonstration&nbsp;: coordonnées fictives, aucun message n'est réellement envoyé. À l'hôpital, l'envoi passerait par une messagerie sécurisée de santé (MSSanté).</p>
    <div class="dlg-pied"><button value="annuler" class="btn-sec">Annuler</button><button value="envoyer" class="btn-plein">Envoyer le message</button></div></form>`;
  dlg.onclose = () => {
    if (dlg.returnValue !== "envoyer") return;
    const f = [...dlg.querySelectorAll(".dlg-fiches input:checked")].map(i => FICHES[i.value]);
    (SUIVI[cleSuivi(s)] ??= {}).contact = { type: "message", t: Date.now() }; sauverSuivi();
    toast(`Message envoyé à ${ct.nom}${f.length ? `, avec ${f.length > 1 ? "les fiches" : "la fiche"} «&nbsp;${f.join("&nbsp;», «&nbsp;")}&nbsp;»` : ""} <span class="petit">(démonstration)</span>`);
    liste(M);
  };
  dlg.returnValue = "";
  dlg.showModal();
}

const entete = s => `Bonjour,\n\nL'entrepôt Îlot signale, pour ${nomPatient(s)} (séjour ${s.rang}, ${s.sexe === "F" ? "femme" : "homme"} de ${s.age} ans, ${nomService(s).toLowerCase()}), `;
const SIGNATURE = "\n\nJe reste joignable pour en parler.\nBien cordialement,\nL'équipe de diabétologie";
const joint = " La fiche pratique est jointe.";
const msgProtocole = s => `${entete(s)}un traitement par insuline sans protocole de resucrage prescrit.\n\nPourriez-vous prescrire le protocole hypoglycémie du service : resucrage immédiat si la glycémie passe sous 0,70 g/L, puis glycémie de contrôle 15 minutes après ?${joint}${SIGNATURE}`;
const msgHypo = s => {
  const r = s.severes > s.severes_resucrees, c = s.severes > s.severes_controlees;
  const manque = r && c ? "sans resucrage ni glycémie de contrôle tracés dans l'heure" : r ? "sans resucrage tracé dans l'heure" : c ? "sans glycémie de contrôle tracée dans l'heure" : "";
  const quoi = s.severes > 1 ? `${s.severes} hypoglycémies de niveau 2 (jusqu'à ${gl(s.gmin)} g/L)${manque ? `, dont au moins une ${manque}` : ""}` : `une hypoglycémie de niveau 2 à ${gl(s.gmin)} g/L${manque ? `, ${manque}` : ""}`;
  return `${entete(s)}${quoi}.\n\nConduite à tenir : resucrer sans attendre (15 g de sucre par la bouche, ou glucosé à 30 % par voie veineuse si le patient ne peut pas avaler), recontrôler la glycémie 15 minutes après, puis rechercher la cause et réduire le traitement hypoglycémiant${sulfa70(s) ? " (ici, un sulfamide après 70 ans, à reconsidérer)" : ""}.${joint}${SIGNATURE}`;
};
const msgHyper = s => s.sup250 && !s.insuline_6h
  ? `${entete(s)}une glycémie à ${gl(s.gmax)} g/L sans insuline rapide dans les 6 heures.\n\nPourriez-vous administrer de l'insuline sans attendre (insuline basale et doses de correction), rechercher une cétose (cétonémie capillaire) et des signes de décompensation : déshydratation, vomissements, troubles de la conscience ?${joint}${SIGNATURE}`
  : !s.insuline && !s.ado
  ? `${entete(s)}une glycémie à ${gl(s.gmax)} g/L sans traitement hypoglycémiant pendant le séjour.\n\nPourriez-vous recontrôler la glycémie et, si elle atteint 1,80 g/L ou plus à deux reprises en 24 heures, débuter un traitement (le plus souvent de l'insuline à l'hôpital) ? Pensez aussi à doser l'HbA1c si elle n'a pas été faite depuis 3 mois.${joint}${SIGNATURE}`
  : `${entete(s)}une glycémie à ${gl(s.gmax)} g/L, sous ${traitement(s)}.\n\nPourriez-vous vérifier que le traitement est adapté, avec une cible de 1,40 à 1,80 g/L pour la plupart des patients hospitalisés ?${joint}${SIGNATURE}`;
const critereTexte = s => [s.matin126 && `une glycémie du matin ≥ 1,26 g/L${s.matin126 > 1 ? ` (${s.matin126} jours)` : ""}`, s.hba1c65 && "une HbA1c ≥ 6,5 %"].filter(Boolean).join(" et ");
const msgDepistage = s => {
  const traite = s.insuline || s.ado, connu = estDiabetique(s);
  const constat = `${critereTexte(s)}${traite ? `, sous ${traitement(s)}` : `, sans traitement antidiabétique${connu ? " alors qu'un diabète est connu" : " et sans diabète connu"}`}`;
  const demande = connu ? "Pourriez-vous réévaluer le traitement du diabète avant la sortie ?"
    : `Pourriez-vous ${s.hba1c ? "" : "doser l'HbA1c pendant le séjour, "}signaler cette hyperglycémie dans le courrier de sortie et prévoir un contrôle de la glycémie à jeun avec le médecin traitant dans le mois qui suit la sortie ?`;
  return `${entete(s)}${constat}.\n\n${demande}${joint}${SIGNATURE}`;
};

const C_HYPO = [["Hypoglycémie de niveau 2", s => s.severes ? `<b>${gl(s.gmin)}&nbsp;g/L</b>${s.severes > 1 ? `<br><span class="petit">${s.severes} épisodes</span>` : ""}` : '<span class="petit">aucune</span>'],
  ["Protocole prévu", s => s.insuline ? oui(s.protocole) : '<span class="petit">sans insuline</span>', s => s.insuline && !s.protocole],
  ["Resucrée dans l'heure", s => s.severes ? partiel(s.severes_resucrees, s.severes, "oui", "non") : "—", s => s.severes > s.severes_resucrees],
  ["Recontrôlée dans l'heure", s => s.severes ? partiel(s.severes_controlees, s.severes, "oui", "non") : "—", s => s.severes > s.severes_controlees]];
const koSulfa = s => sulfa70(s) && "sulfamide après 70 ans";
const C_HYPER = [["Glycémie la plus haute", s => `<b>${gl(s.gmax)}&nbsp;g/L</b>${s.sup250 ? '<br><span class="petit">hyperglycémie majeure</span>' : ""}`],
  ["Traité pendant le séjour", s => s.insuline || s.ado ? `<span class="v-ok">✓ ${traitement(s)}</span>` : '<span class="v-ko"><i class="pt"></i>aucun traitement</span>', s => !s.insuline && !s.ado],
  ["Insuline rapide dans les 6 h", s => s.sup250 ? oui(s.insuline_6h) : '<span class="petit">non concerné</span>', s => s.sup250 && !s.insuline_6h]];
const C_DEP = [["Glycémie ou HbA1c", s => [s.matin126 && `glycémie du matin ≥ 1,26&nbsp;g/L${s.matin126 > 1 ? `<br><span class="petit">${s.matin126} jours</span>` : ""}`, s.hba1c65 && "HbA1c ≥ 6,5&nbsp;%"].filter(Boolean).join("<br>")],
  ["Traitement antidiabétique", s => s.insuline || s.ado ? `<span class="v-ok">✓ ${traitement(s)}</span>` : '<span class="v-ko"><i class="pt"></i>aucun</span>', s => !s.insuline && !s.ado],
  ["HbA1c dosée", s => oui(s.hba1c), s => !s.hba1c && !s.insuline && !s.ado]];

function vHypo() {
  const avec = S.filter(s => s.glycemies), sev = S.filter(s => s.severes), ins = S.filter(s => s.insuline), prot = ins.filter(s => s.protocole);
  const n = somme(S, s => s.severes), res = somme(S, s => s.severes_resucrees), ctl = somme(S, s => s.severes_controlees), pSev = patientsDe(sev), parGmin = (a, b) => a.gmin - b.gmin;
  const base = { cols: C_HYPO, koTraitement: koSulfa, fiche: "hypoglycemie", message: msgHypo, tri: parGmin }, sevProt = sev.filter(s => s.protocole).length, N2 = { sur: "hypoglycémies de niveau 2" };
  phares([
    { rang: 1, racine: 0, ind: 0, titre: "Protocole hypoglycémie prévu", a: prot.length, b: ins.length, unite: "séjours", parmi: `parmi les ${fr.format(ins.length)} séjours sous insuline`, plus: `chez ${ef(patientsDe(prot))} des ${patientsDe(ins)} patients sous insuline`,
      def: [["Compté", "les séjours avec un resucrage prescrit «&nbsp;si besoin&nbsp;»&nbsp;: glucose IV, gel de glucose ou glucagon"], ["Parmi", "les séjours où de l'insuline a été administrée"], ["Source", "ordonnances validées par la pharmacie&nbsp;; insuline de l'eMAR (scan au lit du patient) et des pompes de réanimation"]],
      pourquoi: "Tout patient sous insuline ou sulfamide a un protocole de resucrage prescrit, que l'infirmier peut déclencher sans attendre le médecin.",
      qui: { ...base, titre: "Séjours sous insuline&nbsp;: le protocole de resucrage était-il prévu&nbsp;?", note: `${ins.length} séjours`, lignes: ins, revoir: s => !s.protocole, message: msgProtocole, tri: null } },
    { rang: 2, racine: 1, ind: 1, titre: "Hypoglycémie de niveau 2 (&lt;&nbsp;0,54&nbsp;g/L)", a: sev.length, b: avec.length, unite: "séjours", parmi: `parmi les ${fr.format(avec.length)} séjours avec au moins une glycémie`, plus: `${ef(n)} hypoglycémies, chez ${ef(pSev)} patients sur ${patientsDe(avec)}`,
      strate: { lib: "Hypoglycémie de niveau 2", alerte: "hypoglycémies de niveau 2 plus fréquentes" },
      def: [["Compté", "les séjours avec au moins une glycémie &lt;&nbsp;0,54&nbsp;g/L (3&nbsp;mmol/L), niveau&nbsp;2 de l'ADA&nbsp;; chaque glycémie sous ce seuil compte pour une hypoglycémie"], ["Parmi", "les séjours avec au moins une glycémie"], ["Source", "laboratoire (sang veineux ou gaz du sang) et glycémies capillaires de la feuille de réanimation, sans les recopies du laboratoire"]],
      pourquoi: "Sous 0,54&nbsp;g/L, l'hypoglycémie est cliniquement significative&nbsp;: le cerveau manque de sucre (confusion, convulsions, coma), avec un risque de chute et de troubles du rythme cardiaque.",
      qui: { ...base, titre: "Qui fait une hypoglycémie de niveau 2, et a-t-elle été prise en charge&nbsp;?", note: `${sev.length} séjours, de la glycémie la plus basse à la moins basse`, lignes: sev, revoir: s => s.severes > s.severes_resucrees || s.severes > s.severes_controlees } },
    { rang: 3, de: 1, ind: 2, titre: "… resucrée dans l'heure", a: res, b: n, unite: "hypoglycémies", parmi: `parmi ces ${fr.format(n)} hypoglycémies de niveau 2`, plus: `chez ${ef(patientsDe(sev.filter(s => s.severes_resucrees)))} patients sur ${pSev}&nbsp;; protocole prévu dans ${ef(sevProt)} des ${sev.length} séjours`, strate: N2,
      def: [["Compté", "les hypoglycémies avec du glucose IV, du gel de glucose ou du glucagon administré du quart d'heure qui précède à l'heure qui suit"], ["Parmi", "les hypoglycémies de niveau 2"], ["Source", "eMAR et pompes de réanimation&nbsp;; le resucrage par la bouche (sucre, jus) n'est pas tracé"]],
      pourquoi: "On resucre sans attendre&nbsp;: 15&nbsp;g de sucre par la bouche, ou du glucosé à 30&nbsp;% par voie veineuse si le patient ne peut pas avaler.",
      qui: { ...base, titre: "Les hypoglycémies de niveau 2 ont-elles été resucrées dans l'heure&nbsp;?", note: `${sev.length} séjours`, lignes: sev, revoir: s => s.severes > s.severes_resucrees } },
    { rang: 4, de: 1, ind: 3, titre: "… recontrôlée dans l'heure", a: ctl, b: n, unite: "hypoglycémies", parmi: `parmi ces ${fr.format(n)} hypoglycémies de niveau 2`, plus: `chez ${ef(patientsDe(sev.filter(s => s.severes_controlees)))} patients sur ${pSev}`, strate: N2,
      def: [["Compté", "les hypoglycémies suivies d'une autre glycémie dans les 60&nbsp;minutes"], ["Parmi", "les hypoglycémies de niveau 2"], ["Source", "laboratoire et feuille de surveillance de réanimation"]],
      pourquoi: "On recontrôle la glycémie 15&nbsp;minutes après le resucrage, et l'on recommence si elle reste sous 0,70&nbsp;g/L.",
      qui: { ...base, titre: "Les hypoglycémies de niveau 2 ont-elles été recontrôlées dans l'heure&nbsp;?", note: `${sev.length} séjours`, lignes: sev, revoir: s => s.severes > s.severes_controlees } }],
    [{ lib: "Séjours sous insuline", n: ins.length, unite: "séjours", det: `${patientsDe(ins)} patients` }, { lib: "Séjours avec au moins une glycémie", n: avec.length, unite: "séjours", det: `${patientsDe(avec)} patients` }],
    [`Le resucrage ${peu(res, n) ? "n'est tracé dans l'heure que" : "est tracé dans l'heure"} pour <b>${nbTxt(res)} des ${nbTxt(n)}</b> hypoglycémies de niveau 2, et la glycémie de contrôle pour <b>${nbTxt(ctl)}</b> d'entre elles.`,
     `${peu(res, n) ? "Pourtant, un" : "Un"} protocole de resucrage était prévu dans <b>${nbTxt(sevProt)} des ${nbTxt(sev.length)}</b> séjours concernés.`],
    "Le resucrage par la bouche (sucre, jus) n'est pas tracé comme un médicament&nbsp;: «&nbsp;non resucrée&nbsp;» surestime le défaut.");
}

function vHyper() {
  const avec = S.filter(s => s.glycemies), s250 = avec.filter(s => s.sup250), ins = s250.filter(s => s.insuline_6h), parGmax = (a, b) => b.gmax - a.gmax;
  const base = { cols: C_HYPER, fiche: "hyperglycemie", message: msgHyper, tri: parGmax }, nd = s250.filter(s => !estDiabetique(s)), dc = s250.filter(estDiabetique), sans = g => g.filter(s => !s.insuline_6h).length;
  const quiH = { ...base, titre: "Qui fait une hyperglycémie majeure, et a-t-il reçu une insuline rapide dans les 6 heures&nbsp;?", note: `${s250.length} séjours à ≥&nbsp;2,5&nbsp;g/L`, lignes: s250, revoir: s => !s.insuline_6h };
  phares([
    { rang: 1, racine: 0, ind: 0, titre: "Hyperglycémie majeure (≥&nbsp;2,5&nbsp;g/L)", a: s250.length, b: avec.length, unite: "séjours", parmi: `parmi les ${fr.format(avec.length)} séjours avec au moins une glycémie`, plus: `chez ${ef(patientsDe(s250))} patients sur ${patientsDe(avec)}`,
      strate: { lib: "Hyperglycémie majeure" },
      def: [["Compté", "les séjours avec au moins une glycémie ≥&nbsp;2,5&nbsp;g/L"], ["Parmi", "les séjours avec au moins une glycémie"], ["Source", "laboratoire et feuille de surveillance de réanimation&nbsp;; hors réanimation, environ une glycémie par jour"]],
      pourquoi: "À l'hôpital, l'hyperglycémie expose aux infections, à la déshydratation et à un séjour plus long&nbsp;; au-delà de 2,5&nbsp;g/L, on recherche aussi une cétose.",
      qui: quiH },
    { rang: 2, de: 0, ind: 1, titre: "… traitée par insuline rapide dans les 6&nbsp;heures", a: ins.length, b: s250.length, unite: "séjours", parmi: `parmi ces ${fr.format(s250.length)} séjours avec une hyperglycémie majeure`, plus: `chez ${ef(patientsDe(ins))} patients sur ${patientsDe(s250)}`,
      strate: { lib: "Insuline rapide dans les 6 h", alerte: "insuline rapide moins souvent donnée dans les 6 h" },
      def: [["Compté", "les séjours avec une insuline rapide (ou un mélange) administrée dans les 6&nbsp;heures qui suivent la première glycémie ≥&nbsp;2,5&nbsp;g/L&nbsp;; l'insuline basale ne compte pas, elle ne corrige pas une hyperglycémie aiguë"], ["Parmi", "les séjours avec une hyperglycémie majeure"], ["Écartées", "les insulines données pour une hyperkaliémie"], ["Source", "eMAR (scan au lit du patient) en service, pompes à insuline en réanimation"]],
      pourquoi: "Au-delà de 2,5&nbsp;g/L, l'insuline est à donner sans attendre, puis la glycémie à recontrôler dans les heures qui suivent.",
      qui: { ...quiH, titre: "Une insuline rapide dans les 6 heures après une glycémie ≥&nbsp;2,5&nbsp;g/L&nbsp;?" } }],
    [{ lib: "Séjours avec au moins une glycémie", n: avec.length, unite: "séjours", det: `${patientsDe(avec)} patients` }],
    [nd.length >= SEUIL && `Sans diabète connu, <b>${nbTxt(sans(nd))} séjours sur ${fr.format(nd.length)}</b> n'ont pas reçu d'insuline rapide dans les 6&nbsp;heures après une glycémie ≥&nbsp;2,5&nbsp;g/L.`,
     dc.length >= SEUIL && `Quand le diabète est connu, c'est le cas de <b>${nbTxt(sans(dc))} séjours sur ${fr.format(dc.length)}</b>.`].filter(Boolean),
    "Sans eMAR (94 séjours sur 275, surtout les plus anciens), une insuline donnée peut ne pas être tracée. Sous soluté glucosé ou nutrition artificielle, une glycémie haute chez un patient sans diabète ne fait pas un diagnostic.");
}

const critereDepistage = s => s.matin126 >= 1 || s.hba1c65;
const popDepistage = s => s.glycemies && s.terrain !== "diabète documenté";
function vDepistage() {
  const avec = S.filter(popDepistage), crit = avec.filter(critereDepistage), nt = crit.filter(s => !s.insuline && !s.ado), dos = nt.filter(s => s.hba1c);
  const parMatin = (a, b) => estDiabetique(a) - estDiabetique(b) || b.matin126 - a.matin126, sansTt = s => !s.insuline && !s.ado;
  const base = { cols: C_DEP, fiche: "depistage", message: msgDepistage, tri: parMatin, revoir: sansTt };
  phares([
    { rang: 1, racine: 0, ind: 0, titre: "Glycémie du matin ≥&nbsp;1,26&nbsp;g/L ou HbA1c ≥&nbsp;6,5&nbsp;%", a: crit.length, b: avec.length, unite: "séjours", parmi: `parmi les ${fr.format(avec.length)} séjours sans diabète documenté, avec au moins une glycémie`, plus: `chez ${ef(patientsDe(crit))} patients`,
      strate: { lib: "Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %" },
      def: [["Compté", "les séjours avec au moins une glycémie du matin ≥&nbsp;1,26&nbsp;g/L (prélevée entre 4 et 9&nbsp;heures, hors soluté glucosé, nutrition artificielle et corticoïde&nbsp;: à jeun présumé) ou une HbA1c ≥&nbsp;6,5&nbsp;% dans les 3&nbsp;mois"], ["Parmi", "les séjours sans diabète documenté (ni code de diabète ni insulinothérapie au long cours, à ce séjour ou avant) avec au moins une glycémie"], ["Source", "laboratoire de l'hôpital"], ["Limite", "les exclusions lisent les prescriptions, non les administrations&nbsp;; le jeûne est présumé d'après l'heure du prélèvement"]],
      pourquoi: "Chez un patient sans diabète connu, une hyperglycémie pose la question&nbsp;: stress du séjour, ou diabète passé inaperçu&nbsp;? Une HbA1c ≥&nbsp;6,5&nbsp;% oriente vers un diabète antérieur au séjour.",
      qui: { ...base, titre: "Glycémie du matin ≥&nbsp;1,26&nbsp;g/L ou HbA1c ≥&nbsp;6,5&nbsp;%&nbsp;: le patient est-il traité&nbsp;?", note: `${crit.length} séjours`, lignes: crit } },
    { rang: 2, de: 0, ind: 1, titre: "… sans traitement", a: nt.length, b: crit.length, unite: "séjours", parmi: `parmi ces ${fr.format(crit.length)} séjours`, plus: `chez ${ef(patientsDe(nt))} patients`,
      strate: { lib: "Sans traitement" },
      def: [["Compté", "les séjours sans insuline ni antidiabétique oral pendant le séjour"], ["Parmi", "les séjours avec une glycémie du matin ≥&nbsp;1,26&nbsp;g/L ou une HbA1c ≥&nbsp;6,5&nbsp;%"], ["Source", "ordonnances de la pharmacie et administrations (eMAR) du séjour&nbsp;; le traitement pris à domicile n'est pas dans les données"]],
      pourquoi: "Un diabète possible, non pris en charge pendant le séjour&nbsp;: à confirmer, puis à traiter si besoin avant la sortie.",
      qui: { ...base, titre: "Qui a ce critère sans traitement&nbsp;?", note: `${nt.length} séjours, sans diabète connu d'abord`, lignes: nt } },
    { rang: 3, de: 1, ind: 2, titre: "… avec une HbA1c dosée", a: dos.length, b: nt.length, unite: "séjours", parmi: `parmi ces ${fr.format(nt.length)} séjours sans traitement`, plus: `chez ${ef(patientsDe(dos))} patients`,
      strate: { lib: "HbA1c dosée" },
      def: [["Compté", "les séjours avec une HbA1c dans les 90&nbsp;jours avant l'entrée ou pendant le séjour"], ["Parmi", "les séjours sans traitement qui remplissent le critère de glycémie ou d'HbA1c"], ["Source", "laboratoire de l'hôpital&nbsp;; une HbA1c faite en ville n'est pas dans les données"]],
      pourquoi: "L'HbA1c reflète les 2 à 3 derniers mois&nbsp;: elle distingue un diabète ancien d'une hyperglycémie de stress. À doser pendant le séjour si elle date de plus de 3&nbsp;mois.",
      qui: { ...base, titre: "Sans traitement&nbsp;: l'HbA1c a-t-elle été dosée&nbsp;?", note: `${nt.length} séjours, sans diabète connu d'abord`, lignes: nt, revoir: s => !s.hba1c } }],
    [{ lib: "Séjours sans diabète documenté, avec une glycémie", n: avec.length, unite: "séjours", det: `${patientsDe(avec)} patients` }],
    [`Sans diabète documenté, <b>${nbTxt(nt.length)} des ${nbTxt(crit.length)}</b> séjours avec une glycémie du matin ≥&nbsp;1,26&nbsp;g/L ou une HbA1c ≥&nbsp;6,5&nbsp;% sont restés sans traitement antidiabétique.`,
     `Une HbA1c, qui distingue un diabète ancien d'une hyperglycémie de stress, ${peu(dos.length, nt.length) ? "n'a été dosée que" : "a été dosée"} dans <b>${nbTxt(dos.length)} de ces ${nbTxt(nt.length)}</b> séjours.`],
    "Les glycémies prises sous soluté glucosé, nutrition artificielle ou corticoïde sont écartées&nbsp;: elles ne font pas un diabète. Chez un patient sans diabète connu, l'HbA1c tranche.");
}

const INDIC_SEJOUR = [["hypo", "protocole hypo", s => s.insuline, s => s.protocole], ["hypo", "resucrage dans l'heure", s => s.severes > 0, s => s.severes_resucrees >= s.severes],
  ["hypo", "contrôle dans l'heure", s => s.severes > 0, s => s.severes_controlees >= s.severes], ["hypo", "sulfamide après 70 ans", s => sulfa70(s), () => false],
  ["hyper", "insuline rapide 6 h (≥ 2,5 g/L)", s => s.sup250, s => s.insuline_6h],
  ["depistage", "traité (critère de diabète)", s => popDepistage(s) && critereDepistage(s), s => s.insuline || s.ado], ["depistage", "HbA1c de dépistage", s => popDepistage(s) && critereDepistage(s), s => s.hba1c],
  ["diabete", "HbA1c dans les 3 mois", s => estDiabetique(s), s => s.hba1c], ["diabete", "HbA1c dans la cible", s => estDiabetique(s) && s.a1c != null, s => s.a1c <= cibleA1c(s)],
  ["diabete", "statine (LDL ≥ 0,70 g/L)", s => estDiabetique(s) && ldlHaut(s), s => aClasse(s, "statine")]];
const indicateursSejour = s => INDIC_SEJOUR.filter(x => x[2](s)).map(([v, lib, , ok]) => [v, lib, !!ok(s)]);
const nbKo = s => indicateursSejour(s).filter(x => !x[2]).length;
const pilules = s => { const l = indicateursSejour(s).sort((a, b) => a[2] - b[2]);
  return l.length ? `<div class="inds">${l.map(([v, lib, ok]) => `<span class="ind ${ok ? "ok" : "ko"}"><i class="f-${v}"></i>${ok ? "✓ " : ""}${lib}</span>`).join("")}</div>` : '<span class="petit">aucun indicateur concerné</span>'; };

let dossier = null;
const CHAPITRES = { endo: ["Diabète, nutrition, métabolisme", C.orange], coeur: ["Cœur et vaisseaux", "#b8423a"], rein: ["Rein et voies urinaires", C.bleu],
  resp: ["Poumons et respiration", C.ciel], dig: ["Digestif et foie", C.ocre], inf: ["Infections", C.vert], neuro: ["Système nerveux", C.prune],
  psy: ["Santé mentale et addictions", C.rose], sang: ["Sang et immunité", "#a8264f"], tum: ["Tumeurs", "#5b4a9e"], os: ["Os, articulations, muscles", "#7a6a55"],
  peau: ["Peau", "#b07a5a"], sens: ["Œil et oreille", "#3a7d7c"], symp: ["Symptômes et anomalies", C.clair], trauma: ["Traumatismes et complications des soins", "#8c3b34"],
  atcd: ["Antécédents et facteurs de santé", C.gris], autre: ["Autres", C.clair] };
const chapitre = (c, cim9) => {
  const l = c[0], n = +c.slice(cim9 ? 0 : 1, 3);
  if (/^(Z68|Z794|V85|V5867)/.test(c)) return "endo";
  if (cim9) return l === "V" ? "atcd" : l === "E" ? "trauma" : n < 140 ? "inf" : n < 240 ? "tum" : n < 280 ? "endo" : n < 290 ? "sang" : n < 320 ? "psy" : n < 360 ? "neuro"
    : n < 390 ? "sens" : n < 460 ? "coeur" : n < 520 ? "resp" : n < 580 ? "dig" : n < 630 ? "rein" : n < 680 ? "autre" : n < 710 ? "peau" : n < 740 ? "os" : n < 780 ? "autre" : n < 800 ? "symp" : "trauma";
  return { A: "inf", B: "inf", C: "tum", D: n < 50 ? "tum" : "sang", E: "endo", F: "psy", G: "neuro", H: "sens", I: "coeur", J: "resp", K: "dig", L: "peau", M: "os", N: "rein",
    R: "symp", S: "trauma", T: "trauma", V: "trauma", W: "trauma", X: "trauma", Y: "trauma", Z: "atcd" }[l] ?? "autre";
};
const codeCim = (c, cim9) => c.length <= 3 || (cim9 && c[0] === "E" && c.length <= 4) ? c : `${c.slice(0, cim9 && c[0] === "E" ? 4 : 3)}.${c.slice(cim9 && c[0] === "E" ? 4 : 3)}`;
const libDiag = (nom, c) => nom ?? (/^(19[6-8]|C7[7-9])/.test(c) ? "Tumeur maligne secondaire (métastase)" : /^Y92/.test(c) ? "Lieu de survenue d'un accident" : `Code CIM ${c}`);
const dans = j => j < 1 ? "le même jour" : j < 61 ? `${Math.round(j)} jours` : j < 730 ? `${Math.round(j / 30.44)} mois` : `${fr.format(Math.round(j / 36.525) / 10)} ans`;
const mesuresDe = num => (D.frise.m[num] || []).map(([j, type, v, rea]) => ({ j, type, v, rea }));
const HAUT = "#8a5a00";
const LIGNES = ["Insuline rapide", "Insuline basale", "Insuline mélange", "Insuline IV continue", "Insuline non typée", "Resucrage", "Antidiabétique oral", "Nutrition", "Poids", "HbA1c"];
const DONNE = { "insuline rapide": ["Insuline rapide", C.bleu], "insuline basale": ["Insuline basale", "#003f63"], "insuline mélange": ["Insuline mélange", "#1f5f8b"], "insuline IV continue": ["Insuline IV continue", "#3a86c8"],
  "insuline non typée": ["Insuline non typée", "#7d8796"], resucrage: ["Resucrage", C.orange], "antidiabétique oral": ["Antidiabétique oral", C.vert] };
const CLAIR = { "Insuline rapide": "#d6e6f3", "Insuline basale": "#d6e6f3", "Insuline mélange": "#d6e6f3", "Insuline IV continue": "#d6e6f3", "Insuline non typée": "#d6e6f3", Resucrage: "#fbe0cf",
  "Antidiabétique oral": "#d6eee5", Nutrition: C.nutri };
const lignePresc = (type, lib, sig) => type === "protocole hypoglycémie" ? "Resucrage" : type === "antidiabétique oral" ? "Antidiabétique oral" : /hyperkal/i.test(lib) ? null
  : /regular/i.test(lib) && /TITRATE|INFUSION/.test(sig ?? "") ? "Insuline IV continue"
  : { "insuline basale": "Insuline basale", "insuline mélange": "Insuline mélange", "insuline rapide": "Insuline rapide" }[type] ?? "Insuline non typée";

function reperes(s, P) {
  const fin = Math.max(s.duree, 0.5), un = (l, ligne, f, ecart, vide) => {
    const dedans = l.filter(x => x.j >= -0.6 && x.j <= fin + 0.6), av = l.filter(x => x.j < -0.6 && x.j >= -365).pop();
    const garde = dedans.length > 1 && Math.abs(dedans.at(-1).v - dedans[0].v) >= ecart ? [dedans[0], dedans.at(-1)] : dedans.slice(0, 1);
    return garde.length ? garde.map(x => ({ ligne, j: Math.max(0, x.j), t: f(x.v), d: x.rea ? "pesée en réanimation" : "pendant le séjour" }))
      : [{ ligne, avant: true, t: av ? `${f(av.v)} · ${dans(-av.j)} avant` : vide, d: av ? `dernière mesure, ${dans(-av.j)} avant l'entrée` : "" }];
  };
  return [...un(P.filter(x => x.type === "poids").map(x => ({ ...x, j: x.j - s.j0 })), "Poids", v => `${fr.format(Math.round(v))} kg`, 1, "aucune pesée dans l'année"),
    ...un((D.frise.h[s.id] || []).map(([j, v]) => ({ j, v })), "HbA1c", v => `${fr.format(v)} %`, 0.1, "aucune HbA1c dans l'année")];
}

function ouvrirPatient(p, rang) {
  const sej = S.filter(s => s.patient === p).sort((a, b) => a.rang - b.rang);
  if (!sej.length) return;
  const s = sej.find(x => x.rang === +rang) || [...sej].sort((a, b) => nbKo(b) - nbKo(a))[0];
  $("#tiroir").hidden = false;
  document.body.classList.add("tiroir-ouvert");
  dossierPatient(sej, sej.indexOf(s));
}
function fermerPatient() {
  if ($("#tiroir").hidden) return;
  $("#tiroir").hidden = true;
  document.body.classList.remove("tiroir-ouvert");
  dossier = null;
}

function dossierPatient(sej, i) {
  const d = sej[sej.length - 1], n = sej.length, deces = sej.find(x => x.deces);
  dossier = { sej, i: -1, P: mesuresDe(d.num) };
  $("#fiche").innerHTML = `<header class="dos-tete">
      <div class="dos-avatar" aria-hidden="true">${d.sexe === "F" ? "F" : "H"}<small>${d.num}</small></div>
      <div class="dos-id"><span class="dos-sur">Dossier patient · pseudonymisé</span>
        <h2>${nomPatient(d)} <span class="pseudo" title="Pseudonyme dans l'entrepôt">${d.patient}</span></h2>
        <p>${d.sexe === "F" ? "Femme" : "Homme"}, ${sej[0].age}&nbsp;ans au premier séjour · ${n} séjour${n > 1 ? `s en ${dans(d.j0 + d.duree)}` : ""}</p>
        ${deces ? `<div class="dos-puces"><span class="deces">décès à l'hôpital, séjour ${deces.rang}</span></div>` : ""}</div>
      <div class="dos-car"><p id="dos-quand"></p><dl id="dos-car"></dl></div></header>
    <nav class="sej-nav" id="sej-nav" aria-label="Séjours du patient"></nav>
    <div id="sej-corps"></div>`;
  $("#tiroir .tiroir-panneau").scrollTop = 0;
  allerSejour(i);
}

function allerSejour(k) {
  if (!dossier) return;
  const { sej } = dossier, n = sej.length;
  if (k < 0 || k >= n || k === dossier.i) return;
  const sens = dossier.i < 0 ? 0 : Math.sign(k - dossier.i), s = sej[k], co = comorbidites(s).map(c => c === "situation d'obésité" ? `${c} (IMC ${fr.format(s.imc)})` : c);
  dossier.i = k;
  $("#dos-quand").textContent = `Au séjour ${s.rang}`;
  $("#dos-car").innerHTML = [["Âge", `${s.age}&nbsp;ans`], ["Diabète", `${libTerrain(s)}${s.z794 ? ", insuline au long cours" : ""}`], ["Comorbidités", co.length ? co.join(", ") : "aucune codée"],
    ["DFG le plus bas", s.dfg_min != null ? `${fr.format(s.dfg_min)}&nbsp;mL/min/<wbr>1,73&nbsp;m²` : "pas de créatinine"],
    ...(estDiabetique(s) ? [[info("FIB-4", INFO_FIB4), s.fib4 != null ? `${fr.format(s.fib4)} · ${fib4Lib(s)}` : "non calculable"]] : []),
    ["Traitements", `${traitementTout(s)}${s.protocole ? " · protocole hypoglycémie" : ""}`]].map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join("");
  $("#sej-nav").innerHTML = `<button type="button" class="sn-fl" data-k="${k - 1}" ${k ? "" : "disabled"} aria-label="Séjour précédent">‹${k ? `<span> Séjour ${k}</span>` : ""}</button>
    <div class="sn-titre"><b>Séjour ${s.rang} <span>sur ${n}</span></b><small>${k ? `${dans(s.j0)} après le premier` : "premier séjour"} · ${s.urgences && s.service ? "arrivée par les urgences, " : ""}${nomService(s)}${s.rea ? ", puis réanimation" : ""} · ${fr.format(s.duree)}&nbsp;j${s.deces ? " · décès" : ""}</small>
      ${n > 1 ? `<span class="sn-points">${sej.map((x, j) => `<button type="button" data-k="${j}" aria-label="Séjour ${x.rang}"${j === k ? ' aria-current="true"' : ""}></button>`).join("")}</span>` : ""}</div>
    <button type="button" class="sn-fl" data-k="${k + 1}" ${k < n - 1 ? "" : "disabled"} aria-label="Séjour suivant">${k < n - 1 ? `<span>Séjour ${k + 2} </span>` : ""}›</button>`;
  $("#sej-nav").querySelectorAll("[data-k]").forEach(b => b.onclick = () => allerSejour(+b.dataset.k));
  ficheSejour(s, sens);
}

function ficheSejour(s, sens) {
  const vus = new Set(), L = (D.frise.d[s.id] || []).map(([nom, code, pr, cim9]) => ({ lib: libDiag(nom, code), code: codeCim(code, cim9), pr, ch: chapitre(code, cim9) })).filter(x => !vus.has(x.lib) && vus.add(x.lib));
  const princ = L.find(x => x.pr), groupes = Object.keys(CHAPITRES).map(k => [k, L.filter(x => x.ch === k && x !== princ)]).filter(g => g[1].length), corps = $("#sej-corps");
  corps.className = sens ? (sens > 0 ? "glisse-d" : "glisse-g") : "";
  void corps.offsetWidth;
  corps.innerHTML = `<div class="carte"><h3>Diagnostics du séjour <span class="petit">· ${L.length} code${L.length > 1 ? "s" : ""} CIM, traduits et classés</span></h3>
      ${princ ? `<p class="diag-p"><span>Diagnostic principal</span><b>${echapper(princ.lib)}</b><code>${princ.code}</code></p>` : ""}
      ${groupes.length ? `<div class="diag-g">${groupes.map(([k, l]) => `<section style="--c:${CHAPITRES[k][1]}"><h4>${CHAPITRES[k][0]} <span>${l.length}</span></h4><ul>${l.map(x => `<li>${echapper(x.lib)} <code>${x.code}</code></li>`).join("")}</ul></section>`).join("")}</div>` : L.length ? "" : '<p class="petit">Aucun diagnostic codé.</p>'}
      <p class="petit">Codes CIM saisis en fin de séjour pour la facturation, alignés sur SNOMED puis traduits en français.</p></div>
    <div class="carte"><h3>Le séjour sur une frise</h3><p class="note">Une glycémie par heure&nbsp;: la plus basse si l'une passe sous 0,70&nbsp;g/L, sinon la plus haute. En gris, la réanimation. Faites glisser pour vous déplacer, Maj + molette pour zoomer.</p>
      <div class="legende" id="legende-frise"></div><div class="fig haute" id="fig-frise"></div>
      <p class="petit">Barre claire&nbsp;: prescription ou nutrition&nbsp;; trait&nbsp;: dose donnée. Dans les services, l'eMAR écrit souvent «&nbsp;Insulin&nbsp;» sans le produit&nbsp;: nous le lisons dans le code scanné au lit ou dans l'ordonnance liée (rapide, basale ou mélange)&nbsp;; «&nbsp;non typée&nbsp;»&nbsp;: aucun des deux (1&nbsp;%). Dates décalées pour la désidentification&nbsp;: J0 est l'entrée, les heures à l'intérieur du séjour sont justes.</p></div>`;
  frise(s);
}

function frise(s) {
  const F = D.frise, id = s.id, jo = h => jour(h / 24);
  const g = (F.g[id] || []).map(([h, v]) => ({ j: h / 24, v, c: v < 0.7 ? "bas" : v >= 2.5 ? "haut" : "mid", quand: jo(h) }));
  const a = (F.a[id] || []).filter(x => DONNE[x[1]]).map(([h, type, lib, dose, u]) => ({ j: h / 24, ligne: DONNE[type][0], lib, quand: jo(h), dose: dose == null ? "" : `${fr.format(dose)} ${u === "units" ? "UI" : u ?? ""}` }));
  const b = (F.p[id] || []).map(([h0, h1, type, lib, sig]) => ({ j0: h0 / 24, j1: Math.max(h1, h0 + 2) / 24, ligne: lignePresc(type, lib, sig), lib, poso: POSOLOGIE[sig] ?? sig ?? "" })).filter(x => x.ligne)
    .concat((F.n[id] || []).map(([h0, h1, type]) => ({ j0: h0 / 24, j1: h1 / 24, ligne: "Nutrition", lib: `Nutrition ${type}`, poso: "" })));
  const js = [...g, ...a].map(x => x.j), j0 = Math.min(0, ...js), j1 = Math.max(s.duree, 0.5, ...js), dom = [j0 - 0.015 * (j1 - j0), j1 + 0.015 * (j1 - j0)], marge = 0.05 * (dom[1] - dom[0]);
  const rea = (F.l[id] || []).filter(l => l[2] === "réanimation").map(([h0, h1]) => ({ j0: h0 / 24, j1: h1 / 24, jt: Math.max(h0 / 24, dom[0]) }));
  const r = reperes(s, dossier.P).map(x => ({ ...x, j: x.avant ? dom[0] : Math.min(Math.max(x.j, dom[0] + marge), dom[1] - marge) }));
  const ymax = Math.max(3, ...g.map(x => x.v)) * 1.06, W = largeur("#fig-frise", 190), sc = { domain: dom, nice: false };
  const etiquette = "'J' + floor(datum.value) + (datum.value % 1 ? ' ' + round((datum.value % 1) * 24) + ' h' : '')";
  const xh = (f = "j") => ({ field: f, type: "quantitative", scale: sc, title: null, axis: { labels: false, ticks: false, domain: false, grid: true, gridColor: "#eef0f3", title: null } });
  const xb = (f = "j") => ({ field: f, type: "quantitative", scale: sc, title: "Jours depuis l'arrivée", axis: { labelExpr: etiquette, labelOverlap: true, labelSeparation: 10, grid: true, gridColor: "#eef0f3", title: "Jours depuis l'arrivée" } });
  const fond = x => ({ data: { values: rea }, mark: { type: "rect", color: "#dde1e8", opacity: 0.8, clip: true }, encoding: { x: x("j0"), x2: { field: "j1" } } });
  const coul = { field: "c", type: "nominal", scale: { domain: ["bas", "mid", "haut"], range: [C.orange, C.encre, HAUT] }, legend: null };
  const y = { field: "ligne", type: "nominal", scale: { domain: LIGNES }, title: null, axis: { labelFontSize: 12.5, labelColor: C.encre, labelPadding: 8, domain: false, ticks: false, grid: true, tickBand: "extent", gridColor: "#e9ebf0" } };
  legende($("#legende-frise"), [["Glycémie < 0,70 g/L", C.orange, "rond"], ["0,70 à 2,49", C.encre, "rond"], ["≥ 2,5", HAUT, "rond"], ["Réanimation", "#dde1e8"],
    ["Prescription", "#d6e6f3"], ["Nutrition", C.nutri], ["Dose donnée", C.bleu, "trait"]]);
  dessiner("#fig-frise", { vconcat: [
    { width: W, height: 230, layer: [fond(xh),
      ...(rea.length ? [{ data: { values: rea }, mark: { type: "text", align: "left", baseline: "top", dx: 4, dy: 4, fontSize: 11, color: C.gris, clip: true }, encoding: { x: xh("jt"), y: { datum: ymax, type: "quantitative" }, text: { value: "Réanimation" } } }] : []),
      { data: { values: [{ v: 0.7, c: "bas" }, { v: 2.5, c: "haut" }] }, mark: { type: "rule", strokeDash: [5, 4], strokeWidth: 1.2 }, encoding: { y: { field: "v", type: "quantitative" }, color: coul } },
      { data: { values: g }, mark: { type: "line", color: "#c9ccd3", strokeWidth: 1.2, clip: true }, encoding: { x: xh(), y: { field: "v", type: "quantitative", scale: { domain: [0, ymax], nice: false }, title: "Glycémie (g/L)", axis: { format: ",.1f", tickCount: 5, grid: true, gridColor: "#f0f1f4" } } } },
      { data: { values: g }, params: [{ name: "zoom", select: { type: "interval", encodings: ["x"], zoom: "wheel![event.shiftKey]" }, bind: "scales" }],
        mark: { type: "point", filled: true, size: 52, stroke: "#fff", strokeWidth: 1, opacity: 1, clip: true }, encoding: { x: xh(), y: { field: "v", type: "quantitative" }, color: coul,
          tooltip: [{ field: "quand", title: "Moment" }, { field: "v", title: "Glycémie (g/L)", format: ",.2f" }] } }] },
    { width: W, height: 23 * LIGNES.length, layer: [fond(xb),
      { data: { values: b }, mark: { type: "bar", height: { band: 0.62 }, cornerRadius: 3, clip: true }, encoding: { x: xb("j0"), x2: { field: "j1" }, y,
          color: { field: "ligne", type: "nominal", scale: { domain: Object.keys(CLAIR), range: Object.values(CLAIR) }, legend: null }, tooltip: [{ field: "lib", title: "Prescription" }, { field: "poso", title: "Posologie" }] } },
      { data: { values: a }, mark: { type: "tick", thickness: 2.2, bandSize: 15, clip: true }, encoding: { x: xb(), y,
          color: { field: "ligne", type: "nominal", scale: { domain: Object.values(DONNE).map(x => x[0]), range: Object.values(DONNE).map(x => x[1]) }, legend: null },
          tooltip: [{ field: "quand", title: "Moment" }, { field: "lib", title: "Donné" }, { field: "dose", title: "Dose" }] } },
      { data: { values: r.filter(x => !x.avant) }, mark: { type: "text", fontSize: 12, fontWeight: 700, color: C.encre }, encoding: { x: xb(), y, text: { field: "t" }, tooltip: [{ field: "t", title: "Valeur" }, { field: "d", title: "Mesure" }] } },
      { data: { values: r.filter(x => x.avant) }, mark: { type: "text", align: "left", dx: 4, fontSize: 12, color: C.clair }, encoding: { x: xb(), y, text: { field: "t" }, tooltip: [{ field: "d", title: "Mesure" }] } }],
      resolve: { scale: { color: "independent" } } }],
    resolve: { scale: { x: "shared", color: "independent" } }, spacing: 4, padding: { left: 28, right: 10, top: 4, bottom: 4 } });
}

const dernierSejour = () => Object.values(S.reduce((a, s) => { if (!a[s.patient] || a[s.patient].rang < s.rang) a[s.patient] = s; return a; }, {}));
const estDiabetique = s => s.terrain !== "pas de diabète connu";

const FAITS = [["1 sur 6", "patients hospitalisés est diabétique", "Audit NaDIA · Dhatariya, Clin Med 2020"],
  ["+&#8239;2,5<span class=\"u\">&nbsp;jours</span>", "d'hospitalisation pour chaque jour avec une glycémie ≤ 0,50 g/L", "Turchin, Diabetes Care 2009"],
  ["16<span class=\"u\">&nbsp;%</span>", "de mortalité hospitalière quand l'hyperglycémie est méconnue", "Umpierrez, J Clin Endocrinol Metab 2002"],
  ["31<span class=\"u\">&nbsp;%</span>", "des patients diabétiques hospitalisés ont au moins une erreur médicamenteuse", "Audit NaDIA 2017, NHS Digital"]];
const ICONES = { bouclier: '<path d="M12 3 19 6v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  cible: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  loupe: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/><path d="M8 10.5h5M10.5 8v5"/>',
  courbe: '<path d="M3.5 20h17"/><path d="m5 15.5 4.5-5 3.5 3 6.5-7"/><circle cx="19.5" cy="6.5" r="1.2" fill="currentColor"/>',
  hopital: '<rect x="4.5" y="4" width="15" height="16.5" rx="2"/><path d="M12 7.5v5M9.5 10h5M9.5 20.5V17h5v3.5"/>',
  fiole: '<path d="M9.5 3.5h5M10.5 3.5V9l-5.6 9.4A1.6 1.6 0 0 0 6.3 21h11.4a1.6 1.6 0 0 0 1.4-2.6L13.5 9V3.5"/><path d="M7.6 15.5h8.8"/>' };

function accueil() {
  $("#chiffres-heros").innerHTML = [[new Set(S.map(s => s.patient)).size, "patients"], [S.length, "séjours"], [13, "indicateurs"]]
    .map(([n, l]) => `<div><b>${fr.format(n)}</b><span>${l}</span></div>`).join("");
  $("#statut-heros").innerHTML = [`<i class="pastille"></i>Entrepôt construit le ${new Date(D.meta.construit).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`,
    `${D.qualite.length} contrôles de qualité à chaque construction`, "Patients pseudonymisés"].map(t => `<span>${t}</span>`).join("");
  $("#pourquoi").innerHTML = FAITS.map(([v, l, src], i) => `<figure class="fait" style="--i:${i}"><b>${v}</b><figcaption>${l}</figcaption><small>${src}</small></figure>`).join("");
  const recit = $("#a-pourquoi");
  if (!("IntersectionObserver" in window)) recit.classList.add("vu");
  else new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { recit.classList.add("vu"); o.disconnect(); } }), { threshold: .35 }).observe(recit);
  const [hy, hp, dp] = [INDICATEURS.hypo[2], INDICATEURS.hyper[1], INDICATEURS.depistage[0]], [rs, sv] = [hy.num(S), hy.den(S)], dia = S.filter(estDiabetique);
  const sansResucrage = petit(rs) ? `<small>plus de</small>${Math.floor(20 * (sv - SEUIL + 1) / sv) * 5}&nbsp;%` : pct(sv - rs, sv);
  const prio = Object.entries(S.filter(s => s.sup250).reduce((a, s) => { (a[s.service] ??= []).push(s); return a; }, {}))
    .map(([c, g]) => [c, g.filter(s => !s.insuline_6h).length, g.length]).filter(([, a, b]) => a && !petit(a) && b >= SEUIL).sort((x, y) => y[1] / y[2] - x[1] / x[2])[0];
  const d70 = S.filter(s => s.age >= 70 && s.terrain === "diabète documenté"), patients = l => new Set(l.map(s => s.patient)).size;
  const usage = (lien, coul, icone, type, question, val, det, ou) => `<a class="usage" href="${lien}" style="--c:var(--${coul})">
    <div class="usage-tete"><span class="icone"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[icone]}</svg></span><span class="surtitre">${type}</span></div>
    <b class="usage-q">${question}</b><div class="usage-chiffre"><strong>${val}</strong><span>${det}</span></div><span class="aller">${ou} →</span></a>`;
  $("#usages").innerHTML = [
    usage("#indicateurs/hypo", "orange", "bouclier", "Sécurité", "Les hypoglycémies sont-elles resucrées&nbsp;?", sansResucrage, "des hypoglycémies de niveau&nbsp;2 sans resucrage tracé dans l'heure", "Indicateurs"),
    usage("#indicateurs/hyper", "ambre", "cible", "Qualité", "L'hyperglycémie est-elle traitée à temps&nbsp;?", `<small>seulement</small>${pct(hp.num(S), hp.den(S))}`, "des séjours à ≥&nbsp;2,5&nbsp;g/L reçoivent de l'insuline rapide dans les 6&nbsp;h", "Indicateurs"),
    usage("#indicateurs/depistage", "prune", "loupe", "Dépistage", "Combien de diabètes passent inaperçus&nbsp;?", pct(dp.num(S), dp.den(S)), "des séjours sans diabète connu ont une glycémie ou une HbA1c de diabète", "Indicateurs"),
    usage("#indicateurs/diabete", "bleu", "courbe", "Suivi du diabète", "Le bilan de suivi est-il fait&nbsp;?", pct(dia.filter(s => s.hba1c).length, dia.length), "avec une HbA1c récente", "Indicateurs"),
    usage("#indicateurs/hyper/service", "vert", "hopital", "Organisation", "Quels services prioriser&nbsp;?", prio ? pct(prio[1], prio[2]) : "—",
      prio ? `des séjours à ≥&nbsp;2,5&nbsp;g/L sans insuline rapide en 6&nbsp;h, en ${(D.meta.services[prio[0]]?.[0] ?? prio[0]).toLowerCase()}` : "", "Par service"),
    usage("#explorer/recherche", "rose", "fiole", "Recherche", "Des sulfamides après 70 ans&nbsp;?",
      eff(patients(d70.filter(s => aClasse(s, "sulfamide")))), `patients sur ${patients(d70)}`, "Explorer")].join("");
}

const COMPLICATIONS = { rein: "Rein (néphropathie)", oeil: "Œil (rétinopathie)", neuro: "Nerfs (neuropathie)", vasculaire: "Vaisseaux (artériopathie)",
  aigue: "Décompensation aiguë", autre: "Pied, hypoglycémie et autres" };
const CLASSES = { insuline: "Insuline (administrée)", metformine: "Metformine", sulfamide: "Sulfamides", idpp4: "iDPP-4" };
const aClasse = (s, k) => k === "insuline" ? s.insuline : (s.classes || []).includes(k);

const cibleA1c = s => s.age >= 75 ? 8 : 7;
const microDe = (s, k) => [k.has("oeil") && "rétinopathie", (k.has("rein") || s.mrc) && "néphropathie ou maladie rénale chronique", k.has("neuro") && "neuropathie", k.has("autre") && "pied et autres"].filter(Boolean);
const macroDe = (s, k) => [(s.cv || k.has("vasculaire")) && "maladie coronaire, AVC ou artériopathie", s.ic && "insuffisance cardiaque"].filter(Boolean);
const ldlHaut = s => s.ldl != null && s.ldl >= 70, paHaute = s => s.pas != null && (s.pas >= 130 || s.pad >= 80);
const fib4Seuil = s => s.age >= 65 ? 2 : 1.3, fib4Haut = s => s.fib4 != null && s.fib4 >= fib4Seuil(s);
const fib4Lib = s => s.fib4 < fib4Seuil(s) ? "fibrose avancée peu probable" : s.fib4 < 2.67 ? "zone grise : élastométrie" : "risque élevé : avis hépatologique";
const INFO_FIB4 = "FIB-4 = âge × ASAT ÷ (plaquettes × √ALAT), au dernier bilan du même jour hors réanimation, ASAT et ALAT sous 200 UI/L (5 fois la normale)&nbsp;: une cytolyse aiguë fausserait le calcul. Sous 1,3 (2 après 65 ans), une fibrose avancée est peu probable&nbsp;; à 2,67 ou plus, le risque est élevé (EASL-EASD-EASO 2024).";
const INFO_OMR = "Mesure de consultation&nbsp;: la table <code>omr</code> de MIMIC (mesures ambulatoires de l'hôpital, «&nbsp;120/80&nbsp;» scindé en systolique et diastolique)&nbsp;; la dernière de l'année.";
const info = (t, txt) => `${t} <span class="info-pt" tabindex="0" title="${txt.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ")}">ⓘ</span>`;
const metfoOk = s => s.type === "type 2" && !s.rea && s.dfg_min != null && s.dfg_min > 30;
const msgA1c = s => `${entete(s)}un diabète sans HbA1c dans les 3 derniers mois.\n\nPourriez-vous la doser pendant le séjour ? Elle guide le traitement de sortie et le suivi.${joint}${SIGNATURE}`;
const msgCible = s => `${entete(s)}une HbA1c à ${fr.format(s.a1c)} % (cible ≤ ${cibleA1c(s)} %).\n\nPourriez-vous réévaluer le traitement du diabète avant la sortie, ou demander un avis diabétologique ?${joint}${SIGNATURE}`;
const manqueRenal = s => [s.dfg_min == null && "créatinine avec DFG", s.rac == null && "rapport albuminurie/créatininurie sur un échantillon d'urine"].filter(Boolean);
const msgRenal = s => { const m = manqueRenal(s);
  return `${entete(s)}un diabète ${m.length ? `avec un bilan rénal de l'année non retrouvé à l'hôpital (manque : ${m.join(" et ")}), peut-être fait en ville` : "avec un bilan rénal de l'année complet"}.\n\n${m.length ? "Ce dépistage annuel est recommandé chez tout patient diabétique. Pourriez-vous le réaliser pendant le séjour, ou le signaler au médecin traitant dans le courrier de sortie ?" : "Pourriez-vous vérifier que les complications connues sont reprises dans le courrier de sortie ?"}${joint}${SIGNATURE}`; };
const msgStatine = s => `${entete(s)}un diabète avec un LDL-cholestérol à ${gl(s.ldl / 100)} g/L (cible < 0,70 g/L), sans statine.\n\nPourriez-vous discuter une statine en prévention cardiovasculaire, en l'absence de contre-indication ?${joint}${SIGNATURE}`;
const msgPA = s => `${entete(s)}un diabète avec une pression artérielle à ${s.pas}/${s.pad} mmHg (cible < 130/80 mmHg).\n\nPourriez-vous la recontrôler au calme et, si elle reste élevée, adapter le traitement (un IEC ou un ARA2 en première intention en cas d'albuminurie), ou le signaler au médecin traitant dans le courrier de sortie ?${joint}${SIGNATURE}`;
const manqueBilan = s => [s.dfg_min == null && "créatinine avec DFG", s.rac == null && "albuminurie", s.ldl == null && "LDL-cholestérol", s.pas == null && "pression artérielle"].filter(Boolean);
const msgBilan = s => { const m = manqueBilan(s), hors = [s.ldl >= 70 && `un LDL-cholestérol à ${gl(s.ldl / 100)} g/L`, (s.pas >= 130 || s.pad >= 80) && `une pression artérielle à ${s.pas}/${s.pad} mmHg`].filter(Boolean);
  return `${entete(s)}un bilan de suivi du diabète ${m.length ? `non retrouvé en entier à l'hôpital sur l'année (manque : ${m.join(", ")})` : "complet sur l'année"}${hors.length ? `, avec ${hors.join(" et ")}` : ""}.\n\nCe bilan a pu être fait en ville : pourriez-vous le vérifier auprès du patient et de son médecin traitant, et le compléter si besoin pendant le séjour ?${joint}${SIGNATURE}`; };
const msgTraitements = s => { const tt = traitement(s), pb = [ldlHaut(s) && !aClasse(s, "statine") && `pas de statine malgré un LDL-cholestérol à ${gl(s.ldl / 100)} g/L`, s.mrc && !aClasse(s, "iec_ara2") && "ni IEC ni ARA2 malgré une maladie rénale chronique"].filter(Boolean);
  return `${entete(s)}${tt === "aucun antidiabétique" ? "un diabète sans antidiabétique pendant le séjour" : `un diabète traité par ${tt}`}${pb.length ? `, avec ${pb.join(" et ")}` : ""}.\n\nPourriez-vous réévaluer ces traitements de protection, en l'absence de contre-indication ?${joint}${SIGNATURE}`; };

function vDiabete() {
  const P = dernierSejour().filter(estDiabetique), dia = S.filter(estDiabetique), recente = dia.filter(s => s.hba1c);
  const codes = S.reduce((a, s) => { if (estDiabetique(s)) (s.complications || []).forEach(k => (a[s.patient] ??= new Set()).add(k)); return a; }, {});
  const kc = s => codes[s.patient] ?? new Set(), micro = s => microDe(s, kc(s)), macro = s => macroDe(s, kc(s));
  const conn = P.filter(s => s.a1c != null), hors = conn.filter(s => s.a1c > cibleA1c(s)), comp = P.filter(s => micro(s).length || macro(s).length);
  const lh = P.filter(ldlHaut), nsta = lh.filter(s => !aClasse(s, "statine")), pah = P.filter(paHaute), rein = P.filter(s => s.mrc || kc(s).has("rein")), mt = P.filter(metfoOk);
  const liste_ = l => l.length ? l.join(", ") : '<span class="petit">aucune codée</span>';
  const C = { recente: ["HbA1c dans les 3 mois", s => s.hba1c ? `<span class="v-ok">✓ oui</span>${s.a1c != null ? `<br><span class="petit">dernière&nbsp;: ${fr.format(s.a1c)}&nbsp;%</span>` : ""}` : '<span class="v-ko"><i class="pt"></i>non</span>', s => !s.hba1c],
    cible: ["Dernière HbA1c", s => `<b>${fr.format(s.a1c)}&nbsp;%</b><br><span class="petit">cible ≤ ${cibleA1c(s)}&nbsp;%</span>`, s => s.a1c > cibleA1c(s)],
    micro: ["Microvasculaires", s => liste_(micro(s))], macro: ["Macrovasculaires", s => liste_(macro(s))],
    ldl: ["LDL-cholestérol", s => s.ldl == null ? '<span class="petit">non retrouvé à l\'hôpital dans l\'année</span>' : `<b>${gl(s.ldl / 100)}&nbsp;g/L</b>${ldlHaut(s) ? '<br><span class="petit">cible &lt; 0,70&nbsp;g/L</span>' : ""}`],
    statine: ["Statine", s => oui(aClasse(s, "statine")), s => !aClasse(s, "statine")],
    pa: ["Pression artérielle", s => `<b>${s.pas}/${s.pad}&nbsp;mmHg</b><br><span class="petit">cible &lt; 130/80</span>`],
    iec: ["IEC ou ARA2", s => aClasse(s, "iec_ara2") ? '<span class="v-ok">✓ oui</span>' : '<span class="petit">non</span>'] };
  const manque = '<span class="v-ko" title="Aucun dosage à l\'hôpital dans l\'année&nbsp;: peut-être fait en ville, à vérifier"><i class="pt"></i>non retrouvé</span>';
  const B = [["DFG", s => s.dfg_min == null ? manque : `${s.dfg_min} mL/min`, s => s.dfg_min == null],
    ["Albuminurie (RAC)", s => s.rac == null ? manque : '<span class="v-ok">✓ dosée</span>', s => s.rac == null],
    ["LDL-cholestérol", s => s.ldl == null ? manque : `${gl(s.ldl / 100)}&nbsp;g/L${ldlHaut(s) ? '<br><span class="petit">≥ 0,70&nbsp;g/L</span>' : ""}`, s => s.ldl == null || ldlHaut(s)],
    [info("Pression artérielle", INFO_OMR), s => s.pas == null ? manque : `${s.pas}/${s.pad}&nbsp;mmHg`, s => s.pas == null || paHaute(s)],
    [info("FIB-4 (foie)", INFO_FIB4), s => s.fib4 == null ? '<span class="petit">non calculable</span>' : `${fr.format(s.fib4)}<br><span class="petit">${fib4Lib(s)}</span>`, fib4Haut]];
  const T = [["Metformine (type 2, DFG &gt; 30)", s => metfoOk(s) ? oui(aClasse(s, "metformine")) : '<span class="petit">non concerné</span>'],
    ["Statine (LDL ≥ 0,70 g/L)", s => ldlHaut(s) ? oui(aClasse(s, "statine")) : `<span class="petit">${s.ldl == null ? "LDL non dosé" : "LDL dans la cible"}</span>`, s => ldlHaut(s) && !aClasse(s, "statine")],
    ["IEC ou ARA2 (atteinte rénale)", s => s.mrc || kc(s).has("rein") ? oui(aClasse(s, "iec_ara2")) : '<span class="petit">pas d\'atteinte rénale</span>', s => (s.mrc || kc(s).has("rein")) && !aClasse(s, "iec_ara2")]];
  const parA1c = (a, b) => (b.a1c ?? 0) - (a.a1c ?? 0), parLdl = (a, b) => (b.ldl ?? 0) - (a.ldl ?? 0), base = { fiche: "suivi-diabete" };
  const qComp = { ...base, titre: "Complications connues&nbsp;: microvasculaires et macrovasculaires", note: `${P.length} patients diabétiques, codes de tous leurs séjours`, lignes: P, cols: [C.micro, C.macro], revoir: () => false, info: true, message: msgBilan };
  const qLdl = { ...base, titre: "LDL-cholestérol ≥ 0,70&nbsp;g/L&nbsp;: une statine&nbsp;?", note: `${lh.length} patients diabétiques, à leur dernier séjour`, lignes: lh, cols: [C.ldl, C.statine], revoir: s => !aClasse(s, "statine"), message: msgStatine, tri: parLdl };
  const sta = lh.filter(s => aClasse(s, "statine"));
  phares([
    { rang: 1, racine: 0, ind: 0, titre: "HbA1c récente", a: recente.length, b: dia.length, unite: "séjours", parmi: `parmi les ${fr.format(dia.length)} séjours de patients diabétiques`, plus: "dans les 3 mois ou pendant le séjour",
      def: [["Compté", "les séjours avec une HbA1c dans les 90&nbsp;jours avant l'entrée ou pendant le séjour"], ["Parmi", "les séjours de patients diabétiques&nbsp;: diabète codé, insuline au long cours ou HbA1c ≥&nbsp;6,5&nbsp;%"], ["Source", "laboratoire de l'hôpital"]],
      pourquoi: "L'HbA1c se contrôle tous les 3&nbsp;mois (tous les 6&nbsp;mois si l'objectif est atteint et stable)&nbsp;; à l'hôpital, on la dose si elle date de plus de 3&nbsp;mois.",
      qui: { ...base, titre: "Séjours de patients diabétiques&nbsp;: une HbA1c récente&nbsp;?", note: `${dia.length} séjours`, lignes: dia, cols: [C.recente], revoir: s => !s.hba1c, message: msgA1c, tri: parA1c } },
    { rang: 2, racine: 0, ind: 1, titre: "HbA1c au-dessus de la cible", a: hors.length, b: conn.length, unite: "patients", parmi: `parmi les ${fr.format(conn.length)} patients diabétiques avec une HbA1c dans l'année`, plus: "cible approchée&nbsp;: ≤&nbsp;7&nbsp;%, ≤&nbsp;8&nbsp;% après 75 ans",
      def: [["Compté", "les patients dont la dernière HbA1c de l'année dépasse 7&nbsp;% (8&nbsp;% après 75 ans)"], ["Parmi", "les patients diabétiques avec une HbA1c dans l'année, à leur dernier séjour"], ["Source", "laboratoire de l'hôpital, y compris hors hospitalisation (consultations externes), sur 12&nbsp;mois"], ["Limite", "cible approchée par l'âge&nbsp;: la cible individuelle (fragilité, risque d'hypoglycémie) n'est pas dans les données&nbsp;; à ne pas utiliser telle quelle pour un patient"]],
      pourquoi: "La cible est individualisée&nbsp;: ≤&nbsp;7&nbsp;% pour la plupart des patients, plus souple chez la personne âgée fragile pour éviter les hypoglycémies. Au-dessus, le traitement est à réévaluer avant la sortie.",
      qui: { ...base, titre: "Patients diabétiques au-dessus de leur cible d'HbA1c", note: `${conn.length} patients avec une HbA1c dans l'année, à leur dernier séjour`, lignes: conn, cols: [C.cible], revoir: s => s.a1c > cibleA1c(s), message: msgCible, tri: parA1c } },
    { rang: 3, racine: 0, ind: 2, titre: "Complication codée", a: comp.length, b: P.length, unite: "patients", parmi: `parmi les ${fr.format(P.length)} patients diabétiques`, plus: "microvasculaire ou macrovasculaire · codes sans date",
      def: [["Compté", "les patients avec au moins une complication microvasculaire (rétinopathie, néphropathie ou maladie rénale chronique, neuropathie, pied) ou macrovasculaire (maladie coronaire, AVC, artériopathie, insuffisance cardiaque)"], ["Parmi", "les patients diabétiques, à leur dernier séjour"], ["Source", "codes CIM de tous les séjours, sans date&nbsp;: une complication codée peut être ancienne&nbsp;; atteinte rénale aussi par l'albuminurie et le DFG (KDIGO)"]],
      pourquoi: "L'hospitalisation est l'occasion de vérifier le dépistage annuel des complications&nbsp;: reins, yeux, pieds, cœur et vaisseaux.",
      qui: qComp },
    { rang: 4, racine: 0, ind: 3, titre: "Statine si LDL ≥&nbsp;0,70&nbsp;g/L", a: sta.length, b: lh.length, unite: "patients", parmi: `parmi les ${fr.format(lh.length)} patients diabétiques avec un LDL-cholestérol ≥&nbsp;0,70&nbsp;g/L dans l'année`, plus: "statine prescrite ou administrée au dernier séjour",
      strate: { lib: "Statine si LDL ≥ 0,70 g/L" },
      def: [["Compté", "les patients avec une statine prescrite ou administrée au dernier séjour"], ["Parmi", "les patients diabétiques avec un LDL-cholestérol ≥&nbsp;0,70&nbsp;g/L dans l'année"], ["Source", "laboratoire (12&nbsp;mois)&nbsp;; ordonnances de la pharmacie et eMAR du dernier séjour"]],
      pourquoi: "Une statine est recommandée chez le patient diabétique de 40 à 75 ans à risque cardiovasculaire élevé, avec une cible de LDL-cholestérol &lt;&nbsp;0,70&nbsp;g/L.",
      qui: qLdl }],
    [{ lib: "Patients diabétiques", n: P.length, unite: "patients", det: `${fr.format(dia.length)} séjours` }],
    [`${peu(recente.length, dia.length) ? "Seuls " : ""}<b>${nbTxt(recente.length)} des ${nbTxt(dia.length)}</b> séjours de patients diabétiques ont une HbA1c récente (dans les 3&nbsp;mois ou pendant le séjour).`,
     conn.length >= SEUIL && `Quand elle est connue, l'HbA1c est au-dessus de la cible chez <b>${nbTxt(hors.length)} patients sur ${fr.format(conn.length)}</b>.`].filter(Boolean),
    "Le suivi du diabète se fait surtout en ville&nbsp;: un examen non retrouvé à l'hôpital a pu y être fait, à vérifier auprès du patient et de son médecin traitant. Les codes de complications n'ont pas de date.");
  QUI.bilan = { ...base, titre: "Bilan cardiométabolique de l'année, patient par patient", note: `${P.length} patients diabétiques, à leur dernier séjour`, lignes: P, cols: B, message: msgBilan };
  QUI.ldl = qLdl;
  QUI.pa = { ...base, titre: "Pression artérielle ≥ 130/80&nbsp;mmHg", note: `${pah.length} patients diabétiques, à leur dernier séjour`, lignes: pah, cols: [C.pa, C.iec], revoir: () => true, message: msgPA };
  QUI.complications = qComp;
  QUI.traitements = { ...base, titre: "Traitements adaptés, patient par patient", note: `${P.length} patients diabétiques, à leur dernier séjour`, lignes: P, cols: T, message: msgTraitements };
  document.querySelectorAll("#v-diabete .voir-carte").forEach(b => { const o = quiMaillon === b.dataset.q;
    b.textContent = o ? "Masquer les patients ↑" : "Voir les patients ↓"; b.closest(".carte").classList.toggle("carte-ouverte", o); b.onclick = () => ouvrirQui(b.dataset.q); });
  const ldl = P.filter(s => s.ldl != null), pa = P.filter(s => s.pas != null), n = P.length, nb = f => P.filter(f).length;
  barres($("#barres-bilan"), [["DFG pendant le séjour", nb(s => s.dfg_min != null), n], ["Albuminurie (RAC) dans l'année", nb(s => s.rac != null), n],
    ["LDL-cholestérol dans l'année", ldl.length, n], ["dont LDL ≥ 0,70 g/L", lh.length, ldl.length, true, "ldl"],
    ["Pression artérielle dans l'année", pa.length, n], ["dont ≥ 130/80 mmHg", pah.length, pa.length, true, "pa"],
    ["FIB-4 calculable (bilan hépatique hors réanimation)", nb(s => s.fib4 != null), n], ["dont ≥ 1,3 (2 après 65 ans)&nbsp;: fibrose à évaluer", nb(fib4Haut), nb(s => s.fib4 != null), true]]);
  barres($("#barres-complications"), [[null, "Microvasculaires"], ["Rétinopathie", nb(s => kc(s).has("oeil")), n], ["Néphropathie ou maladie rénale chronique", rein.length, n],
    ["Neuropathie", nb(s => kc(s).has("neuro")), n], ["Pied et autres", nb(s => kc(s).has("autre")), n],
    [null, "Macrovasculaires"], ["Maladie coronaire, AVC ou artériopathie", nb(s => s.cv || kc(s).has("vasculaire")), n], ["Insuffisance cardiaque", nb(s => s.ic), n],
    [null, "Codes CIM de tous les séjours. Fond d'œil, examen des pieds, ECG&nbsp;: absents de MIMIC, qui ne contient pas les consultations."]]);
  barres($("#barres-traitements"), [[null, "Au dernier séjour"], ...[["insuline", "Insuline"], ["metformine", "Metformine"], ["sulfamide", "Sulfamides"], ["idpp4", "iDPP-4"]].map(([k, lib]) => [lib, nb(s => aClasse(s, k)), n]),
    [null, "Adapté au patient&nbsp;?"], ["Metformine, si type 2 et DFG &gt; 30", mt.filter(s => aClasse(s, "metformine")).length, mt.length, true],
    ["Statine, si LDL ≥ 0,70 g/L", lh.length - nsta.length, lh.length, true, "ldl"], ["IEC ou ARA2, si atteinte rénale", rein.filter(s => aClasse(s, "iec_ara2")).length, rein.length, true],
    [null, "iSGLT2 et aGLP-1 ne sont pas suivis&nbsp;: encore rares à l'époque des séjours (2011 à 2019 environ, surtout 2012-2016), aucun n'est prescrit dans la base."]]);
  document.querySelectorAll("#v-diabete .barre-h[data-q]").forEach(b => b.onclick = () => ouvrirQui(b.dataset.q));
}

const CODES_MIMIC = f => { const L = D.requetes.find(r => r.id === "q3_codes_mimic").lignes.filter(l => l[0] === f), v = k => L.find(l => l[3] === k).slice(4, 6).map(Number);
  return { ind: L[0][1], parmi: L[0][2], src: v("codes de MIMIC"), std: v("entrepôt") }; };
const EXPL_MIMIC = {
  hypo: c => `Sur les tables de MIMIC, cinq items de deux tables, rattachés au séjour par son identifiant&nbsp;: une glycémie du laboratoire recopiée en réanimation compte deux fois, une analyse sans identifiant de séjour est perdue. L'entrepôt garde une mesure par glycémie, sous trois concepts LOINC, et la rattache au séjour par l'heure.`,
  hyper: c => `Le libellé «&nbsp;insulin&nbsp;» ne distingue pas la basale de la rapide, ni l'insuline donnée contre une hyperkaliémie&nbsp;: ${c.src[0] - c.std[0]} séjours passeraient pour traités. L'entrepôt type chaque insuline par la hiérarchie de RxNorm et écarte celle de l'hyperkaliémie&nbsp;: seule compte l'insuline rapide donnée pour la glycémie.`,
  depistage: c => `En CIM-10 seule, un diabète codé en CIM-9 (avant octobre 2015) n'est pas vu&nbsp;: ${c.src[0] - c.std[0]} séjours de diabétiques seraient signalés comme des diabètes méconnus. Le concept standard «&nbsp;Diabetes mellitus&nbsp;» réunit les deux classifications.`,
  diabete: c => `En CIM-10 seule, le suivi perd ${c.std[1] - c.src[1]} séjours de diabétiques codés en CIM-9&nbsp;: le dénominateur change, et avec lui le pourcentage. Le concept standard «&nbsp;Diabetes mellitus&nbsp;» réunit les deux classifications.` };
function codesMimic() {
  const c = CODES_MIMIC(VOLETS[volet][0]), duo = (k, t, [a, b]) => `<div class="${k}"><span>${t}</span><b>${a}<small>&nbsp;/&nbsp;${b}</small></b><small>${pct(a, b)} des ${c.parmi}</small></div>`;
  $("#ind-std").innerHTML = `<span class="surtitre">Codes de MIMIC ou concepts standard&nbsp;?</span><h4>${c.ind}, calculé deux fois</h4>
    <div class="req3-duo">${duo("src", "Sur les codes de MIMIC", c.src)}${duo("std", "Sur l'entrepôt", c.std)}</div><p>${EXPL_MIMIC[volet](c)}</p>`;
}

const VOLETS = {
  hypo: ["Hypoglycémie", "Sécurité", "orange", vHypo, "Les hypoglycémies de niveau 2 sont&#8209;elles prises en charge&nbsp;?",
    "Sous 0,54&nbsp;g/L (3&nbsp;mmol/L), le cerveau manque de sucre&nbsp;: confusion, convulsions, coma, chute, troubles du rythme cardiaque. On resucre sans attendre, puis on recontrôle la glycémie&nbsp;: l'entrepôt vérifie que les deux sont tracés dans l'heure."],
  hyper: ["Hyperglycémie", "Qualité", "ambre", vHyper, "Les hyperglycémies majeures sont&#8209;elles traitées à temps&nbsp;?",
    "À l'hôpital, l'hyperglycémie expose aux infections, à la déshydratation et à un séjour plus long. Au-delà de 2,5&nbsp;g/L, l'hyperglycémie majeure appelle une insuline rapide dans les 6&nbsp;heures."],
  depistage: ["Dépistage", "Dépistage", "prune", vDepistage, "Quels patients sans diabète connu ont un diabète probable non traité&nbsp;?",
    "Chez un patient sans diabète documenté, une glycémie du matin ≥ 1,26&nbsp;g/L (à jeun) ou une HbA1c ≥ 6,5&nbsp;% sans traitement&nbsp;: un diabète à confirmer par une HbA1c, puis à prendre en charge avant la sortie."],
  diabete: ["Suivi du diabète", "Suivi", "bleu", vDiabete, "Les patients diabétiques ont&#8209;ils le suivi recommandé&nbsp;?",
    "Trois questions&nbsp;: le bilan cardiométabolique est-il à jour, les complications sont-elles connues et dépistées, le traitement est-il adapté&nbsp;? (HAS 2024, ADA 2026)"] };

const AXES = [["Axe 1", "La glycémie pendant le séjour", ["hypo", "hyper"], "Sécurité et qualité des soins, séjour par séjour"],
  ["Axe 2", "Les standards de prise en charge du diabète", ["depistage", "diabete"], "Repérer le diabète, puis le suivre selon les recommandations"]];
const NB_IND = { hypo: 4, hyper: 2, depistage: 3, diabete: 4 }, EN_MOTS = ["", "un", "deux", "trois", "quatre"];
const STRATES = { hopital: "Tout l'hôpital", service: "Par service", patients: "Caractéristiques des patients" };
const ICO_FAM = { hypo: "bouclier", hyper: "cible", depistage: "loupe", diabete: "courbe" };
const FICHES_FAM = { hypo: ["hypoglycemie"], hyper: ["hyperglycemie"], depistage: ["depistage"], diabete: ["suivi-diabete", "algorithme"] };
const LECTURE = {
  hypo: "Le protocole se mesure parmi les séjours sous insuline&nbsp;; l'hypoglycémie, parmi les séjours avec une glycémie&nbsp;; le resucrage et le contrôle, parmi ces hypoglycémies.",
  hyper: "Le traitement se mesure parmi les séjours avec une hyperglycémie majeure.",
  depistage: "Parmi les séjours sans diabète documenté&nbsp;; chaque indicateur se calcule parmi les séjours retenus par le précédent.",
  diabete: "Quatre indicateurs parallèles, chacun parmi les patients diabétiques concernés." };
const avecG = g => g.filter(s => s.glycemies).length, dg = g => g.filter(estDiabetique).length;
const INDICATEURS = {
  hypo: [
    { lib: "Protocole prévu", sur: "séjours sous insuline", num: g => g.filter(s => s.insuline && s.protocole).length, den: g => g.filter(s => s.insuline).length, sens: -1, alerte: "protocole moins souvent prévu" },
    { lib: "Hypoglycémie de niveau 2", sur: "séjours avec glycémie", num: g => g.filter(s => s.severes).length, den: avecG, sens: 1, cle: true, alerte: "hypoglycémies de niveau 2 plus fréquentes",
      plus: g => { const n = somme(g, s => s.severes), p = patientsDe(g.filter(s => s.severes)); return n ? `${eff(n)} hypoglycémies chez ${eff(p)} patients` : ""; } },
    { lib: "Resucrées dans l'heure", sur: "hypoglycémies de niveau 2", num: g => somme(g, s => s.severes_resucrees), den: g => somme(g, s => s.severes), sens: -1, alerte: "moins souvent resucrées" },
    { lib: "Recontrôlées dans l'heure", sur: "hypoglycémies de niveau 2", num: g => somme(g, s => s.severes_controlees), den: g => somme(g, s => s.severes), sens: -1, alerte: "moins souvent recontrôlées" }],
  hyper: [
    { lib: "Glycémie ≥ 2,5 g/L", sur: "séjours avec glycémie", num: g => g.filter(s => s.sup250).length, den: avecG, sens: 1, cle: true, alerte: "hyperglycémies majeures plus fréquentes" },
    { lib: "Insuline rapide dans les 6 h", sur: "séjours à ≥ 2,5 g/L", num: g => g.filter(s => s.sup250 && s.insuline_6h).length, den: g => g.filter(s => s.sup250).length, sens: -1, alerte: "insuline moins souvent donnée dans les 6 h" }],
  depistage: [
    { lib: "Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %", sur: "séjours sans diabète documenté avec glycémie", num: g => g.filter(s => popDepistage(s) && critereDepistage(s)).length, den: g => g.filter(popDepistage).length, sens: 0 },
    { lib: "Sans traitement", sur: "séjours avec ce critère", num: g => g.filter(s => popDepistage(s) && critereDepistage(s) && !s.insuline && !s.ado).length, den: g => g.filter(s => popDepistage(s) && critereDepistage(s)).length, sens: 1, cle: true, alerte: "plus souvent sans traitement" },
    { lib: "HbA1c dosée", sur: "séjours sans traitement", num: g => g.filter(s => popDepistage(s) && critereDepistage(s) && !s.insuline && !s.ado && s.hba1c).length, den: g => g.filter(s => popDepistage(s) && critereDepistage(s) && !s.insuline && !s.ado).length, sens: -1, alerte: "HbA1c moins souvent dosée" }],
  diabete: [
    { lib: "HbA1c récente", sur: "séjours de diabétiques", num: g => g.filter(s => estDiabetique(s) && s.hba1c).length, den: dg, sens: -1, cle: true, alerte: "HbA1c moins souvent récente" },
    { lib: "Au-dessus de la cible", sur: "séjours avec une HbA1c dans l'année", num: g => g.filter(s => estDiabetique(s) && s.a1c > cibleA1c(s)).length, den: g => g.filter(s => estDiabetique(s) && s.a1c != null).length, sens: 1, alerte: "plus souvent au-dessus de la cible" },
    { lib: "Complication codée", sur: "séjours de diabétiques", num: g => g.filter(s => estDiabetique(s) && (s.complications || []).length).length, den: dg, sens: 0 },
    { lib: "Statine si LDL ≥ 0,70 g/L", sur: "séjours de diabétiques avec un LDL ≥ 0,70 g/L", num: g => g.filter(s => estDiabetique(s) && ldlHaut(s) && aClasse(s, "statine")).length, den: g => g.filter(s => estDiabetique(s) && ldlHaut(s)).length, sens: -1, alerte: "statine moins souvent prescrite" }] };

const mesure = (a, b) => !b ? {} : petit(b) ? { peu: true, b } : petit(a) ? { a, b, lo: 1 / b, hi: (SEUIL - 1) / b, masque: true } : { a, b, lo: a / b, hi: a / b };
function statut(v, r, sens) {
  if (!sens) return "neutre";
  if (v.lo == null || r.lo == null || r.masque) return "egal";
  const se = Math.sqrt(r.lo * (1 - r.lo) / v.b) || 1e-9, z = sens * (v.lo > r.lo ? (v.lo - r.lo) / se : v.hi < r.lo ? (v.hi - r.lo) / se : 0);
  return z >= 1.96 ? "pire fort" : z >= 1 ? "pire" : z <= -1.96 ? "mieux fort" : "egal";
}
const triStrate = (v, sens) => v.lo == null ? Infinity : sens < 0 ? v.hi : -v.lo;

function tableJauges(I, ref, blocs, total, unite = "séjours") {
  const max = I.map((x, i) => Math.min(1, Math.max(0.1, Math.ceil(10 * Math.max(ref[i].hi ?? 0, ...blocs.flatMap(b => b[1].map(l => l.v[i].hi ?? 0)))) / 10)));
  const cel = (l, i, tot) => {
    const x = I[i], v = l.v[i], r = ref[i], st = tot ? "total" : statut(v, r, x.sens), p = y => `${(100 * Math.min(y, max[i]) / max[i]).toFixed(1)}%`;
    const texte = v.lo == null ? `<span class="petit">${v.peu ? `moins de ${SEUIL} ${x.sur}` : "—"}</span>` : v.masque ? `&lt;&nbsp;${SEUIL} <span class="petit">sur ${fr.format(v.b)}</span>` : `<b>${pct(v.a, v.b)}</b> <span class="petit">${fr.format(v.a)} sur ${fr.format(v.b)}</span>`;
    const piste = v.lo == null ? "" : `<div class="jg-piste">${v.masque ? `<i class="jg-int" style="left:${p(v.lo)};width:${p(v.hi - v.lo)}"></i>` : `<i class="jg-val" style="width:${p(v.lo)}"></i>`}${tot || r.lo == null ? ""
      : r.masque ? `<i class="jg-refb" style="left:${p(r.lo)};width:${p(r.hi - r.lo)}"></i>` : `<i class="jg-ref" style="left:${p(r.lo)}"></i>`}</div>`;
    const net = st === "pire fort" ? ' <span class="ecart">écart net</span>' : st === "mieux fort" ? ' <span class="ecart ok">✓ écart net</span>' : "";
    return `<td class="jg ${st}${x.cle ? " cle" : ""}">${piste}<span class="jg-t">${texte}${net}</span>${l.plus?.[i] ? `<span class="petit">${l.plus[i]}</span>` : ""}</td>`;
  };
  const tr = (l, tot) => `<tr class="${tot ? "total" : ""}${l.f ? " clic" : ""}"${l.f ? ` data-g="${GRP.push(l) - 1}"` : ""}><td class="lbl">${l.f ? `<button type="button" class="g-nom" title="Voir les patients de ce groupe">${l.nom}</button>` : `<b>${l.nom}</b>`}${l.tag ? ` <span class="tag">${l.tag}</span>` : ""}<span class="petit">${eff(l.n)} ${unite}</span></td>${I.map((x, i) => cel(l, i, tot)).join("")}</tr>`;
  const avis = lignes => { const a = I.flatMap((x, i) => { const n = lignes.filter(l => statut(l.v[i], ref[i], x.sens) === "pire fort").map(l => l.nom); return n.length ? [`${n.join(", ")}&nbsp;: ${x.alerte}`] : []; });
    const t = I.flatMap((x, i) => { const n = lignes.filter(l => statut(l.v[i], ref[i], x.sens) === "pire").map(l => l.nom); return n.length ? [`${n.join(", ")}&nbsp;: ${x.alerte}`] : []; });
    return a.length ? `<span class="avis fort">à surveiller&nbsp;: ${a.join("&nbsp;; ")}</span>` : t.length ? `<span class="avis">tendance&nbsp;: ${t.join("&nbsp;; ")}</span>` : '<span class="avis">comme l\'hôpital</span>'; };
  return `<thead><tr><th></th>${I.map((x, i) => `<th class="jg-th${x.cle ? " cle" : ""}">${x.lib}${x.cle && blocs.length && blocs[0][2] ? " ▼" : ""}<small>% des ${x.sur}</small>${max[i] < 1 ? `<small>échelle 0 à ${Math.round(100 * max[i])} %</small>` : ""}</th>`).join("")}</tr></thead>
    <tbody>${blocs.map(([titre, lignes, , sansAvis]) => `<tr class="section"><td colspan="${I.length + 1}">${titre}${sansAvis ? "" : avis(lignes)}</td></tr>` + lignes.map(l => tr(l)).join("")).join("")}${total ? tr(total, true) : ""}</tbody>`;
}

function vueStrates(m) {
  const x0 = INDICATEURS[volet][m.ind], I = [{ ...x0, lib: m.titre, ...(m.strate || {}), cle: true }], k = 0, ref = I.map(x => mesure(x.num(S), x.den(S)));
  const ligne = (nom, g, tag, f) => ({ nom, n: g.length, tag, f, v: I.map(x => mesure(x.num(g), x.den(g))), plus: I.map(x => x.plus ? x.plus(g) : "") });
  const grp = (nom, f) => ligne(nom, S.filter(f), null, f);
  const parService = Object.entries(S.reduce((a, s) => { (a[s.service] ??= []).push(s); return a; }, {}));
  const petitsC = new Set(parService.filter(([, g]) => g.length < SEUIL).map(([c]) => c)), petits = S.filter(s => petitsC.has(String(s.service)));
  const blocs = strate === "service"
    ? [["Services, du moins bon au meilleur", parService.filter(([, g]) => g.length >= SEUIL).map(([c, g]) => ligne(D.meta.services[c]?.[0] ?? c, g, D.meta.services[c]?.[1], s => String(s.service) === c))
          .concat(petits.length ? [ligne("Autres services", petits, `moins de ${SEUIL} séjours chacun`, s => petitsC.has(String(s.service)))] : [])
          .sort((a, b) => triStrate(a.v[k], I[k].sens) - triStrate(b.v[k], I[k].sens) || b.n - a.n), true, true],
       ["Regroupements", [grp("Médecine", s => s.famille === "médecine"), grp("Chirurgie", s => s.famille === "chirurgie"), grp("Avec passage en réanimation", s => s.rea), grp("Sans réanimation", s => !s.rea)], false, true]]
    : [["Âge", [grp("Moins de 65 ans", s => s.age < 65), grp("65 à 74 ans", s => s.age >= 65 && s.age < 75), grp("75 ans et plus", s => s.age >= 75)]],
       ["Sexe", [grp("Femmes", s => s.sexe === "F"), grp("Hommes", s => s.sexe !== "F")]],
       ["Langue de l'admission", [grp("Anglais", s => s.langue === "ENGLISH"), grp("Autre ou non renseignée", s => s.langue !== "ENGLISH")]]];
  $("#titre-strates").innerHTML = `${STRATES[strate]}&nbsp;: ${I[0].lib}`;
  $("#note-strates").innerHTML = (strate === "service" ? "Du moins bon au meilleur, en pourcentage pour tenir compte du nombre de séjours de chaque service&nbsp;; chaque séjour compte dans son premier service, après les urgences."
    : "Âge à l'admission, sexe administratif, langue de l'admission (seul repère d'une barrière de langue dans MIMIC)&nbsp;: un groupe de patients appelle-t-il plus de vigilance&nbsp;?")
    + (m.unite === "patients" ? " Ici, chaque séjour compte, et non chaque patient à son dernier séjour comme dans la cascade." : "") + " <b>Un clic sur une ligne affiche ses patients.</b>";
  const toutes = I.flatMap((x, i) => { const n = blocs.flatMap(b => b[1]).filter(l => statut(l.v[i], ref[i], x.sens) === "pire fort").map(l => l.nom); return n.length ? [`<b>${n.join(", ")}</b>&nbsp;: ${x.alerte}`] : []; });
  const tete = strate === "service" ? blocs[0][1].filter(l => I[k].sens > 0 ? l.v[k].lo > 0 : l.v[k].lo != null).slice(0, 3) : [];
  $("#verdict-strates").hidden = strate !== "service";
  $("#verdict-strates").innerHTML = `<h4>Où intervenir en premier&nbsp;?</h4><ul>` +
    (tete.length ? `<li>En tête du classement&nbsp;: ${tete.map(l => `<b>${l.nom}</b> (${l.v[k].masque ? `&lt;&nbsp;${SEUIL} sur ${l.v[k].b}` : pc(l.v[k].a, l.v[k].b)})`).join(", ")}.</li>` : "") +
    (toutes.length ? toutes.map(t => `<li class="fort">${t}.</li>`).join("") : `<li>Aucun écart au-delà de la variation attendue pour ce nombre de séjours&nbsp;: avec 100 patients, des pistes plus que des preuves.</li>`) + "</ul>";
  $(".legende-jg .lj.neutre").parentElement.hidden = I.every(x => x.sens);
  GRP = [];
  $("#table-strates").innerHTML = tableJauges(I, ref, blocs, ligne("Tout l'hôpital", S));
  $("#table-strates").querySelectorAll("tr[data-g]").forEach(tr => tr.onclick = () => {
    const l = GRP[+tr.dataset.g]; quiGroupe = { nom: l.nom, f: l.f }; strate = "hopital"; panneau(); $("#qui").scrollIntoView({ behavior: "smooth", block: "start" }); });
  const lieux = volet === "depistage" && strate === "service" && D.depistage_lieux;
  $("#bloc-lieux").hidden = !lieux;
  if (!lieux) return;
  const J = [{ lib: "Glycémie ≥ 1,26 g/L sans diabète connu", sur: "patients avec glycémie", sens: 1, cle: true, alerte: "plus de glycémies ≥ 1,26 g/L sans diabète connu" },
             { lib: "HbA1c dans les 3 mois", sur: "patients concernés", sens: -1, alerte: "HbA1c moins souvent dosée" }];
  const NOMS = { "urgences sans hospitalisation": "Urgences sans hospitalisation", "sans séjour (consultation)": "Consultation (biologie externe)" };
  const L = D.depistage_lieux.map(([lieu, n, c, a]) => ({ nom: NOMS[lieu] ?? lieu, n, v: [mesure(c, n), mesure(a, c)] }));
  const tot = D.depistage_lieux.reduce((a, [, n, c, h]) => [a[0] + n, a[1] + c, a[2] + h], [0, 0, 0]);
  $("#table-lieux").innerHTML = tableJauges(J, [mesure(tot[1], tot[0]), mesure(tot[2], tot[1])], [["Hors hospitalisation", L, false, true]], { nom: "Urgences et consultations", n: tot[0], v: [mesure(tot[1], tot[0]), mesure(tot[2], tot[1])] }, "patients");
}

function arbre() {
  const total = Object.values(NB_IND).reduce((a, b) => a + b, 0), nFam = AXES.flatMap(a => a[2]).length;
  $("#ind-tete").innerHTML = `<div class="a-racine"><span class="a-racine-n">${total}</span><span>indicateurs de suivi<small>${EN_MOTS[AXES.length]} axes, ${EN_MOTS[nFam]} familles</small></span></div>
    <div class="a-axes">${AXES.map(([n, t, ks, sous]) => `<div class="a-axe${ouverte && ks.includes(volet) ? " actif" : ""}">
      <div class="a-axe-noeud"><span class="a-axe-n">${n}</span><b>${t}</b><small>${sous}</small></div>
      <div class="a-fams">${ks.map(k => { const [nom, , , , q] = VOLETS[k], on = ouverte && k === volet;
        return `<a class="a-fam fam-${k}${on ? " on" : ""}" href="#indicateurs/${k}"${on ? ' aria-current="page"' : ""} aria-expanded="${on}">
          <span class="a-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONES[ICO_FAM[k]]}</svg></span>
          <span class="a-fam-t"><small>${NB_IND[k]} indicateurs</small><b>${nom}</b></span><span class="a-pm" aria-hidden="true"></span>
          <span class="a-q">${q}</span></a>`; }).join("")}</div></div>`).join("")}</div>`;
  $("#ind-tete").querySelectorAll(".a-fam.on").forEach(a => a.onclick = e => { e.preventDefault(); history.pushState(null, "", "#indicateurs"); indicateurs(); });
}

function indicateurs(v, st, p, r) {
  if (v && !VOLETS[v] && /^P[0-9a-f]+$/i.test(v)) [p, r, v, st] = [v, st];
  ouverte = !!VOLETS[v];
  if (ouverte) volet = v;
  quiFiltre = "a-traiter"; quiGarde.clear(); quiGroupe = null;
  strate = STRATES[st] ? st : "hopital";
  quiMaillon = st === "qui" ? "1" : strate !== "hopital" ? "cle" : null;
  $("#indicateurs").className = `vol-${volet}${ouverte ? " ouverte" : ""}`;
  arbre();
  $("#ind-invite").hidden = ouverte;
  $("#rs-axes").hidden = ouverte;
  if (!ouverte) resultats();
  $("#ind-branche").hidden = !ouverte;
  if (ouverte) {
    document.querySelectorAll("#indicateurs .volet").forEach(el => el.hidden = el.id !== `v-${volet}`);
    rendreVolet();
  }
  ecouteBulles();
  if (p) ouvrirPatient(p, r);
}

const F_LISTES = [["sexe", "Sexe", [["", "Tous"], ["F", "Femmes"], ["M", "Hommes"]]],
  ["terrain", "Terrain", [["", "Tous"], ["diabète documenté", "Diabète documenté"], ["HbA1c ≥ 6,5 % sans code", "HbA1c ≥ 6,5 % sans code"], ["pas de diabète connu", "Pas de diabète connu"]]],
  ["type", "Type de diabète", [["", "Tous"], ["type 2", "Type 2"], ["type 1", "Type 1"], ["non précisé", "Non précisé"]]],
  ["service", "Service", null], ["deces", "Décès à l'hôpital", [["", "Tous"], ["oui", "Oui"], ["non", "Non"]]],
  ["langue", "Langue de l'admission", [["", "Toutes"], ["anglais", "Anglais"], ["autre", "Autre ou inconnue"]]],
  ["hba1c", "HbA1c dans les 3 mois", [["", "Tous"], ["oui", "Oui"], ["non", "Non"]]], ["insuline", "Insuline", [["", "Tous"], ["oui", "Sous insuline"], ["non", "Sans insuline"]]]];
const F_CURSEURS = { gmax: ["Glycémie la plus haute du séjour", 0, 6, 0.1, 0, v => `≥ ${fr.format(v)} g/L`], gmin: ["Glycémie la plus basse du séjour", 0.3, 2, 0.02, 2, v => `≤ ${fr.format(v)} g/L`],
  a1c: ["Dernière HbA1c de l'année", 5, 14, 0.5, 5, v => `≥ ${fr.format(v)} %`] };
const F_CASES = { ado: ["Antidiabétique oral <small>au moins un des choix</small>", { metformine: "Metformine", sulfamide: "Sulfamide", idpp4: "iDPP-4" }],
  compl: ["<small>Au moins une de celles choisies</small>", { oeil: "Rétinopathie", rein: "Néphropathie", neuro: "Neuropathie", autre: "Pied et autres", vasculaire: "Coronaire, AVC, artériopathie", ic: "Insuffisance cardiaque" }],
  comor: ["<small>Toutes celles choisies, à la fois</small>", { imc: "Situation d'obésité (IMC ≥ 30)", ldl: "LDL ≥ 0,70 g/L", pa: "Pression artérielle ≥ 130/80 mmHg" }] };
const COMOR = { imc: s => s.imc >= 30 && s.imc < 100, ldl: s => s.ldl >= 70, pa: s => s.pas >= 130 || s.pad >= 80 };
const aCompl = (s, k) => k === "ic" ? s.ic : (s.complications || []).includes(k) || (k === "rein" && s.mrc) || (k === "vasculaire" && s.cv);
const PRESETS = { recherche: ["≥ 70 ans, sous sulfamide", { age_min: 70, ado: ["sulfamide"] },
    "<b>Question de recherche</b>&nbsp;: après 70 ans, des diabétiques reçoivent-ils encore un sulfamide hypoglycémiant&nbsp;? Première étape&nbsp;: compter les patients éligibles."] };
let cohorteTout = false;
const ICO_F = { patient: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20.5c.8-3.9 3.6-6 7-6s6.2 2.1 7 6"/>',
  sejour: '<rect x="4.5" y="4" width="15" height="16.5" rx="2"/><path d="M12 7.5v5M9.5 10h5M9.5 20.5V17h5v3.5"/>',
  glycemie: '<path d="M12 3.5c3.2 4.2 5.8 7.6 5.8 10.6a5.8 5.8 0 0 1-11.6 0c0-3 2.6-6.4 5.8-10.6Z"/><path d="M9.2 14.6a2.9 2.9 0 0 0 2.4 2.6"/>',
  traitement: '<g transform="rotate(-45 12 12)"><rect x="3.5" y="8.3" width="17" height="7.4" rx="3.7"/><path d="M12 8.3v7.4"/></g>',
  complications: '<path d="M12 20s-7.5-4.4-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.6 12 20 12 20Z"/><path d="M7.5 12.5h2.6l1.3-2.3 2 4.4 1.3-2.1h1.8"/>',
  hba1c: '<rect x="4" y="5.5" width="16" height="13" rx="2.5"/><path d="M7.5 14.5l2.5-3 2.5 2 4-4.5"/>',
  comorbidites: '<path d="M4.2 16.5a7.8 7.8 0 0 1 15.6 0"/><path d="M12 16.5l3.4-4.4"/><circle cx="12" cy="16.5" r="1.5"/><path d="M7 7.6l.9 1.2M17 7.6l-.9 1.2M12 5.4v1.5"/>' };
const icoF = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO_F[k]}</svg>`;
const F_GROUPES = [["patient", "Patient", "Âge, sexe, terrain, type de diabète"], ["sejour", "Séjour", "Service, décès, langue"],
  ["glycemie", "Glycémie", "La plus haute, la plus basse"], ["hba1c", "HbA1c", "Dosage récent, dernière valeur"],
  ["traitement", "Traitement", "Insuline, antidiabétiques oraux"], ["complications", "Complications", "Œil, rein, nerfs, pied, cœur"],
  ["comorbidites", "Comorbidités", "Situation d'obésité, LDL, pression artérielle"]];
const maj = t => t.charAt(0).toUpperCase() + t.slice(1);
const insec = t => String(t).replace(/(\d) (?=ans|g\/L|mmHg|%)/g, "$1\u00a0").replace(/ (?=[:;?!»])/g, "\u00a0").replace(/([«≥≤]) /g, "$1\u00a0");
const CROIX = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7m0-7l-7 7"/></svg>';
const F_AIDES = { insuline: "toute insuline : rapide, basale ou IV", gmax: "Repère : hyperglycémie majeure (≥ 2,5 g/L)", gmin: "Repère : hypoglycémie de niveau 2 (< 0,54 g/L)" };

function explorer(preset) {
  const t = D.table1, groupes = { 0: "Population", 4: "Séjour", 9: "Terrain", 13: "Glycémie et traitement", 17: "Devenir" };
  $("#table1").innerHTML = `<thead><tr><th></th>${t.colonnes.map(c => `<th class="num">${c}</th>`).join("")}</tr></thead><tbody>` +
    t.lignes.map(([nom, genre, cel], i) => (groupes[i] ? `<tr class="groupe"><td colspan="${t.colonnes.length + 1}">${groupes[i]}</td></tr>` : "") +
      `<tr><td>${nom}</td>${cel.map(c => `<td class="num">${genre === "n" ? eff(c) : genre === "pct" ? (petit(c[0]) ? `< ${SEUIL}` : `${fr.format(c[0])} (${pct(c[0], c[1])})`) : c ?? "—"}</td>`).join("")}</tr>`).join("") + "</tbody>";
  if (!$("#filtres-cohorte").children.length) {
    const services = [["", "Tous les services"], ...Object.entries(D.meta.services).sort((a, b) => a[1][0].localeCompare(b[1][0], "fr")).map(([c, [n]]) => [c, n])];
    const choixF = id => { const [, lib, o] = F_LISTES.find(x => x[0] === id);
      return id === "service" ? `<label class="f-champ"><span>${lib}</span><select id="f-${id}">${services.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`
        : `<div class="f-champ"><span id="l-${id}">${lib}${F_AIDES[id] ? ` <small>${insec(F_AIDES[id])}</small>` : ""}</span><input type="hidden" id="f-${id}" value=""><div class="f-seg" role="group" aria-labelledby="l-${id}" data-f="${id}">${o.map(([v, t]) => `<button type="button" data-v="${v}">${insec(t)}</button>`).join("")}</div></div>`; };
    const curseur = id => { const [lib, min, max, pas, def] = F_CURSEURS[id]; return `<label class="f-champ curseur"><span>${lib}<b id="v-${id}">tous</b></span><input type="range" id="f-${id}" min="${min}" max="${max}" step="${pas}" value="${def}">${F_AIDES[id] ? `<small class="f-repere">${insec(F_AIDES[id])}</small>` : ""}</label>`; };
    const cases = id => `<fieldset class="f-champ f-puces" id="f-${id}"><legend>${F_CASES[id][0]}</legend>${Object.entries(F_CASES[id][1]).map(([v, t]) => `<label><input type="checkbox" value="${v}"><span>${insec(t)}</span></label>`).join("")}</fieldset>`;
    const age = `<div class="f-champ"><span id="l-age">Âge à l'admission</span><span class="plage" role="group" aria-labelledby="l-age"><input type="number" id="f-age_min" value="0" min="0" max="120" aria-label="Âge minimum"><i>à</i><input type="number" id="f-age_max" value="120" min="0" max="120" aria-label="Âge maximum"><i>ans</i></span></div>`;
    const champs = { patient: age + choixF("sexe") + choixF("terrain") + choixF("type"), sejour: choixF("service") + choixF("deces") + choixF("langue"),
      glycemie: curseur("gmax") + curseur("gmin"), hba1c: choixF("hba1c") + curseur("a1c"), traitement: choixF("insuline") + cases("ado"), complications: cases("compl"), comorbidites: cases("comor") };
    $("#filtres-cohorte").innerHTML = F_GROUPES.map(([g, titre, aide]) => `<details class="facette g-${g}" data-g="${g}"><summary><span class="f-ico">${icoF(g)}</span>
      <span class="f-titre"><b>${titre}</b><small class="f-resume" data-aide="${aide}">${aide}</small></span><em class="f-n" hidden></em>
      <svg class="f-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></summary><div class="f-corps">${champs[g]}</div></details>`).join("");
    $("#crit-tete").innerHTML = `<div><h2 id="crit-titre">Critères</h2><span id="crit-n"></span></div><button type="button" class="lien-btn" id="f-raz">Tout effacer</button>`;
    $("#presets").innerHTML = Object.entries(PRESETS).map(([k, [lib, , q]]) => `<button type="button" class="preset" data-p="${k}" aria-pressed="false"><span>Exemple de question</span><b>${insec(lib)}</b>${q
      ? `<small>${insec(maj(q.replace(/<[^>]+>/g, "").replace(/^[^:]*:\s*/, "").replace(/\s*Première étape.*$/, "")))}</small>` : ""}</button>`).join("");
    $("#filtres-cohorte").querySelectorAll("select,input").forEach(e => e.oninput = () => { marquer(null); cohorteTout = false; cohorte(); });
    $("#filtres-cohorte").querySelectorAll(".f-seg button").forEach(b => b.onclick = () => { const i = $(`#f-${b.parentElement.dataset.f}`); i.value = b.dataset.v; i.oninput(); });
    $("#presets").querySelectorAll("button[data-p]").forEach(b => b.onclick = () => appliquer(b.dataset.p));
    $("#f-raz").onclick = () => appliquer(null);
    $("#attrition").onclick = e => { const b = e.target.closest("[data-cle]"); if (b) { effacer(b.dataset.cle); ($("#attrition [data-cle]") ?? $("#attrition")).focus(); } };
    $("#table-cohorte").onclick = e => { const tr = e.target.closest("tr[data-p]");
      if (tr) ouvrirPatient(tr.dataset.p, tr.dataset.r);
      else if (e.target.closest("#cohorte-tout")) { cohorteTout = true; cohorte(); $("#table-cohorte tbody tr:nth-child(21) .lien-p")?.focus(); } };
    $("#voir-res").onclick = () => $("#resultats").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  if (preset && PRESETS[preset]) appliquer(preset); else cohorte();
}

function appliquer(k) {
  $("#f-age_min").value = 0; $("#f-age_max").value = 120;
  F_LISTES.forEach(([id]) => $(`#f-${id}`).value = "");
  Object.entries(F_CURSEURS).forEach(([id, c]) => $(`#f-${id}`).value = c[4]);
  document.querySelectorAll("#filtres-cohorte input[type=checkbox]").forEach(i => i.checked = false);
  Object.entries(k ? PRESETS[k][1] : {}).forEach(([id, v]) => Array.isArray(v) ? v.forEach(x => $(`#f-${id} input[value="${x}"]`).checked = true) : $(`#f-${id}`).value = v);
  cohorteTout = false; marquer(k); cohorte();
}

function effacer(cle) {
  const [id, val] = cle.split(":");
  if (id === "age") { $("#f-age_min").value = 0; $("#f-age_max").value = 120; }
  else if (F_CURSEURS[id]) $(`#f-${id}`).value = F_CURSEURS[id][4];
  else if (F_CASES[id]) document.querySelectorAll(`#f-${id} input`).forEach(i => { if (!val || i.value === val) i.checked = false; });
  else $(`#f-${id}`).value = "";
  marquer(null); cohorteTout = false; cohorte();
}

function marquer(k) {
  $("#presets").querySelectorAll("button[data-p]").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === k));
  $("#question-r").hidden = !PRESETS[k]?.[2];
  $("#question-r").innerHTML = PRESETS[k]?.[2] ?? "";
}

function criteresActifs() {
  const v = id => $(`#f-${id}`).value, coches = id => [...document.querySelectorAll(`#f-${id} input:checked`)].map(i => i.value), r = [];
  const min1 = t => t.charAt(0).toLowerCase() + t.slice(1), nomS = () => D.meta.services[v("service")][0];
  const a0 = +v("age_min") || 0, a1 = v("age_max") === "" ? 120 : +v("age_max");
  if (a0 > 0 || a1 < 120) r.push([a1 >= 120 ? `${a0} ans et plus` : a0 > 0 ? `de ${a0} à ${a1} ans` : `${a1} ans ou moins`, s => s.age >= a0 && s.age <= a1, "age", "patient"]);
  if (v("sexe")) r.push([v("sexe") === "F" ? "femmes" : "hommes", s => s.sexe === v("sexe"), "sexe", "patient"]);
  if (v("terrain")) r.push([v("terrain"), s => s.terrain === v("terrain"), "terrain", "patient"]);
  if (v("type")) r.push([v("type") === "non précisé" ? "type de diabète non précisé" : `diabète de ${v("type")}`, s => s.type === v("type"), "type", "patient"]);
  if (v("service")) r.push([`service : ${nomS().toLowerCase()}`, s => s.service === v("service"), "service", "sejour", nomS()]);
  if (v("deces")) r.push([v("deces") === "oui" ? "décès à l'hôpital" : "vivant à la sortie", s => !!s.deces === (v("deces") === "oui"), "deces", "sejour"]);
  if (v("langue")) r.push([v("langue") === "anglais" ? "langue anglaise" : "autre langue ou inconnue", s => (s.langue === "ENGLISH") === (v("langue") === "anglais"), "langue", "sejour"]);
  const [g1, g0, h] = ["gmax", "gmin", "a1c"].map(id => +v(id));
  if (g1 > F_CURSEURS.gmax[4]) r.push([`glycémie la plus haute ${F_CURSEURS.gmax[5](g1)}`, s => s.glycemies && s.gmax >= g1 - 1e-9, "gmax", "glycemie", `la plus haute ${F_CURSEURS.gmax[5](g1)}`]);
  if (g0 < F_CURSEURS.gmin[4]) r.push([`glycémie la plus basse ${F_CURSEURS.gmin[5](g0)}`, s => s.glycemies && s.gmin <= g0 + 1e-9, "gmin", "glycemie", `la plus basse ${F_CURSEURS.gmin[5](g0)}`]);
  if (v("hba1c")) r.push([v("hba1c") === "oui" ? "HbA1c dans les 3 mois" : "sans HbA1c dans les 3 mois", s => !!s.hba1c === (v("hba1c") === "oui"), "hba1c", "hba1c", v("hba1c") === "oui" ? "dosée dans les 3 mois" : "non dosée dans les 3 mois"]);
  if (h > F_CURSEURS.a1c[4]) r.push([`dernière HbA1c ${F_CURSEURS.a1c[5](h)}`, s => s.a1c != null && s.a1c >= h, "a1c", "hba1c"]);
  if (v("insuline")) r.push([v("insuline") === "oui" ? "sous insuline" : "sans insuline", s => !!s.insuline === (v("insuline") === "oui"), "insuline", "traitement"]);
  const ado = coches("ado"), cp = coches("compl"), libC = cp.map(k => min1(F_CASES.compl[1][k])).join(" ou ");
  if (ado.length) r.push([`sous ${ado.map(k => F_CASES.ado[1][k].replace(/^M|^S/, c => c.toLowerCase())).join(" ou ")}`, s => ado.some(k => aClasse(s, k)), "ado", "traitement"]);
  if (cp.length) r.push([`complication : ${libC}`, s => cp.some(k => aCompl(s, k)), "compl", "complications", libC]);
  coches("comor").forEach(k => r.push([F_CASES.comor[1][k], COMOR[k], `comor:${k}`, "comorbidites"]));
  return r.map(c => Object.assign(c, { 0: insec(c[0]), 4: c[4] && insec(c[4]) }));
}

const parPatient = l => [...l.reduce((m, s) => m.set(s.patient, [...(m.get(s.patient) ?? []), s]), new Map()).values()];
const etLiee = l => l.length > 1 ? `${l.slice(0, -1).join(", ")} et ${l.at(-1)}` : `${l[0]}`;
function lignePatient(sej) {
  const s = sej[0], rangs = sej.map(x => x.rang);
  const ko = [...new Map(sej.flatMap(x => indicateursSejour(x)).filter(x => !x[2]).map(x => [x[1], x])).values()];
  const ind = ko.length ? `<div class="inds">${ko.map(([v, lib]) => `<span class="ind ko"><i class="f-${v}"></i>${insec(lib)}</span>`).join("")}</div>`
    : sej.some(x => indicateursSejour(x).length) ? '<span class="ind ok">✓ rien à revoir</span>' : '<span class="petit">aucun indicateur concerné</span>';
  return `<tr data-p="${s.patient}" data-r="${s.rang}"><td class="lc-qui"><button type="button" class="lien-p">${nomPatient(s)}</button>
    <span>${rangs.length > 3 ? `${rangs.length} séjours` : `séjour${rangs.length > 1 ? "s" : ""} ${etLiee(rangs)}`} sur ${s.sejours}</span>
    <span>${nomService(s)}${s.rea ? " et réanimation" : ""}</span></td>
    <td>${caract(s)}</td><td>${ind}</td></tr>`;
}

function cohorte() {
  Object.entries(F_CURSEURS).forEach(([id, [, min, max, , def, f]]) => { const e = $(`#f-${id}`), x = +e.value, p = 100 * (x - min) / (max - min), bas = id === "gmin";
    $(`#v-${id}`).textContent = x === def ? "tous" : insec(f(x)); $(`#v-${id}`).classList.toggle("on", x !== def);
    e.style.setProperty("--a", `${x === def ? 0 : bas ? 0 : p}%`); e.style.setProperty("--b", `${x === def ? 0 : bas ? p : 100}%`); });
  document.querySelectorAll("#filtres-cohorte .f-seg").forEach(g => { const v = $(`#f-${g.dataset.f}`).value; g.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v)); });
  const r = criteresActifs(), nr = r.length;
  $("#crit-n").textContent = nr ? `${nr} critère${nr > 1 ? "s" : ""} actif${nr > 1 ? "s" : ""}` : "aucun critère\u00a0: tous les séjours";
  $("#f-raz").disabled = !nr;
  document.querySelectorAll("#filtres-cohorte .facette").forEach(g => { const a = r.filter(c => c[3] === g.dataset.g), em = g.querySelector(".f-n"), res = g.querySelector(".f-resume");
    em.hidden = !a.length; em.textContent = a.length; g.classList.toggle("actif", !!a.length);
    res.textContent = a.length ? a.map(c => maj(c[4] || c[0])).join(" · ") : res.dataset.aide; });
  let l = S;
  const etapes = [["Tous les séjours", S.length]];
  r.forEach(([lib, f, cle, g]) => { l = l.filter(f); etapes.push([lib, l.length, cle, g]); });
  const np = patientsDe(l), P = parPatient(l), pl = (n, u) => `${u}${n === 0 ? "" : "s"}`;
  $("#resultat-cohorte").innerHTML = [[l.length, "séjour", S.length], [np, "patient", patientsDe(S)]].map(([n, u, tot]) =>
    `<div class="compte-n"><b>${eff(n)}</b><span>${pl(n, u)}</span><small>sur ${fr.format(tot)}</small></div>`).join("");
  $("#attrition").innerHTML = `<h3 class="e-titre">Ce que retire chaque critère</h3>` + etapes.map(([lib, n, cle, g], i) => { const av = i && etapes[i - 1][1], nom = i ? echapper(maj(lib)) : lib;
    return `<div class="etape ${i ? `g-${g}` : "tout"}"><span class="e-lib">${nom}</span><i class="e-barre"><em style="width:${petit(n) || !n ? 0 : Math.max(1, 100 * n / S.length)}%"></em></i><b class="e-n">${eff(n)}</b>
      <span class="e-moins">${i && !petit(n) && !petit(av) ? `−${fr.format(av - n)}` : ""}</span>${i ? `<button type="button" class="e-x" data-cle="${cle}" aria-label="Retirer le critère ${nom}" title="Retirer ce critère">${CROIX}</button>` : ""}</div>`; }).join("")
    + (nr ? "" : `<p class="e-vide">Aucun critère pour l'instant&nbsp;: tous les séjours de l'entrepôt sont comptés.</p>`);
  $("#voir-res").innerHTML = `Voir le résultat<span>${eff(np)} ${pl(np, "patient")} · ${eff(l.length)} ${pl(l.length, "séjour")}</span>`;
  $("#lc-tete").innerHTML = `<h2>Patients correspondants</h2><span class="lc-n">${eff(np)}</span>`;
  const vis = cohorteTout ? P : P.slice(0, 20);
  $("#table-cohorte").innerHTML = !l.length ? `<tbody><tr><td class="vide">Aucun séjour ne répond à tous ces critères. Retirez-en un avec sa croix, dans l'entonnoir, pour élargir.</td></tr></tbody>`
    : petit(l.length) ? `<tbody><tr><td class="vide">Moins de ${SEUIL} séjours&nbsp;: la liste est masquée, comme dans un entrepôt hospitalier.</td></tr></tbody>`
    : `<thead><tr><th scope="col">Patient</th><th scope="col">Profil au premier séjour retenu</th><th scope="col">Indicateurs à revoir</th></tr></thead><tbody>${vis.map(lignePatient).join("")}${P.length > vis.length
      ? `<tr class="lc-plus"><td colspan="3"><button type="button" class="lien-btn" id="cohorte-tout">Afficher les ${P.length - vis.length} autres patients</button></td></tr>` : ""}</tbody>`;
  const tranches = (f, bornes, libs) => libs.map((lib, i) => [lib, l.filter(s => f(s) != null && f(s) >= bornes[i] && f(s) < bornes[i + 1]).length, l.length]);
  const sansG = l.filter(s => !s.glycemies).length;
  $("#dists").hidden = !l.length || petit(l.length);
  if (l.length) {
    barres($("#dist-age"), tranches(s => s.age, [0, 50, 70, 80, 999], ["Moins de 50 ans", "50 à 69 ans", "70 à 79 ans", "80 ans et plus"]));
    barres($("#dist-gmax"), [...tranches(s => s.glycemies ? s.gmax : null, [0, 1.4, 2, 2.5, 99], ["Moins de 1,40 g/L", "1,40 à 1,99 g/L", "2 à 2,49 g/L", "2,5 g/L et plus"]),
      ...(sansG ? [[null, `Sans glycémie pendant le séjour&nbsp;: ${eff(sansG)}.`]] : [])]);
  }
}

const DOMAINES = { biologie: "Biologie", medicament: "Médicaments", race: "Origine déclarée", ethnie: "Ethnie", langue: "Langue", unite: "Unités", voie: "Voies d'administration",
  service: "Services", reanimation: "Réanimation", omr: "Mesures de consultation", nutrition: "Nutrition", sexe: "Sexe", produit_insuline: "Produits d'insuline", solute: "Solutés prescrits" };
const SOURCES = { patients: ["Patients", "sexe, âge, décès", "personne"], admissions: ["Hospitalisations", "entrée, sortie, arrivée aux urgences, langue&nbsp;; sans l'origine ethnique", "hopital"],
  icustays: ["Séjours en réanimation", "entrée et sortie de réanimation", "moniteur"], services: ["Services", "les services successifs du séjour", "etages"],
  diagnoses_icd: ["Diagnostics", "codes CIM-9 et CIM-10 du séjour", "dossier"], labevents: ["Biologie du laboratoire", "toutes les analyses : glycémie, HbA1c, rein, lipides", "fiole"],
  prescriptions: ["Prescriptions", "médicaments prescrits, codes NDC", "pilule"], chartevents: ["Feuille de réanimation", "5 items sur 1 318 : glycémie capillaire, 2 glycémies, poids, taille", "courbe"],
  emar: ["Administrations en service (eMAR)", "insulines, antidiabétiques, resucrage : ce qui a été donné", "seringue"],
  emar_detail: ["Détail des administrations (eMAR)", "insuline : produit scanné au lit, dose, schéma (échelle, dose fixe, perfusion)", "barres"], inputevents: ["Perfusions de réanimation", "insuline intraveineuse, nutrition", "perfusion"],
  pharmacy: ["Pharmacie", "une colonne utile : la fréquence, pour « si besoin »", "horloge"], omr: ["Mesures de consultation", "poids, taille, IMC, pression artérielle", "balance"],
  transfers: ["Mouvements", "les passages aux urgences sans hospitalisation", "fleches"] };
const ENTIERES = ["patients", "admissions", "icustays", "services", "diagnoses_icd", "labevents", "prescriptions"];
const ECARTEES = [["Dictionnaires de codes", "remplacés par les vocabulaires standard&nbsp;; seul <code>d_items</code> est gardé, pour nommer les items de réanimation", ["d_icd_diagnoses", "d_icd_procedures", "d_hcpcs", "d_labitems"], "livre",
    "Les libellés viennent des vocabulaires standard d'OMOP (Athena), les mêmes dans tous les entrepôts."],
  ["Facturation", "groupes et actes facturés", ["drgcodes", "hcpcsevents"], "recu", "Codes de facturation américains&nbsp;: aucune des questions ne porte sur la facturation."],
  ["Hors sujet", "actes, microbiologie, diurèse, dates et ingrédients des perfusions", ["procedures_icd", "microbiologyevents", "outputevents", "procedureevents", "datetimeevents", "ingredientevents"], "interdit",
    "Aucune des treize questions ne s'en sert."],
  ["Doublons", "saisie des ordonnances", ["poe", "poe_detail"], "doublon", "Les ordonnances de médicaments sont déjà dans <code>prescriptions</code>, gardée."],
  ["Identifiants", "soignants et prescripteurs", ["provider", "caregiver"], "badge", "Des identifiants de soignants&nbsp;: inutiles aux questions, et à ne pas diffuser."]];
const DESC_ECARTEE = { d_icd_diagnoses: "libellés des codes de diagnostic CIM-9 et CIM-10", d_icd_procedures: "libellés des codes d'actes CIM-9 et CIM-10-PCS", d_hcpcs: "libellés des codes HCPCS (actes et fournitures facturés)",
  d_labitems: "libellés des analyses du laboratoire", drgcodes: "groupes de séjours (DRG) pour la facturation", hcpcsevents: "actes facturés, codés en HCPCS", procedures_icd: "actes codés en CIM-9 et CIM-10-PCS",
  microbiologyevents: "cultures et antibiogrammes", outputevents: "sorties de liquides en réanimation : diurèse, drains", procedureevents: "actes de réanimation : cathéters, ventilation, imagerie",
  datetimeevents: "dates et heures saisies en réanimation", ingredientevents: "ingrédients des perfusions : eau, calories, électrolytes", poe: "saisie des ordonnances par les prescripteurs",
  poe_detail: "détail de la saisie des ordonnances", provider: "identifiants des prescripteurs", caregiver: "identifiants des soignants de réanimation" };
const ICO_SRC = { lapin: '<path d="M9.2 10.3C7.8 7.9 7.3 5.3 8.2 3.6c1.4.2 2.4 2.9 2.5 6"/><path d="M14.8 10.3c1.4-2.4 1.9-5 1-6.7-1.4.2-2.4 2.9-2.5 6"/><circle cx="12" cy="15" r="5.5"/><circle cx="10" cy="14.3" r=".7" fill="currentColor"/><circle cx="14" cy="14.3" r=".7" fill="currentColor"/><path d="M11.2 16.6h1.6"/>',
  chapeau: '<path d="M7 15V6.5A1.5 1.5 0 0 1 8.5 5h7A1.5 1.5 0 0 1 17 6.5V15"/><path d="M3.5 15h17v2.6h-17Z"/><path d="M7 11.5h10"/>',
  tableur: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/>',
  liste: '<path d="M8.5 7h11M8.5 12h11M8.5 17h11"/><circle cx="5" cy="7" r="1" fill="currentColor"/><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="5" cy="17" r="1" fill="currentColor"/>',
  doc: '<path d="M6.5 3.5h7l4 4v13h-11Z"/><path d="M13.5 3.5v4h4M9 12h6M9 15.5h6"/>',
  personne: '<circle cx="12" cy="8" r="3.4"/><path d="M5.2 20c.9-3.7 3.5-5.8 6.8-5.8s5.9 2.1 6.8 5.8"/>',
  hopital: '<rect x="4.5" y="4" width="15" height="16.5" rx="2"/><path d="M12 7.5v5M9.5 10h5M9.5 20.5V17h5v3.5"/>',
  moniteur: '<rect x="3.5" y="4.5" width="17" height="12.5" rx="2"/><path d="M6.5 11h2.6l1.6-3.2 2.6 6.2 1.6-3h2.6"/><path d="M9 20.5h6M12 17v3.5"/>',
  etages: '<path d="m12 3.8 8.2 4.3-8.2 4.3-8.2-4.3Z"/><path d="m3.8 12.2 8.2 4.3 8.2-4.3"/><path d="m3.8 16.1 8.2 4.3 8.2-4.3"/>',
  dossier: '<rect x="5.5" y="4.5" width="13" height="16" rx="2"/><path d="M9.5 4.5v-1h5v1"/><path d="M9 10h6M9 13.5h6M9 17h3.5"/>',
  fiole: '<path d="M9.5 3.5h5M10.5 3.5V9l-5.6 9.4A1.6 1.6 0 0 0 6.3 21h11.4a1.6 1.6 0 0 0 1.4-2.6L13.5 9V3.5"/><path d="M7.6 15.5h8.8"/>',
  pilule: '<rect x="2.8" y="8.6" width="18.4" height="6.8" rx="3.4" transform="rotate(-45 12 12)"/><path d="m9.6 9.6 4.8 4.8"/>',
  courbe: '<path d="M3.5 20h17"/><path d="m5 15.5 4.5-5 3.5 3 6.5-7"/><circle cx="19.5" cy="6.5" r="1.2" fill="currentColor"/>',
  seringue: '<path d="m14.5 3.5 6 6"/><path d="m17.5 6.5-9.8 9.8-3-3 9.8-9.8"/><path d="m7.7 16.3-3.7 3.7"/><path d="m9.5 11.5 1.5 1.5M12 9l1.5 1.5"/>',
  barres: '<path d="M4.5 6v12M7 6v12M8.6 6v12M11.5 6v12M14 6v12M15.6 6v12M18.8 6v12"/>',
  perfusion: '<path d="M8 3.5h8v7.5a4 4 0 0 1-8 0Z"/><path d="M8 7h8"/><path d="M12 15v2.2c0 2.1 1.4 3.3 3.6 3.3H18"/>',
  horloge: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  balance: '<rect x="4" y="4.5" width="16" height="16" rx="4"/><path d="M8.3 10.2a5.2 5.2 0 0 1 7.4 0"/><path d="m12 10.6 1.4-2"/>',
  fleches: '<path d="M4 8.5h14.5L15 5"/><path d="M20 15.5H5.5L9 19"/>',
  livre: '<path d="M5 5.5A2 2 0 0 1 7 3.5h11.5v14H7a2 2 0 0 0-2 2Z"/><path d="M5 19.5a2 2 0 0 0 2 2h11.5v-4"/><path d="M9 8h6"/>',
  recu: '<path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3Z"/><path d="M9 8h6M9 11.5h6M9 15h3.5"/>',
  interdit: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  doublon: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  badge: '<rect x="3.5" y="5" width="17" height="14" rx="2.2"/><circle cx="9" cy="11" r="2.1"/><path d="M6 16.3c.6-1.6 1.6-2.4 3-2.4s2.4.8 3 2.4M14.5 10h3.5M14.5 13.3h3.5"/>',
  base: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.8"/><path d="M4.5 5.5v13c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-13"/><path d="M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  code: '<path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15"/>' };
const icoSrc = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICO_SRC[k]}</svg>`;
const SCAN_COL = {"patients":[["subject_id",100,100,null,"INT"],["gender",100,2,[["M",57],["F",43]],"VARCHAR"],["anchor_age",100,50,null,"INT"],["anchor_year",100,62,null,"INT"],["anchor_year_group",100,2,[["2014 - 2016",57],["2011 - 2013",43]],"VARCHAR"],["dod",31,32,null,"VARCHAR"]],"admissions":[["subject_id",100,100,null,"INT"],["hadm_id",100,275,null,"INT"],["admittime",100,275,null,"VARCHAR"],["dischtime",100,275,null,"VARCHAR"],["deathtime",5,16,null,"VARCHAR"],["admission_type",100,9,[["EW EMER.",104],["OBSERVATION ADMIT",45],["URGENT",38],["EU OBSERVATION",30]],"VARCHAR"],["admit_provider_id",100,170,null,"VARCHAR"],["admission_location",100,10,[["EMERGENCY ROOM",134],["PHYSICIAN REFERRAL",63],["TRANSFER FROM HOSPITAL",43],["CLINIC REFERRAL",10]],"VARCHAR"],["discharge_location",85,11,[["HOME HEALTH CARE",76],["HOME",72],["SKILLED NURSING FACILITY",36],["DIED",15]],"VARCHAR"],["insurance",100,3,[["Other",149],["Medicare",104],["Medicaid",22]],"VARCHAR"],["language",100,2,[["ENGLISH",255],["?",20]],"VARCHAR"],["marital_status",96,5,[["SINGLE",110],["MARRIED",72],["WIDOWED",54],["DIVORCED",27]],"VARCHAR"],["race",100,14,null,"VARCHAR"],["edregtime",66,182,null,"VARCHAR"],["edouttime",66,182,null,"VARCHAR"],["hospital_expire_flag",100,2,[["0",260],["1",15]],"INT"]],"icustays":[["subject_id",100,100,null,"INT"],["hadm_id",100,128,null,"INT"],["stay_id",100,140,null,"INT"],["first_careunit",100,9,[["Surgical Intensive Care Unit (SICU)",29],["Medical Intensive Care Unit (MICU)",29],["Cardiac Vascular Intensive Care Unit (CVICU)",25],["Medical/Surgical Intensive Care Unit (MICU/SICU)",23]],"VARCHAR"],["last_careunit",100,9,[["Medical Intensive Care Unit (MICU)",31],["Surgical Intensive Care Unit (SICU)",28],["Medical/Surgical Intensive Care Unit (MICU/SICU)",25],["Cardiac Vascular Intensive Care Unit (CVICU)",23]],"VARCHAR"],["intime",100,140,null,"VARCHAR"],["outtime",100,140,null,"VARCHAR"],["los",100,140,null,"REAL"]],"services":[["subject_id",100,100,null,"INT"],["hadm_id",100,275,null,"INT"],["transfertime",100,319,null,"VARCHAR"],["prev_service",14,11,[["CMED",14],["MED",12]],"VARCHAR"],["curr_service",100,13,null,"VARCHAR"]],"diagnoses_icd":[["subject_id",100,100,null,"INT"],["hadm_id",100,275,null,"INT"],["seq_num",100,39,null,"INT"],["icd_code",100,1472,null,"VARCHAR"],["icd_version",100,2,[["10",2313],["9",2193]],"INT"]],"labevents":[["labevent_id",100,107727,null,"INT"],["subject_id",100,100,null,"INT"],["hadm_id",74,253,null,"INT"],["specimen_id",100,11122,null,"INT"],["itemid",100,498,null,"INT"],["order_provider_id",16,152,null,"VARCHAR"],["charttime",100,5864,null,"VARCHAR"],["storetime",99,14574,null,"VARCHAR"],["value",91,3108,null,"VARCHAR"],["valuenum",88,3033,null,"REAL"],["valueuom",87,51,null,"VARCHAR"],["ref_range_lower",83,96,null,"REAL"],["ref_range_upper",83,135,null,"REAL"],["flag",37,2,[["abnormal",40275]],"VARCHAR"],["priority",91,3,[["STAT",57164],["ROUTINE",41234]],"VARCHAR"],["comments",17,737,null,"VARCHAR"]],"prescriptions":[["subject_id",100,100,null,"INT"],["hadm_id",100,250,null,"INT"],["pharmacy_id",100,15225,null,"INT"],["poe_id",99,13390,null,"VARCHAR"],["poe_seq",99,2337,null,"INT"],["order_provider_id",99,1017,null,"VARCHAR"],["starttime",100,6799,null,"VARCHAR"],["stoptime",100,4974,null,"VARCHAR"],["drug_type",100,3,[["MAIN",14391],["BASE",3677],["ADDITIVE",19]],"VARCHAR"],["drug",100,631,null,"VARCHAR"],["formulary_drug_cd",100,938,null,"VARCHAR"],["gsn",86,830,null,"VARCHAR"],["ndc",100,1251,null,"INT"],["prod_strength",100,663,null,"VARCHAR"],["form_rx",0,4,[["TAB",9]],"VARCHAR"],["dose_val_rx",100,243,null,"VARCHAR"],["dose_unit_rx",100,37,null,"VARCHAR"],["form_val_disp",100,228,null,"VARCHAR"],["form_unit_disp",100,38,null,"VARCHAR"],["doses_per_24_hrs",59,10,[["1",6523],["2",1776],["3",1365],["0",541]],"INT"],["route",100,35,null,"VARCHAR"]],"chartevents":[["subject_id",100,100,null,"INT"],["hadm_id",100,128,null,"INT"],["stay_id",100,140,null,"INT"],["caregiver_id",96,693,null,"INT"],["charttime",100,36303,null,"VARCHAR"],["storetime",100,53752,null,"VARCHAR"],["itemid",100,1318,null,"INT"],["value",100,4243,null,"VARCHAR"],["valuenum",38,2459,null,"REAL"],["valueuom",24,44,null,"VARCHAR"],["warning",100,3,[["0",653111],["1",14592]],"INT"]],"emar":[["subject_id",100,65,null,"INT"],["hadm_id",97,182,null,"INT"],["emar_id",100,35835,null,"VARCHAR"],["emar_seq",100,3918,null,"INT"],["poe_id",100,7966,null,"VARCHAR"],["pharmacy_id",82,6377,null,"INT"],["enter_provider_id",8,177,null,"VARCHAR"],["charttime",100,18540,null,"VARCHAR"],["medication",96,471,null,"VARCHAR"],["event_txt",99,44,null,"VARCHAR"],["scheduletime",100,18535,null,"VARCHAR"],["storetime",100,17702,null,"VARCHAR"]],"emar_detail":[["subject_id",100,65,null,"INT"],["emar_id",100,35835,null,"VARCHAR"],["emar_seq",100,3918,null,"INT"],["parent_field_ordinal",50,13,null,"REAL"],["administration_type",50,21,null,"VARCHAR"],["pharmacy_id",48,6413,null,"INT"],["barcode_type",48,6,[["if",29162],["iv",5085],["bc",371],["tpn",62]],"VARCHAR"],["reason_for_no_barcode",2,44,null,"VARCHAR"],["complete_dose_not_given",21,3,[["No",14697],["Yes",73]],"VARCHAR"],["dose_due",47,254,null,"VARCHAR"],["dose_due_unit",49,51,null,"VARCHAR"],["dose_given",45,144,null,"VARCHAR"],["dose_given_unit",46,42,null,"VARCHAR"],["will_remainder_of_dose_be_given",26,3,[["No",18308],["Yes",344]],"VARCHAR"],["product_amount_given",42,109,null,"REAL"],["product_unit",43,29,null,"VARCHAR"],["product_code",48,644,null,"VARCHAR"],["product_description",40,668,null,"VARCHAR"],["product_description_other",4,45,null,"VARCHAR"],["prior_infusion_rate",2,100,null,"REAL"],["infusion_rate",3,109,null,"REAL"],["infusion_rate_adjustment",4,8,[["No Change in Rate",1161],["See Flowsheet for Titration",972],["Initial Rate",425],["Rate Changed",145]],"VARCHAR"],["infusion_rate_adjustment_amount",0,10,[["150",30],["100",27],["200",9]],"INT"],["infusion_rate_unit",4,12,[["mL/hr",1095],["mcg/kg/min",488],["units/hr",432],["mcg/hr",383]],"VARCHAR"],["route",15,6,[["PO",10348],["NG",241],["SC",14],["IM",7]],"VARCHAR"],["infusion_complete",1,3,[["Y",260],["N",131]],"VARCHAR"],["completion_interval",0,16,null,"VARCHAR"],["new_iv_bag_hung",1,2,[["Y",460]],"VARCHAR"],["continued_infusion_in_other_location",0,2,[["Y",14]],"VARCHAR"],["restart_interval",0,7,[["PRN",97],["within 1 hour",23],["within 4 hours",7]],"VARCHAR"],["side",0,4,[["Right",80],["Left",69],["Center",30]],"VARCHAR"],["site",0,42,null,"VARCHAR"],["non_formulary_visual_verification",0,2,[["Y",108]],"VARCHAR"]],"inputevents":[["subject_id",100,99,null,"INT"],["hadm_id",100,127,null,"INT"],["stay_id",100,138,null,"INT"],["caregiver_id",100,397,null,"INT"],["starttime",100,11793,null,"VARCHAR"],["endtime",100,12230,null,"VARCHAR"],["storetime",100,9514,null,"VARCHAR"],["itemid",100,159,null,"INT"],["amount",100,9469,null,"REAL"],["amountuom",100,9,[["ml",10676],["mg",4907],["dose",1868],["units",1120]],"VARCHAR"],["rate",54,7646,null,"REAL"],["rateuom",54,11,[["mL/hour",6747],["mcg/kg/min",2585],["units/hour",496],["mcg/hour",439]],"VARCHAR"],["orderid",100,13948,null,"INT"],["linkorderid",100,10799,null,"INT"],["ordercategoryname",100,15,null,"VARCHAR"],["secondaryordercategoryname",69,5,[["02-Fluids (Crystalloids)",11166],["Additive (Crystalloid)",2538],["Additives (EN)",397],["Additives (PN)",43]],"VARCHAR"],["ordercomponenttypedescription",100,3,[["Main order parameter",13948],["Mixed solution",5583],["Additives                                         Ampoule                                           ",873]],"VARCHAR"],["ordercategorydescription",100,5,[["Continuous Med",8582],["Drug Push",5811],["Continuous IV",3325],["Bolus",2601]],"VARCHAR"],["patientweight",100,116,null,"REAL"],["totalamount",84,174,null,"REAL"],["totalamountuom",84,2,[["ml",17092]],"VARCHAR"],["isopenbag",100,2,[["0",20401]],"INT"],["continueinnextdept",100,1,[["0",20404]],"INT"],["statusdescription",100,5,[["FinishedRunning",13080],["ChangeDose/Rate",5543],["Stopped",982],["Paused",787]],"VARCHAR"],["originalamount",100,6247,null,"REAL"],["originalrate",100,4199,null,"REAL"]],"pharmacy":[["subject_id",100,100,null,"INT"],["hadm_id",100,250,null,"INT"],["pharmacy_id",100,15306,null,"INT"],["poe_id",99,13471,null,"VARCHAR"],["starttime",100,6856,null,"VARCHAR"],["stoptime",99,4977,null,"VARCHAR"],["medication",93,584,null,"VARCHAR"],["proc_type",100,6,[["Unit Dose",11530],["IV Piggyback",2759],["IV Large Volume",918],["TPN",81]],"VARCHAR"],["status",100,5,[["Discontinued",6764],["Discontinued via patient discharge",4940],["Expired",1916],["Inactive (Due to a change order)",1678]],"VARCHAR"],["entertime",100,8440,null,"VARCHAR"],["verifiedtime",100,8437,null,"VARCHAR"],["route",99,35,null,"VARCHAR"],["frequency",99,86,null,"VARCHAR"],["disp_sched",58,165,null,"VARCHAR"],["infusion_type",7,5,[["C",615],["B",324],["N",93]],"VARCHAR"],["sliding_scale",13,3,[["Y",1477],["N",563]],"VARCHAR"],["lockout_interval",2,7,[["6",239],["10",5]],"INT"],["basal_rate",2,10,[["0",243]],"REAL"],["one_hr_max",0,14,null,"REAL"],["doses_per_24_hrs",61,10,[["1",5633],["2",1541],["3",1164],["0",468]],"INT"],["duration",26,62,null,"INT"],["duration_interval",99,6,[["Ongoing",11210],["Doses",3275],["Hours",524],["Days",207]],"VARCHAR"],["expiration_value",85,7,[["36",7045],["365",5953],["24",10]],"INT"],["expiration_unit",99,4,[["Hours",7061],["Days",5953],["Enter on Label",2190]],"VARCHAR"],["expirationdate",0,1,null,"EMPTY"],["dispensation",99,12,[["Omnicell",10703],["Floor Stock Item",1316],["Distribution-Floor Stock",962],["OmniCell",661]],"VARCHAR"],["fill_quantity",0,1,null,"EMPTY"]],"omr":[["subject_id",100,79,null,"INT"],["chartdate",100,945,null,"VARCHAR"],["seq_num",100,27,null,"INT"],["result_name",100,8,[["Weight (Lbs)",941],["Blood Pressure",866],["BMI (kg/m2)",773],["Height (Inches)",378]],"VARCHAR"],["result_value",100,1427,null,"VARCHAR"]],"transfers":[["subject_id",100,100,null,"INT"],["hadm_id",95,276,null,"INT"],["transfer_id",100,1190,null,"INT"],["eventtype",100,4,[["transfer",404],["admit",275],["discharge",275],["ED",236]],"VARCHAR"],["careunit",77,32,null,"VARCHAR"],["intime",100,1190,null,"VARCHAR"],["outtime",77,916,null,"VARCHAR"]]};
const ITEMS_SRC = { chartevents: "Feuille de réanimation", emar: "Administrations (eMAR)", inputevents: "Perfusions de réanimation", labevents: "Laboratoire" };
const RAISON_COL = { race: "origine ethnique : écartée par minimisation (RGPD)", los: "durée : se recalcule depuis l'entrée et la sortie", hospital_expire_flag: "décès à l'hôpital : déjà donné par deathtime",
  prev_service: "service précédent : se déduit de l'ordre des passages", scheduletime: "heure prévue : on garde l'heure réelle", value: "valeur en texte : la valeur numérique est gardée",
  "transfers.hadm_id": "sert au filtre : seulement les passages sans hospitalisation", "transfers.eventtype": "sert au filtre : seulement les urgences (ED)",
  "emar.event_txt": "sert au filtre : seulement les administrations effectives", "pharmacy.pharmacy_id": "clé : relie la fréquence à sa prescription",
  "prescriptions.formulary_drug_cd": "code produit : sert à typer l'insuline de l'eMAR", "chartevents.valueuom": "unité : fixée par l'item (mg/dL, kg, cm)" };
const raisonCol = (t, c, plein) => RAISON_COL[`${t}.${c}`] ?? RAISON_COL[c]
  ?? (/(^|_)provider_id$|^caregiver_id$/.test(c) ? "identifiant de soignant : inutile, et à ne pas diffuser"
  : /^(subject_id|hadm_id|stay_id|emar_id|emar_seq|poe_id|poe_seq|pharmacy_id|specimen_id|labevent_id|transfer_id|orderid|linkorderid|seq_num|parent_field_ordinal)$/.test(c) ? "clé de MIMIC : relie les tables, pas reprise telle quelle"
  : /^(storetime|entertime|verifiedtime)$/.test(c) ? "heure de saisie : on garde l'heure du soin"
  : plein < 2 ? "vide, ou presque, dans la démo" : "hors des questions du thème");

function sources() {
  const V = Object.fromEntries(D.volumetrie.map(v => [v[1], v])), ord = Object.keys(SOURCES), ent = ord.filter(t => ENTIERES.includes(t)), par = ord.filter(t => !ENTIERES.includes(t));
  const ec = D.volumetrie.filter(v => v[5] === "écartée");
  const puce = (t, mini) => { const v = V[t], [lib, quoi, ic] = SOURCES[t];
    return `<button type="button" class="src-b" data-src="${t}"><span class="src-i">${icoSrc(ic)}</span><span class="src-c"><span class="src-t"><b>${lib}</b><code>${t}</code></span><span class="petit">${quoi}</span>
      ${mini ? `<span class="src-mini"><i><em style="width:${Math.max(1.5, 100 * v[6] / v[2])}%"></em></i><span>${fr.format(v[6])} lignes sur ${fr.format(v[2])}</span></span>` : `<span class="src-n">${fr.format(v[2])} lignes</span>`}</span><span class="src-go" aria-hidden="true">→</span></button>`; };
  const branche = (cls, n, titre, def, corps) => `<div class="src-br ${cls}"><div class="src-bt"><span class="n">${n}</span><div><b>${titre}</b><span>${def}</span></div></div><div class="src-l">${corps}</div></div>`;
  $("#src-flux").innerHTML = `<div class="src-mimic">
      <div class="sm-g"><span class="sm-ico">${icoSrc("base")}</span><div><span class="surtitre">La source</span><h3>MIMIC-IV Clinical Database Demo&nbsp;2.2</h3>
        <p>Hôpital universitaire de Boston · PhysioNet, licence ODbL</p></div></div>
      <div class="sm-chiffres"><div><b>${D.volumetrie.length}</b><span>tables</span></div><div><b>${fr.format(V.patients[2])}</b><span>patients</span></div><div><b>${fr.format(V.admissions[2])}</b><span>hospitalisations</span></div></div></div>
    <div class="src-fl" aria-hidden="true"></div>
    <button type="button" class="src-sql" id="src-sql"><span class="ss-ico">${icoSrc("code")}</span><span class="ss-tt"><b>Notre requête SQL</b><small>quelles tables, quels items</small></span><span class="ss-ouvrir">Lire la requête →</span></button>
    <div class="src-arbre">
      ${branche("b-ent", ent.length, "Gardées entières", "toutes les lignes", ent.map(t => puce(t)).join("") + `<button type="button" class="src-b src-dic" data-src="d_items"><span class="src-i">${icoSrc("livre")}</span><span class="src-c"><span class="src-t"><b>+ le dictionnaire des items</b><code>d_items</code></span><span class="petit">gardé pour nommer les items de réanimation</span></span><span class="src-go" aria-hidden="true">→</span></button>`)}
      ${branche("b-par", par.length, "Gardées en partie", "seulement les lignes ou les colonnes du thème", par.map(t => puce(t, true)).join(""))}
      ${branche("b-ec", ec.length, "Écartées", "aucune question n'en a besoin", ECARTEES.map(([lib, quoi, tt, ic]) => `<div class="src-grp"><div class="src-gt"><span class="src-i">${icoSrc(ic)}</span><div><b>${lib}</b><span class="petit">${quoi}</span></div></div>
        <div class="src-codes">${tt.map(x => `<button type="button" data-src="${x}"><code>${x}</code><small>${fr.format(V[x][2])}</small></button>`).join("")}</div></div>`).join(""))}
    </div>`;
  $("#src-flux").querySelectorAll("[data-src]").forEach(b => b.onclick = () => ouvrirSource(b.dataset.src, b));
  $("#src-sql").onclick = e => ouvrirRequete(e.currentTarget);
}

let tsRetour = null;
function ouvrirTs(html, el) {
  tsRetour = el ?? null;
  $("#ts").innerHTML = html;
  $("#tiroir-src").hidden = false;
  document.body.classList.add("tiroir-ouvert");
  $("#tiroir-src .tiroir-panneau").scrollTop = 0;
  $("#tiroir-src .tiroir-x").focus();
}
function fermerTs() {
  if ($("#tiroir-src").hidden) return;
  $("#tiroir-src").hidden = true;
  document.body.classList.remove("tiroir-ouvert");
  tsRetour?.focus?.();
  tsRetour = null;
}
const lignesSql = t => t.split("\n").map(l => `<span class="l">${coloreSql(l) || " "}</span>`).join("");
const fenetreSql = (nom, t) => `<div class="sql-fen"><div class="sf-tete"><code>${nom}</code><span>${t.split("\n").length} lignes · DuckDB</span></div><pre class="sf-code">${lignesSql(t)}</pre></div>`;
const tableItems = L => {
  const fams = [...new Set(L.map(x => x.fam))];
  return `<div class="tableau"><table class="ts-items"><thead><tr><th>Item</th><th class="num">Valeurs dans la démo</th><th>Décision</th><th>Raison</th></tr></thead><tbody>${fams.map(f =>
    `${fams.length > 1 ? `<tr class="fam"><td colspan="4">${f}</td></tr>` : ""}${L.filter(x => x.fam === f).map(x => `<tr class="${x.garde ? "oui" : "non"}"><td>${echapper(x.lib)}${x.code && x.code !== x.lib ? ` <code>${echapper(x.code)}</code>` : ""}</td>
      <td class="num">${fr.format(x.n)}</td><td><span class="dec ${x.garde ? "oui" : "non"}">${x.garde ? "gardé" : "écarté"}</span></td><td>${x.raison}</td></tr>`).join("")}`).join("")}</tbody></table></div>`;
};
function itemsDe(t, V) {
  if (ITEMS_SRC[t]) return D.selection.filter(x => x[0] === ITEMS_SRC[t]).map(([, fam, code, lib, n, garde, raison]) => ({ fam, code, lib, n, garde, raison: echapper(raison ?? "") }));
  if (t === "omr") {
    const R = { "Weight (Lbs)": "poids : converti en kilogrammes", "Blood Pressure": "pression artérielle : « 120/80 » découpée en systolique et diastolique", "BMI (kg/m2)": "IMC, repris tel quel", "Height (Inches)": "taille : convertie en centimètres" };
    const g = SCAN_COL.omr.find(c => c[0] === "result_name"), vus = (g[3] || []).filter(([v]) => R[v]);
    return [...vus.map(([v, n]) => ({ fam: "Mesure", lib: v, n, garde: true, raison: R[v] })),
      { fam: "Mesure", lib: `${g[2] - vus.length} autres mesures`, n: V.omr[2] - V.omr[6], garde: false, raison: "aucune question n'en a besoin" }];
  }
  if (t === "transfers") {
    const n = Object.fromEntries((SCAN_COL.transfers.find(c => c[0] === "eventtype")[3] || []).map(([v, x]) => [v, x])), k = V.transfers[6];
    return [["ED", "sans hospitalisation", k, true, "passage aux urgences sans hospitalisation : une visite à part"], ["ED", "suivi d'une hospitalisation", n.ED - k, false, "déjà dans admissions (arrivée aux urgences)"],
      ["admit", "entrée", n.admit, false, "déjà dans admissions"], ["discharge", "sortie", n.discharge, false, "déjà dans admissions"], ["transfer", "changement d'unité", n.transfer, false, "les services et la réanimation suffisent"]]
      .map(([code, lib, x, garde, raison]) => ({ fam: "Mouvement", lib: `${code} · ${lib}`, n: x, garde, raison }));
  }
  return [];
}
function ouvrirSource(t, el) {
  const V = Object.fromEntries(D.volumetrie.map(v => [v[1], v])), v = V[t];
  if (!v) return;
  const grp = ECARTEES.find(g => g[2].includes(t));
  const tete = (sur, cls, titre, ic) => `<header class="ts-tete ${cls}"><span class="surtitre">${sur}</span><h2 id="ts-titre"><span class="src-i">${icoSrc(ic)}</span>${titre}<code>${t}</code></h2></header>`;
  const deux = (oui, non, tOui = "Gardé", tNon = "Écarté") => `<div class="ts-2"><section class="ts-col oui"><h3>${tOui}</h3>${oui}</section><section class="ts-col non"><h3>${tNon}</h3>${non || '<p class="petit">Rien.</p>'}</section></div>`;
  if (grp) {
    ouvrirTs(tete("Source · écartée", "c-ec", DESC_ECARTEE[t][0].toUpperCase() + DESC_ECARTEE[t].slice(1), grp[3])
      + `<section class="ts-col non seul"><h3>Pourquoi elle est écartée</h3><p>${grp[4]}</p><p class="petit">Absente de la requête d'extraction, elle n'est jamais lue.</p></section>`, el);
    return;
  }
  if (t === "d_items") {
    ouvrirTs(tete("Source · dictionnaire gardé", "c-dic", "Dictionnaire des items", "livre")
      + `<section class="ts-col oui seul"><h3>Pourquoi il est gardé</h3><p>Il donne le nom des items de la feuille de réanimation et des perfusions («&nbsp;Glucose finger stick&nbsp;», «&nbsp;Insulin - Regular&nbsp;»)&nbsp;: c'est là qu'on cherche les items du thème. Il n'entre pas lui-même dans OMOP.</p></section>`, el);
    return;
  }
  const [lib, , ic] = SOURCES[t], entiere = ENTIERES.includes(t), cols = SCAN_COL[t] || [];
  const rep = new Set(D.riah.filter(r => r[0] === `${t}.csv` && r[2]).map(r => r[2])), items = itemsDe(t, V), parRaison = {};
  cols.filter(c => !rep.has(c[0])).forEach(c => (parRaison[raisonCol(t, c[0], c[1])] ??= []).push(c[0]));
  const glyc = t === "labevents", ok = items.filter(x => x.garde), ko = items.filter(x => !x.garde), vides = ko.filter(x => !x.n), autres = ko.filter(x => x.n);
  const it = x => `<li><span class="ti-n"><b>${echapper(x.lib)}</b>${x.n ? `<small>${fr.format(x.n)}</small>` : ""}</span><span>${x.raison}</span></li>`;
  const statuts = t === "emar" ? D.auto.emar.map(([st, n, k]) => ({ lib: st.trim(), n, garde: !!k, raison: STATUTS_EMAR[st.trim()] ?? "" })) : [];
  const oui = (items.length ? `<h4>${glyc ? "Comptés comme glycémie" : "Les items"}</h4><ul class="ts-it">${ok.map(it).join("")}</ul>` : "")
    + (statuts.length ? `<h4>Les statuts</h4><ul class="ts-it">${statuts.filter(x => x.garde).map(it).join("")}</ul>` : "")
    + `<h4>Les colonnes <small>${rep.size} sur ${cols.length}, celles qui vont dans OMOP</small></h4><div class="ts-chips">${cols.filter(c => rep.has(c[0])).map(c => `<code>${c[0]}</code>`).join("")}</div>`;
  const non = (autres.length ? `<h4>${glyc ? "Pas comptés comme glycémie" : "Les items"}</h4><ul class="ts-it">${autres.map(it).join("")}</ul>` : "")
    + (vides.length ? `<p class="ts-vides"><b>${vides.length} sans aucune valeur dans la démo</b> ${vides.map(x => `<code>${echapper(x.code || x.lib)}</code>`).join("")}</p>` : "")
    + (statuts.length ? `<h4>Les statuts</h4><ul class="ts-it">${statuts.filter(x => !x.garde).map(it).join("")}</ul>` : "")
    + (Object.keys(parRaison).length ? `<h4>Les colonnes <small>${cols.length - rep.size}</small></h4>${Object.entries(parRaison).map(([r, l]) => `<div class="ts-raison"><span>${r}</span><div class="ts-chips">${l.map(c => `<code>${c}</code>`).join("")}</div></div>`).join("")}` : "");
  ouvrirTs(tete(`Source · ${entiere ? "gardée entière" : "gardée en partie"}`, entiere ? "c-ent" : "c-par", lib, ic)
    + deux(oui, non) + (glyc ? '<p class="petit">Les analyses qui ne sont pas des glycémies restent chargées, avec leur concept LOINC.</p>' : "")
    + `<p class="ts-lien"><a href="#carte/2">Où vont ces colonnes dans OMOP&nbsp;: étape 2 →</a></p>`, el);
  $("#ts .ts-lien a").onclick = () => fermerTs();
}
function ouvrirRequete(el) {
  const sql = D.code.find(c => c[0] === "01_brut.sql")?.[1] ?? "", ec = D.volumetrie.filter(v => v[5] === "écartée").length, L = D.selection, g = L.filter(x => x[5]).length;
  ouvrirTs(`<header class="ts-tete c-ent"><span class="surtitre">Sources · nos requêtes</span><h2 id="ts-titre"><span class="src-i">${icoSrc("code")}</span>Notre requête SQL</h2>
      <p>Deux requêtes&nbsp;: l'une choisit les tables, l'autre les items.</p></header>
    <section class="ts-sec"><h3>1 · Quelles tables<small><code>sql/01_brut.sql</code>, première étape de l'ETL</small></h3>
      <p>Elle copie dans la zone d'alimentation les ${Object.keys(SOURCES).length} tables utiles et le dictionnaire <code>d_items</code>&nbsp;; les ${ec} autres ne sont jamais lues.</p>
      <div class="ts-leg"><div><em class="t-ent">entière</em><code>${coloreSql("AS FROM read_csv(…)")}</code><span>toutes les lignes, toutes les colonnes</span></div>
        <div><em class="t-par">en partie</em><code>${coloreSql("AS SELECT pharmacy_id, frequency")}</code><span>seulement les colonnes utiles</span></div>
        <div><em class="t-par">en partie</em><code>${coloreSql("WHERE itemid IN (…)")}</code><span>seulement les lignes du thème</span></div>
        <div><em class="t-ec">écartée</em><code>—</code><span>absente de la requête</span></div></div>
      ${fenetreSql("sql/01_brut.sql", sql)}
      <p class="note"><code>admissions</code> est gardée entière, sans la colonne <code>race</code> (origine ethnique, écartée par minimisation). <code>emar</code>, <code>inputevents</code> et <code>omr</code> sont copiées entières, puis seules leurs lignes du thème sont chargées.</p></section>
    ${D.requete_items ? `<section class="ts-sec"><h3>2 · Quels items<small><code>outils/selection_items.sql</code>, rejouable</small></h3>
      <p>Dans les dictionnaires de MIMIC, elle cherche tout ce qui touche au thème («&nbsp;gluc&nbsp;», «&nbsp;dextrose&nbsp;», «&nbsp;weight&nbsp;», «&nbsp;height&nbsp;», les insulines, les antidiabétiques), compte les valeurs de chaque item dans la démo, puis garde ou écarte, avec la raison&nbsp;: <b>${L.length} candidats, ${g} gardés</b>.</p>
      ${fenetreSql("outils/selection_items.sql", D.requete_items)}</section>` : ""}`, el);
}

const RANG_AL = { valide: 0, repris_ohdsi: 0, ambigu: 1, regroupement_local: 2, non_aligne: 3, ecarte: 4 };

let obFiltre = "", obTout = false;
function ohdsiBio() {
  const L = D.ohdsi_bio.map(([code, lib, loinc, nom, n]) => ({ code, lib: (lib || "").split("|"), loinc, nom, n })), aligne = L.filter(l => l.loinc);
  const f = obFiltre.trim().toLowerCase(), vus = L.filter(l => !f || [l.code, ...l.lib, l.loinc ?? "", l.nom ?? ""].join(" ").toLowerCase().includes(f));
  const montre = obTout || f ? vus : vus.slice(0, 6), el = $("#ohdsi-bio");
  const [it, itok, nl, nlok] = D.auto.biologie, sansL = L.filter(l => !l.loinc), absents = it - itok - sansL.length, lAbs = nl - nlok - somme(sansL, l => l.n);
  el.innerHTML = `<div class="ob-tete"><span><b>${aligne.length}</b> analyses alignées par la table OHDSI · <b>${fr.format(somme(aligne, l => l.n))}</b> lignes</span>
      <input type="search" id="ob-q" placeholder="Chercher une analyse, un code LOINC…" value="${echapper(obFiltre)}" aria-label="Chercher une analyse"></div>
    <div class="ob-ls">${montre.map(l => `<div class="ob-l${l.loinc ? "" : " zero"}"><span><code>${l.code}</code> <b>${echapper(l.lib[0] || "")}</b><small>${echapper(l.lib.slice(1).join(" · "))}</small></span><i>table OHDSI</i>
      <span>${l.loinc ? `<code class="o">LOINC ${l.loinc}</code><small>${echapper(l.nom)}</small>` : "<em>concept 0</em>"}</span><span class="ob-n">${fr.format(l.n)}<small>lignes</small></span></div>`).join("")}</div>
    ${!obTout && !f && vus.length > montre.length ? `<button type="button" class="lien-btn" id="ob-tout" style="margin-top:8px">Afficher les ${vus.length} analyses</button>` : ""}`;
  $("#ob-q").oninput = e => { obFiltre = e.target.value; ohdsiBio(); const i = $("#ob-q"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
  $("#ob-tout")?.addEventListener("click", () => { obTout = true; ohdsiBio(); });
}

const defiler = (id, comportement = "smooth") => document.getElementById(id)?.scrollIntoView({ behavior: comportement, block: "start" });

const nN = (a, b) => !b ? "—" : `${petit(a) && a ? `&lt;&nbsp;${SEUIL}` : fr.format(a)}<small>&nbsp;/&nbsp;${fr.format(b)}</small>`;
const pcN = (a, b) => !b || (petit(a) && a) ? "" : `${Math.round(100 * a / b)}&nbsp;%`;
function resultats() {
  const DER = Object.values(S.filter(estDiabetique).reduce((m, x) => { if (!m[x.patient] || x.rang > m[x.patient].rang) m[x.patient] = x; return m; }, {}));
  const compl = DER.filter(x => (x.complications || []).length || x.cv || x.ic || x.mrc).length;
  const masque = a => petit(a) && a, ent = n => fr.format(n);
  const enMots = (a, b) => masque(a) ? `moins de ${SEUIL} sur ${ent(b)}` : `${ent(a)} sur ${ent(b)}`;
  const tuile = (a, b, lib, sous = "", cle = false, fort = false) => `<div class="tb-t${cle ? " cle" : ""}"><div class="tb-t-v"><b>${masque(a) ? `&lt;&nbsp;${SEUIL}` : `${Math.round(100 * a / b)}&nbsp;%`}</b><small>${masque(a) ? `sur ${ent(b)}` : `${ent(a)}&nbsp;/&nbsp;${ent(b)}`}</small></div><p>${lib}${sous ? `<span${fort ? ' class="f"' : ""}>${sous}</span>` : ""}</p></div>`;
  const nSur = (a, b) => masque(a) ? `&lt;&nbsp;${SEUIL}&nbsp;/&nbsp;${ent(b)}` : `${ent(a)}&nbsp;/&nbsp;${ent(b)}`;
  const [P, H, R, C] = INDICATEURS.hypo, [G, I6] = INDICATEURS.hyper, [D0, D1] = INDICATEURS.depistage, [A1] = INDICATEURS.diabete;
  const sansD = S.filter(s => !estDiabetique(s)), avecD = S.filter(estDiabetique);
  const TUILES = {
    hypo: tuile(P.den(S) - P.num(S), P.den(S), "des séjours sous insuline <b>sans protocole de resucrage</b>", "", true)
      + tuile(H.num(S), H.den(S), "des séjours ont une <b>hypoglycémie &lt;&nbsp;0,54&nbsp;g/L</b>", masque(R.num(S)) && masque(C.num(S)) ? `dont ${nSur(R.num(S), R.den(S))} resucrées et recontrôlées dans l'heure` : `resucrées dans l'heure&nbsp;: ${nSur(R.num(S), R.den(S))}&nbsp;; recontrôlées&nbsp;: ${nSur(C.num(S), C.den(S))}`, false, true),
    hyper: tuile(G.num(S), G.den(S), "des séjours ont une <b>hyperglycémie majeure</b> (≥&nbsp;2,5&nbsp;g/L)")
      + tuile(I6.den(S) - I6.num(S), I6.den(S), "d'entre eux <b>sans insuline rapide dans les 6&nbsp;h</b>", `inégal selon le diabète&nbsp;: traités à ${pct(I6.num(avecD), I6.den(avecD)).replace(' ', '&nbsp;')} si connu, ${nSur(I6.num(sansD), I6.den(sansD))} sinon`, true, true),
    depistage: tuile(D0.num(S), D0.den(S), "des séjours sans diabète connu remplissent un <b>critère de diabète</b>")
      + tuile(D1.num(S), D1.den(S), "d'entre eux restent <b>sans traitement</b>", "", true),
    diabete: tuile(A1.num(S), A1.den(S), "des séjours de diabétiques ont une <b>HbA1c récente</b>", "", true)
      + tuile(compl, DER.length, "des patients diabétiques ont une <b>complication codée</b>")
      + tuile(DER.filter(x => x.ldl != null).length, DER.length, "des patients diabétiques ont un <b>LDL dosé</b>", "très peu d'informations sur leur risque cardiovasculaire", false, true) };
  const NOM = { hypo: "Hypoglycémie", hyper: "Hyperglycémie", depistage: "Dépistage", diabete: "Suivi du diabète" };
  const omop = f => { const m = CODES_MIMIC(NOM[f]);
    const [g, t, p, src] = { hypo: [`+${m.std[0] - m.src[0]}`, "séjours avec hypoglycémie retrouvés", "Une prise de sang sans numéro de séjour est rattachée au séjour par son heure.", "Codes de MIMIC"],
      hyper: [`−${m.src[0] - m.std[0]}`, "séjours comptés à tort comme traités", "« Insulin » mêlait la basale et l'insuline de l'hyperkaliémie.", "Codes de MIMIC"],
      depistage: [`−${m.src[0] - m.std[0]}`, "diabétiques connus pris pour des diabètes méconnus", "OMOP réunit la CIM-9 et la CIM-10&nbsp;: le diabète codé en CIM-9 est reconnu.", "CIM-10 seule"],
      diabete: [`+${m.std[1] - m.src[1]}`, "séjours de diabétiques retrouvés, codés en CIM-9", "En CIM-10 seule, l'indicateur paraît meilleur qu'il n'est.", "CIM-10 seule"] }[f];
    const l = (lib, [a, b]) => `<span>${lib}</span><b>${ent(a)}&nbsp;/&nbsp;${ent(b)}</b><em>${pcN(a, b)}</em>`;
    return `<div class="tb-o"><span class="tb-o-t">Et sans OMOP&nbsp;?</span><div class="tb-o-g"><b>${g}</b><span>${t}</span></div><div class="tb-o-c">${l(src, m.src)}${l("Entrepôt OMOP", m.std)}</div><p class="tb-o-p">${p}</p></div>`; };
  const carte = f => { const [, , c, , q] = VOLETS[f];
    return `<article class="tb-c" style="--c:var(--${c})"><header><span class="rs-fam">${NOM[f]}</span><h3>${q}</h3></header><div class="tb-ts">${TUILES[f]}</div>${omop(f)}
      <a class="rs-go" href="#indicateurs/${f}@ind-branche">Le détail, par service et par patient →</a></article>`; };
  $("#rs-axes").innerHTML = `<div class="tb" id="rs-axe1"><div class="tb-axes"><span><b>Axe 1</b>La glycémie pendant le séjour</span><span><b>Axe 2</b>Le diabète, au-delà du séjour</span></div>
    <div class="tb-g" id="rs-stdz">${["hypo", "hyper", "depistage", "diabete"].map(carte).join("")}</div>
    <p class="tb-note">Effectifs n&nbsp;/&nbsp;N, ceux de 1 à 4 masqués · cliquez sur une famille pour le détail.</p></div>`;
  document.querySelectorAll("#rs-axes .tb-c").forEach(c => c.onclick = e => { if (!e.target.closest("a")) location.hash = c.querySelector(".rs-go").getAttribute("href"); });
}

function conclusion() {
  const cm = f => CODES_MIMIC(f), dep = cm("Dépistage"), sui = cm("Suivi du diabète"), hyp = cm("Hyperglycémie");
  const s250 = S.filter(s => s.sup250);
  const taux = (g, f) => { const k = g.filter(f).length; return petit(k) ? `moins de ${SEUIL} séjours sur ${g.length}` : `${pct(k, g.length)} (${k} sur ${g.length})`; };
  const bloc = (sur, titre, coul, items) => `<div class="carte voie" style="--c:${coul}"><span class="surtitre">${sur}</span><h3>${titre}</h3><ul class="liste">${items.map(i => `<li>${i}</li>`).join("")}</ul></div>`;
  const sev = S.filter(s => s.severes), crit = S.filter(s => popDepistage(s) && critereDepistage(s) && !s.insuline && !s.ado), dia = S.filter(estDiabetique);
  const PL = dernierSejour().filter(s => estDiabetique(s) && ldlHaut(s));
  $("#conclusions").innerHTML = bloc("Méthode", "Ce que la standardisation apporte", C.encre, [
      `Elle réunit CIM-9 et CIM-10&nbsp;: en CIM-10 seule, le dépistage signalerait ${dep.src[0] - dep.std[0]} séjours de diabétiques comme des diabètes méconnus, et le suivi perdrait ${sui.std[1] - sui.src[1]} séjours de diabétiques.`,
      `Elle distingue l'insuline rapide de la basale, que le libellé «&nbsp;insulin&nbsp;» confond&nbsp;: ${hyp.src[0] - hyp.std[0]} séjours passeraient pour traités dans les 6&nbsp;h.`,
      "Elle applique une fois pour toutes le dédoublonnage des glycémies et le rattachement des analyses au séjour&nbsp;; la même requête tourne sur toute base OMOP."])
    + bloc("Clinique", "Ce que l'entrepôt mesure", C.vert, [
      `Hypoglycémies de niveau 2 resucrées dans l'heure&nbsp;: ${eff(somme(S, s => s.severes_resucrees))} sur ${somme(S, s => s.severes)}, alors qu'un protocole était prévu dans ${eff(sev.filter(s => s.protocole).length)} des ${sev.length} séjours.`,
      `Insuline rapide dans les 6 h d'une glycémie ≥ 2,5 g/L&nbsp;: ${taux(s250, s => s.insuline_6h)}.`,
      `Sans diabète documenté, ${eff(crit.length)} séjours avec une glycémie du matin ≥ 1,26 g/L ou une HbA1c ≥ 6,5 % restent sans traitement, dont ${eff(crit.filter(s => !s.hba1c).length)} sans HbA1c&nbsp;: un diabète méconnu possible, à confirmer par une HbA1c.`,
      `HbA1c récente dans ${taux(dia, s => s.hba1c)} des séjours de diabétiques&nbsp;; ${petit(PL.length) ? `statine&nbsp;: moins de ${SEUIL} diabétiques au LDL ≥ 0,70 g/L, effectif masqué` : `statine chez ${eff(PL.filter(s => aClasse(s, "statine")).length)} des ${PL.length} diabétiques au LDL ≥ 0,70 g/L`}.`])
    + bloc("Limites et suite", "Ce que les données ne voient pas", C.clair, [
      "Hors réanimation, ni glycémie capillaire ni resucrage oral dans MIMIC&nbsp;: un acte non tracé peut traduire un défaut de recueil comme un défaut de soin.",
      "Des alignements faits par les trois médecins de l'équipe, à relire de façon indépendante&nbsp;; des données américaines (un entrepôt français partirait du PMSI et des codes CIP et UCD).",
      "Critères et seuils fixés par les trois médecins de l'équipe et confrontés aux recommandations (ADA, HAS, KDIGO)&nbsp;; à l'hôpital, ils se définiraient avec les équipes, et chaque séjour signalé serait relu avant tout retour au service.",
      "Suite&nbsp;: Achilles et ATLAS (OHDSI), d'autres bases OMOP et, avec les équipes, des alertes pendant le séjour, qui relèveraient alors du dispositif médical."]);
  const k = Object.fromEntries(D.qualite.map(x => [x[1], x[2]])), pc = v => `${fr.format(v)}&nbsp;%`;
  $("#cours").innerHTML = bloc("Cours d'A.-S. Jannot · 30 novembre et 2 décembre", "Protéger les patients", C.orange, [
      "<b>HMAC-SHA256</b>&nbsp;: un pseudonyme de 16 caractères, calculé avec une clé aléatoire de 32 octets gardée hors du code et de GitHub. Jamais de hachage simple, pas de pseudonyme tronqué.",
      "<b>Zone d'alimentation</b> identifiante, séparée de la zone de recherche&nbsp;: la correspondance entre patient MIMIC et pseudonyme n'en sort pas.",
      "<b>Minimisation</b>&nbsp;: 14 tables sur 31, et seulement les lignes du thème.",
      `<b>Petits effectifs masqués</b>&nbsp;: toute diffusion d'agrégats tirés de données de santé masque les petits effectifs, qui pourraient faire reconnaître un patient (moins de 11 patients pour le SNDS&nbsp;; 5 ou moins, par défaut, pour Achilles d'OHDSI). Sur 100 patients, ces seuils videraient presque tous les chiffres par service&nbsp;: Îlot masque ${MASQUE}, ce qui garde le mécanisme sans rendre les tableaux illisibles. Les listes de patients restent visibles&nbsp;: c'est la vue clinique de l'équipe.`,
      "<b>Le code circule, les données restent</b>&nbsp;: le dépôt public reconstruit l'entrepôt sans contenir aucune donnée.",
      "<b>Un code n'est pas un diagnostic sûr</b>&nbsp;: le terrain diabétique s'appuie aussi sur l'HbA1c, au-delà des seuls codes CIM."])
    + bloc("TP de B. Rance · i2b2 et OMOP CDM", "Standardiser sans perdre la source", C.bleu, [
      `<b>Interroger la hiérarchie, pas un code</b>&nbsp;: avec le concept Diabetes mellitus et ses descendants, le suivi porte sur ${sui.std[1]} séjours de patients diabétiques&nbsp;; en CIM-10 seule, sur ${sui.src[1]}.`,
      "<b>«&nbsp;Maps to&nbsp;»</b>&nbsp;: chaque code source non standard (CIM-9, CIM-10, NDC) rejoint son concept standard (SNOMED, RxNorm)&nbsp;; le domaine de ce concept choisit la table.",
      `<b>La part de concept_id = 0</b>, indicateur clé d'un ETL OMOP, est mesurée à chaque construction&nbsp;: ${pc(k["% diagnostics avec concept standard"])} des diagnostics et ${pc(k["% lignes de biologie avec concept standard"])} de la biologie ont un concept standard.`,
      "<b>Les codes sources restent</b> dans les colonnes <code>…_source_value</code>&nbsp;: on remonte toujours au code d'origine.",
      "<b>Les outils d'OHDSI</b>&nbsp;: tables créées par le script officiel, vocabulaires d'Athena, contre-épreuve par le Data Quality Dashboard&nbsp;; ensuite Achilles et ATLAS."])
    + bloc("Cadre réglementaire", "Ce qui s'applique ici, et où faire attention", C.encre, [
      "Ni le <b>référentiel «&nbsp;entrepôts&nbsp;» de la CNIL</b> ni l'<b>espace européen des données de santé</b> ne s'appliquent&nbsp;: MIMIC-IV demo est public, désidentifié, sous licence ODbL. L'entrepôt s'inspire de leurs principes, sans prétendre y être conforme.",
      "<b>Déclarer l'entrepôt ne couvre pas les études</b>&nbsp;: chaque recherche a sa propre formalité (MR-004, ou une autorisation).",
      "<b>Pseudonymisé ne veut pas dire anonyme</b>&nbsp;: tant qu'on peut isoler un patient, relier deux fichiers ou déduire une information, les données restent personnelles.",
      "<b>Dans un vrai hôpital, aucune ligne ne sortirait</b>&nbsp;: le chercheur travaillerait sur un extrait autorisé, dans une plateforme sécurisée, ou passerait par une interface (ATLAS, Cohort360) qui ne rend que des agrégats. Ce site montre des séjours sous pseudonyme parce que MIMIC demo est public.",
      "<b>OMOP n'est pas imposé par l'EEDS</b>&nbsp;: c'est un choix de format commun, qui facilite le partage entre bases."]);
}

const DOM_TABLE = { patients: ["sexe"], admissions: ["race", "ethnie", "langue"], services: ["service"], labevents: ["biologie", "unite"], chartevents: ["reanimation"],
  omr: ["omr"], prescriptions: ["medicament", "voie", "produit_insuline", "solute"], emar: ["medicament"], emar_detail: ["produit_insuline"], inputevents: ["nutrition", "medicament"] };
const STATUTS_EMAR = { Administered: "administrée", "Not Given per Sliding Scale": "non donnée : glycémie sous le seuil de l'échelle", "Not Given": "non donnée",
  Confirmed: "confirmée", Started: "perfusion débutée", "Hold Dose": "dose suspendue", "in Other Location": "notée dans un autre service", "Delayed Administered": "administrée en retard",
  "Stopped - Unscheduled": "arrêtée hors programme", "Administered in Other Location": "administrée dans un autre service", Stopped: "arrêtée", "(vide)": "sans statut" };
const STATUT_AL = { valide: ["aligné", "bon"], repris_ohdsi: ["aligné (OHDSI)", "bon"], ambigu: ["ambigu", "attention"], non_aligne: ["non aligné", "alerte"],
  ecarte: ["écarté", "neutre"], regroupement_local: ["regroupé", "info"] };
const CIBLES = ["PERSON", "DEATH", "VISIT_OCCURRENCE", "OBSERVATION_PERIOD", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "DEVICE_EXPOSURE", "PROCEDURE_OCCURRENCE"];
const COUL_CIBLE = Object.fromEntries(CIBLES.map(c => [c, C.vert]));
let selection = null;
const VOCABULAIRE = { patients: "Sexe aligné sur le vocabulaire Gender d'OMOP.", admissions: "Langue alignée sur LOINC&nbsp;; origine (race, ethnie) écartée par minimisation.",
  services: "Services regroupés localement en médecine ou chirurgie&nbsp;: pas de concept standard.", diagnoses_icd: "CIM-9 et CIM-10 → SNOMED par les correspondances d'Athena (section 3).",
  labevents: "Analyses du thème alignées à la main sur LOINC, les autres par la table OHDSI&nbsp;; unités vers UCUM (section 3).", chartevents: "Les 5 items alignés à la main sur LOINC.",
  omr: "Les 5 mesures alignées à la main sur LOINC, unités converties.", prescriptions: "NDC → RxNorm par les correspondances d'Athena&nbsp;; libellés sans NDC et voies alignés à la main (section 3).",
  emar: "Libellés des médicaments du thème alignés à la main sur RxNorm.", emar_detail: "Les 11 codes produits d'insuline scannés au lit, alignés à la main sur RxNorm.", inputevents: "Insulines alignées sur RxNorm, nutrition sur SNOMED." };

const CIBLES_FR = { PERSON: "le patient", DEATH: "le décès", VISIT_OCCURRENCE: "la venue entière&nbsp;: hospitalisation ou passage aux urgences", OBSERVATION_PERIOD: "période observée",
  VISIT_DETAIL: "les étapes de la venue&nbsp;: réanimation, services", CONDITION_OCCURRENCE: "diagnostics", OBSERVATION: "langue, antécédents, autres faits", MEASUREMENT: "biologie et mesures",
  DRUG_EXPOSURE: "prescriptions et administrations", DEVICE_EXPOSURE: "dispositifs prescrits (produit de contraste, crème)", PROCEDURE_OCCURRENCE: "actes et nutrition" };
const VOC_CIBLE = { PERSON: "Gender", VISIT_OCCURRENCE: "Visit", VISIT_DETAIL: "Visit", CONDITION_OCCURRENCE: "SNOMED", OBSERVATION: "SNOMED, LOINC",
  MEASUREMENT: "LOINC, UCUM", DRUG_EXPOSURE: "RxNorm", DEVICE_EXPOSURE: "NDC", PROCEDURE_OCCURRENCE: "SNOMED" };

function schema() {
  const ordre = ["patients", "admissions", "transfers", "icustays", "services", "diagnoses_icd", "labevents", "chartevents", "omr", "prescriptions", "pharmacy", "emar", "emar_detail", "inputevents"];
  const N = Object.fromEntries(D.omop.map(([t, n]) => [t.toUpperCase(), n]));
  const liens = [...new Set(D.riah.map(r => `${r[0].replace(".csv", "")}|${r[1].toUpperCase()}`))].map(l => l.split("|"));
  const W = 1000, h = 44, y0 = 30, n = Math.max(ordre.length, CIBLES.length), H = y0 + n * h + 6, xs = 262, xc = 640;
  const ys = i => y0 + i * h * (n / ordre.length) + h / 2, yc = j => y0 + j * h * (n / CIBLES.length) + h / 2;
  const sel = selection || {}, on = ([s, c]) => sel.t ? s === sel.t : c === sel.c, police = 'font-family="Source Sans 3, system-ui, sans-serif"', mono = 'font-family="SFMono-Regular,Menlo,Consolas,monospace"';
  $("#schema").innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="${selection ? "sel" : ""}" role="img" aria-label="Correspondances des tables de MIMIC vers les tables OMOP">
    ${liens.map(([s, c]) => `<path class="lien ${on([s, c]) ? "on" : ""}" d="M${xs + 6} ${ys(ordre.indexOf(s))} C ${(xs + xc) / 2} ${ys(ordre.indexOf(s))}, ${(xs + xc) / 2} ${yc(CIBLES.indexOf(c))}, ${xc - 6} ${yc(CIBLES.indexOf(c))}"
      fill="none" stroke="${COUL_CIBLE[c]}" stroke-width="${s === "pharmacy" ? 1.6 : 3}" ${s === "pharmacy" ? 'stroke-dasharray="5 4"' : ""}/>`).join("")}
    ${ordre.map((s, i) => `<g class="noeud ${sel.t === s || (sel.c && liens.some(l => l[0] === s && l[1] === sel.c)) ? "on" : ""}" data-t="${s}" tabindex="0" role="button" aria-label="${SOURCES[s][0]}">
      <rect x="10" y="${ys(i) - 18}" width="${xs - 10}" height="36" rx="9" fill="#fff" stroke="${C.ligne}"/>
      <text x="22" y="${ys(i) - 2}" font-size="14" font-weight="600" fill="${C.encre}" ${police}>${SOURCES[s][0]}</text>
      <text x="22" y="${ys(i) + 12}" font-size="11.5" fill="${C.gris}" ${mono}>${s}</text></g>`).join("")}
    ${CIBLES.map((c, j) => `<g class="noeud ${sel.c === c || (sel.t && liens.some(l => l[0] === sel.t && l[1] === c)) ? "on" : ""}" data-c="${c}" tabindex="0" role="button" aria-label="Table OMOP ${c}">
      <rect x="${xc}" y="${yc(j) - 18}" width="${W - xc - 10}" height="36" rx="9" fill="${COUL_CIBLE[c]}" fill-opacity=".1" stroke="${COUL_CIBLE[c]}" stroke-opacity=".5"/>
      <text x="${xc + 12}" y="${yc(j) - 2}" font-size="13" font-weight="700" fill="${C.encre}" ${mono}>${c}</text>
      <text x="${xc + 12}" y="${yc(j) + 12}" font-size="12" fill="${C.gris}" ${police}>${CIBLES_FR[c]}</text>
      <text x="${W - 22}" y="${yc(j) - 2}" text-anchor="end" font-size="12.5" font-weight="600" fill="${C.encre}" ${police}>${N[c] != null ? fr.format(N[c]) : ""}</text>
      ${VOC_CIBLE[c] ? `<text x="${W - 22}" y="${yc(j) + 12}" text-anchor="end" font-size="11" font-weight="700" fill="#00684c" ${police}>${VOC_CIBLE[c]}</text>` : ""}</g>`).join("")}
    <text x="10" y="16" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>MIMIC-IV · tables sources</text>
    <text x="${xc}" y="16" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>OMOP CDM 5.4 · lignes · vocabulaire standard</text></svg>`;
  $("#schema").querySelectorAll(".noeud").forEach(g => {
    const choisir = () => { const meme = selection && (g.dataset.t ? selection.t === g.dataset.t : selection.c === g.dataset.c); selection = meme ? null : g.dataset.t ? { t: g.dataset.t } : { c: g.dataset.c }; schema(); champsTable(!meme); };
    g.onclick = choisir; g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choisir(); } };
  });
}

const PARTIES_E = { 1: ["Sources", "14 tables de MIMIC-IV sur 31"], 2: ["Transformation et alignement", "vers OMOP et les concepts standard"],
  3: ["Couche diabète", "les notions du diabète"], 4: ["Qualité", "contrôlée à chaque construction"], 5: ["Interrogation", "indicateurs de suivi et explorateur"], 6: ["Le site", "restitution aux soignants"] };
let partieE = 0, carteFaite = false;

function scene() {
  const V = D.volumetrie, gardees = V.filter(v => v[5] !== "écartée" && v[5] !== "dictionnaire").length, n = Object.fromEntries(D.couche);
  const noeud = (k, corps, titre = PARTIES_E[k][0], cls = "") => `<button type="button" class="e-noeud n${k}${cls}" data-e="${k}" style="--c:var(--e${k});--d:${k * 110}ms">
    <span class="n-tete"><span class="n-num">${k}</span><span class="n-titre">${titre}</span></span>${corps}<span class="n-entrer">Entrer →</span></button>`;
  const LIN = { 1: [`<b>${gardees}</b> tables retenues`, "MIMIC-IV demo 2.2, scan WhiteRabbit"],
    2: [`<b>${D.alignes.length}</b> termes locaux revus`, "OMOP CDM 5.4 · pseudonymes HMAC", "Transformation"],
    3: [`<b>${D.couche.length - 1}</b> tables`, `${n.ensembles} ensembles de concepts, base des 13 indicateurs`],
    4: [`<b>${D.qualite.length}</b> contrôles`, "à chaque construction, puis le Data Quality Dashboard d'OHDSI"],
    6: [`<b>Îlot</b>`, "page web statique (GitHub Pages)"] };
  const n5 = (cls = "") => `<div class="e-noeud n5 n5-liens${cls}" style="--c:var(--e5);--d:550ms"><span class="n-tete"><span class="n-num">5</span><span class="n-titre">Interrogation</span></span>
    <a class="n5-l" href="#indicateurs" style="--k:var(--orange)"><b>13</b><em>indicateurs</em><span>→</span></a><a class="n5-l" href="#explorer" style="--k:var(--bleu)"><b>1</b><em>explorateur</em><span>→</span></a></div>`;
  const lin = `<div class="e-lin">
    <div class="l-cadre"><button type="button" class="mo-tete mo-sql">DuckDB <small><code>construire.R</code> enchaîne 16 fichiers SQL</small><span class="mo-go">Entrer →</span></button></div>
    <div class="l-zone l-alim"><div class="l-z-tete">${ICONE.cadenas}<b>Zone d'alimentation</b><small>identifiante, jamais diffusée</small></div></div>
    <div class="l-zone l-rech"><div class="l-z-tete">${ICONE.loupe}<b>Zone de recherche</b><small>pseudonymisée, celle qu'on interroge</small></div></div>
    ${Object.entries(LIN).map(([k, [big, sous, t]]) => noeud(+k, `<span class="n-big">${big}</span><span class="n-sous">${sous}</span>`, t, ` c${k}`)).join("")}${n5(" c5")}
    ${[1, 2, 3, 4, 5].map(i => `<div class="e-flux f${i}"><i></i></div>`).join("")}
  </div>`;
  const flux = (v, cls = "") => `<div class="e-flux${v ? " v" : ""} ${cls}"><i></i></div>`;
  $("#e-scene").innerHTML = `<div class="e-pipe">
    ${noeud(1, `<span class="n-big"><b>${gardees}</b> tables retenues</span><span class="n-sous">MIMIC-IV demo 2.2, après le scan WhiteRabbit</span>`)}
    ${flux(false, "e-in")}
    <div class="e-moteur">
      <button type="button" class="mo-tete mo-sql">DuckDB <small><code>construire.R</code> enchaîne 16 fichiers SQL</small><span class="mo-go">Entrer →</span></button>
      <div class="m-alim"><div class="m-z-tete">${ICONE.cadenas}<b>Zone d'alimentation</b><code>alimentation.duckdb</code><small>identifiante, jamais diffusée</small></div>
        <div class="m-alim-g un">${noeud(2, `<span class="n-big"><b>${D.alignes.length}</b> termes locaux revus par l'équipe</span><span class="n-sous">format OMOP CDM 5.4 · pseudonymes HMAC</span>`)}</div></div>
      ${flux(true)}
      <div class="m-rech"><div class="m-rech-tete">${ICONE.loupe}<b>Zone de recherche</b><code>entrepot.duckdb</code><small>pseudonymisée, celle qu'on interroge</small></div>
        <div class="m-rech-g trois">
          ${noeud(3, `<span class="n-big"><b>${D.couche.length - 1}</b> tables</span><span class="n-sous">${n.ensembles} ensembles de concepts, base des 13 indicateurs</span>`)}
          ${flux(false)}
          ${noeud(4, `<span class="n-big"><b>${D.qualite.length}</b> contrôles</span><span class="n-sous">à chaque construction&nbsp;: conformité, complétude, plausibilité (Kahn), y compris face à la source&nbsp;; puis le Data Quality Dashboard d'OHDSI</span>`)}
          ${flux(false)}
          ${n5()}
        </div>
      </div>
    </div>
    ${flux(false, "vers6")}
    <div class="e-fin">
      ${noeud(6, `<span class="n-big"><b>Îlot</b></span><span class="n-sous">page web statique (GitHub Pages)</span>`)}
    </div>
  </div>${lin}`;
  $("#e-scene").querySelectorAll("button.e-noeud").forEach(b => b.onclick = () => entrer(+b.dataset.e, b));
  $("#e-scene").querySelectorAll(".mo-sql").forEach(b => b.onclick = () => entrer("moteur", b));
  caler(); document.fonts?.ready.then(caler);
}

const ICONE = { cadenas: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.6" y="7" width="10.8" height="7.6" rx="1.8" fill="currentColor"/><path d="M5.1 7V5.1a2.9 2.9 0 0 1 5.8 0V7" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  loupe: '<svg class="ico" viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.8" cy="6.8" r="4.4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.1 10.1 14.2 14.2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' };

function caler() {
  const p = $("#e-scene .e-pipe"), m = p?.querySelector(".e-moteur"), a = p?.querySelector(".m-alim"), n1 = p?.querySelector(".n1");
  if (!a || !p.offsetHeight) return;
  const y = m.offsetTop + a.offsetTop + a.offsetHeight / 2;
  p.style.setProperty("--y-alim", `${Math.round(y)}px`);
  p.style.setProperty("--y-n1", `${Math.max(0, Math.round(y - n1.offsetHeight / 2))}px`);
  const n5 = p.querySelector(".n5"), fl = p.querySelector(".e-flux.vers6"), fin = p.querySelector(".e-fin"), large = getComputedStyle(p).gridTemplateColumns.split(" ").length > 1;
  if (n5 && fl && fin) {
    const y5 = n5.getBoundingClientRect().top - p.getBoundingClientRect().top + n5.offsetHeight / 2;
    fl.style.alignSelf = fin.style.alignSelf = large ? "start" : "";
    fl.style.marginTop = large ? `${Math.max(0, Math.round(y5 - fl.offsetHeight / 2))}px` : "";
    fin.style.marginTop = large ? `${Math.max(0, Math.round(y5 - fin.offsetHeight / 2))}px` : "";
  }
}

function entrer(k, el) {
  const sc = $("#e-scene"), r = el.getBoundingClientRect(), s = sc.getBoundingClientRect();
  sc.style.transformOrigin = `${r.left + r.width / 2 - s.left}px ${r.top + r.height / 2 - s.top}px`;
  sc.classList.remove("retour"); sc.classList.add("zoom");
  setTimeout(() => { location.hash = `#carte/${k}`; }, 380);
}

const rejouer = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
let phaseMo = null;
function carte(n, m) {
  if (!carteFaite) { scene(); sources(); etape2(); whiteRabbit(); chaineRiah(); schema(); champsTable(); voies(); coucheFlux(); qualite(); moteur(); architecture(); carteFaite = true; }
  if (n === "5") { location.replace("#indicateurs"); return; }
  const k = n === "moteur" ? 7 : PARTIES_E[n] ? +n : 0, avant = partieE, phAvant = phaseMo, sc = $("#e-scene"), de = $("#e-detail");
  partieE = k; phaseMo = k === 7 && MO.some(p => p[0] === m) ? m : null;
  sc.hidden = !!k; de.hidden = !k; $("#e-entete").hidden = !!k;
  sc.classList.remove("zoom");
  if (k) {
    document.querySelectorAll(".e-partie").forEach(p => p.hidden = +p.dataset.e !== k);
    const P = Object.entries(PARTIES_E), puces = [...P.slice(0, 2), ["7", ["Le moteur"]], ...P.slice(2)];
    $("#e-fil").innerHTML = `<button type="button" class="e-retour">${phaseMo ? "← La carte du moteur" : "← Le schéma de l'entrepôt"}</button><div class="e-puces">${puces.map(([i, [t]]) =>
      `<a href="${i === "5" ? "#indicateurs" : i === "7" ? "#carte/moteur" : `#carte/${i}`}" style="--c:${i === "7" ? "var(--encre)" : `var(--e${i})`}"${+i === k ? ' aria-current="true"' : ""}><span>${i === "7" ? "⚙" : i}</span>${t}${i === "5" ? " ↗" : ""}</a>`).join("")}</div>`;
    $("#e-fil .e-retour").onclick = () => { location.hash = phaseMo ? "#carte/moteur" : "#carte"; };
    if (k === 7) {
      const mo = $("#moteur"), ph = $("#mo-phase");
      mo.hidden = !!phaseMo; ph.hidden = !phaseMo; mo.classList.remove("zoom");
      if (phaseMo) moteurPhase(phaseMo);
      else { requestAnimationFrame(filsMoteur); document.fonts?.ready.then(() => requestAnimationFrame(filsMoteur)); }
      if (phAvant && !phaseMo && avant === 7) rejouer(mo, "retour"); else rejouer(de, "entree");
    } else rejouer(de, "entree");
    if (avant !== k || phAvant !== phaseMo) scrollTo(0, 0);
  } else if (avant) { rejouer(sc, "retour"); scrollTo(0, 0); }
  if (!k) requestAnimationFrame(caler);
}

const genre = l => !l ? "base" : /alignements\/|→ LOINC|4042005/.test(l) ? "main" : /Maps to/.test(l) ? "athena" : "tr";
const GENRES = [["base", "recopié tel quel"], ["tr", "transformé par une règle"], ["athena", "correspondance d'Athena"], ["main", "aligné à la main"]];
const lignesSel = () => selection.c ? D.riah.filter(r => r[1].toUpperCase() === selection.c) : D.riah.filter(r => r[0] === `${selection.t}.csv`);

function champsTable(aller) {
  const sel = selection, groupes = {}, GN = Object.fromEntries(GENRES), z = $("#t-champs");
  if (!sel) { z.hidden = true; z.innerHTML = ""; return; }
  lignesSel().forEach(([s, c, fs, fc, l]) => { const k = sel.c ? s.replace(".csv", "") : c.toUpperCase(), g = groupes[k] ??= { regle: "", champs: [] }; if (fs) g.champs.push([fs, fc, l]); else g.regle = l; });
  const ligne = (a, b, l) => `<div class="cf-l g-${genre(l)}"><div class="cf-ab"><code>${a}</code><i></i><code>${b}</code><span class="cf-k">${GN[genre(l)]}</span></div>${l ? `<p>${echapper(l)}</p>` : ""}</div>`;
  z.innerHTML = `<button type="button" class="cf-x" aria-label="Fermer le détail">×</button><div class="cf-tete"><span class="surtitre">${sel.t ? "Une table de MIMIC et ses flèches" : "Une table d'OMOP et ce qui la remplit"}</span>
      <h3>${sel.t ? `<code>${sel.t}</code> <span class="cf-fl">→</span> ${Object.keys(groupes).map(c => `<code class="o">${c}</code>`).join(" ")}` : `${Object.keys(groupes).map(x => `<code>${x}</code>`).join(" ")} <span class="cf-fl">→</span> <code class="o">${sel.c}</code>`}</h3>
      <div class="cf-leg">${GENRES.map(([k, t]) => `<span class="g-${k}"><i></i>${t}</span>`).join("")}</div></div>
    ${Object.entries(groupes).map(([k, g]) => `<section class="cf-g"><header>${sel.t ? `<code class="o">${k}</code><span>${CIBLES_FR[k] ?? ""}</span>` : `<code>${k}</code><span>${SOURCES[k]?.[0] ?? ""}</span>`}</header>
      ${g.regle ? `<p class="cf-regle">${echapper(g.regle)}</p>` : ""}<div class="cf-ls">${g.champs.map(([a, b, l]) => ligne(a, b, l)).join("")}</div></section>`).join("")}`;
  z.hidden = false;
  z.querySelector(".cf-x").onclick = () => { selection = null; schema(); champsTable(); $("#t-schema").scrollIntoView({ behavior: "smooth", block: "start" }); };
  if (aller) { rejouer(z, "entree"); z.scrollIntoView({ behavior: "smooth", block: "start" }); }
}

let voieOuverte = 0, famille = 0;
function voies() {
  const q = Object.fromEntries(D.qualite.map(x => [x[1], x[2]])), [n, , , via] = D.auto.prescriptions, A = D.alignes, nb = f => A.filter(f).length;
  const V = [["Automatique", "Athena", "e2-nuit", "Le code existe déjà dans Athena, avec sa relation «&nbsp;Maps to&nbsp;».",
      [[`${fr.format(q["% diagnostics avec concept standard"])}&nbsp;%`, "des diagnostics → SNOMED"], [`${fr.format(Math.round(1000 * via / n) / 10)}&nbsp;%`, "des prescriptions → RxNorm"]]],
    ["À la main", "Nos alignements", "e2", "Nous choisissons la cible dans Athena&nbsp;; elle est revérifiée à chaque construction.", [[nb(a => a[8] !== "repris_ohdsi"), "termes examinés"], [nb(a => a[8] === "valide"), "alignés"]]],
    ["Réutilisée", "La table OHDSI de MIMIC-IV", "e2-clair", "Publiée par la communauté&nbsp;; nos alignements passent avant elle.", [[fr.format(D.ohdsi_bio.filter(x => x[2]).length), "analyses de biologie"], [nb(a => a[8] === "repris_ohdsi"), "voies d'administration"]]]];
  const carteV = i => { const [sur, titre, c, quoi, ch] = V[i];
    return `<button type="button" class="voie3 v-${c}${voieOuverte === i + 1 ? " ouverte" : ""}" data-v="${i + 1}" style="--c:var(--${c})">
      <span class="v-tete"><span class="v-num">${i + 1}</span>${sur}</span><b class="v-titre">${titre}</b><span class="v-quoi">${quoi}</span>
      <span class="v-ch">${ch.map(([x, l]) => `<span><b>${x}</b>${l}</span>`).join("")}</span><span class="v-voir">${voieOuverte === i + 1 ? "Fermer ↑" : "Voir le détail ↓"}</span></button>`; };
  $("#aligner").innerHTML = `<p class="e2-p"><b>La règle dit où va une colonne&nbsp;; l'alignement, ce que devient chacune de ses valeurs</b> («&nbsp;F&nbsp;» → 8532). Il se fait pendant la transformation, et sa voie dépend du code&nbsp;:</p>
    <div class="aig">
      <div class="aig-depart"><span>Un code de MIMIC</span></div>
      <div class="aig-g">
        <div class="aig-b"><span class="aig-q">Code d'une terminologie officielle<small>CIM-9, CIM-10, NDC</small></span>${carteV(0)}</div>
        <div class="aig-b aig-b2"><span class="aig-q">Code propre à MIMIC<small>numéro d'analyse, libellé, unité, «&nbsp;F&nbsp;»…</small></span>
          <div class="aig-sous"><div><span class="aig-q2">utile à nos questions</span>${carteV(1)}</div><div><span class="aig-q2">hors du thème</span>${carteV(2)}</div></div></div>
      </div>
      <div class="aig-sinon"><b>Rien ne correspond&nbsp;?</b> Concept 0&nbsp;: le code d'origine reste dans la ligne, rien n'est perdu.</div>
    </div>`;
  $("#aligner").querySelectorAll("[data-v]").forEach(b => b.onclick = () => { voieOuverte = voieOuverte === +b.dataset.v ? 0 : +b.dataset.v; voies(); if (voieOuverte) $("#voie-detail").scrollIntoView({ behavior: "smooth", block: "start" }); });
  detailVoie(true);
}
const lignesTermes = L => L.slice().sort((a, b) => (RANG_AL[a[8]] ?? 5) - (RANG_AL[b[8]] ?? 5)).map(([, code, lib, voc, cc, cid, nomc, eq, s, just]) =>
  `<tr class="${cid ? "oui" : "non"}"><td><code>${echapper(code)}</code>${lib && lib !== code ? `<br><span class="petit">${echapper(lib)}</span>` : ""}</td><td>${cid ? `<code>${echapper(voc || "")} ${echapper(cc || String(cid))}</code><br>${echapper(nomc || "")}${eq && eq !== "exacte" ? ' <span class="petit">(concept plus large)</span>' : ""}` : '<span class="petit">concept 0</span>'}</td>
  <td><span class="dec ${cid ? "oui" : "non"}">${STATUT_COURT[s] ?? s}</span></td><td>${echapper(just || "")}</td></tr>`).join("");
function detailVoie(anime) {
  const el = $("#voie-detail"), A = D.alignes, nb = f => A.filter(f).length;
  el.hidden = !voieOuverte;
  if (voieOuverte === 1) {
    el.innerHTML = `<h3>1 · Athena&nbsp;: la relation «&nbsp;Maps to&nbsp;»</h3><div class="ath">${ATH_EX.map(([vs, code, lib, vc, nom, dom, table]) =>
      `<div class="ath-l${table ? "" : " zero"}"><span><code>${vs} ${code}</code><small>${lib}</small></span><i>Maps to</i><span><code class="o">${vc}</code><small>${nom}</small></span><b class="ath-fl">→</b><span>${table ? `<code class="o">${table}</code>` : "<em>non chargé</em>"}<small>domaine ${dom}</small></span></div>`).join("")}</div>`;
  } else if (voieOuverte === 2) {
    const M = A.filter(a => a[8] !== "repris_ohdsi"), G = GROUPES_TERMES.map(g => [...g, M.filter(g[2])]), [, , , frq, pert, imp, L] = G[famille];
    el.innerHTML = `<h3>2 · Nos alignements à la main <small>${M.length} termes&nbsp;: ${nb(a => a[8] === "valide")} alignés, ${nb(a => a[8] === "regroupement_local")} regroupés, ${nb(a => a[8] === "ecarte")} écartés, ${nb(a => a[8] === "non_aligne")} sans concept</small></h3>
      <div class="fam-g" role="tablist">${G.map(([nom, ic, , , , , LL], i) => `<button type="button" role="tab" aria-selected="${i === famille}" class="fam-c" data-f="${i}"><span class="src-i">${icoSrc(ic)}</span><b>${nom}</b><span class="fam-n">${LL.length}</span></button>`).join("")}</div>
      <div class="fam-pq"><div><em>Fréquence</em>${frq()}</div><div><em>Pertinence clinique</em>${pert}</div><div><em>Impact sur les requêtes</em>${imp}</div></div>
      <div class="tableau"><table class="ts-items"><thead><tr><th>Terme de MIMIC</th><th>Concept standard</th><th>Statut</th><th>Justification</th></tr></thead><tbody>${lignesTermes(L)}</tbody></table></div>`;
    el.querySelectorAll(".fam-c").forEach(b => b.onclick = () => { famille = +b.dataset.f; detailVoie(); });
  } else if (voieOuverte === 3) {
    const R = A.filter(a => a[8] === "repris_ohdsi");
    el.innerHTML = `<h3>3 · La table OHDSI de MIMIC-IV</h3><p class="note">OHDSI publie, avec son ETL de MIMIC-IV, la correspondance de chaque numéro d'analyse avec un concept LOINC (<code>gcpt_meas_lab_loinc_mod</code>)&nbsp;; nous la reprenons pour la biologie hors du thème, nos alignements passant avant.</p><div id="ohdsi-bio"></div>
      <h4 class="ob-v">Et ${R.length} voies d'administration, reprises de sa table des voies (<code>gcpt_drug_route</code>)</h4><div class="ob-voies">${R.map(a => `<span><code>${echapper(a[1])}</code> → ${echapper(a[6] || "")}</span>`).join("")}</div>`;
    ohdsiBio();
  }
  if (voieOuverte && anime) rejouer(el, "entree");
}

const ATH_EX = [["CIM-9", "401.9", "hypertension essentielle", "SNOMED", "Essential hypertension", "Condition", "CONDITION_OCCURRENCE"],
  ["CIM-10", "Z79.4", "insuline au long cours", "SNOMED", "Long-term current use of insulin", "Observation", "OBSERVATION"],
  ["CIM-10", "R74.0", "transaminases élevées", "SNOMED", "Elevated level of transaminase", "Measurement", "MEASUREMENT"],
  ["CIM-10", "Z23", "vaccination", "SNOMED", "Active or passive immunization", "Procedure", "PROCEDURE_OCCURRENCE"],
  ["CIM-10", "C91.11", "leucémie lymphoïde chronique en rémission", "OMOP", "Remission", "Episode", ""]];
const TH_COL = ["CONCEPT", "PERSON", "VISIT_OCCURRENCE", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"];
const TH = { ensemble: ["Ensembles de concepts", "17 notions du diabète (glycémie, HbA1c, insuline, resucrage, antidiabétiques, diabète, obésité, potassium, IMC, et le soluté glucosé et les corticoïdes qui faussent une glycémie…), chacune avec tous ses concepts descendants.", ["CONCEPT"], [], ["hypo", "hyper", "depistage", "diabete"]],
  glycemie: ["Glycémies", "Chaque glycémie d'une hospitalisation (laboratoire, capillaire, gaz du sang), avec le service et la réanimation au moment du prélèvement.", ["MEASUREMENT", "VISIT_OCCURRENCE", "VISIT_DETAIL"], ["ensemble"], ["hypo", "hyper", "depistage"]],
  administration: ["Administrations", "Insulines et resucrages réellement donnés&nbsp;; les insulines données pour une hyperkaliémie sont écartées.", ["DRUG_EXPOSURE", "MEASUREMENT"], ["ensemble"], ["hypo", "hyper"]],
  hypoglycemie: ["Hypoglycémies", "Chaque glycémie sous 0,70&nbsp;g/L, avec ou sans resucrage (de 15&nbsp;min avant à 1&nbsp;h après) et glycémie de contrôle dans l'heure.", [], ["glycemie", "administration"], ["hypo"]],
  hyperglycemie_majeure: ["Hyperglycémies majeures", "La première glycémie ≥ 2,5&nbsp;g/L de chaque séjour&nbsp;: le départ du délai de 6&nbsp;heures pour l'insuline.", [], ["glycemie"], ["hyper"]],
  glycemie_hors_sejour: ["Glycémies hors séjour", "Les glycémies des urgences sans hospitalisation et des consultations.", ["MEASUREMENT", "VISIT_OCCURRENCE"], ["ensemble"], ["depistage"]],
  sejour: ["Séjours", "Une ligne par hospitalisation&nbsp;: diabète codé, HbA1c récente, réanimation, glycémies, insuline et délai, antidiabétiques, protocole de resucrage, nutrition.", ["VISIT_OCCURRENCE", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"], ["glycemie", "administration", "hyperglycemie_majeure"], ["hypo", "hyper", "depistage", "diabete"]],
  patient: ["Patients", "Une ligne par patient&nbsp;: IMC (médiane des mesures de consultation), obésité codée, diabète codé.", ["PERSON", "MEASUREMENT", "CONDITION_OCCURRENCE"], ["sejour"], ["diabete"]],
  diabete: ["Diabète", "Par séjour&nbsp;: type (hiérarchie SNOMED), complications et maladies cardiovasculaires (codes CIM), classes de traitement (ATC), HbA1c de l'année, DFG (CKD-EPI 2021), albuminurie, LDL, pression artérielle, glycémie du matin.", ["CONDITION_OCCURRENCE", "DRUG_EXPOSURE", "MEASUREMENT", "PERSON", "OBSERVATION", "PROCEDURE_OCCURRENCE"], ["sejour", "glycemie"], ["hypo", "depistage", "diabete"]] };
const TH_METHODE = {
  ensemble: ["On part de 19 codes choisis par les médecins de l'équipe dans les vocabulaires standard&nbsp;: SNOMED «&nbsp;Diabetes mellitus&nbsp;» (73211009), ATC A10A (insulines) et A10B (autres antidiabétiques), LOINC des glycémies (2345-7 sérum, 2339-0 sang, 41653-7 capillaire), de l'HbA1c (4548-4), de l'IMC, du poids, de la taille et du potassium, RxNorm du glucose et du glucagon.",
    "CONCEPT_ANCESTOR ajoute tous leurs descendants&nbsp;: un diabète de type 2 avec néphropathie descend de «&nbsp;Diabetes mellitus&nbsp;», l'insuline glargine de la classe A10A.",
    "Une ligne par couple (notion, concept)&nbsp;: toutes les autres tables s'y réfèrent, jamais à un code source."],
  glycemie: ["Les mesures dont le concept appartient à l'ensemble «&nbsp;glycémie&nbsp;» (sérum, sang total, capillaire).", "Seulement celles d'une hospitalisation (les urgences seules et la ville vont dans «&nbsp;Glycémies hors séjour&nbsp;»), entre 10 et 1&nbsp;500&nbsp;mg/dL.", "Pour chacune&nbsp;: capillaire ou laboratoire, en réanimation ou non au moment du prélèvement (VISIT_DETAIL), et le service."],
  administration: ["Les administrations (eMAR, type 32818) d'un concept des ensembles «&nbsp;insuline&nbsp;» ou «&nbsp;resucrage&nbsp;»&nbsp;: une prescription n'est pas une dose reçue.", "Écartées&nbsp;: les insulines données pour une hyperkaliémie (libellé «&nbsp;hyperkalemia&nbsp;», ou bolus IV dans les 6&nbsp;heures qui suivent un potassium ≥ 5,5&nbsp;mmol/L). Une insuline sans produit (concept 0) entre aussi&nbsp;: rapide si elle est donnée en échelle de correction ou par pompe, sinon non typée."],
  hypoglycemie: ["Chaque glycémie du séjour sous 70&nbsp;mg/dL (de niveau 2 sous 54).", "Resucrée&nbsp;: une administration de resucrage de 15&nbsp;minutes avant à 60&nbsp;minutes après.", "Recontrôlée&nbsp;: une autre glycémie dans les 60&nbsp;minutes qui suivent."],
  hyperglycemie_majeure: ["Dans les glycémies du séjour, la première ≥ 250&nbsp;mg/dL (2,5&nbsp;g/L).", "Son heure ouvre la fenêtre de 6&nbsp;heures de l'indicateur «&nbsp;insuline rapide dans les 6 heures&nbsp;»."],
  glycemie_hors_sejour: ["Les mesures de l'ensemble «&nbsp;glycémie&nbsp;» sans hospitalisation&nbsp;: urgences sans hospitalisation (VISIT 9203) ou consultation (aucune visite).", "Elles servent au dépistage hors hospitalisation."],
  sejour: ["Une ligne par hospitalisation (VISIT_OCCURRENCE 9201 ou 262).", "Diabète documenté&nbsp;: un concept de l'ensemble «&nbsp;diabète&nbsp;» (CONDITION_OCCURRENCE) ou «&nbsp;insuline au long cours&nbsp;» (OBSERVATION), pendant ce séjour ou avant.", "HbA1c récente&nbsp;: dans les 90 jours avant l'entrée ou pendant le séjour.", "Glycémies (nombre, plus haute, plus basse, seuils), insuline pendant le séjour et dans les 6&nbsp;heures, antidiabétique oral, resucrage prescrit «&nbsp;si besoin&nbsp;» (PRN), nutrition artificielle."],
  patient: ["Une ligne par patient.", "IMC&nbsp;: médiane des IMC mesurés en consultation, sinon poids sur taille au carré (médianes).", "Obésité codée, diabète codé."],
  diabete: ["Une ligne par séjour, pour le suivi au long cours.", "Type 1 ou 2 par la hiérarchie SNOMED&nbsp;; complications et maladies cardiovasculaires par les codes CIM-9 et CIM-10 (E1x.2 à E1x.6, 250.4 à 250.8, I20 à I25…), parce que la CIM range la complication dans le code du diabète.", "Classes de traitement par l'ATC&nbsp;; HbA1c, LDL, albuminurie et pression artérielle de l'année&nbsp;; DFG (CKD-EPI 2021)&nbsp;; jours avec une glycémie du matin ≥ 1,26&nbsp;g/L, hors soluté glucosé, nutrition artificielle et corticoïde."] };
const SQL_TH = { diabete: "sql/51_theme_diabete.sql" };
const ENS_NOM = { diabete: "diabète", obesite: "obésité", insuline: "insulines", antidiabetique_non_insuline: "autres antidiabétiques", glycemie: "glycémie", hba1c: "HbA1c", imc: "IMC", poids: "poids", taille: "taille",
  resucrage: "resucrage", protocole_resucrage: "protocole de resucrage", potassium: "potassium", insuline_long_cours: "insuline au long cours" };
function verifCouche(t) {
  const V = D.couche_verif ?? {}, f = x => fr.format(x ?? 0), eg = (...x) => x.every(y => y === x[0]);
  return ({
    ensemble: [[`${V.ens} notions, ${f(V.ens_c)} concepts présents dans la base`, true]],
    glycemie: [[`${f(V.gl_omop)} glycémies dans MEASUREMENT = ${f(V.gl)} d'une hospitalisation + ${f(V.gl_hors)} hors séjour + ${f(V.gl_bornes)} hors bornes + ${f(V.gl_vide)} sans valeur&nbsp;: rien n'est perdu`, V.gl_omop === V.gl + V.gl_hors + V.gl_bornes + V.gl_vide],
      [`dont ${f(V.gl_cap)} glycémies capillaires, relevées sur la feuille de réanimation`, true]],
    administration: [[`${f(V.adm_omop)} administrations d'insuline (typées ou non) ou de resucrage dans DRUG_EXPOSURE − ${f(V.adm_omop - V.adm)} insulines pour une hyperkaliémie = ${f(V.adm)}`, V.adm <= V.adm_omop], [`dont ${f(V.adm_ins)} insulines`, true]],
    hypoglycemie: [[`${f(V.hypo)} lignes = ${f(V.hypo_att)} glycémies &lt; 0,70&nbsp;g/L de la table Glycémies`, eg(V.hypo, V.hypo_att)], [`dont ${f(V.hypo_sev)} de niveau 2 (&lt; 0,54&nbsp;g/L)`, true]],
    hyperglycemie_majeure: [[`${f(V.hyper)} lignes = ${f(V.hyper_att)} séjours avec une glycémie ≥ 2,5&nbsp;g/L = ${f(V.hyper_sej)} séjours marqués dans la table Séjours`, eg(V.hyper, V.hyper_att, V.hyper_sej)]],
    glycemie_hors_sejour: [[`${f(V.gl_hors)} glycémies hors hospitalisation, comptées dans le bilan des glycémies`, true]],
    sejour: [[`${f(V.sej)} lignes = ${f(V.sej_att)} hospitalisations de VISIT_OCCURRENCE`, eg(V.sej, V.sej_att)], [`${f(V.sej_gl)} glycémies comptées dans les séjours = ${f(V.gl)} lignes de la table Glycémies&nbsp;: aucune perdue ni comptée deux fois`, eg(V.sej_gl, V.gl)]],
    patient: [[`${f(V.pat)} lignes = ${f(V.pat_att)} patients de PERSON`, eg(V.pat, V.pat_att)], [`IMC connu pour ${f(V.pat_imc)} patients`, true]],
    diabete: [[`${f(V.dia)} lignes = ${f(V.dia_sej)} séjours distincts = ${f(V.sej)} séjours`, eg(V.dia, V.dia_sej, V.sej)], [`type de diabète renseigné pour ${f(V.dia_type)} séjours de patients diabétiques`, true]] })[t] ?? [];
}
const TH_IND = { hypo: ["Hypoglycémie", "e3"], hyper: ["Hyperglycémie", "e3"], depistage: ["Dépistage", "e3"], diabete: ["Suivi du diabète", "e3"] };
let thSel = "hypoglycemie";

function coucheFlux() {
  const n = Object.fromEntries(D.couche), T = Object.keys(TH), I = Object.keys(TH_IND), W = 1000, h = 46, y0 = 34, H = y0 + T.length * h + 8;
  const ya = i => y0 + (i + .5) * (T.length * h / TH_COL.length), yb = i => y0 + (i + .5) * h, yc = i => y0 + (i + .5) * (T.length * h / I.length);
  const xa = 220, xb0 = 380, xb1 = 640, xc = 800, s = TH[thSel] ?? null;
  const on = { a: new Set(s ? s[2] : []), b: new Set(s ? [thSel, ...s[3]] : []), c: new Set(s ? s[4] : []) };
  if (TH_IND[thSel]) { T.forEach(t => { if (TH[t][4].includes(thSel)) { on.b.add(t); TH[t][2].forEach(a => on.a.add(a)); } }); on.c.add(thSel); }
  if (TH_COL.includes(thSel)) { on.a.add(thSel); T.forEach(t => { if (TH[t][2].includes(thSel)) { on.b.add(t); TH[t][4].forEach(c => on.c.add(c)); } }); }
  const actif = thSel !== null, courbe = (x1, y1, x2, y2) => `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;
  const police = 'font-family="Source Sans 3, system-ui, sans-serif"', mono = 'font-family="SFMono-Regular,Menlo,Consolas,monospace"';
  const liensAB = T.flatMap((t, j) => TH[t][2].map(a => [TH_COL.indexOf(a), j, a, t])), liensBC = T.flatMap((t, j) => TH[t][4].map(c => [j, I.indexOf(c), t, c]));
  $("#flux-couche").innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="sel" role="img" aria-label="Des tables OMOP aux tables de la couche diabète, puis aux indicateurs de suivi">
    <text x="10" y="18" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>OMOP CDM 5.4 et vocabulaires</text>
    <text x="${xb0}" y="18" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>Couche diabète · lignes</text>
    <text x="${xc}" y="18" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>Indicateurs de suivi</text>
    ${liensAB.map(([i, j, a, t]) => `<path class="lien-c ${on.a.has(a) && on.b.has(t) ? "on" : ""}" d="${courbe(xa, ya(i), xb0, yb(j))}"/>`).join("")}
    ${liensBC.map(([j, k, t, c]) => `<path class="lien-c ${on.b.has(t) && on.c.has(c) ? "on" : ""}" style="--lc:var(--${TH_IND[c][1]})" d="${courbe(xb1, yb(j), xc, yc(k))}"/>`).join("")}
    ${TH_COL.map((a, i) => `<g class="nd ${on.a.has(a) ? "on" : actif ? "terne" : ""}" data-k="${a}" tabindex="0" role="button"><rect x="10" y="${ya(i) - 16}" width="${xa - 10}" height="32" rx="8"/>
      <text x="22" y="${ya(i) + 4.5}" font-size="12.5" font-weight="700" ${mono}>${a === "CONCEPT" ? "Vocabulaires" : a}</text></g>`).join("")}
    ${T.map((t, j) => `<g class="nd th ${t === thSel ? "choisi" : on.b.has(t) ? "on" : actif ? "terne" : ""}" data-k="${t}" tabindex="0" role="button"><rect x="${xb0}" y="${yb(j) - 18}" width="${xb1 - xb0}" height="36" rx="10"/>
      <text x="${xb0 + 14}" y="${yb(j) + 5}" font-size="14" font-weight="700" ${police}>${TH[t][0]}</text>
      <text x="${xb1 - 14}" y="${yb(j) + 5}" text-anchor="end" font-size="13" ${police}>${fr.format(n[t] ?? 0)}</text></g>`).join("")}
    ${I.map((c, k) => `<g class="nd ind ${on.c.has(c) ? "on" : actif ? "terne" : ""}" data-k="${c}" style="--lc:var(--${TH_IND[c][1]})" tabindex="0" role="button"><rect x="${xc}" y="${yc(k) - 20}" width="${W - xc - 10}" height="40" rx="12"/>
      <text x="${xc + 16}" y="${yc(k) + 5}" font-size="14.5" font-weight="700" ${police}>${TH_IND[c][0]}</text></g>`).join("")}</svg>`;
  $("#flux-couche").querySelectorAll(".nd").forEach(g => { const choisir = () => { thSel = thSel === g.dataset.k ? null : g.dataset.k; coucheFlux(); };
    g.onclick = choisir; g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choisir(); } }; });
  const d = $("#detail-couche");
  if (s) d.innerHTML = `<span class="surtitre">Table de la couche diabète</span><h3>${s[0]} <code>theme.${thSel}</code> <span class="petit">${fr.format(n[thSel] ?? 0)} lignes</span></h3><p>${s[1]}</p>
    <div class="dc-g"><div><b>Calculée à partir de</b><div class="puces">${[...s[2].map(a => `<span class="puce neutre code">${a === "CONCEPT" ? "vocabulaires" : a}</span>`), ...s[3].map(t => `<span class="puce th-p">${TH[t][0]}</span>`)].join("")}</div></div>
      <div><b>Sert aux indicateurs</b><div class="puces">${s[4].map(c => `<span class="puce f-${c === "diabete" ? "diabete" : c}">${TH_IND[c][0]}</span>`).join("")}</div></div></div>
    <div class="dc-mv"><div class="dc-m"><b>Comment elle est construite</b><ol>${(TH_METHODE[thSel] ?? []).map(x => `<li>${x}</li>`).join("")}</ol><p class="petit">Code&nbsp;: <code>${SQL_TH[thSel] ?? "sql/50_theme.sql"}</code>, table <code>theme.${thSel}</code>.</p></div>
      <div class="dc-v"><b>Comment on vérifie que rien n'est perdu</b><ul>${verifCouche(thSel).map(([t, ok]) => `<li class="${ok ? "ok" : "ko"}"><i>${ok ? "✓" : "!"}</i><span>${t}</span></li>`).join("")}</ul>${thSel === "ensemble" ? `<div class="dc-ens">${(D.ensembles ?? []).map(([e, k]) => `<span>${ENS_NOM[e] ?? e} <b>${k}</b></span>`).join("")}</div>` : ""}<p class="petit">Recomptés à chaque construction par <code>exporter.R</code>.</p></div></div>`;
  else d.innerHTML = `<p class="note">${thSel ? `${TH_IND[thSel]?.[0] ?? thSel}&nbsp;: les tables qui l'alimentent sont allumées.` : "Cliquez une table pour voir comment elle est construite."}</p>`;
}

const CATEGORIES = { "Conformité": "Tout est-il arrivé&nbsp;?", "Complétude": "Les codes ont-ils un concept standard&nbsp;?", "Plausibilité": "Les valeurs sont-elles crédibles&nbsp;?", "Alignements": "Nos alignements tiennent-ils&nbsp;?" };
const OHDSI5 = "Seuil de la règle par défaut du Data Quality Dashboard d'OHDSI&nbsp;: au plus 5&nbsp;% de lignes sans concept standard dans une table d'événements.";
const INFO_Q = {
  "Patients chargés / patients sources": ["Chaque patient de <code>patients</code> devient une ligne de PERSON&nbsp;: ni perte ni doublon.", "Seuil strict&nbsp;: un patient perdu serait une erreur d'ETL."],
  "Séjours chargés / admissions sources": ["Chaque hospitalisation (<code>hadm_id</code>) devient une VISIT_OCCURRENCE (9201 hospitalisation, 262 urgences puis hospitalisation)&nbsp;; les passages aux urgences sans hospitalisation sont en plus.", "Seuil strict."],
  "Séjours de réanimation chargés / icustays": ["Chaque séjour de réanimation (<code>stay_id</code>) devient un VISIT_DETAIL (32037), rattaché à son hospitalisation&nbsp;: 140 sur 140.", "Seuil strict."],
  "Mesures chargées / mesures sources (rattachement au séjour)": ["Toutes les mesures arrivent dans MEASUREMENT. Dans OMOP, le séjour d'une mesure est facultatif&nbsp;: une analyse sans numéro de séjour (26&nbsp;%) est rattachée au séjour où tombe son heure, sinon gardée sans séjour (analyses faites hors hospitalisation, en consultations externes).", "Seuil strict."],
  "Diagnostics sources sans ligne OMOP": ["Chaque code CIM se retrouve dans la table de son domaine (CONDITION_OCCURRENCE, OBSERVATION, PROCEDURE_OCCURRENCE ou MEASUREMENT)&nbsp;: le routage par domaine ne perd rien.", "Seuil strict."],
  "Prescriptions sources sans ligne OMOP": ["Chaque prescription donne au moins une ligne de DRUG_EXPOSURE (un produit à plusieurs principes actifs peut en donner plusieurs).", "Seuil strict."],
  "Lignes OMOP dont le patient est inconnu": ["Intégrité référentielle&nbsp;: toute ligne pointe vers un patient de PERSON.", "Seuil strict."],
  "Concepts utilisés absents du vocabulaire chargé": ["Tout <code>concept_id</code> employé existe dans CONCEPT&nbsp;; sinon, une jointure perdrait la ligne.", "Seuil strict."],
  "% diagnostics avec concept standard": [OHDSI5, "Pourquoi pas 100&nbsp;%&nbsp;: 54 lignes (23 codes) n'ont aucun «&nbsp;Maps to&nbsp;» dans Athena&nbsp;: le lieu de l'accident (Y92, «&nbsp;chambre d'hôpital&nbsp;», 41 lignes) et des métastases (CIM-9 197-198, CIM-10 C78). Aucun code de diabète n'est concerné."],
  "% lignes de biologie avec concept standard": [OHDSI5, "Pourquoi pas 100&nbsp;%&nbsp;: les 4,8&nbsp;% restants (5&nbsp;202 lignes, 56 items) ne sont pas des analyses&nbsp;: indices d'hémolyse, d'ictère et de lipémie (H, I, L&nbsp;: 3&nbsp;900 lignes), tubes mis en attente («&nbsp;Hold&nbsp;»), mention «&nbsp;intubé&nbsp;». Toutes les glycémies et HbA1c sont alignées."],
  "% mesures avec unité alignée sur UCUM": [OHDSI5, "Chaque unité saisie (mg/dL, %, mmol/L…) a son concept UCUM&nbsp;; les valeurs sans unité (texte, «&nbsp;N/A&nbsp;») ne comptent pas."],
  "% prescriptions avec concept standard": [OHDSI5 + " En alerte&nbsp;: nous l'assumons.", "Pourquoi pas 100&nbsp;%&nbsp;: 3&nbsp;169 lignes sur 18&nbsp;171 n'ont pas de concept. Ce sont des prescriptions sans code NDC dans la source (rinçages au sérum physiologique, poches, glucosé, eau stérile) et 99 ordonnances «&nbsp;Insulin&nbsp;» sans produit (l'échelle de correction prescrite sans nommer l'insuline)&nbsp;: les aligner inventerait une précision."],
  "% administrations avec concept standard": [OHDSI5, "Pourquoi pas 100&nbsp;%&nbsp;: 17 administrations «&nbsp;Insulin&nbsp;» sur 2&nbsp;550 n'ont ni code scanné ni ordonnance typée&nbsp;: elles restent au concept 0, sans hypothèse sur le produit."],
  "% visites (hospitalisations et urgences) avec au moins une glycémie": ["Pour information&nbsp;: c'est le dénominateur des indicateurs.", "31 visites sans glycémie, dont 20 passages aux urgences sans hospitalisation."],
  "Glycémies hors de 10 à 1 500 mg/dL": ["Bornes physiologiques larges&nbsp;: en dehors, une erreur d'unité ou de saisie.", "Seuil strict."],
  "HbA1c hors de 3 à 20 %": ["Bornes physiologiques larges.", "Seuil strict."],
  "IMC hors de 10 à 100 kg/m² (écartés au chargement)": ["Un IMC de 4&nbsp;649&nbsp;kg/m², erreur de saisie, est écarté au chargement et compté&nbsp;; la ligne source reste dans la zone d'alimentation.", "Seuil strict."],
  "Séjours dont la sortie précède l'entrée": ["Cohérence temporelle d'un séjour.", "Seuil strict."],
  "% administrations d'insuline typées (rapide, basale ou mélange)": ["Le produit de chaque «&nbsp;Insulin&nbsp;» de l'eMAR est lu dans le code scanné au lit (<code>emar_detail</code>), sinon dans l'ordonnance liée, puis classé rapide, basale ou mélange par la hiérarchie RxNorm.", "Pourquoi pas 100&nbsp;%&nbsp;: 17 administrations sur 2&nbsp;442 n'ont aucun produit identifiable (1&nbsp;%) et gardent le concept 0. La couche diabète en classe 10 comme insuline rapide d'après leur schéma (échelle de correction ou pompe, qui n'emploient que de l'insuline rapide)&nbsp;; les 7 autres (dose fixe) restent non typées."],
  "Glycémies en double (même patient, même minute, même valeur)": ["En réanimation, la glycémie du laboratoire est recopiée dans la feuille de surveillance&nbsp;: l'ETL écarte ces 1&nbsp;110 copies. Le contrôle vérifie qu'il n'en reste aucune.", "Seuil strict."],
  "Pressions artérielles dont la systolique ne dépasse pas la diastolique": ["La pression de consultation est saisie «&nbsp;120/80&nbsp;»&nbsp;: l'ETL la scinde en deux mesures (866 paires). Une systolique inférieure ou égale à la diastolique trahirait une inversion.", "Seuil strict."],
  "% IMC mesurés égaux à l'IMC recalculé (poids / taille², même jour) à 0,5 près": ["Vérifie les conversions de l'ETL&nbsp;: le poids (livres en kilogrammes) et la taille (pouces en centimètres) redonnent l'IMC saisi.", "Pourquoi pas 100&nbsp;%&nbsp;: 3 des 370 mesures du même jour diffèrent de plus de 0,5, sans doute un poids ou une taille repris d'une autre consultation."],
  "Termes alignés": ["Termes locaux alignés à la main sur un concept standard, ou repris de l'ETL officiel d'OHDSI pour MIMIC-IV.", "Pour information."],
  "Termes non alignés ou écartés": ["Écarts volontaires et documentés&nbsp;: hors thème (glucose des liquides de ponction), sans équivalent, ou sans produit («&nbsp;Insulin&nbsp;» de l'eMAR, typée ailleurs).", "Pour information."],
  "Services regroupés localement (médecine, chirurgie)": ["Aucun vocabulaire standard ne décrit les services d'un hôpital&nbsp;: regroupement local, en médecine et en chirurgie. Pour comparer deux bases, il faudrait rattacher les services à une spécialité (Medicare Specialty, NUCC).", "Pour information."],
  "Termes vérifiés dans Athena": ["Chaque concept cible a été retrouvé dans la version d'Athena téléchargée.", "Attendu&nbsp;: autant que de termes alignés."],
  "Termes dont le nom Athena diffère du nom attendu": ["Protège d'une erreur de saisie du <code>concept_id</code>&nbsp;: le nom écrit dans nos fichiers doit être celui d'Athena.", "Seuil strict."],
  "Termes alignés sur un concept non standard": ["Une requête OMOP ne lit que les concepts standard&nbsp;: un alignement vers un concept non standard serait invisible.", "Seuil strict."] };
const DQD = { v: "2.9.1", total: 2384, sansObjet: 1123, nonLances: 56, appl: 1205, ok: 1193, lignes: [["Complétude des ères (3 contrôles)", "DRUG_ERA, CONDITION_ERA", "100 % des patients", "Tables dérivées, non construites : hors du périmètre du projet"], ["Concept standard (5 %)", "DRUG_EXPOSURE.drug_concept_id", "13,0 %", "NDC absent : rinçages, poches, seringues, « Insulin » sans produit ; déjà en alerte dans nos contrôles"], ["Concept standard (5 %)", "MEASUREMENT.unit_concept_id", "14,6 %", "Surtout des résultats sans valeur numérique ou sans unité dans la source"], ["Concept source (10 %)", "DRUG_EXPOSURE.drug_source_concept_id", "25,1 %", "Ordonnances sans NDC et administrations de l’eMAR"], ["Concept source (10 %)", "MEASUREMENT.measurement_source_concept_id", "100 %", "Codes locaux de MIMIC (itemid), sans concept dans les vocabulaires OMOP"], ["Concept source (10 %)", "PROCEDURE_OCCURRENCE.procedure_source_concept_id", "92,3 %", "Idem pour les actes de réanimation (nutrition)"], ["Valeurs sources non alignées (10 %)", "measurement_source_value", "10,8 % des valeurs distinctes", "Libellés rares de biologie laissés au concept 0"], ["Valeur basse plausible", "DRUG_EXPOSURE.quantity", "2,4 % (475 lignes)", "Doses nulles : 415 ordonnances et 47 administrations d’insuline à 0 unité ; sans effet sur l’indicateur d’hyperglycémie (43 séjours dans les deux cas)"], ["Unité plausible", "MCHC", "43,7 %", "Unité « % » de MIMIC, numériquement égale aux g/dL attendus"], ["Unité plausible", "Cellules épithéliales urinaires", "100 %", "Unité « cellules par champ » absente de la liste du DQD"]] };
function dqdCarte() {
  return `<div class="carte dqd"><span class="surtitre">Contre-épreuve · le Data Quality Dashboard d'OHDSI (version ${DQD.v}), lancé sur l'entrepôt</span>
    <h3>${fr.format(DQD.ok)} de ses ${fr.format(DQD.appl)} contrôles applicables passent (${(Math.round(1000 * DQD.ok / DQD.appl) / 10).toLocaleString("fr-FR", { minimumFractionDigits: 1 })}&nbsp;%)</h3>
    <p class="note">Sur ${fr.format(DQD.total)} contrôles, ${fr.format(DQD.sansObjet)} sont sans objet (tables vides) et ${DQD.nonLances} n'ont pu tourner (contrôles de dates, qui demandent l'extension ICU de DuckDB). Les ${DQD.appl - DQD.ok} échecs, expliqués&nbsp;:</p>
    <div class="tableau"><table class="dqd-t"><thead><tr><th>Contrôle (seuil)</th><th>Table et champ</th><th>En échec</th><th>Explication</th></tr></thead><tbody>${DQD.lignes.map(l => `<tr>${l.map((x, i) => `<td${i ? "" : ' class="b"'}>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
}

function qualite() {
  const Q = D.qualite, n = s => Q.filter(x => x[4] === s).length;
  const icone = st => st === "OK" ? '<i class="q-ok">✓</i>' : st === "ALERTE" ? '<i class="q-alerte">!</i>' : '<i class="q-info">i</i>';
  const ligne = ([, nom, v, att, st]) => { const info = INFO_Q[nom];
    const tete = `${icone(st)}<span>${echapper(nom)}</span><b>${v == null ? "—" : fr.format(v)}</b>`;
    return info ? `<details class="q2-d${st === "ALERTE" ? " alerte" : ""}"><summary class="q2-l">${tete}<em class="q2-aide" aria-label="Explication">?</em></summary>
      <div class="q2-expl"><p>${att === "information" ? "" : `<b>Attendu&nbsp;: ${echapper(att)}.</b> `}${info[0]}</p><p>${info[1]}</p></div></details>`
      : `<div class="q2-l ${st === "ALERTE" ? "alerte" : ""}" title="Attendu : ${echapper(att)}">${tete}</div>`; };
  $("#n-controles").textContent = Q.length;
  $("#qualite").innerHTML = `<div class="q2-bilan"><span><b>${n("OK")}</b> conformes</span><span class="${n("ALERTE") ? "alerte" : ""}"><b>${n("ALERTE")}</b> alerte</span><span><b>${n("information")}</b> pour information</span></div>
    <div class="q2-g">${Object.entries(CATEGORIES).map(([cat, question]) => `<div class="q2-cat"><div class="q2-tete"><b>${cat}</b><span>${question}</span></div>${Q.filter(x => x[0] === cat).map(ligne).join("")}</div>`).join("")}</div>
    <p class="petit q2-note">Un «&nbsp;?&nbsp;» ouvre l'explication&nbsp;: la valeur attendue, d'où vient le seuil, et pourquoi on n'atteint pas 100&nbsp;% le cas échéant. Ces contrôles vérifient la forme (la «&nbsp;vérification&nbsp;» de Kahn)&nbsp;: un concept existe, est standard, porte le bon nom. Ils ne prouvent pas qu'un alignement est juste&nbsp;: la justesse se vérifie par la relecture, par les valeurs de chaque concept, et par le même indicateur calculé sur les codes de MIMIC et sur l'entrepôt (encadré de chaque famille d'indicateurs).</p>` + dqdCarte();
}


const MINI = {
  barres: '<svg viewBox="0 0 120 60"><path d="M6 55H114" stroke="currentColor" stroke-opacity=".3" stroke-width="1.5"/><g fill="currentColor"><rect x="12" y="27" width="14" height="28" rx="3" opacity=".35"/><rect x="34" y="11" width="14" height="44" rx="3"/><rect x="56" y="33" width="14" height="22" rx="3" opacity=".35"/><rect x="78" y="20" width="14" height="35" rx="3" opacity=".6"/><rect x="100" y="39" width="14" height="16" rx="3" opacity=".35"/></g></svg>',
  services: '<svg viewBox="0 0 120 60"><g fill="currentColor"><rect x="6" y="7" width="74" height="9" rx="4.5" opacity=".55"/><rect x="6" y="25" width="104" height="9" rx="4.5"/><rect x="6" y="43" width="46" height="9" rx="4.5" opacity=".35"/></g></svg>',
  entonnoir: '<svg viewBox="0 0 120 60"><g fill="currentColor"><rect x="6" y="6" width="108" height="12" rx="6" opacity=".3"/><rect x="24" y="24" width="72" height="12" rx="6" opacity=".6"/><rect x="44" y="42" width="32" height="12" rx="6"/></g></svg>',
  chaine: '<svg viewBox="0 0 120 60"><path d="M28 30H50M70 30H92" stroke="currentColor" stroke-width="2.6" stroke-dasharray=".1 6" stroke-linecap="round" fill="none" opacity=".7"/><g fill="currentColor"><rect x="6" y="19" width="22" height="22" rx="6" opacity=".45"/><rect x="49" y="16" width="22" height="28" rx="6"/><rect x="92" y="19" width="22" height="22" rx="6" opacity=".45"/></g></svg>' };
function architecture() {
  const ko = Math.round(JSON.stringify(D).length / 1000);
  const ETP = [["base", "L'entrepôt", "entrepot.duckdb", ["OMOP CDM 5.4", "couche diabète", `${D.qualite.length} contrôles`]],
    ["code", "Les requêtes", "exporter.R", ["13 indicateurs", "les chiffres du rapport"]],
    ["doc", "Un fichier de données", `donnees.js · ${ko} ko`, ["agrégé", "pseudonymisé"]],
    ["moniteur", "Le site", "index.html", ["dans le navigateur", "sans serveur"]]];
  $("#archi").innerHTML = `<div class="s6-ch">${ETP.map(([ic, t, f, L], i) => `${i ? '<div class="s6-fl" aria-hidden="true"><i></i></div>' : ""}<div class="s6-e" style="--i:${i}"><span class="s6-n">${i + 1}</span>
      <span class="s6-i">${icoSrc(ic)}</span><b>${t}</b><code>${f}</code><span class="s6-p">${L.map(x => `<span>${x}</span>`).join("")}</span></div>`).join("")}</div>`;
  const PG = [["#indicateurs", icoSrc("barres"), "Indicateurs de suivi", "13 indicateurs, par service et par patient", "var(--orange)", "barres"],
    ["#services", icoSrc("etages"), "Glycémies par service", "où se concentrent les hyperglycémies", "var(--ambre)", "services"],
    ["#explorer", ICONE.loupe, "L'explorateur", "une population, des critères, sans écrire de SQL", "var(--bleu)", "entonnoir"],
    ["#carte", icoSrc("base"), "L'entrepôt", "chaque étape, avec son code et ses contrôles", "var(--e2)", "chaine"]];
  $("#archi-pages").innerHTML = `<div class="s6-pages">${PG.map(([h, ic, t, d, k, m]) => `<a class="s6-pg" href="${h}" style="--k:${k}"><span class="s6-vue" aria-hidden="true">${MINI[m]}</span>
      <span class="s6-pg-t"><span class="s6-pg-i">${ic}</span><b>${t}</b></span><small>${d}</small><span class="s6-go">Ouvrir →</span></a>`).join("")}</div>`;
  const GA = [[ICONE.cadenas, "Aucun identifiant d'origine", "des pseudonymes, jamais l'identité"], [icoSrc("interdit"), "Petits effectifs masqués", `de 1 à ${SEUIL - 1}, affichés «&nbsp;&lt;&nbsp;${SEUIL}&nbsp;»`],
    [icoSrc("recu"), "Les chiffres du rapport", "les mêmes requêtes, à chaque construction"], [icoSrc("moniteur"), "Pour tous les écrans", "mobile, projection, couleurs pour daltoniens"]];
  $("#archi-gar").innerHTML = `<div class="s6-gar">${GA.map(([ic, t, d]) => `<div class="s6-g"><span class="s6-g-i">${ic}</span><b>${t}</b><small>${d}</small></div>`).join("")}</div>`;
}
const MO = [["preparer", "Préparer", "e5", ["00"], "rech", () => "crée les 39 tables d'OMOP, encore vides"],
  ["extraire", "Extraire", "e1", ["01"], "alim", () => "copie les 14 tables utiles de MIMIC, telles quelles"],
  ["aligner", "Aligner", "e2", ["02"], "alim", () => "charge nos alignements et la table d'OHDSI&nbsp;; chaque cible est retrouvée dans Athena"],
  ["transformer", "Transformer et charger", "e2", ["10", "11", "20", "21", "22", "23", "24", "25", "30"], "pont", () => "un pseudonyme pour chaque patient, un concept pour chaque code, chaque ligne dans sa table OMOP"],
  ["vocabulaire", "Vocabulaire", "e2", ["40"], "rech", () => `copie d'Athena les ${fr.format(D.meta.concepts)} concepts employés, et leurs ancêtres`],
  ["diabete", "Couche diabète", "e3", ["50", "51"], "rech", () => `calcule les ${D.couche.length - 1} tables des 13 indicateurs`],
  ["qualite", "Qualité", "e4", ["90"], "rech", () => `${D.qualite.length} contrôles, de la source à la couche diabète`]];
const MO_LEAD = {
  preparer: () => "Le script officiel d'OHDSI pour DuckDB crée les 39 tables d'OMOP CDM 5.4, vides&nbsp;: l'entrepôt a sa forme avant de recevoir la moindre donnée.",
  extraire: () => "Seule étape qui lit MIMIC&nbsp;: les 14 tables utiles et le dictionnaire des items sont copiés tels quels dans la zone d'alimentation, identifiante, jamais diffusée.",
  aligner: () => "À chaque lancement, nos alignements et la table d'OHDSI pour MIMIC-IV sont chargés, et chaque concept cible est retrouvé dans Athena. Il en sort une table de correspondance&nbsp;: code de MIMIC → concept standard.",
  transformer: () => "Les données passent de la zone d'alimentation à la zone de recherche&nbsp;: chaque patient reçoit un pseudonyme calculé avec la clé secrète, chaque code son concept standard, et chaque ligne rejoint sa table OMOP.",
  vocabulaire: () => `Jusqu'ici, Athena n'était que consultée, hors de l'entrepôt, pour traduire les codes. Cette étape en copie la petite partie utile&nbsp;: les ${fr.format(D.meta.concepts)} concepts que nos données emploient, avec leurs ancêtres et leurs liens. L'entrepôt devient autonome&nbsp;: une requête y cherche «&nbsp;le diabète et tous ses descendants&nbsp;» sans Athena.`,
  diabete: () => `Sur les tables d'OMOP et les concepts standard, deux fichiers calculent les ${D.couche.length - 1} tables de la couche diabète&nbsp;: l'un pour le séjour, l'autre pour le suivi au long cours.`,
  qualite: () => `En dernier, ${D.qualite.length} contrôles vérifient chaque couche de l'entrepôt, jusqu'à revenir à la source dans la zone d'alimentation.` };
const MO_ARBRE = { transformer: [["Les patients et leurs séjours", ["10", "11", "25", "30"]], ["Les diagnostics", ["20", "24"]], ["Les mesures et les traitements", ["21", "22", "23"]]],
  diabete: [[null, ["50"]], [null, ["51"]]] };
const MO_ZONE = { alim: "zone d'alimentation", rech: "zone de recherche", pont: "de l'alimentation à la recherche" };
const MO_IN = { extraire: ["doc", "MIMIC-IV", "fichiers .csv.gz"], aligner: ["liste", "Alignements", "les nôtres et ceux d'OHDSI"], transformer: ["cadenas", "Clé secrète", "des pseudonymes, hors du dépôt"] };
const groupeSql = x => x.startsWith("MIMIC") ? ["src", "MIMIC-IV, fichiers .csv.gz"] : x.startsWith("alignements/ohdsi") ? ["src", "la table d'OHDSI (.csv)"] : x.startsWith("alignements/") ? ["src", "nos alignements (.csv)"]
  : x.startsWith("alim.brut") ? ["alim", "zone d'alimentation · tables brutes"] : /^alim\.etl\.(alignement|ohdsi)/.test(x) ? ["alim", "zone d'alimentation · correspondances"] : x.startsWith("alim.etl") ? ["alim", "zone d'alimentation · tables de travail"]
  : x.startsWith("voc.") ? ["voc", "Athena · vocabulaires"] : x.startsWith("theme.") ? ["rech", "couche diabète"] : x.startsWith("qualite.") ? ["rech", "contrôles de qualité"] : ["rech", "tables d'OMOP"];
const nomTable = x => x.startsWith("MIMIC ") ? [x.slice(6).replace(/^(hosp|icu)\//, ""), "src"] : x.startsWith("alignements/ohdsi/") ? [`OHDSI · ${/unit/.test(x) ? "unités" : "biologie"}`, "src"]
  : x.startsWith("alignements/") ? ["nos alignements", "src"] : x.startsWith("alim.") ? [x.split(".").pop(), "alim"] : x.startsWith("voc.") ? [`${x.slice(4)} · Athena`, "voc"]
  : x.startsWith("omop.") ? [x.slice(5).toUpperCase(), "rech"] : [x.split(".").pop(), "rech"];
function moteur() {
  const carte = ([id, t, c, F, zone, d], i) => `<button type="button" class="mo-c c-${id}" data-p="${id}" style="--c:var(--${c});--i:${i}">
      <span class="mo-c-t"><em>${i + 1}</em><b>${t}</b></span><span class="mo-c-f">${F.map(n => `<code>${n}</code>`).join("")}</span>
      <span class="mo-c-d">${d()}</span>${id === "transformer" ? `<span class="mo-c-cas">«&nbsp;Maps to&nbsp;» <i>›</i> nos alignements <i>›</i> OHDSI <i>›</i> 0</span>` : ""}
      <span class="mo-c-z">${MO_ZONE[zone]}</span><span class="n-entrer">Entrer →</span></button>`;
  $("#moteur").innerHTML = `<div class="mo-acteurs">
      <div class="mo-a"><span class="mo-i">${icoSrc("moniteur")}</span><b>RStudio</b><small>on lance un seul script</small></div><i class="mo-f"><span>lance</span></i>
      <div class="mo-a"><span class="mo-i">${icoSrc("code")}</span><b><code>construire.R</code></b><small>les ${D.code.length} fichiers SQL, dans l'ordre</small></div><i class="mo-f"><span>un par un</span></i>
      <div class="mo-a mo-duck"><span class="mo-i">${icoSrc("base")}</span><b>DuckDB</b><small>exécute chaque fichier, écrit deux bases</small></div></div>
    <p class="mo-guide"><b>Comment la lire&nbsp;?</b> Les 7 étapes s'exécutent dans l'ordre, de 1 à 7&nbsp;: en haut, la zone d'alimentation, identifiante&nbsp;; en bas, la zone de recherche, pseudonymisée. Cliquez sur une étape pour l'ouvrir.</p>
    <div class="mo-plan">
      <span class="mo-l-in">Ce qui entre</span>
      ${Object.entries(MO_IN).map(([id, [ic, t, d]]) => `<div class="mo-in i-${id}"><span class="mo-in-i">${ic === "cadenas" ? ICONE.cadenas : icoSrc(ic)}</span><span><b>${t}</b><small>${d}</small></span></div>`).join("")}
      <div class="mo-lane ml-alim"><span class="mo-l-t">${ICONE.cadenas}<b>Zone d'alimentation</b><code>alimentation.duckdb</code><small>identifiante, jamais diffusée</small></span></div>
      <div class="mo-lane ml-rech"><span class="mo-l-t">${ICONE.loupe}<b>Zone de recherche</b><code>entrepot.duckdb</code><small>pseudonymisée, la seule qu'on interroge</small></span></div>
      <div class="mo-relit"><span>relit la source</span></div>
      ${MO.map(carte).join("")}
      <svg class="mo-fils" aria-hidden="true"><defs><marker id="mo-pointe" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="3.4" markerHeight="3.4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#5b6472"/></marker></defs></svg>
    </div>
    <div class="mo-pied"><span>Une commande reconstruit tout l'entrepôt, à l'identique, en une demi-minute.</span><button type="button" class="mo-repro" id="mo-repro">Reproduire l'entrepôt chez moi →</button></div>`;
  $("#moteur").querySelectorAll(".mo-c").forEach(b => b.onclick = () => entrerPhase(b.dataset.p, b));
  $("#mo-repro").onclick = e => ouvrirReproduire(e.currentTarget);
}
let moObs = null;
function filsMoteur() {
  const plan = $("#moteur .mo-plan"), svg = plan?.querySelector(".mo-fils");
  if (!svg || !plan.offsetWidth || getComputedStyle(svg).display === "none") return;
  if (!moObs) { moObs = new ResizeObserver(() => requestAnimationFrame(filsMoteur)); }
  moObs.disconnect(); moObs.observe(plan);
  const R = el => ({ l: el.offsetLeft, r: el.offsetLeft + el.offsetWidth, t: el.offsetTop, b: el.offsetTop + el.offsetHeight, m: el.offsetTop + el.offsetHeight / 2 }), C = id => R(plan.querySelector(`.c-${id}`));
  const chemins = MO.slice(1).map(([id], k) => {
    const a = C(MO[k][0]), b = C(id), y1 = MO[k][0] === "transformer" ? b.m : a.m, y2 = id === "transformer" ? y1 : b.m, x1 = a.r + 4, x2 = b.l - 5;
    return Math.abs(y1 - y2) < 2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${(x1 + x2) / 2}V${y2}H${x2}`; });
  const q = C("qualite"), z = R(plan.querySelector(".mo-relit")), W = plan.offsetWidth, H = plan.offsetHeight;
  const lab = plan.querySelector(".ml-rech .mo-l-t"); if (lab) { lab.style.left = `${C("extraire").l + 4}px`; lab.style.maxWidth = `${C("transformer").l - C("extraire").l - 20}px`; }
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("width", W); svg.setAttribute("height", H);
  svg.innerHTML = svg.querySelector("defs").outerHTML + chemins.map(d => `<path class="mo-fil" d="${d}" marker-end="url(#mo-pointe)"/>`).join("")
    + `<path class="mo-fil tirets" d="M${(q.l + q.r) / 2} ${q.t - 3}V${z.b + 2}"/>`;
}
function entrerPhase(id, el) {
  const m = $("#moteur"), r = el.getBoundingClientRect(), s = m.getBoundingClientRect();
  m.style.transformOrigin = `${r.left + r.width / 2 - s.left}px ${r.top + r.height / 2 - s.top}px`;
  m.classList.remove("retour"); m.classList.add("zoom");
  setTimeout(() => { location.hash = `#carte/moteur/${id}`; }, 380);
}
function moteurPhase(id) {
  const k = MO.findIndex(p => p[0] === id), [, t, c, F, zone] = MO[k], box = $("#mo-phase");
  const T = Object.fromEntries(F.map(n => { const [f, x] = D.code.find(([y]) => y.startsWith(n)); return [n, { f, x, ...tablesSql(x) }]; }));
  const ecrit = new Set(F.flatMap(n => T[n].ecrit)), lit = [...new Set(F.flatMap(n => [...T[n].src, ...T[n].lit]))].filter(x => !ecrit.has(x));
  const resume = L => [...new Map(L.map(x => { const [z, lib] = groupeSql(x); return [lib, z]; })).entries()].map(([lib, z]) =>
    `<span class="mp-ch z-${z}">${lib}<small>${L.filter(x => groupeSql(x)[1] === lib).length}</small></span>`).join("");
  const puces = L => (L.length > 8 ? L.slice(0, 7) : L).map(x => { const [nom, z] = nomTable(x); return `<span class="mp-t z-${z}" title="${x}">${nom}</span>`; }).join("")
    + (L.length > 8 ? `<span class="mp-t plus">+${L.length - 7}</span>` : "");
  const feuille = n => { const { f, x, src, lit: l, ecrit: e } = T[n], [, titre, role] = ROLE_SQL[n], [nom, cible] = titre.split(" → "), L = [...src, ...l];
    return `<article class="mp-f"><div class="mp-f-t"><code>${n}</code><b>${nom}</b>${cible ? `<span class="mp-cible">→ ${cible}</span>` : ""}</div><p>${role()}</p>
      <div class="mp-io"><div><em>lit</em>${L.length ? puces(L) : `<span class="mp-t">le script d'OHDSI</span>`}</div><i aria-hidden="true">→</i><div><em>écrit</em>${puces(e)}</div></div>
      <details class="mp-sql"><summary>Voir le code SQL <small><code>sql/${f}</code> · ${x.split("\n").length} lignes</small></summary>${fenetreSql(`sql/${f}`, x)}</details></article>`; };
  const B = MO_ARBRE[id] ?? [[null, F]];
  const voisin = j => MO[j] ? `<a class="mp-v${j < k ? " av" : ""}" href="#carte/moteur/${MO[j][0]}" style="--c:var(--${MO[j][2]})"><small>${j < k ? "← étape précédente" : "étape suivante →"}</small><b>${j + 1} · ${MO[j][1]}</b></a>` : "<span></span>";
  box.style.setProperty("--c", `var(--${c})`);
  box.innerHTML = `<div class="mp-tete"><span class="mp-n">${k + 1}</span><div class="mp-tete-c"><span class="surtitre">Le moteur · étape ${k + 1} sur ${MO.length} · ${MO_ZONE[zone]}</span>
      <h3>${t} <span class="mp-fs">${F.map(n => `<code>${n}</code>`).join("")}</span></h3><p>${MO_LEAD[id]()}</p>
      ${id === "transformer" ? `<div class="mo-cas mp-cas"><span class="c1">«&nbsp;Maps to&nbsp;» d'Athena<small>CIM-9, CIM-10, NDC</small></span><em>sinon</em><span class="c2">nos alignements</span><em>sinon</em><span class="c3">la table d'OHDSI</span><em>sinon</em><span class="c0">concept 0<small>le code reste dans la ligne</small></span></div>` : ""}
      <div class="mp-flux"><div class="mp-b"><em>lit</em>${resume(lit) || `<span class="mp-ch">le script officiel d'OHDSI</span>`}</div><i class="mp-fl" aria-hidden="true"></i>
        <span class="mp-duck"><span class="mp-duck-i">${icoSrc("base")}</span>DuckDB</span><i class="mp-fl" aria-hidden="true"></i>
        <div class="mp-b"><em>écrit</em>${resume([...ecrit].filter(x => !x.startsWith("alim.etl") || zone !== "pont"))}</div>
        <span class="mp-leg"><i class="z-alim"></i>zone d'alimentation<i></i>zone de recherche</span></div></div></div>
    <div class="mp-arbre${B.length > 1 ? "" : " seul"}"><div class="mp-branches">${B.map(([g, L]) => `<div class="mp-branche">${g ? `<span class="mp-g">${g}</span><div class="mp-g-l">${L.map(feuille).join("")}</div>` : L.map(feuille).join("")}</div>`).join("")}</div></div>
    <nav class="mp-nav">${voisin(k - 1)}<a class="mp-carte" href="#carte/moteur">Toute la carte du moteur</a>${voisin(k + 1)}</nav>`;
}
function ouvrirReproduire(el) {
  const R = "https://github.com/baptistemazas-nutrition/eds-mimic-omop", cmd = 'Sys.setenv(MIMIC = "…/mimic-iv-clinical-database-demo-2.2", ATHENA = "…/vocabulaires-athena")\nsource("construire.R")';
  ouvrirTs(`<header class="ts-tete c-e2"><span class="surtitre">Le moteur</span><h2 id="ts-titre"><span class="src-i">${icoSrc("base")}</span>Reproduire l'entrepôt chez moi</h2>
      <p>Quatre étapes, une commande. Au premier lancement, R installe les paquets qui manquent.</p></header>
    <ol class="rp">
      <li><b>Le code</b><span>le dépôt public, sans aucune donnée</span><a class="rp-b" href="${R}/archive/refs/heads/main.zip">Télécharger le dépôt (zip)</a></li>
      <li><b>Les données</b><span>MIMIC-IV Clinical Database Demo 2.2, en accès libre (licence ODbL)</span><a class="rp-b" href="https://physionet.org/content/mimic-iv-demo/2.2/" target="_blank" rel="noopener">PhysioNet →</a></li>
      <li><b>Les vocabulaires</b><span>compte gratuit&nbsp;; cocher SNOMED, LOINC, RxNorm, NDC, ICD9CM, ICD10CM, UCUM et ATC</span><a class="rp-b" href="https://athena.ohdsi.org/" target="_blank" rel="noopener">Athena →</a></li>
      <li><b>Lancer</b><span>ouvrir <code>eds-mimic-omop.Rproj</code> dans RStudio, indiquer les deux dossiers, puis&nbsp;:</span><pre class="rp-c"><code>${echapper(cmd)}</code></pre><button type="button" class="rp-b" id="rp-copie">Copier la commande</button></li></ol>
    <p class="rp-res">En une demi-minute&nbsp;: <code>sorties/entrepot.duckdb</code>, sa fiche d'identité et les ${D.qualite.length} contrôles qualité. La clé de pseudonymisation est créée sur place, hors du dépôt.</p>`, el);
  $("#rp-copie").onclick = e => navigator.clipboard?.writeText(cmd).then(() => { e.target.textContent = "Commande copiée ✓"; }, () => {});
}

function services() {
  const SECT = { "médecine": C.bleu, chirurgie: C.orange, urgences: C.clair };
  const lib = c => c ? `${D.meta.services[c]?.[0] ?? c} (${c})` : "Urgences, avant tout service";
  const L = D.services.map(([code, n, sg, med, n180, n250, n54, nrea, sej]) => ({ code, lib: lib(code), secteur: code ? D.meta.services[code]?.[1] ?? "autre" : "urgences",
    n, sg, med: med == null ? null : med / 100, n180, n250, n54, nrea, sej, p: n ? n180 / n : 0 }));
  legende($("#legende-services"), [["Médecine", SECT["médecine"]], ["Chirurgie", SECT.chirurgie], ["Urgences, avant tout service", SECT.urgences], ["Tous services confondus", C.encre]]);
  const vis = L.filter(l => l.n && !(petit(l.sg) || petit(l.n180))), caches = L.filter(l => l.n && !vis.includes(l));
  const Y = { field: "lib", type: "nominal", sort: { field: "p", op: "max", order: "descending" }, title: null, axis: { labelFontSize: 12.5, labelColor: C.encre, domain: false, ticks: false, labelLimit: 240 } };
  dessiner("#fig-services", { width: largeur("#fig-services", 300), height: { step: 26 }, padding: { left: 36, right: 8, top: 4, bottom: 4 }, data: { values: vis.map(l => ({ ...l, etiq: `${Math.round(100 * l.p)} % · ${fr.format(l.n)}` })) },
    layer: [{ data: { values: [{ x: L.reduce((a, l) => a + l.n180, 0) / L.reduce((a, l) => a + l.n, 0) }] }, mark: { type: "rule", strokeDash: [4, 3], color: C.encre }, encoding: { x: { field: "x", type: "quantitative" } } },
      { mark: { type: "bar", cornerRadiusEnd: 4, height: { band: 0.68 } }, encoding: { y: Y, x: { field: "p", type: "quantitative", title: "Part des glycémies ≥ 2 g/L", scale: { domain: [0, 0.5] }, axis: { format: ".0%", grid: true, tickCount: 5 } },
        color: { field: "secteur", type: "nominal", scale: { domain: Object.keys(SECT), range: Object.values(SECT) } },
        tooltip: [{ field: "lib", title: "Service" }, { field: "n", title: "Glycémies", format: "," }, { field: "sg", title: "Séjours avec glycémie" }, { field: "med", title: "Médiane (g/L)", format: ",.2f" },
                  { field: "p", title: "≥ 2 g/L", format: ".0%" }, { field: "n250", title: "glycémies ≥ 2,5 g/L", format: "," }, { field: "nrea", title: "dont en réanimation", format: "," }] } },
      { mark: { type: "text", align: "left", dx: 6, fontSize: 12, color: C.gris }, encoding: { y: Y, x: { field: "p", type: "quantitative" }, text: { field: "etiq" } } }
] });
  if (caches.length) $("#fig-services").insertAdjacentHTML("beforeend", `<p class="petit">Masqués (moins de ${SEUIL} séjours ou de ${SEUIL} glycémies ≥ 2 g/L)&nbsp;: ${caches.map(l => l.code).join(", ")}. Trait pointillé&nbsp;: tous services confondus.</p>`);
  $("#table-services").innerHTML = `<thead><tr><th>Service</th><th>Secteur</th><th class="num">Séjours passés</th><th class="num">Glycémies</th><th class="num">dont réanimation</th><th class="num">Médiane (g/L)</th><th class="num">≥ 2 g/L</th><th class="num">≥ 2,5 g/L</th><th class="num">&lt; 0,54 g/L</th></tr></thead><tbody>` +
    L.map(l => `<tr><td>${l.lib}</td><td><span class="puce neutre">${l.secteur}</span></td><td class="num">${l.code ? eff(l.sej) : "—"}</td><td class="num">${eff(l.n)}</td><td class="num">${eff(l.nrea)}</td>
      <td class="num">${l.n && !petit(l.sg) ? gl(l.med) : "—"}</td><td class="num">${l.n ? (petit(l.n180) ? `< ${SEUIL}` : `${eff(l.n180)} (${pct(l.n180, l.n)})`) : "—"}</td><td class="num">${l.n ? (petit(l.n250) ? `< ${SEUIL}` : `${eff(l.n250)} (${pct(l.n250, l.n)})`) : "—"}</td>
      <td class="num">${l.n ? (petit(l.n54) ? `< ${SEUIL}` : `${eff(l.n54)} (${pct(l.n54, l.n)})`) : "—"}</td></tr>`).join("") + "</tbody>";
  const sect = ["médecine", "chirurgie"].map(f => { const g = S.filter(s => s.famille === f), pers = g.filter(s => s.sup250);
    return [f, g.length, g.filter(s => s.glycemies).length, g.filter(s => s.sup200).length, pers.length, pers.filter(s => s.insuline_6h).length,
            g.filter(s => popDepistage(s) && critereDepistage(s) && !s.insuline && !s.ado).length, g.filter(s => s.severes).length, g.filter(s => s.rea).length]; });
  const ligne = (lib, i, ref) => `<tr><td>${lib}</td>${sect.map(x => `<td class="num">${ref == null ? eff(x[i]) : petit(x[i]) ? `< ${SEUIL}` : `${eff(x[i])} <span class="petit">(${pct(x[i], x[ref])})</span>`}</td>`).join("")}</tr>`;
  $("#table-secteurs").innerHTML = `<thead><tr><th></th><th class="num">Médecine</th><th class="num">Chirurgie</th></tr></thead><tbody>` +
    ligne("Séjours", 1) + ligne("avec passage en réanimation", 8, 1) + ligne("avec au moins une glycémie", 2, 1) + ligne("avec une glycémie ≥ 2 g/L", 3, 2) +
    ligne("avec une glycémie ≥ 2,5 g/L", 4, 2) + ligne("insuline rapide dans les 6 h", 5, 4) + ligne("sans diabète documenté, critère de diabète sans traitement", 6, 1) + ligne("avec hypoglycémie de niveau 2", 7, 2) + "</tbody>";
}

function apropos() {
  $("#meta").innerHTML = `MIMIC-IV Clinical Database Demo 2.2 (PhysioNet, licence ODbL) : 100 patients du Beth Israel Deaconess Medical Center (Boston), désidentifiés, dates décalées.
    Entrepôt OMOP CDM 5.4 construit le ${new Date(D.meta.construit).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}, vocabulaires Athena ${D.meta.vocabulaire}.
    Les très petits effectifs (${MASQUE}) sont masqués dans les tableaux agrégés.`;
}

const ROLE_SQL = {
  "00": ["Préparer", "Créer les tables d'OMOP, vides", () => "Les 39 tables d'OMOP CDM 5.4, avec le script officiel d'OHDSI pour DuckDB."],
  "01": ["Extraire", "Copier les 14 tables utiles de MIMIC", () => "Dans la zone d'alimentation, telles quelles, sans l'origine ethnique&nbsp;; de l'eMAR détaillé, seules les lignes de l'insuline."],
  "02": ["Aligner", "Charger nos alignements", () => "Nos fichiers <code>alignements/*.csv</code> et la table d'OHDSI pour la biologie et les unités&nbsp;; chaque cible est retrouvée dans Athena."],
  "10": ["Transformer et charger", "Patients → PERSON", () => "Un patient = une ligne, avec un pseudonyme calculé par HMAC-SHA256&nbsp;; «&nbsp;F&nbsp;» et «&nbsp;M&nbsp;» deviennent les concepts 8532 et 8507."],
  "11": ["Transformer et charger", "Séjours → VISIT_OCCURRENCE, VISIT_DETAIL, DEATH", () => "Une hospitalisation ou un passage aux urgences = une visite&nbsp;; la réanimation et chaque service = une étape de la visite&nbsp;; les décès."],
  "20": ["Transformer et charger", "Diagnostics → CONDITION_OCCURRENCE", () => "Chaque code CIM-9 ou CIM-10 est traduit vers SNOMED par «&nbsp;Maps to&nbsp;»&nbsp;; le domaine du concept obtenu choisit la table."],
  "21": ["Transformer et charger", "Mesures → MEASUREMENT", () => "Biologie, glycémies de réanimation sans les copies du laboratoire, poids et taille convertis, IMC, tension coupée en deux."],
  "22": ["Transformer et charger", "Médicaments → DRUG_EXPOSURE", () => "Prescriptions (NDC → RxNorm) et doses réellement données (eMAR, perfusions)&nbsp;; le produit d'insuline est lu au lit ou dans l'ordonnance."],
  "23": ["Transformer et charger", "Nutrition → PROCEDURE_OCCURRENCE", () => "Les périodes de nutrition entérale et parentérale de réanimation."],
  "24": ["Transformer et charger", "Autres codes CIM → leur table", () => "Un code CIM dont le concept est un acte ou une mesure va dans PROCEDURE_OCCURRENCE ou MEASUREMENT."],
  "25": ["Transformer et charger", "Langue → OBSERVATION", () => "La langue de l'admission (anglais ou non), seul repère d'une barrière de langue."],
  "30": ["Transformer et charger", "Périodes → OBSERVATION_PERIOD", () => "Pour chaque patient, de la première à la dernière date observée."],
  "40": ["Vocabulaire", "Copier le vocabulaire utile", () => `Les ${fr.format(D.meta.concepts)} concepts employés, avec leurs ancêtres et leurs liens, copiés depuis Athena&nbsp;; nos alignements rejoignent SOURCE_TO_CONCEPT_MAP.`],
  "50": ["Couche diabète", "Glycémies et traitements", () => "Glycémies, doses données, hypoglycémies, hyperglycémies majeures, par séjour, sur les concepts standard."],
  "51": ["Couche diabète", "Diabète au long cours", () => "Terrain, type, complications, HbA1c, DFG, LDL et traitements de chaque patient."],
  "90": ["Qualité", "Contrôler l'entrepôt", () => `Les ${D.qualite.length} contrôles de qualité, recalculés à chaque construction.`] };
const PHASE_SQL = { "Préparer": "e5", "Extraire": "e1", "Aligner": "e2", "Transformer et charger": "e2", "Vocabulaire": "e2", "Couche diabète": "e3", "Qualité": "e4" };
const ZONES = { alim: "zone d'alimentation", rech: "zone de recherche", voc: "vocabulaires d'Athena", src: "fichiers sources" };
const zoneDe = t => t.startsWith("alim.") ? "alim" : t.startsWith("voc.") ? "voc" : "rech";
const tablesSql = t => {
  const u = a => [...new Set(a)], ecrit = u([...t.matchAll(/(?:CREATE (?:TEMP )?(?:TABLE|VIEW)|INSERT INTO) ([a-z_]+\.[a-z_]+(?:\.[a-z_]+)?)/gi)].map(m => m[1]));
  return { ecrit, lit: u([...t.matchAll(/(?:FROM|JOIN) ([a-z_]+\.[a-z_]+(?:\.[a-z_]+)?)\b/gi)].map(m => m[1])).filter(x => !ecrit.includes(x)),
    src: u([...t.matchAll(/'\{(source|alignements)\}\/([^']+)'/g)].map(m => m[1] === "source" ? `MIMIC ${m[2].replace(/\.csv\.gz$/, "")}` : `alignements/${m[2]}`)) };
};
const coloreSql = t => echapper(t).replace(/('(?:[^']|'')*')|\b(WITH|SELECT|FROM|WHERE|LEFT JOIN|JOIN|ON|USING|GROUP BY|ORDER BY|UNION ALL|INSERT INTO|CREATE TABLE|CREATE TEMP TABLE|CREATE SCHEMA|CREATE VIEW|AS|CASE|WHEN|THEN|ELSE|END|AND|OR|NOT|IN|IS|NULL|DISTINCT|BY NAME|FILTER|EXISTS|BETWEEN)\b/g,
  (m, s, k) => s ? `<i>${s}</i>` : `<b>${k}</b>`);
const GH = "https://github.com/baptistemazas-nutrition/eds-mimic-omop/blob/main/";

function etape2() {
  $("#omop-fhir").innerHTML = `<div class="of-c of-omop"><div class="of-t"><b>OMOP CDM 5.4</b><span>plutôt que FHIR, pour trois raisons</span></div><ol>
      <li><b>Piloter le diabète à l'échelle de l'hôpital.</b><span>FHIR le ferait à l'échelle de l'individu.</span></li>
      <li><b>La standardisation optimise nos données.</b></li>
      <li><b>Un standard ouvert et international&nbsp;: nos requêtes se relanceraient dans un autre hôpital.</b></li></ol></div>`;
}

let wrTable = "diagnoses_icd", wrEtape = 0, wrAuto = true, wrVu = false, wrMinuteur = null, wrObs = null;
const TYPE_FR = { INT: "entier", VARCHAR: "texte", REAL: "décimal", EMPTY: "vide" };
const CLE_LIB = { subject_id: "identifiant du patient", hadm_id: "identifiant du séjour", stay_id: "identifiant du séjour en réanimation", emar_id: "identifiant de l'administration",
  pharmacy_id: "identifiant de la pharmacie", poe_id: "identifiant de l'ordonnance", specimen_id: "identifiant du prélèvement", labevent_id: "identifiant de l'analyse",
  transfer_id: "identifiant du mouvement", orderid: "identifiant de la perfusion", linkorderid: "identifiant de la perfusion", caregiver_id: "identifiant du soignant" };
const cleLib = c => CLE_LIB[c] ?? (/provider_id$/.test(c) ? "identifiant du soignant" : null);
const SCAN_PLUS = { "labevents.hadm_id": [["(vide)", 28420]], "chartevents.itemid": [["220621", 931]], "emar.medication": [["Insulin", 2867]] };
const scanCol = (t, c) => SCAN_COL[t].find(x => x[0] === c);
const VISITE = [
  ["diagnoses_icd", "icd_version", ["9", "10"], () => { const v = Object.fromEntries(scanCol("diagnoses_icd", "icd_version")[3]); return `CIM-9 sur ${fr.format(v["9"])} lignes, CIM-10 sur ${fr.format(v["10"])}`; }, () => "les deux traduites vers SNOMED"],
  ["labevents", "hadm_id", ["(vide)"], () => `sans séjour dans ${100 - scanCol("labevents", "hadm_id")[1]}&nbsp;% des lignes`, () => "rattachées au séjour par l'heure"],
  ["chartevents", "itemid", ["220621"], () => { const g = D.selection.find(x => x[2] === "220621"), k = (g[6].match(/les (\d+) valeurs sur/) || [])[1]; return `220621, glycémie du sérum&nbsp;: ${fr.format(g[4])} lignes${k ? `, dont ${k} recopient le laboratoire` : ""}`; }, () => "les copies sont écartées"],
  ["emar", "medication", ["Insulin"], () => `«&nbsp;Insulin&nbsp;»&nbsp;: ${fr.format(D.selection.find(x => x[2] === "Insulin")[4])} lignes, sans le produit`, () => "produit lu au lit ou dans l'ordonnance"],
  ["omr", "result_name", ["Weight (Lbs)", "Height (Inches)", "Blood Pressure"], () => `livres, pouces, ${fr.format(Object.fromEntries(scanCol("omr", "result_name")[3])["Blood Pressure"])} tensions «&nbsp;120/80&nbsp;»`, () => "kg et cm&nbsp;; tension coupée en deux"]];
const planWr = () => { clearTimeout(wrMinuteur); if (wrAuto && wrVu && wrEtape >= 0) wrMinuteur = setTimeout(() => allerWr(wrEtape + 1), 10000); };
function allerWr(i) { wrEtape = (i + VISITE.length) % VISITE.length; wrTable = VISITE[wrEtape][0]; whiteRabbit(); planWr(); }
function whiteRabbit() {
  const V = Object.fromEntries(D.volumetrie.map(v => [v[1], v])), T = Object.keys(SOURCES), cols = SCAN_COL[wrTable], ici = wrEtape >= 0 && VISITE[wrEtape][0] === wrTable ? VISITE[wrEtape] : null;
  const val = c => { const hl = ici && ici[1] === c[0] ? ici[2] : [], L = hl.length && SCAN_PLUS[`${wrTable}.${c[0]}`] || c[3];
    if (!L) return `<span class="wf-gris">${cleLib(c[0]) ?? "—"}</span>`;
    return L.map(([x, n]) => `<span class="wf-v${hl.includes(x) ? " hl" : ""}">${echapper(x)}<small>${fr.format(n)}</small></span>`).join(""); };
  const ligne = c => { const h = ici && ici[1] === c[0];
    return `<tr class="${h ? "wf-hl" : ""}"><td><code>${c[0]}</code></td><td>${TYPE_FR[c[4]] ?? c[4]}</td><td><span class="wf-b"><i style="width:${c[1]}%"></i></span><span class="wf-p">${c[1]}&nbsp;%</span></td><td class="num${h && !ici[2].length ? " hl" : ""}">${fr.format(c[2])}</td><td>${val(c)}</td></tr>
      ${h ? `<tr class="wf-note"><td colspan="5"><span class="wn-n">${wrEtape + 1}</span><span class="wn-c">${ici[3]()}</span><i aria-hidden="true"></i><b>${ici[4]()}</b></td></tr>` : ""}`; };
  $("#wr").innerHTML = `<div class="wr-g">
      <div class="wr-src"><span class="wr-l">MIMIC · ${T.length} tables</span>${T.map(t => `<button type="button" data-t="${t}" aria-pressed="${t === wrTable}" class="${ici && t === wrTable ? "tour" : ""}"><code>${t}</code><small>${fr.format(V[t][2])}</small></button>`).join("")}</div>
      <div class="wr-lapin" aria-hidden="true"><span class="wr-ico">${icoSrc("lapin")}</span><b>WhiteRabbit</b><span>lit chaque colonne</span><i></i></div>
      <div class="wr-feuille"><div class="wf-tete"><span><code>ScanReport.xlsx</code> · feuille <b>${wrTable}.csv</b> · ${fr.format(V[wrTable][2])} lignes</span>
        <span class="wf-ctl"><span class="wf-ctl-t">Constats</span><button type="button" data-d="-1" aria-label="Constat précédent">‹</button>${VISITE.map((_, i) => `<button type="button" class="wf-pt${i === wrEtape ? " on" : ""}" data-i="${i}" aria-label="Constat ${i + 1}">${i + 1}</button>`).join("")}<button type="button" data-d="1" aria-label="Constat suivant">›</button><button type="button" class="wf-lect" aria-label="${wrAuto ? "Mettre en pause" : "Reprendre"}">${wrAuto ? "❚❚" : "▶"}</button></span></div>
        <div class="wf-defile"><table class="wf-t"><thead><tr><th>Colonne</th><th>Type</th><th>Remplie</th><th class="num">Valeurs distinctes</th><th>Valeurs les plus fréquentes</th></tr></thead><tbody>${cols.map(ligne).join("")}</tbody></table></div>
        <div class="wf-onglets"><span>Field Overview</span><span>Table Overview</span><span class="on">${wrTable}.csv</span><span>…</span><a class="wf-xlsx" href="${GH}outils/whiterabbit/ScanReport.xlsx" target="_blank" rel="noopener">Ouvrir ScanReport.xlsx →</a></div></div></div>`;
  const w = $("#wr");
  w.querySelectorAll(".wr-src button").forEach(b => b.onclick = () => { wrAuto = false; wrEtape = -1; clearTimeout(wrMinuteur); wrTable = b.dataset.t; whiteRabbit(); });
  w.querySelectorAll(".wf-pt").forEach(b => b.onclick = () => allerWr(+b.dataset.i));
  w.querySelectorAll("[data-d]").forEach(b => b.onclick = () => allerWr((wrEtape < 0 ? 0 : wrEtape) + +b.dataset.d));
  w.querySelector(".wf-lect").onclick = () => { wrAuto = !wrAuto; if (wrAuto && wrEtape < 0) return allerWr(0); whiteRabbit(); planWr(); };
  const r = w.querySelector(".wf-hl"), box = w.querySelector(".wf-defile");
  if (r) box.scrollTop = Math.max(0, r.offsetTop - 40);
  if (!wrObs) { wrObs = new IntersectionObserver(([e]) => { wrVu = e.isIntersecting; planWr(); }, { threshold: 0.4 }); wrObs.observe(w); }
}

const verifSql = () => {
  const F = D.code.map(([, t]) => t.replace(/--[^\n]*/g, "")), mot = (t, w) => new RegExp(`\\b${w}\\b`, "i").test(t), L = D.riah.filter(r => r[2]);
  return { n: L.length, ok: L.filter(([s, c, sf, tf]) => F.some(t => new RegExp(`INSERT INTO omop\\.${c}\\b`, "i").test(t) && mot(t, tf))
    && F.some(t => new RegExp(`alim\\.brut\\.${s.replace(".csv", "")}\\b`, "i").test(t) && mot(t, sf))).length };
};
function chaineRiah() {
  const v = verifSql();
  $("#riah-chaine").innerHTML = `<div class="rc3">
      <button type="button" class="rc2-b" id="rc3-tsv"><span class="src-i">${icoSrc("liste")}</span><span><b>Notre fichier de règles</b><small>de MIMIC à OMOP CDM 5.4 · lire les ${D.riah.length} lignes →</small></span></button><i class="rc2-f"></i>
      <a class="rc2-b rc2-p" href="${GH}outils/rabbit-in-a-hat/Construire.java" target="_blank" rel="noopener"><span class="src-i">${icoSrc("chapeau")}</span><span><b>Notre programme Java</b><small>trace les flèches entre MIMIC et OMOP dans Rabbit-in-a-Hat · ouvrir →</small></span></a><i class="rc2-f"></i>
      <span class="rc3-bas">la carte ci-dessous <b>↓</b></span></div>`;
  $("#riah-verif").innerHTML = `<h4 class="rv-t">Comment savoir que les flèches sont justes&nbsp;?</h4><div class="rv3">
      <div><span class="rv-ok">✓</span><span><b>Par construction</b><small>Un nom absent du scan ou d'OMOP arrête le programme&nbsp;: aucune flèche dans le vide.</small></span></div>
      <a href="${GH}outils/rabbit-in-a-hat/ETL_eds_mimic_omop.pdf" target="_blank" rel="noopener"><span class="rv-ok">✓</span><span><b>Dans Rabbit-in-a-Hat</b><small>La spécification s'ouvre dans l'outil et donne le document PDF · PDF →</small></span></a>
      <button type="button" id="rv-sql" class="${v.ok === v.n ? "" : "ko"}"><span class="rv-ok">${v.ok === v.n ? "✓" : "!"}</span><span><b>Dans le SQL&nbsp;: ${v.ok} sur ${v.n}</b><small>Les 16 fichiers SQL, qui transforment les données, font chaque flèche de champ · voir →</small></span></button></div>`;
  $("#rc3-tsv").onclick = e => ouvrirTsv(e.currentTarget);
  $("#rv-sql").onclick = () => { location.hash = "#carte/moteur"; };
}
function ouvrirTsv(el) {
  const G = {};
  D.riah.forEach(r => (G[r[0].replace(".csv", "")] ??= []).push(r));
  ouvrirTs(`<header class="ts-tete c-e2"><span class="surtitre">Étape 2 · nos règles</span><h2 id="ts-titre"><span class="src-i">${icoSrc("liste")}</span>Notre fichier de règles<code>correspondances.tsv · ${D.riah.length} lignes</code></h2>
      <p>Une ligne par flèche&nbsp;: champ de MIMIC, champ d'OMOP et la règle. La première ligne de chaque table est la flèche de table.</p></header>
    ${Object.entries(G).map(([t, L]) => `<section class="ts-sec"><h3><code>${t}</code><small>${SOURCES[t]?.[0] ?? ""}</small></h3><table class="tsv-t"><tbody>${L.map(([, c, fs, fc, l]) =>
      `<tr class="${fs ? "" : "tsv-tb"}"><td>${fs ? `<code>${fs}</code>` : "<em>la table</em>"}</td><td class="tsv-fl">→</td><td><code class="o">${c}${fc ? `.${fc}` : ""}</code></td><td>${echapper(l || "")}</td></tr>`).join("")}</tbody></table></section>`).join("")}`, el);
}

const GROUPES_TERMES = [
  ["Glycémies et biologie", "fiole", a => a[0] === "biologie" || (a[0] === "reanimation" && ["220621", "225664", "226537"].includes(a[1])),
    () => `${fr.format(Object.fromEntries(D.couche).glycemie)} glycémies dans l'entrepôt`, "glycémies&nbsp;; HbA1c, créatinine, potassium, trou anionique", "les quatre familles d'indicateurs"],
  ["Insulines", "seringue", a => a[0] === "produit_insuline" || (a[0] === "medicament" && /insulin|humalog|lantus/i.test(a[1])),
    () => `«&nbsp;Insulin&nbsp;» sur ${fr.format(D.selection.find(x => x[2] === "Insulin")[4])} lignes de l'eMAR`, "rapide, basale ou mélange&nbsp;: pas le même geste", "insuline rapide dans les 6 h après une hyperglycémie"],
  ["Resucrage et antidiabétiques", "pilule", a => a[0] === "medicament" && !/insulin|humalog|lantus/i.test(a[1]),
    () => `rares&nbsp;: glucose à 50&nbsp;% donné ${somme(D.selection.filter(x => x[2] === "Dextrose 50%"), x => x[4])} fois`, "le resucrage est le geste de sécurité de l'hypoglycémie", "resucrage dans l'heure&nbsp;; dépistage sans traitement&nbsp;; sulfamides après 70 ans"],
  ["Solutés glucosés et nutrition", "perfusion", a => a[0] === "solute" || a[0] === "nutrition",
    () => `${D.alignes.filter(a => a[0] === "solute").length} libellés de glucose à 5&nbsp;% prescrits sans code NDC`, "une glycémie sous glucose intraveineux ne dépiste rien", "dépistage&nbsp;: 28 séjours avec ces exclusions (et celle des corticoïdes), 55 sans"],
  ["Mesures et unités", "balance", a => a[0] === "omr" || a[0] === "unite" || (a[0] === "reanimation" && ["226512", "226730"].includes(a[1])),
    () => { const r = Object.fromEntries(SCAN_COL.omr.find(c => c[0] === "result_name")[3]); return `${fr.format(r["Weight (Lbs)"])} poids, ${fr.format(r["BMI (kg/m2)"])} IMC, ${fr.format(r["Blood Pressure"])} tensions`; },
    "l'IMC dit la situation d'obésité&nbsp;; des unités comparables (kg, cm, mmHg)", "explorateur&nbsp;: obésité (IMC ≥ 30), tension ≥ 130/80"],
  ["Voies, sexe et langue", "personne", a => ["voie", "sexe", "langue"].includes(a[0]),
    () => `${D.alignes.filter(a => a[0] === "voie").length} voies&nbsp;; le sexe et la langue de chaque patient`, "la voie sépare l'insuline sous-cutanée de l'intraveineuse", "type d'insuline&nbsp;; lecture par sexe et par langue"],
  ["Services et origine", "etages", a => ["service", "race", "ethnie"].includes(a[0]),
    () => `${D.alignes.filter(a => a[0] === "service").length} services, ${fr.format(D.volumetrie.find(v => v[1] === "services")[2])} passages`, "le service est le lieu où l'on agit", "chaque indicateur, par service&nbsp;; l'origine&nbsp;: aucune requête"]];
const STATUT_COURT = { valide: "aligné à la main", repris_ohdsi: "repris d'OHDSI", regroupement_local: "regroupé localement", non_aligne: "sans concept", ecarte: "écarté" };

const PAGES = { accueil, indicateurs, explorer, services, carte, conclusion, apropos };
const ALIAS = { demarche: "carte", glycemie: "indicateurs", diabete: "indicateurs", revoir: "indicateurs", audit: "indicateurs", dossier: "indicateurs" };
const ETAPES = [["accueil", null, "Baptiste · Accueil : le diabète à l'hôpital"], ["carte", null, "Baptiste · L'entrepôt, des sources au site"],
  ["carte/1", null, "Baptiste · Les sources"], ["carte/2", "e2-s1", "Alan · OMOP CDM 5.4 plutôt que FHIR"], ["carte/2", "e2-s2", "Alan · Profiler la source avec WhiteRabbit"],
  ["carte/2", "e2-s3", "Alan · Les règles avec Rabbit-in-a-Hat"], ["carte/2", "e2-s4", "Alan · Standardiser et aligner"],
  ["carte/moteur", null, "Ella · Le moteur : construire.R, DuckDB et 16 fichiers SQL"], ["carte/3", null, "Ella · La couche diabète"], ["carte/4", null, "Ella · La qualité"],
  ["indicateurs", null, "Baptiste · Les indicateurs de suivi, avec et sans OMOP"],
  ["explorer/recherche", null, "Baptiste · L'explorateur"], ["conclusion", null, "Baptiste · Conclusion"]];
let etape = 0, ancreAttente = null, debutPresentation = 0, chrono, pageAvant = null;
const presente = () => document.body.classList.contains("projection");

function allerEtape(i) {
  etape = Math.max(0, Math.min(ETAPES.length - 1, i));
  const [h, ancre] = ETAPES[etape];
  if (decodeURIComponent(location.hash.slice(1)) !== h) { ancreAttente = ancre; location.hash = h; if (!ancre) scrollTo(0, 0); }
  else if (ancre) defiler(ancre); else scrollTo({ top: 0, behavior: "smooth" });
  barrePresentation();
}

function barrePresentation() {
  $("#soutenance").hidden = !presente();
  if (!presente()) return;
  const suite = ETAPES[etape + 1];
  $("#s-titre").textContent = ETAPES[etape][2];
  $("#s-suite").textContent = suite ? `Ensuite : ${suite[2]}` : "Fin de la présentation";
  $("#s-rang").textContent = `${etape + 1} / ${ETAPES.length}`;
  $("#s-prog").style.width = `${Math.round(100 * (etape + 1) / ETAPES.length)}%`;
}

function tic() {
  const s = Math.floor((Date.now() - debutPresentation) / 1000), el = $("#s-chrono");
  el.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  el.className = s >= 600 ? "depasse" : s >= 540 ? "bientot" : "";
}

function router() {
  const [chemin, cible] = location.hash.slice(1).replace(/^resultats/, "indicateurs").split("@");
  if (cible) ancreAttente = decodeURIComponent(cible);
  const [brut = "accueil", ...args] = chemin.split("/").filter(Boolean), page = ALIAS[brut] ?? brut;
  const nom = PAGES[page] ? page : "accueil";
  document.querySelectorAll("main > section").forEach(s => s.hidden = s.id !== nom);
  document.querySelectorAll(".barre nav a").forEach(a => a.toggleAttribute("aria-current", a.getAttribute("href") === `#${nom}`));
  if (args.length || !rendues.has(nom) || nom === "carte" || nom === "indicateurs") { PAGES[nom](...args.map(decodeURIComponent)); rendues.add(nom); }
  if (!ancreAttente && (!args.length || nom !== pageAvant)) scrollTo(0, 0);
  pageAvant = nom;
  if (ancreAttente) { const a = ancreAttente; ancreAttente = null; setTimeout(() => defiler(a, "auto"), 60); setTimeout(() => defiler(a, "auto"), 700); }
  if (presente() && ETAPES[etape][0].split("/")[0] !== nom) { const i = ETAPES.findIndex(x => x[0].split("/")[0] === nom); if (i >= 0) etape = i; }
  barrePresentation();
}

(window.DONNEES ? Promise.resolve(window.DONNEES) : fetch("donnees.json").then(r => r.json())).then(d => {
  D = d;
  S = D.sejours.map(r => Object.fromEntries(D.colonnes.map((c, i) => [c, r[i]])));
  $("#attente").remove();
  $("#projection").onchange = e => {
    document.body.classList.toggle("projection", e.target.checked); document.querySelectorAll("details.lire").forEach(d => d.open = false);
    clearInterval(chrono);
    if (e.target.checked) { debutPresentation = Date.now(); tic(); chrono = setInterval(tic, 1000); const i = ETAPES.findIndex(x => x[0].split("/")[0] === (location.hash.slice(1).split("/")[0] || "accueil")); etape = Math.max(0, i); }
    rendues.clear(); router();
  };
  $("#s-prec").onclick = () => allerEtape(etape - 1);
  $("#s-suiv").onclick = () => allerEtape(etape + 1);
  addEventListener("keydown", e => {
    if (!presente() || e.target.closest("input:not([type=checkbox]), select, textarea") || e.altKey || e.ctrlKey || e.metaKey) return;
    const pas = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (pas) { e.preventDefault(); allerEtape(etape + pas); }
    else if (e.key === "Home") { e.preventDefault(); allerEtape(0); }
    else if (e.key === "Escape" && $("#tiroir").hidden) $("#projection").click();
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && !$("#tiroir").hidden && !$("#contact").open) { e.preventDefault(); e.stopImmediatePropagation(); fermerPatient(); } }, true);
  document.querySelectorAll("#tiroir [data-fermer]").forEach(b => b.onclick = fermerPatient);
  addEventListener("keydown", e => { if ($("#tiroir").hidden || !dossier || $("#contact").open || e.target.closest("input, select, textarea") || e.altKey || e.ctrlKey || e.metaKey) return;
    const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (pas) { e.preventDefault(); e.stopImmediatePropagation(); allerSejour(dossier.i + pas); } }, true);
  let cumul = 0, bloque = 0, x0 = null;
  $("#fiche").addEventListener("wheel", e => { if (!dossier || e.shiftKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; e.preventDefault(); e.stopPropagation();
    if (Date.now() < bloque) return; cumul += e.deltaX; if (Math.abs(cumul) > 70) { allerSejour(dossier.i + Math.sign(cumul)); cumul = 0; bloque = Date.now() + 650; } }, { passive: false, capture: true });
  $("#fiche").addEventListener("pointerdown", e => { x0 = e.pointerType === "mouse" || e.target.closest("#fig-frise") ? null : [e.clientX, e.clientY]; });
  $("#fiche").addEventListener("pointerup", e => { if (!x0 || !dossier) return; const dx = e.clientX - x0[0], dy = e.clientY - x0[1]; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) allerSejour(dossier.i - Math.sign(dx)); });
  addEventListener("keydown", e => { if ($("#tiroir-src").hidden) return; if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); fermerTs(); }
    else if (["ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home"].includes(e.key)) e.stopImmediatePropagation(); }, true);
  document.querySelectorAll("#tiroir-src [data-fermer-src]").forEach(b => b.onclick = fermerTs);
  addEventListener("hashchange", () => { fermerPatient(); fermerTs(); router(); });
  let attente;
  addEventListener("resize", () => { clearTimeout(attente); attente = setTimeout(() => { rendues.clear(); router(); }, 250); });
  router();
});
