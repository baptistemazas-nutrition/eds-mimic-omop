CREATE TABLE alim.etl.sejour AS
SELECT a.hadm_id AS src_hadm_id,
       p.person_id,
       row_number() OVER (ORDER BY p.person_id, a.admittime) AS visit_occurrence_id,
       least(a.admittime, a.edregtime) AS debut,
       a.dischtime AS fin,
       a.edregtime IS NOT NULL AS urgences,
       a.admission_type,
       a.admission_location,
       a.discharge_location
FROM alim.brut.admissions a
JOIN alim.etl.personne p ON p.src_subject_id = a.subject_id;

INSERT INTO omop.visit_occurrence BY NAME
SELECT visit_occurrence_id,
       person_id,
       CASE WHEN urgences THEN 262 ELSE 9201 END AS visit_concept_id,
       debut::DATE AS visit_start_date,
       debut AS visit_start_datetime,
       fin::DATE AS visit_end_date,
       fin AS visit_end_datetime,
       32817 AS visit_type_concept_id,
       admission_type AS visit_source_value,
       0 AS visit_source_concept_id,
       admission_location AS admitted_from_source_value,
       discharge_location AS discharged_to_source_value,
       lag(visit_occurrence_id) OVER (PARTITION BY person_id ORDER BY debut) AS preceding_visit_occurrence_id
FROM alim.etl.sejour;

CREATE TABLE alim.etl.urgence AS
SELECT t.transfer_id AS src_transfer_id,
       p.person_id,
       (SELECT count(*) FROM alim.etl.sejour) + row_number() OVER (ORDER BY p.person_id, t.intime) AS visit_occurrence_id,
       t.intime AS debut,
       t.outtime AS fin
FROM alim.brut.transfers t
JOIN alim.etl.personne p ON p.src_subject_id = t.subject_id;

INSERT INTO omop.visit_occurrence BY NAME
SELECT visit_occurrence_id,
       person_id,
       9203 AS visit_concept_id,
       debut::DATE AS visit_start_date,
       debut AS visit_start_datetime,
       fin::DATE AS visit_end_date,
       fin AS visit_end_datetime,
       32817 AS visit_type_concept_id,
       'ED' AS visit_source_value,
       0 AS visit_source_concept_id
FROM alim.etl.urgence;

CREATE TABLE alim.etl.rea AS
SELECT i.stay_id AS src_stay_id,
       s.person_id,
       s.visit_occurrence_id,
       row_number() OVER (ORDER BY s.person_id, i.intime) AS visit_detail_id,
       i.intime,
       i.outtime,
       i.first_careunit
FROM alim.brut.icustays i
JOIN alim.etl.sejour s ON s.src_hadm_id = i.hadm_id;

CREATE TABLE alim.etl.service AS
SELECT x.hadm_id AS src_hadm_id,
       s.person_id,
       s.visit_occurrence_id,
       (SELECT count(*) FROM alim.etl.rea) + row_number() OVER (ORDER BY s.person_id, x.transfertime) AS visit_detail_id,
       x.transfertime AS debut,
       coalesce(lead(x.transfertime) OVER (PARTITION BY x.hadm_id ORDER BY x.transfertime), s.fin) AS fin,
       x.curr_service
FROM alim.brut.services x
JOIN alim.etl.sejour s ON s.src_hadm_id = x.hadm_id;

INSERT INTO omop.visit_detail BY NAME
SELECT visit_detail_id,
       person_id,
       concept AS visit_detail_concept_id,
       debut::DATE AS visit_detail_start_date,
       debut AS visit_detail_start_datetime,
       fin::DATE AS visit_detail_end_date,
       fin AS visit_detail_end_datetime,
       32817 AS visit_detail_type_concept_id,
       libelle AS visit_detail_source_value,
       0 AS visit_detail_source_concept_id,
       visit_occurrence_id
FROM (
    SELECT visit_detail_id, person_id, visit_occurrence_id, 32037 AS concept, intime AS debut, outtime AS fin, first_careunit AS libelle
    FROM alim.etl.rea
    UNION ALL
    SELECT visit_detail_id, person_id, visit_occurrence_id, 9201, debut, greatest(fin, debut), curr_service
    FROM alim.etl.service
);

INSERT INTO omop.death BY NAME
SELECT p.person_id,
       coalesce(min(a.deathtime)::DATE, min(b.dod)) AS death_date,
       coalesce(min(a.deathtime), min(b.dod)::TIMESTAMP) AS death_datetime,
       32817 AS death_type_concept_id
FROM alim.etl.personne p
JOIN alim.brut.patients b ON b.subject_id = p.src_subject_id
LEFT JOIN alim.brut.admissions a ON a.subject_id = b.subject_id AND a.deathtime IS NOT NULL
WHERE b.dod IS NOT NULL OR a.deathtime IS NOT NULL
GROUP BY p.person_id;
