# Îlot · le diabète à l'hôpital

Entrepôt de données de santé au modèle **OMOP CDM 5.4**, construit à partir de **MIMIC-IV demo 2.2** (100 patients, 275 séjours), pour auditer et améliorer la prise en charge du diabète à l'hôpital. Piloté par les diabétologues, au service de tout l'hôpital.

Projet de l'UE Entrepôts de données de santé (M2 MODES, Université Paris Cité, 2026-2027) : Baptiste Mazas, Alan Szymczak, Ella Souici.

**Le site de l'entrepôt : https://baptistemazas-nutrition.github.io/eds-mimic-omop/**

## À quoi sert l'entrepôt

| Usage | Question | Vue du site |
| --- | --- | --- |
| Sécurité | Les hypoglycémies sévères (< 0,54 g/L) sont-elles resucrées et recontrôlées ? | Indicateurs de suivi · hypoglycémie |
| Qualité | Une hyperglycémie majeure (≥ 2,5 g/L) est-elle traitée à temps ? | Indicateurs de suivi · hyperglycémie |
| Dépistage | Quels patients sans diabète connu ne sont pas traités ? | Indicateurs de suivi · dépistage |
| Suivi du diabète | Les patients diabétiques ont-ils leur bilan de suivi ? (HAS 2024, ADA 2026) | Indicateurs de suivi · diabète |
| Organisation | Quels services prioriser pour améliorer la qualité des soins ? Chaque indicateur se lit aussi par service et selon l'âge, le sexe et la langue | Indicateurs de suivi · par service |
| Recherche | Après 70 ans, des diabétiques reçoivent-ils encore un sulfamide hypoglycémiant ? | Explorer |

Les **indicateurs de suivi** sont rangés en deux axes, la glycémie pendant le séjour (hypoglycémie, hyperglycémie) et la prise en charge du diabète (dépistage, suivi) : pour chaque onglet, pourquoi le suivre, la fiche pratique, les indicateurs retenus avec leur définition, puis les chiffres de l'hôpital. Un clic sur un indicateur donne la liste des patients concernés : service, caractéristiques du patient (âge et sexe, comorbidités, traitement), critère non rempli en rose, service à contacter (coordonnées fictives, message prérempli avec une fiche pratique jointe, sans envoi réel) et suivi de chaque alerte (à traiter, traitée). Un clic sur un patient ouvre son dossier : ses caractéristiques au séjour choisi (âge, diabète, comorbidités, DFG, traitements), des flèches pour passer d'un séjour à l'autre, les diagnostics traduits et classés, puis le séjour sur une frise : une glycémie par heure, la réanimation en gris, l'insuline (rapide, lente, IV continue ou non typée), le resucrage, les antidiabétiques oraux, la nutrition, le poids et l'HbA1c. **Explorer** compte les séjours et les patients qui répondent à des critères (six groupes de couleur : patient, séjour, glycémie, HbA1c, traitement, complications et comorbidités), puis les liste avec leurs indicateurs de suivi ; un clic ouvre le dossier du patient. L'onglet **Entrepôt** montre sa construction en un schéma : 1 sources, 2 transformation et alignement, 3 couche diabète, 4 qualité, 5 interrogation (indicateurs de suivi, explorateur, et la preuve sur les codes sources contre les concepts standard), 6 le site ; un clic sur chaque partie l'ouvre en détail, jusqu'aux champs de chaque table : le domaine d'Athena qui choisit la table, la table OHDSI de la biologie analyse par analyse, chaque table de la couche diabète avec sa méthode et ses vérifications, chaque contrôle qualité avec un « ? » qui donne la valeur attendue et l'écart à 100 %.

## Lancer dans RStudio

1. Ouvrir `eds-mimic-omop.Rproj`.
2. Indiquer dans `chemins.R` où sont les données : MIMIC-IV demo 2.2 (PhysioNet, accès libre) et les vocabulaires Athena (athena.ohdsi.org, compte gratuit).
3. Lancer les scripts dans l'ordre (bouton *Source*) :

| Script | Ce qu'il fait | Ce qu'il produit |
| --- | --- | --- |
| `construire.R` | Construit l'entrepôt en exécutant les fichiers de `sql/` (une demi-minute) | `sorties/entrepot.duckdb`, fiche d'identité, 25 contrôles qualité |
| `requetes.R` | Exécute les requêtes Q1 à Q5 de `requetes/` | `sorties/resultats_requetes.md` |
| `exporter.R` | Extrait de l'entrepôt les données du site | `docs/donnees.json` et `docs/donnees.js` (le site, même sans serveur) |
| `figures.R` | Dessine les figures du rapport (ggplot2), à leur taille d'impression (15,9 cm de large) | `sorties/figure_1_architecture.png` (de MIMIC au site, en six étapes), `sorties/figure_2_insuline_glycemies.png` (insuline après 2,5 g/L, avec IC à 95 % ; distribution des glycémies), `sorties/figure_2_volumetrie.png` (volumétrie, pour la diapositive des sources) |

