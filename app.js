const C = { encre: "#1f2a44", gris: "#5b6472", clair: "#8a93a1", ligne: "#e4e1da", piste: "#eef0f4", orange: "#d55e00", bleu: "#0072b2",
  ciel: "#56b4e9", ambre: "#e69f00", vert: "#009e73", rose: "#cc79a7", prune: "#8e4b80", ocre: "#9a7b1c", rea: "#e8f1f8", nutri: "#efe4cc" };
const fr = new Intl.NumberFormat("fr-FR");
const $ = s => document.querySelector(s);
const somme = (l, f) => l.reduce((a, x) => a + f(x), 0);
const echapper = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
let D, S = [], masquer = true, rendues = new Set(), filtreAlerte = null, choix = {};

const petit = n => masquer && n > 0 && n < 5;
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

const ALERTES = {
  "non traitée": "Glycémie ≥ 2 g/L ou HbA1c ≥ 6,5 % (séjour ou 3 mois avant), sans insuline ni antidiabétique oral pendant le séjour.",
  "sans insuline 24 h": "Hyperglycémie persistante (deux glycémies ≥ 1,80 g/L en 24 h) sans insuline administrée dans les 24 h.",
  "hypo sans resucrage": "Au moins une glycémie < 0,70 g/L sans resucrage tracé dans l'heure (dextrose, gel de glucose, glucagon).",
  "sans protocole hypo": "Insuline administrée sans resucrage prescrit « si besoin » pendant le séjour."
};
const POSOLOGIE = { PRN: "si besoin", "Q15MIN:PRN": "toutes les 15 min si besoin", ASDIR: "selon protocole", BREAKFAST: "au petit-déjeuner", LUNCH: "au déjeuner",
  DINNER: "au dîner", HS: "au coucher", QHS: "au coucher", ONCE: "une fois", INFUSION: "perfusion continue", "TITRATE TO": "à adapter",
  DAILY: "une fois par jour", BID: "deux fois par jour", TID: "trois fois par jour", QID: "quatre fois par jour", Q6H: "toutes les 6 h", Q8H: "toutes les 8 h", Q12H: "toutes les 12 h" };
const ORIGINES = { veineuse: C.bleu, capillaire: C.ambre, "gaz du sang": C.ciel };
const DONNES = { "insuline rapide": C.rose, "insuline basale": C.prune, "insuline IV continue": C.encre, "insuline pour hyperkaliémie": C.clair,
  resucrage: C.vert, "antidiabétique oral": C.ocre };
const LIGNES_FRISE = ["Insuline prescrite", "Protocole hypo", "Insuline donnée", "Resucrage donné", "Antidiabétique oral", "Nutrition"];

function legende(el, items) {
  el.innerHTML = items.map(([lib, coul, forme = ""]) => `<span><i class="${forme}" style="background:${coul}"></i>${lib}</span>`).join("");
}

function kpi(classe, val, lib, det, ratio) {
  return `<div class="carte kpi ${classe}"><div class="val">${val}</div><div class="lib">${lib}</div><div class="det">${det}</div>
    ${ratio == null ? "" : `<div class="jauge"><i style="width:${Math.round(100 * ratio)}%"></i></div>`}</div>`;
}

function barres(el, lignes) {
  const cache = masquer && lignes.some(l => l[0] !== null && petit(l[1]));
  el.innerHTML = (cache ? "" : "") + lignes.map(([titre, a, b, foc]) => titre === null ? `<p class="petit" style="margin-top:6px">${a}</p>` :
    `<div class="barre-h ${foc ? "foc" : ""} ${petit(a) ? "masque" : ""}"><span>${titre}</span><i><em style="width:${petit(a) || !b ? 0 : Math.round(100 * a / b)}%"></em></i><b>${part(a, b)}</b></div>`).join("")
    + (cache ? `<p class="petit">« &lt; 5 » : petit effectif masqué ; décochez l'interrupteur en haut à droite pour le voir.</p>` : "");
}

