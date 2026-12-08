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

# Figure 1 : insuline après une hyperglycémie majeure, et distribution des glycémies ----
q4 <- dbGetQuery(con, paste(readLines("requetes/q4_hyperglycemie.sql", encoding = "UTF-8"), collapse = "\n"))
a <- data.frame(nom = c("Diabète documenté", "HbA1c ≥ 6,5 % sans code", "Diabète non connu", "Avec réanimation", "Sans réanimation"),
                groupe = c("diabète documenté", "HbA1c ≥ 6,5 % sans code", "pas de diabète connu", "séjour avec réanimation", "séjour sans réanimation"),
                y = c(1, 2, 3, 4.6, 5.6), couleur = c(clair, clair, orange, encre, bleu))
a <- merge(a, q4[c("groupe", "au_moins_une_sup250", "insuline_6h_si_sup250")])
a$p <- with(a, ifelse(au_moins_une_sup250 > 0, 100 * insuline_6h_si_sup250 / au_moins_une_sup250, NA))
a$texte <- with(a, ifelse(is.na(p), "aucun séjour ≥ 2,5 g/L", sprintf("%.0f %% (%d sur %d)", p, insuline_6h_si_sup250, au_moins_une_sup250)))
fa <- ggplot(a, aes(y = y)) +
  geom_col(aes(x = p, fill = couleur), orientation = "y", width = 0.62, na.rm = TRUE) +
  geom_text(aes(x = ifelse(is.na(p), 0, p) + 3, label = texte), hjust = 0, size = 8 / .pt, colour = ifelse(is.na(a$p), gris, encre)) +
  annotate("text", x = -3, y = c(0.15, 3.75), label = c("Terrain", "Passage en réanimation"), hjust = 1, size = 8 / .pt, colour = gris, fontface = "italic") +
  scale_fill_identity() +
  scale_x_continuous(breaks = c(0, 50, 100), labels = pct, expand = c(0, 0), guide = guide_axis(cap = "both")) +
  scale_y_reverse(breaks = a$y, labels = a$nom, expand = expansion(add = c(0.4, 0.6))) +
  coord_cartesian(xlim = c(0, 150), clip = "off") +
  labs(x = sprintf("Insuline dans les 6 h (n = %d séjours ≥ 2,5 g/L)", q4$au_moins_une_sup250[1]), y = NULL,
       title = sprintf("Insuline en 6 h après 2,5 g/L : %.0f %%\nsi diabète documenté, %.0f %% sinon", a$p[a$groupe == "diabète documenté"], a$p[a$groupe == "pas de diabète connu"])) +
  theme(axis.line.y = element_blank(), axis.ticks.y = element_blank())

d <- dbGetQuery(con, "SELECT least(floor(v / 10) * 10, 400) / 100 AS x, CASE WHEN reanimation THEN 'En réanimation' ELSE 'Hors réanimation' END AS lieu, count(*) AS n
                      FROM theme.glycemie GROUP BY ALL ORDER BY ALL")
d$p <- 100 * d$n / ave(d$n, d$lieu, FUN = sum)
marches <- rbind(d, transform(d[!duplicated(d$lieu, fromLast = TRUE), ], x = x + 0.1))
haut <- max(d$p) * 1.15
total <- tapply(d$n, d$lieu, sum)
sup2 <- 100 * tapply(d$n * (d$x >= 2), d$lieu, sum) / total
fb <- ggplot(d, aes(x, p, colour = lieu)) +
  geom_rect(aes(xmin = x, xmax = x + 0.1, ymin = 0, ymax = p, fill = lieu), colour = NA, alpha = 0.15) +
  geom_step(data = marches, linewidth = 0.5) +
  geom_vline(xintercept = c(0.7, 2, 2.5), colour = gris, linewidth = 0.3, linetype = "33") +
  annotate("text", x = c(0.7, 2, 2.5) + 0.04, y = haut, label = c("0,70", "2,00", "2,50"), hjust = 0, vjust = 1, size = 7 / .pt, colour = gris) +
  annotate("text", x = 4.08, y = haut * c(0.48, 0.73), hjust = 1, size = 7.5 / .pt, colour = c(encre, bleu), lineheight = 1,
           label = sprintf("%s\n(n = %s)", names(total), nombre(total))) +
  scale_colour_manual(values = c(encre, bleu), guide = "none") +
  scale_fill_manual(values = c(encre, bleu), guide = "none") +
  scale_x_continuous(limits = c(0, 4.1), breaks = c(0, 0.7, 2, 2.5, 4), labels = c("0", "0,7", "2", "2,5", "≥ 4"), expand = c(0, 0)) +
  scale_y_continuous(limits = c(0, haut), expand = c(0, 0)) +
  labs(x = "Glycémie (g/L)", y = "% des glycémies du groupe",
       title = sprintf("%.0f %% des glycémies de réanimation\natteignent 2 g/L, %.0f %% ailleurs", sup2[1], sup2[2]))
ggsave(file.path(sorties, "figure_1.png"), fa + fb + plot_layout(widths = c(1.05, 1)) + plot_annotation(tag_levels = "a"),
       width = 6.7, height = 2.9, dpi = 300, bg = "white")

# Figure 2 : volumétrie des tables sources et minimisation ----
D <- jsonlite::fromJSON("docs/donnees.json")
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
             sprintf("10 tables cliniques · %s lignes", nombre(sum(as.numeric(D$omop[, 2])))),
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
cat("Figures :", file.path(sorties, c("figure_1.png", "figure_2_volumetrie.png")), "\n")
