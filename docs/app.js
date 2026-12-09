const C = { encre: "#0f1d3a", gris: "#5b6472", clair: "#8a93a1", ligne: "#e4e1da", piste: "#eef0f4", orange: "#d55e00", bleu: "#0072b2",
  ciel: "#56b4e9", ambre: "#e69f00", vert: "#009e73", rose: "#cc79a7", prune: "#8e4b80", ocre: "#9a7b1c", rea: "#eceef3", nutri: "#efe4cc" };
const fr = new Intl.NumberFormat("fr-FR");
const $ = s => document.querySelector(s);
const somme = (l, f) => l.reduce((a, x) => a + f(x), 0);
const echapper = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let D, S = [], rendues = new Set(), volet = "hypo", strate = "hopital", quiMaillon = null, quiFiltre = "a-traiter", quiGarde = new Set(), QUI = {};

const SEUIL = 3, petit = n => n > 0 && n < SEUIL, MASQUE = SEUIL === 2 ? "1" : SEUIL === 3 ? "1 ou 2" : `1 à ${SEUIL - 1}`;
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
const ORIGINES = { veineuse: C.encre, capillaire: "#8a93a1", "gaz du sang": "#c2c8d2" };
const DONNES = { "insuline rapide": "#f2c45c", "insuline basale": C.ambre, "insuline IV continue": "#8a5a00", "insuline pour hyperkaliémie": "#c2c8d2",
  resucrage: C.orange, "antidiabétique oral": C.bleu };
const LIGNES_FRISE = ["Insuline prescrite", "Protocole hypo", "Insuline donnée", "Resucrage donné", "Antidiabétique oral", "Nutrition", "Poids"];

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

const maillon = (m, k) => {
  const ouvert = quiMaillon === k, tag = m.qui ? "button" : "div";
  return `<${tag}${m.qui ? ` type="button" data-m="${k}" aria-expanded="${ouvert}"` : ""} class="maillon${m.ctx ? " ctx" : ""}${m.qui ? " clic" : ""}${ouvert ? " ouvert" : ""}">
  ${m.cat ? `<span class="m-cat">${m.cat}</span>` : ""}<span class="m-tete">${m.rang ? `<span class="m-rang">${m.rang}</span>` : ""}<span>${m.titre}</span></span>
  <b class="m-val">${m.val}${m.sur ? ` <small>${m.sur}</small>` : ""}</b><span class="m-det">${m.det}</span>
  ${m.ratio == null ? "" : `<span class="jauge"><i style="width:${Math.round(100 * m.ratio)}%"></i></span>`}${m.qui ? `<span class="m-voir">${ouvert ? "Masquer les patients ↑" : "Voir les patients ↓"}</span>` : ""}</${tag}>`;
};
function ouvrirQui(k) {
  quiMaillon = quiMaillon === k ? null : k; quiFiltre = QUI[k]?.info ? "tous" : "a-traiter"; quiGarde.clear(); rendreVolet();
  if (quiMaillon != null) $("#qui").scrollIntoView({ behavior: "smooth", block: "start" });
}
function phares(maillons, chaine = true) {
  maillons.forEach((m, i) => { if (m.qui) QUI[i] = m.qui; });
  $("#phares").innerHTML = `<div class="chaine${chaine ? "" : " libre"}" style="--n:${maillons.length}">${maillons.map((m, i) => maillon(m, String(i))).join("")}</div>`;
  $("#phares").querySelectorAll("[data-m]").forEach(b => b.onclick = () => ouvrirQui(b.dataset.m));
}
function rendreVolet() { QUI = {}; VOLETS[volet][3](); liste(QUI[quiMaillon]); }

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
  const el = $("#qui");
  el.hidden = !M;
  if (!M) return;
  const revoir = s => M.revoir ? !!M.revoir(s) : M.cols.some(c => c[2]?.(s)), fait = s => !!SUIVI[cleSuivi(s)]?.traitee;
  const n = { "a-traiter": M.lignes.filter(s => revoir(s) && !fait(s)).length, traitees: M.lignes.filter(s => revoir(s) && fait(s)).length, tous: M.lignes.length };
  const garde = s => quiFiltre === "tous" || quiGarde.has(s.id) || (revoir(s) && (quiFiltre === "traitees") === fait(s));
  const vis = M.lignes.filter(garde).sort((a, b) => revoir(b) - revoir(a) || (M.tri ? M.tri(a, b) : 0));
  const cols = [COL_PATIENT, COL_SERVICE, ["Caractéristiques du patient", s => caract(s, M.koTraitement?.(s))], ...M.cols];
  el.innerHTML = `<div class="qui-tete"><div><h3>${M.titre}</h3><span class="petit">${M.note}&nbsp;; un clic sur un patient ouvre le détail de son séjour.</span></div>
      <div class="seg" role="group" aria-label="Filtrer la liste">${FILTRES.map(([k, l]) => `<button type="button" data-f="${k}" aria-pressed="${quiFiltre === k}">${l} <b>${n[k]}</b></button>`).join("")}</div></div>
    <div class="tableau"><table class="t-qui"><thead><tr>${cols.map(([t]) => `<th>${t}</th>`).join("")}<th>Contacter le service</th><th>Suivi</th></tr></thead><tbody>${vis.map(s => {
      const k = SUIVI[cleSuivi(s)] || {}, ct = contact(s), r = revoir(s);
      return `<tr class="${r ? "a-revoir" : "sans-alerte"}${k.traitee ? " faite" : ""}" data-id="${s.id}">${cols.map(([, f, ko]) => `<td${ko?.(s) ? ' class="ko"' : ""}>${f(s)}</td>`).join("")}
        <td class="act"><div class="contacts"><button type="button" class="b-ecrire" data-act="ecrire">✉ Écrire</button><a class="b-tel" href="${tel(ct.inf)}" data-act="appel" title="Poste de soins, ${ct.nom}">☎ ${ct.inf}</a>${k.contact ? `<span class="journal">✓ ${k.contact.type === "message" ? "message envoyé" : "appel"} ${horodate(k.contact.t)}</span>` : ""}</div></td>
        <td class="act">${r ? `<button type="button" class="etat${k.traitee ? " ok" : ""}" data-act="etat" aria-pressed="${!!k.traitee}">${k.traitee ? "✓ Traitée" : "À traiter"}</button>${k.traitee ? `<span class="journal">${horodate(k.traitee)}</span>` : ""}` : '<span class="petit">rien à signaler</span>'}</td></tr>`; }).join("")
      || `<tr><td class="vide" colspan="${cols.length + 2}">${quiFiltre === "a-traiter" ? "Plus rien à traiter&nbsp;: toutes les alertes de cette liste ont été traitées." : "Aucune alerte traitée pour l'instant."}</td></tr>`}</tbody></table></div>
    <div class="qui-pied"><p class="petit legende-ko"><i></i>critère non rempli, à voir avec le service. Les contacts et les alertes traitées restent enregistrés dans ce navigateur.</p><button type="button" class="lien-btn" data-raz>Remettre le suivi à zéro</button></div>`;
  el.querySelectorAll(".seg button").forEach(b => b.onclick = () => { quiFiltre = b.dataset.f; quiGarde.clear(); liste(M); });
  el.querySelector("[data-raz]").onclick = () => { M.lignes.forEach(x => delete SUIVI[cleSuivi(x)]); sauverSuivi(); quiGarde.clear(); liste(M); };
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
  const quoi = s.severes > 1 ? `${s.severes} hypoglycémies sévères (jusqu'à ${gl(s.gmin)} g/L)${manque ? `, dont au moins une ${manque}` : ""}` : `une hypoglycémie sévère à ${gl(s.gmin)} g/L${manque ? `, ${manque}` : ""}`;
  return `${entete(s)}${quoi}.\n\nConduite à tenir : resucrer sans attendre (15 g de sucre par la bouche, ou glucosé à 30 % par voie veineuse si le patient ne peut pas avaler), recontrôler la glycémie 15 minutes après, puis rechercher la cause et réduire le traitement hypoglycémiant${sulfa70(s) ? " (ici, un sulfamide après 70 ans, à reconsidérer)" : ""}.${joint}${SIGNATURE}`;
};
const msgHyper = s => s.sup250 && !s.insuline_6h
  ? `${entete(s)}une glycémie à ${gl(s.gmax)} g/L sans insuline dans les 6 heures.\n\nPourriez-vous administrer de l'insuline sans attendre (insuline basale et doses de correction), rechercher une cétose (cétonémie capillaire) et des signes de décompensation : déshydratation, vomissements, troubles de la conscience ?${joint}${SIGNATURE}`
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

const C_HYPO = [["Hypoglycémie sévère", s => s.severes ? `<b>${gl(s.gmin)}&nbsp;g/L</b>${s.severes > 1 ? `<br><span class="petit">${s.severes} épisodes</span>` : ""}` : '<span class="petit">aucune</span>'],
  ["Protocole prévu", s => s.insuline ? oui(s.protocole) : '<span class="petit">sans insuline</span>', s => s.insuline && !s.protocole],
  ["Resucrée dans l'heure", s => s.severes ? partiel(s.severes_resucrees, s.severes, "oui", "non") : "—", s => s.severes > s.severes_resucrees],
  ["Recontrôlée dans l'heure", s => s.severes ? partiel(s.severes_controlees, s.severes, "oui", "non") : "—", s => s.severes > s.severes_controlees]];
const koSulfa = s => sulfa70(s) && "sulfamide après 70 ans";
const C_HYPER = [["Glycémie la plus haute", s => `<b>${gl(s.gmax)}&nbsp;g/L</b>${s.sup250 ? '<br><span class="petit">hyperglycémie majeure</span>' : ""}`],
  ["Traité pendant le séjour", s => s.insuline || s.ado ? `<span class="v-ok">✓ ${traitement(s)}</span>` : '<span class="v-ko"><i class="pt"></i>aucun traitement</span>', s => !s.insuline && !s.ado],
  ["Insuline dans les 6 h", s => s.sup250 ? oui(s.insuline_6h) : '<span class="petit">non concerné</span>', s => s.sup250 && !s.insuline_6h]];
const C_DEP = [["Glycémie ou HbA1c", s => [s.matin126 && `glycémie du matin ≥ 1,26&nbsp;g/L${s.matin126 > 1 ? `<br><span class="petit">${s.matin126} jours</span>` : ""}`, s.hba1c65 && "HbA1c ≥ 6,5&nbsp;%"].filter(Boolean).join("<br>")],
  ["Traitement antidiabétique", s => s.insuline || s.ado ? `<span class="v-ok">✓ ${traitement(s)}</span>` : '<span class="v-ko"><i class="pt"></i>aucun</span>', s => !s.insuline && !s.ado],
  ["HbA1c dosée", s => oui(s.hba1c), s => !s.hba1c && !s.insuline && !s.ado]];

function vHypo() {
  const avec = S.filter(s => s.glycemies), sev = S.filter(s => s.severes), ins = S.filter(s => s.insuline), prot = ins.filter(s => s.protocole);
  const n = somme(S, s => s.severes), res = somme(S, s => s.severes_resucrees), ctl = somme(S, s => s.severes_controlees), pSev = patientsDe(sev), parGmin = (a, b) => a.gmin - b.gmin;
  const base = { cols: C_HYPO, koTraitement: koSulfa, fiche: "hypoglycemie", message: msgHypo, tri: parGmin };
  phares([
    { rang: 1, ctx: true, titre: "Protocole hypoglycémie prévu", val: eff(prot.length), sur: `sur ${ins.length}`, det: `séjours sous insuline&nbsp;; ${eff(patientsDe(prot))} des ${patientsDe(ins)} patients sous insuline`, ratio: rat(prot.length, ins.length),
      qui: { ...base, titre: "Séjours sous insuline&nbsp;: le protocole de resucrage était-il prévu&nbsp;?", note: `${ins.length} séjours`, lignes: ins, revoir: s => !s.protocole, message: msgProtocole, tri: null } },
    { rang: 2, titre: "Hypoglycémies sévères", val: eff(n), sur: "&lt; 0,54 g/L", det: `dans ${eff(sev.length)} séjours sur ${fr.format(avec.length)} (${pct(sev.length, avec.length)})&nbsp;; chez ${eff(pSev)} patients sur ${patientsDe(avec)}`,
      qui: { ...base, titre: "Qui fait une hypoglycémie sévère, et a-t-elle été prise en charge&nbsp;?", note: `${sev.length} séjours, de la glycémie la plus basse à la moins basse`, lignes: sev, revoir: s => s.severes > s.severes_resucrees || s.severes > s.severes_controlees } },
    { rang: 3, titre: "Resucrées dans l'heure", val: eff(res), sur: `sur ${n}`, det: `${eff(patientsDe(sev.filter(s => s.severes_resucrees)))} patients sur ${pSev}, alors qu'un protocole était prévu dans ${eff(sev.filter(s => s.protocole).length)} des ${sev.length} séjours`, ratio: rat(res, n),
      qui: { ...base, titre: "Les hypoglycémies sévères ont-elles été resucrées dans l'heure&nbsp;?", note: `${sev.length} séjours`, lignes: sev, revoir: s => s.severes > s.severes_resucrees } },
    { rang: 4, titre: "Recontrôlées dans l'heure", val: eff(ctl), sur: `sur ${n}`, det: `${eff(patientsDe(sev.filter(s => s.severes_controlees)))} patients sur ${pSev}&nbsp;: une nouvelle glycémie dans l'heure`, ratio: rat(ctl, n),
      qui: { ...base, titre: "Les hypoglycémies sévères ont-elles été recontrôlées dans l'heure&nbsp;?", note: `${sev.length} séjours`, lignes: sev, revoir: s => s.severes > s.severes_controlees } }]);
}

function vHyper() {
  const avec = S.filter(s => s.glycemies), s250 = avec.filter(s => s.sup250), ins = s250.filter(s => s.insuline_6h), parGmax = (a, b) => b.gmax - a.gmax;
  const base = { cols: C_HYPER, fiche: "hyperglycemie", message: msgHyper, tri: parGmax };
  phares([
    { rang: 1, titre: "Hyperglycémie majeure ≥ 2,5 g/L", val: eff(s250.length), sur: `sur ${fr.format(avec.length)}`, det: `séjours avec au moins une glycémie (${pct(s250.length, avec.length)})&nbsp;; chez ${eff(patientsDe(s250))} patients sur ${patientsDe(avec)}`, ratio: rat(s250.length, avec.length),
      qui: { ...base, titre: "Qui fait une hyperglycémie majeure, et a-t-il reçu de l'insuline&nbsp;?", note: `${s250.length} séjours à ≥ 2,5&nbsp;g/L`, lignes: s250, revoir: s => !s.insuline_6h } },
    { rang: 2, titre: "Insuline dans les 6 heures", val: eff(ins.length), sur: `sur ${s250.length}`, det: `${pct(ins.length, s250.length)} des séjours à ≥ 2,5&nbsp;g/L&nbsp;; ${eff(patientsDe(ins))} patients sur ${patientsDe(s250)}`, ratio: rat(ins.length, s250.length),
      qui: { ...base, titre: "Une insuline dans les 6 heures après une glycémie ≥ 2,5&nbsp;g/L&nbsp;?", note: `${s250.length} séjours à ≥ 2,5&nbsp;g/L`, lignes: s250, revoir: s => !s.insuline_6h } }]);
}

