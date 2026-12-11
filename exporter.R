source("chemins.R")
library(jsonlite)
con <- entrepot()
q <- function(s) dbGetQuery(con, s)
oui <- function(x) x %in% TRUE
tableau <- function(texte, ...) read.table(text = texte, sep = "|", quote = "", comment.char = "", ...)

# Tables sources ----
retenues <- tableau(row.names = 1, "
patients|tout|PERSON, DEATH
admissions|sans l’origine ethnique|VISIT_OCCURRENCE, OBSERVATION_PERIOD, OBSERVATION
transfers|lignes du thème|VISIT_OCCURRENCE
icustays|tout|VISIT_DETAIL
services|tout|VISIT_DETAIL
diagnoses_icd|tout|CONDITION_OCCURRENCE, OBSERVATION, PROCEDURE_OCCURRENCE, MEASUREMENT
labevents|tout|MEASUREMENT
prescriptions|tout|DRUG_EXPOSURE
pharmacy|2 colonnes|DRUG_EXPOSURE (sig)
emar|lignes du thème|DRUG_EXPOSURE
emar_detail|lignes de l’insuline|DRUG_EXPOSURE (produit, dose)
chartevents|5 items|MEASUREMENT
inputevents|lignes du thème|DRUG_EXPOSURE, PROCEDURE_OCCURRENCE
omr|4 mesures|MEASUREMENT
d_items|dictionnaire|libellés")
brutes <- c("patients", "admissions", "icustays", "services", "diagnoses_icd", "d_items", "transfers")
g <- q(paste(c("SELECT src_table, count(*) FROM (SELECT src_table FROM alim.etl.mesure WHERE src_table <> 'omr' UNION ALL SELECT src_table FROM alim.etl.medicament
                UNION ALL SELECT 'inputevents' FROM alim.etl.nutrition_omop) GROUP BY 1",
               "SELECT 'emar_detail', count(*) FROM alim.brut.emar_detail",
               "SELECT 'omr', count(*) FROM alim.brut.omr WHERE result_name IN ('BMI (kg/m2)', 'Weight (Lbs)', 'Height (Inches)', 'Blood Pressure')",
               sprintf("SELECT '%s', count(*) FROM alim.brut.%s", brutes, brutes),
               "SELECT 'pharmacy', count(*) FROM alim.brut.pharmacy WHERE pharmacy_id IN (SELECT pharmacy_id FROM alim.brut.prescriptions)"), collapse = " UNION ALL "))
gardees <- setNames(g[[2]], g[[1]])
volumetrie <- lapply(sort(Sys.glob(file.path(mimic, "*", "*.csv.gz")), method = "radix"), function(f) {
  t <- sub(".csv.gz", "", basename(f), fixed = TRUE)
  k <- q(sprintf("DESCRIBE FROM read_csv('%s', sample_size = -1)", f))$column_name
  n <- q(sprintf("SELECT count(*), %s FROM read_csv('%s', sample_size = -1, all_varchar = true)", if ("subject_id" %in% k) "count(DISTINCT subject_id)" else "NULL", f))
  r <- if (t %in% rownames(retenues)) c(retenues[t, ], gardees[[t]]) else list("écartée", "", 0)
  list(basename(dirname(f)), t, n[[1]], length(k), n[[2]], r[[1]], r[[3]], r[[2]])
})
volumetrie <- volumetrie[order(-sapply(volumetrie, `[[`, 3))]

