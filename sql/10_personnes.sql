CREATE TABLE alim.etl.personne AS
SELECT p.subject_id AS src_subject_id,
       row_number() OVER (ORDER BY sha256('{sel}' || p.subject_id)) AS person_id,
       'P' || left(sha256('{sel}' || p.subject_id), 10) AS person_source_value,
       p.gender AS gender_source_value,
       p.anchor_year - p.anchor_age AS year_of_birth
FROM alim.brut.patients p;

INSERT INTO omop.person BY NAME
SELECT e.person_id,
       coalesce(g.concept_id_cible, 0) AS gender_concept_id,
       e.year_of_birth,
       0 AS race_concept_id,
       0 AS ethnicity_concept_id,
       e.person_source_value,
       e.gender_source_value,
       0 AS gender_source_concept_id
FROM alim.etl.personne e
LEFT JOIN alim.etl.alignement_resolu g ON g.domaine = 'sexe' AND g.code_source = e.gender_source_value;