const critereDepistage = s => s.matin126 >= 1 || s.hba1c65;
function vDepistage() {
  const avec = S.filter(s => s.glycemies), crit = avec.filter(critereDepistage), nt = crit.filter(s => !s.insuline && !s.ado), inc = nt.filter(s => !estDiabetique(s));
  const parMatin = (a, b) => estDiabetique(a) - estDiabetique(b) || b.matin126 - a.matin126, sansTt = s => !s.insuline && !s.ado;
  const base = { cols: C_DEP, fiche: "depistage", message: msgDepistage, tri: parMatin, revoir: sansTt };
  phares([
    { rang: 1, ctx: true, titre: "Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %", val: eff(crit.length), sur: `sur ${fr.format(avec.length)}`, det: `séjours avec au moins une glycémie (${pct(crit.length, avec.length)})&nbsp;; chez ${eff(patientsDe(crit))} patients`, ratio: rat(crit.length, avec.length),
      qui: { ...base, titre: "Glycémie du matin ≥ 1,26&nbsp;g/L ou HbA1c ≥ 6,5&nbsp;%&nbsp;: le patient est-il traité&nbsp;?", note: `${crit.length} séjours`, lignes: crit } },
    { rang: 2, titre: "Sans traitement antidiabétique", val: eff(nt.length), sur: `sur ${crit.length}`, det: `ni insuline ni antidiabétique oral pendant le séjour&nbsp;; chez ${eff(patientsDe(nt))} patients`, ratio: rat(nt.length, crit.length),
      qui: { ...base, titre: "Qui a ce critère sans traitement&nbsp;?", note: `${nt.length} séjours, sans diabète connu d'abord`, lignes: nt } },
    { rang: 3, titre: "dont sans diabète connu", val: eff(inc.length), sur: `sur ${nt.length}`, det: `un diabète méconnu possible, chez ${eff(patientsDe(inc))} patients&nbsp;: à confirmer par une HbA1c`, ratio: rat(inc.length, nt.length),
      qui: { ...base, titre: "Diabète méconnu possible&nbsp;: l'HbA1c a-t-elle été dosée&nbsp;?", note: `${inc.length} séjours`, lignes: inc } }]);
}