function accueil() {
  const avec = S.filter(s => s.glycemies), sup180 = S.filter(s => s.sup180), pers = S.filter(s => s.persistante), ins = pers.filter(s => s.insuline_24h);
  const cible = S.filter(s => s.sup200 || s.hba1c65), sans = cible.filter(s => !s.insuline && !s.ado);
  const sup140 = S.filter(s => s.sup140), hba = sup140.filter(s => s.hba1c);
  $("#kpi").innerHTML = [
    kpi("info", eff(sup180.length), "séjours avec une glycémie ≥ 1,80\u00a0g/L", `sur ${fr.format(avec.length)} séjours avec au moins une glycémie`, sup180.length / avec.length),
    kpi("bon", `${eff(ins.length)} <small>sur ${pers.length}</small>`, "hyperglycémies persistantes traitées par insuline dans les 24 h", pct(ins.length, pers.length), ins.length / pers.length),
    kpi("alerte", eff(sans.length), "séjours à ≥ 2\u00a0g/L ou HbA1c ≥ 6,5\u00a0% sans aucun traitement", `ni insuline ni antidiabétique oral, sur ${cible.length} séjours concernés`, sans.length / cible.length),
    kpi("alerte", `${eff(hba.length)} <small>sur ${sup140.length}</small>`, "HbA1c disponible quand la glycémie dépasse 1,40\u00a0g/L", `${pct(hba.length, sup140.length)}, recommandée par l'ADA`, hba.length / sup140.length)
  ].join("");
  const grp = (f, nom, foc) => { const p = pers.filter(f); return [nom, p.filter(s => s.insuline_24h).length, p.length, foc]; };
  barres($("#barres-insuline"), [[null, "Selon le terrain"],
    grp(s => s.terrain === "diabète documenté", "Diabète documenté"), grp(s => s.terrain.startsWith("HbA1c"), "HbA1c ≥ 6,5 % sans code"),
    grp(s => s.terrain === "pas de diabète connu", "Pas de diabète connu", true), [null, "Selon le lieu"],
    grp(s => s.rea, "Avec réanimation"), grp(s => !s.rea, "Sans réanimation")]);
  const sousIns = S.filter(s => s.insuline), [rea, hors] = [D.hypo.find(h => h[0]), D.hypo.find(h => !h[0])];
  barres($("#barres-protocole"), [[null, "Prévu"], ["Protocole prescrit, séjours sous insuline", sousIns.filter(s => s.protocole).length, sousIns.length],
    [null, "Appliqué : hypoglycémies < 0,70 g/L suivies d'un resucrage tracé dans l'heure"],
    ["En réanimation", rea[3], rea[1]], ["Hors réanimation", hors[3], hors[1], true],
    [null, "Hors réanimation, la glycémie veineuse arrive avec le délai du laboratoire et le resucrage oral n'est pas tracé."]]);
  const tot = [somme(D.distribution, d => d[1]), somme(D.distribution, d => d[2])];
  const valeurs = D.distribution.flatMap(([c, r, h]) => [{ c: c / 100, lieu: `En réanimation · ${fr.format(tot[0])} glycémies`, p: r / tot[0] },
                                                         { c: c / 100, lieu: `Hors réanimation · ${fr.format(tot[1])} glycémies`, p: h / tot[1] }]);
  const panneau = lieu => ({ width: largeur("#fig-distribution", 60), height: 100, title: { text: lieu, anchor: "start", fontSize: 13, fontWeight: 600, color: C.encre, offset: 6 },
    layer: [
      { data: { values: valeurs.filter(v => v.lieu === lieu) }, transform: [{ calculate: "datum.c + 0.1", as: "c2" }], mark: { type: "rect", cornerRadiusTopLeft: 1.5, cornerRadiusTopRight: 1.5, stroke: "#fff", strokeWidth: 0.5 }, encoding: {
          x: { field: "c", type: "quantitative", scale: { domain: [0, 4.1], nice: false }, title: lieu.startsWith("Hors") ? "Glycémie (g/L) ; valeurs ≥ 4 g/L regroupées" : null, axis: { format: ",.1f", values: [0, 0.7, 1.4, 1.8, 2.5, 3, 3.5, 4] } },
          x2: { field: "c2" }, y: { field: "p", type: "quantitative", title: null, scale: { domain: [0, 0.16] }, axis: { format: ".0%", tickCount: 3 } }, y2: { datum: 0 },
          color: { condition: { test: "datum.c >= 1.8 || datum.c < 0.7", value: C.orange }, value: C.bleu },
          tooltip: [{ field: "c", title: "À partir de (g/L)", format: ",.1f" }, { field: "p", title: "Part des glycémies", format: ".1%" }] } },
      { data: { values: [{ x: 0.7 }, { x: 1.8 }] }, mark: { type: "rule", strokeDash: [4, 3], color: C.gris }, encoding: { x: { field: "x", type: "quantitative" } } }] });
  dessiner("#fig-distribution", { vconcat: [...new Set(valeurs.map(v => v.lieu))].map(panneau), spacing: 14 });
}

