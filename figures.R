source("chemins.R")
library(ggplot2)
library(patchwork)
con <- entrepot()
encre <- "#1F2A44"; gris <- "#5B6472"; clair <- "#9AA1AD"; orange <- "#D55E00"; bleu <- "#0072B2"
nombre <- function(n) formatC(n, format = "d", big.mark = " ")
pct <- function(x) paste(format(x, decimal.mark = ","), "%")
theme_set(theme_minimal(base_size = 9, base_family = "Arial") + theme(
  panel.grid = element_blank(), axis.line = element_line(colour = clair, linewidth = 0.3), axis.ticks = element_line(colour = clair, linewidth = 0.3),
  axis.text = element_text(colour = encre, size = 8), axis.title = element_text(colour = gris, size = 8), plot.title.position = "plot",
  plot.title = element_text(colour = encre, size = 9.5, lineheight = 1.1, margin = margin(b = 8)), plot.tag = element_text(face = "bold", size = 10)))

# Figure 1 : architecture de l'entrepôt, des sources au site ----
D <- jsonlite::fromJSON("docs/donnees.json")
V <- setNames(type.convert(as.data.frame(D$volumetrie), as.is = TRUE), c("module", "table", "lignes", "colonnes", "patients", "statut", "gardees", "cible"))
al <- table(D$alignes[, 9])
th <- setNames(as.numeric(D$theme[, 2]), D$theme[, 1])
k <- c(gardees = sum(V$statut != "écartée" & V$statut != "dictionnaire"), ecartees = sum(V$statut == "écartée"))
boite <- function(x0, y0, x1, y1, c, titre, texte, n = NULL, fond = "white") list(
  annotate("rect", xmin = x0, xmax = x1, ymin = -y1, ymax = -y0, fill = fond, colour = "#D6D9E1", linewidth = 0.3),
  annotate("rect", xmin = x0, xmax = x1, ymin = -y0 - 0.12, ymax = -y0, fill = c),
  if (!is.null(n)) annotate("point", x = x0 + 0.27, y = -y0 - 0.43, size = 4.2, colour = c),
  if (!is.null(n)) annotate("text", x = x0 + 0.27, y = -y0 - 0.43, label = n, size = 6.5 / .pt, colour = "white", fontface = "bold"),
  annotate("text", x = x0 + if (is.null(n)) 0.15 else 0.52, y = -y0 - 0.43, label = titre, hjust = 0, size = 8 / .pt, fontface = "bold", colour = encre),
  annotate("text", x = x0 + 0.15, y = -y0 - 0.7, label = texte, hjust = 0, vjust = 1, size = 7 / .pt, colour = "#4A5263", lineheight = 1))
fleche <- function(x0, y0, x1, y1, txt = NULL, dx = 0, dy = 0.12, ...) list(
  annotate("segment", x = x0, y = -y0, xend = x1, yend = -y1, colour = "#4A5263", linewidth = 0.4, arrow = arrow(length = unit(1.3, "mm"), type = "closed"), ...),
  if (!is.null(txt)) annotate("text", x = (x0 + x1) / 2 + dx, y = -(y0 + y1) / 2 + dy, label = txt, hjust = if (dx) 0 else 0.5, vjust = 0, size = 6.5 / .pt, colour = "#4A5263", lineheight = 1))