Les paquets manquants (`duckdb`, `openssl`, `jsonlite`, `ggplot2`, `patchwork`) s'installent au premier lancement. La clé de pseudonymisation (32 octets aléatoires) est lue dans la variable d'environnement `CLE_PSEUDO` ; à défaut, elle est créée au premier lancement dans `sorties/.cle`, hors du dépôt Git : gardez-la à part, avec un accès restreint. **Toute la logique est en SQL**, exécutée par DuckDB : R ne fait que l'orchestrer.

## Les étapes de l'ETL (dossier `sql/`)

| Fichier | Rôle |
| --- | --- |
| `00_ddl_omop_5_4.sql` | Tables OMOP CDM 5.4 officielles (OHDSI) |
| `01_brut.sql` | Zone d'alimentation : copie des 13 tables sources retenues, sans transformation, sauf l'origine ethnique, jamais copiée |
| `02_alignements.sql` | Nos alignements vérifiés dans Athena, et les correspondances OHDSI de la biologie et des unités |
| `10_personnes.sql` | PERSON : identifiants re-pseudonymisés par HMAC-SHA256 (pseudonyme de 16 caractères) ; origine ethnique non chargée (minimisation) |
| `11_sejours.sql` | VISIT_OCCURRENCE (hospitalisations et urgences sans hospitalisation), VISIT_DETAIL (réanimation, services), DEATH |
| `20_diagnostics.sql` | CIM-9 et CIM-10 vers SNOMED (« Maps to ») ; le domaine du concept standard choisit la table |
| `21_mesures.sql` | MEASUREMENT : biologie (LOINC), glycémies de réanimation sans les copies du laboratoire, poids, taille, IMC (valeurs impossibles, hors de 10 à 100 kg/m², écartées), pression artérielle |
| `22_medicaments.sql` | DRUG_EXPOSURE : prescriptions (NDC → RxNorm), administrations d'insuline, d'antidiabétiques et de resucrage |
| `23_nutrition.sql` | PROCEDURE_OCCURRENCE : nutrition entérale et parentérale |
| `24_diagnostics_autres_domaines.sql` | Diagnostics dont le concept standard est une procédure ou une mesure |
| `25_langue.sql` | OBSERVATION : langue de l'admission (seul indicateur objectif d'une barrière de langue) |
| `30_periodes.sql` | OBSERVATION_PERIOD |
| `40_vocabulaire.sql` | Sous-ensemble du vocabulaire, SOURCE_TO_CONCEPT_MAP, CDM_SOURCE |
| `50_theme.sql` | Couche thématique : glycémies, insulines, hyperglycémies, hypoglycémies et resucrage, par séjour |
| `51_theme_diabete.sql` | Diabète au long cours : type, HbA1c, complications, traitements, DFG (CKD-EPI 2021), RAC, LDL, pression artérielle |
| `90_qualite.sql` | 25 contrôles : conformité, complétude, plausibilité (cadre de Kahn) et alignements |

## Le dépôt

- `requetes/` : Q1 à Q3, chacune écrite sur les codes sources puis sur les concepts standard (partie 5 de l'onglet Entrepôt) ; Q4 et Q5, questions cliniques posées à la couche diabète pour le rapport.
- `alignements/` : nos alignements (une ligne par terme source, avec statut et justification ; les termes hors thème repris de l'ETL OHDSI, comme les voies d'administration, le bicarbonate et la cétonurie, gardent le même concept), la traduction française des 936 libellés de diagnostics (`traduction/diagnostics_fr.csv`, faite avec l'aide de Claude pour le dossier patient du site, à relire) et ceux de l'ETL OHDSI de MIMIC-IV (`ohdsi/`).
- `outils/` : le scan WhiteRabbit des 13 tables (`whiterabbit/ScanReport.xlsx`) et la spécification Rabbit-in-a-Hat (`rabbit-in-a-hat/ETL_eds_mimic_omop.pdf` : 21 correspondances de tables, 84 de champs).
- `docs/` : le site, publié tel quel par GitHub Pages ; il s'ouvre aussi sans connexion, en double-cliquant sur `docs/index.html`. `docs/fiches/` : les cinq fiches pratiques (hypoglycémie, hyperglycémie, dépistage, suivi du diabète, prise en charge du diabète de type 2 avec l'algorithme de l'époque), en HTML et en PDF.
- `sorties/` : créé par les scripts, jamais versionné. `alimentation.duckdb` garde les identifiants MIMIC : **ne pas diffuser**.

## Licences et références

- Données : MIMIC-IV Clinical Database Demo 2.2 (PhysioNet), licence ODbL ; base dérivée sous la même licence.
- Vocabulaires OMOP : Athena (OHDSI). Tables OMOP CDM 5.4 et correspondances MIMIC-IV : OHDSI, licence Apache 2.0.
- Site : Vega, Vega-Lite et Vega-Embed (licence BSD-3), copiés dans `docs/lib/`.