function revoir() {
  const avec = S.filter(s => s.alertes.length);
  const compte = a => S.filter(s => s.alertes.includes(a)).length;
  $("#filtres-alertes").innerHTML = [[null, `Toutes (${avec.length})`], ...Object.keys(ALERTES).map(a => [a, `${a[0].toUpperCase()}${a.slice(1)} (${eff(compte(a))})`])]
    .map(([a, lib]) => `<button class="puce" data-a="${a ?? ""}" aria-pressed="${(a ?? null) === filtreAlerte}">${lib}</button>`).join("");
  $("#filtres-alertes").querySelectorAll("button").forEach(b => b.onclick = () => { filtreAlerte = b.dataset.a || null; revoir(); });
  $("#definitions-alertes").innerHTML = filtreAlerte ? `<b>${filtreAlerte[0].toUpperCase()}${filtreAlerte.slice(1)}</b> : ${ALERTES[filtreAlerte]}` :
    Object.entries(ALERTES).map(([a, t]) => `<b>${a[0].toUpperCase()}${a.slice(1)}</b> : ${t}`).join("<br>");
  const liste = avec.filter(s => !filtreAlerte || s.alertes.includes(filtreAlerte)).sort((a, b) => b.alertes.length - a.alertes.length || (b.gmax ?? 0) - (a.gmax ?? 0));
  $("#table-revoir").innerHTML = `<thead><tr><th>Patient · séjour</th><th>Âge, sexe</th><th>Lieu</th><th>Terrain</th><th class="num">Glycémie max</th><th class="num">Hypos</th><th>Traitement</th><th>À revoir</th></tr></thead><tbody>` +
    liste.map(s => `<tr class="clic" data-p="${s.patient}" data-r="${s.rang}"><td><b>${s.patient}</b><br><span class="petit">séjour ${s.rang}/${s.sejours} · ${fr.format(s.duree)} j</span></td>
      <td>${s.age} ans, ${s.sexe}</td><td>${s.rea ? "Réanimation" : s.famille ? s.famille[0].toUpperCase() + s.famille.slice(1) : "—"}</td><td>${terrain(s)}</td>
      <td class="num">${gl(s.gmax)}</td><td class="num">${s.hypos ? `${s.hypos} <span class="petit">(${s.hypos_resucrees} resucrée${s.hypos_resucrees > 1 ? "s" : ""})</span>` : "—"}</td>
      <td><div class="puces">${traitements(s)}</div></td><td><div class="puces">${s.alertes.map(a => `<span class="puce alerte">${a}</span>`).join("")}</div></td></tr>`).join("") + "</tbody>";
  $("#table-revoir").querySelectorAll("tr.clic").forEach(tr => tr.onclick = () => location.hash = `#dossier/${tr.dataset.p}/${tr.dataset.r}`);
}

