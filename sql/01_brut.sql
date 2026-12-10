CREATE SCHEMA alim.brut;
CREATE TABLE alim.brut.patients AS FROM read_csv('{source}/hosp/patients.csv.gz', sample_size = -1);
CREATE TABLE alim.brut.admissions AS SELECT * EXCLUDE (race) FROM read_csv('{source}/hosp/admissions.csv.gz', sample_size = -1);
CREATE TABLE alim.brut.services AS FROM read_csv('{source}/hosp/services.csv.gz', sample_size = -1);
CREATE TABLE alim.brut.icustays AS FROM read_csv('{source}/icu/icustays.csv.gz', sample_size = -1);
CREATE TABLE alim.brut.diagnoses_icd AS FROM read_csv('{source}/hosp/diagnoses_icd.csv.gz', sample_size = -1, types = {'icd_code': 'VARCHAR'});
CREATE TABLE alim.brut.labevents AS FROM read_csv('{source}/hosp/labevents.csv.gz', sample_size = -1, types = {'value': 'VARCHAR'});
CREATE TABLE alim.brut.prescriptions AS FROM read_csv('{source}/hosp/prescriptions.csv.gz', sample_size = -1, types = {'ndc': 'VARCHAR', 'gsn': 'VARCHAR', 'dose_val_rx': 'VARCHAR'});
CREATE TABLE alim.brut.pharmacy AS SELECT pharmacy_id, frequency FROM read_csv('{source}/hosp/pharmacy.csv.gz', sample_size = -1);
CREATE TABLE alim.brut.emar AS FROM read_csv('{source}/hosp/emar.csv.gz', sample_size = -1);
CREATE TABLE alim.brut.emar_detail AS
SELECT emar_id, administration_type, try_cast(dose_given AS DOUBLE) AS dose_given, dose_given_unit, product_code
FROM read_csv('{source}/hosp/emar_detail.csv.gz', sample_size = -1, all_varchar = true)
WHERE emar_id IN (SELECT emar_id FROM alim.brut.emar WHERE medication ILIKE '%insulin%');
CREATE TABLE alim.brut.omr AS FROM read_csv('{source}/hosp/omr.csv.gz', sample_size = -1, types = {'result_value': 'VARCHAR'});
CREATE TABLE alim.brut.chartevents AS FROM read_csv('{source}/icu/chartevents.csv.gz', sample_size = -1, types = {'value': 'VARCHAR'})
WHERE itemid IN (225664, 220621, 226537, 226512, 226730);
CREATE TABLE alim.brut.inputevents AS FROM read_csv('{source}/icu/inputevents.csv.gz', sample_size = -1);
CREATE TABLE alim.brut.transfers AS FROM read_csv('{source}/hosp/transfers.csv.gz', sample_size = -1)
WHERE hadm_id IS NULL AND eventtype = 'ED';
CREATE TABLE alim.brut.d_items AS FROM read_csv('{source}/icu/d_items.csv.gz', sample_size = -1);
