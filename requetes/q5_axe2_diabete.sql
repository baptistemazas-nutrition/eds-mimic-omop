WITH s AS (
    SELECT s.*, d.hba1c_derniere AS a1c, round(d.ldl) AS ldl, d.classes, d.complications,
           coalesce(s.diabete_code_sejour OR s.diabete_code_avant, false) OR coalesce(s.hba1c_sup65, false) AS diabetique,
           NOT coalesce(s.diabete_code_sejour OR s.diabete_code_avant, false) AS sans_diabete_documente,
           s.n_glycemies > 0 AND (d.jours_matin_sup126 >= 1 OR s.hba1c_sup65_recente) AS critere,
           NOT coalesce(s.insuline_sejour, false) AND NOT coalesce(s.antidiabetique_oral, false) AS sans_traitement,
           CASE WHEN year(s.debut) - p.year_of_birth >= 75 THEN 8 ELSE 7 END AS cible
    FROM theme.sejour s
    LEFT JOIN theme.diabete d USING (visit_occurrence_id)
    JOIN omop.person p USING (person_id)
)
SELECT 'Dépistage' AS famille, 'Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %' AS indicateur, 'séjours sans diabète documenté avec glycémie' AS parmi,
       count(*) FILTER (WHERE sans_diabete_documente AND critere) AS numerateur, count(*) FILTER (WHERE sans_diabete_documente AND n_glycemies > 0) AS denominateur FROM s
UNION ALL SELECT 'Dépistage', 'Sans traitement', 'séjours avec ce critère', count(*) FILTER (WHERE sans_diabete_documente AND critere AND sans_traitement),
       count(*) FILTER (WHERE sans_diabete_documente AND critere) FROM s
UNION ALL SELECT 'Dépistage', 'HbA1c dosée', 'séjours sans traitement', count(*) FILTER (WHERE sans_diabete_documente AND critere AND sans_traitement AND hba1c_disponible),
       count(*) FILTER (WHERE sans_diabete_documente AND critere AND sans_traitement) FROM s
UNION ALL SELECT 'Suivi du diabète', 'HbA1c récente', 'séjours de diabétiques', count(*) FILTER (WHERE diabetique AND hba1c_disponible), count(*) FILTER (WHERE diabetique) FROM s
UNION ALL SELECT 'Suivi du diabète', 'Au-dessus de la cible', 'séjours avec une HbA1c dans l''année', count(*) FILTER (WHERE diabetique AND a1c > cible),
       count(*) FILTER (WHERE diabetique AND a1c IS NOT NULL) FROM s
UNION ALL SELECT 'Suivi du diabète', 'Complication codée', 'séjours de diabétiques', count(*) FILTER (WHERE diabetique AND len(complications) > 0),
       count(*) FILTER (WHERE diabetique) FROM s
UNION ALL SELECT 'Suivi du diabète', 'Statine si LDL ≥ 0,70 g/L', 'séjours de diabétiques avec un LDL ≥ 0,70 g/L',
       count(*) FILTER (WHERE diabetique AND ldl >= 70 AND list_contains(classes, 'statine')), count(*) FILTER (WHERE diabetique AND ldl >= 70) FROM s
