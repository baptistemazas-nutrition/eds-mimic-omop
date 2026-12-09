const C = { encre: "#0f1d3a", gris: "#5b6472", clair: "#8a93a1", ligne: "#e4e1da", piste: "#eef0f4", orange: "#d55e00", bleu: "#0072b2",
  ciel: "#56b4e9", ambre: "#e69f00", vert: "#009e73", rose: "#cc79a7", prune: "#8e4b80", ocre: "#9a7b1c", rea: "#eceef3", nutri: "#efe4cc" };
const fr = new Intl.NumberFormat("fr-FR");
const $ = s => document.querySelector(s);
const somme = (l, f) => l.reduce((a, x) => a + f(x), 0);
const echapper = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let D, S = [], rendues = new Set(), filtreAlerte = null, choix = {}, volet = "hypo", strate = "hopital", quiOuvert = false;

const petit = n => n > 0 && n < 5;
const eff = n => petit(n) ? "< 5" : fr.format(n);
const pct = (a, b) => b ? `${Math.round(100 * a / b)} %` : "—";
const part = (a, b) => petit(a) ? "< 5" : `${fr.format(a)} sur ${fr.format(b)} (${pct(a, b)})`;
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

const FAMILLES = { hypoglycemie: ["Hypoglycémie", "sécurité", "f-hypo"], hyperglycemie: ["Hyperglycémie", "qualité", "f-hyper"],
  depistage: ["Dépistage", "diabète méconnu ou non traité", "f-depistage"], diabete: ["Suivi du diabète", "patients diabétiques", "f-diabete"] };
const ALERTES = {
  "hypo sévère sans resucrage": ["hypoglycemie", "hypo", "Au moins une glycémie < 0,54 g/L sans resucrage tracé dans l'heure (glucose IV quelle que soit sa concentration, gel de glucose, glucagon)."],
  "sans protocole hypo": ["hypoglycemie", "protocole", "Insuline administrée sans resucrage prescrit « si besoin » pendant le séjour."],
  "sulfamide après 70 ans": ["hypoglycemie", "sulfamide", "Sulfamide hypoglycémiant pendant le séjour chez un patient de 70 ans ou plus : risque d'hypoglycémie, traitement à réévaluer."],
  "≥ 2,5 g/L sans insuline 6 h": ["hyperglycemie", "insuline6h", "Hyperglycémie majeure (glycémie ≥ 2,5 g/L) sans insuline administrée dans les 6 heures."],
  "sans traitement": ["depistage", "sanstraitement", "Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %, sans insuline administrée ni antidiabétique oral pendant le séjour ; à lire avec la traçabilité (eMAR)."],
  "diabète à dépister": ["depistage", "depister", "Pas de diabète connu, une glycémie ≥ 2 g/L ou une glycémie du matin ≥ 1,26 g/L, et aucune HbA1c."],
  "HbA1c non dosée": ["diabete", "hba1c", "Diabète connu (code CIM, insuline au long cours codée Z79.4, ou HbA1c ≥ 6,5 %) sans HbA1c dans les 3 mois précédant le séjour ni pendant."],
  "metformine et DFG < 30": ["diabete", "metformine", "Metformine pendant un séjour où le DFG descend sous 30 mL/min/1,73 m² (contre-indication)."] };
const puceAlerte = a => `<span class="puce ${FAMILLES[ALERTES[a]?.[0]]?.[2] ?? "neutre"}" title="${echapper(ALERTES[a]?.[2] ?? "")}">${a}</span>`;
const POSOLOGIE = { PRN: "si besoin", "Q15MIN:PRN": "toutes les 15 min si besoin", ASDIR: "selon protocole", BREAKFAST: "au petit-déjeuner", LUNCH: "au déjeuner",
  DINNER: "au dîner", HS: "au coucher", QHS: "au coucher", ONCE: "une fois", INFUSION: "perfusion continue", "TITRATE TO": "à adapter",
  DAILY: "une fois par jour", BID: "deux fois par jour", TID: "trois fois par jour", QID: "quatre fois par jour", Q6H: "toutes les 6 h", Q8H: "toutes les 8 h", Q12H: "toutes les 12 h" };
const ORIGINES = { veineuse: C.encre, capillaire: "#8a93a1", "gaz du sang": "#c2c8d2" };
const DONNES = { "insuline rapide": "#f2c45c", "insuline basale": C.ambre, "insuline IV continue": "#8a5a00", "insuline pour hyperkaliémie": "#c2c8d2",
  resucrage: C.orange, "antidiabétique oral": C.bleu };
const LIGNES_FRISE = ["Insuline prescrite", "Protocole hypo", "Insuline donnée", "Resucrage donné", "Antidiabétique oral", "Nutrition"];

function legende(el, items) {
  el.innerHTML = items.map(([lib, coul, forme = ""]) => `<span><i class="${forme}" style="background:${coul}"></i>${lib}</span>`).join("");
}

function kpi(classe, val, lib, det, ratio) {
  return `<div class="carte kpi ${classe}"><div class="val">${val}</div><div class="lib">${lib}</div><div class="det">${det}</div>
    ${ratio == null ? "" : `<div class="jauge"><i style="width:${Math.round(100 * ratio)}%"></i></div>`}</div>`;
}

function barres(el, lignes, note = !el.closest("#indicateurs")) {
  const cache = lignes.some(l => l[0] !== null && petit(l[1]));
  el.innerHTML = lignes.filter(l => l[0] === null || l[2] !== 0).map(([titre, a, b, foc]) => titre === null ? `<p class="petit" style="margin-top:6px">${a}</p>` :
    `<div class="barre-h ${foc ? "foc" : ""} ${petit(a) ? "masque" : ""}"><span>${titre}</span><i><em style="width:${petit(a) || !b ? 0 : Math.round(100 * a / b)}%"></em></i><b>${part(a, b)}</b></div>`).join("")
    + (cache && note ? `<p class="petit">« &lt; 5 » : effectif de 1 à 4, masqué comme dans un entrepôt hospitalier.</p>` : "");
}

const rat = (a, b) => petit(a) || !b ? null : a / b;

const patientsDe = g => new Set(g.map(s => s.patient)).size;
const maillon = m => `<${m.clic ? 'button type="button" data-qui="1"' : "div"} class="maillon${m.ctx ? " ctx" : ""}${m.clic ? " clic" : ""}"${m.clic ? ` aria-expanded="${quiOuvert}"` : ""}>
  <span class="m-tete">${m.rang ? `<span class="m-rang">${m.rang}</span>` : ""}${m.titre}</span><b class="m-val">${m.val}${m.sur ? ` <small>${m.sur}</small>` : ""}</b><span class="m-det">${m.det}</span>
  ${m.ratio == null ? "" : `<span class="jauge"><i style="width:${Math.round(100 * m.ratio)}%"></i></span>`}${m.clic ? `<span class="m-voir">${quiOuvert ? "Masquer la liste ↑" : "Qui sont ces patients&nbsp;? ↓"}</span>` : ""}</${m.clic ? "button" : "div"}>`;

function phares(maillons, chaine = true) {
  $("#phares").innerHTML = `<div class="chaine${chaine ? "" : " libre"}" style="--n:${maillons.length}">${maillons.map(maillon).join("")}</div>`;
  $("#phares").querySelectorAll("[data-qui]").forEach(b => b.onclick = () => { quiOuvert = !quiOuvert; VOLETS[volet][3](); if (quiOuvert) $("#qui").scrollIntoView({ behavior: "smooth", block: "start" }); });
}

