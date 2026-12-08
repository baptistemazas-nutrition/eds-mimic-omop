SELECT 'Sources MIMIC : 5 itemid dans 2 tables' AS requete, count(*) AS mesures, count(DISTINCT subject_id) AS patients
FROM (
    SELECT subject_id FROM alim.brut.labevents WHERE itemid IN (50931, 50809) AND valuenum IS NOT NULL
    UNION ALL
    SELECT subject_id FROM alim.brut.chartevents WHERE itemid IN (225664, 220621, 226537) AND valuenum IS NOT NULL
)
UNION ALL
SELECT 'OMOP : 3 concepts LOINC dans MEASUREMENT, sans doublon', count(*), count(DISTINCT person_id)
FROM omop.measurement
WHERE measurement_concept_id IN (
    SELECT concept_id FROM omop.concept WHERE vocabulary_id = 'LOINC' AND concept_code IN ('2345-7', '2339-0', '41653-7')
)
  AND value_as_number IS NOT NULL
