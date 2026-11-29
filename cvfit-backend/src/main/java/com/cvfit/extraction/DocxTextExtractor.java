package com.cvfit.extraction;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import java.io.ByteArrayInputStream;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.stereotype.Component;

/** Extracts paragraph and table text from an in-memory DOCX, with zip-bomb limits. */
@Component
public class DocxTextExtractor {

    static {
        ZipSecureFile.setMinInflateRatio(0.01);
        ZipSecureFile.setMaxEntrySize(20L * 1024 * 1024);
    }

    public String extract(byte[] bytes) {
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(bytes));
             XWPFWordExtractor extractor = new XWPFWordExtractor(doc)) {
            return extractor.getText();
        } catch (Exception e) {
            throw new CvfitException(ErrorCode.UNREADABLE_FILE, null, null);
        }
    }
}