const INDIC_SEJOUR = [["hypo", "protocole hypo", s => s.insuline, s => s.protocole], ["hypo", "resucrage dans l'heure", s => s.severes > 0, s => s.severes_resucrees >= s.severes],
  ["hypo", "contrôle dans l'heure", s => s.severes > 0, s => s.severes_controlees >= s.severes], ["hypo", "sulfamide après 70 ans", s => sulfa70(s), () => false],
  ["hyper", "insuline 6 h (≥ 2,5 g/L)", s => s.sup250, s => s.insuline_6h],
  ["depistage", "traité (critère de diabète)", critereDepistage, s => s.insuline || s.ado], ["depistage", "HbA1c de dépistage", s => critereDepistage(s) && !estDiabetique(s), s => s.hba1c],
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
const kg = v => `${fr.format(Math.round(v))}&nbsp;kg`;
const mesuresDe = num => (D.frise.m[num] || []).map(([j, type, v, rea]) => ({ j, type, v, rea }));
const derniereA1c = s => { const h = D.frise.h[s.id] || []; return h.length ? h[h.length - 1] : null; };
const poidsAu = (s, P) => {
  const f = s.j0 + Math.max(s.duree, 0.5), pds = P.filter(x => x.type === "poids"), dedans = pds.filter(x => x.j >= s.j0 - 0.6 && x.j <= f + 0.6);
  if (dedans.length) return { v: dedans[0].v, txt: dedans[0].rea ? "pesée en réanimation" : "mesure de consultation du séjour" };
  const avant = pds.filter(x => x.j < s.j0 && s.j0 - x.j <= 365).pop();
  return avant ? { v: avant.v, txt: `consultation, ${dans(s.j0 - avant.j)} avant` } : null;
};
const ttDe = x => [x.insuline && "insuline", ...(x.classes || []).map(k => ADO[k]?.toLowerCase() ?? AUTRES_TT[k])].filter(Boolean);
function changements(s, a, P) {
  const l = [], hors = (x, y) => x.filter(k => !y.includes(k)), ps = poidsAu(s, P), pa = poidsAu(a, P), hs = derniereA1c(s), ha = derniereA1c(a);
  if (s.terrain !== a.terrain || s.type !== a.type) l.push(["neutre", libTerrain(s)]);
  hors(comorbidites(s), comorbidites(a)).forEach(k => l.push(["plus", k]));
  hors(ttDe(s), ttDe(a)).forEach(k => l.push(["plus", k]));
  hors(ttDe(a), ttDe(s)).forEach(k => l.push(["moins", k]));
  if (ps && pa && Math.abs(ps.v - pa.v) >= 1) l.push(["neutre", `poids ${kg(pa.v)} → ${kg(ps.v)}`]);
  if (hs && ha && hs[1] !== ha[1]) l.push(["neutre", `HbA1c ${fr.format(ha[1])} → ${fr.format(hs[1])}&nbsp;%`]);
  return l;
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
  const d = sej[sej.length - 1], P = mesuresDe(d.num), pds = P.filter(x => x.type === "poids"), hb = P.filter(x => x.type === "hba1c");
  const imc = sej.map(x => x.imc).find(v => v && v < 100), span = d.j0 + d.duree, deces = sej.find(x => x.deces), ko = sej.filter(nbKo).length;
  const co = [...new Set(sej.flatMap(comorbidites))].filter(k => k !== "situation d'obésité");
  const evol = (l, f) => l.length > 1 ? `${f(l[0].v)} → ${f(l[l.length - 1].v)} <span class="petit">en ${dans(l[l.length - 1].j - l[0].j)}</span>` : l.length ? f(l[0].v) : '<span class="petit">aucune mesure</span>';
  dossier = { sej, i: -1, P };
  $("#fiche").innerHTML = `<header class="dos-tete">
      <div class="dos-avatar" aria-hidden="true">${d.sexe === "F" ? "F" : "H"}<small>${d.num}</small></div>
      <div class="dos-id"><span class="dos-sur">Dossier patient · pseudonymisé</span>
        <h2>${nomPatient(d)} <span class="pseudo" title="Pseudonyme dans l'entrepôt">${d.patient}</span></h2>
        <p>${sej[0].sexe === "F" ? "Femme" : "Homme"}, ${sej[0].age}&nbsp;ans au premier séjour · ${sej.length} séjour${sej.length > 1 ? "s" : ""}${sej.length > 1 ? ` en ${dans(span)}` : ""}</p>
        <div class="dos-puces"><span>${libTerrain(d)}</span>${imc ? `<span class="${imc >= 30 ? "fort" : ""}">IMC ${fr.format(imc)}${imc >= 30 ? " · situation d'obésité" : ""}</span>` : ""}${co.map(k => `<span>${k}</span>`).join("")}${deces ? `<span class="deces">décès à l'hôpital, séjour ${deces.rang}</span>` : ""}</div></div>
      <dl class="dos-chiffres"><div><dt>Poids</dt><dd>${evol(pds, kg)}</dd></div><div><dt>HbA1c</dt><dd>${evol(hb, v => `${fr.format(v)}&nbsp;%`)}</dd></div>
        <div><dt>Indicateurs à revoir</dt><dd>${ko ? `${ko} séjour${ko > 1 ? "s" : ""} sur ${sej.length}` : "aucun"}</dd></div></dl></header>
    <section class="carte dos-histoire"><div class="dh-tete"><h3>Histoire du patient</h3>
        <p class="note">Chaque bloc est un séjour&nbsp;: cliquez dessus, ou passez de l'un à l'autre avec les flèches, le clavier (← →) ou en balayant.</p></div>
      <div class="dh-graphe"><button type="button" class="dh-fl" data-pas="-1" aria-label="Séjour précédent">‹</button><div class="fig" id="fig-parcours"></div><button type="button" class="dh-fl" data-pas="1" aria-label="Séjour suivant">›</button></div>
      <div class="legende" id="legende-parcours"></div></section>
    <nav class="sej-nav" id="sej-nav" aria-label="Séjours du patient"></nav>
    <div id="sej-corps"></div>`;
  $("#fiche").querySelectorAll(".dh-fl").forEach(b => b.onclick = () => allerSejour(dossier.i + +b.dataset.pas));
  $("#tiroir .tiroir-panneau").scrollTop = 0;
  parcours(sej, P, i);
  allerSejour(i);
}

function parcours(sej, P, i) {
  const pds = P.filter(x => x.type === "poids"), hb = P.filter(x => x.type === "hba1c"), fin = Math.max(...sej.map(s => s.j0 + s.duree));
  const j1 = Math.min(0, ...P.map(x => x.j)), j2 = Math.max(fin, ...P.map(x => x.j)), an = j2 - j1 > 540, mois = !an && j2 - j1 > 60, u = an ? 365.25 : mois ? 30.44 : 1;
  const X = j => Math.round(1000 * j / u) / 1000, pad = Math.max((j2 - j1) / u * 0.03, an ? 0.05 : 0.4), dom = [X(j1) - pad, X(j2) + pad], minW = (dom[1] - dom[0]) * 0.012;
  const bandes = sej.map(s => ({ rang: s.rang, x0: X(s.j0), x1: Math.max(X(s.j0 + s.duree), X(s.j0) + minW), lib: `${s.rang}`, quand: s.rang === 1 ? "premier séjour" : `${dans(s.j0)} après le premier`,
    service: `${nomService(s)}${s.rea ? ", réanimation" : ""}`, duree: `${fr.format(s.duree)} j`, alerte: nbKo(s) ? `${nbKo(s)} indicateur${nbKo(s) > 1 ? "s" : ""} à revoir` : "rien à revoir" }));
  let der = -1e9;
  bandes.forEach(b => { const px = (b.x0 - dom[0]) / (dom[1] - dom[0]) * largeur("#fig-parcours", 110); b.vis = px - der >= 18; if (b.vis) der = px; });
  const mes = l => l.map(x => ({ ...x, x: X(x.j), quand: x.j < 0 ? `${dans(-x.j)} avant le premier séjour` : x.j < 1 ? "au premier séjour" : `${dans(x.j)} après le premier séjour`, ou: x.rea ? "réanimation" : "consultation" }));
  const xe = { field: "x", type: "quantitative", scale: { domain: dom, nice: false } }, W = largeur("#fig-parcours", 110);
  const fond = h => ({ data: { values: bandes }, mark: { type: "rect", cursor: "pointer" }, encoding: { x: { field: "x0", type: "quantitative", scale: { domain: dom, nice: false }, axis: null, title: null }, x2: { field: "x1" },
    y: { datum: 0, type: "quantitative", scale: { domain: [0, 1] }, axis: null }, y2: { datum: h }, color: { condition: { test: "datum.rang === courant", value: "#fde5d4" }, value: "#eef0f4" } } });
  const pan = [{ width: W, height: 44, layer: [
      { data: { values: bandes }, mark: { type: "rect", cornerRadius: 5, cursor: "pointer" }, encoding: { x: { field: "x0", type: "quantitative", scale: { domain: dom, nice: false }, axis: null, title: null }, x2: { field: "x1" },
        y: { datum: 0.15, type: "quantitative", scale: { domain: [0, 1] }, axis: null }, y2: { datum: 0.62 },
        color: { condition: { test: "datum.rang === courant", value: C.orange }, value: C.encre }, opacity: { condition: { test: "datum.rang === courant", value: 1 }, value: 0.35 },
        tooltip: [{ field: "lib", title: "Séjour" }, { field: "quand", title: "Quand" }, { field: "service", title: "Service" }, { field: "duree", title: "Durée" }, { field: "alerte", title: "Indicateurs" }] } },
      { data: { values: bandes }, mark: { type: "text", dy: -2, fontSize: 11.5, fontWeight: 700, cursor: "pointer" }, encoding: { x: { field: "x0", type: "quantitative", scale: { domain: dom, nice: false } },
        y: { datum: 0.95, type: "quantitative", scale: { domain: [0, 1] } }, text: { condition: { test: "datum.rang === courant || datum.vis", field: "lib" }, value: "" }, color: { condition: { test: "datum.rang === courant", value: C.orange }, value: C.gris } } }] }];
  if (pds.length) pan.push({ width: W, height: 120, layer: [fond(1),
    { data: { values: mes(pds) }, layer: [{ mark: { type: "line", color: "#9aa3b2", strokeWidth: 1.6, interpolate: "monotone" } },
      { mark: { type: "point", filled: true, size: 46, stroke: "#fff", strokeWidth: 1 }, encoding: { color: { field: "ou", type: "nominal", scale: { domain: ["consultation", "réanimation"], range: [C.encre, C.orange] }, legend: null },
        tooltip: [{ field: "v", title: "Poids (kg)" }, { field: "ou", title: "Mesure" }, { field: "quand", title: "Quand" }] } }],
      encoding: { x: { ...xe, axis: null, title: null }, y: { field: "v", type: "quantitative", scale: { zero: false, nice: true }, title: "Poids (kg)", axis: { tickCount: 4 } } } }], resolve: { scale: { y: "independent", color: "independent" } } });
  if (hb.length) pan.push({ width: W, height: 86, layer: [fond(1),
    { data: { values: mes(hb) }, layer: [{ mark: { type: "rule", strokeDash: [4, 4], color: C.vert }, encoding: { y: { datum: 7, type: "quantitative" }, x: null } },
      { mark: { type: "line", color: "#d7a64a", strokeWidth: 1.4 } },
      { mark: { type: "point", filled: true, size: 52, color: C.ambre, stroke: "#fff", strokeWidth: 1 }, encoding: { tooltip: [{ field: "v", title: "HbA1c (%)" }, { field: "quand", title: "Quand" }] } }],
      encoding: { x: { ...xe, axis: null, title: null }, y: { field: "v", type: "quantitative", scale: { zero: false, domain: [Math.min(5, ...hb.map(x => x.v)), Math.max(9, ...hb.map(x => x.v))] }, title: "HbA1c (%)", axis: { tickCount: 3 } } } }], resolve: { scale: { y: "independent", color: "independent" } } });
  const bas = pan[pan.length - 1], tx = `${an ? "Années" : mois ? "Mois" : "Jours"} depuis le premier séjour`;
  bas.layer.forEach(l => { if (l.encoding?.x) Object.assign(l.encoding.x, { title: tx, axis: { title: tx, format: an ? ",.1~f" : ",.0f", tickCount: 6, tickMinStep: an ? 0.5 : 1, grid: false } }); });
  legende($("#legende-parcours"), [["Séjour affiché", C.orange], ["Autres séjours", "#a7adbb"], ...(pds.length ? [["Poids en consultation", C.encre, "rond"], ["Poids en réanimation", C.orange, "rond"]] : []),
    ...(hb.length ? [["HbA1c (pointillés : 7 %)", C.ambre, "rond"]] : [])]);
  if (!pds.length && !hb.length) $("#legende-parcours").insertAdjacentHTML("beforeend", '<span class="petit">Aucun poids ni HbA1c enregistré pour ce patient.</span>');
  dossier.vue = dessiner("#fig-parcours", { params: [{ name: "courant", value: sej[i].rang }], vconcat: pan, spacing: 4, padding: { left: 8, right: 8, top: 6, bottom: 4 } }).then(r => {
    r.view.addEventListener("click", (e, item) => { const k = item?.datum?.rang; if (k && dossier) allerSejour(dossier.sej.findIndex(x => x.rang === k)); });
    return r.view; });
}

function allerSejour(k) {
  if (!dossier) return;
  const { sej, P } = dossier, n = sej.length;
  if (k < 0 || k >= n || k === dossier.i) return;
  const sens = dossier.i < 0 ? 0 : Math.sign(k - dossier.i), s = sej[k], prev = sej[k - 1];
  dossier.i = k;
  dossier.vue?.then(v => v.signal("courant", s.rang).runAsync());
  $("#fiche").querySelectorAll(".dh-fl").forEach(b => b.disabled = k + +b.dataset.pas < 0 || k + +b.dataset.pas >= n);
  $("#sej-nav").innerHTML = `<button type="button" class="sn-fl" data-k="${k - 1}" ${k ? "" : "disabled"} aria-label="Séjour précédent">‹${k ? `<span> Séjour ${k}</span>` : ""}</button>
    <div class="sn-titre"><b>Séjour ${s.rang} <span>sur ${n}</span></b><small>${k ? `${dans(s.j0)} après le premier` : "premier séjour"} · ${nomService(s)}${s.rea ? ", puis réanimation" : ""} · ${fr.format(s.duree)}&nbsp;j</small>
      ${n > 1 ? `<span class="sn-points">${sej.map((x, j) => `<button type="button" data-k="${j}" aria-label="Séjour ${x.rang}" ${j === k ? 'aria-current="true"' : ""} class="${nbKo(x) ? "ko" : ""}"></button>`).join("")}</span>` : ""}</div>
    <button type="button" class="sn-fl" data-k="${k + 1}" ${k < n - 1 ? "" : "disabled"} aria-label="Séjour suivant">${k < n - 1 ? `<span>Séjour ${k + 2} </span>` : ""}›</button>`;
  $("#sej-nav").querySelectorAll("[data-k]").forEach(b => b.onclick = () => allerSejour(+b.dataset.k));
  ficheSejour(s, prev, P, sens);
}

function ficheSejour(s, prev, P, sens) {
  const F = D.frise, id = s.id, hba = F.h[id] || [], diags = F.d[id] || [], co = comorbidites(s), pd = poidsAu(s, P), ch = prev ? changements(s, prev, P) : [];
  const p = (F.p[id] || []).map(([j0, j1, type, lib, sig]) => ({ j0: j0 / 24, j1: Math.max(j1, j0 + 2) / 24, type, lib, sig }));
  const vus = new Set(), L = diags.map(([nom, code, pr, cim9]) => ({ lib: libDiag(nom, code), code: codeCim(code, cim9), pr, ch: chapitre(code, cim9) })).filter(x => !vus.has(x.lib) && vus.add(x.lib));
  const princ = L.find(x => x.pr), groupes = Object.keys(CHAPITRES).map(k => [k, L.filter(x => x.ch === k && x !== princ)]).filter(g => g[1].length);
  const corps = $("#sej-corps");
  corps.className = sens ? (sens > 0 ? "glisse-d" : "glisse-g") : "";
  void corps.offsetWidth;
  corps.innerHTML = `<div class="carte"><div class="faits"><div><b>${fr.format(s.duree)} j</b><span>durée${s.urgences ? ", arrivée aux urgences" : ""}</span></div>
      <div><b>${s.glycemies}</b><span>glycémies</span></div><div><b>${gl(s.gmin)} – ${gl(s.gmax)}</b><span>glycémie min – max (g/L)</span></div>
      <div><b>${hba.length ? `${fr.format(hba[hba.length - 1][1])} %` : "—"}</b><span>HbA1c ${hba.length ? `(J${hba[hba.length - 1][0]})` : "dans l'année&nbsp;: aucune"}</span></div>
      <div><b>${s.deces ? "Décès" : "Vivant"}</b><span>à la sortie</span></div></div>
      <p class="t-resume">${resumeClinique(s, hba)}</p>
      ${ch.length ? `<div class="sej-change"><span class="petit">Depuis le séjour ${prev.rang}&nbsp;:</span>${ch.map(([t, x]) => `<span class="chg ${t}">${t === "plus" ? "+ " : t === "moins" ? "− " : ""}${x}</span>`).join("")}</div>` : ""}</div>
    <div class="sej-2">
      <div class="carte"><h3>Au moment du séjour</h3><dl class="t-car">
        <div><dt>Âge</dt><dd>${s.age}&nbsp;ans</dd></div>
        <div><dt>Poids</dt><dd>${pd ? `${kg(pd.v)} <span class="petit">${pd.txt}</span>` : '<span class="petit">aucune pesée dans l\'année</span>'}</dd></div>
        <div><dt>Diabète</dt><dd>${libTerrain(s)}${s.z794 ? " · insuline au long cours" : ""}</dd></div>
        <div><dt>Comorbidités</dt><dd>${co.length ? co.join(", ") : "aucune codée"}</dd></div>
        <div><dt>Rein</dt><dd>${s.dfg_min != null ? `DFG le plus bas ${fr.format(s.dfg_min)}&nbsp;mL/min/1,73&nbsp;m²` : '<span class="petit">pas de créatinine</span>'}</dd></div>
        <div><dt>Traitement</dt><dd>${traitementTout(s)}${s.protocole ? " · protocole hypoglycémie prescrit" : ""}</dd></div></dl></div>
      <div class="carte"><h3>Indicateurs de suivi</h3>${pilules(s)}</div></div>
    <div class="carte"><h3>Diagnostics du séjour <span class="petit">· ${L.length} code${L.length > 1 ? "s" : ""} CIM, traduits et classés</span></h3>
      ${princ ? `<p class="diag-p"><span>Diagnostic principal</span><b>${echapper(princ.lib)}</b><code>${princ.code}</code></p>` : ""}
      ${groupes.length ? `<div class="diag-g">${groupes.map(([k, l]) => `<section style="--c:${CHAPITRES[k][1]}"><h4>${CHAPITRES[k][0]} <span>${l.length}</span></h4><ul>${l.map(x => `<li>${echapper(x.lib)} <code>${x.code}</code></li>`).join("")}</ul></section>`).join("")}</div>` : L.length ? "" : '<p class="petit">Aucun diagnostic codé.</p>'}
      <p class="petit">Codes CIM saisis en fin de séjour pour la facturation, alignés sur SNOMED puis traduits en français.</p></div>
    <div class="carte"><h3>Le séjour sur une frise</h3><p class="note">Jours depuis l'arrivée&nbsp;; faites glisser les glycémies pour vous déplacer, Maj + molette pour zoomer.</p>
      <div class="legende" id="legende-frise"></div><div class="fig haute" id="fig-frise"></div>
      <p class="petit">Les dates sont décalées pour la désidentification&nbsp;: J0 est l'entrée, les heures à l'intérieur du séjour sont justes. Pointillés&nbsp;: 0,54 et 2,5&nbsp;g/L.</p></div>`;
  frise(s, p, P);
}

function resumeClinique(s, hba) {
  const phrases = [];
  if (s.sup250) phrases.push(`Hyperglycémie majeure, jusqu'à ${gl(s.gmax)} g/L, ${s.insuline_6h ? "traitée par insuline dans les 6 h" : "<b>sans insuline dans les 6 h</b>"}`);
  else if (s.glycemies) phrases.push(`Glycémies entre ${gl(s.gmin)} et ${gl(s.gmax)} g/L`);
  else phrases.push("Aucune glycémie pendant le séjour");
  const pl = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  if (s.severes) phrases.push(`<b>${pl(s.severes, "hypoglycémie")} sévère${s.severes > 1 ? "s" : ""} < 0,54 g/L</b>, ${s.severes_resucrees ? `${pl(s.severes_resucrees, "resucrée")} dans l'heure` : "<b>non resucrée dans l'heure</b>"}`);
  if (s.insuline) phrases.push(s.protocole ? "protocole hypoglycémie prescrit" : "<b>pas de protocole hypoglycémie prescrit</b>");
  if (s.sup250 || critereDepistage(s) || s.terrain !== "pas de diabète connu") phrases.push(hba.length ? `HbA1c ${fr.format(hba[hba.length - 1][1])} % (J${hba[hba.length - 1][0]})` : "<b>pas d'HbA1c dans l'année</b>");
  return phrases.join(" ; ") + ".";
}

function frise(s, presc, P = []) {
  const F = D.frise, id = s.id, fin = Math.max(s.duree, 0.5);
  const pds = P.filter(x => x.type === "poids" && x.j >= s.j0 - 0.6 && x.j <= s.j0 + fin + 0.6).map(x => ({ j: Math.max(0, x.j - s.j0), t: `${fr.format(Math.round(x.v))} kg`, ou: x.rea ? "pesée en réanimation" : "mesure de consultation", ligne: "Poids" }));
  const g = (F.g[id] || []).map(([h, v, o]) => ({ j: h / 24, v, o, quand: jour(h / 24) }));
  const a = (F.a[id] || []).filter(x => x[1] !== "insuline pour hyperkaliémie").map(([h, type, lib, dose, u]) => ({ j: h / 24, type, lib, dose: dose == null ? "" : `${fr.format(dose)} ${u === "units" ? "UI" : u ?? ""}`, quand: jour(h / 24),
    ligne: type.startsWith("insuline") ? "Insuline donnée" : type === "resucrage" ? "Resucrage donné" : "Antidiabétique oral" }));
  const bandes = presc.map(x => ({ ...x, ligne: x.type === "insuline" ? "Insuline prescrite" : x.type === "antidiabétique oral" ? "Antidiabétique oral" : "Protocole hypo",
    poso: POSOLOGIE[x.sig] ?? x.sig ?? "" }))
    .concat((F.n[id] || []).map(([h0, h1, type]) => ({ j0: h0 / 24, j1: h1 / 24, type: `nutrition ${type}`, lib: `Nutrition ${type}`, poso: "", ligne: "Nutrition" })));
  const rea = (F.l[id] || []).filter(l => l[2] === "réanimation").map(([h0, h1]) => ({ j0: h0 / 24, j1: h1 / 24 }));
  const ymax = Math.max(4, ...g.map(x => x.v)) * 1.05, xs = { scale: { domain: [Math.min(0, ...g.map(x => x.j)), Math.max(fin, ...g.map(x => x.j), ...a.map(x => x.j))] } };
  const [d0, d1] = xs.scale.domain, marge = 0.06 * (d1 - d0);
  legende($("#legende-frise"), [["Glycémie veineuse", C.encre, "rond"], ["Capillaire", "#8a93a1", "rond"], ["Gaz du sang", "#c2c8d2", "rond"], ["Réanimation", C.rea],
    ["Insuline rapide", "#f2c45c"], ["Basale", C.ambre], ["IV continue", "#8a5a00"], ["Resucrage", C.orange], ["Antidiabétique oral", C.bleu], ["Nutrition", C.nutri]]);
  const etiquette = "'J' + floor(datum.value) + (datum.value % 1 ? ' ' + round((datum.value % 1) * 24) + ' h' : '')";
  const x = (titre) => ({ field: "j", type: "quantitative", title: titre, ...xs, axis: { labelExpr: etiquette, labelOverlap: true } });
  const W = largeur("#fig-frise", 175);
  dessiner("#fig-frise", { vconcat: [
    { width: W, height: 250, layer: [
      { data: { values: rea }, mark: { type: "rect", color: C.rea }, encoding: { x: { field: "j0", type: "quantitative", ...xs, title: null }, x2: { field: "j1" }, y: { datum: 0, type: "quantitative" }, y2: { datum: ymax } } },
      { data: { values: [{ y: 0.54, t: "0,54" }, { y: 2.5, t: "2,5" }] }, layer: [
        { mark: { type: "rule", strokeDash: [5, 4] }, encoding: { y: { field: "y", type: "quantitative" }, color: { field: "t", scale: { domain: ["0,54", "2,5"], range: [C.orange, "#8a5a00"] } } } }] },
      { data: { values: g }, mark: { type: "line", color: "#c9ccd3", strokeWidth: 1.2 }, encoding: { x: x(null), y: { field: "v", type: "quantitative", scale: { domain: [0, ymax], nice: false }, title: "Glycémie (g/L)", axis: { format: ",.1f" } } } },
      { data: { values: g }, params: [{ name: "zoom", select: { type: "interval", encodings: ["x"], zoom: "wheel![event.shiftKey]" }, bind: "scales" }],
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
          tooltip: [{ field: "quand", title: "Moment" }, { field: "lib", title: "Donné" }, { field: "dose", title: "Dose" }, { field: "type", title: "Classe" }] } },
      { data: { values: pds.length ? pds.map(p => ({ ...p, jt: Math.min(Math.max(p.j, d0 + marge), d1 - marge) })) : [{ jt: d0, t: "pas de pesée pendant le séjour", ligne: "Poids" }] }, mark: { type: "text", align: pds.length ? "center" : "left", fontSize: 12, fontWeight: pds.length ? 700 : 400 },
        encoding: { x: { field: "jt", type: "quantitative", ...xs }, y: { field: "ligne", type: "nominal", sort: LIGNES_FRISE }, text: { field: "t" }, color: { value: pds.length ? C.encre : C.clair },
          ...(pds.length ? { tooltip: [{ field: "t", title: "Poids" }, { field: "ou", title: "Mesure" }] } : {}) } }],
      resolve: { scale: { color: "independent" } } }],
    resolve: { scale: { x: "shared", color: "independent" } }, spacing: 6, padding: { left: 12, right: 8, top: 4, bottom: 4 } });
}

const dernierSejour = () => Object.values(S.reduce((a, s) => { if (!a[s.patient] || a[s.patient].rang < s.rang) a[s.patient] = s; return a; }, {}));
const estDiabetique = s => s.terrain !== "pas de diabète connu";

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
  const th = Object.fromEntries(D.theme), avec = S.filter(nbKo);
  $("#chiffres-heros").innerHTML = [[new Set(S.map(s => s.patient)).size, "patients"], [S.length, "séjours"], [th["glycémies"], "glycémies"], [avec.length, "séjours avec un indicateur à revoir"]]
    .map(([n, l]) => `<div><b>${fr.format(n)}</b><span>${l}</span></div>`).join("");
  $("#statut-heros").innerHTML = [`<i class="pastille"></i>Entrepôt construit le ${new Date(D.meta.construit).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`,
    `${D.qualite.length} contrôles de qualité à chaque construction`, `Patients pseudonymisés · effectifs de ${MASQUE} masqués`].map(t => `<span>${t}</span>`).join("");
  $("#pourquoi").innerHTML = FAITS.map(([v, l, src]) => `<div class="fait"><b>${v}</b><span>${l}</span><small>${src}</small></div>`).join("");
  const [rea, hors] = [D.hypo.find(h => h[0]), D.hypo.find(h => !h[0])], pers = S.filter(s => s.sup250), dia = S.filter(estDiabetique);
  const top = D.services.filter(([c, n, sg, , n200]) => c && n && !petit(sg) && !petit(n200)).sort((a, b) => b[4] / b[1] - a[4] / a[1])[0];
  const d70 = S.filter(s => s.age >= 70 && s.terrain === "diabète documenté"), patients = l => new Set(l.map(s => s.patient)).size;
  const inconnus = S.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado && !estDiabetique(s));
  const usage = (lien, coul, icone, type, question, val, det, ou) => `<a class="usage" href="${lien}" style="--c:var(--${coul})">
    <div class="usage-tete"><span class="icone"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[icone]}</svg></span><span class="surtitre">${type}</span></div>
    <b class="usage-q">${question}</b><div class="usage-chiffre"><strong>${val}</strong><span>${det}</span></div><span class="aller">${ou} →</span></a>`;
  $("#usages").innerHTML = [
    usage("#indicateurs/hypo", "orange", "bouclier", "Sécurité", "Les hypoglycémies sévères sont-elles resucrées et recontrôlées&nbsp;?", eff(rea[2] + hors[2]),
      `hypoglycémies sévères (&lt; 0,54&nbsp;g/L), dont ${eff(rea[5] + hors[5])} resucrées dans l'heure`, "Indicateurs de suivi · hypoglycémie"),
    usage("#indicateurs/hyper", "ambre", "cible", "Qualité", "Une hyperglycémie majeure est-elle traitée à temps&nbsp;?", pct(pers.filter(s => s.insuline_6h).length, pers.length),
      `des ${pers.length} séjours avec une glycémie ≥ 2,5&nbsp;g/L reçoivent une insuline dans les 6&nbsp;heures`, "Indicateurs de suivi · hyperglycémie"),
    usage("#indicateurs/depistage", "prune", "loupe", "Dépistage", "Quels patients sans diabète connu ne sont pas traités&nbsp;?", eff(inconnus.length),
      "séjours sans diabète connu, avec une glycémie du matin ≥ 1,26&nbsp;g/L ou une HbA1c ≥ 6,5&nbsp;%, sans traitement", "Indicateurs de suivi · dépistage"),
    usage("#indicateurs/diabete", "bleu", "courbe", "Suivi du diabète", "Les patients diabétiques ont-ils leur bilan de suivi&nbsp;?", pct(dia.filter(s => s.hba1c).length, dia.length),
      "des séjours de patients diabétiques avec une HbA1c récente", "Indicateurs de suivi · diabète"),
    usage("#indicateurs/hyper/service", "vert", "hopital", "Organisation", "Quels services prioriser pour améliorer la qualité des soins&nbsp;?", top ? pct(top[4], top[1]) : "—",
      top ? `des glycémies ≥ 2&nbsp;g/L en ${(D.meta.services[top[0]]?.[0] ?? top[0]).toLowerCase()}, le taux le plus élevé` : "", "Indicateurs de suivi · par service"),
    usage("#explorer/recherche", "rose", "fiole", "Recherche", "Après 70 ans, des diabétiques reçoivent-ils encore un sulfamide hypoglycémiant&nbsp;?",
      eff(patients(d70.filter(s => aClasse(s, "sulfamide")))), `patients, sur ${patients(d70)} diabétiques de 70 ans et plus&nbsp;: une étude de faisabilité`, "Explorer · interroger l'entrepôt")].join("");
}

