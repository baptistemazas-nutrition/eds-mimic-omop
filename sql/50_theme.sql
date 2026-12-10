CREATE SCHEMA theme;

CREATE TABLE theme.ensemble AS
WITH code(ensemble, vocabulaire, code) AS (
    VALUES ('diabete', 'SNOMED', '73211009'), ('obesite', 'SNOMED', '414916001'),
           ('insuline', 'ATC', 'A10A'), ('antidiabetique_non_insuline', 'ATC', 'A10B'),
           ('glycemie', 'LOINC', '2345-7'), ('glycemie', 'LOINC', '2339-0'), ('glycemie', 'LOINC', '41653-7'),
           ('hba1c', 'LOINC', '4548-4'), ('imc', 'LOINC', '39156-5'), ('poids', 'LOINC', '29463-7'), ('taille', 'LOINC', '8302-2'),
           ('resucrage', 'RxNorm', '4850'), ('resucrage', 'RxNorm', '4832'),
           ('protocole_resucrage', 'RxNorm', '315790'), ('protocole_resucrage', 'RxNorm', '329086'), ('protocole_resucrage', 'RxNorm', '4832'),
           ('potassium', 'LOINC', '2823-3'), ('potassium', 'LOINC', '6298-4'), ('insuline_long_cours', 'SNOMED', '710815001'),
           ('insuline_rapide', 'RxNorm', '86009'), ('insuline_rapide', 'RxNorm', '51428'), ('insuline_rapide', 'RxNorm', '400008'), ('insuline_rapide', 'RxNorm', '253182'),
           ('insuline_basale', 'RxNorm', '274783'), ('insuline_basale', 'RxNorm', '139825'), ('insuline_basale', 'RxNorm', '1670007'), ('insuline_basale', 'RxNorm', '1605101'),
           ('insuline_basale', 'RxNorm', '314684'), ('insuline_basale', 'RxNorm', '352385'),
           ('solute_glucose', 'RxNorm', '4850'), ('corticoide_systemique', 'ATC', 'H02AB')
)
SELECT DISTINCT c.ensemble, coalesce(a.descendant_concept_id, x.concept_id) AS concept_id
FROM code c
JOIN omop.concept x ON x.vocabulary_id = c.vocabulaire AND x.concept_code = c.code
LEFT JOIN omop.concept_ancestor a ON a.ancestor_concept_id = x.concept_id;

CREATE TABLE theme.glycemie AS
SELECT m.measurement_id, m.person_id, m.visit_occurrence_id, m.measurement_datetime AS t, m.value_as_number AS v,
       CASE WHEN m.measurement_concept_id IN (SELECT concept_id FROM omop.concept WHERE vocabulary_id = 'LOINC' AND concept_code = '41653-7')
            THEN 'capillaire' ELSE 'laboratoire' END AS origine,
       EXISTS (SELECT 1 FROM omop.visit_detail d WHERE d.visit_occurrence_id = m.visit_occurrence_id AND d.visit_detail_concept_id = 32037
                 AND m.measurement_datetime BETWEEN d.visit_detail_start_datetime AND d.visit_detail_end_datetime) AS reanimation,
       (SELECT any_value(d.visit_detail_source_value) FROM omop.visit_detail d WHERE d.visit_occurrence_id = m.visit_occurrence_id AND d.visit_detail_concept_id = 9201
                 AND m.measurement_datetime >= d.visit_detail_start_datetime AND m.measurement_datetime < d.visit_detail_end_datetime) AS service
FROM omop.measurement m
WHERE m.measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'glycemie')
  AND m.visit_occurrence_id IN (SELECT visit_occurrence_id FROM omop.visit_occurrence WHERE visit_concept_id IN (9201, 262))
  AND m.value_as_number BETWEEN 10 AND 1500;