function liste(titre, note, resume, lignes, cols) {
  $("#qui").hidden = !quiOuvert;
  if (!quiOuvert) return;
  $("#qui").innerHTML = `<div class="qui-tete"><h3>${titre}</h3><span class="petit">${note}</span></div>${resume ? `<p class="qui-resume">${resume}</p>` : ""}
    <div class="tableau"><table><thead><tr>${cols.map(([t, , n]) => `<th${n ? ' class="num"' : ""}>${t}</th>`).join("")}</tr></thead><tbody>${lignes.map(s =>
      `<tr class="clic" data-p="${s.patient}" data-r="${s.rang}">${cols.map(([, f, n]) => `<td${n ? ' class="num"' : ""}>${f(s)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  $("#qui").querySelectorAll("tr.clic").forEach(tr => tr.onclick = () => location.hash = `#dossier/${tr.dataset.p}/${tr.dataset.r}`);
}

const ADO = { metformine: "Metformine", sulfamide: "Sulfamide", idpp4: "iDPP-4", isglt2: "iSGLT2", aglp1: "aGLP-1", glitazone: "Glitazone" };
const fait = (ok, oui, non) => ok ? `<span class="puce ok">✓ ${oui}</span>` : `<span class="puce vc">${non}</span>`;
const COL = {
  qui: ["Patient · séjour", s => `<b>${s.patient}</b><br><span class="petit">séjour ${s.rang} sur ${s.sejours}</span>`],
  age: ["Âge, sexe", s => `<span class="nowrap">${s.age} ans, ${s.sexe === "F" ? "femme" : "homme"}</span>`],
  service: ["Premier service", s => `${D.meta.services[s.service]?.[0] ?? "—"}${s.rea ? '<br><span class="petit">passage en réanimation</span>' : ""}`],
  terrain: ["Terrain", s => `<span class="puce ${estDiabetique(s) ? "neutre" : "vc"}">${s.terrain}</span>`],
  traitement: ["Traitement", s => `<div class="puces">${[s.insuline && "Insuline", ...(s.classes || []).filter(k => ADO[k]).map(k => ADO[k])].filter(Boolean)
    .map(t => `<span class="puce neutre">${t}</span>`).join("") || '<span class="puce vc">Aucun antidiabétique</span>'}</div>`] };

function vHypo() {
  const avec = S.filter(s => s.glycemies), sev = S.filter(s => s.severes), ins = S.filter(s => s.insuline), prot = ins.filter(s => s.protocole);
  const n = somme(S, s => s.severes), res = somme(S, s => s.severes_resucrees), ctl = somme(S, s => s.severes_controlees), pSev = patientsDe(sev);
  phares([
    { rang: 1, ctx: true, titre: "Protocole prévu", val: eff(prot.length), sur: `sur ${ins.length}`, det: `séjours sous insuline&nbsp;; ${eff(patientsDe(prot))} des ${patientsDe(ins)} patients sous insuline`, ratio: rat(prot.length, ins.length) },
    { rang: 2, titre: "Hypoglycémies sévères", val: eff(n), sur: "&lt; 0,54 g/L", det: `dans ${eff(sev.length)} séjours sur ${fr.format(avec.length)} (${pct(sev.length, avec.length)})&nbsp;; chez ${eff(pSev)} patients sur ${patientsDe(avec)}`, clic: true },
    { rang: 3, titre: "Resucrées dans l'heure", val: eff(res), sur: `sur ${n}`, det: `${eff(patientsDe(sev.filter(s => s.severes_resucrees)))} patients sur ${pSev}, alors qu'un protocole était prévu dans ${eff(sev.filter(s => s.protocole).length)} des ${sev.length} séjours`, ratio: rat(res, n) },
    { rang: 4, titre: "Recontrôlées dans l'heure", val: eff(ctl), sur: `sur ${n}`, det: `${eff(patientsDe(sev.filter(s => s.severes_controlees)))} patients sur ${pSev}&nbsp;: une nouvelle glycémie dans l'heure`, ratio: rat(ctl, n) }]);
  liste("Qui fait une hypoglycémie sévère&nbsp;?", `${sev.length} séjours, de la glycémie la plus basse à la moins basse&nbsp;; un clic ouvre le dossier`,
    `${eff(sev.filter(s => s.insuline).length)} séjours sous insuline, ${eff(sev.filter(estDiabetique).length)} au diabète connu.`, [...sev].sort((a, b) => a.gmin - b.gmin),
    [COL.qui, COL.age, COL.service, ["Glycémie min", s => `<b>${gl(s.gmin)}</b>${s.severes > 1 ? `<br><span class="petit">${s.severes} épisodes</span>` : ""}`, true],
     ["Prise en charge", s => `<div class="puces">${fait(s.severes_resucrees, "resucrée", "non resucrée")}${fait(s.severes_controlees, "recontrôlée", "non recontrôlée")}</div>`], COL.terrain, COL.traitement]);
}

function vHyper() {
  const avec = S.filter(s => s.glycemies), s200 = avec.filter(s => s.sup200), s250 = avec.filter(s => s.sup250), ins = s250.filter(s => s.insuline_6h);
  phares([
    { rang: 1, titre: "Glycémie ≥ 2 g/L", val: eff(s200.length), sur: `sur ${fr.format(avec.length)}`, det: `séjours avec au moins une glycémie (${pct(s200.length, avec.length)})&nbsp;; chez ${eff(patientsDe(s200))} patients sur ${patientsDe(avec)}`, ratio: rat(s200.length, avec.length) },
    { rang: 2, titre: "dont ≥ 2,5 g/L", val: eff(s250.length), sur: `sur ${s200.length}`, det: `séjours avec une hyperglycémie majeure, chez ${eff(patientsDe(s250))} patients`, ratio: rat(s250.length, s200.length), clic: true },
    { rang: 3, titre: "Insuline dans les 6 h", val: eff(ins.length), sur: `sur ${s250.length}`, det: `${pct(ins.length, s250.length)} des séjours à ≥ 2,5&nbsp;g/L&nbsp;; ${eff(patientsDe(ins))} patients sur ${patientsDe(s250)}`, ratio: rat(ins.length, s250.length) }]);
  const sans = s250.filter(s => !s.insuline_6h);
  liste("Qui n'a pas reçu d'insuline dans les 6&nbsp;heures&nbsp;?", `${sans.length} séjours à ≥ 2,5&nbsp;g/L, de la glycémie la plus haute à la moins haute&nbsp;; un clic ouvre le dossier`,
    `Les ${eff(ins.length)} autres séjours à ≥ 2,5&nbsp;g/L ont reçu une insuline dans les 6 heures.`, [...sans].sort((a, b) => b.gmax - a.gmax),
    [COL.qui, COL.age, COL.service, ["Glycémie max", s => `<b>${gl(s.gmax)}</b>`, true], ["Insuline", s => s.insuline ? '<span class="puce neutre">plus tard dans le séjour</span>' : '<span class="puce vc">aucune pendant le séjour</span>'], COL.terrain, COL.traitement]);
}

const critereDepistage = s => s.matin126 >= 1 || s.hba1c65;
function vDepistage() {
  const avec = S.filter(s => s.glycemies), crit = avec.filter(critereDepistage), nt = crit.filter(s => !s.insuline && !s.ado), inc = nt.filter(s => !estDiabetique(s));
  phares([
    { rang: 1, ctx: true, titre: "Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %", val: eff(crit.length), sur: `sur ${fr.format(avec.length)}`, det: `séjours avec au moins une glycémie (${pct(crit.length, avec.length)})&nbsp;; chez ${eff(patientsDe(crit))} patients`, ratio: rat(crit.length, avec.length) },
    { rang: 2, titre: "Sans traitement", val: eff(nt.length), sur: `sur ${crit.length}`, det: `ni insuline ni antidiabétique oral pendant le séjour&nbsp;; chez ${eff(patientsDe(nt))} patients`, ratio: rat(nt.length, crit.length), clic: true },
    { rang: 3, titre: "dont sans diabète connu", val: eff(inc.length), sur: `sur ${nt.length}`, det: `un diabète méconnu possible, chez ${eff(patientsDe(inc))} patients&nbsp;: à confirmer par une HbA1c`, ratio: rat(inc.length, nt.length) }]);
  liste("Qui a ce critère sans traitement&nbsp;?", `${nt.length} séjours, sans diabète connu d'abord&nbsp;; un clic ouvre le dossier`,
    `HbA1c dosée dans ${eff(nt.filter(s => s.hba1c).length)} de ces ${nt.length} séjours.`, [...nt].sort((a, b) => estDiabetique(a) - estDiabetique(b) || b.matin126 - a.matin126),
    [COL.qui, COL.age, COL.service, ["Critère", s => [s.matin126 && `glycémie du matin ≥ 1,26&nbsp;g/L${s.matin126 > 1 ? `, ${s.matin126} jours` : ""}`, s.hba1c65 && "HbA1c ≥ 6,5&nbsp;%"].filter(Boolean).join("<br>")],
     ["Glycémie max", s => gl(s.gmax), true], COL.terrain, ["HbA1c", s => fait(s.hba1c, "dosée", "non dosée")]]);
}

function audit(f) {
  if (f !== undefined) filtreAlerte = FAMILLES[f] || Object.values(ALERTES).some(x => x[1] === f) ? f : null;
  const nt = S.filter(s => s.alertes.includes("sans traitement"));
  $("#lire-non-traitees").innerHTML = `Sur ${eff(nt.length)} séjours «&nbsp;sans traitement&nbsp;», ${eff(nt.filter(s => !s.emar).length)} n'ont aucune trace eMAR et ${eff(nt.filter(s => s.prescrit).length)} avaient de l'insuline prescrite sans administration tracée&nbsp;: ${eff(nt.filter(s => s.emar && !s.prescrit).length)} seulement sont tracés par l'eMAR et sans prescription.`;
  const avec = S.filter(s => s.alertes.length), dans = (s, k) => s.alertes.some(a => ALERTES[a][0] === k || ALERTES[a][1] === k);
  const bouton = (cle, lib, n) => `<button class="puce" data-f="${cle}" aria-pressed="${cle === (filtreAlerte ?? "")}">${lib}<span class="n">${eff(n)}</span></button>`;
  $("#filtres-alertes").innerHTML = `<div class="tous">${bouton("", "Tous les séjours signalés", avec.length)}</div><div class="familles-g">` +
    Object.entries(FAMILLES).map(([k, [nom, usage, cl]]) => `<div class="famille ${cl}"><div class="famille-tete">${bouton(k, nom, avec.filter(s => dans(s, k)).length)}<span class="petit">${usage}</span></div>
      <div class="puces">${Object.entries(ALERTES).filter(([, x]) => x[0] === k).map(([a, x]) => bouton(x[1], a[0].toUpperCase() + a.slice(1), avec.filter(s => s.alertes.includes(a)).length)).join("")}</div></div>`).join("") + "</div>";
  $("#filtres-alertes").querySelectorAll("button").forEach(b => b.onclick = () => { filtreAlerte = b.dataset.f || null; audit(); });
  $("#definitions-alertes").innerHTML = filtreAlerte ? Object.entries(ALERTES).filter(([, x]) => x[0] === filtreAlerte || x[1] === filtreAlerte)
    .map(([a, x]) => `<b>${a[0].toUpperCase()}${a.slice(1)}</b>&nbsp;: ${x[2]}`).join("<br>") : "Cliquez une famille ou un critère pour n'afficher que ses séjours et lire sa définition.";
  const liste = avec.filter(s => !filtreAlerte || dans(s, filtreAlerte)).sort((a, b) => b.alertes.length - a.alertes.length || (b.gmax ?? 0) - (a.gmax ?? 0));
  $("#table-audit").innerHTML = `<thead><tr><th>Patient · séjour</th><th>Âge, sexe</th><th>Premier service</th><th>Terrain</th><th class="num">Glycémie max</th><th class="num">Hypos sévères</th><th>Traitement</th><th>Critères non remplis</th></tr></thead><tbody>` +
    liste.map(s => `<tr class="clic" data-p="${s.patient}" data-r="${s.rang}"><td class="nowrap"><b>${s.patient}</b><br><span class="petit">séjour ${s.rang}/${s.sejours} · ${fr.format(s.duree)} j</span></td>
      <td class="nowrap">${s.age} ans, ${s.sexe}</td><td>${D.meta.services[s.service]?.[0] ?? "—"}${s.rea ? '<br><span class="petit">passage en réanimation</span>' : ""}</td><td>${terrain(s)}</td>
      <td class="num">${gl(s.gmax)}</td><td class="num">${s.severes ? `${s.severes} <span class="petit">(${s.severes_resucrees} resucrée${s.severes_resucrees > 1 ? "s" : ""})</span>` : "—"}</td>
      <td><div class="puces">${traitements(s)}</div></td><td><div class="puces">${s.alertes.map(puceAlerte).join("")}</div></td></tr>`).join("") + "</tbody>";
  $("#table-audit").querySelectorAll("tr.clic").forEach(tr => tr.onclick = () => location.hash = `#dossier/${tr.dataset.p}/${tr.dataset.r}`);
}

const terrain = s => `<span class="puce neutre">${s.terrain}</span>`;
const traitements = s => ([s.insuline && "Insuline", s.ado && "Antidiabétique oral", s.protocole && "Protocole hypo"].filter(Boolean)
  .map(t => `<span class="puce neutre">${t}</span>`).join("") || `<span class="puce ${s.alertes.includes("sans traitement") ? "f-depistage" : "neutre"}">Aucun</span>`)
  + (s.alertes.includes("sans traitement") ? (s.prescrit ? `<span class="puce neutre" title="Insuline prescrite, administration non tracée">insuline prescrite, non tracée</span>` : "")
    + (s.emar ? "" : `<span class="puce neutre" title="Aucune administration tracée par l'eMAR pendant ce séjour">pas d'eMAR</span>`) : "");

function listePatients() {
  const q = $("#recherche").value.trim().toLowerCase();
  const pts = [...new Set(S.map(s => s.patient))].map(p => ({ p, sej: S.filter(s => s.patient === p) }))
    .map(x => ({ ...x, n: somme(x.sej, s => s.alertes.length) })).filter(x => x.p.toLowerCase().includes(q)).sort((a, b) => b.n - a.n || a.p.localeCompare(b.p));
  $("#liste-patients").innerHTML = pts.map(x => `<li><button data-p="${x.p}" ${x.p === choix.patient ? "aria-current=true" : ""}><span>${x.p} <span class="petit">· ${x.sej.length} séj.</span></span>${x.n ? `<span class="alertes-n">${x.n}</span>` : ""}</button></li>`).join("");
  $("#liste-patients").querySelectorAll("button").forEach(b => b.onclick = () => location.hash = `#dossier/${b.dataset.p}`);
}

function dossier(patient, rang) {
  const premier = () => [...new Set(S.map(s => s.patient))].sort((a, b) => somme(S.filter(s => s.patient === b), s => s.alertes.length) - somme(S.filter(s => s.patient === a), s => s.alertes.length))[0];
  const sej = S.filter(s => s.patient === (patient || choix.patient || premier()));
  const s = sej.find(x => x.rang === +rang) || [...sej].sort((a, b) => b.alertes.length - a.alertes.length || b.glycemies - a.glycemies)[0];
  choix = { patient: s.patient, rang: s.rang };
  listePatients();
  const F = D.frise, id = s.id, hba = F.h[id] || [], imc = s.imc && s.imc < 100 ? s.imc : null;
  const p = (F.p[id] || []).map(([j0, j1, type, lib, sig]) => ({ j0: j0 / 24, j1: Math.max(j1, j0 + 2) / 24, type, lib, sig }));
  const regroupees = Object.values(p.reduce((acc, x) => { const k = [x.type, x.lib, x.sig].join("|"), g = acc[k] ??= { ...x, n: 0 };
    g.n++; g.j0 = Math.min(g.j0, x.j0); g.j1 = Math.max(g.j1, x.j1); return acc; }, {})).sort((a, b) => a.j0 - b.j0);
  const j = v => `J${fr.format(Math.round(v * 10) / 10)}`, diags = F.d[id] || [];
  const ligneDiag = ([nom, code, principal]) => `<tr><td class="code">${code}</td><td>${/diabet|glyc|insulin|obes/i.test(nom) ? `<b>${echapper(nom)}</b>` : echapper(nom)}${principal ? ' <span class="puce neutre">principal</span>' : ""}</td></tr>`;
  $("#fiche").innerHTML = `<div class="carte"><div class="identite"><h2>${s.patient}</h2><div class="puces"><span class="puce neutre">${s.sexe === "F" ? "Femme" : "Homme"}, ${s.age} ans</span>${terrain(s)}
      ${imc ? `<span class="puce ${imc >= 30 ? "info" : "neutre"}">IMC ${fr.format(imc)} kg/m²${imc >= 30 ? " · situation d'obésité" : ""}</span>` : ""}</div></div>
    <div class="onglets" style="margin:14px 0">${sej.map(x => `<button data-r="${x.rang}" ${x === s ? "aria-current=true" : ""}>Séjour ${x.rang} · ${fr.format(x.duree)} j${x.rea ? " · réa" : ""}${x.alertes.length ? ` · <b title="critères non remplis">${x.alertes.length} ⚑</b>` : ""}</button>`).join("")}</div>
    <div class="faits"><div><b>${fr.format(s.duree)} j</b><span>durée${s.urgences ? ", arrivée aux urgences" : ""}</span></div><div><b>${s.rea ? "Oui" : "Non"}</b><span>passage en réanimation</span></div>
      <div><b>${s.glycemies}</b><span>glycémies</span></div><div><b>${gl(s.gmin)} – ${gl(s.gmax)}</b><span>glycémie min – max (g/L)</span></div>
      <div><b>${hba.length ? `${fr.format(hba[hba.length - 1][1])} %` : "—"}</b><span>HbA1c ${hba.length ? `(J${hba[hba.length - 1][0]})` : "dans l'année : aucune"}</span></div>
      <div><b>${s.deces ? "Décès" : "Vivant"}</b><span>à la sortie</span></div></div>
    <p style="margin-top:14px;font-size:17px">${resumeClinique(s, hba)}</p>
    <div class="puces" style="margin-top:10px">${traitements(s)}${s.alertes.map(puceAlerte).join("")}</div></div>
    <div class="carte"><h3>Le séjour sur une frise</h3><p class="note">Jours depuis l'arrivée ; faites glisser ou zoomez avec la molette sur les glycémies.</p>
      <div class="legende" id="legende-frise"></div><div class="fig haute" id="fig-frise"></div></div>
    <div class="grille g2"><div class="carte"><h3>Prescriptions du thème</h3><p class="note">Ce qui a été prescrit ; la frise montre ce qui a été donné</p><div class="tableau"><table>
      <thead><tr><th>Quoi</th><th>Libellé source</th><th>Posologie</th><th class="num">Ordres</th><th class="num">Période</th></tr></thead><tbody>${regroupees.map(x => `<tr><td>${x.type}</td><td>${echapper(x.lib)}</td><td>${POSOLOGIE[x.sig] ?? echapper(x.sig ?? "—")}</td><td class="num">${x.n}</td><td class="num">${j(x.j0)} → ${j(x.j1)}</td></tr>`).join("") || `<tr><td colspan="5" class="petit">Aucune insuline, aucun antidiabétique oral, aucun protocole de resucrage prescrit.</td></tr>`}</tbody></table></div></div>
      <div class="carte"><h3>Diagnostics du séjour</h3><p class="note">Code CIM d'origine et concept SNOMED de l'entrepôt ; codés en fin de séjour</p><div class="tableau"><table><tbody>${diags.slice(0, 10).map(ligneDiag).join("")}</tbody></table>
        ${diags.length > 10 ? `<details><summary>Voir les ${diags.length - 10} autres diagnostics</summary><table><tbody>${diags.slice(10).map(ligneDiag).join("")}</tbody></table></details>` : ""}</div></div></div>`;
  $("#fiche").querySelectorAll(".onglets button").forEach(b => b.onclick = () => location.hash = `#dossier/${s.patient}/${b.dataset.r}`);
  frise(s, p);
}

function resumeClinique(s, hba) {
  const phrases = [];
  if (s.sup250) phrases.push(`Hyperglycémie majeure, jusqu'à ${gl(s.gmax)} g/L, ${s.insuline_6h ? "traitée par insuline dans les 6 h" : "<b>sans insuline dans les 6 h</b>"}`);
  else if (s.sup200) phrases.push(`Au moins une glycémie ≥ 2 g/L (maximum ${gl(s.gmax)} g/L)`);
  else if (s.glycemies) phrases.push(`Glycémies entre ${gl(s.gmin)} et ${gl(s.gmax)} g/L`);
  else phrases.push("Aucune glycémie pendant le séjour");
  const pl = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  if (s.severes) phrases.push(`<b>${pl(s.severes, "hypoglycémie")} sévère${s.severes > 1 ? "s" : ""} < 0,54 g/L</b>, ${s.severes_resucrees ? `${pl(s.severes_resucrees, "resucrée")} dans l'heure` : "<b>non resucrée dans l'heure</b>"}`);
  if (s.insuline) phrases.push(s.protocole ? "protocole hypoglycémie prescrit" : "<b>pas de protocole hypoglycémie prescrit</b>");
  if (s.sup200 || s.terrain !== "pas de diabète connu") phrases.push(hba.length ? `HbA1c ${fr.format(hba[hba.length - 1][1])} % (J${hba[hba.length - 1][0]})` : "<b>pas d'HbA1c dans l'année</b>");
  return phrases.join(" ; ") + ".";
}

function frise(s, presc) {
  const F = D.frise, id = s.id, fin = Math.max(s.duree, 0.5);
  const g = (F.g[id] || []).map(([h, v, o]) => ({ j: h / 24, v, o, quand: jour(h / 24) }));
  const a = (F.a[id] || []).map(([h, type, lib, dose, u]) => ({ j: h / 24, type, lib, dose: dose == null ? "" : `${fr.format(dose)} ${u === "units" ? "UI" : u ?? ""}`, quand: jour(h / 24),
    ligne: type.startsWith("insuline") ? "Insuline donnée" : type === "resucrage" ? "Resucrage donné" : "Antidiabétique oral" }));
  const bandes = presc.map(x => ({ ...x, ligne: x.type === "insuline" ? "Insuline prescrite" : x.type === "antidiabétique oral" ? "Antidiabétique oral" : "Protocole hypo",
    poso: POSOLOGIE[x.sig] ?? x.sig ?? "" }))
    .concat((F.n[id] || []).map(([h0, h1, type]) => ({ j0: h0 / 24, j1: h1 / 24, type: `nutrition ${type}`, lib: `Nutrition ${type}`, poso: "", ligne: "Nutrition" })));
  const rea = (F.l[id] || []).filter(l => l[2] === "réanimation").map(([h0, h1]) => ({ j0: h0 / 24, j1: h1 / 24 }));
  const ymax = Math.max(4, ...g.map(x => x.v)) * 1.05, xs = { scale: { domain: [Math.min(0, ...g.map(x => x.j)), Math.max(fin, ...g.map(x => x.j), ...a.map(x => x.j))] } };
  legende($("#legende-frise"), [["Glycémie veineuse", C.encre, "rond"], ["Capillaire", "#8a93a1", "rond"], ["Gaz du sang", "#c2c8d2", "rond"], ["Réanimation", C.rea],
    ["Insuline rapide", "#f2c45c"], ["Basale", C.ambre], ["IV continue", "#8a5a00"], ["Pour hyperkaliémie (exclue)", "#c2c8d2"], ["Resucrage", C.orange], ["Antidiabétique oral", C.bleu], ["Nutrition", C.nutri]]);
  const etiquette = "'J' + floor(datum.value) + (datum.value % 1 ? ' ' + round((datum.value % 1) * 24) + ' h' : '')";
  const x = (titre) => ({ field: "j", type: "quantitative", title: titre, ...xs, axis: { labelExpr: etiquette, labelOverlap: true } });
  const W = largeur("#fig-frise", 175);
  dessiner("#fig-frise", { vconcat: [
    { width: W, height: 250, layer: [
      { data: { values: rea }, mark: { type: "rect", color: C.rea }, encoding: { x: { field: "j0", type: "quantitative", ...xs, title: null }, x2: { field: "j1" }, y: { datum: 0, type: "quantitative" }, y2: { datum: ymax } } },
      { data: { values: [{ y: 0.54, t: "0,54" }, { y: 2, t: "2" }, { y: 2.5, t: "2,5" }] }, layer: [
        { mark: { type: "rule", strokeDash: [5, 4] }, encoding: { y: { field: "y", type: "quantitative" }, color: { field: "t", scale: { domain: ["0,54", "2", "2,5"], range: [C.orange, C.ambre, "#8a5a00"] } } } }] },
      { data: { values: g }, mark: { type: "line", color: "#c9ccd3", strokeWidth: 1.2 }, encoding: { x: x(null), y: { field: "v", type: "quantitative", scale: { domain: [0, ymax], nice: false }, title: "Glycémie (g/L)", axis: { format: ",.1f" } } } },
      { data: { values: g }, params: [{ name: "zoom", select: { type: "interval", encodings: ["x"] }, bind: "scales" }],
        mark: { type: "point", filled: true, size: 52, stroke: "#fff", strokeWidth: 1, opacity: 1 }, encoding: { x: x(null), y: { field: "v", type: "quantitative" },
          color: { field: "o", type: "nominal", scale: { domain: Object.keys(ORIGINES), range: Object.values(ORIGINES) } },
          tooltip: [{ field: "quand", title: "Moment" }, { field: "v", title: "Glycémie (g/L)", format: ",.2f" }, { field: "o", title: "Origine" }] } }],
      resolve: { scale: { color: "independent" } } },
    { width: W, height: 26 * LIGNES_FRISE.length, layer: [
      { data: { values: bandes }, mark: { type: "bar", height: { band: 0.55 }, cornerRadius: 3, opacity: 0.85 }, encoding: {
          x: { field: "j0", type: "quantitative", ...xs, title: "Jours depuis l'arrivée", axis: { labelExpr: etiquette, labelOverlap: true } }, x2: { field: "j1" },
          y: { field: "ligne", type: "nominal", sort: LIGNES_FRISE, scale: { domain: LIGNES_FRISE }, title: null, axis: { labelFontSize: 12, labelColor: C.encre, domain: false, ticks: false } },
          color: { field: "type", type: "nominal", scale: { domain: ["insuline", "protocole hypoglycémie", "antidiabétique oral", "nutrition entérale", "nutrition parentérale"],
                                                                 range: ["#fbe7bd", "#fbd9c2", "#d4e6f4", C.nutri, "#e3d2ad"] } },
          tooltip: [{ field: "lib", title: "Prescription" }, { field: "poso", title: "Posologie" }] } },
      { data: { values: a }, mark: { type: "tick", thickness: 2.5, bandSize: 18 }, encoding: { x: { field: "j", type: "quantitative", ...xs }, y: { field: "ligne", type: "nominal", sort: LIGNES_FRISE },
          color: { field: "type", type: "nominal", scale: { domain: Object.keys(DONNES), range: Object.values(DONNES) } },
          tooltip: [{ field: "quand", title: "Moment" }, { field: "lib", title: "Donné" }, { field: "dose", title: "Dose" }, { field: "type", title: "Classe" }] } }],
      resolve: { scale: { color: "independent" } } }],
    resolve: { scale: { x: "shared", color: "independent" } }, spacing: 6, padding: { left: 12, right: 8, top: 4, bottom: 4 } });
}

const dernierSejour = () => Object.values(S.reduce((a, s) => { if (!a[s.patient] || a[s.patient].rang < s.rang) a[s.patient] = s; return a; }, {}));
const estDiabetique = s => s.terrain !== "pas de diabète connu";

function vueEnsemble(cible) {
  const V = D.volumetrie, om = somme(D.omop, o => o[1]), gardees = V.filter(v => v[5] !== "écartée" && v[5] !== "dictionnaire").length;
  const etape = (n, titre, c, fichier, lignes) => `<div class="ve-etape" style="--c:var(--${c})"><div class="ve-tete"><span class="rang">${n}</span>${titre}</div>
    ${fichier ? `<div class="ve-fichier"><code>${fichier[0]}</code><span>${fichier[1]}</span></div>` : ""}<ul>${lignes.map(l => `<li>${l}</li>`).join("")}</ul></div>`;
  const fleche = (titre, texte) => `<div class="ve-fleche"><b>${titre}</b>${texte ? `<small>${texte}</small>` : ""}</div>`;
  const cadenas = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>';
  $(cible).innerHTML = `<div class="ve2">
    ${etape(1, "Sources", "clair", null, ["<b>MIMIC-IV demo</b>&nbsp;: 100 patients, 275 hospitalisations", `<b>${gardees} tables sur ${V.length}</b> gardées, et les vocabulaires d'Athena`])}
    ${fleche("copie", "les seules tables utiles")}
    <div class="ve-duck"><span class="ve-etiquette">Moteur DuckDB&nbsp;: 16 fichiers SQL lancés depuis RStudio, en moins d'une minute</span>
      <div class="ve-duck-g">
        ${etape(2, "Zone d'alimentation", "gris", ["alimentation.duckdb", "identifiante, jamais diffusée"],
          ["copie brute&nbsp;: la source n'est jamais modifiée et tout peut être reconstruit", "la table de passage identifiant ↔ pseudonyme"])}
        <div class="ve-fleche ve-etl"><b>ETL en SQL</b><small>codes locaux → concepts standard</small><span class="ve-pseudo">${cadenas}pseudonyme = P + SHA-256 (sel secret + identifiant)</span></div>
        ${etape(3, "Zone de recherche", "vert", ["entrepot.duckdb", "pseudonymisée"],
          [`<b>OMOP CDM 5.4</b>&nbsp;: ${D.omop.length} tables, ${fr.format(om)} lignes`, `<b>couche diabète</b>&nbsp;: ${D.couche.length - 1} tables`, `<b>${D.qualite.length} contrôles</b> de qualité`])}
      </div>
    </div>
    ${fleche("requêtes", "effectifs &lt; 5 masqués")}
    ${etape(4, "Mise à disposition", "encre", null, ["ce site&nbsp;: indicateurs, audit, cohortes", "requêtes SQL rejouables, exports agrégés"])}
  </div>`;
}

const COUCHE = { sejour: ["Séjours", "les indicateurs de chaque hospitalisation"], patient: ["Patients", "terrain, IMC, diabète codé"], glycemie: ["Glycémies", "pendant les séjours, toutes origines"],
  glycemie_hors_sejour: ["Glycémies hors séjour", "urgences et consultations"], hypoglycemie: ["Hypoglycémies", "avec resucrage et contrôle dans l'heure"],
  hyperglycemie_majeure: ["Hyperglycémies majeures", "≥ 2,5 g/L, avec l'insuline des 6 heures"], administration: ["Administrations", "insulines, resucrages, antidiabétiques donnés"],
  diabete: ["Diabète", "type, complications, traitements, bilan"], ensemble: ["Ensembles de concepts", "les notions et leurs concepts standard"] };
function couche() {
  const n = Object.fromEntries(D.couche);
  $("#couche").innerHTML = `<h3>La couche diabète&nbsp;: ${D.couche.length - 1} tables calculées sur OMOP</h3>
    <p class="note">Écrites en SQL sur les concepts standard et leurs descendants (<code>concept_ancestor</code>)&nbsp;: chaque notion est un ensemble de concepts (${n.ensembles} ensembles, ${n.ensemble} concepts), par exemple «&nbsp;insuline&nbsp;» = la classe ATC A10A et tout ce qu'elle contient. Ce sont ces tables que lisent les indicateurs.</p>
    <div class="couche-g">${Object.entries(COUCHE).map(([t, [nom, quoi]]) => `<div class="couche-t"><b>${nom}</b><span>${quoi}</span><em>${fr.format(n[t] ?? 0)}</em></div>`).join("")}</div>
    <p class="petit" style="margin-top:12px"><b>Les 16 fichiers SQL, dans l'ordre</b>&nbsp;: 00 tables OMOP vides · 01 copie brute · 02 alignements · 10 patients · 11 séjours · 20 diagnostics · 21 mesures · 22 médicaments · 23 nutrition · 24 autres domaines · 25 langue · 30 périodes observées · 40 vocabulaire · 50 et 51 couche diabète · 90 qualité.</p>`;
}

const FAITS = [["1 sur 6", "patients hospitalisés est diabétique", "17,9 % en 2018, audit national anglais NaDIA (Dhatariya, Clinical Medicine 2020)"],
  ["16 %", "de mortalité hospitalière quand l'hyperglycémie est méconnue", "contre 3 % si le diabète est connu (Umpierrez, J Clin Endocrinol Metab 2002)"],
  ["+ 2,5 jours", "d'hospitalisation pour chaque jour avec une glycémie ≤ 0,50 g/L", "et un odds ratio de décès de 1,85 (Turchin, Diabetes Care 2009)"],
  ["31 %", "des patients diabétiques hospitalisés ont une erreur de prescription", "audit national anglais NaDIA 2017"]];
const ICONES = { bouclier: '<path d="M12 3 19 6v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6Z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  cible: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  loupe: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/><path d="M8 10.5h5M10.5 8v5"/>',
  courbe: '<path d="M3.5 20h17"/><path d="m5 15.5 4.5-5 3.5 3 6.5-7"/><circle cx="19.5" cy="6.5" r="1.2" fill="currentColor"/>',
  hopital: '<rect x="4.5" y="4" width="15" height="16.5" rx="2"/><path d="M12 7.5v5M9.5 10h5M9.5 20.5V17h5v3.5"/>',
  fiole: '<path d="M9.5 3.5h5M10.5 3.5V9l-5.6 9.4A1.6 1.6 0 0 0 6.3 21h11.4a1.6 1.6 0 0 0 1.4-2.6L13.5 9V3.5"/><path d="M7.6 15.5h8.8"/>' };

function accueil() {
  const th = Object.fromEntries(D.theme), avec = S.filter(s => s.alertes.length);
  $("#chiffres-heros").innerHTML = [[new Set(S.map(s => s.patient)).size, "patients"], [S.length, "séjours"], [th["glycémies"], "glycémies"], [avec.length, "séjours signalés à l'audit"]]
    .map(([n, l]) => `<div><b>${fr.format(n)}</b><span>${l}</span></div>`).join("");
  $("#statut-heros").innerHTML = [`<i class="pastille"></i>Entrepôt construit le ${new Date(D.meta.construit).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`,
    `${D.qualite.length} contrôles de qualité à chaque construction`, "Patients pseudonymisés · effectifs de 1 à 4 masqués"].map(t => `<span>${t}</span>`).join("");
  $("#pourquoi").innerHTML = FAITS.map(([v, l, src]) => `<div class="fait"><b>${v}</b><span>${l}</span><small>${src}</small></div>`).join("");
  const [rea, hors] = [D.hypo.find(h => h[0]), D.hypo.find(h => !h[0])], pers = S.filter(s => s.sup250), dia = S.filter(estDiabetique);
  const top = D.services.filter(([c, n, sg, , n200]) => c && n && !petit(sg) && !petit(n200)).sort((a, b) => b[4] / b[1] - a[4] / a[1])[0];
  const d70 = S.filter(s => s.age >= 70 && s.terrain === "diabète documenté"), patients = l => new Set(l.map(s => s.patient)).size;
  const usage = (lien, coul, icone, type, question, val, det, ou) => `<a class="usage" href="${lien}" style="--c:var(--${coul})">
    <div class="usage-tete"><span class="icone"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[icone]}</svg></span><span class="surtitre">${type}</span></div>
    <b class="usage-q">${question}</b><div class="usage-chiffre"><strong>${val}</strong><span>${det}</span></div><span class="aller">${ou} →</span></a>`;
  $("#usages").innerHTML = [
    usage("#indicateurs/hypo", "orange", "bouclier", "Sécurité", "Les hypoglycémies sévères sont-elles resucrées et recontrôlées&nbsp;?", eff(rea[2] + hors[2]),
      `hypoglycémies sévères (&lt; 0,54&nbsp;g/L), dont ${eff(rea[5] + hors[5])} resucrées dans l'heure`, "Indicateurs · hypoglycémie"),
    usage("#indicateurs/hyper", "ambre", "cible", "Qualité", "Une glycémie ≥ 2,5&nbsp;g/L est-elle suivie d'insuline dans les 6&nbsp;heures&nbsp;?", pct(pers.filter(s => s.insuline_6h).length, pers.length),
      `des ${pers.length} séjours concernés`, "Indicateurs · hyperglycémie"),
    usage("#indicateurs/depistage", "prune", "loupe", "Dépistage", "Quels patients sans diabète connu ont une glycémie pathologique, sans HbA1c&nbsp;?", eff(S.filter(s => s.alertes.includes("diabète à dépister")).length),
      "séjours à dépister, pour confirmer le diabète et le traiter", "Indicateurs · dépistage"),
    usage("#indicateurs/diabete", "bleu", "courbe", "Suivi du diabète", "Les diabétiques ont-ils une HbA1c récente et un bilan de leurs complications&nbsp;?", pct(dia.filter(s => s.hba1c).length, dia.length),
      "des séjours de diabétiques avec une HbA1c récente", "Indicateurs · diabète"),
    usage("#indicateurs/hyper/service", "vert", "hopital", "Organisation", "Quels services prioriser pour améliorer la qualité des soins&nbsp;?", top ? pct(top[4], top[1]) : "—",
      top ? `des glycémies ≥ 2&nbsp;g/L en ${(D.meta.services[top[0]]?.[0] ?? top[0]).toLowerCase()}, le taux le plus élevé` : "", "Indicateurs · par service"),
    usage("#explorer/recherche", "rose", "fiole", "Recherche", "Après 70 ans, des diabétiques reçoivent-ils encore un sulfamide hypoglycémiant plutôt que de l'insuline&nbsp;?",
      eff(patients(d70.filter(s => aClasse(s, "sulfamide")))), `patients, sur ${patients(d70)} diabétiques de 70 ans et plus&nbsp;: une étude de faisabilité`, "Explorer · la cohorte")].join("");
}

const COMPLICATIONS = { rein: "Rein (néphropathie)", oeil: "Œil (rétinopathie)", neuro: "Nerfs (neuropathie)", vasculaire: "Vaisseaux (artériopathie)",
  aigue: "Décompensation aiguë", autre: "Pied, hypoglycémie et autres" };
const CLASSES = { insuline: "Insuline (administrée)", metformine: "Metformine", sulfamide: "Sulfamides", idpp4: "iDPP-4" };
const aClasse = (s, k) => k === "insuline" ? s.insuline : (s.classes || []).includes(k);

const cibleA1c = s => s.age >= 75 ? 8 : 7;
function vDiabete() {
  const P = dernierSejour().filter(estDiabetique), dia = S.filter(estDiabetique), recente = dia.filter(s => s.hba1c);
  const codes = S.reduce((a, s) => { if (estDiabetique(s)) (s.complications || []).forEach(k => (a[s.patient] ??= new Set()).add(k)); return a; }, {});
  const conn = P.filter(s => s.a1c != null), hors = conn.filter(s => s.a1c > cibleA1c(s)), comp = P.filter(s => codes[s.patient]?.size || s.cv || s.ic || s.mrc);
  const p40 = P.filter(s => s.age >= 40), sta = p40.filter(s => aClasse(s, "statine"));
  phares([
    { titre: "Bilan · HbA1c récente", val: eff(recente.length), sur: `sur ${dia.length}`, det: "séjours de patients diabétiques&nbsp;: HbA1c dans les 3 mois ou pendant le séjour", ratio: rat(recente.length, dia.length) },
    { titre: "Équilibre · au-dessus de la cible", val: eff(hors.length), sur: `sur ${conn.length}`, det: "patients avec une HbA1c dans l'année&nbsp;; cible ≤ 7&nbsp;%, ≤ 8&nbsp;% après 75 ans", ratio: rat(hors.length, conn.length) },
    { titre: "Complications · au moins une", val: eff(comp.length), sur: `sur ${P.length}`, det: "patients diabétiques&nbsp;: complication codée, atteinte cardiovasculaire ou rénale", ratio: rat(comp.length, P.length) },
    { titre: "Traitement · statine", val: eff(sta.length), sur: `sur ${p40.length}`, det: "patients diabétiques de 40 ans et plus, au dernier séjour", ratio: rat(sta.length, p40.length) }], false);
  const ldl = P.filter(s => s.ldl != null), pa = P.filter(s => s.pas != null), n = P.length;
  barres($("#barres-bilan"), [["HbA1c dans l'année", conn.length, n], ["DFG pendant le séjour", P.filter(s => s.dfg_min != null).length, n],
    ["Albuminurie (RAC) dans l'année", P.filter(s => s.rac != null).length, n], ["LDL-cholestérol dans l'année", ldl.length, n], ["dont LDL ≥ 0,7 g/L", ldl.filter(s => s.ldl >= 70).length, ldl.length, true],
    ["Pression artérielle dans l'année", pa.length, n], ["dont ≥ 130/80 mmHg", pa.filter(s => s.pas >= 130 || s.pad >= 80).length, pa.length, true]]);
  const a = k => P.filter(s => codes[s.patient]?.has(k)).length;
  barres($("#barres-complications"), [[null, "Codées, tous séjours confondus"], ["Rein (néphropathie, MRC)", P.filter(s => s.mrc || codes[s.patient]?.has("rein")).length, n, true],
    ["Œil (rétinopathie)", a("oeil"), n], ["Nerfs (neuropathie)", a("neuro"), n], ["Cœur et vaisseaux", P.filter(s => s.cv || codes[s.patient]?.has("vasculaire")).length, n],
    ["Insuffisance cardiaque", P.filter(s => s.ic).length, n], ["Décompensation aiguë", a("aigue"), n], ["Pied et autres", a("autre"), n],
    [null, "Dépistage de l'année"], ["Bilan rénal&nbsp;: DFG et albuminurie", P.filter(s => s.dfg_min != null && s.rac != null).length, n, true],
    [null, "Fond d'œil, examen des pieds, ECG&nbsp;: absents de MIMIC, qui ne contient pas les consultations."]]);
  const t2 = P.filter(s => s.type === "type 2" && !s.rea && (s.dfg_min ?? 90) >= 30), rein = P.filter(s => s.mrc), cvr = P.filter(s => s.cv || s.ic || s.mrc);
  barres($("#barres-traitements"), [[null, "Au dernier séjour"], ...[["insuline", "Insuline"], ["metformine", "Metformine"], ["sulfamide", "Sulfamides"], ["idpp4", "iDPP-4"]].map(([k, lib]) => [lib, P.filter(s => aClasse(s, k)).length, n]),
    [null, "Adapté au patient&nbsp;?"], ["Statine, 40 ans et plus", sta.length, p40.length, true], ["IEC ou ARA2, si atteinte rénale", rein.filter(s => aClasse(s, "iec_ara2")).length, rein.length, true],
    ["Metformine, si type 2 (DFG ≥ 30)", t2.filter(s => aClasse(s, "metformine")).length, t2.length, true],
    ["iSGLT2 ou aGLP-1, si atteinte cardiovasculaire ou rénale", cvr.filter(s => aClasse(s, "isglt2") || aClasse(s, "aglp1")).length, cvr.length, true],
    [null, "iSGLT2 et aGLP-1, recommandés depuis, étaient encore rares dans MIMIC (2008-2019)."]]);
}

const VOLETS = {
  hypo: ["Hypoglycémie", "Sécurité", "orange", vHypo, "Les hypoglycémies sévères sont&#8209;elles prises en charge&nbsp;?",
    "Sous 0,54&nbsp;g/L (3&nbsp;mmol/L), le cerveau manque de sucre&nbsp;: confusion, convulsions, coma, chute, troubles du rythme cardiaque. On resucre sans attendre, puis on recontrôle la glycémie&nbsp;: l'entrepôt vérifie que les deux sont tracés dans l'heure."],
  hyper: ["Hyperglycémie", "Qualité", "ambre", vHyper, "Les hyperglycémies sont&#8209;elles traitées à temps&nbsp;?",
    "À l'hôpital, l'hyperglycémie expose aux infections, à la déshydratation et à un séjour plus long. Au-delà de 2,5&nbsp;g/L, l'hyperglycémie majeure appelle une insuline dans les 6&nbsp;heures."],
  depistage: ["Dépistage", "Dépistage", "prune", vDepistage, "Quels patients ont un diabète méconnu ou non traité&nbsp;?",
    "Une glycémie du matin ≥ 1,26&nbsp;g/L (à jeun) ou une HbA1c ≥ 6,5&nbsp;% sans traitement&nbsp;: un diabète à confirmer par une HbA1c, puis à prendre en charge avant la sortie."],
  diabete: ["Diabète", "Suivi du diabète", "bleu", vDiabete, "Les patients diabétiques ont&#8209;ils le suivi recommandé&nbsp;?",
    "Trois questions&nbsp;: le bilan cardiométabolique est-il à jour, les complications sont-elles connues et dépistées, le traitement est-il adapté&nbsp;? (HAS 2024, ADA 2026)"] };

const STRATES = { hopital: "Tout l'hôpital", service: "Par service", patients: "Caractéristiques des patients" };
const CHAPEAU_STRATE = {
  service: "Les mêmes indicateurs, service par service, du moins bon au meilleur, en pourcentage pour tenir compte du nombre de séjours de chaque service.",
  patients: "Les mêmes indicateurs selon l'âge, le sexe et la langue&nbsp;: un groupe de patients appelle-t-il plus de vigilance&nbsp;?" };
const avecG = g => g.filter(s => s.glycemies).length, dg = g => g.filter(estDiabetique).length;
const INDICATEURS = {
  hypo: [
    { lib: "Protocole prévu", sur: "séjours sous insuline", num: g => g.filter(s => s.insuline && s.protocole).length, den: g => g.filter(s => s.insuline).length, sens: -1, alerte: "protocole moins souvent prévu" },
    { lib: "Hypoglycémie sévère", sur: "séjours avec glycémie", num: g => g.filter(s => s.severes).length, den: avecG, sens: 1, cle: true, alerte: "hypoglycémies sévères plus fréquentes",
      plus: g => { const n = somme(g, s => s.severes), p = patientsDe(g.filter(s => s.severes)); return n ? `${eff(n)} hypoglycémies chez ${eff(p)} patients` : ""; } },
    { lib: "Resucrées dans l'heure", sur: "hypoglycémies sévères", num: g => somme(g, s => s.severes_resucrees), den: g => somme(g, s => s.severes), sens: -1, alerte: "moins souvent resucrées" },
    { lib: "Recontrôlées dans l'heure", sur: "hypoglycémies sévères", num: g => somme(g, s => s.severes_controlees), den: g => somme(g, s => s.severes), sens: -1, alerte: "moins souvent recontrôlées" }],
  hyper: [
    { lib: "Glycémie ≥ 2 g/L", sur: "séjours avec glycémie", num: g => g.filter(s => s.sup200).length, den: avecG, sens: 1, cle: true, alerte: "glycémies ≥ 2 g/L plus fréquentes" },
    { lib: "Glycémie ≥ 2,5 g/L", sur: "séjours avec glycémie", num: g => g.filter(s => s.sup250).length, den: avecG, sens: 1, alerte: "hyperglycémies majeures plus fréquentes" },
    { lib: "Insuline dans les 6 h", sur: "séjours à ≥ 2,5 g/L", num: g => g.filter(s => s.sup250 && s.insuline_6h).length, den: g => g.filter(s => s.sup250).length, sens: -1, alerte: "insuline moins souvent donnée dans les 6 h" }],
  depistage: [
    { lib: "Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %", sur: "séjours avec glycémie", num: g => g.filter(s => s.glycemies && critereDepistage(s)).length, den: avecG, sens: 0 },
    { lib: "Sans traitement", sur: "séjours avec ce critère", num: g => g.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado).length, den: g => g.filter(s => s.glycemies && critereDepistage(s)).length, sens: 1, cle: true, alerte: "plus souvent sans traitement" },
    { lib: "HbA1c dosée", sur: "séjours sans traitement", num: g => g.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado && s.hba1c).length, den: g => g.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado).length, sens: -1, alerte: "HbA1c moins souvent dosée" }],
  diabete: [
    { lib: "HbA1c récente", sur: "séjours de diabétiques", num: g => g.filter(s => estDiabetique(s) && s.hba1c).length, den: dg, sens: -1, cle: true, alerte: "HbA1c moins souvent récente" },
    { lib: "Au-dessus de la cible", sur: "séjours avec une HbA1c dans l'année", num: g => g.filter(s => estDiabetique(s) && s.a1c > cibleA1c(s)).length, den: g => g.filter(s => estDiabetique(s) && s.a1c != null).length, sens: 1, alerte: "plus souvent au-dessus de la cible" },
    { lib: "Complication codée", sur: "séjours de diabétiques", num: g => g.filter(s => estDiabetique(s) && (s.complications || []).length).length, den: dg, sens: 0 },
    { lib: "Statine", sur: "séjours de diabétiques de 40 ans et plus", num: g => g.filter(s => estDiabetique(s) && s.age >= 40 && aClasse(s, "statine")).length, den: g => g.filter(s => estDiabetique(s) && s.age >= 40).length, sens: -1, alerte: "statine moins souvent prescrite" }] };