const COMPLICATIONS = { rein: "Rein (néphropathie)", oeil: "Œil (rétinopathie)", neuro: "Nerfs (neuropathie)", vasculaire: "Vaisseaux (artériopathie)",
  aigue: "Décompensation aiguë", autre: "Pied, hypoglycémie et autres" };
const CLASSES = { insuline: "Insuline (administrée)", metformine: "Metformine", sulfamide: "Sulfamides", idpp4: "iDPP-4" };
const aClasse = (s, k) => k === "insuline" ? s.insuline : (s.classes || []).includes(k);

const cibleA1c = s => s.age >= 75 ? 8 : 7;
const microDe = (s, k) => [k.has("oeil") && "rétinopathie", (k.has("rein") || s.mrc) && "néphropathie ou maladie rénale chronique", k.has("neuro") && "neuropathie", k.has("autre") && "pied et autres"].filter(Boolean);
const macroDe = (s, k) => [(s.cv || k.has("vasculaire")) && "maladie coronaire, AVC ou artériopathie", s.ic && "insuffisance cardiaque"].filter(Boolean);
const ldlHaut = s => s.ldl != null && s.ldl >= 70, paHaute = s => s.pas != null && (s.pas >= 130 || s.pad >= 80);
const metfoOk = s => s.type === "type 2" && !s.rea && s.dfg_min != null && s.dfg_min > 30;
const msgA1c = s => `${entete(s)}un diabète sans HbA1c dans les 3 derniers mois.\n\nPourriez-vous la doser pendant le séjour ? Elle guide le traitement de sortie et le suivi.${joint}${SIGNATURE}`;
const msgCible = s => `${entete(s)}une HbA1c à ${fr.format(s.a1c)} % (cible ≤ ${cibleA1c(s)} %).\n\nPourriez-vous réévaluer le traitement du diabète avant la sortie, ou demander un avis diabétologique ?${joint}${SIGNATURE}`;
const manqueRenal = s => [s.dfg_min == null && "créatinine avec DFG", s.rac == null && "rapport albuminurie/créatininurie sur un échantillon d'urine"].filter(Boolean);
const msgRenal = s => { const m = manqueRenal(s);
  return `${entete(s)}un diabète ${m.length ? `avec un bilan rénal de l'année incomplet (à doser : ${m.join(" et ")})` : "avec un bilan rénal de l'année complet"}.\n\n${m.length ? "Ce dépistage annuel est recommandé chez tout patient diabétique. Pourriez-vous le réaliser pendant le séjour, ou le signaler au médecin traitant dans le courrier de sortie ?" : "Pourriez-vous vérifier que les complications connues sont reprises dans le courrier de sortie ?"}${joint}${SIGNATURE}`; };
const msgStatine = s => `${entete(s)}un diabète avec un LDL-cholestérol à ${gl(s.ldl / 100)} g/L (cible < 0,70 g/L), sans statine.\n\nPourriez-vous discuter une statine en prévention cardiovasculaire, en l'absence de contre-indication ?${joint}${SIGNATURE}`;
const msgPA = s => `${entete(s)}un diabète avec une pression artérielle à ${s.pas}/${s.pad} mmHg (cible < 130/80 mmHg).\n\nPourriez-vous la recontrôler au calme et, si elle reste élevée, adapter le traitement (un IEC ou un ARA2 en première intention en cas d'albuminurie), ou le signaler au médecin traitant dans le courrier de sortie ?${joint}${SIGNATURE}`;
const manqueBilan = s => [s.dfg_min == null && "créatinine avec DFG", s.rac == null && "albuminurie", s.ldl == null && "LDL-cholestérol", s.pas == null && "pression artérielle"].filter(Boolean);
const msgBilan = s => { const m = manqueBilan(s), hors = [s.ldl >= 70 && `un LDL-cholestérol à ${gl(s.ldl / 100)} g/L`, (s.pas >= 130 || s.pad >= 80) && `une pression artérielle à ${s.pas}/${s.pad} mmHg`].filter(Boolean);
  return `${entete(s)}un bilan de suivi du diabète ${m.length ? `incomplet sur l'année (manque : ${m.join(", ")})` : "complet sur l'année"}${hors.length ? `, avec ${hors.join(" et ")}` : ""}.\n\nPourriez-vous compléter ce bilan pendant le séjour, ou le signaler au médecin traitant dans le courrier de sortie ?${joint}${SIGNATURE}`; };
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
    ldl: ["LDL-cholestérol", s => s.ldl == null ? '<span class="petit">non dosé dans l\'année</span>' : `<b>${gl(s.ldl / 100)}&nbsp;g/L</b>${ldlHaut(s) ? '<br><span class="petit">cible &lt; 0,70&nbsp;g/L</span>' : ""}`],
    statine: ["Statine", s => oui(aClasse(s, "statine")), s => !aClasse(s, "statine")],
    pa: ["Pression artérielle", s => `<b>${s.pas}/${s.pad}&nbsp;mmHg</b><br><span class="petit">cible &lt; 130/80</span>`],
    iec: ["IEC ou ARA2", s => aClasse(s, "iec_ara2") ? '<span class="v-ok">✓ oui</span>' : '<span class="petit">non</span>'] };
  const manque = '<span class="v-ko"><i class="pt"></i>non dosé</span>';
  const B = [["DFG", s => s.dfg_min == null ? manque : `${s.dfg_min} mL/min`, s => s.dfg_min == null],
    ["Albuminurie (RAC)", s => s.rac == null ? manque : '<span class="v-ok">✓ dosée</span>', s => s.rac == null],
    ["LDL-cholestérol", s => s.ldl == null ? manque : `${gl(s.ldl / 100)}&nbsp;g/L${ldlHaut(s) ? '<br><span class="petit">≥ 0,70&nbsp;g/L</span>' : ""}`, s => s.ldl == null || ldlHaut(s)],
    ["Pression artérielle", s => s.pas == null ? manque : `${s.pas}/${s.pad}&nbsp;mmHg`, s => s.pas == null || paHaute(s)]];
  const T = [["Metformine (type 2, DFG &gt; 30)", s => metfoOk(s) ? oui(aClasse(s, "metformine")) : '<span class="petit">non concerné</span>'],
    ["Statine (LDL ≥ 0,70 g/L)", s => ldlHaut(s) ? oui(aClasse(s, "statine")) : `<span class="petit">${s.ldl == null ? "LDL non dosé" : "LDL dans la cible"}</span>`, s => ldlHaut(s) && !aClasse(s, "statine")],
    ["IEC ou ARA2 (atteinte rénale)", s => s.mrc || kc(s).has("rein") ? oui(aClasse(s, "iec_ara2")) : '<span class="petit">pas d\'atteinte rénale</span>', s => (s.mrc || kc(s).has("rein")) && !aClasse(s, "iec_ara2")]];
  const parA1c = (a, b) => (b.a1c ?? 0) - (a.a1c ?? 0), parLdl = (a, b) => (b.ldl ?? 0) - (a.ldl ?? 0), base = { fiche: "suivi-diabete" };
  const qComp = { ...base, titre: "Complications connues&nbsp;: microvasculaires et macrovasculaires", note: `${P.length} patients diabétiques, codes de tous leurs séjours`, lignes: P, cols: [C.micro, C.macro], revoir: () => false, info: true, message: msgBilan };
  const qLdl = { ...base, titre: "LDL-cholestérol ≥ 0,70&nbsp;g/L&nbsp;: une statine&nbsp;?", note: `${lh.length} patients diabétiques, à leur dernier séjour`, lignes: lh, cols: [C.ldl, C.statine], revoir: s => !aClasse(s, "statine"), message: msgStatine, tri: parLdl };
  phares([
    { cat: "Bilan", titre: "HbA1c récente", val: eff(recente.length), sur: `sur ${dia.length}`, det: "séjours de patients diabétiques&nbsp;: HbA1c dans les 3 mois ou pendant le séjour", ratio: rat(recente.length, dia.length),
      qui: { ...base, titre: "Séjours de patients diabétiques&nbsp;: une HbA1c récente&nbsp;?", note: `${dia.length} séjours`, lignes: dia, cols: [C.recente], revoir: s => !s.hba1c, message: msgA1c, tri: parA1c } },
    { cat: "Équilibre", titre: "HbA1c au-dessus de la cible", val: eff(hors.length), sur: `sur ${conn.length}`, det: "patients avec une HbA1c dans l'année&nbsp;; cible ≤ 7&nbsp;%, ≤ 8&nbsp;% après 75 ans", ratio: rat(hors.length, conn.length),
      qui: { ...base, titre: "Patients diabétiques au-dessus de leur cible d'HbA1c", note: `${conn.length} patients avec une HbA1c dans l'année, à leur dernier séjour`, lignes: conn, cols: [C.cible], revoir: s => s.a1c > cibleA1c(s), message: msgCible, tri: parA1c } },
    { cat: "Complications", titre: "Au moins une complication", val: eff(comp.length), sur: `sur ${P.length}`, det: "patients diabétiques&nbsp;: complication microvasculaire ou macrovasculaire codée", ratio: rat(comp.length, P.length), qui: qComp },
    { cat: "Traitement", titre: "LDL ≥ 0,70 g/L sans statine", val: eff(nsta.length), sur: `sur ${lh.length}`, det: "patients diabétiques avec un LDL-cholestérol ≥ 0,70&nbsp;g/L dans l'année, au dernier séjour", ratio: rat(nsta.length, lh.length), qui: qLdl }], false);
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
    ["Pression artérielle dans l'année", pa.length, n], ["dont ≥ 130/80 mmHg", pah.length, pa.length, true, "pa"]]);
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
    { lib: "Glycémie ≥ 2,5 g/L", sur: "séjours avec glycémie", num: g => g.filter(s => s.sup250).length, den: avecG, sens: 1, cle: true, alerte: "hyperglycémies majeures plus fréquentes" },
    { lib: "Insuline dans les 6 h", sur: "séjours à ≥ 2,5 g/L", num: g => g.filter(s => s.sup250 && s.insuline_6h).length, den: g => g.filter(s => s.sup250).length, sens: -1, alerte: "insuline moins souvent donnée dans les 6 h" }],
  depistage: [
    { lib: "Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %", sur: "séjours avec glycémie", num: g => g.filter(s => s.glycemies && critereDepistage(s)).length, den: avecG, sens: 0 },
    { lib: "Sans traitement", sur: "séjours avec ce critère", num: g => g.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado).length, den: g => g.filter(s => s.glycemies && critereDepistage(s)).length, sens: 1, cle: true, alerte: "plus souvent sans traitement" },
    { lib: "HbA1c dosée", sur: "séjours sans traitement", num: g => g.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado && s.hba1c).length, den: g => g.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado).length, sens: -1, alerte: "HbA1c moins souvent dosée" }],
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
  const petits = parService.filter(([, g]) => g.length < SEUIL).flatMap(([, g]) => g);
  const blocs = strate === "service"
    ? [["Services, du moins bon au meilleur", parService.filter(([, g]) => g.length >= SEUIL).map(([c, g]) => ligne(D.meta.services[c]?.[0] ?? c, g, D.meta.services[c]?.[1]))
          .concat(petits.length ? [ligne("Autres services", petits, `moins de ${SEUIL} séjours chacun`)] : [])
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
    (tete.length ? `<li>En tête du classement (${/^[A-Z][a-z]/.test(I[k].lib) ? I[k].lib[0].toLowerCase() + I[k].lib.slice(1) : I[k].lib})&nbsp;: ${tete.map(l => `<b>${l.nom}</b> (${l.v[k].masque ? `&lt;&nbsp;${SEUIL} sur ${l.v[k].b}` : pct(l.v[k].a, l.v[k].b)})`).join(", ")}.</li>` : "") +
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

function indicateurs(v, st, p, r) {
  if (v && !VOLETS[v] && /^P[0-9a-f]+$/i.test(v)) [p, r, v, st] = [v, st];
  if (VOLETS[v]) volet = v;
  if (v !== undefined) { quiMaillon = st === "qui" ? "1" : null; quiFiltre = "a-traiter"; quiGarde.clear(); strate = STRATES[st] ? st : "hopital"; }
  const [, usage, , , titre, chapeau] = VOLETS[volet], suite = strate === "hopital" ? "" : `/${strate}`;
  $("#indicateurs").className = `vol-${volet}`;
  $("#ind-usage").textContent = usage;
  $("#ind-titre").innerHTML = titre;
  $("#ind-chapeau").innerHTML = strate === "hopital" ? chapeau : CHAPEAU_STRATE[strate];
  $("#ind-fiche").href = `fiches/${FICHE_VOLET[volet]}.pdf`;
  $("#ind-fiche").innerHTML = `Fiche pratique · ${FICHES[FICHE_VOLET[volet]]} ↗`;
  $("#ind-fiche2").hidden = !["diabete", "depistage"].includes(volet);
  $("#sous-onglets").innerHTML = Object.entries(VOLETS).map(([k, [nom, u, c]]) => `<a href="#indicateurs/${k}${suite}" style="--c:var(--${c})"${k === volet ? ' aria-current="page"' : ""}><small>${u}</small>${nom}</a>`).join("");
  $("#strates").innerHTML = Object.entries(STRATES).map(([k, b]) => `<a class="puce" href="#indicateurs/${volet}${k === "hopital" ? "" : `/${k}`}"${k === strate ? ' aria-current="true"' : ""}>${b}</a>`).join("");
  $("#vue-hopital").hidden = strate !== "hopital";
  $("#vue-strates").hidden = strate === "hopital";
  document.querySelectorAll("#indicateurs .volet").forEach(el => el.hidden = el.id !== `v-${volet}`);
  $("#qui").hidden = true;
  if (strate === "hopital") rendreVolet(); else vueStrates();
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
const F_CASES = { ado: ["Antidiabétique oral <small>(au moins un)</small>", { metformine: "Metformine", sulfamide: "Sulfamide", idpp4: "iDPP-4" }],
  compl: ["Complications <small>(au moins une)</small>", { oeil: "Rétinopathie", rein: "Néphropathie", neuro: "Neuropathie", autre: "Pied et autres", vasculaire: "Coronaire, AVC, artériopathie", ic: "Insuffisance cardiaque" }],
  comor: ["Comorbidités <small>(toutes celles choisies)</small>", { imc: "IMC ≥ 30 · situation d'obésité", ldl: "LDL ≥ 0,70 g/L", pa: "PA ≥ 130/80 mmHg" }] };
const COMOR = { imc: s => s.imc >= 30 && s.imc < 100, ldl: s => s.ldl >= 70, pa: s => s.pas >= 130 || s.pad >= 80 };
const aCompl = (s, k) => k === "ic" ? s.ic : (s.complications || []).includes(k) || (k === "rein" && s.mrc) || (k === "vasculaire" && s.cv);
const PRESETS = { recherche: ["≥ 70 ans, sous sulfamide", { age_min: 70, ado: ["sulfamide"] },
    "<b>Question de recherche</b>&nbsp;: après 70 ans, des diabétiques reçoivent-ils encore un sulfamide hypoglycémiant&nbsp;? Première étape&nbsp;: compter les patients éligibles."] };
let cohorteTout = false;
const ICO_F = { patient: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20.5c.8-3.9 3.6-6 7-6s6.2 2.1 7 6"/>',
  sejour: '<rect x="4.5" y="4" width="15" height="16.5" rx="2"/><path d="M12 7.5v5M9.5 10h5M9.5 20.5V17h5v3.5"/>',
  glycemie: '<path d="M12 3.5c3.2 4.2 5.8 7.6 5.8 10.6a5.8 5.8 0 0 1-11.6 0c0-3 2.6-6.4 5.8-10.6Z"/><path d="M9.2 14.6a2.9 2.9 0 0 0 2.4 2.6"/>',
  traitement: '<g transform="rotate(-45 12 12)"><rect x="3.5" y="8.3" width="17" height="7.4" rx="3.7"/><path d="M12 8.3v7.4"/></g>',
  complications: '<path d="M12 20s-7.5-4.4-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.3C19.5 15.6 12 20 12 20Z"/><path d="M7.5 12.5h2.6l1.3-2.3 2 4.4 1.3-2.1h1.8"/>' };
const icoF = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO_F[k]}</svg>`;

function explorer(preset) {
  const t = D.table1, groupes = { 0: "Population", 4: "Séjour", 9: "Terrain", 13: "Glycémie et traitement", 17: "Devenir" };
  $("#table1").innerHTML = `<thead><tr><th></th>${t.colonnes.map(c => `<th class="num">${c}</th>`).join("")}</tr></thead><tbody>` +
    t.lignes.map(([nom, genre, cel], i) => (groupes[i] ? `<tr class="groupe"><td colspan="${t.colonnes.length + 1}">${groupes[i]}</td></tr>` : "") +
      `<tr><td>${nom}</td>${cel.map(c => `<td class="num">${genre === "n" ? eff(c) : genre === "pct" ? (petit(c[0]) ? `< ${SEUIL}` : `${fr.format(c[0])} (${pct(c[0], c[1])})`) : c ?? "—"}</td>`).join("")}</tr>`).join("") + "</tbody>";
  if (!$("#filtres-cohorte").children.length) {
    const services = [["", "Tous les services"], ...Object.entries(D.meta.services).sort((a, b) => a[1][0].localeCompare(b[1][0], "fr")).map(([c, [n]]) => [c, n])];
    const choixF = id => { const [, lib, o] = F_LISTES.find(x => x[0] === id);
      return id === "service" ? `<label class="f-champ"><span>${lib}</span><select id="f-${id}">${services.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>`
        : `<div class="f-champ"><span>${lib}</span><input type="hidden" id="f-${id}" value=""><div class="f-seg" data-f="${id}">${o.map(([v, t]) => `<button type="button" data-v="${v}">${t}</button>`).join("")}</div></div>`; };
    const curseur = id => { const [lib, min, max, pas, def] = F_CURSEURS[id]; return `<label class="f-champ curseur"><span>${lib}<b id="v-${id}">tous</b></span><input type="range" id="f-${id}" min="${min}" max="${max}" step="${pas}" value="${def}"></label>`; };
    const cases = id => `<fieldset class="f-champ f-puces" id="f-${id}"><legend>${F_CASES[id][0]}</legend>${Object.entries(F_CASES[id][1]).map(([v, t]) => `<label><input type="checkbox" value="${v}"><span>${t}</span></label>`).join("")}</fieldset>`;
    const groupe = (ico, titre, html) => `<section class="f-groupe"><h4><span class="f-ico">${ico}</span>${titre}<em class="f-n" hidden></em></h4>${html}</section>`;
    $("#filtres-cohorte").innerHTML = groupe(icoF("patient"), "Le patient", `<div class="f-champ"><span>Âge</span><span class="plage"><input type="number" id="f-age_min" value="0" min="0" max="120" aria-label="Âge minimum"><i>à</i><input type="number" id="f-age_max" value="120" min="0" max="120" aria-label="Âge maximum"><i>ans</i></span></div>${choixF("sexe")}${choixF("terrain")}${choixF("type")}`)
      + groupe(icoF("sejour"), "Le séjour", choixF("service") + choixF("deces") + choixF("langue"))
      + groupe(icoF("glycemie"), "Glycémie et HbA1c", curseur("gmax") + curseur("gmin") + choixF("hba1c") + curseur("a1c"))
      + groupe(icoF("traitement"), "Traitement", choixF("insuline") + cases("ado"))
      + groupe(icoF("complications"), "Complications et comorbidités", cases("compl") + cases("comor"));
    $("#crit-tete").innerHTML = `<div><b>Critères</b><span id="crit-n">aucun critère</span></div><button type="button" class="lien-btn" id="f-raz">Tout effacer</button>`;
    $("#presets").innerHTML = Object.entries(PRESETS).map(([k, [lib, , q]]) => `<button type="button" class="preset" data-p="${k}"><span>Exemple de question</span><b>${lib}</b>${q ? `<small>${q.replace(/<[^>]+>/g, "").replace(/^Question de recherche\s*:\s*/, "")}</small>` : ""}</button>`).join("");
    $("#filtres-cohorte").querySelectorAll("select,input").forEach(e => e.oninput = () => { marquer(null); cohorteTout = false; cohorte(); });
    $("#filtres-cohorte").querySelectorAll(".f-seg button").forEach(b => b.onclick = () => { const i = $(`#f-${b.parentElement.dataset.f}`); i.value = b.dataset.v; i.oninput(); });
    $("#presets").querySelectorAll("button[data-p]").forEach(b => b.onclick = () => appliquer(b.dataset.p));
    $("#f-raz").onclick = () => appliquer(null);
  }
  if (preset && PRESETS[preset]) appliquer(preset); else cohorte();
}

function appliquer(k) {
  $("#f-age_min").value = 0; $("#f-age_max").value = 120;
  F_LISTES.forEach(([id]) => $(`#f-${id}`).value = "");
  Object.entries(F_CURSEURS).forEach(([id, c]) => $(`#f-${id}`).value = c[4]);
  document.querySelectorAll("#filtres-cohorte .cases input").forEach(i => i.checked = false);
  Object.entries(k ? PRESETS[k][1] : {}).forEach(([id, v]) => Array.isArray(v) ? v.forEach(x => $(`#f-${id} input[value="${x}"]`).checked = true) : $(`#f-${id}`).value = v);
  cohorteTout = false; marquer(k); cohorte();
}

function marquer(k) {
  $("#presets").querySelectorAll("button[data-p]").forEach(b => b.setAttribute("aria-pressed", b.dataset.p === k));
  $("#question-r").hidden = !PRESETS[k]?.[2];
  $("#question-r").innerHTML = PRESETS[k]?.[2] ?? "";
}

function criteresActifs() {
  const v = id => $(`#f-${id}`).value, coches = id => [...document.querySelectorAll(`#f-${id} input:checked`)].map(i => i.value), r = [];
  const a0 = +v("age_min") || 0, a1 = v("age_max") === "" ? 120 : +v("age_max");
  if (a0 > 0 || a1 < 120) r.push([`âge de ${a0} à ${a1} ans`, s => s.age >= a0 && s.age <= a1]);
  if (v("sexe")) r.push([v("sexe") === "F" ? "femmes" : "hommes", s => s.sexe === v("sexe")]);
  if (v("terrain")) r.push([v("terrain"), s => s.terrain === v("terrain")]);
  if (v("type")) r.push([`diabète ${v("type")}`, s => s.type === v("type")]);
  if (v("service")) r.push([`service&nbsp;: ${D.meta.services[v("service")][0].toLowerCase()}`, s => s.service === v("service")]);
  if (v("deces")) r.push([v("deces") === "oui" ? "décès à l'hôpital" : "vivant à la sortie", s => !!s.deces === (v("deces") === "oui")]);
  if (v("langue")) r.push([v("langue") === "anglais" ? "langue anglaise" : "autre langue ou inconnue", s => (s.langue === "ENGLISH") === (v("langue") === "anglais")]);
  const [g1, g0, h] = ["gmax", "gmin", "a1c"].map(id => +v(id));
  if (g1 > F_CURSEURS.gmax[4]) r.push([`glycémie la plus haute ${F_CURSEURS.gmax[5](g1)}`, s => s.glycemies && s.gmax >= g1 - 1e-9]);
  if (g0 < F_CURSEURS.gmin[4]) r.push([`glycémie la plus basse ${F_CURSEURS.gmin[5](g0)}`, s => s.glycemies && s.gmin <= g0 + 1e-9]);
  if (v("hba1c")) r.push([v("hba1c") === "oui" ? "HbA1c dans les 3 mois" : "sans HbA1c dans les 3 mois", s => !!s.hba1c === (v("hba1c") === "oui")]);
  if (h > F_CURSEURS.a1c[4]) r.push([`dernière HbA1c ${F_CURSEURS.a1c[5](h)}`, s => s.a1c != null && s.a1c >= h]);
  if (v("insuline")) r.push([v("insuline") === "oui" ? "sous insuline" : "sans insuline", s => !!s.insuline === (v("insuline") === "oui")]);
  const ado = coches("ado"), cp = coches("compl");
  if (ado.length) r.push([`sous ${ado.map(k => F_CASES.ado[1][k].replace(/^M|^S/, c => c.toLowerCase())).join(" ou ")}`, s => ado.some(k => aClasse(s, k))]);
  if (cp.length) r.push([`complication&nbsp;: ${cp.map(k => F_CASES.compl[1][k].toLowerCase()).join(" ou ")}`, s => cp.some(k => aCompl(s, k))]);
  coches("comor").forEach(k => r.push([F_CASES.comor[1][k].split(" · ")[0].replace("LDL-cholestérol", "LDL"), COMOR[k]]));
  return r;
}

function cohorte() {
  Object.entries(F_CURSEURS).forEach(([id, [, min, max, , def, f]]) => { const e = $(`#f-${id}`), x = +e.value, p = 100 * (x - min) / (max - min), bas = id === "gmin";
    $(`#v-${id}`).textContent = x === def ? "tous" : f(x); $(`#v-${id}`).classList.toggle("on", x !== def);
    e.style.setProperty("--a", `${x === def ? 0 : bas ? 0 : p}%`); e.style.setProperty("--b", `${x === def ? 0 : bas ? p : 100}%`); });
  document.querySelectorAll("#filtres-cohorte .f-seg").forEach(g => { const v = $(`#f-${g.dataset.f}`).value; g.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === v)); });
  const r = criteresActifs();
  $("#crit-n").textContent = r.length ? `${r.length} critère${r.length > 1 ? "s" : ""} actif${r.length > 1 ? "s" : ""}` : "aucun critère, tous les séjours";
  document.querySelectorAll("#filtres-cohorte .f-groupe").forEach(g => { const n = [...g.querySelectorAll("input[type=hidden], select, input[type=checkbox]:checked, input[type=range], input[type=number]")].filter(e =>
    e.type === "checkbox" ? true : e.type === "range" ? +e.value !== F_CURSEURS[e.id.slice(2)][4] : e.type === "number" ? (e.id === "f-age_min" ? +e.value > 0 : +e.value < 120 && e.value !== "") : !!e.value).length;
    const em = g.querySelector(".f-n"); em.hidden = !n; em.textContent = n; g.classList.toggle("actif", !!n); });
  let l = S;
  const etapes = [["Tous les séjours", S.length]];
  r.forEach(([lib, f]) => { l = l.filter(f); etapes.push([lib, l.length]); });
  $("#resultat-cohorte").innerHTML = `<div class="rc-n"><b>${eff(l.length)}</b><span>séjours</span><small>sur ${S.length}</small></div><div class="rc-n"><b>${eff(patientsDe(l))}</b><span>patients</span><small>sur ${patientsDe(S)}</small></div><p class="rc-aide">${r.length ? "Chaque ligne ci-dessous montre ce que retire un critère&nbsp;; la liste des séjours est plus bas, un clic ouvre le dossier du patient." : "Choisissez des critères à gauche, ou partez de l'exemple de question."}</p>`;
  $("#attrition").innerHTML = etapes.map(([lib, n], i) => `<div class="pas"><span>${i ? "+ " : ""}${lib}</span><i><em style="width:${Math.max(petit(n) ? 0 : 1.5, 100 * n / S.length)}%"></em></i><b>${eff(n)}</b></div>`).join("");
  const tranches = (f, bornes, libs) => libs.map((lib, i) => [lib, l.filter(s => f(s) != null && f(s) >= bornes[i] && f(s) < bornes[i + 1]).length, l.length]);
  const sansG = l.filter(s => !s.glycemies).length;
  $("#dists").hidden = !l.length;
  if (l.length) {
    barres($("#dist-age"), tranches(s => s.age, [0, 50, 70, 80, 999], ["Moins de 50 ans", "50 à 69 ans", "70 à 79 ans", "80 ans et plus"]));
    barres($("#dist-gmax"), [...tranches(s => s.glycemies ? s.gmax : null, [0, 1.4, 2, 2.5, 99], ["Moins de 1,40 g/L", "1,40 à 1,99 g/L", "2 à 2,49 g/L", "2,5 g/L et plus"]),
      ...(sansG ? [[null, `Sans glycémie pendant le séjour&nbsp;: ${eff(sansG)}.`]] : [])]);
  }
  const vis = l.slice(0, cohorteTout ? l.length : 40);
  $("#table-cohorte").innerHTML = !l.length ? '<tbody><tr><td class="vide">Aucun séjour ne répond à ces critères.</td></tr></tbody>'
    : petit(l.length) ? `<tbody><tr><td class="vide">Moins de ${SEUIL} séjours&nbsp;: la liste est masquée, comme dans un entrepôt hospitalier.</td></tr></tbody>`
    : `<thead><tr><th>Patient</th><th>Service</th><th>Caractéristiques du patient</th><th>Indicateurs de suivi <span class="petit">· vert&nbsp;: rempli, rose&nbsp;: à revoir</span></th></tr></thead><tbody>${vis.map(s =>
      `<tr data-id="${s.id}"><td>${COL_PATIENT[1](s)}</td><td>${COL_SERVICE[1](s)}</td><td>${caract(s)}</td><td>${pilules(s)}</td></tr>`).join("")}${l.length > vis.length
      ? `<tr><td colspan="4" class="vide"><button type="button" class="lien-btn" id="cohorte-tout">Afficher les ${l.length} séjours</button></td></tr>` : ""}</tbody>`;
  $("#table-cohorte").querySelectorAll("tr[data-id]").forEach(tr => { const s = S.find(x => x.id === +tr.dataset.id); tr.onclick = () => ouvrirPatient(s.patient, s.rang); });
  $("#cohorte-tout")?.addEventListener("click", () => { cohorteTout = true; cohorte(); });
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
const ECARTEES = [["Dictionnaires de codes", "remplacés par les vocabulaires standard&nbsp;; seul <code>d_items</code> est gardé, pour nommer les items de réanimation", ["d_icd_diagnoses", "d_icd_procedures", "d_hcpcs", "d_labitems"]],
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
  $("#sources").innerHTML = `<div class="carte src" style="--c:var(--e1)"><h3>Gardées entières <span class="n">${entiere.length}</span></h3><p class="note">Chaque ligne sert&nbsp;: tous les patients, tous les séjours, toute la biologie.</p><ul>${entiere.map(t => ligne(t)).join("")}</ul></div>
    <div class="carte src" style="--c:var(--e1)"><h3>Gardées en partie <span class="n">${partie.length}</span></h3><p class="note">Seulement les lignes ou les colonnes du thème.</p><ul>${partie.map(t => ligne(t, true)).join("")}</ul></div>
    <div class="carte src" style="--c:#9aa1ad"><h3>Écartées <span class="n">${ec.length}</span></h3><p class="note">Aucune question n'en a besoin.</p><ul>${ECARTEES.map(([lib, quoi, t]) =>
      `<li><div class="src-t"><b>${lib}</b></div><span class="petit">${quoi}</span><div class="src-codes">${t.map(x => `<code>${x}</code>`).join(" ")}</div></li>`).join("")}</ul>
      <p class="src-total"><b>${fr.format(utiles)}</b> lignes utiles sur ${fr.format(total)}</p></div>`;
}

