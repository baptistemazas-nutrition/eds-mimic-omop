WITH g AS (
    SELECT s.visit_occurrence_id, l.valuenum AS v
    FROM alim.brut.labevents l JOIN alim.etl.sejour s ON s.src_hadm_id = l.hadm_id
    WHERE l.itemid IN (50931, 50809) AND l.valuenum BETWEEN 10 AND 1500
    UNION ALL
    SELECT s.visit_occurrence_id, c.valuenum
    FROM alim.brut.chartevents c JOIN alim.etl.sejour s ON s.src_hadm_id = c.hadm_id
    WHERE c.itemid IN (225664, 220621, 226537) AND c.valuenum BETWEEN 10 AND 1500
),
insuline AS (
    SELECT visit_occurrence_id, drug_exposure_start_datetime AS t
    FROM omop.drug_exposure
    WHERE drug_type_concept_id = 32818 AND drug_source_value ILIKE '%insulin%'
),
cim10 AS (
    SELECT c.person_id, c.visit_occurrence_id, v.visit_start_datetime AS debut
    FROM omop.condition_occurrence c JOIN omop.visit_occurrence v USING (visit_occurrence_id)
    WHERE left(c.condition_source_value, 3) IN ('E08', 'E09', 'E10', 'E11', 'E13')
    UNION ALL
    SELECT o.person_id, o.visit_occurrence_id, v.visit_start_datetime
    FROM omop.observation o JOIN omop.visit_occurrence v USING (visit_occurrence_id)
    WHERE o.observation_source_value = 'Z794'
),
s AS (
    SELECT s.*, coalesce(s.diabete_code_sejour OR s.diabete_code_avant, false) AS code_entrepot,
           s.visit_occurrence_id IN (SELECT visit_occurrence_id FROM cim10)
             OR EXISTS (SELECT 1 FROM cim10 x WHERE x.person_id = s.person_id AND x.debut < s.debut) AS code_mimic,
           s.n_glycemies > 0 AND (d.jours_matin_sup126 >= 1 OR s.hba1c_sup65_recente)
             AND NOT coalesce(s.insuline_sejour, false) AND NOT coalesce(s.antidiabetique_oral, false) AS critere_sans_traitement,
           EXISTS (SELECT 1 FROM insuline i WHERE i.visit_occurrence_id = s.visit_occurrence_id
                     AND i.t BETWEEN s.debut_hyperglycemie_majeure AND s.debut_hyperglycemie_majeure + INTERVAL 6 HOUR) AS insuline_6h_texte
    FROM theme.sejour s LEFT JOIN theme.diabete d USING (visit_occurrence_id)
)
SELECT 'Hypoglycémie' AS famille, 'Séjours avec une hypoglycémie de niveau 2' AS indicateur, 'séjours avec glycémie' AS parmi, 'codes de MIMIC' AS voie,
       (SELECT count(DISTINCT visit_occurrence_id) FROM g WHERE v < 54) AS numerateur, (SELECT count(DISTINCT visit_occurrence_id) FROM g) AS denominateur
UNION ALL SELECT 'Hypoglycémie', 'Séjours avec une hypoglycémie de niveau 2', 'séjours avec glycémie', 'entrepôt', count(*) FILTER (WHERE inf54), count(*) FILTER (WHERE n_glycemies > 0) FROM s
UNION ALL SELECT 'Hyperglycémie', 'Insuline rapide dans les 6 h', 'séjours à ≥ 2,5 g/L', 'codes de MIMIC', count(*) FILTER (WHERE sup250 AND insuline_6h_texte), count(*) FILTER (WHERE sup250) FROM s
UNION ALL SELECT 'Hyperglycémie', 'Insuline rapide dans les 6 h', 'séjours à ≥ 2,5 g/L', 'entrepôt', count(*) FILTER (WHERE sup250 AND insuline_6h), count(*) FILTER (WHERE sup250) FROM s
UNION ALL SELECT 'Dépistage', 'Critère sans traitement', 'séjours sans diabète documenté avec glycémie', 'codes de MIMIC',
       count(*) FILTER (WHERE NOT code_mimic AND critere_sans_traitement), count(*) FILTER (WHERE NOT code_mimic AND n_glycemies > 0) FROM s
UNION ALL SELECT 'Dépistage', 'Critère sans traitement', 'séjours sans diabète documenté avec glycémie', 'entrepôt',
       count(*) FILTER (WHERE NOT code_entrepot AND critere_sans_traitement), count(*) FILTER (WHERE NOT code_entrepot AND n_glycemies > 0) FROM s
UNION ALL SELECT 'Suivi du diabète', 'HbA1c récente', 'séjours de diabétiques', 'codes de MIMIC',
       count(*) FILTER (WHERE (code_mimic OR coalesce(hba1c_sup65, false)) AND hba1c_disponible), count(*) FILTER (WHERE code_mimic OR coalesce(hba1c_sup65, false)) FROM s
UNION ALL SELECT 'Suivi du diabète', 'HbA1c récente', 'séjours de diabétiques', 'entrepôt',
       count(*) FILTER (WHERE (code_entrepot OR coalesce(hba1c_sup65, false)) AND hba1c_disponible), count(*) FILTER (WHERE code_entrepot OR coalesce(hba1c_sup65, false)) FROM s
