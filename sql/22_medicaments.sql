CREATE TABLE alim.etl.medicament AS
WITH suivi AS (
    SELECT code_source FROM alim.etl.alignement WHERE domaine = 'medicament' AND statut <> 'ecarte'
)
SELECT 'prescriptions' AS src_table,
       x.pharmacy_id || '-' || x.drug AS src_cle,
       x.subject_id,
       x.hadm_id,
       x.starttime AS debut,
       coalesce(x.stoptime, x.starttime) AS fin,
       x.drug AS libelle,
       nullif(nullif(x.ndc, '0'), '') AS ndc,
       try_cast(x.dose_val_rx AS DOUBLE) AS quantite,
       x.dose_unit_rx AS unite,
       x.route AS voie,
       ph.frequency AS posologie,
       32838 AS type_id,
       CASE WHEN x.drug ILIKE '%insulin%' THEN x.formulary_drug_cd END AS produit
FROM alim.brut.prescriptions x
LEFT JOIN alim.brut.pharmacy ph USING (pharmacy_id)
UNION ALL
SELECT 'emar', e.emar_id, e.subject_id, e.hadm_id, e.charttime, e.charttime, e.medication, NULL, d.dose, d.unite, d.voie, d.schema, 32818,
       coalesce(d.code, o.code)
FROM alim.brut.emar e
LEFT JOIN (
    SELECT emar_id, any_value(product_code) FILTER (WHERE product_code IS NOT NULL) AS code, max(dose_given) AS dose,
           any_value(dose_given_unit) FILTER (WHERE dose_given IS NOT NULL) AS unite,
           any_value(administration_type) FILTER (WHERE administration_type IS NOT NULL) AS schema,
           CASE WHEN bool_or(administration_type ILIKE '%(IV%') THEN 'IV DRIP' WHEN bool_or(administration_type ILIKE '% SC %') THEN 'SC' END AS voie
    FROM alim.brut.emar_detail GROUP BY 1
) d USING (emar_id)
LEFT JOIN (
    SELECT pharmacy_id, any_value(formulary_drug_cd) AS code FROM alim.brut.prescriptions WHERE drug ILIKE '%insulin%' GROUP BY 1
) o ON o.pharmacy_id = e.pharmacy_id AND e.medication ILIKE '%insulin%'
WHERE e.medication IN (SELECT code_source FROM suivi)
  AND e.event_txt IN ('Administered', 'Delayed Administered', 'Administered in Other Location', 'Started')
UNION ALL
SELECT 'inputevents', i.stay_id || '-' || i.orderid || '-' || i.starttime, i.subject_id, i.hadm_id, i.starttime, i.endtime, d.label, NULL,
       i.amount, i.amountuom, CASE WHEN i.ordercategoryname ILIKE '%Non IV%' THEN 'SC' ELSE 'IV' END, NULL, 32818, NULL
FROM alim.brut.inputevents i
JOIN alim.brut.d_items d USING (itemid)
WHERE d.label IN (SELECT code_source FROM suivi)
  AND i.ordercategoryname <> '12-Parenteral Nutrition';

CREATE TABLE alim.etl.medicament_omop AS
SELECT row_number() OVER (ORDER BY p.person_id, m.debut, m.libelle, m.src_cle, std.concept_id) AS drug_exposure_id,
       p.person_id,
       coalesce(std.concept_id, nullif(pi.concept_id_cible, 0), nullif(a.concept_id_cible, 0), nullif(so.concept_id_cible, 0), 0) AS drug_concept_id,
       m.debut::DATE AS drug_exposure_start_date,
       m.debut AS drug_exposure_start_datetime,
       m.fin::DATE AS drug_exposure_end_date,
       m.fin AS drug_exposure_end_datetime,
       m.type_id AS drug_type_concept_id,
       m.quantite AS quantity,
       m.posologie AS sig,
       coalesce(v.concept_id_cible, 0) AS route_concept_id,
       coalesce(s.visit_occurrence_id, CASE WHEN m.hadm_id IS NULL AND m.src_table = 'emar' THEN
           (SELECT min(x.visit_occurrence_id) FROM alim.etl.sejour x WHERE x.person_id = p.person_id AND m.debut BETWEEN x.debut AND x.fin) END) AS visit_occurrence_id,
       left(m.libelle || coalesce(' · ' || m.produit, ''), 50) AS drug_source_value,
       coalesce(src.concept_id, 0) AS drug_source_concept_id,
       m.voie AS route_source_value,
       m.unite AS dose_unit_source_value,
       m.src_table,
       m.src_cle
FROM alim.etl.medicament m
JOIN alim.etl.personne p ON p.src_subject_id = m.subject_id
LEFT JOIN alim.etl.sejour s ON s.src_hadm_id = m.hadm_id
LEFT JOIN voc.concept src ON src.vocabulary_id = 'NDC' AND src.concept_code = m.ndc
LEFT JOIN voc.concept_relationship r ON r.concept_id_1 = src.concept_id AND r.relationship_id = 'Maps to' AND r.invalid_reason IS NULL
LEFT JOIN voc.concept std ON std.concept_id = r.concept_id_2 AND std.standard_concept = 'S'
LEFT JOIN alim.etl.alignement_resolu a ON a.domaine = 'medicament' AND a.code_source = m.libelle
LEFT JOIN alim.etl.alignement_resolu pi ON pi.domaine = 'produit_insuline' AND pi.code_source = m.produit
LEFT JOIN alim.etl.alignement_resolu so ON so.domaine = 'solute' AND so.code_source = m.libelle AND m.src_table = 'prescriptions'
LEFT JOIN alim.etl.alignement_resolu v ON v.domaine = 'voie' AND v.code_source = m.voie;

INSERT INTO omop.drug_exposure BY NAME
SELECT m.* EXCLUDE (src_table, src_cle) FROM alim.etl.medicament_omop m
WHERE m.drug_concept_id NOT IN (SELECT concept_id FROM voc.concept WHERE domain_id = 'Device');

INSERT INTO omop.device_exposure BY NAME
SELECT drug_exposure_id AS device_exposure_id, person_id, drug_concept_id AS device_concept_id,
       drug_exposure_start_date AS device_exposure_start_date, drug_exposure_start_datetime AS device_exposure_start_datetime,
       drug_exposure_end_date AS device_exposure_end_date, drug_exposure_end_datetime AS device_exposure_end_datetime,
       drug_type_concept_id AS device_type_concept_id, quantity, visit_occurrence_id,
       drug_source_value AS device_source_value, drug_source_concept_id AS device_source_concept_id
FROM alim.etl.medicament_omop
WHERE drug_concept_id IN (SELECT concept_id FROM voc.concept WHERE domain_id = 'Device');
