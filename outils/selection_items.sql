WITH alig AS (
    SELECT domaine, code_source, statut, justification FROM read_csv('{alignements}/*.csv', union_by_name = true, all_varchar = true)
),
items AS (
    SELECT i.itemid, i.label, i.linksto, count(c.itemid) AS n
    FROM read_csv('{source}/icu/d_items.csv.gz') i
    LEFT JOIN read_csv('{source}/icu/chartevents.csv.gz', types = {'value': 'VARCHAR'}) c USING (itemid)
    WHERE i.linksto = 'chartevents' AND regexp_matches(lower(i.label), 'gluc|dextrose|weight|height')
    GROUP BY ALL
),
labo AS (
    SELECT i.itemid, i.label, i.fluid, count(l.itemid) AS n
    FROM read_csv('{source}/hosp/d_labitems.csv.gz') i
    LEFT JOIN read_csv('{source}/hosp/labevents.csv.gz', types = {'value': 'VARCHAR'}) l USING (itemid)
    WHERE lower(i.label) LIKE '%gluc%'
    GROUP BY ALL
),
emar AS (
    SELECT medication, count(*) AS n FROM read_csv('{source}/hosp/emar.csv.gz')
    WHERE regexp_matches(lower(medication), 'insulin|lantus|humalog|novolog|glarg|dextrose|glucose|glucagon|metformin|glipi|glybur|glimep|sitagl|linagl|pioglit|gliflozin|glutide')
    GROUP BY 1
),
perf AS (
    SELECT d.label, count(*) AS n FROM read_csv('{source}/icu/inputevents.csv.gz') i JOIN read_csv('{source}/icu/d_items.csv.gz') d USING (itemid)
    WHERE regexp_matches(lower(d.label), 'insulin|dextrose|glucose|glucagon')
    GROUP BY 1
),
toutes AS (
    SELECT 'Feuille de réanimation' AS source, CASE WHEN regexp_matches(lower(label), 'weight|height') THEN 'Poids et taille' ELSE 'Glycémie' END AS famille,
           itemid::VARCHAR AS code, label AS libelle, n FROM items
    UNION ALL SELECT 'Laboratoire', 'Glycémie', itemid::VARCHAR, CASE WHEN label = 'Glucose' THEN label || ' (' || fluid || ')' ELSE label END, n FROM labo
    UNION ALL SELECT 'Administrations (eMAR)', 'Insuline, antidiabétique, resucrage', medication, medication, n FROM emar
    UNION ALL SELECT 'Perfusions de réanimation', 'Insuline, resucrage', label, label, n FROM perf
)
SELECT t.source, t.famille, t.code, t.libelle, t.n AS valeurs,
       CASE WHEN t.code IN ('225664', '220621', '226537', '226512', '226730', '50931', '50809') THEN true
            WHEN t.source IN ('Administrations (eMAR)', 'Perfusions de réanimation') THEN coalesce(a.statut NOT IN ('ecarte'), false)
            ELSE false END AS gardee,
       CASE WHEN t.code IN ('225664', '220621', '226537', '226512', '226730', '50931', '50809') OR coalesce(a.statut, 'ecarte') NOT IN ('ecarte', 'non_aligne') AND t.source <> 'Laboratoire'
                 THEN a.justification
            WHEN t.n = 0 THEN 'aucune valeur dans la démo'
            WHEN t.code = 'Insulin' THEN 'gardée : le produit est lu au lit (code scanné) ou dans l''ordonnance'
            WHEN t.code = '51478' THEN 'glucose urinaire (glycosurie) : ce n''est pas une glycémie, hors thème (laissé à la table d''OHDSI)'
            WHEN t.code IN ('50842', '51053', '51790', '51034', '51022') THEN 'liquide de ponction : hors thème'
            WHEN t.code IN ('226531', '226707') THEN 'même mesure dans une autre unité (livres, pouces) : une seule unité est gardée'
            WHEN t.code = '224639' THEN 'poids quotidien (bilan hydrique), pas le poids d''entrée'
            WHEN t.code = '225124' THEN 'question oui/non, pas une mesure'
            WHEN t.code = '226846' THEN 'poids de calcul de la nutrition'
            WHEN t.code = '228692' THEN 'case à cocher du compte rendu, pas une mesure'
            WHEN lower(t.libelle) LIKE '%citrate%' THEN 'anticoagulant de la dialyse, pas un glucose'
            WHEN lower(t.libelle) IN ('dextrose 5%', 'dextrose pn') THEN 'soluté ou nutrition, pas un resucrage'
            WHEN lower(t.libelle) LIKE '%boost%' THEN 'nutrition entérale'
            ELSE 'non retenue' END AS raison
FROM toutes t
LEFT JOIN alig a ON a.code_source = t.code AND a.domaine IN ('reanimation', 'biologie', 'medicament')
ORDER BY t.source, t.famille, gardee DESC, t.n DESC, t.code
