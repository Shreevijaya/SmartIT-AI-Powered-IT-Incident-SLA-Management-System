package com.smartit.platform;

import com.smartit.platform.security.JwtTokenProvider;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class JwtTokenProviderTest {

    @Test
    void generatesAndValidatesJwtToken() {
        JwtTokenProvider provider = new JwtTokenProvider(
            "smartit-test-signing-key-at-least-32-chars-long",
            3600000L
        );
        String token = provider.generateToken("usr-sarah", "sarah.chen@smartit.corp", "Admin");
        assertNotNull(token);
        assertTrue(provider.validateToken(token));
        assertEquals("sarah.chen@smartit.corp", provider.getEmailFromToken(token));
    }

    @Test
    void rejectsTamperedToken() {
        JwtTokenProvider provider = new JwtTokenProvider(
            "smartit-test-signing-key-at-least-32-chars-long",
            3600000L
        );
        String token = provider.generateToken("usr-sarah", "sarah.chen@smartit.corp", "Admin");
        assertFalse(provider.validateToken(token + "tamper"));
    }
}
