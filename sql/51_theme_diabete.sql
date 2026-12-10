CREATE TABLE theme.diabete AS
WITH dx AS (
    SELECT c.person_id, v.visit_start_datetime AS t, c.visit_occurrence_id, c.condition_source_value AS code, a.ancestor_concept_id AS famille
    FROM omop.condition_occurrence c
    JOIN omop.visit_occurrence v USING (visit_occurrence_id)
    LEFT JOIN omop.concept_ancestor a ON a.descendant_concept_id = c.condition_concept_id AND a.ancestor_concept_id IN (201826, 201254)
),
classe(classe, atc) AS (
    VALUES ('metformine', 'A10BA'), ('sulfamide', 'A10BB'), ('idpp4', 'A10BH'), ('isglt2', 'A10BK'), ('aglp1', 'A10BJ'), ('glitazone', 'A10BG'),
           ('statine', 'C10AA'), ('iec_ara2', 'C09A'), ('iec_ara2', 'C09B'), ('iec_ara2', 'C09C'), ('iec_ara2', 'C09D')
),
med AS (
    SELECT DISTINCT d.visit_occurrence_id, k.classe
    FROM omop.drug_exposure d
    JOIN omop.concept_ancestor x ON x.descendant_concept_id = d.drug_concept_id
    JOIN omop.concept c ON c.concept_id = x.ancestor_concept_id AND c.vocabulary_id = 'ATC'
    JOIN classe k ON k.atc = c.concept_code
),
dfg AS (
    SELECT m.person_id, m.measurement_datetime AS t, m.measurement_id AS id,
           CASE WHEN p.gender_concept_id = 8532
                THEN 142 * pow(least(m.value_as_number / 0.7, 1), -0.241) * pow(greatest(m.value_as_number / 0.7, 1), -1.2) * 1.012
                ELSE 142 * pow(least(m.value_as_number / 0.9, 1), -0.302) * pow(greatest(m.value_as_number / 0.9, 1), -1.2) END
             * pow(0.9938, year(m.measurement_datetime) - p.year_of_birth) AS v
    FROM omop.measurement m
    JOIN omop.person p USING (person_id)
    WHERE m.measurement_concept_id IN (3016723, 3051825) AND m.value_as_number > 0
),
a1c AS (
    SELECT person_id, measurement_datetime AS t, measurement_id AS id, value_as_number AS v FROM omop.measurement
    WHERE measurement_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'hba1c') AND value_as_number IS NOT NULL
),
derniere(nom, concept) AS (
    VALUES ('ldl', 3028288), ('ldl', 3009966), ('rac', 3002827), ('pas', 3004249), ('pad', 3012888)
),
facteur AS (
    SELECT s.visit_occurrence_id, d.nom, arg_max(m.value_as_number, (m.measurement_datetime, m.measurement_id)) AS v
    FROM theme.sejour s
    JOIN omop.measurement m ON m.person_id = s.person_id AND m.measurement_datetime <= s.fin AND m.measurement_datetime >= s.debut - INTERVAL 365 DAY
    JOIN derniere d ON d.concept = m.measurement_concept_id
    WHERE m.value_as_number IS NOT NULL
    GROUP BY ALL
),
hepatique AS (
    SELECT m.person_id, m.measurement_datetime AS t, c.concept_code AS code, m.value_as_number AS v
    FROM omop.measurement m JOIN omop.concept c ON c.concept_id = m.measurement_concept_id
    WHERE c.vocabulary_id = 'LOINC' AND c.concept_code IN ('1920-8', '1742-6', '777-3', '26515-7') AND m.value_as_number > 0
      AND NOT EXISTS (SELECT 1 FROM omop.visit_detail d WHERE d.person_id = m.person_id AND d.visit_detail_concept_id = 32037
                        AND m.measurement_datetime BETWEEN d.visit_detail_start_datetime AND d.visit_detail_end_datetime)
),
fib4 AS (
    SELECT h.person_id, max(h.t) AS t,
           (year(max(h.t)) - p.year_of_birth) * median(h.v) FILTER (WHERE h.code = '1920-8')
             / (median(h.v) FILTER (WHERE h.code IN ('777-3', '26515-7')) * sqrt(median(h.v) FILTER (WHERE h.code = '1742-6'))) AS v
    FROM hepatique h JOIN omop.person p USING (person_id)
    GROUP BY h.person_id, h.t::DATE, p.year_of_birth
    HAVING median(h.v) FILTER (WHERE h.code = '1920-8') < 200 AND median(h.v) FILTER (WHERE h.code = '1742-6') < 200
       AND median(h.v) FILTER (WHERE h.code IN ('777-3', '26515-7')) IS NOT NULL
),
expose AS (
    SELECT d.visit_occurrence_id, d.drug_exposure_start_datetime AS debut,
           d.drug_exposure_end_datetime + CASE WHEN e.ensemble = 'corticoide_systemique' THEN INTERVAL 24 HOUR ELSE INTERVAL 0 HOUR END AS fin
    FROM omop.drug_exposure d
    JOIN theme.ensemble e ON e.concept_id = d.drug_concept_id AND e.ensemble IN ('solute_glucose', 'corticoide_systemique')
    JOIN omop.concept c ON c.concept_id = d.drug_concept_id
    WHERE d.drug_type_concept_id = 32838
      AND CASE WHEN e.ensemble = 'solute_glucose'
               THEN d.route_concept_id = 4171047 AND c.concept_name NOT LIKE '%500 MG/ML%' AND NOT regexp_matches(c.concept_name, '^(25|50|100|150) ML ')
                    AND (regexp_matches(c.concept_name, '^[0-9]+ ML ') OR coalesce(d.quantity, 0) > 150)
               ELSE d.route_concept_id IN (4171047, 4132161, 4302612, 4167540, 4132711, 4292110) END
    UNION ALL
    SELECT visit_occurrence_id, procedure_datetime, procedure_end_datetime FROM omop.procedure_occurrence WHERE procedure_type_concept_id = 32817
),
hors_expo AS (
    SELECT g.* FROM theme.glycemie g
    WHERE NOT EXISTS (SELECT 1 FROM expose e WHERE e.visit_occurrence_id = g.visit_occurrence_id AND g.t BETWEEN e.debut AND e.fin)
),
matin AS (
    SELECT visit_occurrence_id, count(DISTINCT t::DATE) AS jours
    FROM hors_expo WHERE origine = 'laboratoire' AND hour(t) BETWEEN 4 AND 8 AND v >= 126
    GROUP BY 1
),
code(nom, motif) AS (
    VALUES ('rein', '^(E1[0-3]2|2504)'), ('oeil', '^(E1[0-3]3|2505)'), ('neuro', '^(E1[0-3]4|2506)'), ('vasculaire', '^(E1[0-3]5|2507)'),
           ('autre', '^(E1[0-3]6|2508)'), ('aigue', '^(E1[0-3][01]|250[123])'),
           ('maladie_cv', '^(I2[0-5]|I6[34]|I70|41[0-4]|43[34]|440)'), ('insuffisance_cardiaque', '^(I50|428)'), ('mrc_code', '^(N18|585)')
),
sejour_code AS (
    SELECT s.visit_occurrence_id, c.nom,
           bool_or(d.visit_occurrence_id = s.visit_occurrence_id) AS pendant,
           true AS jusque_la
    FROM theme.sejour s
    JOIN dx d ON d.person_id = s.person_id AND d.t <= s.debut
    JOIN code c ON regexp_matches(d.code, c.motif)
    GROUP BY ALL
)
SELECT s.visit_occurrence_id,
       CASE WHEN EXISTS (SELECT 1 FROM dx WHERE dx.person_id = s.person_id AND dx.t <= s.debut AND dx.famille = 201254) THEN 'type 1'
            WHEN EXISTS (SELECT 1 FROM dx WHERE dx.person_id = s.person_id AND dx.t <= s.debut AND dx.famille = 201826) THEN 'type 2'
            WHEN s.diabete_code_sejour OR s.diabete_code_avant THEN 'non précisé' END AS type_diabete,
       EXISTS (SELECT 1 FROM omop.observation o WHERE o.person_id = s.person_id AND o.observation_date <= s.fin::DATE
                 AND o.observation_concept_id IN (SELECT concept_id FROM theme.ensemble WHERE ensemble = 'insuline_long_cours')) AS insuline_long_cours,
       list(DISTINCT k.nom ORDER BY k.nom) FILTER (WHERE k.pendant AND k.nom IN ('rein', 'oeil', 'neuro', 'vasculaire', 'autre', 'aigue')) AS complications,
       bool_or(k.nom = 'maladie_cv') AS maladie_cv,
       bool_or(k.nom = 'insuffisance_cardiaque') AS insuffisance_cardiaque,
       coalesce(bool_or(k.nom = 'mrc_code'), false)
         OR EXISTS (SELECT 1 FROM dfg a JOIN dfg b USING (person_id) WHERE a.person_id = s.person_id AND a.v < 60 AND b.v < 60
                      AND b.t >= a.t + INTERVAL 90 DAY AND b.t <= s.fin)
         OR coalesce((SELECT v FROM facteur WHERE facteur.visit_occurrence_id = s.visit_occurrence_id AND nom = 'rac'), 0) >= 30 AS maladie_renale,
       (SELECT v FROM facteur WHERE facteur.visit_occurrence_id = s.visit_occurrence_id AND nom = 'ldl') AS ldl,
       (SELECT v FROM facteur WHERE facteur.visit_occurrence_id = s.visit_occurrence_id AND nom = 'rac') AS rac,
       (SELECT v FROM facteur WHERE facteur.visit_occurrence_id = s.visit_occurrence_id AND nom = 'pas') AS pas,
       (SELECT v FROM facteur WHERE facteur.visit_occurrence_id = s.visit_occurrence_id AND nom = 'pad') AS pad,
       (SELECT any_value(o.value_as_string) FROM omop.observation o WHERE o.visit_occurrence_id = s.visit_occurrence_id AND o.observation_concept_id = 40758030) AS langue,
       (SELECT min(f.v) FROM dfg f WHERE f.person_id = s.person_id AND f.t BETWEEN s.debut AND s.fin) AS dfg_min,
       (SELECT arg_max(h.v, (h.t, h.id)) FROM a1c h WHERE h.person_id = s.person_id AND h.t <= s.fin AND h.t >= s.debut - INTERVAL 365 DAY) AS hba1c_derniere,
       list(DISTINCT m.classe ORDER BY m.classe) FILTER (WHERE m.classe IS NOT NULL) AS classes,
       coalesce(any_value(x.jours), 0) AS jours_matin_sup126,
       EXISTS (SELECT 1 FROM hors_expo h WHERE h.visit_occurrence_id = s.visit_occurrence_id AND h.v >= 200) AS sup200_hors_expo,
       (SELECT arg_max(f.v, f.t) FROM fib4 f WHERE f.person_id = s.person_id AND f.t <= s.fin) AS fib4
FROM theme.sejour s
LEFT JOIN sejour_code k USING (visit_occurrence_id)
LEFT JOIN med m USING (visit_occurrence_id)
LEFT JOIN matin x USING (visit_occurrence_id)
GROUP BY s.visit_occurrence_id, s.person_id, s.debut, s.fin, s.diabete_code_sejour, s.diabete_code_avant;
