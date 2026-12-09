CREATE TABLE alim.etl.mesure AS
SELECT 'labevents' AS src_table,
       l.labevent_id::VARCHAR AS src_cle,
       l.subject_id,
       l.hadm_id,
       l.charttime AS quand,
       l.itemid::VARCHAR AS code,
       l.valuenum AS valeur,
       l.value AS valeur_texte,
       l.valueuom AS unite,
       l.ref_range_lower AS bas,
       l.ref_range_upper AS haut,
       32856 AS type_id
FROM alim.brut.labevents l
UNION ALL
SELECT 'chartevents', c.stay_id || '-' || c.itemid || '-' || c.charttime, c.subject_id, c.hadm_id, c.charttime, c.itemid::VARCHAR,
       c.valuenum, c.value, CASE c.itemid WHEN 226512 THEN 'kg' WHEN 226730 THEN 'cm' ELSE 'mg/dL' END, NULL, NULL, 32817
FROM alim.brut.chartevents c
WHERE c.itemid IN (225664, 226512, 226730)
   OR NOT EXISTS (SELECT 1 FROM alim.brut.labevents l WHERE l.subject_id = c.subject_id AND l.itemid IN (50931, 50809) AND l.valuenum = c.valuenum
                    AND l.charttime BETWEEN c.charttime - INTERVAL 1 HOUR AND c.charttime + INTERVAL 1 HOUR)
UNION ALL
SELECT 'omr', o.subject_id || '-' || o.chartdate || '-' || o.seq_num || '-' || o.result_name, o.subject_id, NULL,
       o.chartdate::TIMESTAMP, o.result_name,
       try_cast(o.result_value AS DOUBLE) * CASE o.result_name WHEN 'Weight (Lbs)' THEN 0.45359237 WHEN 'Height (Inches)' THEN 2.54 ELSE 1 END,
       o.result_value,
       CASE o.result_name WHEN 'Weight (Lbs)' THEN 'kg' WHEN 'Height (Inches)' THEN 'cm' ELSE 'kg/m2' END,
       NULL, NULL, 32817
FROM alim.brut.omr o
WHERE o.result_name IN ('BMI (kg/m2)', 'Weight (Lbs)', 'Height (Inches)')
  AND NOT (o.result_name = 'BMI (kg/m2)' AND try_cast(o.result_value AS DOUBLE) NOT BETWEEN 10 AND 100)
UNION ALL
SELECT 'omr', o.subject_id || '-' || o.chartdate || '-' || o.seq_num || '-' || k.cote, o.subject_id, NULL,
       o.chartdate::TIMESTAMP, 'Blood Pressure (' || k.cote || ')',
       try_cast(split_part(o.result_value, '/', k.rang) AS DOUBLE), o.result_value, 'mm[Hg]', NULL, NULL, 32817
FROM alim.brut.omr o, (VALUES ('systolic', 1), ('diastolic', 2)) k(cote, rang)
WHERE o.result_name = 'Blood Pressure';

CREATE TABLE alim.etl.mesure_omop AS
SELECT row_number() OVER (ORDER BY p.person_id, m.quand, m.code, m.src_cle) AS measurement_id,
       p.person_id,
       coalesce(a.concept_id_cible, o.concept_id, 0) AS measurement_concept_id,
       m.quand::DATE AS measurement_date,
       m.quand AS measurement_datetime,
       m.type_id AS measurement_type_concept_id,
       m.valeur AS value_as_number,
       coalesce(u.concept_id_cible, ou.concept_id, ucum.concept_id, 0) AS unit_concept_id,
       m.bas AS range_low,
       m.haut AS range_high,
       coalesce(s.visit_occurrence_id, CASE WHEN m.hadm_id IS NULL AND m.src_table = 'labevents' THEN
           coalesce((SELECT min(x.visit_occurrence_id) FROM alim.etl.sejour x WHERE x.person_id = p.person_id AND m.quand BETWEEN x.debut AND x.fin),
                    (SELECT min(u.visit_occurrence_id) FROM alim.etl.urgence u WHERE u.person_id = p.person_id AND m.quand BETWEEN u.debut AND u.fin)) END) AS visit_occurrence_id,
       m.code AS measurement_source_value,
       0 AS measurement_source_concept_id,
       m.unite AS unit_source_value,
       left(m.valeur_texte, 50) AS value_source_value,
       m.src_table,
       m.src_cle
FROM alim.etl.mesure m
JOIN alim.etl.personne p ON p.src_subject_id = m.subject_id
LEFT JOIN alim.etl.sejour s ON s.src_hadm_id = m.hadm_id
LEFT JOIN alim.etl.alignement_resolu a ON a.domaine IN ('biologie', 'reanimation', 'omr') AND a.code_source = m.code
LEFT JOIN alim.etl.ohdsi o ON o.domaine = 'biologie' AND o.code_source = m.code
LEFT JOIN alim.etl.alignement_resolu u ON u.domaine = 'unite' AND u.code_source = m.unite
LEFT JOIN alim.etl.ohdsi ou ON ou.domaine = 'unite' AND ou.code_source = m.unite
LEFT JOIN voc.concept ucum ON ucum.vocabulary_id = 'UCUM' AND ucum.concept_code = m.unite AND ucum.standard_concept = 'S';

INSERT INTO omop.measurement BY NAME
SELECT * EXCLUDE (src_table, src_cle) FROM alim.etl.mesure_omop;