const mesure = (a, b) => !b ? {} : petit(b) ? { peu: true, b } : petit(a) ? { a, b, lo: 1 / b, hi: 4 / b, masque: true } : { a, b, lo: a / b, hi: a / b };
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
    const texte = v.lo == null ? `<span class="petit">${v.peu ? `moins de 5 ${x.sur}` : "—"}</span>` : v.masque ? `&lt;&nbsp;5 <span class="petit">sur ${fr.format(v.b)}</span>` : `<b>${pct(v.a, v.b)}</b> <span class="petit">${fr.format(v.a)} sur ${fr.format(v.b)}</span>`;
    const piste = v.lo == null ? "" : `<div class="jg-piste">${v.masque ? `<i class="jg-int" style="left:${p(v.lo)};width:${p(v.hi - v.lo)}"></i>` : `<i class="jg-val" style="width:${p(v.lo)}"></i>`}${tot || r.lo == null ? ""
      : r.masque ? `<i class="jg-refb" style="left:${p(r.lo)};width:${p(r.hi - r.lo)}"></i>` : `<i class="jg-ref" style="left:${p(r.lo)}"></i>`}</div>`;
    const net = st === "pire fort" ? ' <span class="ecart">écart net</span>' : st === "mieux fort" ? ' <span class="ecart ok">✓ écart net</span>' : "";
    return `<td class="jg ${st}${x.cle ? " cle" : ""}">${piste}<span class="jg-t">${texte}${net}</span>${l.plus?.[i] ? `<span class="petit">${l.plus[i]}</span>` : ""}</td>`;
  };
  const tr = (l, tot) => `<tr class="${tot ? "total" : ""}"><td class="lbl"><b>${l.nom}</b>${l.tag ? ` <span class="tag">${l.tag}</span>` : ""}<span class="petit">${eff(l.n)} ${unite}</span></td>${I.map((x, i) => cel(l, i, tot)).join("")}</tr>`;
  const avis = lignes => { const a = I.flatMap((x, i) => { const n = lignes.filter(l => statut(l.v[i], ref[i], x.sens) === "pire fort").map(l => l.nom); return n.length ? [`${n.join(", ")}&nbsp;: ${x.alerte}`] : []; });
    const t = I.flatMap((x, i) => { const n = lignes.filter(l => statut(l.v[i], ref[i], x.sens) === "pire").map(l => l.nom); return n.length ? [`${n.join(", ")}&nbsp;: ${x.alerte}`] : []; });
    return a.length ? `<span class="avis fort">à surveiller&nbsp;: ${a.join("&nbsp;; ")}</span>` : t.length ? `<span class="avis">tendance&nbsp;: ${t.join("&nbsp;; ")}</span>` : '<span class="avis">comme l\'hôpital</span>'; };
  return `<thead><tr><th></th>${I.map((x, i) => `<th class="jg-th${x.cle ? " cle" : ""}">${x.lib}${x.cle && blocs.length && blocs[0][2] ? " ▼" : ""}<small>% des ${x.sur}</small>${max[i] < 1 ? `<small>échelle 0 à ${Math.round(100 * max[i])} %</small>` : ""}</th>`).join("")}</tr></thead>
    <tbody>${blocs.map(([titre, lignes, , sansAvis]) => `<tr class="section"><td colspan="${I.length + 1}">${titre}${sansAvis ? "" : avis(lignes)}</td></tr>` + lignes.map(l => tr(l)).join("")).join("")}${total ? tr(total, true) : ""}</tbody>`;
}

