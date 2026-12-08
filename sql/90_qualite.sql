CREATE SCHEMA qualite;

CREATE TABLE qualite.controles AS
WITH glycemie AS (
    FROM omop.measurement WHERE measurement_source_value IN ('50931', '50809', '225664', '220621', '226537')
),
c(categorie, controle, valeur, attendu, minimum, maximum) AS (VALUES
    ('Conformité', 'Patients chargés / patients sources', (SELECT count(*) FROM omop.person) / (SELECT count(*) FROM alim.brut.patients), '= 1', 1, 1),
    ('Conformité', 'Séjours chargés / admissions sources', (SELECT count(*) FROM omop.visit_occurrence WHERE visit_concept_id IN (9201, 262)) / (SELECT count(*) FROM alim.brut.admissions), '= 1', 1, 1),
    ('Conformité', 'Séjours de réanimation chargés / icustays', (SELECT count(*) FROM omop.visit_detail WHERE visit_detail_concept_id = 32037) / (SELECT count(*) FROM alim.brut.icustays), '= 1', 1, 1),
    ('Conformité', 'Mesures chargées / mesures sources (rattachement au séjour)', (SELECT count(*) FROM omop.measurement WHERE measurement_type_concept_id <> 32821) / (SELECT count(*) FROM alim.etl.mesure), '= 1', 1, 1),
    ('Conformité', 'Diagnostics sources sans ligne OMOP', (SELECT count(*) FROM alim.brut.diagnoses_icd x JOIN alim.etl.sejour s ON s.src_hadm_id = x.hadm_id
      WHERE x.icd_code NOT IN (SELECT condition_source_value FROM omop.condition_occurrence WHERE visit_occurrence_id = s.visit_occurrence_id
                               UNION ALL SELECT observation_source_value FROM omop.observation WHERE visit_occurrence_id = s.visit_occurrence_id
                               UNION ALL SELECT procedure_source_value FROM omop.procedure_occurrence WHERE visit_occurrence_id = s.visit_occurrence_id
                               UNION ALL SELECT measurement_source_value FROM omop.measurement WHERE visit_occurrence_id = s.visit_occurrence_id)), '= 0', 0, 0),
    ('Conformité', 'Prescriptions sources sans ligne OMOP', (SELECT count(*) FROM alim.brut.prescriptions) - (SELECT count(DISTINCT src_cle || drug_exposure_start_datetime) FROM alim.etl.medicament_omop WHERE src_table = 'prescriptions'), '<= 0', NULL, 0),
    ('Conformité', 'Lignes OMOP dont le patient est inconnu', (SELECT count(*) FROM omop.drug_exposure WHERE person_id NOT IN (SELECT person_id FROM omop.person)) + (SELECT count(*) FROM omop.measurement WHERE person_id NOT IN (SELECT person_id FROM omop.person)), '= 0', 0, 0),
    ('Conformité', 'Concepts utilisés absents du vocabulaire chargé', (SELECT count(*) FROM (SELECT measurement_concept_id i FROM omop.measurement UNION SELECT drug_concept_id FROM omop.drug_exposure UNION SELECT condition_concept_id FROM omop.condition_occurrence) WHERE i <> 0 AND i NOT IN (SELECT concept_id FROM omop.concept)), '= 0', 0, 0),
    ('Complétude', '% diagnostics avec concept standard', 100 * (SELECT avg((condition_concept_id <> 0)::INT) FROM omop.condition_occurrence), '≥ 95 %', 95, NULL),
    ('Complétude', '% lignes de biologie avec concept standard', 100 * (SELECT avg((measurement_concept_id <> 0)::INT) FROM omop.measurement WHERE measurement_type_concept_id = 32856), '≥ 90 %', 90, NULL),
    ('Complétude', '% mesures avec unité alignée sur UCUM', 100 * (SELECT avg((unit_concept_id <> 0)::INT) FROM omop.measurement WHERE trim(unit_source_value) NOT IN ('', 'N/A')), '≥ 95 %', 95, NULL),
    ('Complétude', '% prescriptions avec concept standard', 100 * (SELECT avg((drug_concept_id <> 0)::INT) FROM omop.drug_exposure WHERE drug_type_concept_id = 32838), '≥ 80 %', 80, NULL),
    ('Complétude', '% administrations avec concept standard', 100 * (SELECT avg((drug_concept_id <> 0)::INT) FROM omop.drug_exposure WHERE drug_type_concept_id = 32818), '= 100 %', 100, 100),
    ('Complétude', '% séjours avec au moins une glycémie', 100 * (SELECT count(DISTINCT visit_occurrence_id) FROM glycemie JOIN omop.visit_occurrence USING (visit_occurrence_id) WHERE visit_concept_id IN (9201, 262)) / (SELECT count(*) FROM omop.visit_occurrence WHERE visit_concept_id IN (9201, 262)), 'information', NULL, NULL),
    ('Plausibilité', 'Glycémies hors de 10 à 1 500 mg/dL', (SELECT count(*) FROM glycemie WHERE value_as_number NOT BETWEEN 10 AND 1500), '= 0', 0, 0),
    ('Plausibilité', 'HbA1c hors de 3 à 20 %', (SELECT count(*) FROM omop.measurement WHERE measurement_source_value = '50852' AND value_as_number NOT BETWEEN 3 AND 20), '= 0', 0, 0),
    ('Plausibilité', 'IMC hors de 10 à 100 kg/m²', (SELECT count(*) FROM omop.measurement WHERE measurement_source_value = 'BMI (kg/m2)' AND value_as_number NOT BETWEEN 10 AND 100), '= 0', 0, 0),
    ('Plausibilité', 'Séjours dont la sortie précède l''entrée', (SELECT count(*) FROM omop.visit_occurrence WHERE visit_end_datetime < visit_start_datetime), '= 0', 0, 0),
    ('Plausibilité', 'Années de naissance après 2025 (dates décalées par MIMIC)', (SELECT count(*) FROM omop.person WHERE year_of_birth > 2025), 'alerte attendue', NULL, NULL),
    ('Alignements', 'Termes alignés', (SELECT count(*) FROM alim.etl.alignement_resolu WHERE concept_id_cible <> 0), 'information', NULL, NULL),
    ('Alignements', 'Termes non alignés ou écartés', (SELECT count(*) FROM alim.etl.alignement_resolu WHERE concept_id_cible = 0 AND statut <> 'regroupement_local'), 'information', NULL, NULL),
    ('Alignements', 'Services regroupés localement (médecine, chirurgie)', (SELECT count(*) FROM alim.etl.alignement_resolu WHERE statut = 'regroupement_local'), 'information', NULL, NULL),
    ('Alignements', 'Termes vérifiés dans Athena', (SELECT count(*) FROM alim.etl.alignement_resolu WHERE verifie_athena), '= termes alignés', (SELECT count(*) FROM alim.etl.alignement_resolu WHERE concept_id_cible <> 0), (SELECT count(*) FROM alim.etl.alignement_resolu WHERE concept_id_cible <> 0)),
    ('Alignements', 'Termes dont le nom Athena diffère du nom attendu', (SELECT count(*) FROM alim.etl.alignement_resolu WHERE verifie_athena AND lower(nom_athena) <> lower(libelle_cible)), '= 0', 0, 0),
    ('Alignements', 'Termes alignés sur un concept non standard', (SELECT count(*) FROM alim.etl.alignement_resolu WHERE verifie_athena AND coalesce(standard_athena, '') <> 'S'), '= 0', 0, 0)
)
SELECT categorie, controle, round(valeur::DOUBLE, 1) AS valeur, attendu,
       CASE WHEN minimum IS NULL AND maximum IS NULL THEN 'information'
            WHEN valeur BETWEEN coalesce(minimum, valeur) AND coalesce(maximum, valeur) THEN 'OK'
            ELSE 'ALERTE' END AS statut
FROM c;