# Séjours ----
sejours <- q("
WITH hypo AS (SELECT visit_occurrence_id, count(*) n, count(*) FILTER (WHERE resucrage_1h) r, count(*) FILTER (WHERE v < 54) s,
                     count(*) FILTER (WHERE v < 54 AND resucrage_1h) sr,
                     count(*) FILTER (WHERE v < 54 AND controle_1h) sc FROM theme.hypoglycemie GROUP BY 1)
SELECT s.visit_occurrence_id AS id, p.person_source_value AS patient, p.person_id::INT AS num,
       row_number() OVER (PARTITION BY s.person_id ORDER BY s.debut, s.visit_occurrence_id)::INT AS rang, count(*) OVER (PARTITION BY s.person_id)::INT AS sejours,
       year(s.debut) - p.year_of_birth AS age, CASE p.gender_concept_id WHEN 8532 THEN 'F' ELSE 'M' END AS sexe,
       v.visit_concept_id = 262 AS urgences, round((epoch(s.fin) - epoch(s.debut)) / 86400, 1) AS duree, s.passage_reanimation AS rea,
       round((epoch(s.debut) - epoch(min(s.debut) OVER (PARTITION BY s.person_id))) / 86400, 1) AS j0,
       (SELECT arg_min(f.famille, (d.visit_detail_start_datetime, d.visit_detail_id)) FROM omop.visit_detail d JOIN 'alignements/services.csv' f ON f.code_source = d.visit_detail_source_value
         WHERE d.visit_occurrence_id = s.visit_occurrence_id) AS famille,
       CASE WHEN s.diabete_code_sejour OR s.diabete_code_avant THEN 'diabète documenté' WHEN s.hba1c_sup65 THEN 'HbA1c ≥ 6,5 % sans code'
            ELSE 'pas de diabète connu' END AS terrain,
       round(t.imc, 1) AS imc, coalesce(s.n_glycemies, 0)::INT AS glycemies, round(s.glycemie_max / 100, 2) AS gmax, round(s.glycemie_min / 100, 2) AS gmin,
       s.sup200, s.sup250, s.insuline_6h, s.insuline_sejour AS insuline,
       s.antidiabetique_oral AS ado, s.protocole_resucrage AS protocole, s.hba1c_disponible AS hba1c, s.hba1c_sup65_recente AS hba1c65,
       s.nutrition_artificielle AS nutrition, coalesce(h.n, 0)::INT AS hypos, coalesce(h.r, 0)::INT AS hypos_resucrees,
       coalesce(h.s, 0)::INT AS severes, coalesce(h.sr, 0)::INT AS severes_resucrees, coalesce(h.sc, 0)::INT AS severes_controlees,
       EXISTS (SELECT 1 FROM omop.death d WHERE d.person_id = s.person_id AND d.death_datetime BETWEEN s.debut AND s.fin + INTERVAL 1 DAY) AS deces,
       (SELECT arg_min(d.visit_detail_source_value, (d.visit_detail_start_datetime, d.visit_detail_id)) FROM omop.visit_detail d
         WHERE d.visit_occurrence_id = s.visit_occurrence_id AND d.visit_detail_concept_id = 9201) AS service,
       EXISTS (SELECT 1 FROM alim.brut.emar e JOIN alim.etl.sejour j ON j.src_hadm_id = e.hadm_id WHERE j.visit_occurrence_id = s.visit_occurrence_id) AS emar,
       EXISTS (SELECT 1 FROM omop.drug_exposure d WHERE d.visit_occurrence_id = s.visit_occurrence_id AND d.drug_type_concept_id = 32838
                 AND d.drug_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble IN ('insuline', 'antidiabetique_non_insuline'))) AS prescrit,
       dd.type_diabete AS type, dd.insuline_long_cours AS z794, dd.complications, dd.maladie_cv AS cv, dd.insuffisance_cardiaque AS ic, dd.maladie_renale AS mrc,
       round(dd.dfg_min) AS dfg_min, dd.hba1c_derniere AS a1c, dd.classes, dd.jours_matin_sup126 AS matin126, dd.sup200_hors_expo AS sup200d,
       dd.langue, round(dd.ldl) AS ldl, round(dd.rac) AS rac, round(dd.pas) AS pas, round(dd.pad) AS pad, round(dd.fib4, 2) AS fib4