let alDomaine = "biologie", alStatut = null;
const RANG_AL = { valide: 0, repris_ohdsi: 0, ambigu: 1, regroupement_local: 2, non_aligne: 3, ecarte: 4 };

function alignements() {
  const doms = [...new Set(D.alignes.map(a => a[0]))].sort((a, b) => D.alignes.filter(x => x[0] === b).length - D.alignes.filter(x => x[0] === a).length);
  const dom = D.alignes.filter(a => alDomaine === "tous" || a[0] === alDomaine).sort((a, b) => (RANG_AL[a[8]] ?? 5) - (RANG_AL[b[8]] ?? 5));
  const vis = dom.filter(a => !alStatut || a[8] === alStatut), statuts = Object.entries(STATUT_AL).filter(([k]) => dom.some(a => a[8] === k));
  const el = $("#alignements");
  el.innerHTML = `
    <div class="puces" style="margin:10px 0 6px">${[["tous", "Tous", D.alignes.length], ...doms.map(d => [d, DOMAINES[d] ?? d, D.alignes.filter(a => a[0] === d).length])].map(([k, lib, nb]) =>
      `<button class="puce" data-d="${k}" aria-pressed="${alDomaine === k}">${lib} (${nb})</button>`).join("")}</div>
    <div class="puces" style="margin:0 0 12px"><button class="puce" data-s="" aria-pressed="${!alStatut}">Tous statuts</button>${statuts.map(([k, [lib]]) =>
      `<button class="puce" data-s="${k}" aria-pressed="${alStatut === k}">${lib} (${dom.filter(a => a[8] === k).length})</button>`).join("")}</div>
    <div class="tableau"><table class="alignes"><thead><tr><th>Source</th><th>Concept standard</th><th>Statut et justification</th></tr></thead><tbody>${vis.map(([d, code, lib, voc, cc, cid, nom, eq, st, just]) =>
      `<tr><td><span class="code">${echapper(code)}</span>${lib && lib !== code ? `<br><span class="petit">${echapper(lib)}</span>` : ""}${alDomaine === "tous" ? `<br><span class="petit">${DOMAINES[d] ?? d}</span>` : ""}</td>
      <td>${cid ? `<span class="code">${echapper(voc || "")} ${echapper(cc || "")}</span><br>${echapper(nom || "")}${eq && eq !== "exacte" ? ` <span class="petit">(${{ plus_large: "concept plus large", plus_etroite: "concept plus étroit" }[eq] ?? eq.replace("_", " ")})</span>` : ""}` : '<span class="petit">concept 0</span>'}</td>
      <td><span class="puce ${STATUT_AL[st]?.[1] ?? "neutre"}">${STATUT_AL[st]?.[0] ?? st}</span><div class="petit" style="margin-top:4px;max-width:34em">${echapper(just || "")}</div></td></tr>`).join("")}</tbody></table></div>
   `;
  el.querySelectorAll("button[data-d]").forEach(b => b.onclick = () => { alDomaine = b.dataset.d; alStatut = null; alignements(); });
  el.querySelectorAll("button[data-s]").forEach(b => b.onclick = () => { alStatut = b.dataset.s || null; alignements(); });
}

