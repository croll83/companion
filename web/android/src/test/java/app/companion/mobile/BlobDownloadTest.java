package app.companion.mobile;

import org.junit.Test;
import static org.junit.Assert.*;

public class BlobDownloadTest {
    // Preserve the viewer's filename including accents, spaces and an empty file.
    @Test public void keepsFilename() {
        assertEquals("Città 1.png", BlobDownload.filename("Città 1.png\nAQID"));
        assertEquals("note.txt", BlobDownload.filename("note.txt\n"));
    }

    // Only a bounded, single filename can be suggested to the Android picker.
    @Test public void rejectsPathsAndInvalidMessages() {
        for (String value : new String[]{"", "name", "\n", "..\n", "../x\n", "a\\b\n", "x\r\n",
                "x".repeat(256) + "\n", "x\n" + "A".repeat(14000000)})
            assertThrows(IllegalArgumentException.class, () -> BlobDownload.filename(value));
    }
}