function vueStrates() {
  const I = INDICATEURS[volet], k = I.findIndex(x => x.cle), ref = I.map(x => mesure(x.num(S), x.den(S)));
  const ligne = (nom, g, tag) => ({ nom, n: g.length, tag, v: I.map(x => mesure(x.num(g), x.den(g))), plus: I.map(x => x.plus ? x.plus(g) : "") });
  const parService = Object.entries(S.reduce((a, s) => { (a[s.service] ??= []).push(s); return a; }, {}));
  const petits = parService.filter(([, g]) => g.length < 5).flatMap(([, g]) => g);
  const blocs = strate === "service"
    ? [["Services, du moins bon au meilleur", parService.filter(([, g]) => g.length >= 5).map(([c, g]) => ligne(D.meta.services[c]?.[0] ?? c, g, D.meta.services[c]?.[1]))
          .concat(petits.length ? [ligne("Autres services", petits, "moins de 5 séjours chacun")] : [])
          .sort((a, b) => triStrate(a.v[k], I[k].sens) - triStrate(b.v[k], I[k].sens) || b.n - a.n), true, true],
       ["Regroupements", [ligne("Médecine", S.filter(s => s.famille === "médecine")), ligne("Chirurgie", S.filter(s => s.famille === "chirurgie")),
         ligne("Avec passage en réanimation", S.filter(s => s.rea)), ligne("Sans réanimation", S.filter(s => !s.rea))], false, true]]
    : [["Âge", [ligne("Moins de 65 ans", S.filter(s => s.age < 65)), ligne("65 à 74 ans", S.filter(s => s.age >= 65 && s.age < 75)), ligne("75 ans et plus", S.filter(s => s.age >= 75))]],
       ["Sexe", [ligne("Femmes", S.filter(s => s.sexe === "F")), ligne("Hommes", S.filter(s => s.sexe !== "F"))]],
       ["Langue de l'admission", [ligne("Anglais", S.filter(s => s.langue === "ENGLISH")), ligne("Autre ou non renseignée", S.filter(s => s.langue !== "ENGLISH"))]]];
  $("#titre-strates").textContent = `${VOLETS[volet][0]}, ${STRATES[strate].toLowerCase()}`;
  $("#note-strates").innerHTML = strate === "service" ? "Services classés sur l'indicateur marqué ▼&nbsp;; chaque séjour compte dans son premier service, après les urgences."
    : "Âge à l'admission, sexe administratif, langue de l'admission (seul repère d'une barrière de langue dans MIMIC).";
  const toutes = I.flatMap((x, i) => { const n = blocs.flatMap(b => b[1]).filter(l => statut(l.v[i], ref[i], x.sens) === "pire fort").map(l => l.nom); return n.length ? [`<b>${n.join(", ")}</b>&nbsp;: ${x.alerte}`] : []; });
  const tete = strate === "service" ? blocs[0][1].filter(l => I[k].sens > 0 ? l.v[k].lo > 0 : l.v[k].lo != null).slice(0, 3) : [];
  $("#verdict-strates").hidden = strate !== "service";
  $("#verdict-strates").innerHTML = `<h4>Où intervenir en premier&nbsp;?</h4><ul>` +
    (tete.length ? `<li>En tête du classement (${/^[A-Z][a-z]/.test(I[k].lib) ? I[k].lib[0].toLowerCase() + I[k].lib.slice(1) : I[k].lib})&nbsp;: ${tete.map(l => `<b>${l.nom}</b> (${l.v[k].masque ? `&lt;&nbsp;5 sur ${l.v[k].b}` : pct(l.v[k].a, l.v[k].b)})`).join(", ")}.</li>` : "") +
    (toutes.length ? toutes.map(t => `<li class="fort">${t}.</li>`).join("") : `<li>Aucun écart au-delà de la variation attendue pour ce nombre de séjours&nbsp;: avec 100 patients, des pistes plus que des preuves.</li>`) + "</ul>";
  $(".legende-jg .lj.neutre").parentElement.hidden = I.every(x => x.sens);
  $("#table-strates").innerHTML = tableJauges(I, ref, blocs, ligne("Tout l'hôpital", S));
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

function indicateurs(v, st) {
  if (VOLETS[v]) volet = v;
  if (v !== undefined) { quiOuvert = st === "qui"; strate = STRATES[st] ? st : "hopital"; }
  const [, usage, , rendre, titre, chapeau] = VOLETS[volet], suite = strate === "hopital" ? "" : `/${strate}`;
  $("#indicateurs").className = `vol-${volet}`;
  $("#ind-usage").textContent = `Indicateurs · ${usage}`;
  $("#ind-titre").innerHTML = titre;
  $("#ind-chapeau").innerHTML = strate === "hopital" ? chapeau : CHAPEAU_STRATE[strate];
  $("#sous-onglets").innerHTML = Object.entries(VOLETS).map(([k, [nom, u, c]]) => `<a href="#indicateurs/${k}${suite}" style="--c:var(--${c})"${k === volet ? ' aria-current="page"' : ""}><small>${u}</small>${nom}</a>`).join("");
  $("#strates").innerHTML = Object.entries(STRATES).map(([k, b]) => `<a class="puce" href="#indicateurs/${volet}${k === "hopital" ? "" : `/${k}`}"${k === strate ? ' aria-current="true"' : ""}>${b}</a>`).join("");
  $("#vue-hopital").hidden = strate !== "hopital";
  $("#vue-strates").hidden = strate === "hopital";
  document.querySelectorAll("#indicateurs .volet").forEach(el => el.hidden = el.id !== `v-${volet}`);
  $("#qui").hidden = true;
  if (strate === "hopital") rendre(); else vueStrates();
}

const OUI_NON = ["Tous", "oui", "non"];
const CRITERES = [["sexe", "Sexe", ["Tous", "femmes", "hommes"]], ["terrain", "Terrain", ["Tous", "diabète documenté", "HbA1c ≥ 6,5 % sans code", "pas de diabète connu"]],
  ["type", "Type de diabète", ["Tous", "type 2", "type 1", "non précisé"]], ["rea", "Réanimation", ["Tous", "avec", "sans"]], ["secteur", "Premier service", ["Tous", "médecine", "chirurgie"]],
  ["gmax", "Glycémie maximale", ["Toutes", "≥ 2 g/L", "≥ 2,5 g/L", "≥ 3 g/L", "≥ 4 g/L"]], ["hypo", "Hypoglycémie sévère < 0,54 g/L", OUI_NON], ["insuline", "Insuline administrée", OUI_NON],
  ["ado", "Antidiabétique non insulinique", OUI_NON], ["classe", "Classe d'antidiabétique", ["Toutes", "metformine", "sulfamide", "idpp4"]], ["hba1c", "HbA1c récente", OUI_NON], ["complication", "Complication du diabète", ["Toutes", "au moins une", ...Object.keys(COMPLICATIONS)]],
  ["mrc", "Maladie rénale", OUI_NON], ["obesite", "Situation d'obésité (IMC ≥ 30)", OUI_NON], ["langue", "Langue de l'admission", ["Toutes", "anglais", "autre ou inconnue"]],
  ["deces", "Décès à l'hôpital", OUI_NON]];
const PRESETS = { recherche: ["≥ 70 ans, diabétiques, sous sulfamide", { age_min: 70, terrain: "diabète documenté", classe: "sulfamide" },
    "<b>Question de recherche</b>&nbsp;: après 70 ans, un sulfamide hypoglycémiant expose-t-il à plus d'hypoglycémies sévères que l'insuline&nbsp;? Première étape&nbsp;: compter les patients éligibles."],
  insuline: ["≥ 70 ans, diabétiques, sous insuline", { age_min: 70, terrain: "diabète documenté", insuline: "oui" }],
  majeure: ["≥ 2,5 g/L sans insuline", { gmax: "≥ 2,5 g/L", insuline: "non" }], sansa1c: ["Diabétiques sans HbA1c récente", { terrain: "diabète documenté", hba1c: "non" }],
  rein: ["Diabétiques avec maladie rénale", { terrain: "diabète documenté", mrc: "oui" }] };

function explorer(preset) {
  const t = D.table1, groupes = { 0: "Population", 4: "Séjour", 9: "Terrain", 13: "Glycémie et traitement", 17: "Devenir" };
  $("#table1").innerHTML = `<thead><tr><th></th>${t.colonnes.map(c => `<th class="num">${c}</th>`).join("")}</tr></thead><tbody>` +
    t.lignes.map(([nom, genre, cel], i) => (groupes[i] ? `<tr class="groupe"><td colspan="${t.colonnes.length + 1}">${groupes[i]}</td></tr>` : "") +
      `<tr><td>${nom}</td>${cel.map(c => `<td class="num">${genre === "n" ? eff(c) : genre === "pct" ? (petit(c[0]) ? "< 5" : `${fr.format(c[0])} (${pct(c[0], c[1])})`) : c ?? "—"}</td>`).join("")}</tr>`).join("") + "</tbody>";
  if (!$("#filtres-cohorte").children.length) {
    $("#filtres-cohorte").innerHTML = `<label>Âge<span class="plage"><input type="number" id="f-age_min" value="0" min="0" max="120"> à <input type="number" id="f-age_max" value="120" min="0" max="120"> ans</span></label>` +
      CRITERES.map(([id, lib, opts]) => `<label>${lib}<select id="f-${id}">${opts.map(o => `<option value="${o}">${COMPLICATIONS[o] ?? CLASSES[o] ?? o}</option>`).join("")}</select></label>`).join("") +
      `<button class="puce" id="f-raz">Tout effacer</button>`;
    $("#presets").innerHTML = `<span class="surtitre">Exemples</span>` + Object.entries(PRESETS).map(([k, [lib]]) => `<button class="puce" data-p="${k}">${lib}</button>`).join("");
    $("#filtres-cohorte").querySelectorAll("select,input").forEach(e => e.oninput = () => { marquer(null); cohorte(); });
    $("#presets").querySelectorAll("button").forEach(b => b.onclick = () => appliquer(b.dataset.p));
    $("#f-raz").onclick = () => appliquer(null);
  }
  if (preset && PRESETS[preset]) appliquer(preset); else cohorte();
}

function appliquer(k) {
  $("#f-age_min").value = 0; $("#f-age_max").value = 120;
  CRITERES.forEach(([id, , opts]) => $(`#f-${id}`).value = opts[0]);
  Object.entries(k ? PRESETS[k][1] : {}).forEach(([id, v]) => $(`#f-${id}`).value = v);
  marquer(k);
  cohorte();
}

function marquer(k) {
  $("#presets").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === k));
  $("#question-r").hidden = !PRESETS[k]?.[2];
  $("#question-r").innerHTML = PRESETS[k]?.[2] ?? "";
}

