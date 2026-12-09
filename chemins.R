for (p in c("duckdb", "openssl", "jsonlite", "ggplot2", "patchwork")) if (!requireNamespace(p, quietly = TRUE)) install.packages(p)
library(DBI)
if (exists("con") && dbIsValid(con)) dbDisconnect(con)
mimic <- path.expand(Sys.getenv("MIMIC", "~/Recherche/donnees/brutes/mimic-iv-demo-2.2/mimic-iv-clinical-database-demo-2.2"))
athena <- path.expand(Sys.getenv("ATHENA", "~/Recherche/donnees/brutes/athena-vocabulaires"))
sorties <- Sys.getenv("SORTIES", "sorties")

entrepot <- function(ecrire = FALSE) {
  con <- suppressMessages(dbConnect(duckdb::duckdb(), file.path(sorties, "entrepot.duckdb"), read_only = !ecrire))
  dbExecute(con, sprintf("ATTACH '%s' AS alim %s", file.path(sorties, "alimentation.duckdb"), if (ecrire) "" else "(READ_ONLY)"))
  con
}