ex <- intersect(c("outputevents", "procedures_icd", "microbiologyevents"), V$table)
f1 <- ggplot() + coord_fixed(xlim = c(0, 15.9), ylim = c(-7.6, 0), expand = FALSE) + theme_void() +
  boite(0, 0.25, 2.6, 3.65, "#6C7BD9", "Sources", sprintf("MIMIC-IV demo 2.2\n%d tables\n%s M de lignes\n100 patients\n275 séjours\nscan WhiteRabbit :\n%d tables retenues", nrow(V), format(round(sum(V$lignes) / 1e6, 1), decimal.mark = ","), k[["gardees"]]), 1) +
  fleche(1.3, 3.67, 1.3, 4.33, linetype = "22") +
  boite(0, 4.35, 2.6, 7.45, "#8A93A1", "Écarté", sprintf("%d tables, dont :\n%s\norigine ethnique\n(RGPD, article 9)", k[["ecartees"]], paste(ex, collapse = "\n"))) +
  annotate("rect", xmin = 2.95, xmax = 13.1, ymin = -7.56, ymax = -0.04, fill = NA, colour = "#8A93A1", linewidth = 0.35, linetype = "22") +
  annotate("text", x = 3.1, y = -0.22, label = "DuckDB · construire.R lance 16 fichiers SQL, en moins d'une minute", hjust = 0, size = 6.5 / .pt, colour = "#4A5263", fontface = "italic") +
  annotate("rect", xmin = 3.15, xmax = 6.62, ymin = -5.75, ymax = -0.42, fill = "#F1F2F5") +
  annotate("text", x = 3.3, y = -0.62, label = "Zone d'alimentation", hjust = 0, size = 7 / .pt, fontface = "bold", colour = encre) +
  annotate("text", x = 3.3, y = -0.9, label = "identifiante, jamais diffusée", hjust = 0, size = 6.5 / .pt, colour = "#4A5263") +
  fleche(2.65, 1.85, 3.25, 1.85, "E", -0.2, 0.1) +
  boite(3.3, 1.2, 6.47, 2.5, "#9AA1AD", "brut", sprintf("%d tables copiées\ntelles quelles", k[["gardees"]])) +
  fleche(4.88, 2.52, 4.88, 2.93, "T", 0.12, -0.12) +
  boite(3.3, 2.95, 6.47, 5.6, "#009E73", "Transformation", sprintf("format OMOP CDM 5.4\nconcepts standard\n(CIM → SNOMED,\nNDC → RxNorm)\n%d termes locaux revus\npseudonymes HMAC", sum(al)), 2) +
  fleche(6.64, 3.2, 7.1, 3.2, "L", 0, 0.1) +
  annotate("rect", xmin = 7.12, xmax = 12.93, ymin = -5.75, ymax = -0.42, fill = NA, colour = "#D6D9E1", linewidth = 0.3) +
  annotate("text", x = 7.27, y = -0.62, label = "Zone de recherche", hjust = 0, size = 7 / .pt, fontface = "bold", colour = encre) +
  annotate("text", x = 7.27, y = -0.9, label = "pseudonymisée, celle qu'on interroge", hjust = 0, size = 6.5 / .pt, colour = "#4A5263") +
  boite(7.27, 1.2, 9.55, 3.4, "#0072B2", "OMOP CDM 5.4", sprintf("%d tables\n%s lignes\n%s concepts", nrow(D$omop), nombre(sum(as.numeric(D$omop[, 2]))), nombre(D$meta$concepts))) +
  fleche(9.58, 2.3, 9.9, 2.3) +
  boite(9.93, 1.2, 12.78, 3.4, "#E0567A", "Couche diabète", sprintf("9 tables\n%d ensembles\nde concepts\n%s glycémies\n%s administrations", nrow(D$ensembles), nombre(th[["glycémies"]]), nombre(th[["administrations"]])), 3) +
  fleche(11.35, 3.42, 11.35, 3.78) +
  boite(7.27, 3.8, 12.78, 5.6, "#0F1D3A", "Interrogation en SQL", "13 indicateurs de suivi, un explorateur\nrequêtes q1 et q2 : mêmes chiffres que le site\nq3 : quatre indicateurs sur les codes de MIMIC", 5) +
  boite(3.3, 5.95, 12.78, 7.42, "#14A3B8", sprintf("Qualité : %d contrôles à chaque construction", nrow(D$qualite)), "conformité, complétude, plausibilité (Kahn), y compris face à la source\npuis le Data Quality Dashboard d'OHDSI", 4) +
  fleche(13.12, 4.7, 13.42, 4.7) +
  boite(13.45, 1.2, 15.88, 6.4, "#B06A00", "Le site", "page web statique\nexporter.R → JSON\nGitHub Pages\neffectifs de 1 à 4\nmasqués\nindicateurs, patients,\nexplorateur", 6)
ggsave(file.path(sorties, "figure_1_architecture.png"), f1, width = 15.9, height = 7.6, units = "cm", dpi = 600, bg = "white")

