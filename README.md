# Diabète à l'hôpital · l'entrepôt du diabétologue

Entrepôt de données de santé au modèle **OMOP CDM 5.4**, construit à partir de **MIMIC-IV demo 2.2** (100 patients, 275 séjours), pour auditer et améliorer la prise en charge du diabète à l'hôpital.

Projet de l'UE Entrepôts de données de santé (M2 MODES, Université Paris Cité, 2026-2027) : Baptiste Mazas, Alan Szymczak, Ella Souici.

**Le site de l'entrepôt : https://baptistemazas-nutrition.github.io/eds-mimic-omop/**

## Deux questions

1. **Glycémie à l'hôpital** : les hyperglycémies (≥ 2 g/L, critère du diabète ; ≥ 2,5 g/L, hyperglycémie majeure à traiter) sont-elles repérées et traitées par insuline dans les 6 h ? Les hypoglycémies (< 0,70 g/L) sont-elles resucrées dans l'heure ?
2. **Diabète au long cours** : le diabète est-il repéré (ou à dépister), équilibré (HbA1c), et traité et surveillé selon les recommandations (metformine, DFG, albuminurie, LDL, pression artérielle) ?

## Lancer dans RStudio

1. Ouvrir `eds-mimic-omop.Rproj`.
2. Indiquer dans `chemins.R` où sont les données : MIMIC-IV demo 2.2 (PhysioNet, accès libre) et les vocabulaires Athena (athena.ohdsi.org, compte gratuit).
3. Lancer les scripts dans l'ordre (bouton *Source*) :

| Script | Ce qu'il fait | Ce qu'il produit |
| --- | --- | --- |
| `construire.R` | Construit l'entrepôt en exécutant les fichiers de `sql/` (une demi-minute) | `sorties/entrepot.duckdb`, fiche d'identité, 25 contrôles qualité |
| `requetes.R` | Exécute les requêtes Q1 à Q5 de `requetes/` | `sorties/resultats_requetes.md` |
| `exporter.R` | Extrait de l'entrepôt les données du site | `docs/donnees.json` et `docs/donnees.js` (le site, même sans serveur) |
| `figures.R` | Dessine les figures du rapport (ggplot2) | `sorties/figure_1.png`, `sorties/figure_2_volumetrie.png` |

Les paquets manquants (`duckdb`, `jsonlite`, `ggplot2`, `patchwork`) s'installent au premier lancement. **Toute la logique est en SQL**, exécutée par DuckDB : R ne fait que l'orchestrer.

## Les étapes de l'ETL (dossier `sql/`)

| Fichier | Rôle |
| --- | --- |
| `00_ddl_omop_5_4.sql` | Tables OMOP CDM 5.4 officielles (OHDSI) |
| `01_brut.sql` | Zone d'alimentation : copie des 13 tables sources retenues, sans transformation |
| `02_alignements.sql` | Nos alignements vérifiés dans Athena, et les correspondances OHDSI de la biologie et des unités |
| `10_personnes.sql` | PERSON : identifiants re-pseudonymisés (SHA-256 salé) ; origine ethnique non chargée (minimisation) |
| `11_sejours.sql` | VISIT_OCCURRENCE (hospitalisations et urgences sans hospitalisation), VISIT_DETAIL (réanimation, services), DEATH |
| `20_diagnostics.sql` | CIM-9 et CIM-10 vers SNOMED (« Maps to ») ; le domaine du concept standard choisit la table |
| `21_mesures.sql` | MEASUREMENT : biologie (LOINC), glycémies de réanimation sans les copies du laboratoire, poids, taille, IMC, pression artérielle |
| `22_medicaments.sql` | DRUG_EXPOSURE : prescriptions (NDC → RxNorm), administrations d'insuline, d'antidiabétiques et de resucrage |
| `23_nutrition.sql` | PROCEDURE_OCCURRENCE : nutrition entérale et parentérale |
| `24_diagnostics_autres_domaines.sql` | Diagnostics dont le concept standard est une procédure ou une mesure |
| `25_langue.sql` | OBSERVATION : langue de l'admission (seul indicateur objectif d'une barrière de langue) |
| `30_periodes.sql` | OBSERVATION_PERIOD |
| `40_vocabulaire.sql` | Sous-ensemble du vocabulaire, SOURCE_TO_CONCEPT_MAP, CDM_SOURCE |
| `50_theme.sql` | Couche thématique : glycémies, insulines, hyperglycémies, hypoglycémies et resucrage, par séjour |
| `51_theme_diabete.sql` | Diabète au long cours : type, HbA1c, complications, traitements, DFG (CKD-EPI 2021), RAC, LDL, pression artérielle |
| `90_qualite.sql` | 25 contrôles de conformité, complétude et plausibilité (cadre de Kahn) |

## Le dépôt

- `requetes/` : les 5 questions, chacune écrite sur les codes sources puis sur les concepts standard.
- `alignements/` : nos alignements (une ligne par terme source, avec statut et justification) et ceux de l'ETL OHDSI de MIMIC-IV (`ohdsi/`).
- `outils/` : le scan WhiteRabbit des 13 tables (`whiterabbit/ScanReport.xlsx`) et la spécification Rabbit-in-a-Hat (`rabbit-in-a-hat/ETL_eds_mimic_omop.pdf` : 21 correspondances de tables, 84 de champs).
- `docs/` : le site, publié tel quel par GitHub Pages ; il s'ouvre aussi sans connexion, en double-cliquant sur `docs/index.html`.
- `sorties/` : créé par les scripts, jamais versionné. `alimentation.duckdb` garde les identifiants MIMIC : **ne pas diffuser**.

## Licences et références

- Données : MIMIC-IV Clinical Database Demo 2.2 (PhysioNet), licence ODbL ; base dérivée sous la même licence.
- Vocabulaires OMOP : Athena (OHDSI). Tables OMOP CDM 5.4 et correspondances MIMIC-IV : OHDSI, licence Apache 2.0.
- Site : Vega, Vega-Lite et Vega-Embed (licence BSD-3), copiés dans `docs/lib/`.