function criteresActifs() {
  const v = id => $(`#f-${id}`).value, r = [], fam = f => Object.entries(D.meta.services).filter(([, x]) => x[1] === f).map(([c]) => `'${c}'`).join(", ");
  const yn = (id, lib, test, sql) => { if (v(id) === "oui") r.push([lib, test, sql]); else if (v(id) === "non") r.push([`sans ${lib.toLowerCase()}`, s => !test(s), `NOT (${sql})`]); };
  const a0 = +v("age_min"), a1 = +v("age_max");
  if (a0 > 0 || a1 < 120) r.push([`âge de ${a0} à ${a1} ans`, s => s.age >= a0 && s.age <= a1, `year(v.visit_start_datetime) - p.year_of_birth BETWEEN ${a0} AND ${a1}`]);
  if (v("sexe") !== "Tous") r.push([v("sexe"), s => s.sexe === (v("sexe") === "femmes" ? "F" : "M"), `p.gender_concept_id = ${v("sexe") === "femmes" ? 8532 : 8507}`]);
  const terr = { "diabète documenté": "(s.diabete_code_sejour OR s.diabete_code_avant)", "HbA1c ≥ 6,5 % sans code": "NOT (s.diabete_code_sejour OR s.diabete_code_avant) AND s.hba1c_sup65",
    "pas de diabète connu": "NOT (s.diabete_code_sejour OR s.diabete_code_avant OR s.hba1c_sup65)" };
  if (v("terrain") !== "Tous") r.push([v("terrain"), s => s.terrain === v("terrain"), terr[v("terrain")]]);
  if (v("type") !== "Tous") r.push([`diabète ${v("type")}`, s => s.type === v("type"), `d.type_diabete = '${v("type")}'`]);
  if (v("rea") !== "Tous") r.push([`${v("rea")} réanimation`, s => s.rea === (v("rea") === "avec"), `${v("rea") === "avec" ? "" : "NOT "}s.passage_reanimation`]);
  if (v("secteur") !== "Tous") r.push([`premier service de ${v("secteur")}`, s => s.famille === v("secteur"),
    `(SELECT arg_min(x.visit_detail_source_value, x.visit_detail_start_datetime) FROM omop.visit_detail x\n       WHERE x.visit_occurrence_id = v.visit_occurrence_id AND x.visit_detail_concept_id = 9201) IN (${fam(v("secteur"))})`]);
  const seuil = { "≥ 2 g/L": 2, "≥ 2,5 g/L": 2.5, "≥ 3 g/L": 3, "≥ 4 g/L": 4 }[v("gmax")];
  if (seuil) r.push([`glycémie ${v("gmax")}`, s => (s.gmax ?? 0) >= seuil, `s.glycemie_max >= ${seuil * 100}`]);
  yn("hypo", "Hypoglycémie sévère", s => s.severes > 0, "s.inf54");
  yn("insuline", "Insuline", s => s.insuline, "s.insuline_sejour");
  yn("ado", "Antidiabétique non insulinique", s => s.ado, "s.antidiabetique_oral");
  const k = v("classe");
  if (k !== "Toutes") r.push([`sous ${{ metformine: "metformine", sulfamide: "sulfamide", idpp4: "iDPP-4" }[k]}`, s => aClasse(s, k), `list_contains(d.classes, '${k}')`]);
  yn("hba1c", "HbA1c récente", s => s.hba1c, "s.hba1c_disponible");
  const c = v("complication");
  if (c === "au moins une") r.push(["au moins une complication", s => (s.complications || []).length > 0, "len(d.complications) > 0"]);
  else if (c !== "Toutes") r.push([COMPLICATIONS[c].toLowerCase(), s => (s.complications || []).includes(c), `list_contains(d.complications, '${c}')`]);
  yn("mrc", "Maladie rénale", s => s.mrc, "d.maladie_renale");
  yn("obesite", "Situation d'obésité", s => s.imc >= 30 && s.imc < 100, "t.imc >= 30 AND t.imc < 100");
  if (v("langue") !== "Toutes") r.push([`langue ${v("langue")}`, s => (s.langue === "ENGLISH") === (v("langue") === "anglais"), `d.langue ${v("langue") === "anglais" ? "=" : "IS DISTINCT FROM"} 'ENGLISH'`]);
  yn("deces", "Décès à l'hôpital", s => s.deces, "EXISTS (SELECT 1 FROM omop.death x WHERE x.person_id = v.person_id\n       AND x.death_datetime BETWEEN v.visit_start_datetime AND v.visit_end_datetime + INTERVAL 1 DAY)");
  return r;
}