const terrain = s => `<span class="puce ${s.terrain === "pas de diabète connu" ? "neutre" : "info"}">${s.terrain}</span>`;
const traitements = s => [s.insuline && "Insuline", s.ado && "Antidiabétique oral", s.protocole && "Protocole hypo"].filter(Boolean)
  .map(t => `<span class="puce bon">${t}</span>`).join("") || `<span class="puce ${s.alertes.includes("non traitée") ? "alerte" : "neutre"}">Aucun</span>`;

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
    <div class="onglets" style="margin:14px 0">${sej.map(x => `<button data-r="${x.rang}" ${x === s ? "aria-current=true" : ""}>Séjour ${x.rang} · ${fr.format(x.duree)} j${x.rea ? " · réa" : ""}${x.alertes.length ? ` · <b style="color:${x === s ? "#ffb27a" : C.orange}">${x.alertes.length}</b>` : ""}</button>`).join("")}</div>
    <div class="faits"><div><b>${fr.format(s.duree)} j</b><span>durée${s.urgences ? ", arrivée aux urgences" : ""}</span></div><div><b>${s.rea ? "Oui" : "Non"}</b><span>passage en réanimation</span></div>
      <div><b>${s.glycemies}</b><span>glycémies</span></div><div><b>${gl(s.gmin)} – ${gl(s.gmax)}</b><span>glycémie min – max (g/L)</span></div>
      <div><b>${hba.length ? `${fr.format(hba[hba.length - 1][1])} %` : "—"}</b><span>HbA1c ${hba.length ? `(J${hba[hba.length - 1][0]})` : "dans l'année : aucune"}</span></div>
      <div><b>${s.deces ? "Décès" : "Vivant"}</b><span>à la sortie</span></div></div>
    <p style="margin-top:14px;font-size:17px">${resumeClinique(s, hba)}</p>
    <div class="puces" style="margin-top:10px">${traitements(s)}${s.alertes.map(a => `<span class="puce alerte" title="${echapper(ALERTES[a])}">${a}</span>`).join("")}</div></div>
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
  if (s.persistante) phrases.push(`Hyperglycémie persistante, jusqu'à ${gl(s.gmax)} g/L, ${s.insuline_24h ? "traitée par insuline dans les 24 h" : "<b>sans insuline dans les 24 h</b>"}`);
  else if (s.sup180) phrases.push(`Au moins une glycémie ≥ 1,80 g/L (maximum ${gl(s.gmax)} g/L)`);
  else if (s.glycemies) phrases.push(`Glycémies entre ${gl(s.gmin)} et ${gl(s.gmax)} g/L`);
  else phrases.push("Aucune glycémie pendant le séjour");
  if (s.hypos) phrases.push(`${s.hypos} hypoglycémie${s.hypos > 1 ? "s" : ""} < 0,70 g/L, dont ${s.hypos_resucrees} resucrée${s.hypos_resucrees > 1 ? "s" : ""} dans l'heure`);
  if (s.insuline) phrases.push(s.protocole ? "protocole hypoglycémie prescrit" : "<b>pas de protocole hypoglycémie prescrit</b>");
  if (s.sup140) phrases.push(hba.length ? `HbA1c ${fr.format(hba[hba.length - 1][1])} % (J${hba[hba.length - 1][0]})` : "<b>pas d'HbA1c dans l'année</b>");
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
  legende($("#legende-frise"), [["Glycémie veineuse", C.bleu, "rond"], ["Capillaire", C.ambre, "rond"], ["Gaz du sang", C.ciel, "rond"], ["Réanimation", C.rea],
    ["Insuline rapide", C.rose], ["Basale", C.prune], ["IV continue", C.encre], ["Pour hyperkaliémie (exclue)", C.clair], ["Resucrage", C.vert], ["Antidiabétique oral", C.ocre], ["Nutrition", C.nutri]]);
  const etiquette = "'J' + floor(datum.value) + (datum.value % 1 ? ' ' + round((datum.value % 1) * 24) + ' h' : '')";
  const x = (titre) => ({ field: "j", type: "quantitative", title: titre, ...xs, axis: { labelExpr: etiquette, labelOverlap: true } });
  const W = largeur("#fig-frise", 175);
  dessiner("#fig-frise", { vconcat: [
    { width: W, height: 250, layer: [
      { data: { values: rea }, mark: { type: "rect", color: C.rea }, encoding: { x: { field: "j0", type: "quantitative", ...xs, title: null }, x2: { field: "j1" }, y: { datum: 0, type: "quantitative" }, y2: { datum: ymax } } },
      { data: { values: [{ y: 0.7, t: "0,70" }, { y: 1.8, t: "1,80" }] }, layer: [
        { mark: { type: "rule", strokeDash: [5, 4] }, encoding: { y: { field: "y", type: "quantitative" }, color: { field: "t", scale: { range: [C.vert, C.orange] } } } }] },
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
                                                                 range: ["#ecd3e3", "#cfe9de", "#eadfbd", C.nutri, "#e3d2ad"] } },
          tooltip: [{ field: "lib", title: "Prescription" }, { field: "poso", title: "Posologie" }] } },
      { data: { values: a }, mark: { type: "tick", thickness: 2.5, bandSize: 18 }, encoding: { x: { field: "j", type: "quantitative", ...xs }, y: { field: "ligne", type: "nominal", sort: LIGNES_FRISE },
          color: { field: "type", type: "nominal", scale: { domain: Object.keys(DONNES), range: Object.values(DONNES) } },
          tooltip: [{ field: "quand", title: "Moment" }, { field: "lib", title: "Donné" }, { field: "dose", title: "Dose" }, { field: "type", title: "Classe" }] } }],
      resolve: { scale: { color: "independent" } } }],
    resolve: { scale: { x: "shared", color: "independent" } }, spacing: 6, padding: { left: 12, right: 8, top: 4, bottom: 4 } });
}