const defiler = (id, comportement = "smooth") => document.getElementById(id)?.scrollIntoView({ behavior: comportement, block: "start" });

function conclusion() {
  const q = Object.fromEntries(D.requetes.map(r => [r.id, r.lignes])), manque = q.q1_diabete[3][1] - q.q1_diabete[1][1], doublons = q.q2_glycemies[0][1] - q.q2_glycemies[1][1];
  const s250 = S.filter(s => s.sup250);
  const taux = (g, f) => { const k = g.filter(f).length; return petit(k) ? `moins de ${SEUIL} séjours sur ${g.length}` : `${pct(k, g.length)} (${k} sur ${g.length})`; };
  const bloc = (sur, titre, coul, items) => `<div class="carte voie" style="--c:${coul}"><span class="surtitre">${sur}</span><h3>${titre}</h3><ul class="liste">${items.map(i => `<li>${i}</li>`).join("")}</ul></div>`;
  const sev = S.filter(s => s.severes), crit = S.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado), dia = S.filter(estDiabetique);
  const PL = dernierSejour().filter(s => estDiabetique(s) && ldlHaut(s));
  $("#conclusions").innerHTML = bloc("Méthode", "Ce que la standardisation apporte", C.encre, [
      `Elle réunit CIM-9 et CIM-10&nbsp;: une requête en CIM-10 seule manque ${manque} patients diabétiques sur ${q.q1_diabete[3][1]}.`,
      `Elle applique une fois pour toutes le dédoublonnage&nbsp;: ${fr.format(doublons)} glycémies recopiées du laboratoire écartées.`,
      "Elle rend les requêtes indépendantes des libellés locaux&nbsp;: une classe ATC remplace la liste des insulines, et la requête tourne sur toute base OMOP."])
    + bloc("Clinique", "Ce que l'entrepôt mesure", C.vert, [
      `Hypoglycémies sévères resucrées dans l'heure&nbsp;: ${eff(somme(S, s => s.severes_resucrees))} sur ${somme(S, s => s.severes)}, alors qu'un protocole était prévu dans ${eff(sev.filter(s => s.protocole).length)} des ${sev.length} séjours.`,
      `Insuline dans les 6 h d'une glycémie ≥ 2,5 g/L&nbsp;: ${taux(s250, s => s.insuline_6h)}.`,
      `${eff(crit.length)} séjours avec une glycémie du matin ≥ 1,26 g/L ou une HbA1c ≥ 6,5 % restent sans traitement, dont ${eff(crit.filter(s => !estDiabetique(s)).length)} sans diabète connu&nbsp;: un diabète méconnu possible, à confirmer par une HbA1c.`,
      `HbA1c récente dans ${taux(dia, s => s.hba1c)} des séjours de diabétiques&nbsp;; statine chez ${eff(PL.filter(s => aClasse(s, "statine")).length)} des ${PL.length} diabétiques au LDL ≥ 0,70 g/L.`])
    + bloc("Limites et suite", "Ce que les données ne voient pas", C.clair, [
      "Hors réanimation, ni glycémie capillaire ni resucrage oral dans MIMIC&nbsp;: un trou de données, pas un défaut de soin.",
      "Des alignements faits par un seul clinicien, à relire de façon croisée&nbsp;; des données américaines (un entrepôt français partirait du PMSI et des codes CIP et UCD).",
      "Critères et seuils fixés par un diabétologue et confrontés aux recommandations (ADA, HAS, KDIGO)&nbsp;; à l'hôpital, ils se définiraient avec les équipes, et chaque séjour signalé serait relu avant tout retour au service.",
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
const COUL_CIBLE = Object.fromEntries(["PERSON", "DEATH", "VISIT_OCCURRENCE", "OBSERVATION_PERIOD", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"].map(c => [c, C.vert]));
let selection = { t: "patients" };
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
      ${VOC_CIBLE[c] ? `<text x="${W - 22}" y="${yc(j) + 12}" text-anchor="end" font-size="11" font-weight="700" fill="#00684c" ${police}>${VOC_CIBLE[c]}</text>` : ""}</g>`).join("")}
    <text x="10" y="16" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>MIMIC-IV · tables sources</text>
    <text x="${xc}" y="16" font-size="12.5" font-weight="700" fill="${C.gris}" ${police}>OMOP CDM 5.4 · lignes · vocabulaire standard</text></svg>
    <p class="petit" style="margin-top:8px">21 correspondances de tables et 84 de champs, spécifiées avec Rabbit-in-a-Hat (OHDSI). En pointillé&nbsp;: la fréquence de la pharmacie, rangée avec la prescription.</p>`;
  $("#schema").querySelectorAll(".noeud").forEach(g => {
    const choisir = () => { if (g.dataset.t ? selection.t === g.dataset.t : selection.c === g.dataset.c) return champsTable(); selection = g.dataset.t ? { t: g.dataset.t } : { c: g.dataset.c }; schema(); detailEtl(); };
    g.onclick = choisir; g.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choisir(); } };
  });
}

const PARTIES_E = { 1: ["Sources", "13 tables de MIMIC-IV sur 31"], 2: ["Transformation et alignement", "vers OMOP et les concepts standard"],
  3: ["Couche diabète", "les notions du diabète"], 4: ["Qualité", "contrôlée à chaque construction"], 5: ["Interrogation", "codes sources ou concepts standard"] };
let partieE = 0, carteFaite = false;

function scene() {
  const V = D.volumetrie, gardees = V.filter(v => v[5] !== "écartée" && v[5] !== "dictionnaire").length, om = somme(D.omop, o => o[1]), n = Object.fromEntries(D.couche);
  const chips = l => `<span class="n-chips">${l.map(x => `<i>${x}</i>`).join("")}</span>`;
  const noeud = (k, corps) => `<button type="button" class="e-noeud n${k}" data-e="${k}" style="--c:var(--e${k});--d:${k * 110}ms">
    <span class="n-tete"><span class="n-num">${k}</span><span class="n-titre">${PARTIES_E[k][0]}</span></span>${corps}<span class="n-entrer">Entrer →</span></button>`;
  const flux = (txt, v, l, cls = "") => `<div class="e-flux${v ? " v" : ""}${l ? " etl" : ""} ${cls}"><i></i>${l ? `<b class="etl-l">${l}</b>` : ""}${txt ? `<span>${txt}</span>` : ""}</div>`;
  $("#e-scene").innerHTML = `<div class="e-pipe">
    ${noeud(1, `<span class="n-sous">MIMIC-IV demo 2.2</span><span class="n-big"><b>${gardees}</b> tables sur ${V.length}</span>${chips(["patients", "admissions", "labevents", "prescriptions", "emar"])}<span class="n-pied">100 patients · 275 hospitalisations</span>`)}
    ${flux("extraction", false, "E", "e-in")}
    <div class="e-moteur">
      <div class="mo-tete">Moteur DuckDB <small><code>construire.R</code> lance 16 fichiers SQL depuis RStudio, en moins d'une minute</small></div>
      <div class="m-alim"><div class="m-z-tete">${ICONE.cadenas}<b>Zone d'alimentation</b><code>alimentation.duckdb</code><small>identifiante, jamais diffusée</small></div>
        <div class="m-alim-g"><div class="m-b"><code>brut</code><span>13 tables de MIMIC, copiées telles quelles</span></div>
          ${flux("transformation", false, "T")}
          <div class="m-b"><code>etl</code><span>concepts standard, format OMOP, pseudonymes SHA-256 salés</span></div></div></div>
      ${flux("chargement&nbsp;: seules les données pseudonymisées entrent", true, "L")}
      <div class="m-rech"><div class="m-rech-tete">${ICONE.loupe}<b>Zone de recherche</b><code>entrepot.duckdb</code><small>pseudonymisée, celle qu'on interroge</small></div>
        <div class="m-rech-g">
          ${noeud(2, `<span class="n-sous">OMOP CDM 5.4 · vocabulaires d'Athena</span><span class="n-big"><b>${D.omop.length}</b> tables OMOP</span>${chips(["PERSON", "VISIT", "CONDITION", "MEASUREMENT", "DRUG"])}<span class="n-pied">${fr.format(om)} lignes · 3 voies d'alignement</span>`)}
          ${flux("SQL sur les concepts")}
          ${noeud(3, `<span class="n-sous">calculée sur OMOP</span><span class="n-big"><b>${D.couche.length - 1}</b> tables</span>${chips(["glycémies", "hypoglycémies", "insulines", "diabète", "séjours"])}<span class="n-pied">${n.ensembles} ensembles de concepts</span>`)}
        </div>
        ${noeud(4, `<span class="n-big"><b>${D.qualite.length}</b> contrôles à chaque construction</span>${chips(Object.keys(CATEGORIES))}`)}
      </div>
    </div>
    ${flux("requêtes")}
    ${noeud(5, `<span class="n-sous">ce que l'entrepôt change</span><span class="n-big"><b>3</b> questions, posées deux fois</span>${chips(["indicateurs de suivi", "explorer"])}<span class="n-pied">effectifs de ${MASQUE} masqués</span>`)}
  </div>`;
  $("#e-scene").querySelectorAll(".e-noeud").forEach(b => b.onclick = () => entrer(+b.dataset.e, b));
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
}

function ndcSvg() {
  const police = 'font-family="Source Sans 3, system-ui, sans-serif"', mono = 'font-family="SFMono-Regular,Menlo,Consolas,monospace"', V = ["#00513b", "#009e73", "#4fbf98"], F = ["#dcebe5", "#dff3ec", "#eaf7f2"], T = ["#00513b", "#00684c", "#2b8a68"];
  const ndc = [["00088", "Laboratoire", "Sanofi-Aventis"], ["2220", "Produit", "Lantus 100 U/mL"], ["33", "Conditionnement", "flacon de 10 mL"]];
  const H = [["A10", "médicaments", "du diabète"], ["A10A", "insulines"], ["A10AE", "insulines lentes"], ["A10AE04", "insuline glargine"], ["insulin glargine", "ingrédient RxNorm"]];
  const fleche = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#00513b" stroke-width="2.4" marker-end="url(#pointe-ndc)"/>`;
  return `<svg class="schema-img ndc" viewBox="0 0 1000 396" role="img" aria-label="Un code NDC relié par Maps to au concept RxNorm, puis à l'ingrédient et à la classe ATC">
    <defs><marker id="pointe-ndc" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#00513b"/></marker></defs>
    <text x="0" y="22" font-size="17" font-weight="700" fill="${C.gris}" ${police}>Code NDC de la prescription (source)</text>
    <text x="235" y="52" text-anchor="middle" font-size="13.5" fill="${C.gris}" ${police}>5 + 4 + 2 chiffres</text>
    ${ndc.map(([c, a, b], i) => `<rect x="${i * 160}" y="64" width="140" height="74" rx="12" fill="${F[i]}" stroke="${V[i]}" stroke-width="2.2"/>
      <text x="${i * 160 + 70}" y="111" text-anchor="middle" font-size="28" font-weight="700" fill="${C.encre}" ${mono}>${c}</text>
      <text x="${i * 160 + 70}" y="164" text-anchor="middle" font-size="14.5" font-weight="600" fill="${T[i]}" ${police}>${a}</text>
      <text x="${i * 160 + 70}" y="183" text-anchor="middle" font-size="14" fill="${T[i]}" ${police}>${b}</text>`).join("")}
    <text x="530" y="91" text-anchor="middle" font-size="14" font-style="italic" fill="${C.gris}" ${police}>«&#160;Maps to&#160;»</text>
    ${fleche(482, 101, 580, 101)}
    <text x="592" y="22" font-size="17" font-weight="700" fill="${C.gris}" ${police}>Concept standard RxNorm</text>
    <rect x="590" y="40" width="408" height="122" rx="14" fill="#ddf2ea" stroke="#009e73" stroke-width="2.2"/>
    ${["insulin glargine 100 UNT/ML", "Injectable Solution [Lantus]", "concept 19071700 · Branded Drug"].map((t, i) => `<text x="794" y="${80 + i * 24}" text-anchor="middle" font-size="${i === 2 ? 14.5 : 17}" fill="${i === 2 ? "#00684c" : C.encre}" ${police}>${t}</text>`).join("")}
    ${fleche(912, 166, 912, 282)}
    <text x="0" y="262" font-size="17" font-weight="700" fill="${C.gris}" ${police}>Hiérarchie (CONCEPT_ANCESTOR)&#160;: chaque concept fait partie du suivant</text>
    ${H.map((l, i) => `<rect x="${i * 206 + 1}" y="290" width="174" height="96" rx="12" fill="${i === 4 ? "#ddf2ea" : "#fff"}" stroke="${i === 4 ? "#009e73" : "#00513b"}" stroke-width="2"/>
      ${l.map((t, j) => `<text x="${i * 206 + 88}" y="${338 - (l.length - 1) * 10.5 + j * 21}" text-anchor="middle" font-size="${j === 0 && i < 4 ? 17 : 15}" font-weight="${j === 0 ? 700 : 400}" fill="${C.encre}" ${j === 0 && i < 4 ? mono : police}>${t}</text>`).join("")}`).join("")}
    ${[0, 1, 2, 3].map(i => fleche(i * 206 + 202, 338, i * 206 + 179, 338)).join("")}
  </svg>`;
}

function entrer(k, el) {
  const sc = $("#e-scene"), r = el.getBoundingClientRect(), s = sc.getBoundingClientRect();
  sc.style.transformOrigin = `${r.left + r.width / 2 - s.left}px ${r.top + r.height / 2 - s.top}px`;
  sc.classList.remove("retour"); sc.classList.add("zoom");
  setTimeout(() => { location.hash = `#carte/${k}`; }, 380);
}

const rejouer = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
function carte(n) {
  if (!carteFaite) { scene(); sources(); vocabulaires(); schema(); detailEtl(); voies(); coucheFlux(); qualite(); requetes(); carteFaite = true; }
  const k = PARTIES_E[n] ? +n : 0, avant = partieE, sc = $("#e-scene"), de = $("#e-detail");
  partieE = k;
  sc.hidden = !!k; de.hidden = !k; $("#e-entete").hidden = !!k;
  sc.classList.remove("zoom");
  if (k) {
    document.querySelectorAll(".e-partie").forEach(p => p.hidden = +p.dataset.e !== k);
    $("#e-fil").innerHTML = `<button type="button" class="e-retour">← Le schéma de l'entrepôt</button><div class="e-puces">${Object.entries(PARTIES_E).map(([i, [t]]) =>
      `<a href="#carte/${i}" style="--c:var(--e${i})"${+i === k ? ' aria-current="true"' : ""}><span>${i}</span>${t}</a>`).join("")}</div>`;
    $("#e-fil .e-retour").onclick = () => { location.hash = "#carte"; };
    rejouer(de, "entree");
    if (avant !== k) scrollTo(0, 0);
  } else if (avant) { rejouer(sc, "retour"); scrollTo(0, 0); }
  if (!k) requestAnimationFrame(caler);
}

function vocabulaires() {
  const MOIS = { JAN: "janvier", FEB: "février", MAR: "mars", APR: "avril", MAY: "mai", JUN: "juin", JUL: "juillet", AUG: "août", SEP: "septembre", OCT: "octobre", NOV: "novembre", DEC: "décembre" };
  const [, j, m, a] = D.meta.vocabulaire.match(/(\d+)-(\w{3})-(\d{2})/) || [];
  const V = [["SNOMED", "diagnostics"], ["LOINC", "biologie, mesures"], ["RxNorm", "médicaments"], ["UCUM", "unités"], ["ATC", "classes de médicaments"]];
  $("#vocabulaires").innerHTML = `<div class="vocab-t"><b>Les vocabulaires standard</b><span>Athena (OHDSI), version du ${j ? `${+j} ${MOIS[m]} 20${a}` : D.meta.vocabulaire}</span></div>
    <div class="vocab-g">${V.map(([v, q]) => `<div><b>${v}</b><span>${q}</span></div>`).join("")}</div>
    <p class="petit">Les codes sources (CIM-9, CIM-10, NDC) y ont leur concept, relié au concept standard par «&nbsp;Maps to&nbsp;».</p>`;
}

const genre = l => !l ? "base" : /alignements\/|→ LOINC|4042005/.test(l) ? "main" : /Maps to/.test(l) ? "athena" : "tr";
const GENRES = [["base", "recopié tel quel"], ["tr", "transformé par une règle"], ["athena", "correspondance d'Athena"], ["main", "aligné à la main"]];
const lignesSel = () => selection.c ? D.riah.filter(r => r[1].toUpperCase() === selection.c) : D.riah.filter(r => r[0] === `${selection.t}.csv`);

function detailEtl() {
  const el = $("#detail-etl"), sel = selection, L = lignesSel(), champs = L.filter(r => r[2]);
  const autres = sel.c ? [...new Set(L.map(r => r[0].replace(".csv", "")))] : [...new Set(L.map(r => r[1].toUpperCase()))];
  const v = sel.t && D.volumetrie.find(x => x[1] === sel.t), n = sel.c && (D.omop.find(o => o[0].toUpperCase() === sel.c) || [0, 0])[1];
  el.innerHTML = `<div class="de-g"><div><span class="surtitre">${sel.c ? "Table OMOP" : "Table de MIMIC"}</span>
      <h3>${sel.c ? `<code>${sel.c}</code> · ${CIBLES_FR[sel.c] ?? ""}` : `${SOURCES[sel.t]?.[0] ?? sel.t} <code>${sel.t}</code>`}</h3>
      <p class="note">${sel.c ? `${fr.format(n)} lignes · alimentée par ${autres.map(s => `<code>${s}</code>`).join(" ")}` : `${v ? `${fr.format(v[2])} lignes, ${v[5] === "tout" ? "toutes gardées" : `${fr.format(v[6])} gardées`}` : ""} · vers ${autres.map(c => `<code>${c}</code>`).join(" ")}`}</p>
      <div class="de-genres">${GENRES.map(([k, t]) => { const nb = champs.filter(r => genre(r[4]) === k).length; return nb ? `<span class="${k}"><i></i><b>${nb}</b> ${t}</span>` : ""; }).join("")}</div></div>
    <button type="button" class="btn-plein" id="entrer-table">Entrer dans la table →</button></div>`;
  $("#entrer-table").onclick = champsTable;
}

function champsTable() {
  const sel = selection, L = lignesSel(), groupes = {};
  L.forEach(([s, c, fs, fc, l]) => { const k = sel.c ? s.replace(".csv", "") : c.toUpperCase(), g = groupes[k] ??= { regle: "", champs: [] }; if (fs) g.champs.push([fs, fc, l]); else g.regle = l; });
  const tables = sel.t ? [sel.t] : Object.keys(groupes), doms = [...new Set(tables.flatMap(t => DOM_TABLE[t] || []))];
  const al = D.alignes.filter(a => doms.includes(a[0])).sort((a, b) => (RANG_AL[a[8]] ?? 5) - (RANG_AL[b[8]] ?? 5));
  const ligne = (a, b, l) => `<div class="ch-l ${genre(l)}"><code>${a}</code><i></i><code>${b}</code><span>${l ? echapper(l) : "recopié tel quel"}</span></div>`;
  const z = $("#t-champs");
  z.innerHTML = `<div class="ch-tete"><button type="button" class="e-retour" id="sortir-table">← Toutes les tables</button>
      <h3>${sel.t ? `<code>${sel.t}</code> → ${Object.keys(groupes).map(c => `<code>${c}</code>`).join(" ")}` : `${Object.keys(groupes).map(s => `<code>${s}</code>`).join(" ")} → <code>${sel.c}</code>`}</h3>
      <div class="ch-leg">${GENRES.map(([k, t]) => `<span class="${k}"><i></i>${t}</span>`).join("")}</div></div>
    ${Object.entries(groupes).map(([k, g]) => `<div class="ch-g"><div class="ch-gt">${sel.t ? `vers <code>${k}</code> <small>${CIBLES_FR[k] ?? ""}</small>` : `depuis <code>${k}</code> <small>${SOURCES[k]?.[0] ?? ""}</small>`}</div>
      ${g.regle ? `<p class="ch-regle">${echapper(g.regle)}</p>` : ""}<div class="ch-ls"><div class="ch-l ch-entete"><span>MIMIC</span><i></i><span>OMOP</span><span>règle</span></div>${g.champs.map(([a, b, l]) => ligne(a, b, l)).join("")}</div></div>`).join("")}
    ${al.length ? `<div class="ch-g"><div class="ch-gt">valeurs alignées à la main <small>${al.length} termes, vérifiés dans Athena à chaque construction</small></div><div class="ch-ls">${al.map(([, code, lib, voc, cc, cid, nom, , st]) =>
      `<div class="ch-l ${cid ? "main" : "zero"}"><code title="${echapper(lib || "")}">${echapper(code)}</code><i></i><code>${cid ? `${echapper(voc || "")} ${echapper(cc || String(cid))}` : "concept 0"}</code><span>${cid ? echapper(nom || "") : STATUT_AL[st]?.[0] ?? st}${lib && lib !== code ? ` <small>· ${echapper(lib)}</small>` : ""}</span></div>`).join("")}</div></div>` : ""}
    ${sel.t === "emar" ? `<div class="ch-g"><div class="ch-gt">statuts de l'eMAR pour l'insuline <small>seuls les statuts d'administration sont chargés</small></div><div class="ch-ls">${D.auto.emar.map(([st, nl, ok]) =>
      `<div class="ch-l ${ok ? "tr" : "zero"}"><code>${echapper(st)}</code><i></i><code>${ok ? "chargé" : "non chargé"}</code><span>${STATUTS_EMAR[st.trim()] ?? ""} · ${fr.format(nl)} lignes</span></div>`).join("")}</div></div>` : ""}`;
  $("#t-schema").hidden = true; z.hidden = false; rejouer(z, "entree");
  $("#sortir-table").onclick = () => { z.hidden = true; $("#t-schema").hidden = false; rejouer($("#t-schema"), "entree"); $("#t-schema").scrollIntoView({ block: "start" }); };
  z.scrollIntoView({ behavior: "smooth", block: "start" });
}