# Figure 2 : les 13 indicateurs de suivi, en arbre ----
fam <- data.frame(
  x0 = c(0, 4.02, 8.06, 12.08), x1 = c(3.82, 7.84, 11.88, 15.9), axe = c(1, 1, 2, 2),
  nom = c("Hypoglycémie", "Hyperglycémie", "Dépistage", "Suivi du diabète"),
  couleur = c("#D55E00", "#E69F00", "#8E4B80", "#0072B2"), fonce = c("#A2470A", "#8A5A00", "#6E2F63", "#00578A"),
  question = c("Les hypoglycémies de niveau 2\nsont-elles prises en charge ?", "Les hyperglycémies majeures\nsont-elles traitées à temps ?",
               "Un diabète méconnu\nest-il repéré ?", "Les diabétiques ont-ils\nle suivi recommandé ?"))
ind <- data.frame(f = c(1, 1, 1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 4), lib = c(
  "Protocole de resucrage prévu", "Hypoglycémie de niveau 2\n(< 0,54 g/L)", "Resucrée dans l'heure", "Recontrôlée dans l'heure",
  "Glycémie ≥ 2,5 g/L\n(hyperglycémie majeure)", "Insuline rapide\ndans les 6 heures",
  "Glycémie du matin ≥ 1,26 g/L\nou HbA1c ≥ 6,5 %", "Sans traitement\nantidiabétique", "HbA1c dosée",
  "HbA1c récente\n(séjour ou 3 mois avant)", "HbA1c au-dessus de la cible\n(7 %, 8 % après 75 ans)", "Complication codée", "Statine si LDL ≥ 0,70 g/L"),
  parmi = c("séjours sous insuline", "séjours avec glycémie", "ces hypoglycémies", "ces hypoglycémies",
            "séjours avec glycémie", "ces séjours",
            "séjours sans diabète\ndocumenté", "ces séjours", "séjours non traités",
            "séjours\nde diabétiques", "diabétiques avec\nune HbA1c dans l'année", "patients diabétiques", "diabétiques\nau LDL ≥ 0,70 g/L"))
ind$k <- ave(ind$f, ind$f, FUN = seq_along)
n_l <- function(x) 1 + lengths(regmatches(x, gregexpr("\n", x)))
ind$lignes <- n_l(ind$lib)
ind$y <- 2.25 + ave(ind$lignes + n_l(ind$parmi) + 0.2, ind$f, FUN = function(h) cumsum(c(0, head(h, -1)))) * 0.27
bas <- max(ind$y + 0.75 + (ind$lignes + n_l(ind$parmi)) * 0.27) + 0.15
axes <- data.frame(x0 = c(0, 8.06), x1 = c(7.84, 15.9), titre = c("Axe 1 · La glycémie pendant le séjour", "Axe 2 · Les standards de prise en charge du diabète"),
                   sous = c("sécurité et qualité des soins, séjour par séjour", "repérer le diabète, puis le suivre selon les recommandations"))