function population() {
  const t = D.table1, groupes = { 0: "Population", 4: "Séjour", 9: "Terrain", 13: "Glycémie et traitement", 17: "Devenir" };
  $("#table1").innerHTML = `<thead><tr><th></th>${t.colonnes.map(c => `<th class="num">${c}</th>`).join("")}</tr></thead><tbody>` +
    t.lignes.map(([nom, genre, cel], i) => (groupes[i] ? `<tr class="groupe"><td colspan="${t.colonnes.length + 1}">${groupes[i]}</td></tr>` : "") +
      `<tr><td>${nom}</td>${cel.map(c => `<td class="num">${genre === "n" ? eff(c) : genre === "pct" ? (petit(c[0]) ? "< 5" : `${fr.format(c[0])} (${pct(c[0], c[1])})`) : c ?? "—"}</td>`).join("")}</tr>`).join("") + "</tbody>";
  const champs = [["age_min", "Âge minimal", "number", "0"], ["age_max", "Âge maximal", "number", "100"], ["sexe", "Sexe", ["Tous", "F", "M"]],
    ["terrain", "Terrain", ["Tous", "diabète documenté", "HbA1c ≥ 6,5 % sans code", "pas de diabète connu"]], ["rea", "Réanimation", ["Tous", "avec", "sans"]],
    ["gmax", "Glycémie maximale au moins", ["aucun seuil", "1,40 g/L", "1,80 g/L", "2,00 g/L", "3,00 g/L"]], ["insuline", "Insuline administrée", ["Tous", "oui", "non"]],
    ["ado", "Antidiabétique oral", ["Tous", "oui", "non"]], ["nutrition", "Nutrition artificielle", ["Tous", "oui", "non"]]];
  if (!$("#filtres-cohorte").children.length) {
    $("#filtres-cohorte").innerHTML = champs.map(([id, lib, type, def]) => `<label>${lib}${Array.isArray(type) ? `<select id="f-${id}">${type.map(o => `<option>${o}</option>`).join("")}</select>` :
      `<input type="number" id="f-${id}" value="${def}" min="0" max="100">`}</label>`).join("") +
      `<label>Exemple<button class="puce" id="f-jury" style="justify-self:start;margin-top:6px">≥ 70 ans, diabétiques, sous insuline</button></label>`;
    $("#filtres-cohorte").querySelectorAll("select,input").forEach(e => e.oninput = cohorte);
    $("#f-jury").onclick = () => { $("#f-age_min").value = 70; $("#f-terrain").value = "diabète documenté"; $("#f-insuline").value = "oui"; cohorte(); };
  }
  cohorte();
}

function cohorte() {
  const v = id => $(`#f-${id}`).value, oui = (val, b) => val === "Tous" || (val === "oui" || val === "avec") === b;
  const seuil = { "aucun seuil": 0, "1,40 g/L": 1.4, "1,80 g/L": 1.8, "2,00 g/L": 2, "3,00 g/L": 3 }[v("gmax")];
  const l = S.filter(s => s.age >= +v("age_min") && s.age <= +v("age_max") && (v("sexe") === "Tous" || s.sexe === v("sexe")) && (v("terrain") === "Tous" || s.terrain === v("terrain"))
    && oui(v("rea"), s.rea) && (s.gmax ?? 0) >= seuil && oui(v("insuline"), s.insuline) && oui(v("ado"), s.ado) && oui(v("nutrition"), s.nutrition));
  const np = new Set(l.map(s => s.patient)).size;
  $("#resultat-cohorte").innerHTML = `<div><b>${eff(l.length)}</b> séjours</div><div><b>${eff(np)}</b> patients</div><span class="note">sur 275 séjours et 100 patients</span>`;
  $("#table-cohorte").innerHTML = petit(l.length) ? `<tbody><tr><td class="petit">Moins de 5 séjours : la liste est masquée, comme dans un entrepôt hospitalier. Décochez « Effectifs &lt; 5 masqués » pour la voir.</td></tr></tbody>` :
    `<thead><tr><th>Patient · séjour</th><th>Âge, sexe</th><th>Terrain</th><th class="num">Glycémie max</th><th>Traitement</th></tr></thead><tbody>` +
    l.slice(0, 60).map(s => `<tr class="clic" data-p="${s.patient}" data-r="${s.rang}"><td><b>${s.patient}</b> <span class="petit">séjour ${s.rang}/${s.sejours}</span></td><td>${s.age} ans, ${s.sexe}</td><td>${terrain(s)}</td><td class="num">${gl(s.gmax)}</td><td><div class="puces">${traitements(s)}</div></td></tr>`).join("") +
    (l.length > 60 ? `<tr><td colspan="5" class="petit">… et ${l.length - 60} autres séjours</td></tr>` : "") + "</tbody>";
  $("#table-cohorte").querySelectorAll("tr.clic").forEach(tr => tr.onclick = () => location.hash = `#dossier/${tr.dataset.p}/${tr.dataset.r}`);
}

const STATUTS = { tout: "Gardée entière", "2 colonnes": "Gardée en partie", "5 items": "Gardée en partie", "lignes du thème": "Gardée en partie", "3 mesures": "Gardée en partie",
  dictionnaire: "Dictionnaire", "écartée": "Écartée" };
