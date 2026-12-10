source("chemins.R")
debut <- Sys.time()
cat("Construction de l'entrepôt depuis", mimic, "\n")
dir.create(sorties, showWarnings = FALSE)
unlink(Sys.glob(file.path(sorties, "*.duckdb*")))
con <- entrepot(ecrire = TRUE)
dbExecute(con, "ATTACH ':memory:' AS voc")
cle <- Sys.getenv("CLE_PSEUDO")
if (!nzchar(cle)) {
  f <- file.path(sorties, ".cle")
  if (!file.exists(f)) writeLines(paste(openssl::rand_bytes(32), collapse = ""), f)
  cle <- readLines(f, warn = FALSE)
}
id <- dbGetQuery(con, sprintf("SELECT subject_id FROM '%s/hosp/patients.csv.gz'", mimic))$subject_id
duckdb::duckdb_register(con, "pseudonymes", data.frame(subject_id = id, pseudonyme = paste0("P", substr(openssl::sha256(as.character(id), key = cle), 1, 16))))
valeurs <- c(source = normalizePath(mimic, "/"), alignements = normalizePath("alignements", "/"), date = format(Sys.Date()))

executer <- function(f) {
  s <- paste(readLines(f, encoding = "UTF-8"), collapse = "\n")
  for (k in names(valeurs)) s <- gsub(sprintf("{%s}", k), valeurs[[k]], s, fixed = TRUE)
  cat(sprintf("  %-22s %5.1f s\n", sub(".sql", "", basename(f), fixed = TRUE), system.time(dbExecute(con, s))[[3]]))
}

etapes <- sort(Sys.glob("sql/*.sql"), method = "radix")
executer(etapes[1])
dir.create(file.path(athena, "parquet"), showWarnings = FALSE)
for (t in c("concept", "concept_relationship", "concept_ancestor", "vocabulary", "domain", "concept_class", "relationship")) {
  p <- file.path(athena, "parquet", paste0(t, ".parquet"))
  if (!file.exists(p)) {
    k <- dbGetQuery(con, sprintf("SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'omop' AND table_name = '%s' ORDER BY ordinal_position", t))
    dbExecute(con, sprintf("COPY (FROM read_csv('%s', delim = '\\t', quote = '', header = true, dateformat = '%%Y%%m%%d', columns = {%s})) TO '%s'",
                           file.path(athena, paste0(toupper(t), ".csv")), toString(sprintf("'%s': '%s'", k[[1]], k[[2]])), p))
  }
  dbExecute(con, sprintf("CREATE VIEW voc.%s AS FROM '%s'", t, p))
}
for (f in etapes[-1]) executer(f)

tables <- c("person", "observation_period", "visit_occurrence", "visit_detail", "death", "condition_occurrence", "observation", "measurement",
            "drug_exposure", "device_exposure", "procedure_occurrence", "concept", "concept_ancestor", "concept_relationship", "source_to_concept_map", "cdm_source")
dir.create(file.path(sorties, "parquet"), showWarnings = FALSE)
for (t in tables) dbExecute(con, sprintf("COPY omop.%s TO '%s/parquet/%s.parquet'", t, sorties, t))
dbExecute(con, sprintf("COPY qualite.controles TO '%s/qualite.csv'", sorties))
n <- dbGetQuery(con, paste(sprintf("SELECT '%s' AS t, count(*) AS n FROM omop.%s", tables, tables), collapse = " UNION ALL "))
q <- dbGetQuery(con, "SELECT COLUMNS(*)::VARCHAR FROM qualite.controles")
writeLines(c("# Fiche d'identité de l'entrepôt", "",
             sprintf("Construit le %s depuis `%s` ; OMOP CDM 5.4, DuckDB %s.", format(Sys.time(), "%d/%m/%Y à %H:%M"), basename(mimic), packageVersion("duckdb")), "",
             "## Tables OMOP", "", "| Table | Lignes |", "| --- | ---: |", sprintf("| %s | %s |", n$t, formatC(n$n, format = "d", big.mark = " ")), "",
             "## Contrôles qualité", "", "| Catégorie | Contrôle | Valeur | Attendu | Statut |", "| --- | --- | ---: | --- | --- |",
             paste("|", do.call(paste, c(q, sep = " | ")), "|")), file.path(sorties, "fiche_identite.md"))
dbDisconnect(con)

cat(sprintf("  %-22s %8d\n", n$t, as.integer(n$n)), sep = "")
alertes <- q[q$statut == "ALERTE", ]
cat(sprintf("Terminé en %.0f s ; %d alerte(s) qualité ; fiche : %s\n", difftime(Sys.time(), debut, units = "secs"), nrow(alertes), file.path(sorties, "fiche_identite.md")))
cat(sprintf("  ALERTE %s = %s (attendu %s)\n", alertes$controle, alertes$valeur, alertes$attendu), sep = "")