FROM theme.sejour s
LEFT JOIN theme.diabete dd USING (visit_occurrence_id)
JOIN omop.person p USING (person_id)
JOIN omop.visit_occurrence v USING (visit_occurrence_id)
LEFT JOIN theme.patient t USING (person_id)
LEFT JOIN hypo h USING (visit_occurrence_id)
ORDER BY p.person_source_value, rang")
alertes <- with(sejours, cbind(
  "hypo sévère sans resucrage" = severes > severes_resucrees,
  "sans protocole hypo" = oui(insuline) & !oui(protocole),
  "sulfamide après 70 ans" = age >= 70 & sapply(classes, function(k) "sulfamide" %in% k),
  "≥ 2,5 g/L sans insuline 6 h" = oui(sup250) & !oui(insuline_6h),
  "sans traitement" = oui(matin126 >= 1 | hba1c65) & !oui(insuline) & !oui(ado),
  "HbA1c non dosée" = terrain != "pas de diabète connu" & !oui(hba1c),
  "diabète à dépister" = terrain == "pas de diabète connu" & oui(sup200d | matin126 >= 1) & !oui(hba1c),
  "metformine et DFG < 30" = sapply(classes, function(k) "metformine" %in% k) & oui(dfg_min < 30)))
sejours$alertes <- apply(alertes, 1, function(a) I(colnames(alertes)[a]), simplify = FALSE)
for (k in c("complications", "classes")) sejours[[k]] <- lapply(sejours[[k]], function(x) if (length(x)) I(x) else x)

