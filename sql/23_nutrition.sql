CREATE TABLE alim.etl.nutrition_omop AS
SELECT row_number() OVER (ORDER BY s.person_id, i.starttime, i.itemid) AS procedure_occurrence_id,
       s.person_id,
       coalesce(a.concept_id_cible, 0) AS procedure_concept_id,
       i.starttime::DATE AS procedure_date,
       i.starttime AS procedure_datetime,
       i.endtime::DATE AS procedure_end_date,
       i.endtime AS procedure_end_datetime,
       32817 AS procedure_type_concept_id,
       s.visit_occurrence_id,
       r.visit_detail_id,
       left(d.label, 50) AS procedure_source_value,
       0 AS procedure_source_concept_id,
       i.ordercategoryname AS src_categorie,
       i.stay_id || '-' || i.orderid || '-' || i.starttime AS src_cle
FROM alim.brut.inputevents i
JOIN alim.brut.d_items d USING (itemid)
JOIN alim.etl.sejour s ON s.src_hadm_id = i.hadm_id
LEFT JOIN alim.etl.rea r ON r.src_stay_id = i.stay_id
LEFT JOIN alim.etl.alignement_resolu a ON a.domaine = 'nutrition' AND a.code_source = i.ordercategoryname
WHERE i.ordercategoryname IN ('13-Enteral Nutrition', '12-Parenteral Nutrition')
  AND d.label NOT ILIKE 'Insulin%';

INSERT INTO omop.procedure_occurrence BY NAME
SELECT * EXCLUDE (src_categorie, src_cle) FROM alim.etl.nutrition_omop;
