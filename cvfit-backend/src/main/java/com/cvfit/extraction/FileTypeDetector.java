package com.cvfit.extraction;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.apache.commons.compress.archivers.zip.ZipFile;
import org.apache.commons.compress.utils.SeekableInMemoryByteChannel;
import org.springframework.stereotype.Component;

/**
 * Detects the real file type from content, ignoring file name and declared content type (FR-003).
 * DOCX detection reads only the ZIP central directory (no decompression).
 */
@Component
public class FileTypeDetector {

    private static final byte[] PDF_MAGIC = "%PDF-".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] ZIP_MAGIC = {'P', 'K', 3, 4};

    public DetectedType detect(byte[] bytes) {
        if (startsWith(bytes, PDF_MAGIC)) {
            return DetectedType.PDF;
        }
        if (startsWith(bytes, ZIP_MAGIC) && hasWordDocument(bytes)) {
            return DetectedType.DOCX;
        }
        throw new CvfitException(ErrorCode.UNSUPPORTED_FORMAT);
    }

    private static boolean hasWordDocument(byte[] bytes) {
        try (ZipFile zip = ZipFile.builder()
                .setSeekableByteChannel(new SeekableInMemoryByteChannel(bytes))
                .get()) {
            return zip.getEntry("word/document.xml") != null;
        } catch (IOException | RuntimeException e) {
            return false;
        }
    }

    private static boolean startsWith(byte[] bytes, byte[] prefix) {
        if (bytes == null || bytes.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (bytes[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }
}
