package com.cvfit.integration;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cvfit.support.TestAiConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Behind Render every request comes from its proxy, so visitors are told apart by the proxy's header. */
@SpringBootTest(properties = {"cvfit.rate.intros-per-hour=1", "cvfit.client-ip-header=CF-Connecting-IP"})
@AutoConfigureMockMvc
@Import(TestAiConfig.class)
class ClientIpHeaderIT {

    @Autowired MockMvc mvc;

    private void intro(String client, String forwardedFor, int expected) throws Exception {
        var request = post("/api/v1/intros").contentType(MediaType.APPLICATION_JSON).content("{}")
                .header("X-Forwarded-For", forwardedFor);
        if (client != null) {
            request.header("CF-Connecting-IP", client);
        }
        mvc.perform(request).andExpect(status().is(expected));
    }

    @Test
    void eachVisitorHasTheirOwnLimit() throws Exception {
        intro("203.0.113.7", "1.1.1.1", 400);
        intro("203.0.113.7", "2.2.2.2", 429); // a made-up X-Forwarded-For does not help
        intro("2001:db8::1", "1.1.1.1", 400);
        intro(null, "3.3.3.3", 400); // header missing or odd: one shared limit
        intro("not an address", "4.4.4.4", 429);
    }
}
