CREATE SCHEMA alim.etl;

CREATE TABLE alim.etl.alignement AS
FROM read_csv('{alignements}/*.csv', union_by_name = true, all_varchar = true);

CREATE TABLE alim.etl.alignement_resolu AS
SELECT a.*,
       CASE WHEN a.statut IN ('non_aligne', 'ecarte') THEN 0
            ELSE coalesce(c.concept_id, try_cast(a.concept_id_attendu AS INTEGER), 0) END AS concept_id_cible,
       c.concept_name AS nom_athena,
       c.standard_concept AS standard_athena,
       c.concept_id IS NOT NULL AS verifie_athena
FROM alim.etl.alignement a
LEFT JOIN voc.concept c
       ON (c.vocabulary_id = a.vocabulaire_cible AND c.concept_code = a.code_cible)
       OR (a.code_cible IS NULL AND c.concept_id = try_cast(a.concept_id_attendu AS INTEGER));

CREATE TABLE alim.etl.ohdsi AS
SELECT CASE c.domain_id WHEN 'Unit' THEN 'unite' ELSE 'biologie' END AS domaine,
       o.concept_code AS code_source,
       c.concept_id
FROM read_csv(['{alignements}/ohdsi/gcpt_meas_lab_loinc_mod.csv', '{alignements}/ohdsi/gcpt_meas_unit.csv'], union_by_name = true, all_varchar = true) o
JOIN voc.concept c ON c.concept_id = try_cast(o.target_concept_id AS INTEGER) AND c.standard_concept = 'S' AND c.domain_id IN ('Measurement', 'Unit');
