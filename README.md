# Glycémie à l'hôpital : le site de notre entrepôt OMOP

**Site : https://baptistemazas-nutrition.github.io/eds-mimic-omop/**

Projet de l'UE Entrepôts de données de santé, M2 MODES, Université Paris Cité (2026-2027) :
Baptiste Mazas, Alan Szymczak, Ella Souici.

Un entrepôt de données de santé au modèle OMOP CDM 5.4, construit à partir de MIMIC-IV Clinical Database Demo 2.2,
pour mesurer la prise en charge de l'hyperglycémie à l'hôpital. Ce dépôt contient le site statique de l'entrepôt
(`index.html`, `style.css`, `app.js`) et les données qu'il affiche (`donnees.json`), extraites de l'entrepôt.

## Données et licences

- Données : MIMIC-IV Clinical Database Demo 2.2 (PhysioNet), licence Open Data Commons Open Database License v1.0.
  `donnees.json` en est une base dérivée, diffusée sous la même licence. Les données sont désidentifiées et leurs dates décalées.
- Vocabulaires : Athena (OHDSI).
- Bibliothèques : Vega, Vega-Lite et Vega-Embed (licence BSD-3-Clause), dans `lib/`.

Outil de démonstration pédagogique : il ne sert pas à soigner.
