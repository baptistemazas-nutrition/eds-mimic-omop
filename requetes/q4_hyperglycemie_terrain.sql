WITH s AS (
    SELECT *,
           CASE WHEN passage_reanimation THEN 'séjour avec réanimation' ELSE 'séjour sans réanimation' END AS lieu,
           CASE WHEN diabete_code_sejour OR diabete_code_avant THEN 'diabète documenté'
                WHEN hba1c_sup65 THEN 'HbA1c ≥ 6,5 % sans code'
                ELSE 'pas de diabète connu' END AS terrain
    FROM theme.sejour
)
SELECT CASE WHEN grouping(terrain) = 0 THEN 'Terrain' WHEN grouping(lieu) = 0 THEN 'Lieu' ELSE 'Tous les séjours' END AS strate,
       coalesce(terrain, lieu, '') AS groupe,
       count(*) AS sejours,
       count(*) FILTER (WHERE n_glycemies > 0) AS avec_glycemie,
       count(*) FILTER (WHERE sup200) AS au_moins_une_sup200,
       count(*) FILTER (WHERE sup200 AND hba1c_disponible) AS hba1c_si_sup200,
       count(*) FILTER (WHERE sup250) AS au_moins_une_sup250,
       count(*) FILTER (WHERE sup250 AND insuline_6h) AS insuline_6h_si_sup250
FROM s
GROUP BY GROUPING SETS ((), (terrain), (lieu))
ORDER BY strate DESC, groupe