CREATE TABLE theme.administration AS
WITH a AS (
    SELECT d.drug_exposure_id, d.person_id, d.visit_occurrence_id, d.drug_exposure_start_datetime AS t, e.ensemble, d.drug_source_value, d.route_source_value,
           d.drug_exposure_end_datetime <= d.drug_exposure_start_datetime + INTERVAL 1 MINUTE AS bolus, d.quantity,
           d.drug_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'insuline_rapide') AS rapide,
           d.drug_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'insuline_basale') AS basale
    FROM omop.drug_exposure d
    JOIN theme.ensemble e ON e.concept_id = d.drug_concept_id AND e.ensemble IN ('insuline', 'resucrage')
    WHERE d.drug_type_concept_id = 32818
    UNION ALL
    SELECT d.drug_exposure_id, d.person_id, d.visit_occurrence_id, d.drug_exposure_start_datetime, 'insuline', d.drug_source_value, d.route_source_value,
           d.drug_exposure_end_datetime <= d.drug_exposure_start_datetime + INTERVAL 1 MINUTE, d.quantity,
           d.sig ILIKE '%sliding scale%' OR d.sig ILIKE '%pump%' OR d.route_source_value = 'IV DRIP', false
    FROM omop.drug_exposure d
    WHERE d.drug_type_concept_id = 32818 AND d.drug_concept_id = 0 AND d.drug_source_value = 'Insulin'
),
kaliemie AS (
    SELECT person_id, measurement_datetime AS t FROM omop.measurement
    WHERE value_as_number >= 5.5 AND measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'potassium')
)
SELECT drug_exposure_id, person_id, visit_occurrence_id, t, ensemble,
       CASE WHEN ensemble = 'insuline' THEN CASE WHEN rapide AND basale THEN 'mélange' WHEN basale THEN 'basale' WHEN rapide THEN 'rapide' ELSE 'non typée' END END AS classe,
       quantity AS dose
FROM a
WHERE drug_source_value NOT ILIKE '%hyperkal%'
  AND NOT coalesce(ensemble = 'insuline' AND route_source_value = 'IV' AND bolus
           AND EXISTS (SELECT 1 FROM kaliemie k WHERE k.person_id = a.person_id AND k.t BETWEEN a.t - INTERVAL 6 HOUR AND a.t), false);

CREATE TABLE theme.hyperglycemie_majeure AS
SELECT visit_occurrence_id, min(t) AS t0
FROM theme.glycemie
WHERE v >= 250
GROUP BY 1;

CREATE TABLE theme.sejour AS
WITH diab AS (
    SELECT c.person_id, c.visit_occurrence_id, v.visit_start_datetime AS debut
    FROM omop.condition_occurrence c
    JOIN omop.visit_occurrence v USING (visit_occurrence_id)
    WHERE c.condition_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'diabete')
    UNION ALL
    SELECT o.person_id, o.visit_occurrence_id, v.visit_start_datetime
    FROM omop.observation o
    JOIN omop.visit_occurrence v USING (visit_occurrence_id)
    WHERE o.observation_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'insuline_long_cours')
),
a1c AS (
    SELECT person_id, measurement_datetime AS t, value_as_number AS v
    FROM omop.measurement
    WHERE measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'hba1c')
)
SELECT v.visit_occurrence_id, v.person_id, v.visit_start_datetime AS debut, v.visit_end_datetime AS fin,
       EXISTS (SELECT 1 FROM omop.visit_detail d WHERE d.visit_occurrence_id = v.visit_occurrence_id AND d.visit_detail_concept_id = 32037) AS passage_reanimation,
       (SELECT any_value(g2.service) FROM theme.glycemie g2 WHERE g2.visit_occurrence_id = v.visit_occurrence_id AND g2.t = h.t0) AS service_hyperglycemie,
       g.n_glycemies, g.glycemie_max, g.glycemie_min,
       coalesce(g.sup200, false) AS sup200, coalesce(g.sup250, false) AS sup250,
       coalesce(g.inf70, false) AS inf70, coalesce(g.inf54, false) AS inf54,
       h.t0 AS debut_hyperglycemie_majeure,
       v.visit_occurrence_id IN (SELECT visit_occurrence_id FROM diab) AS diabete_code_sejour,
       EXISTS (SELECT 1 FROM diab WHERE diab.person_id = v.person_id AND diab.debut < v.visit_start_datetime) AS diabete_code_avant,
       EXISTS (SELECT 1 FROM a1c WHERE a1c.person_id = v.person_id AND a1c.t BETWEEN v.visit_start_datetime - INTERVAL 90 DAY AND v.visit_end_datetime) AS hba1c_disponible,
       EXISTS (SELECT 1 FROM a1c WHERE a1c.person_id = v.person_id AND a1c.v >= 6.5 AND a1c.t < v.visit_end_datetime) AS hba1c_sup65,
       EXISTS (SELECT 1 FROM a1c WHERE a1c.person_id = v.person_id AND a1c.v >= 6.5 AND a1c.t BETWEEN v.visit_start_datetime - INTERVAL 90 DAY AND v.visit_end_datetime) AS hba1c_sup65_recente,
       EXISTS (SELECT 1 FROM omop.drug_exposure d WHERE d.visit_occurrence_id = v.visit_occurrence_id
                 AND d.drug_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'antidiabetique_non_insuline')) AS antidiabetique_oral,
       EXISTS (SELECT 1 FROM omop.drug_exposure d WHERE d.visit_occurrence_id = v.visit_occurrence_id AND d.drug_type_concept_id = 32838 AND d.sig ILIKE '%PRN%'
                 AND d.drug_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'protocole_resucrage')) AS protocole_resucrage,
       EXISTS (SELECT 1 FROM theme.administration a WHERE a.visit_occurrence_id = v.visit_occurrence_id AND a.ensemble = 'insuline') AS insuline_sejour,
       EXISTS (SELECT 1 FROM theme.administration a WHERE a.visit_occurrence_id = v.visit_occurrence_id AND a.ensemble = 'insuline'
                 AND a.classe IN ('rapide', 'mélange') AND a.t BETWEEN h.t0 AND h.t0 + INTERVAL 6 HOUR) AS insuline_6h,
       EXISTS (SELECT 1 FROM theme.administration a WHERE a.visit_occurrence_id = v.visit_occurrence_id AND a.ensemble = 'insuline'
                 AND a.t < h.t0) AS insuline_avant,
       EXISTS (SELECT 1 FROM omop.procedure_occurrence p WHERE p.visit_occurrence_id = v.visit_occurrence_id) AS nutrition_artificielle
