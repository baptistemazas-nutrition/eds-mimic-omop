WITH texte AS (
    SELECT DISTINCT person_id, drug_source_value
    FROM omop.drug_exposure
    WHERE drug_source_value ILIKE '%insulin%' OR drug_source_value ILIKE '%humalog%'
),
standard AS (
    SELECT DISTINCT person_id, drug_source_value
    FROM omop.drug_exposure
    WHERE drug_concept_id IN (
        SELECT descendant_concept_id
        FROM omop.concept_ancestor
        WHERE ancestor_concept_id = (SELECT concept_id FROM omop.concept WHERE vocabulary_id = 'ATC' AND concept_code = 'A10A')
    )
)
SELECT 'Recherche de texte « insulin » ou « humalog »' AS requete, count(DISTINCT person_id) AS patients,
       string_agg(DISTINCT drug_source_value, ' ; ' ORDER BY drug_source_value) FILTER (WHERE drug_source_value NOT IN (SELECT drug_source_value FROM standard)) AS libelles_absents_de_l_autre
FROM texte
UNION ALL
SELECT 'Classe ATC A10A (insulines) et descendants', count(DISTINCT person_id),
       string_agg(DISTINCT drug_source_value, ' ; ' ORDER BY drug_source_value) FILTER (WHERE drug_source_value NOT IN (SELECT drug_source_value FROM texte))
FROM standard
