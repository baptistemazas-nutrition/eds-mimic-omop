INSERT INTO omop.procedure_occurrence BY NAME
SELECT (SELECT max(procedure_occurrence_id) FROM omop.procedure_occurrence) + row_number() OVER (ORDER BY person_id, debut, visit_occurrence_id, seq_num, concept_id) AS procedure_occurrence_id,
       person_id,
       concept_id AS procedure_concept_id,
       debut::DATE AS procedure_date,
       debut AS procedure_datetime,
       32821 AS procedure_type_concept_id,
       visit_occurrence_id,
       icd_code AS procedure_source_value,
       source_concept_id AS procedure_source_concept_id
FROM alim.etl.diagnostic
WHERE domaine = 'Procedure';

INSERT INTO omop.measurement BY NAME
SELECT (SELECT max(measurement_id) FROM omop.measurement) + row_number() OVER (ORDER BY person_id, debut, visit_occurrence_id, seq_num, concept_id) AS measurement_id,
       person_id,
       concept_id AS measurement_concept_id,
       debut::DATE AS measurement_date,
       debut AS measurement_datetime,
       32821 AS measurement_type_concept_id,
       visit_occurrence_id,
       icd_code AS measurement_source_value,
       source_concept_id AS measurement_source_concept_id
FROM alim.etl.diagnostic
WHERE domaine = 'Measurement';
