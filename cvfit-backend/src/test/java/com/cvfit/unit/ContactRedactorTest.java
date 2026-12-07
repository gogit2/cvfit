package com.cvfit.unit;

import static org.assertj.core.api.Assertions.assertThat;

import com.cvfit.privacy.ContactRedactor;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ContactRedactorTest {

    private final ContactRedactor redactor = new ContactRedactor();

    @Test
    void removesEmails() {
        assertThat(redactor.redact("Mail: jane.doe+cv@example.co.uk today"))
                .isEqualTo("Mail: " + ContactRedactor.EMAIL + " today");
    }

    @ParameterizedTest
    @ValueSource(strings = {"+971 50 123 4567", "050-123-4567", "(050) 123 4567", "+1.415.555.0100", "00971501234567"})
    void removesPhoneNumbers(String phone) {
        assertThat(redactor.redact("Phone: " + phone + ".")).isEqualTo("Phone: " + ContactRedactor.PHONE + ".");
    }

    @Test
    void removesArabicIndicPhoneNumbers() {
        assertThat(redactor.redact("هاتف: ٠٥٠١٢٣٤٥٦٧")).isEqualTo("هاتف: " + ContactRedactor.PHONE);
    }

    @ParameterizedTest
    @ValueSource(strings = {"https://janedoe.dev/portfolio", "www.janedoe.dev", "linkedin.com/in/jane-doe",
            "github.com/janedoe"})
    void removesLinks(String link) {
        assertThat(redactor.redact("See " + link + " now")).isEqualTo("See " + ContactRedactor.LINK + " now");
    }

    @ParameterizedTest
    @ValueSource(strings = {"Backend Developer, Beta LLC, 2018 - 2020", "2018-2020", "2018.05 - 2020.06",
            "Built REST APIs serving 1M requests per day.", "Led a team of 4 engineers", "Postcode 12345",
            "Revenue grew 1,000,000 in 2021", "Java 21, Spring Boot 3.5"})
    void keepsYearsDatesAndShortNumbers(String text) {
        assertThat(redactor.redact(text)).isEqualTo(text);
    }

    @Test
    void nullAndEmptyAreSafe() {
        assertThat(redactor.redact(null)).isNull();
        assertThat(redactor.redact("")).isEmpty();
    }
}