function cohorte() {
  const r = criteresActifs();
  let l = S;
  const etapes = [["Tous les séjours", S.length]];
  r.forEach(([lib, f]) => { l = l.filter(f); etapes.push([lib, l.length]); });
  const np = new Set(l.map(s => s.patient)).size;
  $("#resultat-cohorte").innerHTML = `<div><b>${eff(l.length)}</b> séjours</div><div><b>${eff(np)}</b> patients</div><span class="note">sur ${S.length} séjours et ${new Set(S.map(s => s.patient)).size} patients</span>`;
  $("#attrition").innerHTML = etapes.map(([lib, n], i) => `<div class="pas"><span>${i ? "+ " : ""}${lib}</span><i><em style="width:${Math.max(petit(n) ? 0 : 1.5, 100 * n / S.length)}%"></em></i><b>${eff(n)}</b></div>`).join("");
  $("#sql-cohorte").textContent = `SELECT count(*) AS sejours, count(DISTINCT v.person_id) AS patients\nFROM omop.visit_occurrence v\nJOIN omop.person p USING (person_id)\nJOIN theme.sejour s USING (visit_occurrence_id)\nLEFT JOIN theme.diabete d USING (visit_occurrence_id)\nLEFT JOIN theme.patient t USING (person_id)` +
    (r.length ? `\nWHERE ${r.map(x => x[2]).join("\n  AND ")}` : "") + ";";
  const histo = (cible, champ, pas, titre, fmt) => dessiner(cible, { width: largeur(cible, 60), height: 120, data: { values: l.filter(s => s[champ] != null).map(s => ({ x: s[champ] })) },
    transform: [{ bin: { step: pas }, field: "x", as: ["x0", "x1"] }, { aggregate: [{ op: "count", as: "n" }], groupby: ["x0", "x1"] }],
    mark: { type: "bar", color: C.bleu, cornerRadiusTopLeft: 2, cornerRadiusTopRight: 2 },
    encoding: { x: { field: "x0", type: "quantitative", bin: { binned: true, step: pas }, title: titre, axis: { format: fmt } }, x2: { field: "x1" }, y: { field: "n", type: "quantitative", title: null, axis: { tickMinStep: 1 } },
      tooltip: [{ field: "x0", title: "À partir de", format: fmt }, { field: "n", title: "Séjours" }] } });
  $("#fig-ages").closest(".grille").hidden = petit(l.length) || !l.length;
  if (!petit(l.length) && l.length) { histo("#fig-ages", "age", 10, "Âge (ans)", "d"); histo("#fig-gmax", "gmax", 0.5, "Glycémie maximale (g/L)", ",.1f"); }
  $("#table-cohorte").innerHTML = petit(l.length) ? `<tbody><tr><td class="petit">Moins de 5 séjours&nbsp;: la liste est masquée, comme dans un entrepôt hospitalier.</td></tr></tbody>` :
    `<thead><tr><th>Patient · séjour</th><th>Âge, sexe</th><th>Terrain</th><th class="num">Glycémie max</th><th>Traitement</th><th>Audit</th></tr></thead><tbody>` +
    l.slice(0, 60).map(s => `<tr class="clic" data-p="${s.patient}" data-r="${s.rang}"><td><b>${s.patient}</b> <span class="petit">séjour ${s.rang}/${s.sejours}</span></td><td>${s.age} ans, ${s.sexe}</td><td>${terrain(s)}</td>
      <td class="num">${gl(s.gmax)}</td><td><div class="puces">${traitements(s)}</div></td><td><div class="puces">${s.alertes.map(puceAlerte).join("")}</div></td></tr>`).join("") +
    (l.length > 60 ? `<tr><td colspan="6" class="petit">… et ${l.length - 60} autres séjours</td></tr>` : "") + "</tbody>";
  $("#table-cohorte").querySelectorAll("tr.clic").forEach(tr => tr.onclick = () => location.hash = `#dossier/${tr.dataset.p}/${tr.dataset.r}`);
}

const DOMAINES = { biologie: "Biologie", medicament: "Médicaments", race: "Origine déclarée", ethnie: "Ethnie", langue: "Langue", unite: "Unités", voie: "Voies d'administration",
  service: "Services", reanimation: "Réanimation", omr: "Mesures de consultation", nutrition: "Nutrition", sexe: "Sexe" };
const SOURCES = { patients: ["Patients", "sexe, âge, décès"], admissions: ["Hospitalisations", "entrée, sortie, arrivée aux urgences, langue"],
  icustays: ["Séjours en réanimation", "entrée et sortie de réanimation"], services: ["Services", "les services successifs du séjour"],
  diagnoses_icd: ["Diagnostics", "codes CIM-9 et CIM-10 du séjour"], labevents: ["Biologie du laboratoire", "toutes les analyses : glycémie, HbA1c, rein, lipides"],
  prescriptions: ["Prescriptions", "médicaments prescrits, codes NDC"], chartevents: ["Feuille de réanimation", "5 items sur 1 318 : glycémie capillaire, 2 glycémies, poids, taille"],
  emar: ["Administrations en service (eMAR)", "insulines, antidiabétiques, resucrage : ce qui a été donné"], inputevents: ["Perfusions de réanimation", "insuline intraveineuse, nutrition"],
  pharmacy: ["Pharmacie", "une colonne utile : la fréquence, pour « si besoin »"], omr: ["Mesures de consultation", "poids, taille, IMC, pression artérielle"],
  transfers: ["Mouvements", "les passages aux urgences sans hospitalisation"] };
const ECARTEES = [["Dictionnaires de codes", "remplacés par les vocabulaires standard", ["d_icd_diagnoses", "d_icd_procedures", "d_hcpcs", "d_labitems"]],
  ["Facturation", "groupes et actes facturés", ["drgcodes", "hcpcsevents"]],
  ["Hors sujet", "actes, microbiologie, diurèse, dates et ingrédients des perfusions", ["procedures_icd", "microbiologyevents", "outputevents", "procedureevents", "datetimeevents", "ingredientevents"]],
  ["Doublons", "saisie des ordonnances, détail des administrations", ["poe", "poe_detail", "emar_detail"]], ["Identifiants", "soignants et prescripteurs", ["provider", "caregiver"]]];

function sources() {
  const V = Object.fromEntries(D.volumetrie.map(v => [v[1], v])), ordre = Object.keys(SOURCES);
  const entiere = ordre.filter(t => V[t][5] === "tout"), partie = ordre.filter(t => V[t][5] !== "tout"), ec = D.volumetrie.filter(v => v[5] === "écartée");
  const ligne = (t, mini) => { const v = V[t], [lib, quoi] = SOURCES[t];
    return `<li><div class="src-t"><b>${lib}</b><code>${t}</code></div><span class="petit">${quoi}</span>
      ${mini ? `<div class="src-mini"><i><em style="width:${Math.max(1.5, 100 * v[6] / v[2])}%"></em></i><span>${fr.format(v[6])} lignes sur ${fr.format(v[2])}</span></div>` : `<span class="src-n">${fr.format(v[2])} lignes</span>`}</li>`; };
  const utiles = somme(D.volumetrie.filter(v => v[5] !== "écartée"), v => v[6]), total = somme(D.volumetrie, v => v[2]);
  $("#sources").innerHTML = `<div class="carte src" style="--c:var(--encre)"><h3>Gardées entières <span class="n">${entiere.length}</span></h3><p class="note">Chaque ligne sert&nbsp;: tous les patients, tous les séjours, toute la biologie.</p><ul>${entiere.map(t => ligne(t)).join("")}</ul></div>
    <div class="carte src" style="--c:var(--vert)"><h3>Gardées en partie <span class="n">${partie.length}</span></h3><p class="note">Seulement les lignes ou les colonnes du thème.</p><ul>${partie.map(t => ligne(t, true)).join("")}</ul></div>
    <div class="carte src" style="--c:#9aa1ad"><h3>Écartées <span class="n">${ec.length}</span></h3><p class="note">Aucune question n'en a besoin.</p><ul>${ECARTEES.map(([lib, quoi, t]) =>
      `<li><div class="src-t"><b>${lib}</b></div><span class="petit">${quoi}</span><div class="src-codes">${t.map(x => `<code>${x}</code>`).join(" ")}</div></li>`).join("")}</ul>
      <p class="src-total"><b>${fr.format(utiles)}</b> lignes utiles sur ${fr.format(total)}</p></div>`;
  $("#dictionnaire").innerHTML = `<code>d_items</code>, ${fr.format(V.d_items[2])} lignes&nbsp;: le libellé, la catégorie et l'unité de chaque item de réanimation (225664 = «&nbsp;Glucose finger stick&nbsp;»). Il sert à choisir les 5 items de la feuille de réanimation&nbsp;; il ne remplit pas OMOP.`;
  const MOIS = { JAN: "janvier", FEB: "février", MAR: "mars", APR: "avril", MAY: "mai", JUN: "juin", JUL: "juillet", AUG: "août", SEP: "septembre", OCT: "octobre", NOV: "novembre", DEC: "décembre" };
  const [, j, m, a] = D.meta.vocabulaire.match(/(\d+)-(\w{3})-(\d{2})/) || [];
  $("#vocabulaires").innerHTML = `Téléchargés d'Athena (OHDSI), version du ${j ? `${+j} ${MOIS[m]} 20${a}` : D.meta.vocabulaire}&nbsp;: SNOMED pour les diagnostics, LOINC pour la biologie et les mesures, RxNorm pour les médicaments, UCUM pour les unités, avec les codes sources CIM-9, CIM-10, NDC et la classification ATC. L'entrepôt garde ${fr.format(D.meta.concepts)} concepts&nbsp;: ceux que les données utilisent, et leurs ancêtres.`;
}

let alDomaine = "biologie", alStatut = null;
const RANG_AL = { valide: 0, repris_ohdsi: 0, ambigu: 1, regroupement_local: 2, non_aligne: 3, ecarte: 4 };

function voies() {
  const q = Object.fromEntries(D.qualite.map(x => [x[1], x[2]])), [n, , , via] = D.auto.prescriptions, [it, itok] = D.auto.biologie;
  const voie = (rang, sur, titre, c, quoi, chiffres) => `<div class="voie2" style="--c:var(--${c})"><div class="ve-tete"><span class="rang">${rang}</span>${sur}</div><h3>${titre}</h3><p class="note">${quoi}</p>
    <div class="voie-chiffres">${chiffres.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join("")}</div></div>`;
  $("#voies").innerHTML = voie(1, "Automatique", "Les correspondances d'Athena", "encre", "Codes d'un vocabulaire international&nbsp;: la relation «&nbsp;Maps to&nbsp;» existe déjà.",
      [[`${fr.format(q["% diagnostics avec concept standard"])}&nbsp;%`, "des diagnostics&nbsp;: CIM-9 et CIM-10 → SNOMED"], [`${fr.format(Math.round(1000 * via / n) / 10)}&nbsp;%`, "des prescriptions&nbsp;: NDC → RxNorm"]])
    + '<div class="voie-puis">puis</div>'
    + voie(2, "À la main", "Nos alignements, prioritaires", "vert", "Les codes propres à MIMIC qu'utilisent nos indicateurs&nbsp;: analyses et items du diabète, médicaments, unités, voies, démographie, services.",
      [[D.alignes.length, "termes examinés un à un"], [q["Termes alignés"], `alignés, vérifiés dans Athena à chaque construction`]])
    + '<div class="voie-puis">puis</div>'
    + voie(3, "Réutilisée", "La table OHDSI de MIMIC-IV", "gris", "Le reste de la biologie, hors thème&nbsp;: la communauté OHDSI l'a déjà aligné sur LOINC&nbsp;; on reprend sa table, relue, plutôt que de tout refaire.",
      [[`${fr.format(itok)} sur ${fr.format(it)}`, "analyses alignées"], [`${fr.format(q["% lignes de biologie avec concept standard"])}&nbsp;%`, "des résultats de biologie"]])
    + `<div class="voie-sinon"><b>Sinon</b><span>concept 0&nbsp;: le code d'origine reste dans la ligne, interrogeable.</span></div>`;
  $("#n-termes").textContent = D.alignes.length;
  const nb = f => D.alignes.filter(f).length, doms = Object.entries(D.alignes.reduce((a, x) => (a[x[0]] = (a[x[0]] ?? 0) + 1, a), {})).sort((a, b) => b[1] - a[1]);
  $("#termes-domaines").innerHTML = `<div class="td-tete"><b>Les ${D.alignes.length} termes alignés à la main</b><span><i class="ok"></i>${nb(a => ["valide", "repris_ohdsi", "ambigu"].includes(a[8]))} alignés <i class="loc"></i>${nb(a => a[8] === "regroupement_local")} regroupés localement <i class="non"></i>${nb(a => ["ecarte", "non_aligne"].includes(a[8]))} sans équivalent ou écartés</span></div>
    <div class="puces">${doms.map(([d, k]) => `<button class="puce" data-dom="${d}">${DOMAINES[d] ?? d} <b>${k}</b></button>`).join("")}</div>`;
  $("#termes-domaines").querySelectorAll("button[data-dom]").forEach(b => b.onclick = () => { alDomaine = b.dataset.dom; alStatut = null; alignements(); const d = $("details.termes"); d.open = true; d.scrollIntoView({ behavior: "smooth", block: "start" }); });
}

