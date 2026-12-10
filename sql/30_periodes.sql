INSERT INTO omop.observation_period BY NAME
SELECT row_number() OVER (ORDER BY person_id) AS observation_period_id,
       person_id,
       min(debut) AS observation_period_start_date,
       max(fin) AS observation_period_end_date,
       32828 AS period_type_concept_id
FROM (
    SELECT person_id, visit_start_date AS debut, visit_end_date AS fin FROM omop.visit_occurrence
    UNION ALL SELECT person_id, measurement_date, measurement_date FROM omop.measurement
    UNION ALL SELECT person_id, drug_exposure_start_date, drug_exposure_end_date FROM omop.drug_exposure
    UNION ALL SELECT person_id, device_exposure_start_date, coalesce(device_exposure_end_date, device_exposure_start_date) FROM omop.device_exposure
)
GROUP BY person_id;