# Frise de chaque séjour ----
heures <- function(t, debut = "v.visit_start_datetime") sprintf("round((epoch(%s) - epoch(%s)) / 3600, 2)", t, debut)
ens <- function(e) sprintf("(SELECT concept_id FROM theme.ensemble WHERE ensemble = '%s')", e)
frise <- lapply(list(
  g = paste("SELECT g.visit_occurrence_id,", heures("CASE WHEN min(g.v) < 70 THEN arg_min(g.t, g.v) ELSE arg_max(g.t, g.v) END"), ",
                    round(CASE WHEN min(g.v) < 70 THEN min(g.v) ELSE max(g.v) END / 100, 2)
             FROM theme.glycemie g JOIN omop.visit_occurrence v USING (visit_occurrence_id)
             GROUP BY g.visit_occurrence_id, v.visit_start_datetime, date_trunc('hour', g.t) ORDER BY ALL"),
  a = paste("SELECT d.visit_occurrence_id,", heures("d.drug_exposure_start_datetime"), ",
                    CASE WHEN a.ensemble = 'resucrage' THEN 'resucrage' WHEN d.drug_concept_id IN", ens("antidiabetique_non_insuline"), "THEN 'antidiabétique oral'
                         WHEN a.drug_exposure_id IS NULL THEN 'insuline pour hyperkaliémie'
                         WHEN d.route_source_value = 'IV DRIP' OR (d.route_source_value = 'IV' AND d.drug_exposure_end_datetime > d.drug_exposure_start_datetime + INTERVAL 1 MINUTE) THEN 'insuline IV continue'
                         WHEN a.classe = 'basale' THEN 'insuline basale' WHEN a.classe = 'mélange' THEN 'insuline mélange'
                         WHEN a.classe = 'rapide' THEN 'insuline rapide' ELSE 'insuline non typée' END,
                    d.drug_source_value, round(d.quantity, 1), d.dose_unit_source_value
             FROM omop.drug_exposure d JOIN omop.concept c ON c.concept_id = d.drug_concept_id AND d.drug_concept_id <> 0 JOIN omop.visit_occurrence v USING (visit_occurrence_id)
             LEFT JOIN theme.administration a USING (drug_exposure_id)
             WHERE d.drug_type_concept_id = 32818 AND (a.drug_exposure_id IS NOT NULL OR d.drug_concept_id IN", ens("antidiabetique_non_insuline"),
            "OR d.drug_concept_id IN", ens("insuline"), ") ORDER BY ALL"),
  p = paste("SELECT d.visit_occurrence_id,", heures("d.drug_exposure_start_datetime"), ",", heures("d.drug_exposure_end_datetime"), ",
                    CASE WHEN d.drug_concept_id IN", ens("insuline_rapide"), "AND d.drug_concept_id IN", ens("insuline_basale"), "THEN 'insuline mélange'
                         WHEN d.drug_concept_id IN", ens("insuline_basale"), "THEN 'insuline basale'
                         WHEN d.drug_concept_id IN", ens("insuline_rapide"), "THEN 'insuline rapide'
                         WHEN d.drug_concept_id IN", ens("insuline"), "THEN 'insuline non typée'
                         WHEN d.drug_concept_id IN", ens("antidiabetique_non_insuline"), "THEN 'antidiabétique oral' ELSE 'protocole hypoglycémie' END,
                    d.drug_source_value, d.sig
             FROM omop.drug_exposure d JOIN omop.visit_occurrence v USING (visit_occurrence_id)
             WHERE d.drug_type_concept_id = 32838 AND (d.drug_concept_id IN", ens("insuline"), "OR d.drug_concept_id IN", ens("antidiabetique_non_insuline"),
            "OR d.drug_concept_id IN", ens("protocole_resucrage"), "AND d.sig ILIKE '%PRN%') ORDER BY ALL"),
  l = paste("SELECT d.visit_occurrence_id,", heures("d.visit_detail_start_datetime"), ",", heures("d.visit_detail_end_datetime"), ",
                    CASE d.visit_detail_concept_id WHEN 32037 THEN 'réanimation' ELSE d.visit_detail_source_value END
             FROM omop.visit_detail d JOIN omop.visit_occurrence v USING (visit_occurrence_id) ORDER BY ALL"),
  n = paste("SELECT x.visit_occurrence_id,", heures("x.procedure_datetime"), ",", heures("x.procedure_end_datetime"), ",
                    CASE x.procedure_concept_id WHEN 4042005 THEN 'entérale' ELSE 'parentérale' END
             FROM omop.procedure_occurrence x JOIN omop.visit_occurrence v USING (visit_occurrence_id) ORDER BY ALL"),
  d = "SELECT o.visit_occurrence_id, coalesce(f.libelle_fr, c.concept_name), o.condition_source_value, o.condition_status_concept_id = 32902,
              s.vocabulary_id = 'ICD9CM'
       FROM omop.condition_occurrence o LEFT JOIN omop.concept c ON c.concept_id = o.condition_concept_id AND o.condition_concept_id <> 0
       LEFT JOIN 'alignements/traduction/diagnostics_fr.csv' f ON f.concept_id = o.condition_concept_id
       LEFT JOIN omop.concept s ON s.concept_id = o.condition_source_concept_id AND o.condition_source_concept_id <> 0
       ORDER BY 1, o.condition_status_concept_id, o.condition_occurrence_id",
  h = paste("SELECT v.visit_occurrence_id, round((epoch(m.measurement_datetime) - epoch(v.visit_start_datetime)) / 86400), m.value_as_number
             FROM omop.measurement m JOIN omop.visit_occurrence v USING (person_id)
             WHERE m.measurement_concept_id IN", ens("hba1c"), "AND m.measurement_datetime <= v.visit_end_datetime
               AND m.measurement_datetime >= v.visit_start_datetime - INTERVAL 365 DAY ORDER BY ALL"),
  m = paste("SELECT m.person_id, round((epoch(m.measurement_datetime) - epoch(t.t0)) / 86400, 1), if(m.measurement_concept_id IN", ens("poids"), ", 'poids', 'hba1c'),
                    round(m.value_as_number, 1), m.visit_occurrence_id IS NOT NULL
             FROM omop.measurement m JOIN (SELECT person_id, min(debut) AS t0 FROM theme.sejour GROUP BY 1) t USING (person_id)
             WHERE m.measurement_concept_id IN", ens("poids"), "OR m.measurement_concept_id IN", ens("hba1c"), "ORDER BY ALL")
), function(s) { d <- q(s); split(d[-1], d[[1]]) })

# Table 1 ----
resume <- function(x, decimales = 0) {
  x <- x[!is.na(x)]
  if (length(x) < 2) return(NA_character_)
  k <- formatC(quantile(x, c(0.5, 0.25, 0.75), type = 6), format = "f", digits = decimales, decimal.mark = ",")
  sprintf("%s [%s ; %s]", k[1], k[2], k[3])
}
groupes <- list("MIMIC-IV demo, tous les séjours" = sejours, "Séjours avec au moins une glycémie" = sejours[sejours$glycemies > 0, ],
                "dont glycémie ≥ 2 g/L" = sejours[oui(sejours$sup200), ])
variables <- alist(
  "Patients" = length(unique(patient)), "Séjours" = length(patient), "Âge à l'admission, ans" = resume(age),
  "Femmes" = sexe == "F", "Arrivée par les urgences" = urgences, "Passage en réanimation" = rea,
  "Premier service : médecine" = famille %in% "médecine", "Premier service : chirurgie" = famille %in% "chirurgie",
  "Durée de séjour, jours" = resume(duree, 1), "Diabète documenté (code)" = terrain == "diabète documenté",
  "HbA1c ≥ 6,5 % sans code de diabète" = startsWith(terrain, "HbA1c"), "IMC, kg/m² (si connu)" = resume(imc[oui(imc != 0 & imc < 100)], 1),
  "Patients en situation d'obésité (IMC ≥ 30)" = oui(imc >= 30 & imc < 100), "Nutrition artificielle" = nutrition,
  "Glycémies par séjour" = resume(glycemies), "Glycémie maximale, g/L" = resume(gmax[oui(gmax != 0)], 2),
  "Insuline administrée" = insuline, "Décès à l'hôpital" = deces)
table1 <- list(colonnes = names(groupes), lignes = unname(Map(function(nom, e) {
  x <- unname(lapply(groupes, function(s) eval(e, s)))
  genre <- if (is.logical(x[[1]])) "pct" else if (is.character(x[[1]])) "med" else "n"
  list(nom, genre, if (genre == "pct") lapply(x, function(v) c(sum(v), length(v))) else x)
}, names(variables), variables)))

# Requêtes q1 à q4 ----
titres <- tableau(row.names = 1, "
q1_axe1_glycemie|Axe 1 : la glycémie pendant le séjour|Les six indicateurs de l'hypoglycémie et de l'hyperglycémie, numérateur et dénominateur, comme sur le site.
q2_axe2_diabete|Axe 2 : repérer et suivre le diabète|Les sept indicateurs du dépistage et du suivi du diabète, numérateur et dénominateur, comme sur le site, et le dépistage sans ses exclusions.
q3_codes_mimic|Le même indicateur, sur les codes de MIMIC|Un indicateur par famille, calculé sur les codes et libellés de MIMIC puis sur l'entrepôt : ce que la standardisation change.
q4_hyperglycemie_terrain|Hyperglycémie selon le terrain et le lieu|Glycémies ≥ 2 et ≥ 2,5 g/L, puis insuline rapide dans les 6 h, selon le terrain et la réanimation (figure 3 du rapport).")
requetes <- lapply(sort(Sys.glob("requetes/*.sql"), method = "radix"), function(f) {
  id <- sub(".sql", "", basename(f), fixed = TRUE)
  s <- paste0(readLines(f, encoding = "UTF-8"), "\n", collapse = "")
  r <- q(s)
  list(id = id, titre = titres[id, 1], phrase = titres[id, 2], sql = s, colonnes = names(r), lignes = r)
})

# Données du site ----
services <- read.csv("alignements/services.csv", na.strings = character())
cdm <- q("SELECT cdm_release_date::VARCHAR, vocabulary_version FROM omop.cdm_source")
omop <- c("person", "observation_period", "visit_occurrence", "visit_detail", "death", "condition_occurrence", "observation", "measurement",
          "drug_exposure", "device_exposure", "procedure_occurrence")
riah <- readLines("outils/rabbit-in-a-hat/correspondances.tsv", encoding = "UTF-8")
donnees <- list(
  meta = list(construit = cdm[[1]], vocabulaire = cdm[[2]], concepts = q("SELECT count(*) FROM omop.concept")[[1]], services = setNames(Map(c, services$libelle_source, services$famille), services$code_source)),
  volumetrie = volumetrie,
  omop = q(paste(sprintf("SELECT '%s', count(*) FROM omop.%s", omop, omop), collapse = " UNION ALL ")),
  theme = q("SELECT 'séjours', count(*) FROM theme.sejour UNION ALL SELECT 'glycémies', count(*) FROM theme.glycemie
             UNION ALL SELECT 'administrations', count(*) FROM theme.administration"),
  colonnes = names(sejours),
  sejours = sejours,
  frise = frise,
  table1 = table1,
  hypo = q("SELECT reanimation, count(*), count(*) FILTER (WHERE v < 54), count(*) FILTER (WHERE resucrage_1h), count(*) FILTER (WHERE controle_1h),
                   count(*) FILTER (WHERE v < 54 AND resucrage_1h), count(*) FILTER (WHERE v < 54 AND controle_1h)
            FROM theme.hypoglycemie GROUP BY 1 ORDER BY 1 DESC"),
  distribution = q("SELECT least(floor(v / 10) * 10, 400)::INT, count(*) FILTER (WHERE reanimation), count(*) FILTER (WHERE NOT reanimation)
                    FROM theme.glycemie GROUP BY 1 ORDER BY 1"),
  qualite = q("FROM qualite.controles"),
  alignements = q("SELECT domaine, count(*), count(*) FILTER (WHERE concept_id_cible <> 0), count(*) FILTER (WHERE statut = 'ambigu'),
                   count(*) FILTER (WHERE concept_id_cible = 0 AND statut <> 'regroupement_local'), count(*) FILTER (WHERE statut = 'regroupement_local')
                   FROM alim.etl.alignement_resolu GROUP BY 1 ORDER BY 2 DESC, 1"),
  requetes = requetes,
  services = q("WITH v AS (SELECT visit_detail_source_value AS service, count(DISTINCT visit_occurrence_id) AS sejours FROM omop.visit_detail
                           WHERE visit_detail_concept_id = 9201 GROUP BY 1),
                g AS (SELECT service, count(*) AS n, count(DISTINCT visit_occurrence_id) AS sg, median(v) AS med, count(*) FILTER (WHERE v >= 200) AS n200,
                             count(*) FILTER (WHERE v >= 250) AS n250, count(*) FILTER (WHERE v < 54) AS n54, count(*) FILTER (WHERE reanimation) AS nrea
                      FROM theme.glycemie GROUP BY 1)
                SELECT coalesce(v.service, g.service), coalesce(g.n, 0), coalesce(g.sg, 0), g.med, coalesce(g.n200, 0), coalesce(g.n250, 0), coalesce(g.n54, 0),
                       coalesce(g.nrea, 0), coalesce(v.sejours, 0)
                FROM v FULL JOIN g ON g.service IS NOT DISTINCT FROM v.service ORDER BY 2 DESC, 1"),
  hors_sejour = q("SELECT g.lieu, count(*), count(DISTINCT g.person_id), count(*) FILTER (WHERE g.v >= 200), count(DISTINCT g.person_id) FILTER (WHERE g.v >= 200),
                          count(DISTINCT g.person_id) FILTER (WHERE g.v >= 200 AND NOT coalesce(t.diabete_code, false)),
                          count(DISTINCT g.person_id) FILTER (WHERE g.v >= 200 AND EXISTS (SELECT 1 FROM omop.measurement h WHERE h.person_id = g.person_id
                                AND h.measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'hba1c')
                                AND h.measurement_datetime BETWEEN g.t - INTERVAL 90 DAY AND g.t + INTERVAL 90 DAY))
                   FROM theme.glycemie_hors_sejour g LEFT JOIN theme.patient t USING (person_id) GROUP BY 1 ORDER BY 2 DESC, 1"),
  couche = q(paste("SELECT * FROM (", paste(sprintf("SELECT '%1$s' AS t, count(*) AS n FROM theme.%1$s", q("SELECT table_name FROM information_schema.tables WHERE table_schema = 'theme' ORDER BY 1")[[1]]),
                                            collapse = " UNION ALL "), ") UNION ALL SELECT 'ensembles', count(DISTINCT ensemble) FROM theme.ensemble")),
  depistage_lieux = q("SELECT g.lieu, count(DISTINCT g.person_id), count(DISTINCT g.person_id) FILTER (WHERE g.v >= 126 AND NOT coalesce(t.diabete_code, false)),
                              count(DISTINCT g.person_id) FILTER (WHERE g.v >= 126 AND NOT coalesce(t.diabete_code, false) AND EXISTS (SELECT 1 FROM omop.measurement h
                                WHERE h.person_id = g.person_id AND h.measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'hba1c')
                                AND h.measurement_datetime BETWEEN g.t - INTERVAL 90 DAY AND g.t + INTERVAL 90 DAY))
                       FROM theme.glycemie_hors_sejour g LEFT JOIN theme.patient t USING (person_id) GROUP BY 1 ORDER BY 2 DESC, 1"),
  couche_verif = as.list(q("SELECT
      (SELECT count(*) FROM omop.measurement WHERE measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'glycemie')) AS gl_omop,
      (SELECT count(*) FROM omop.measurement WHERE measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'glycemie')
         AND value_as_number NOT BETWEEN 10 AND 1500) AS gl_bornes,
      (SELECT count(*) FROM omop.measurement WHERE measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'glycemie')
         AND value_as_number IS NULL) AS gl_vide,
      (SELECT count(*) FROM theme.glycemie) AS gl, (SELECT count(*) FILTER (WHERE origine = 'capillaire') FROM theme.glycemie) AS gl_cap,
      (SELECT count(*) FROM theme.glycemie_hors_sejour) AS gl_hors,
      (SELECT count(*) FROM omop.drug_exposure d WHERE d.drug_type_concept_id = 32818
         AND (d.drug_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble IN ('insuline', 'resucrage'))
              OR (d.drug_concept_id = 0 AND d.drug_source_value = 'Insulin'))) AS adm_omop,
      (SELECT count(*) FROM theme.administration) AS adm, (SELECT count(*) FILTER (WHERE ensemble = 'insuline') FROM theme.administration) AS adm_ins,
      (SELECT count(DISTINCT visit_occurrence_id) FROM theme.glycemie WHERE v >= 250) AS hyper_att, (SELECT count(*) FROM theme.hyperglycemie_majeure) AS hyper,
      (SELECT count(*) FROM theme.sejour WHERE sup250) AS hyper_sej,
      (SELECT count(*) FROM theme.glycemie WHERE v < 70) AS hypo_att, (SELECT count(*) FROM theme.hypoglycemie) AS hypo,
      (SELECT count(*) FROM theme.hypoglycemie WHERE v < 54) AS hypo_sev,
      (SELECT count(*) FROM omop.visit_occurrence WHERE visit_concept_id IN (9201, 262)) AS sej_att, (SELECT count(*) FROM theme.sejour) AS sej,
      (SELECT sum(n_glycemies) FROM theme.sejour)::INT AS sej_gl,
      (SELECT count(*) FROM omop.person) AS pat_att, (SELECT count(*) FROM theme.patient) AS pat, (SELECT count(*) FROM theme.patient WHERE imc IS NOT NULL) AS pat_imc,
      (SELECT count(*) FROM theme.diabete) AS dia, (SELECT count(DISTINCT visit_occurrence_id) FROM theme.diabete) AS dia_sej,
      (SELECT count(*) FROM theme.diabete WHERE type_diabete IS NOT NULL) AS dia_type,
      (SELECT count(DISTINCT ensemble) FROM theme.ensemble) AS ens, (SELECT count(DISTINCT concept_id) FROM theme.ensemble) AS ens_c")),
  ensembles = q("SELECT ensemble, count(DISTINCT concept_id) FROM theme.ensemble GROUP BY 1 ORDER BY 2 DESC, 1"),
  ohdsi_bio = q("SELECT m.measurement_source_value, any_value(o.concept_name), any_value(c.concept_code), any_value(c.concept_name), count(*)::INT AS n
                 FROM omop.measurement m
                 JOIN read_csv('alignements/ohdsi/gcpt_meas_lab_loinc_mod.csv', all_varchar = true) o ON o.concept_code = m.measurement_source_value
                 LEFT JOIN omop.concept c ON c.concept_id = m.measurement_concept_id AND m.measurement_concept_id <> 0
                 WHERE m.measurement_type_concept_id = 32856
                   AND m.measurement_source_value NOT IN (SELECT code_source FROM alim.etl.alignement_resolu WHERE domaine = 'biologie')
                 GROUP BY 1 ORDER BY (any_value(c.concept_code) IS NULL), n DESC, 1"),
  riah = lapply(strsplit(paste0(riah[trimws(riah) != ""], "\t."), "\t"), head, -1),
  alignes = q("SELECT domaine, code_source, libelle_source, vocabulaire_cible, code_cible, concept_id_cible, coalesce(nom_athena, libelle_cible),
                      equivalence, statut, justification FROM alim.etl.alignement_resolu ORDER BY domaine, statut, code_source"),
  code = lapply(sort(Sys.glob("sql/*.sql"), method = "radix"), function(f) c(basename(f), paste(readLines(f, encoding = "UTF-8"), collapse = "\n"))),
  requete_items = paste(readLines("outils/selection_items.sql", encoding = "UTF-8"), collapse = "\n"),
  selection = q(gsub("{alignements}", normalizePath("alignements", "/"), gsub("{source}", normalizePath(mimic, "/"),
                paste(readLines("outils/selection_items.sql", encoding = "UTF-8"), collapse = "\n"), fixed = TRUE), fixed = TRUE)),
  auto = list(
    diagnostics = q("SELECT domaine, count(*), count(DISTINCT icd_code), count(*) FILTER (WHERE concept_id = 0) FROM alim.etl.diagnostic GROUP BY 1 ORDER BY 2 DESC, 1"),
    prescriptions = unlist(q("SELECT count(*), count(*) FILTER (WHERE drug_source_concept_id <> 0), count(*) FILTER (WHERE drug_concept_id <> 0),
                                     count(*) FILTER (WHERE drug_source_concept_id <> 0 AND drug_concept_id <> 0)
                              FROM omop.drug_exposure WHERE drug_type_concept_id = 32838"), use.names = FALSE),
    emar = q("SELECT coalesce(event_txt, '(vide)'), count(*), event_txt IN ('Administered', 'Delayed Administered', 'Administered in Other Location', 'Started')
              FROM alim.brut.emar WHERE medication ILIKE '%insulin%' GROUP BY ALL ORDER BY 2 DESC, 1"),
    biologie = unlist(q("SELECT count(DISTINCT measurement_source_value), count(DISTINCT measurement_source_value) FILTER (WHERE measurement_concept_id <> 0),
                                count(*), count(*) FILTER (WHERE measurement_concept_id <> 0)
                         FROM omop.measurement WHERE measurement_type_concept_id = 32856"), use.names = FALSE)))
dbDisconnect(con)
json <- toJSON(donnees, auto_unbox = TRUE, dataframe = "values", na = "null", null = "null", digits = NA)
cat(json, file = "docs/donnees.json")
cat("window.DONNEES = ", json, ";\n", file = "docs/donnees.js", sep = "")
cat(sprintf("docs/donnees.json : %.0f ko\n", file.size("docs/donnees.json") / 1e3))