const COUL_STATUT = { "Gardée entière": C.encre, "Gardée en partie": C.bleu, Dictionnaire: C.ciel, "Écartée": "#cfcbc2" };
const COLONNES = { requete: "requête", libelles_absents_de_l_autre: "libellés absents de l'autre", sejours: "séjours", avec_glycemie: "avec glycémie",
  au_moins_une_sup180: "≥ 1,80 g/L", hyperglycemie_persistante: "persistante", insuline_24h: "insuline 24 h", hba1c_si_sup140: "HbA1c si > 1,40", sup140: "> 1,40 g/L",
  glycemie_sup200_ou_hba1c_sup65: "≥ 2 g/L ou HbA1c ≥ 6,5 %", dont_sans_traitement: "dont sans traitement", sous_insuline: "sous insuline",
  dont_protocole_resucrage: "dont protocole hypo", hypoglycemies: "hypoglycémies", dont_resucrage_1h: "dont resucrées en 1 h" };
const DOMAINES = { biologie: "Biologie", medicament: "Médicaments", race: "Origine déclarée", ethnie: "Ethnie", unite: "Unités", voie: "Voies d'administration",
  service: "Services", reanimation: "Réanimation", omr: "Mesures ambulatoires", nutrition: "Nutrition", sexe: "Sexe" };