f2 <- ggplot() + coord_fixed(xlim = c(0, 15.9), ylim = c(-bas, 0), expand = FALSE) + theme_void() +
  annotate("segment", x = c(7.95, 3.92, 3.92, 11.98, 11.98), xend = c(7.95, 3.92, 3.92, 11.98, 11.98), y = -c(0.5, 0.68, 1.48, 0.68, 1.48),
           yend = -c(0.68, 0.84, 1.62, 0.84, 1.62), colour = clair, linewidth = 0.35) +
  annotate("segment", x = 3.92, xend = 11.98, y = -0.68, yend = -0.68, colour = clair, linewidth = 0.35) +
  annotate("segment", x = c(1.91, 10), xend = c(5.93, 13.99), y = -1.62, yend = -1.62, colour = clair, linewidth = 0.35) +
  annotate("segment", x = c(1.91, 5.93, 10, 13.99), xend = c(1.91, 5.93, 10, 13.99), y = -1.62, yend = -1.74, colour = clair, linewidth = 0.35) +
  annotate("label", x = 7.95, y = -0.25, label = "13 indicateurs de suivi", size = 8.5 / .pt, fontface = "bold", colour = "white", fill = encre,
           linewidth = 0, label.r = unit(6, "pt"), label.padding = unit(3.2, "pt")) +
  annotate("rect", xmin = axes$x0, xmax = axes$x1, ymin = -1.48, ymax = -0.84, fill = "#F1F3F7", colour = NA) +
  annotate("text", x = (axes$x0 + axes$x1) / 2, y = -1.04, label = axes$titre, size = 8 / .pt, fontface = "bold", colour = encre) +
  annotate("text", x = (axes$x0 + axes$x1) / 2, y = -1.3, label = axes$sous, size = 7 / .pt, colour = gris) +
  annotate("rect", xmin = fam$x0, xmax = fam$x1, ymin = -bas, ymax = -1.74, fill = "white", colour = "#D6D9E1", linewidth = 0.3) +
  annotate("rect", xmin = fam$x0, xmax = fam$x1, ymin = -1.86, ymax = -1.74, fill = fam$couleur) +
  annotate("text", x = fam$x0 + 0.14, y = -2.04, label = fam$nom, hjust = 0, vjust = 1, size = 8 / .pt, fontface = "bold", colour = fam$fonce) +
  annotate("text", x = fam$x0 + 0.14, y = -2.34, label = fam$question, hjust = 0, vjust = 1, size = 7 / .pt, fontface = "italic", colour = gris, lineheight = 0.95) +
  annotate("point", x = fam$x0[ind$f] + 0.27, y = -ind$y - 0.86, size = 3.1, colour = fam$couleur[ind$f]) +
  annotate("text", x = fam$x0[ind$f] + 0.27, y = -ind$y - 0.86, label = ind$k, size = 6.5 / .pt, fontface = "bold", colour = "white") +
  annotate("text", x = fam$x0[ind$f] + 0.5, y = -ind$y - 0.75, label = ind$lib, hjust = 0, vjust = 1, size = 7 / .pt, colour = encre, lineheight = 0.95) +
  annotate("text", x = fam$x0[ind$f] + 0.5, y = -ind$y - 0.75 - ind$lignes * 0.27, label = paste(ifelse(startsWith(ind$parmi, "ces"), "parmi", "parmi les"), ind$parmi), hjust = 0, vjust = 1,
           size = 6.5 / .pt, colour = "#6B7280", fontface = "italic", lineheight = 0.95)
ggsave(file.path(sorties, "figure_2_indicateurs.png"), f2, width = 15.9, height = bas, units = "cm", dpi = 600, bg = "white")

