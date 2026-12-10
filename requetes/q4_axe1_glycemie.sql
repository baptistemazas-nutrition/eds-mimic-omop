WITH h AS (
    SELECT visit_occurrence_id, count(*) FILTER (WHERE v < 54) AS n2, count(*) FILTER (WHERE v < 54 AND resucrage_1h) AS n2_resucrees,
           count(*) FILTER (WHERE v < 54 AND controle_1h) AS n2_controlees
    FROM theme.hypoglycemie GROUP BY 1
),
s AS (SELECT * FROM theme.sejour LEFT JOIN h USING (visit_occurrence_id))
SELECT 'Hypoglycémie' AS famille, 'Protocole prévu' AS indicateur, 'séjours sous insuline' AS parmi,
       count(*) FILTER (WHERE insuline_sejour AND protocole_resucrage) AS numerateur, count(*) FILTER (WHERE insuline_sejour) AS denominateur FROM s
UNION ALL SELECT 'Hypoglycémie', 'Hypoglycémie de niveau 2', 'séjours avec glycémie', count(*) FILTER (WHERE n2 > 0), count(*) FILTER (WHERE n_glycemies > 0) FROM s
UNION ALL SELECT 'Hypoglycémie', 'Resucrées dans l''heure', 'hypoglycémies de niveau 2', sum(n2_resucrees), sum(n2) FROM s
UNION ALL SELECT 'Hypoglycémie', 'Recontrôlées dans l''heure', 'hypoglycémies de niveau 2', sum(n2_controlees), sum(n2) FROM s
UNION ALL SELECT 'Hyperglycémie', 'Glycémie ≥ 2,5 g/L', 'séjours avec glycémie', count(*) FILTER (WHERE sup250), count(*) FILTER (WHERE n_glycemies > 0) FROM s
UNION ALL SELECT 'Hyperglycémie', 'Insuline rapide dans les 6 h', 'séjours à ≥ 2,5 g/L', count(*) FILTER (WHERE sup250 AND insuline_6h), count(*) FILTER (WHERE sup250) FROM s