function demarche() {
  const V = D.volumetrie.map(([module, table, lignes, colonnes, patients, statut, gardees, cible]) => ({ module, table, lignes, colonnes, patients: patients ?? "—", statut, gardees, cible,
    groupe: STATUTS[statut], etiquette: statut === "tout" || statut === "dictionnaire" ? fr.format(lignes) : statut === "écartée" ? fr.format(lignes) : `${fr.format(lignes)} → ${fr.format(gardees)}` }));
  legende($("#legende-volumetrie"), [["Gardée entière", C.encre], ["Gardée en partie : lignes gardées", C.bleu], ["lignes écartées", "#b3d4ea"], ["Dictionnaire", C.ciel], ["Écartée", "#cfcbc2"]]);
  dessiner("#fig-volumetrie", { width: "container", height: { step: 21 }, data: { values: V }, encoding: { y: { field: "table", type: "nominal", sort: { field: "lignes", op: "max", order: "descending" }, title: null,
      axis: { labelFontSize: 13, labelColor: C.encre, domain: false, ticks: false, labelFont: "SFMono-Regular, Menlo, Consolas, monospace" } } },
    layer: [
      { mark: { type: "bar", cornerRadiusEnd: 3, height: { band: 0.7 } }, encoding: { x: { field: "lignes", type: "quantitative", scale: { type: "log", domain: [50, 2e6] }, title: "Lignes (échelle logarithmique)", axis: { format: "~s", grid: true } }, x2: { datum: 50 },
          color: { field: "groupe", type: "nominal", scale: { domain: Object.keys(COUL_STATUT), range: Object.values(COUL_STATUT) } }, opacity: { condition: { test: "datum.groupe === 'Gardée en partie'", value: 0.35 }, value: 1 },
          tooltip: [{ field: "table" }, { field: "module", title: "Module" }, { field: "lignes", title: "Lignes", format: "," }, { field: "colonnes", title: "Colonnes" }, { field: "patients", title: "Patients" },
                    { field: "statut", title: "Ce que nous gardons" }, { field: "gardees", title: "Lignes gardées", format: "," }, { field: "cible", title: "Cible OMOP" }] } },
      { transform: [{ filter: "datum.groupe === 'Gardée en partie' && datum.gardees > 0" }], mark: { type: "bar", cornerRadiusEnd: 3, height: { band: 0.7 }, color: C.bleu },
        encoding: { x: { field: "gardees", type: "quantitative" }, x2: { datum: 50 } } },
      { mark: { type: "text", align: "left", dx: 6, fontSize: 12, color: C.gris }, encoding: { x: { field: "lignes", type: "quantitative" }, text: { field: "etiquette" } } }] });
  const garde = V.filter(v => v.groupe !== "Écartée"), om = somme(D.omop, o => o[1]), th = Object.fromEntries(D.theme);
  const etapes = [["MIMIC-IV demo 2.2", `${V.length} tables · ${fr.format(somme(V, v => v.lignes))} lignes`, "100 patients, 275 séjours, 34 fichiers vérifiés par leur empreinte", somme(V, v => v.lignes)],
    ["Périmètre retenu", `${garde.length - 1} tables + 1 dictionnaire · ${fr.format(somme(garde, v => v.lignes))} lignes`, `les ${V.length - garde.length} autres tables sont hors thème ou redondantes`, somme(garde, v => v.lignes)],
    ["Lignes utiles au thème", `${fr.format(somme(garde, v => v.gardees))} lignes`, "5 items de réanimation sur 1 318, administrations du thème, 3 mesures ambulatoires, fréquence des prescriptions", somme(garde, v => v.gardees)],
    ["Entrepôt OMOP CDM 5.4", `10 tables cliniques · ${fr.format(om)} lignes`, "identifiants re-pseudonymisés, doublons écartés, concepts standard", om],
    ["Couche thématique", `${fr.format(th["séjours"])} séjours · ${fr.format(th["glycémies"])} glycémies · ${fr.format(th["administrations"])} administrations`, "les indicateurs calculés par séjour", th["séjours"] + th["glycémies"] + th["administrations"]]];
  const max = Math.sqrt(etapes[0][3]);
  $("#entonnoir").innerHTML = etapes.map(([titre, chiffre, detail, n], i) => `<div class="etape"><span class="rang">${i + 1}</span><b>${titre}</b><strong>${chiffre}</strong><span class="petit">${detail}</span>
    <div class="jauge"><i style="width:${Math.max(3, Math.round(100 * Math.sqrt(n) / max))}%"></i></div></div>`).join("");
  schema(garde);
  $("#table-alignements").innerHTML = `<thead><tr><th>Domaine</th><th class="num">Termes</th><th class="num">Alignés</th><th class="num">dont ambigus</th><th class="num">Non alignés</th><th class="num">Regroupés</th></tr></thead><tbody>` +
    D.alignements.map(([d, n, a, amb, non, reg]) => `<tr><td>${DOMAINES[d] ?? d}</td><td class="num">${n}</td><td class="num">${a}</td><td class="num">${amb || "—"}</td><td class="num">${non || "—"}</td><td class="num">${reg || "—"}</td></tr>`).join("") +
    `<tr><td><b>Total</b></td>${[1, 2, 3, 4, 5].map(i => `<td class="num"><b>${somme(D.alignements, a => a[i])}</b></td>`).join("")}</tr></tbody>`;
  $("#table-omop").innerHTML = `<tbody>${D.omop.map(([t, n]) => `<tr><td class="code">${t}</td><td class="num">${fr.format(n)}</td></tr>`).join("")}<tr><td><b>Total</b></td><td class="num"><b>${fr.format(om)}</b></td></tr></tbody>`;
  $("#requetes").innerHTML = D.requetes.map((r, i) => `<div class="carte" style="${i > 2 ? "grid-column:1/-1" : ""}"><span class="surtitre">Q${i + 1}</span><h3>${r.titre}</h3><p class="note" style="margin:4px 0 12px">${r.phrase}</p>
    <div class="tableau"><table><thead><tr>${r.colonnes.map(c => `<th class="${i > 2 && c !== "strate" && c !== "groupe" ? "num" : ""}">${COLONNES[c] ?? c.replaceAll("_", " ")}</th>`).join("")}</tr></thead><tbody>${r.lignes.map(l => `<tr>${l.map(v => `<td class="${typeof v === "number" ? "num" : ""}">${typeof v === "number" ? eff(v) : echapper(v ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <details><summary>Voir la requête SQL</summary><pre class="code">${echapper(r.sql)}</pre></details></div>`).join("");
  $("#table-qualite").innerHTML = `<thead><tr><th>Catégorie</th><th>Contrôle</th><th class="num">Valeur</th><th>Attendu</th><th>Statut</th></tr></thead><tbody>` +
    D.qualite.map(([c, n, v, a, st]) => `<tr><td>${c}</td><td>${echapper(n)}</td><td class="num">${v == null ? "—" : fr.format(v)}</td><td>${echapper(a)}</td><td class="${st}">${st}</td></tr>`).join("") + "</tbody>";
}

function schema(garde) {
  const sources = garde.filter(v => v.cible && v.groupe !== "Dictionnaire"), cibles = ["PERSON", "DEATH", "VISIT_OCCURRENCE", "OBSERVATION_PERIOD", "VISIT_DETAIL", "CONDITION_OCCURRENCE", "OBSERVATION", "MEASUREMENT", "DRUG_EXPOSURE", "PROCEDURE_OCCURRENCE"];
  const ordre = ["patients", "admissions", "icustays", "services", "diagnoses_icd", "labevents", "chartevents", "omr", "prescriptions", "pharmacy", "emar", "inputevents"];
  sources.sort((a, b) => ordre.indexOf(a.table) - ordre.indexOf(b.table));
  const W = 1000, h = 34, y0 = 20, H = y0 * 2 + Math.max(sources.length, cibles.length) * h, xs = 210, xc = 740;
  const ys = i => y0 + i * h * (Math.max(sources.length, cibles.length) / sources.length) + h / 2, yc = i => y0 + i * h * (Math.max(sources.length, cibles.length) / cibles.length) + h / 2;
  const couleur = { PERSON: C.encre, DEATH: C.encre, VISIT_OCCURRENCE: C.ciel, OBSERVATION_PERIOD: C.ciel, VISIT_DETAIL: C.ciel, CONDITION_OCCURRENCE: C.prune, OBSERVATION: C.prune,
                    MEASUREMENT: C.bleu, DRUG_EXPOSURE: C.rose, PROCEDURE_OCCURRENCE: C.ocre };
  const liens = sources.flatMap((s, i) => s.cible.split(", ").map(c => [i, cibles.indexOf(c.replace(" (sig)", "")), c.includes("(sig)")])).filter(l => l[1] >= 0);
  $("#schema").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Correspondances des tables MIMIC vers les tables OMOP">
    ${liens.map(([i, j, sig]) => `<path d="M${xs + 8} ${ys(i)} C ${(xs + xc) / 2} ${ys(i)}, ${(xs + xc) / 2} ${yc(j)}, ${xc - 8} ${yc(j)}" fill="none" stroke="${couleur[cibles[j]]}" stroke-opacity=".45" stroke-width="${sig ? 1.5 : 3}" ${sig ? 'stroke-dasharray="5 4"' : ""}/>`).join("")}
    ${sources.map((s, i) => `<g><rect x="10" y="${ys(i) - 13}" width="${xs - 2}" height="26" rx="7" fill="#fff" stroke="${C.ligne}"/><text x="22" y="${ys(i) + 5}" font-family="SFMono-Regular,Menlo,Consolas,monospace" font-size="13" fill="${C.encre}">${s.table}</text>
      <text x="${xs - 4}" y="${ys(i) + 5}" text-anchor="end" font-size="11" fill="${C.gris}" font-family="Source Sans 3, sans-serif">${s.statut === "tout" ? "tout" : s.statut}</text></g>`).join("")}
    ${cibles.map((c, j) => `<g><rect x="${xc}" y="${yc(j) - 13}" width="${W - xc - 10}" height="26" rx="7" fill="${couleur[c]}" fill-opacity=".12" stroke="${couleur[c]}" stroke-opacity=".5"/>
      <text x="${xc + 12}" y="${yc(j) + 5}" font-family="SFMono-Regular,Menlo,Consolas,monospace" font-size="13" font-weight="600" fill="${C.encre}">${c}</text></g>`).join("")}
    <text x="10" y="12" font-size="12" font-weight="700" fill="${C.gris}" font-family="Source Sans 3, sans-serif">MIMIC-IV</text><text x="${xc}" y="12" font-size="12" font-weight="700" fill="${C.gris}" font-family="Source Sans 3, sans-serif">OMOP CDM 5.4</text></svg>
    <p class="petit" style="margin-top:8px">En pointillé : la fréquence de la pharmacie, chargée dans DRUG_EXPOSURE.sig (« si besoin »). Le dictionnaire d_items fournit les libellés de réanimation.</p>`;
}

function apropos() {
  $("#meta").innerHTML = `MIMIC-IV Clinical Database Demo 2.2 (PhysioNet, licence ODbL) : 100 patients du Beth Israel Deaconess Medical Center (Boston), désidentifiés, dates décalées.
    Entrepôt OMOP CDM 5.4 construit le ${new Date(D.meta.construit).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}, vocabulaires Athena ${D.meta.vocabulaire}.
    Les petits effectifs (1 à 4) sont masqués par défaut dans les tableaux agrégés.`;
}

const PAGES = { accueil, revoir, dossier, population, demarche, apropos };

function router() {
  const [page = "accueil", ...args] = location.hash.slice(1).split("/").filter(Boolean);
  const nom = PAGES[page] ? page : "accueil";
  document.querySelectorAll("main > section").forEach(s => s.hidden = s.id !== nom);
  document.querySelectorAll("nav a").forEach(a => a.toggleAttribute("aria-current", a.getAttribute("href") === `#${nom}`));
  if (nom === "dossier" || !rendues.has(nom)) { PAGES[nom](...args); rendues.add(nom); }
  if (!args.length) scrollTo(0, 0);
}

fetch("donnees.json").then(r => r.json()).then(d => {
  D = d;
  S = D.sejours.map(r => Object.fromEntries(D.colonnes.map((c, i) => [c, r[i]])));
  $("#attente").remove();
  $("#masquer").onchange = e => { masquer = e.target.checked; rendues.clear(); router(); };
  $("#recherche").oninput = listePatients;
  addEventListener("hashchange", router);
  let attente;
  addEventListener("resize", () => { clearTimeout(attente); attente = setTimeout(() => { rendues.clear(); router(); }, 250); });
  router();
});
