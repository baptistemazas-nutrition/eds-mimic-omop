WITH s AS (
    SELECT s.*, d.hba1c_derniere AS a1c, round(d.ldl) AS ldl, d.classes, d.complications, d.maladie_renale, d.maladie_cv, d.insuffisance_cardiaque,
           coalesce(s.diabete_code_sejour OR s.diabete_code_avant, false) OR coalesce(s.hba1c_sup65, false) AS diabetique,
           NOT coalesce(s.diabete_code_sejour OR s.diabete_code_avant, false) AS sans_diabete_documente,
           s.n_glycemies > 0 AND (d.jours_matin_sup126 >= 1 OR s.hba1c_sup65_recente) AS critere,
           NOT coalesce(s.insuline_sejour, false) AND NOT coalesce(s.antidiabetique_oral, false) AS sans_traitement,
           CASE WHEN year(s.debut) - p.year_of_birth >= 75 THEN 8 ELSE 7 END AS cible
    FROM theme.sejour s
    LEFT JOIN theme.diabete d USING (visit_occurrence_id)
    JOIN omop.person p USING (person_id)
),
m AS (
    SELECT DISTINCT visit_occurrence_id FROM theme.glycemie WHERE origine = 'laboratoire' AND hour(t) BETWEEN 4 AND 8 AND v >= 126
),
p AS (
    SELECT * FROM (SELECT *, row_number() OVER (PARTITION BY person_id ORDER BY debut DESC, visit_occurrence_id DESC) AS rang FROM s) WHERE rang = 1 AND diabetique
),
codes AS (
    SELECT person_id, list_distinct(flatten(list(complications))) AS tous FROM s WHERE diabetique AND complications IS NOT NULL GROUP BY person_id
)
SELECT 'Dépistage' AS famille, 'Glycémie du matin ≥ 1,26 g/L ou HbA1c ≥ 6,5 %' AS indicateur, 'séjours sans diabète documenté avec glycémie' AS parmi,
       count(*) FILTER (WHERE sans_diabete_documente AND critere) AS numerateur, count(*) FILTER (WHERE sans_diabete_documente AND n_glycemies > 0) AS denominateur FROM s
UNION ALL SELECT 'Dépistage', 'Sans traitement', 'séjours avec ce critère', count(*) FILTER (WHERE sans_diabete_documente AND critere AND sans_traitement),
       count(*) FILTER (WHERE sans_diabete_documente AND critere) FROM s
UNION ALL SELECT 'Dépistage', 'HbA1c dosée', 'séjours sans traitement', count(*) FILTER (WHERE sans_diabete_documente AND critere AND sans_traitement AND hba1c_disponible),
       count(*) FILTER (WHERE sans_diabete_documente AND critere AND sans_traitement) FROM s
UNION ALL SELECT 'Dépistage', 'Sans les exclusions (soluté glucosé, nutrition, corticoïde)', 'séjours sans diabète documenté avec glycémie',
       count(*) FILTER (WHERE sans_diabete_documente AND n_glycemies > 0 AND (visit_occurrence_id IN (SELECT visit_occurrence_id FROM m) OR hba1c_sup65_recente)),
       count(*) FILTER (WHERE sans_diabete_documente AND n_glycemies > 0) FROM s
UNION ALL SELECT 'Suivi du diabète', 'HbA1c récente', 'séjours de diabétiques', count(*) FILTER (WHERE diabetique AND hba1c_disponible), count(*) FILTER (WHERE diabetique) FROM s
UNION ALL SELECT 'Suivi du diabète', 'Au-dessus de la cible', 'patients diabétiques avec une HbA1c dans l''année, au dernier séjour',
       count(*) FILTER (WHERE a1c > cible), count(*) FILTER (WHERE a1c IS NOT NULL) FROM p
UNION ALL SELECT 'Suivi du diabète', 'Complication codée', 'patients diabétiques, codes de tous leurs séjours',
       count(*) FILTER (WHERE list_has_any(coalesce(c.tous, []), ['oeil', 'rein', 'neuro', 'autre', 'vasculaire']) OR coalesce(p.maladie_renale OR p.maladie_cv OR p.insuffisance_cardiaque, false)),
       count(*) FROM p LEFT JOIN codes c USING (person_id)
UNION ALL SELECT 'Suivi du diabète', 'Statine si LDL ≥ 0,70 g/L', 'patients diabétiques avec un LDL ≥ 0,70 g/L, au dernier séjour',
       count(*) FILTER (WHERE ldl >= 70 AND list_contains(classes, 'statine')), count(*) FILTER (WHERE ldl >= 70) FROM p