FROM omop.visit_occurrence v
LEFT JOIN (
    SELECT visit_occurrence_id, count(*) AS n_glycemies, max(v) AS glycemie_max, min(v) AS glycemie_min,
           bool_or(v >= 200) AS sup200, bool_or(v >= 250) AS sup250, bool_or(v < 70) AS inf70, bool_or(v < 54) AS inf54
    FROM theme.glycemie GROUP BY 1
) g USING (visit_occurrence_id)
LEFT JOIN theme.hyperglycemie_majeure h USING (visit_occurrence_id)
WHERE v.visit_concept_id IN (9201, 262);

CREATE TABLE theme.glycemie_hors_sejour AS
SELECT m.measurement_id, m.person_id, m.measurement_datetime AS t, m.value_as_number AS v,
       CASE WHEN v.visit_concept_id = 9203 THEN 'urgences sans hospitalisation' ELSE 'sans séjour (consultation)' END AS lieu
FROM omop.measurement m
LEFT JOIN omop.visit_occurrence v USING (visit_occurrence_id)
WHERE m.measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'glycemie')
  AND m.value_as_number BETWEEN 10 AND 1500
  AND (m.visit_occurrence_id IS NULL OR v.visit_concept_id = 9203);

CREATE TABLE theme.hypoglycemie AS
SELECT g.person_id, g.visit_occurrence_id, g.t, g.v, g.reanimation,
       EXISTS (SELECT 1 FROM theme.administration a WHERE a.visit_occurrence_id = g.visit_occurrence_id AND a.ensemble = 'resucrage'
                 AND a.t BETWEEN g.t - INTERVAL 15 MINUTE AND g.t + INTERVAL 60 MINUTE) AS resucrage_1h,
       EXISTS (SELECT 1 FROM theme.glycemie c WHERE c.visit_occurrence_id = g.visit_occurrence_id
                 AND c.t > g.t AND c.t <= g.t + INTERVAL 60 MINUTE) AS controle_1h
FROM theme.glycemie g
WHERE g.v < 70;

CREATE TABLE theme.patient AS
SELECT p.person_id,
       m.imc_mesure,
       coalesce(m.imc_mesure, m.poids / power(m.taille / 100, 2)) AS imc,
       EXISTS (SELECT 1 FROM omop.condition_occurrence c WHERE c.person_id = p.person_id
                 AND c.condition_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'obesite')) AS obesite_codee,
       p.person_id IN (SELECT person_id FROM theme.sejour WHERE diabete_code_sejour) AS diabete_code
FROM omop.person p
LEFT JOIN (
    SELECT person_id,
           median(value_as_number) FILTER (WHERE e.ensemble = 'imc') AS imc_mesure,
           median(value_as_number) FILTER (WHERE e.ensemble = 'poids') AS poids,
           median(value_as_number) FILTER (WHERE e.ensemble = 'taille') AS taille
    FROM omop.measurement x
    JOIN theme.ensemble e ON e.concept_id = x.measurement_concept_id AND e.ensemble IN ('imc', 'poids', 'taille')
    GROUP BY 1
) m USING (person_id);