# Figure 3 : résultats des 13 indicateurs ----
J <- jsonlite::fromJSON("docs/donnees.json", simplifyVector = FALSE)
S <- lapply(J$sejours, function(r) setNames(r, unlist(J$colonnes)))
v <- function(k) vapply(S, function(s) if (is.null(s[[k]])) NA else as.numeric(s[[k]][1]), 0)
w <- function(k) vapply(S, function(s) isTRUE(as.logical(s[[k]][1])) || (is.numeric(s[[k]][1]) && isTRUE(s[[k]][1] > 0)), TRUE)
pat <- vapply(S, function(s) as.character(s$patient), ""); terr <- vapply(S, function(s) s$terrain, ""); rang <- v("rang")
dia <- terr != "pas de diabète connu"; gly <- w("glycemies"); ins <- w("insuline"); dep <- gly & terr != "diabète documenté"
crit <- dep & (v("matin126") >= 1 | w("hba1c65")); nt <- crit & !ins & !w("ado")
comp <- lapply(S, function(s) unlist(s$complications)); cls <- lapply(S, function(s) unlist(s$classes))
kc <- tapply(seq_along(S), pat, function(i) unique(unlist(comp[i[dia[i]]])))
dern <- dia & rang == ave(rang, pat, FUN = max)
a1c <- v("a1c"); age <- v("age"); ldl <- v("ldl")
micro <- vapply(seq_along(S), function(i) any(c("oeil", "rein", "neuro", "autre") %in% kc[[pat[i]]]) || w("mrc")[i], TRUE)
macro <- vapply(seq_along(S), function(i) "vasculaire" %in% kc[[pat[i]]] || w("cv")[i] || w("ic")[i], TRUE)
sta <- vapply(cls, function(x) "statine" %in% x, TRUE)
res <- data.frame(f = c(1, 1, 1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 4), lib = c(
  "Protocole de resucrage prévu", "Hypoglycémie de niveau 2", "Resucrée dans l'heure", "Recontrôlée dans l'heure",
  "Hyperglycémie majeure", "Insuline rapide dans les 6 h",
  "Critère de diabète", "Sans traitement", "HbA1c dosée",
  "HbA1c récente", "HbA1c au-dessus de la cible", "Complication codée", "Statine si LDL ≥ 0,70 g/L"),
  a = c(sum(ins & w("protocole")), sum(w("severes")), sum(v("severes_resucrees")), sum(v("severes_controlees")),
        sum(w("sup250")), sum(w("sup250") & w("insuline_6h")), sum(crit), sum(nt), sum(nt & w("hba1c")),
        sum(dia & w("hba1c")), sum(dern & !is.na(a1c) & a1c > ifelse(age >= 75, 8, 7)), sum(dern & (micro | macro)), sum(dern & !is.na(ldl) & ldl >= 70 & sta)),
  b = c(sum(ins), sum(gly), sum(v("severes")), sum(v("severes")), sum(gly), sum(w("sup250")), sum(dep), sum(crit), sum(nt),
        sum(dia), sum(dern & !is.na(a1c)), sum(dern), sum(dern & !is.na(ldl) & ldl >= 70)),
  unite = c("séjours", "séjours", "hypoglycémies", "hypoglycémies", "séjours", "séjours", "séjours", "séjours", "séjours",
            "séjours", "patients", "patients", "patients"))
res$k <- ave(res$f, res$f, FUN = seq_along)
res$p <- 100 * res$a / res$b
res$y <- 2.42 + (res$k - 1) * 0.66
bas3 <- max(res$y) + 0.66 + 0.12
f3 <- ggplot() + coord_fixed(xlim = c(0, 15.9), ylim = c(-bas3, 0), expand = FALSE) + theme_void() +
  annotate("segment", x = c(7.95, 3.92, 3.92, 11.98, 11.98), xend = c(7.95, 3.92, 3.92, 11.98, 11.98), y = -c(0.5, 0.68, 1.48, 0.68, 1.48),
           yend = -c(0.68, 0.84, 1.62, 0.84, 1.62), colour = clair, linewidth = 0.35) +
  annotate("segment", x = 3.92, xend = 11.98, y = -0.68, yend = -0.68, colour = clair, linewidth = 0.35) +
  annotate("segment", x = c(1.91, 10), xend = c(5.93, 13.99), y = -1.62, yend = -1.62, colour = clair, linewidth = 0.35) +
  annotate("segment", x = c(1.91, 5.93, 10, 13.99), xend = c(1.91, 5.93, 10, 13.99), y = -1.62, yend = -1.74, colour = clair, linewidth = 0.35) +
  annotate("label", x = 7.95, y = -0.25, label = "Résultats des 13 indicateurs", size = 8.5 / .pt, fontface = "bold", colour = "white", fill = encre,
           linewidth = 0, label.r = unit(6, "pt"), label.padding = unit(3.2, "pt")) +
  annotate("rect", xmin = axes$x0, xmax = axes$x1, ymin = -1.48, ymax = -0.84, fill = "#F1F3F7", colour = NA) +
  annotate("text", x = (axes$x0 + axes$x1) / 2, y = -1.04, label = axes$titre, size = 8 / .pt, fontface = "bold", colour = encre) +
  annotate("text", x = (axes$x0 + axes$x1) / 2, y = -1.3, label = axes$sous, size = 7 / .pt, colour = gris) +
  annotate("rect", xmin = fam$x0, xmax = fam$x1, ymin = -bas3, ymax = -1.74, fill = "white", colour = "#D6D9E1", linewidth = 0.3) +
  annotate("rect", xmin = fam$x0, xmax = fam$x1, ymin = -1.86, ymax = -1.74, fill = fam$couleur) +
  annotate("text", x = fam$x0 + 0.14, y = -2.04, label = fam$nom, hjust = 0, vjust = 1, size = 8 / .pt, fontface = "bold", colour = fam$fonce) +
  annotate("point", x = fam$x0[res$f] + 0.27, y = -res$y - 0.2, size = 3.1, colour = fam$couleur[res$f]) +
  annotate("text", x = fam$x0[res$f] + 0.27, y = -res$y - 0.2, label = res$k, size = 6.5 / .pt, fontface = "bold", colour = "white") +
  annotate("text", x = fam$x0[res$f] + 0.5, y = -res$y - 0.09, label = res$lib, hjust = 0, vjust = 1, size = 7 / .pt, colour = encre) +
  annotate("rect", xmin = fam$x0[res$f] + 0.5, xmax = fam$x0[res$f] + 1.6, ymin = -res$y - 0.5, ymax = -res$y - 0.4, fill = "#E9ECF1") +
  annotate("rect", xmin = fam$x0[res$f] + 0.5, xmax = fam$x0[res$f] + 0.5 + 1.1 * res$p / 100, ymin = -res$y - 0.5, ymax = -res$y - 0.4, fill = fam$couleur[res$f]) +
  annotate("text", x = fam$x0[res$f] + 1.7, y = -res$y - 0.45, label = paste0(round(res$p), " %"), hjust = 0, vjust = 0.5, size = 7.5 / .pt,
           fontface = "bold", colour = fam$fonce[res$f]) +
  annotate("text", x = fam$x0[res$f] + 2.55, y = -res$y - 0.45, label = paste(res$a, "sur", res$b), hjust = 0, vjust = 0.5, size = 6.5 / .pt, colour = "#6B7280")
