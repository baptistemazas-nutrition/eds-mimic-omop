import java.nio.file.*;
import java.util.*;
import org.ohdsi.rabbitInAHat.ETLWordDocumentGenerator;
import org.ohdsi.rabbitInAHat.dataModel.*;

public class Construire {
    static Table table(Database db, String nom) {
        for (Table t : db.getTables()) if (t.getName().equalsIgnoreCase(nom)) return t;
        throw new RuntimeException("Table absente : " + nom);
    }
    static Field champ(Table t, String nom) {
        for (Field f : t.getFields()) if (f.getName().equalsIgnoreCase(nom)) return f;
        throw new RuntimeException("Champ absent : " + t.getName() + "." + nom);
    }
    public static void main(String[] a) throws Exception {
        Database source = Database.generateModelFromScanReport(a[0]);
        Database cdm = Database.generateCDMModel(Database.CDMVersion.CDMV54);
        ETL etl = new ETL(source, cdm);
        int n = 0;
        for (String ligne : Files.readAllLines(Paths.get(a[1]))) {
            String[] c = ligne.split("\t", -1);
            Table s = table(source, c[0]), t = table(cdm, c[1]);
            if (etl.getTableToTableMapping().getSourceToTargetMap(s, t) == null) etl.getTableToTableMapping().addSourceToTargetMap(s, t);
            if (c[2].isEmpty()) { etl.getTableToTableMapping().getSourceToTargetMap(s, t).setLogic(c[4]); continue; }
            Mapping<Field> m = etl.getFieldToFieldMapping(s, t);
            Field fs = champ(s, c[2]), ft = champ(t, c[3]);
            m.addSourceToTargetMap(fs, ft);
            m.getSourceToTargetMap(fs, ft).setLogic(c[4]);
            n++;
        }
        etl.save(a[2], ETL.FileFormat.GzipJson);
        org.ohdsi.rabbitInAHat.ObjectExchange.etl = etl;
        ETLWordDocumentGenerator.generate(etl, a[3]);
        System.out.println(n + " correspondances de champs");
    }
}
