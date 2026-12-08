WITH source AS (
    SELECT person_id,
           bool_or(condition_source_value LIKE '250%') AS cim9,
           bool_or(left(condition_source_value, 3) IN ('E08', 'E09', 'E10', 'E11', 'E13')) AS cim10
    FROM omop.condition_occurrence
    GROUP BY person_id
),
standard AS (
    SELECT DISTINCT person_id
    FROM omop.condition_occurrence
    WHERE condition_concept_id IN (
        SELECT descendant_concept_id
        FROM omop.concept_ancestor
        WHERE ancestor_concept_id = (SELECT concept_id FROM omop.concept WHERE vocabulary_id = 'SNOMED' AND concept_code = '73211009')
    )
)
SELECT 'Codes sources CIM-9 et CIM-10 énumérés' AS requete, count(*) FILTER (WHERE cim9 OR cim10) AS patients FROM source
UNION ALL SELECT 'Codes sources CIM-10 seuls', count(*) FILTER (WHERE cim10) FROM source
UNION ALL SELECT 'Codes sources CIM-9 seuls', count(*) FILTER (WHERE cim9) FROM source
UNION ALL SELECT 'Concept standard Diabetes mellitus et descendants', count(*) FROM standard
