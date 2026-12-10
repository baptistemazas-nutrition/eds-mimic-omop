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

# Figure 1 : de MIMIC au site, en six étapes ----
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
f1 <- ggplot() + coord_fixed(xlim = c(0, 15.9), ylim = c(-7.6, 0), expand = FALSE) + theme_void() +
  boite(0, 0.3, 2.55, 3.3, "#6C7BD9", "Sources", sprintf("MIMIC-IV demo 2.2\n%d tables\n%s M de lignes\n100 patients\n275 séjours\n%d tables retenues\nscan WhiteRabbit", nrow(V), format(round(sum(V$lignes) / 1e6, 1), decimal.mark = ","), k[["gardees"]]), 1) +
  fleche(1.27, 3.32, 1.27, 3.78, linetype = "22") +
  boite(0, 3.8, 2.55, 6.1, "#8A93A1", "Écarté", sprintf("%d tables\norigine ethnique\n(RGPD, article 9)\nlignes hors thème", k[["ecartees"]])) +
  annotate("rect", xmin = 2.95, xmax = 13, ymin = -7.56, ymax = -0.04, fill = NA, colour = "#8A93A1", linewidth = 0.35, linetype = "22") +
  annotate("text", x = 3.1, y = -0.2, label = "DuckDB · 16 fichiers SQL lancés par construire.R, en moins d'une minute", hjust = 0, size = 6.5 / .pt, colour = "#4A5263", fontface = "italic") +
  annotate("rect", xmin = 3.15, xmax = 12.8, ymin = -2.3, ymax = -0.4, fill = "#F1F2F5") +
  annotate("text", x = 3.3, y = -0.6, label = "Zone d'alimentation · identifiante, jamais diffusée", hjust = 0, size = 7 / .pt, fontface = "bold", colour = encre) +
  fleche(2.6, 1.47, 3.3, 1.47, "E", -0.27) +
  boite(3.35, 0.82, 7.1, 2.12, "#9AA1AD", "brut", sprintf("%d tables copiées\ntelles quelles", k[["gardees"]])) +
  fleche(7.15, 1.47, 8.8, 1.47, "T : transformer") +
  boite(8.85, 0.82, 12.6, 2.12, "#009E73", "etl", "concepts standard, format\nOMOP, pseudonymes HMAC") +
  fleche(8, 2.32, 8, 2.83, "L : seules les données\npseudonymisées entrent", 0.15, -0.2) +
  annotate("rect", xmin = 3.15, xmax = 12.8, ymin = -7.5, ymax = -2.86, fill = NA, colour = "#D6D9E1", linewidth = 0.3) +
  annotate("text", x = 3.3, y = -3.06, label = "Zone de recherche · pseudonymisée, celle qu'on interroge", hjust = 0, size = 7 / .pt, fontface = "bold", colour = encre) +
  boite(3.35, 3.35, 7.95, 6.3, "#009E73", "Transformation et alignement", sprintf("OMOP CDM 5.4, %d tables\n%s lignes\nAthena : CIM → SNOMED,\nNDC → RxNorm\n%d termes locaux revus :\n%d alignés, %d sans concept,\n%d services regroupés", nrow(D$omop), nombre(sum(as.numeric(D$omop[, 2]))), sum(al), sum(al[c("valide", "repris_ohdsi", "ambigu")], na.rm = TRUE), sum(al[c("ecarte", "non_aligne")], na.rm = TRUE), al[["regroupement_local"]]), 2) +
  fleche(8, 4.8, 8.36, 4.8) +
  boite(8.4, 3.35, 12.6, 6.3, "#E0567A", "Couche diabète", sprintf("9 tables calculées en SQL\nsur les concepts standard\n%d ensembles de concepts\n%s séjours\n%s glycémies\n%s administrations", nrow(D$ensembles), nombre(th[["séjours"]]), nombre(th[["glycémies"]]), nombre(th[["administrations"]])), 3) +
  boite(3.35, 6.45, 12.6, 7.43, "#14A3B8", sprintf("Qualité : %d contrôles à chaque construction", nrow(D$qualite)), "conformité, complétude, plausibilité (Kahn) ; alignements vérifiés dans Athena", 4) +
  fleche(13.05, 2.9, 13.35, 2.9) +
  boite(13.4, 1.35, 15.88, 4.05, "#0F1D3A", "Interrogation", "13 indicateurs\nde suivi\nun explorateur\ncodes sources ou\nconcepts standard", 5) +
  fleche(14.64, 4.08, 14.64, 4.57, "export", 0.12, -0.18) +
  boite(13.4, 4.6, 15.88, 7.43, "#B06A00", "Le site", "page web statique\nexporter.R → JSON\nGitHub Pages\neffectifs de 1 à 4\nmasqués", 6)
ggsave(file.path(sorties, "figure_1_architecture.png"), f1, width = 15.9, height = 7.6, units = "cm", dpi = 600, bg = "white")

# Figure 2 : insuline après une hyperglycémie majeure, et distribution des glycémies ----
q4 <- dbGetQuery(con, paste(readLines("requetes/q6_hyperglycemie_terrain.sql", encoding = "UTF-8"), collapse = "\n"))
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
ggsave(file.path(sorties, "figure_2_insuline_glycemies.png"), fa + fb + plot_layout(widths = c(1, 1)) + plot_annotation(tag_levels = "a"),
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
cat("Figures :", file.path(sorties, c("figure_1_architecture.png", "figure_2_insuline_glycemies.png", "figure_2_volumetrie.png")), "\n")