let voieOuverte = 0;
function voies() {
  const q = Object.fromEntries(D.qualite.map(x => [x[1], x[2]])), [n, , , via] = D.auto.prescriptions, [it, itok] = D.auto.biologie;
  const V = [["Automatique", "Les correspondances d'Athena", "e2-nuit", "Codes internationaux&nbsp;: «&nbsp;Maps to&nbsp;» existe déjà.",
      [[`${fr.format(q["% diagnostics avec concept standard"])}&nbsp;%`, "diagnostics CIM → SNOMED"], [`${fr.format(Math.round(1000 * via / n) / 10)}&nbsp;%`, "prescriptions NDC → RxNorm"]]],
    ["À la main", "Nos alignements", "e2", "Les codes propres à MIMIC du thème, vérifiés dans Athena.", [[D.alignes.length, "termes examinés un à un"], [q["Termes alignés"], "alignés"]]],
    ["Réutilisée", "La table OHDSI de MIMIC-IV", "e2-clair", "Le reste de la biologie, déjà aligné sur LOINC par la communauté.", [[`${fr.format(itok)} sur ${fr.format(it)}`, "analyses"], [`${fr.format(q["% lignes de biologie avec concept standard"])}&nbsp;%`, "des résultats"]]]];
  $("#voies").innerHTML = V.map(([sur, titre, c, quoi, ch], i) => `<button type="button" class="voie3 v-${c}${voieOuverte === i + 1 ? " ouverte" : ""}" data-v="${i + 1}" style="--c:var(--${c})">
      <span class="v-tete"><span class="v-num">${i + 1}</span>${sur}</span><b class="v-titre">${titre}</b><span class="v-quoi">${quoi}</span>
      <span class="v-ch">${ch.map(([x, l]) => `<span><b>${x}</b>${l}</span>`).join("")}</span><span class="v-voir">${voieOuverte === i + 1 ? "Fermer ↑" : "Voir le détail ↓"}</span></button>`).join('<span class="v-puis">puis</span>')
    + `<div class="v-sinon"><b>Sinon</b> concept 0&nbsp;: le code d'origine reste dans la ligne.</div>`;
  $("#voies").querySelectorAll("[data-v]").forEach(b => b.onclick = () => { voieOuverte = voieOuverte === +b.dataset.v ? 0 : +b.dataset.v; voies(); });
  const el = $("#voie-detail");
  el.hidden = !voieOuverte;
  if (voieOuverte === 1) {
    const d = D.auto.diagnostics, cible = { Condition: "CONDITION_OCCURRENCE", Observation: "OBSERVATION", Procedure: "PROCEDURE_OCCURRENCE", Measurement: "MEASUREMENT", Episode: "non chargé" };
    el.innerHTML = `<h3>Les correspondances d'Athena</h3><p class="note">Le domaine du concept standard choisit la table OMOP.</p>
      <div class="tableau"><table><thead><tr><th>Domaine du concept</th><th>Table OMOP</th><th class="num">Lignes</th><th class="num">Codes</th></tr></thead><tbody>${d.map(([dom, nl, c, z]) =>
        `<tr><td>${dom}</td><td class="code">${cible[dom] ?? dom}</td><td class="num">${fr.format(nl)}${z ? `<span class="petit"> dont ${fr.format(z)} sans concept</span>` : ""}</td><td class="num">${fr.format(c)}</td></tr>`).join("")}</tbody></table></div>
      ${ndcSvg()}`;
  } else if (voieOuverte === 2) { el.innerHTML = '<h3>Nos alignements, terme par terme</h3><div id="alignements"></div>'; alignements(); }
  else if (voieOuverte === 3) el.innerHTML = `<h3>La table OHDSI de MIMIC-IV</h3><p class="note">Pour la biologie hors du thème, nous reprenons, après relecture, la correspondance publiée par OHDSI (licence Apache 2.0)&nbsp;: ${fr.format(itok)} analyses sur ${fr.format(it)} y trouvent un concept LOINC. Nos alignements passent toujours avant.</p>`;
  if (voieOuverte) rejouer(el, "entree");
}

