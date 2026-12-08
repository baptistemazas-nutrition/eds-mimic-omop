source("chemins.R")
con <- entrepot()
md <- "# Résultats des requêtes"
for (f in sort(Sys.glob("requetes/*.sql"), method = "radix")) {
  r <- dbGetQuery(con, sprintf("SELECT COLUMNS(*)::VARCHAR FROM (%s)", paste(readLines(f, encoding = "UTF-8"), collapse = "\n")))
  r[is.na(r)] <- ""
  id <- sub(".sql", "", basename(f), fixed = TRUE)
  cat("\n", id, "\n", sep = "")
  print(r)
  md <- c(md, sprintf("\n## %s\n", id), sprintf("| %s |", paste(names(r), collapse = " | ")), paste0("|", strrep(" --- |", ncol(r))),
          sprintf("| %s |", do.call(paste, c(r, sep = " | "))))
}
writeLines(md, file.path(sorties, "resultats_requetes.md"))
dbDisconnect(con)
