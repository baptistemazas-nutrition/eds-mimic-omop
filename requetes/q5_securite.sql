WITH s AS (
    SELECT x.*,
           CASE WHEN x.diabete_code_sejour OR x.diabete_code_avant THEN 'diabète documenté'
                WHEN x.hba1c_sup65 THEN 'HbA1c ≥ 6,5 % sans code'
                ELSE 'pas de diabète connu' END AS terrain,
           (SELECT count(*) FROM theme.hypoglycemie h WHERE h.visit_occurrence_id = x.visit_occurrence_id) AS hypo,
           (SELECT count(*) FILTER (WHERE h.resucrage_1h) FROM theme.hypoglycemie h WHERE h.visit_occurrence_id = x.visit_occurrence_id) AS hypo_resucree
    FROM theme.sejour x
)
SELECT CASE WHEN grouping(terrain) = 0 THEN 'Terrain' ELSE 'Tous les séjours' END AS strate,
       coalesce(terrain, '') AS groupe,
       count(*) AS sejours,
       count(*) FILTER (WHERE sup200 OR hba1c_sup65_recente) AS glycemie_sup200_ou_hba1c_sup65,
       count(*) FILTER (WHERE (sup200 OR hba1c_sup65_recente) AND NOT insuline_sejour AND NOT antidiabetique_oral) AS dont_sans_traitement,
       count(*) FILTER (WHERE insuline_sejour) AS sous_insuline,
       count(*) FILTER (WHERE insuline_sejour AND protocole_resucrage) AS dont_protocole_resucrage,
       sum(hypo)::INT AS hypoglycemies,
       sum(hypo_resucree)::INT AS dont_resucrage_1h
FROM s
GROUP BY GROUPING SETS ((), (terrain))
ORDER BY strate DESC, groupe
