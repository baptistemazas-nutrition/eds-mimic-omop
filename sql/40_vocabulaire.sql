CREATE TEMP TABLE utilises AS
SELECT DISTINCT id FROM (
    SELECT unnest([gender_concept_id, race_concept_id, ethnicity_concept_id]) AS id FROM omop.person
    UNION ALL SELECT unnest([visit_concept_id, visit_type_concept_id]) FROM omop.visit_occurrence
    UNION ALL SELECT unnest([visit_detail_concept_id, visit_detail_type_concept_id]) FROM omop.visit_detail
    UNION ALL SELECT unnest([condition_concept_id, condition_source_concept_id, condition_type_concept_id, condition_status_concept_id]) FROM omop.condition_occurrence
    UNION ALL SELECT unnest([observation_concept_id, observation_source_concept_id, observation_type_concept_id]) FROM omop.observation
    UNION ALL SELECT unnest([measurement_concept_id, measurement_source_concept_id, unit_concept_id, measurement_type_concept_id]) FROM omop.measurement
    UNION ALL SELECT unnest([drug_concept_id, drug_source_concept_id, drug_type_concept_id, route_concept_id]) FROM omop.drug_exposure
    UNION ALL SELECT unnest([device_concept_id, device_source_concept_id, device_type_concept_id]) FROM omop.device_exposure
    UNION ALL SELECT unnest([procedure_concept_id, procedure_source_concept_id, procedure_type_concept_id]) FROM omop.procedure_occurrence
    UNION ALL SELECT death_type_concept_id FROM omop.death
    UNION ALL SELECT period_type_concept_id FROM omop.observation_period
    UNION ALL SELECT concept_id_cible FROM alim.etl.alignement_resolu
    UNION ALL SELECT concept_id FROM voc.concept WHERE vocabulary_id || '|' || concept_code IN ('SNOMED|73211009', 'SNOMED|414916001', 'ATC|A10A', 'ATC|A10B', 'ATC|A10')
)
WHERE id IS NOT NULL;

CREATE TEMP TABLE garder AS
SELECT id FROM utilises
UNION SELECT ancestor_concept_id FROM voc.concept_ancestor WHERE descendant_concept_id IN (SELECT id FROM utilises)
UNION SELECT 756265;

INSERT INTO omop.concept SELECT * FROM voc.concept WHERE concept_id IN (SELECT id FROM garder);
INSERT INTO omop.concept_ancestor SELECT * FROM voc.concept_ancestor WHERE descendant_concept_id IN (SELECT id FROM utilises);
INSERT INTO omop.concept_relationship SELECT * FROM voc.concept_relationship WHERE concept_id_1 IN (SELECT id FROM garder) AND concept_id_2 IN (SELECT id FROM garder);
INSERT INTO omop.vocabulary SELECT * FROM voc.vocabulary;
INSERT INTO omop.domain SELECT * FROM voc.domain;
INSERT INTO omop.concept_class SELECT * FROM voc.concept_class;
INSERT INTO omop.relationship SELECT * FROM voc.relationship;

INSERT INTO omop.source_to_concept_map BY NAME
SELECT left(code_source, 50) AS source_code,
       0 AS source_concept_id,
       left('MIMIC ' || domaine, 20) AS source_vocabulary_id,
       left(libelle_source, 255) AS source_code_description,
       concept_id_cible AS target_concept_id,
       coalesce(vocabulaire_cible, 'None') AS target_vocabulary_id,
       DATE '2026-12-08' AS valid_start_date,
       DATE '2099-12-31' AS valid_end_date
FROM alim.etl.alignement_resolu;

INSERT INTO omop.cdm_source BY NAME
SELECT 'Entrepôt diabète et dysglycémies, MIMIC-IV demo (M2 MODES)' AS cdm_source_name,
       'EDS-MIMIC-DIAB' AS cdm_source_abbreviation,
       'Projet M2 MODES, Université Paris Cité' AS cdm_holder,
       'MIMIC-IV Clinical Database Demo 2.2 (PhysioNet, licence ODbL), 100 patients' AS source_description,
       'https://doi.org/10.13026/dp1f-ex47' AS source_documentation_reference,
       DATE '2023-01-31' AS source_release_date,
       DATE '{date}' AS cdm_release_date,
       'v5.4' AS cdm_version,
       756265 AS cdm_version_concept_id,
       (SELECT vocabulary_version FROM voc.vocabulary WHERE vocabulary_id = 'None') AS vocabulary_version;