ggsave(file.path(sorties, "figure_3_resultats.png"), f3, width = 15.9, height = bas3, units = "cm", dpi = 600, bg = "white")

# Insuline après une hyperglycémie majeure, et distribution des glycémies (diapositives) ----
q4 <- dbGetQuery(con, paste(readLines("requetes/q4_hyperglycemie_terrain.sql", encoding = "UTF-8"), collapse = "\n"))
a <- data.frame(nom = c("Diabète documenté", "Diabète non connu", "Avec réanimation", "Sans réanimation"),
                groupe = c("diabète documenté", "pas de diabète connu", "séjour avec réanimation", "séjour sans réanimation"),
                y = c(1, 2, 3.6, 4.6), couleur = c("#4A5263", orange, encre, bleu))
a <- merge(a, q4[c("groupe", "au_moins_une_sup250", "insuline_6h_si_sup250")])
ic <- t(mapply(function(k, n) 100 * prop.test(k, n, correct = FALSE)$conf.int, a$insuline_6h_si_sup250, a$au_moins_une_sup250))
a <- cbind(a, p = 100 * a$insuline_6h_si_sup250 / a$au_moins_une_sup250, bas = ic[, 1], haut = ic[, 2])
tout <- with(q4[grepl("diabète|HbA1c", q4$groupe), ], 100 * sum(insuline_6h_si_sup250) / sum(au_moins_une_sup250))
fa <- ggplot(a, aes(y = y)) +
  geom_vline(xintercept = tout, colour = clair, linewidth = 0.3, linetype = "22") +
  annotate("text", x = tout + 1.5, y = 0.35, label = sprintf("ensemble : %.0f %%", tout), hjust = 0, size = 7 / .pt, colour = gris) +
  geom_segment(aes(x = bas, xend = haut, colour = couleur), linewidth = 0.7) +
  geom_point(aes(x = p, colour = couleur), size = 2.2) +
  geom_text(aes(x = 104, label = sprintf("%.0f %%  %d/%d", p, insuline_6h_si_sup250, au_moins_une_sup250), colour = couleur), hjust = 0, size = 7 / .pt) +
  annotate("text", x = -2, y = c(0.35, 2.95), label = c("Terrain", "Passage en réanimation"), hjust = 1, size = 7 / .pt, colour = gris, fontface = "italic") +
  scale_colour_identity() +
  scale_x_continuous(breaks = seq(0, 100, 25), labels = function(x) paste(x, "%"), expand = c(0, 0)) +
  scale_y_reverse(breaks = a$y, labels = a$nom, expand = expansion(add = c(0.6, 0.4))) +
  coord_cartesian(xlim = c(0, 100), clip = "off") +
  labs(x = "Séjours avec insuline rapide dans les 6 h (IC à 95 %)", y = NULL, title = "Moins d'insuline quand le diabète\nn'est pas connu") +
  theme(axis.line.y = element_blank(), axis.ticks.y = element_blank(), plot.margin = margin(4, 52, 4, 4))
