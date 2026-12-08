CREATE TABLE alim.etl.diagnostic AS
WITH d AS (
    SELECT x.hadm_id AS src_hadm_id,
           x.seq_num,
           x.icd_code,
           s.person_id,
           s.visit_occurrence_id,
           s.debut,
           s.fin,
           CASE x.icd_version WHEN 9 THEN 'ICD9CM' ELSE 'ICD10CM' END AS vocabulaire,
           regexp_replace(x.icd_code, CASE WHEN x.icd_version = 9 AND x.icd_code LIKE 'E%' THEN '^(.{4})(.+)$' ELSE '^(.{3})(.+)$' END, '\1.\2') AS code_pointe
    FROM alim.brut.diagnoses_icd x
    JOIN alim.etl.sejour s ON s.src_hadm_id = x.hadm_id
)
SELECT d.*,
       coalesce(src.concept_id, 0) AS source_concept_id,
       coalesce(std.concept_id, 0) AS concept_id,
       coalesce(std.domain_id, 'Condition') AS domaine
FROM d
LEFT JOIN voc.concept src ON src.vocabulary_id = d.vocabulaire AND src.concept_code = d.code_pointe
LEFT JOIN voc.concept_relationship r ON r.concept_id_1 = src.concept_id AND r.relationship_id = 'Maps to' AND r.invalid_reason IS NULL
LEFT JOIN voc.concept std ON std.concept_id = r.concept_id_2 AND std.standard_concept = 'S';

INSERT INTO omop.condition_occurrence BY NAME
SELECT row_number() OVER (ORDER BY person_id, debut, visit_occurrence_id, seq_num, concept_id) AS condition_occurrence_id,
       person_id,
       concept_id AS condition_concept_id,
       debut::DATE AS condition_start_date,
       debut AS condition_start_datetime,
       fin::DATE AS condition_end_date,
       fin AS condition_end_datetime,
       32821 AS condition_type_concept_id,
       CASE WHEN seq_num = 1 THEN 32902 ELSE 32908 END AS condition_status_concept_id,
       visit_occurrence_id,
       icd_code AS condition_source_value,
       source_concept_id AS condition_source_concept_id
FROM alim.etl.diagnostic
WHERE domaine = 'Condition';

INSERT INTO omop.observation BY NAME
SELECT row_number() OVER (ORDER BY person_id, debut, visit_occurrence_id, seq_num, concept_id) AS observation_id,
       person_id,
       concept_id AS observation_concept_id,
       debut::DATE AS observation_date,
       debut AS observation_datetime,
       32821 AS observation_type_concept_id,
       visit_occurrence_id,
       icd_code AS observation_source_value,
       source_concept_id AS observation_source_concept_id
FROM alim.etl.diagnostic
WHERE domaine = 'Observation';