function alignements() {
  const doms = [...new Set(D.alignes.map(a => a[0]))].sort((a, b) => D.alignes.filter(x => x[0] === b).length - D.alignes.filter(x => x[0] === a).length);
  const dom = D.alignes.filter(a => alDomaine === "tous" || a[0] === alDomaine).sort((a, b) => (RANG_AL[a[8]] ?? 5) - (RANG_AL[b[8]] ?? 5));
  const vis = dom.filter(a => !alStatut || a[8] === alStatut), statuts = Object.entries(STATUT_AL).filter(([k]) => dom.some(a => a[8] === k));
  const el = $("#alignements");
  el.innerHTML = `<p class="note" style="margin-top:10px">Aligné&nbsp;: concept exact, plus large ou plus étroit · ambigu&nbsp;: aligné, mais imprécis · non aligné&nbsp;: aucun concept adapté · écarté&nbsp;: volontairement non chargé · regroupé&nbsp;: regroupement local, sans concept standard.</p>
    <div class="puces" style="margin:10px 0 6px">${[["tous", "Tous", D.alignes.length], ...doms.map(d => [d, DOMAINES[d] ?? d, D.alignes.filter(a => a[0] === d).length])].map(([k, lib, nb]) =>
      `<button class="puce" data-d="${k}" aria-pressed="${alDomaine === k}">${lib} (${nb})</button>`).join("")}</div>
    <div class="puces" style="margin:0 0 12px"><button class="puce" data-s="" aria-pressed="${!alStatut}">Tous statuts</button>${statuts.map(([k, [lib]]) =>
      `<button class="puce" data-s="${k}" aria-pressed="${alStatut === k}">${lib} (${dom.filter(a => a[8] === k).length})</button>`).join("")}</div>
    <div class="tableau"><table class="alignes"><thead><tr><th>Source</th><th>Concept standard</th><th>Statut et justification</th></tr></thead><tbody>${vis.map(([d, code, lib, voc, cc, cid, nom, eq, st, just]) =>
      `<tr><td><span class="code">${echapper(code)}</span>${lib && lib !== code ? `<br><span class="petit">${echapper(lib)}</span>` : ""}${alDomaine === "tous" ? `<br><span class="petit">${DOMAINES[d] ?? d}</span>` : ""}</td>
      <td>${cid ? `<span class="code">${echapper(voc || "")} ${echapper(cc || "")}</span><br>${echapper(nom || "")}${eq && eq !== "exacte" ? ` <span class="petit">(${eq.replace("_", " ")})</span>` : ""}` : '<span class="petit">concept 0</span>'}</td>
      <td><span class="puce ${STATUT_AL[st]?.[1] ?? "neutre"}">${STATUT_AL[st]?.[0] ?? st}</span><div class="petit" style="margin-top:4px;max-width:34em">${echapper(just || "")}</div></td></tr>`).join("")}</tbody></table></div>
    <details style="margin-top:14px"><summary class="petit">Exemple&nbsp;: d'un code NDC au concept RxNorm, puis à la classe ATC</summary><img class="schema-img" src="ndc_rxnorm_atc.png" alt="Un code NDC en trois segments (laboratoire, produit, conditionnement), relié par Maps to au concept RxNorm, puis à l'ingrédient et aux classes ATC"></details>`;
  el.querySelectorAll("button[data-d]").forEach(b => b.onclick = () => { alDomaine = b.dataset.d; alStatut = null; alignements(); });
  el.querySelectorAll("button[data-s]").forEach(b => b.onclick = () => { alStatut = b.dataset.s || null; alignements(); });
}

const CATEGORIES = { "Conformité": ["Toutes les données sont-elles arrivées&nbsp;?", "encre"], "Complétude": ["Les codes ont-ils un concept standard&nbsp;?", "encre"],
  "Plausibilité": ["Les valeurs sont-elles crédibles&nbsp;?", "encre"], "Alignements": ["Nos alignements tiennent-ils&nbsp;?", "encre"] };
function qualite() {
  const Q = D.qualite, n = s => Q.filter(x => x[4] === s).length;
  const icone = st => st === "OK" ? '<i class="q-ok">✓</i>' : st === "ALERTE" ? '<i class="q-alerte">!</i>' : '<i class="q-info">i</i>';
  $("#n-controles").textContent = Q.length;
  $("#qualite").innerHTML = `<div class="q-bilan"><span><i class="q-ok">✓</i>${n("OK")} conformes</span><span><i class="q-alerte">!</i>${n("ALERTE")} alerte&nbsp;: un IMC aberrant (4&nbsp;649 kg/m²), gardé mais exclu des indicateurs</span><span><i class="q-info">i</i>${n("information")} pour information</span></div>` +
    Object.entries(CATEGORIES).map(([cat, [question, c]]) => `<div class="q-cat" style="--c:var(--${c})"><div class="q-tete"><b>${cat}</b><span>${question}</span></div>${Q.filter(x => x[0] === cat).map(([, nom, v, att, st]) =>
      `<div class="q-ligne ${st === "ALERTE" ? "alerte" : ""}">${icone(st)}<span>${echapper(nom)}</span><b>${v == null ? "—" : fr.format(v)}</b><small>${att === "information" ? "info" : echapper(att)}</small></div>`).join("")}</div>`).join("");
}

function requetes() {
  const R = Object.fromEntries(D.requetes.map(r => [r.id, r])), v = (id, motif, col = 1) => (R[id].lignes.find(l => String(l[0]).includes(motif)) || [])[col];
  const carteQ = (id, usage, question, src, std, change) => `<div class="carte req2"><span class="surtitre">${usage}</span><h3>${question}</h3>
    <div class="req-duo"><div class="req-src"><span>Codes sources</span><b>${src[0]}</b><small>${src[1]}</small></div><div class="req-std"><span>Concepts standard</span><b>${std[0]}</b><small>${std[1]}</small></div></div>
    <p class="req-change">${change}</p><details><summary>Voir les deux requêtes SQL</summary><pre class="code">${echapper(R[id].sql)}</pre></details></div>`;
  const doublons = v("q2_glycemies", "Sources") - v("q2_glycemies", "OMOP"), manques = v("q1_diabete", "énumérés") - v("q1_diabete", "CIM-10 seuls");
  const libs = v("q3_insuline", "texte", 2);
  $("#requetes").innerHTML =
    carteQ("q1_diabete", "Dépistage et suivi du diabète", "Qui est diabétique&nbsp;?", [v("q1_diabete", "CIM-10 seuls"), "patients en CIM-10 seule&nbsp;; il faut énumérer aussi les codes CIM-9 (250…) pour en trouver " + v("q1_diabete", "énumérés")],
      [v("q1_diabete", "Concept"), "patients avec «&nbsp;Diabetes mellitus&nbsp;» et ses descendants, en une seule condition"],
      `La CIM-10 seule perd <b>${manques} patients sur ${v("q1_diabete", "énumérés")}</b>&nbsp;: ceux codés en CIM-9, avant octobre 2015.`)
    + carteQ("q2_glycemies", "Hypoglycémies et hyperglycémies", "Quelles glycémies&nbsp;?", [fr.format(v("q2_glycemies", "Sources")), "mesures&nbsp;: 5 numéros d'items, dans 2 tables"],
      [fr.format(v("q2_glycemies", "OMOP")), "mesures&nbsp;: 3 concepts LOINC, sans doublon"],
      `Sans l'entrepôt, <b>${fr.format(doublons)} glycémies</b> recopiées du laboratoire vers la réanimation compteraient deux fois.`)
    + carteQ("q3_insuline", "Qualité et sécurité du traitement", "Qui reçoit de l'insuline&nbsp;?", [v("q3_insuline", "texte"), "patients&nbsp;: recherche des mots «&nbsp;insulin&nbsp;» et «&nbsp;humalog&nbsp;»"],
      [v("q3_insuline", "ATC"), "patients&nbsp;: classe ATC A10A, toutes les insulines"],
      `Même effectif ici, mais la recherche de texte dépend des marques connues (NovoLog, Lantus, Levemir échapperaient ailleurs) et ramène ${libs ? `<i>${echapper(libs)}</i>` : "des libellés hors sujet"}.`);
  $("#requetes-cliniques").innerHTML = D.requetes.slice(3).map((r, i) => `<h4 class="titre-detail">Q${i + 4}. ${r.titre}</h4><p class="note">${r.phrase}</p><pre class="code">${echapper(r.sql)}</pre>`).join("");
}

const SECTIONS_E = [["e-vue", "Vue d'ensemble"], ["e-sources", "1 · Sources"], ["e-regles", "2 · Transformation"], ["e-alignements", "3 · Alignement terminologique"],
  ["e-qualite", "4 · Qualité"], ["e-requetes", "5 · Interrogation"]];
const defiler = (id, comportement = "smooth") => document.getElementById(id)?.scrollIntoView({ behavior: comportement, block: "start" });

function conclusion() {
  const q = Object.fromEntries(D.requetes.map(r => [r.id, r.lignes])), manque = q.q1_diabete[3][1] - q.q1_diabete[1][1], doublons = q.q2_glycemies[0][1] - q.q2_glycemies[1][1];
  const s250 = S.filter(s => s.sup250), s200 = S.filter(s => s.sup200), dep = S.filter(s => s.alertes.includes("diabète à dépister"));
  const taux = (g, f) => { const k = g.filter(f).length; return petit(k) ? `moins de 5 séjours sur ${g.length}` : `${pct(k, g.length)} (${k} sur ${g.length})`; };
  const bloc = (sur, titre, coul, items) => `<div class="carte voie" style="--c:${coul}"><span class="surtitre">${sur}</span><h3>${titre}</h3><ul class="liste">${items.map(i => `<li>${i}</li>`).join("")}</ul></div>`;
  const sev = S.filter(s => s.severes), crit = S.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado), dia = S.filter(estDiabetique);
  const P40 = dernierSejour().filter(s => estDiabetique(s) && s.age >= 40);
  $("#conclusions").innerHTML = bloc("Méthode", "Ce que la standardisation apporte", C.encre, [
      `Elle réunit CIM-9 et CIM-10&nbsp;: une requête en CIM-10 seule manque ${manque} patients diabétiques sur ${q.q1_diabete[3][1]}.`,
      `Elle applique une fois pour toutes le dédoublonnage&nbsp;: ${fr.format(doublons)} glycémies recopiées du laboratoire écartées.`,
      "Elle rend les requêtes indépendantes des libellés locaux&nbsp;: une classe ATC remplace la liste des insulines, et la requête tourne sur toute base OMOP."])
    + bloc("Clinique", "Ce que l'entrepôt mesure", C.vert, [
      `Hypoglycémies sévères resucrées dans l'heure&nbsp;: ${eff(somme(S, s => s.severes_resucrees))} sur ${somme(S, s => s.severes)}, alors qu'un protocole était prévu dans ${eff(sev.filter(s => s.protocole).length)} des ${sev.length} séjours.`,
      `Insuline dans les 6 h d'une glycémie ≥ 2,5 g/L&nbsp;: ${taux(s250, s => s.insuline_6h)}.`,
      `${eff(crit.length)} séjours avec une glycémie du matin ≥ 1,26 g/L ou une HbA1c ≥ 6,5 % restent sans traitement&nbsp;; ${eff(dep.length)} séjours sans diabète connu relèvent d'un dépistage.`,
      `HbA1c récente dans ${taux(dia, s => s.hba1c)} des séjours de diabétiques&nbsp;; statine chez ${eff(P40.filter(s => aClasse(s, "statine")).length)} des ${P40.length} diabétiques de 40 ans et plus.`])
    + bloc("Limites et suite", "Ce que les données ne voient pas", C.clair, [
      "Hors réanimation, ni glycémie capillaire ni resucrage oral dans MIMIC&nbsp;: un trou de données, pas un défaut de soin.",
      "Des alignements faits par un seul clinicien, à relire de façon croisée&nbsp;; des données américaines (un entrepôt français partirait du PMSI et des codes CIP et UCD).",
      "Suite&nbsp;: les outils d'OHDSI (Achilles, Data Quality Dashboard, ATLAS), d'autres bases OMOP et, avec les équipes, des alertes en temps réel dans le dossier patient."]);
}

const DOM_TABLE = { patients: ["sexe"], admissions: ["race", "ethnie", "langue"], services: ["service"], labevents: ["biologie", "unite"], chartevents: ["reanimation"],
  omr: ["omr"], prescriptions: ["medicament", "voie"], emar: ["medicament"], inputevents: ["nutrition", "medicament"] };
const STATUTS_EMAR = { Administered: "administrée", "Not Given per Sliding Scale": "non donnée : glycémie sous le seuil de l'échelle", "Not Given": "non donnée",
  Confirmed: "confirmée", Started: "perfusion débutée", "Hold Dose": "dose suspendue", "in Other Location": "notée dans un autre service", "Delayed Administered": "administrée en retard",
  "Stopped - Unscheduled": "arrêtée hors programme", "Administered in Other Location": "administrée dans un autre service", Stopped: "arrêtée", "(vide)": "sans statut" };
const STATUT_AL = { valide: ["aligné", "bon"], repris_ohdsi: ["aligné (OHDSI)", "bon"], ambigu: ["ambigu", "attention"], non_aligne: ["non aligné", "alerte"],
  ecarte: ["écarté", "neutre"], regroupement_local: ["regroupé", "info"] };