d <- dbGetQuery(con, "SELECT least(floor(v / 10) * 10, 400) / 100 AS x, CASE WHEN reanimation THEN 'En réanimation' ELSE 'Hors réanimation' END AS lieu, count(*) AS n
                      FROM theme.glycemie GROUP BY ALL ORDER BY ALL")
d$p <- 100 * d$n / ave(d$n, d$lieu, FUN = sum)
marches <- rbind(d, transform(d[!duplicated(d$lieu, fromLast = TRUE), ], x = x + 0.1))
haut <- max(d$p) * 1.18
total <- tapply(d$n, d$lieu, sum)
sup <- 100 * tapply(d$n * (d$x >= 2.5), d$lieu, sum) / total
fb <- ggplot(d, aes(x, p, colour = lieu)) +
  annotate("rect", xmin = 1.4, xmax = 1.8, ymin = 0, ymax = haut, fill = "#009E73", alpha = 0.12) +
  annotate("text", x = 1.6, y = haut, label = "cible", vjust = 1.3, size = 7 / .pt, colour = "#00684C") +
  geom_vline(xintercept = c(0.7, 2.5), colour = gris, linewidth = 0.3, linetype = "33") +
  annotate("text", x = c(0.7, 2.5) + 0.05, y = haut, label = c("0,70", "2,50"), hjust = 0, vjust = 1.3, size = 7 / .pt, colour = gris) +
  geom_step(data = marches, linewidth = 0.6) +
  annotate("text", x = 2.62, y = haut * c(0.74, 0.62), label = names(total), hjust = 0, size = 7 / .pt, colour = c(encre, bleu), fontface = "bold") +
  scale_colour_manual(values = c(encre, bleu), guide = "none") +
  scale_x_continuous(limits = c(0, 4.1), breaks = 0:4, labels = c("0", "1", "2", "3", "≥ 4"), expand = c(0, 0)) +
  scale_y_continuous(limits = c(0, haut), labels = function(x) paste(x, "%"), expand = c(0, 0)) +
  coord_cartesian(clip = "off") + theme(plot.margin = margin(4, 30, 4, 4)) +
  labs(x = "Glycémie (g/L)", y = "Glycémies (% du groupe)",
       title = sprintf("%.0f %% des glycémies de réanimation\natteignent 2,5 g/L, %.0f %% ailleurs", sup[1], sup[2]))
ggsave(file.path(sorties, "figure_insuline_glycemies.png"), fa + fb + plot_layout(widths = c(1, 1)) + plot_annotation(tag_levels = "a"),
       width = 15.9, height = 6.4, units = "cm", dpi = 600, bg = "white")

# Volumétrie des tables sources et minimisation (diapositive des sources) ----
V <- setNames(type.convert(as.data.frame(D$volumetrie), as.is = TRUE), c("module", "table", "lignes", "colonnes", "patients", "statut", "gardees", "cible"))
V <- V[order(V$lignes), ]
V$y <- seq_len(nrow(V))
V$partiel <- !V$statut %in% c("tout", "dictionnaire", "écartée")
V$fond <- ifelse(V$partiel, "Gardée en partie : lignes écartées", c(tout = "Gardée entière", dictionnaire = "Dictionnaire", "écartée" = "Écartée")[V$statut])
couleurs <- c("Gardée entière" = encre, "Gardée en partie : lignes gardées" = bleu, "Gardée en partie : lignes écartées" = "#B3D4EA",
              "Dictionnaire" = "#56B4E9", "Écartée" = "#CFCBC2")
fv <- ggplot(V) +
  geom_rect(aes(xmin = 1, xmax = lignes, ymin = y - 0.36, ymax = y + 0.36, fill = fond)) +
  geom_rect(data = V[V$partiel, ], aes(xmin = 1, xmax = gardees, ymin = y - 0.36, ymax = y + 0.36, fill = "Gardée en partie : lignes gardées")) +
  geom_text(aes(x = lignes * 1.25, y = y, label = ifelse(partiel, paste(nombre(lignes), "→", nombre(gardees)), nombre(lignes))),
            hjust = 0, size = 7 / .pt, colour = gris) +
  scale_fill_manual(values = couleurs, breaks = names(couleurs), name = NULL) +
  scale_x_log10(labels = function(x) nombre(x)) +
  scale_y_continuous(breaks = V$y, labels = V$table, expand = c(0, 0.5)) +
  coord_cartesian(xlim = c(40, 3e7)) +
  labs(x = "Lignes (échelle logarithmique)", y = NULL,
       title = sprintf("MIMIC-IV demo 2.2 : %d tables, %s million de lignes", nrow(V), format(round(sum(V$lignes) / 1e6, 1), decimal.mark = ","))) +
  theme(axis.text.y = element_text(family = "mono", size = 7), axis.line.y = element_blank(), axis.ticks.y = element_blank(),
        legend.position = "inside", legend.position.inside = c(1, 0), legend.justification = c(1, 0), legend.key.size = unit(8, "pt"),
        legend.text = element_text(size = 7.5, colour = encre))

garde <- V[V$statut != "écartée", ]
theme_n <- setNames(as.numeric(D$theme[, 2]), D$theme[, 1])
etapes <- data.frame(
  titre = c("MIMIC-IV demo 2.2", "Périmètre retenu", "Lignes utiles au thème", "Entrepôt OMOP CDM 5.4", "Couche thématique"),
  detail = c(sprintf("%d tables · %s lignes", nrow(V), nombre(sum(V$lignes))),
             sprintf("%d tables + 1 dictionnaire · %s lignes", nrow(garde) - 1, nombre(sum(garde$lignes))),
             sprintf("%s lignes", nombre(sum(garde$gardees))),
             sprintf("%d tables cliniques · %s lignes", nrow(D$omop), nombre(sum(as.numeric(D$omop[, 2])))),
             sprintf("%s séjours · %s glycémies · %s administrations", theme_n[1], nombre(theme_n[2]), nombre(theme_n[3]))),
  n = c(sum(V$lignes), sum(garde$lignes), sum(garde$gardees), sum(as.numeric(D$omop[, 2])), 0),
  couleur = c(encre, "#33456B", bleu, "#009E73", orange), i = 0:4)
etapes$largeur <- pmax(0.04, sqrt(etapes$n / etapes$n[1]))
fm <- ggplot(etapes) +
  geom_rect(aes(xmin = (1 - largeur) / 2, xmax = (1 + largeur) / 2, ymin = -i - 0.3, ymax = -i - 0.06, fill = couleur)) +
  geom_text(aes(x = 0.5, y = -i + 0.36, label = titre), size = 9.5 / .pt, fontface = "bold", colour = encre) +
  geom_text(aes(x = 0.5, y = -i + 0.11, label = detail), size = 8 / .pt, colour = gris) +
  scale_fill_identity() +
  coord_cartesian(xlim = c(-0.02, 1.02), ylim = c(-4.45, 0.6), expand = FALSE) +
  labs(title = "Minimisation : seules les données du thème entrent") +
  theme_void(base_size = 9, base_family = "Arial") + theme(plot.title = element_text(colour = encre, size = 9.5, margin = margin(b = 8)))
ggsave(file.path(sorties, "figure_2_volumetrie.png"), fv + fm + plot_layout(widths = c(1.25, 1)), width = 10, height = 5.63, dpi = 300, bg = "white")
dbDisconnect(con)
cat("Figures :", file.path(sorties, c("figure_1_architecture.png", "figure_2_indicateurs.png", "figure_3_resultats.png", "figure_insuline_glycemies.png", "figure_2_volumetrie.png")), "\n")