const TH_COL = ["CONCEPT", "PERSON", "VISIT_OCCURRENCE", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"];
const TH = { ensemble: ["Ensembles de concepts", "13 notions du diabète (glycémie, HbA1c, insuline, resucrage, antidiabétiques, diabète, obésité, potassium, IMC…), chacune avec tous ses concepts descendants.", ["CONCEPT"], [], ["hypo", "hyper", "depistage", "diabete"]],
  glycemie: ["Glycémies", "Chaque glycémie d'une hospitalisation (laboratoire, capillaire, gaz du sang), avec le service et la réanimation au moment du prélèvement.", ["MEASUREMENT", "VISIT_OCCURRENCE", "VISIT_DETAIL"], ["ensemble"], ["hypo", "hyper", "depistage"]],
  administration: ["Administrations", "Insulines et resucrages réellement donnés&nbsp;; les insulines données pour une hyperkaliémie sont écartées.", ["DRUG_EXPOSURE", "MEASUREMENT"], ["ensemble"], ["hypo", "hyper"]],
  hypoglycemie: ["Hypoglycémies", "Chaque glycémie sous 0,70&nbsp;g/L, avec ou sans resucrage (de 15&nbsp;min avant à 1&nbsp;h après) et glycémie de contrôle dans l'heure.", [], ["glycemie", "administration"], ["hypo"]],
  hyperglycemie_majeure: ["Hyperglycémies majeures", "La première glycémie ≥ 2,5&nbsp;g/L de chaque séjour&nbsp;: le départ du délai de 6&nbsp;heures pour l'insuline.", [], ["glycemie"], ["hyper"]],
  glycemie_hors_sejour: ["Glycémies hors séjour", "Les glycémies des urgences sans hospitalisation et des consultations.", ["MEASUREMENT", "VISIT_OCCURRENCE"], ["ensemble"], ["depistage"]],
  sejour: ["Séjours", "Une ligne par hospitalisation&nbsp;: diabète codé, HbA1c récente, réanimation, glycémies, insuline et délai, antidiabétiques, protocole de resucrage, nutrition.", ["VISIT_OCCURRENCE", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"], ["glycemie", "administration", "hyperglycemie_majeure"], ["hypo", "hyper", "depistage", "diabete"]],
  patient: ["Patients", "Une ligne par patient&nbsp;: IMC (médiane des mesures de consultation), obésité codée, diabète codé.", ["PERSON", "MEASUREMENT", "CONDITION_OCCURRENCE"], ["sejour"], ["diabete"]],
  diabete: ["Diabète", "Par séjour&nbsp;: type, complications (hiérarchie SNOMED), classes de traitement (ATC), HbA1c de l'année, DFG (CKD-EPI 2021), albuminurie, LDL, pression artérielle, glycémie du matin.", ["CONDITION_OCCURRENCE", "DRUG_EXPOSURE", "MEASUREMENT", "PERSON", "OBSERVATION", "PROCEDURE_OCCURRENCE"], ["sejour", "glycemie"], ["hypo", "depistage", "diabete"]] };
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
      <div><b>Sert aux indicateurs</b><div class="puces">${s[4].map(c => `<span class="puce f-${c === "diabete" ? "diabete" : c}">${TH_IND[c][0]}</span>`).join("")}</div></div></div>`;
  else d.innerHTML = `<p class="note">${thSel ? `${TH_IND[thSel]?.[0] ?? thSel}&nbsp;: les tables qui l'alimentent sont allumées.` : "Cliquez une table pour voir comment elle est construite."}</p>`;
}

const CATEGORIES = { "Conformité": "Tout est-il arrivé&nbsp;?", "Complétude": "Les codes ont-ils un concept standard&nbsp;?", "Plausibilité": "Les valeurs sont-elles crédibles&nbsp;?", "Alignements": "Nos alignements tiennent-ils&nbsp;?" };
function qualite() {
  const Q = D.qualite, n = s => Q.filter(x => x[4] === s).length;
  const icone = st => st === "OK" ? '<i class="q-ok">✓</i>' : st === "ALERTE" ? '<i class="q-alerte">!</i>' : '<i class="q-info">i</i>';
  $("#n-controles").textContent = Q.length;
  $("#qualite").innerHTML = `<div class="q2-bilan"><span><b>${n("OK")}</b> conformes</span><span class="${n("ALERTE") ? "alerte" : ""}"><b>${n("ALERTE")}</b> alerte</span><span><b>${n("information")}</b> pour information</span></div>
    <div class="q2-g">${Object.entries(CATEGORIES).map(([cat, question]) => `<div class="q2-cat"><div class="q2-tete"><b>${cat}</b><span>${question}</span></div>${Q.filter(x => x[0] === cat).map(([, nom, v, att, st]) =>
      `<div class="q2-l ${st === "ALERTE" ? "alerte" : ""}" title="Attendu : ${echapper(att)}">${icone(st)}<span>${echapper(nom)}</span><b>${v == null ? "—" : fr.format(v)}</b></div>`).join("")}</div>`).join("")}</div>
    <p class="petit q2-note">Survolez un contrôle pour voir la valeur attendue. Un IMC impossible (4&nbsp;649&nbsp;kg/m²), erreur de saisie, est écarté au chargement.</p>`;
}

function requetes() {
  const R = Object.fromEntries(D.requetes.map(r => [r.id, r])), v = (id, motif, col = 1) => (R[id].lignes.find(l => String(l[0]).includes(motif)) || [])[col];
  const doublons = v("q2_glycemies", "Sources") - v("q2_glycemies", "OMOP"), manques = v("q1_diabete", "énumérés") - v("q1_diabete", "CIM-10 seuls");
  const carteQ = (usage, question, src, std, phrase) => `<div class="carte req3"><span class="surtitre">${usage}</span><h3>${question}</h3>
    <div class="req3-duo"><div class="src"><span>Codes sources</span><b>${src[0]}</b><small>${src[1]}</small></div><div class="std"><span>Concepts standard</span><b>${std[0]}</b><small>${std[1]}</small></div></div>
    <p class="req3-phrase">${phrase}</p></div>`;
  $("#requetes").innerHTML =
    carteQ("Dépistage et suivi du diabète", "Qui est diabétique&nbsp;?", [v("q1_diabete", "CIM-10 seuls"), "patients, en CIM-10 seule"], [v("q1_diabete", "Concept"), "patients, «&nbsp;Diabetes mellitus&nbsp;» et ses descendants"],
      `La CIM-10 seule perd <b>${manques} patients sur ${v("q1_diabete", "énumérés")}</b>&nbsp;: ceux codés en CIM-9, avant octobre 2015.`)
    + carteQ("Hypoglycémies et hyperglycémies", "Quelles glycémies&nbsp;?", [fr.format(v("q2_glycemies", "Sources")), "mesures, 5 items dans 2 tables"], [fr.format(v("q2_glycemies", "OMOP")), "mesures, 3 concepts LOINC"],
      `Sans l'entrepôt, <b>${fr.format(doublons)} glycémies</b> recopiées du laboratoire vers la réanimation compteraient deux fois.`)
    + carteQ("Qualité et sécurité du traitement", "Qui reçoit de l'insuline&nbsp;?", [v("q3_insuline", "texte"), "patients, mots «&nbsp;insulin&nbsp;», «&nbsp;humalog&nbsp;»"], [v("q3_insuline", "ATC"), "patients, classe ATC A10A"],
      "Même effectif ici, mais la recherche de texte dépend des noms de marque&nbsp;; la classe ATC prend toutes les insulines, sur toute base OMOP.");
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
            g.filter(s => s.glycemies && critereDepistage(s) && !s.insuline && !s.ado).length, g.filter(s => s.severes).length, g.filter(s => s.rea).length]; });
  const ligne = (lib, i, ref) => `<tr><td>${lib}</td>${sect.map(x => `<td class="num">${ref == null ? eff(x[i]) : petit(x[i]) ? `< ${SEUIL}` : `${eff(x[i])} <span class="petit">(${pct(x[i], x[ref])})</span>`}</td>`).join("")}</tr>`;
  $("#table-secteurs").innerHTML = `<thead><tr><th></th><th class="num">Médecine</th><th class="num">Chirurgie</th></tr></thead><tbody>` +
    ligne("Séjours", 1) + ligne("avec passage en réanimation", 8, 1) + ligne("avec au moins une glycémie", 2, 1) + ligne("avec une glycémie ≥ 2 g/L", 3, 2) +
    ligne("avec une glycémie ≥ 2,5 g/L", 4, 2) + ligne("insuline dans les 6 h", 5, 4) + ligne("critère de diabète sans traitement", 6, 1) + ligne("avec hypoglycémie sévère", 7, 2) + "</tbody>";
}

function apropos() {
  $("#meta").innerHTML = `MIMIC-IV Clinical Database Demo 2.2 (PhysioNet, licence ODbL) : 100 patients du Beth Israel Deaconess Medical Center (Boston), désidentifiés, dates décalées.
    Entrepôt OMOP CDM 5.4 construit le ${new Date(D.meta.construit).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}, vocabulaires Athena ${D.meta.vocabulaire}.
    Les très petits effectifs (${MASQUE}) sont masqués dans les tableaux agrégés.`;
}

const PAGES = { accueil, indicateurs, explorer, services, carte, conclusion, apropos };
const ALIAS = { demarche: "carte", glycemie: "indicateurs", diabete: "indicateurs", revoir: "indicateurs", audit: "indicateurs", dossier: "indicateurs" };
const ETAPES = [["accueil", null, "Introduction · le diabète à l'hôpital"], ["accueil", "a-usages", "Introduction · à quoi sert l'entrepôt"],
  ["carte", null, "L'entrepôt · le schéma"], ["carte/1", null, "1 · Les sources"], ["carte/2", null, "2 · Transformation et alignement"],
  ["carte/3", null, "3 · La couche diabète"], ["carte/4", null, "4 · La qualité"], ["carte/5", null, "5 · L'interrogation"],
  ["indicateurs/hypo", null, "Sécurité · les hypoglycémies sévères"], ["indicateurs/hypo/qui", "qui", "Sécurité · qui appeler, et le suivi"],
  ["indicateurs/hypo/qui/Pa5e048cc31/2", null, "Sécurité · le séjour d'un patient"], ["indicateurs/hyper", null, "Qualité · les hyperglycémies"],
  ["indicateurs/depistage", null, "Dépistage · le diabète méconnu"], ["indicateurs/diabete", null, "Suivi · le diabète au long cours"],
  ["explorer/recherche", null, "Recherche · interroger l'entrepôt"], ["conclusion", null, "Conclusion"]];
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
  if (args.length || !rendues.has(nom) || nom === "carte") { PAGES[nom](...args.map(decodeURIComponent)); rendues.add(nom); }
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
  addEventListener("hashchange", () => { fermerPatient(); router(); });
  let attente;
  addEventListener("resize", () => { clearTimeout(attente); attente = setTimeout(() => { rendues.clear(); router(); }, 250); });
  router();
});
