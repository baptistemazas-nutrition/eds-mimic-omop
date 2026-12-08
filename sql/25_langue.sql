INSERT INTO omop.observation BY NAME
SELECT (SELECT max(observation_id) FROM omop.observation) + row_number() OVER (ORDER BY s.person_id, s.debut) AS observation_id,
       s.person_id,
       coalesce(l.concept_id_cible, 0) AS observation_concept_id,
       s.debut::DATE AS observation_date,
       s.debut AS observation_datetime,
       32817 AS observation_type_concept_id,
       a.language AS value_as_string,
       s.visit_occurrence_id,
       'language' AS observation_source_value
FROM alim.etl.sejour s
JOIN alim.brut.admissions a ON a.hadm_id = s.src_hadm_id
LEFT JOIN alim.etl.alignement_resolu l ON l.domaine = 'langue' AND l.code_source = 'language';