const CIBLES = ["PERSON", "DEATH", "VISIT_OCCURRENCE", "OBSERVATION_PERIOD", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"];
const COUL_CIBLE = Object.fromEntries(["PERSON", "DEATH", "VISIT_OCCURRENCE", "OBSERVATION_PERIOD", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"].map(c => [c, C.encre]));
let selection = { t: "labevents" };
const VOCABULAIRE = { patients: "Sexe aligné sur le vocabulaire Gender d'OMOP.", admissions: "Langue alignée sur LOINC&nbsp;; origine (race, ethnie) écartée par minimisation.",
  services: "Services regroupés localement en médecine ou chirurgie&nbsp;: pas de concept standard.", diagnoses_icd: "CIM-9 et CIM-10 → SNOMED par les correspondances d'Athena (section 3).",
  labevents: "Analyses du thème alignées à la main sur LOINC, les autres par la table OHDSI&nbsp;; unités vers UCUM (section 3).", chartevents: "Les 5 items alignés à la main sur LOINC.",
  omr: "Les 5 mesures alignées à la main sur LOINC, unités converties.", prescriptions: "NDC → RxNorm par les correspondances d'Athena&nbsp;; libellés sans NDC et voies alignés à la main (section 3).",
  emar: "Libellés des médicaments du thème alignés à la main sur RxNorm.", inputevents: "Insulines alignées sur RxNorm, nutrition sur SNOMED." };

const CIBLES_FR = { PERSON: "le patient", DEATH: "le décès", VISIT_OCCURRENCE: "hospitalisations et urgences", OBSERVATION_PERIOD: "période observée",
  VISIT_DETAIL: "réanimation et services", CONDITION_OCCURRENCE: "diagnostics", OBSERVATION: "langue, antécédents, autres faits", MEASUREMENT: "biologie et mesures",
  DRUG_EXPOSURE: "prescriptions et administrations", PROCEDURE_OCCURRENCE: "actes et nutrition" };
const VOC_CIBLE = { PERSON: "Gender", VISIT_OCCURRENCE: "Visit", VISIT_DETAIL: "Visit", CONDITION_OCCURRENCE: "SNOMED", OBSERVATION: "SNOMED, LOINC",
  MEASUREMENT: "LOINC, UCUM", DRUG_EXPOSURE: "RxNorm", PROCEDURE_OCCURRENCE: "SNOMED" };

function schema() {
  const ordre = ["patients", "admissions", "transfers", "icustays", "services", "diagnoses_icd", "labevents", "chartevents", "omr", "prescriptions", "pharmacy", "emar", "inputevents"];
  const N = Object.fromEntries(D.omop.map(([t, n]) => [t.toUpperCase(), n]));
  const liens = [...new Set(D.riah.map(r => `${r[0].replace(".csv", "")}|${r[1].toUpperCase()}`))].map(l => l.split("|"));
  const W = 1000, h = 44, y0 = 30, n = Math.max(ordre.length, CIBLES.length), H = y0 + n * h + 6, xs = 262, xc = 640;
  const ys = i => y0 + i * h * (n / ordre.length) + h / 2, yc = j => y0 + j * h * (n / CIBLES.length) + h / 2;
  const sel = selection, on = ([s, c]) => sel.t ? s === sel.t : c === sel.c, police = 'font-family="Source Sans 3, system-ui, sans-serif"', mono = 'font-family="SFMono-Regular,Menlo,Consolas,monospace"';
  $("#schema").innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="sel" role="img" aria-label="Correspondances des tables de MIMIC vers les tables OMOP">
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
      ${VOC_CIBLE[c] ? `<text x="${W - 22}" y="${yc(j) + 12}" text-anchor="end" font-size="11" font-weight="700" fill="${COUL_CIBLE[c]}" ${police}>${VOC_CIBLE[c]}</text>` : ""}</g>`).join("")}
    <text x="10" y="16" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>MIMIC-IV · tables sources</text>
    <text x="${xc}" y="16" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>OMOP CDM 5.4 · lignes · vocabulaire standard</text></svg>
    <p class="petit" style="margin-top:8px">21 correspondances de tables et 84 de champs, spécifiées avec Rabbit-in-a-Hat (OHDSI). En pointillé&nbsp;: la fréquence de la pharmacie, rangée avec la prescription.</p>`;
  $("#schema").querySelectorAll(".noeud").forEach(g => {
    const choisir = () => { selection = g.dataset.t ? { t: g.dataset.t } : { c: g.dataset.c }; schema(); detailEtl(); };
    g.onclick = choisir; g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choisir(); } };
  });
}

function regles(lignes) {
  const parTable = {};
  lignes.forEach(([s, c, fs, fc, logique]) => {
    const g = parTable[`${s}|${c}`] ??= { s: s.replace(".csv", ""), c: c.toUpperCase(), table: "", champs: [] };
    if (fs) g.champs.push([fs, fc, logique]); else g.table = logique;
  });
  return Object.values(parTable).map(g => `<tr class="groupe-regle"><td colspan="3"><span class="code">${g.s}</span> → <span class="code" style="color:${COUL_CIBLE[g.c]}">${g.c}</span>${g.table ? `<div class="petit" style="margin-top:3px">${echapper(g.table)}</div>` : ""}</td></tr>` +
    g.champs.map(([fs, fc, l]) => `<tr><td class="code">${fs}</td><td class="code">→ ${fc}</td><td>${echapper(l) || '<span class="petit">recopié</span>'}</td></tr>`).join("")).join("");
}

function detailEtl() {
  const el = $("#detail-etl"), sel = selection;
  if (sel.c) {
    const lignes = D.riah.filter(r => r[1].toUpperCase() === sel.c);
    el.innerHTML = `<span class="surtitre">Table OMOP</span><h3 style="font-size:20px;margin:4px 0"><span class="code">${sel.c}</span> · ${CIBLES_FR[sel.c] ?? ""}</h3>
      <p class="note">Alimentée par ${[...new Set(lignes.map(r => r[0].replace(".csv", "")))].map(s => `${SOURCES[s]?.[0] ?? s} <span class="code">(${s})</span>`).join(", ")}&nbsp;; ${fr.format((D.omop.find(o => o[0].toUpperCase() === sel.c) || [0, 0])[1])} lignes dans l'entrepôt.</p>
      <h4 class="titre-detail">Règles de transformation</h4><div class="tableau"><table class="regles">${regles(lignes)}</table></div>`;
    return;
  }
  const t = sel.t, v = D.volumetrie.find(x => x[1] === t), lignes = D.riah.filter(r => r[0] === `${t}.csv`), doms = DOM_TABLE[t] || [];
  const al = D.alignes.filter(a => doms.includes(a[0]));
  const auto = { diagnoses_icd: () => { const d = D.auto.diagnostics, cible = { Condition: "CONDITION_OCCURRENCE", Observation: "OBSERVATION", Procedure: "PROCEDURE_OCCURRENCE", Measurement: "MEASUREMENT", Episode: "non chargé" };
      return `<p class="note">CIM-9-CM et CIM-10-CM → SNOMED CT par la relation «&nbsp;Maps to&nbsp;» d'Athena&nbsp;; le domaine du concept standard choisit la table.</p>
      <div class="tableau"><table><thead><tr><th>Domaine du concept standard</th><th>Table OMOP</th><th class="num">Lignes</th><th class="num">Codes</th></tr></thead><tbody>${d.map(([dom, n, c, z]) =>
        `<tr><td>${dom}</td><td class="code">${cible[dom] ?? dom}</td><td class="num">${fr.format(n)}${z ? `<span class="petit"> dont ${fr.format(z)} sans concept</span>` : ""}</td><td class="num">${fr.format(c)}</td></tr>`).join("")}</tbody></table></div>`; },
    emar: () => { const e = D.auto.emar, tot = somme(e, x => x[1]);
      return `<p class="note">L'eMAR est la traçabilité infirmière de l'administration, déployée à l'hôpital en 2011-2013 (rien avant)&nbsp;: l'infirmière scanne le code-barres du médicament et celui du bracelet du patient, puis note un statut. Statuts des ${fr.format(tot)} lignes d'insuline&nbsp;: seuls les statuts d'administration sont chargés dans DRUG_EXPOSURE.</p>
      <div class="tableau"><table><thead><tr><th>Statut eMAR</th><th>Sens</th><th class="num">Lignes</th><th>Entrepôt</th></tr></thead><tbody>${e.map(([s, n, ok]) =>
        `<tr><td class="code">${echapper(s)}</td><td>${STATUTS_EMAR[s.trim()] ?? ""}</td><td class="num">${fr.format(n)}</td><td><span class="puce ${ok ? "bon" : "neutre"}">${ok ? "chargé" : "non chargé"}</span></td></tr>`).join("")}</tbody></table></div>`; } };
  el.innerHTML = `<span class="surtitre">Table de MIMIC</span><h3 style="font-size:20px;margin:4px 0">${SOURCES[t]?.[0] ?? t} <span class="code petit">${t}</span></h3>
    <p class="note">${SOURCES[t]?.[1] ?? ""}${v ? ` · ${fr.format(v[2])} lignes, ${v[5] === "tout" ? "toutes gardées" : `${fr.format(v[6])} gardées`}` : ""}</p>
    <div class="detail-g"><div><h4 class="titre-detail">Règles de transformation <span class="petit">(Rabbit-in-a-Hat)</span></h4><div class="tableau"><table class="regles">${regles(lignes)}</table></div></div>
    <div>${auto[t] ? `<h4 class="titre-detail">${t === "emar" ? "Statuts de l'eMAR pour l'insuline" : "Le domaine du concept choisit la table"}</h4>${auto[t]()}` : ""}
    <h4 class="titre-detail">Vocabulaire</h4><p class="note">${VOCABULAIRE[t] ?? "Pas de terminologie à aligner&nbsp;: identifiants, dates et valeurs recopiés."}</p>
    ${al.length ? `<button class="puce" id="vers-alignements">Voir ses ${al.length} alignements faits à la main →</button>` : ""}</div></div>`;
  const vers = el.querySelector("#vers-alignements");
  if (vers) vers.onclick = () => { alDomaine = doms[0]; alStatut = null; $("details.termes").open = true; alignements(); defiler("e-alignements"); };
}

function carte() {
  $("#sommaire").innerHTML = SECTIONS_E.map(([id, lib]) => `<button class="puce" data-ancre="${id}">${lib}</button>`).join("");
  $("#sommaire").querySelectorAll("button").forEach(b => b.onclick = () => defiler(b.dataset.ancre));
  vueEnsemble("#vue-ensemble"); sources(); schema(); detailEtl(); couche(); voies(); alignements(); qualite(); requetes();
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
  if (caches.length) $("#fig-services").insertAdjacentHTML("beforeend", `<p class="petit">Masqués (moins de 5 séjours ou de 5 glycémies ≥ 2 g/L)&nbsp;: ${caches.map(l => l.code).join(", ")}. Trait pointillé&nbsp;: tous services confondus.</p>`);
  $("#table-services").innerHTML = `<thead><tr><th>Service</th><th>Secteur</th><th class="num">Séjours passés</th><th class="num">Glycémies</th><th class="num">dont réanimation</th><th class="num">Médiane (g/L)</th><th class="num">≥ 2 g/L</th><th class="num">≥ 2,5 g/L</th><th class="num">&lt; 0,54 g/L</th></tr></thead><tbody>` +
    L.map(l => `<tr><td>${l.lib}</td><td><span class="puce neutre">${l.secteur}</span></td><td class="num">${l.code ? eff(l.sej) : "—"}</td><td class="num">${eff(l.n)}</td><td class="num">${eff(l.nrea)}</td>
      <td class="num">${l.n && !petit(l.sg) ? gl(l.med) : "—"}</td><td class="num">${l.n ? (petit(l.n180) ? "< 5" : `${eff(l.n180)} (${pct(l.n180, l.n)})`) : "—"}</td><td class="num">${l.n ? (petit(l.n250) ? "< 5" : `${eff(l.n250)} (${pct(l.n250, l.n)})`) : "—"}</td>
      <td class="num">${l.n ? (petit(l.n54) ? "< 5" : `${eff(l.n54)} (${pct(l.n54, l.n)})`) : "—"}</td></tr>`).join("") + "</tbody>";
  const sect = ["médecine", "chirurgie"].map(f => { const g = S.filter(s => s.famille === f), pers = g.filter(s => s.sup250);
    return [f, g.length, g.filter(s => s.glycemies).length, g.filter(s => s.sup200).length, pers.length, pers.filter(s => s.insuline_6h).length,
            g.filter(s => s.alertes.includes("sans traitement")).length, g.filter(s => s.severes).length, g.filter(s => s.rea).length]; });
  const ligne = (lib, i, ref) => `<tr><td>${lib}</td>${sect.map(x => `<td class="num">${ref == null ? eff(x[i]) : petit(x[i]) ? "< 5" : `${eff(x[i])} <span class="petit">(${pct(x[i], x[ref])})</span>`}</td>`).join("")}</tr>`;
  $("#table-secteurs").innerHTML = `<thead><tr><th></th><th class="num">Médecine</th><th class="num">Chirurgie</th></tr></thead><tbody>` +
    ligne("Séjours", 1) + ligne("avec passage en réanimation", 8, 1) + ligne("avec au moins une glycémie", 2, 1) + ligne("avec une glycémie ≥ 2 g/L", 3, 2) +
    ligne("avec une glycémie ≥ 2,5 g/L", 4, 2) + ligne("insuline dans les 6 h", 5, 4) + ligne("critère de diabète sans traitement", 6, 1) + ligne("avec hypoglycémie sévère", 7, 2) + "</tbody>";
}

function apropos() {
  $("#meta").innerHTML = `MIMIC-IV Clinical Database Demo 2.2 (PhysioNet, licence ODbL) : 100 patients du Beth Israel Deaconess Medical Center (Boston), désidentifiés, dates décalées.
    Entrepôt OMOP CDM 5.4 construit le ${new Date(D.meta.construit).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}, vocabulaires Athena ${D.meta.vocabulaire}.
    Les petits effectifs (1 à 4) sont masqués dans les tableaux agrégés, comme dans un entrepôt hospitalier.`;
}

const PAGES = { accueil, indicateurs, audit, dossier, explorer, services, carte, conclusion, apropos };
const ALIAS = { demarche: "carte", glycemie: "indicateurs", diabete: "indicateurs", revoir: "audit" };
const ETAPES = [["accueil", null, "Introduction · le diabète à l'hôpital"], ["accueil", "a-usages", "Introduction · à quoi sert l'entrepôt"],
  ["carte", "e-vue", "L'entrepôt · vue d'ensemble"], ["carte", "e-sources", "1 · Les sources"], ["carte", "e-regles", "2 · La transformation vers OMOP"],
  ["carte", "e-alignements", "3 · L'alignement terminologique"], ["carte", "e-qualite", "4 · La qualité"], ["carte", "e-requetes", "5 · L'interrogation, standardisée ou non"],
  ["indicateurs/hypo", null, "Sécurité · les hypoglycémies sévères"], ["indicateurs/hyper", null, "Qualité · les hyperglycémies"],
  ["indicateurs/depistage", null, "Dépistage · le diabète méconnu"], ["indicateurs/diabete", null, "Suivi · le diabète au long cours"], ["audit", null, "Audit rétrospectif"],
  ["dossier/Pa5e048cc31/2", null, "Le dossier d'un patient"], ["explorer/recherche", null, "Recherche · une cohorte sans SQL"], ["conclusion", null, "Conclusion"]];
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
  const [brut = "accueil", ...args] = location.hash.slice(1).split("/").filter(Boolean), page = ALIAS[brut] ?? brut;
  const nom = PAGES[page] ? page : "accueil";
  document.querySelectorAll("main > section").forEach(s => s.hidden = s.id !== nom);
  document.querySelectorAll(".barre nav a").forEach(a => a.toggleAttribute("aria-current", a.getAttribute("href") === `#${nom}`));
  if (nom === "dossier" || args.length || !rendues.has(nom)) { PAGES[nom](...args.map(decodeURIComponent)); rendues.add(nom); }
  if (!args.length || nom !== pageAvant) scrollTo(0, 0);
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
    else if (e.key === "Escape") $("#projection").click();
  });
  $("#recherche").oninput = listePatients;
  addEventListener("hashchange", router);
  let attente;
  addEventListener("resize", () => { clearTimeout(attente); attente = setTimeout(() => { rendues.clear(); router(); }, 250); });
  router();
});
