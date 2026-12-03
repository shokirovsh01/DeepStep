import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashSet;
import java.util.Set;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class VerifyApk {
    public static void main(String[] args) throws IOException {
        Path stage = Path.of(args[0]);
        Set<String> expected = new HashSet<>();
        try (var paths = Files.walk(stage.resolve("assets"))) {
            paths.filter(Files::isRegularFile)
                .forEach(path -> expected.add(stage.relativize(path).toString().replace('\\', '/')));
        }
        // ZipInputStream reads the local headers used by Android to find packaged assets.
        try (var zip = new ZipInputStream(Files.newInputStream(Path.of(args[1])))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                String name = entry.getName();
                if (name.indexOf('\\') >= 0) throw new IOException("Invalid APK entry: " + name);
                expected.remove(name);
            }
        }
        if (!expected.isEmpty()) throw new IOException("Missing APK assets: " + expected);
        System.out.println("Verified Android asset paths in the APK local headers.");
    }
}
