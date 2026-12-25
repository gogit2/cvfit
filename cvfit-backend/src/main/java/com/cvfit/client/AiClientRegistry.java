package com.cvfit.client;

import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.options.AnalysisOptionId;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Routes an analysis option to the AiClient of its provider (research R1). */
@Component
public class AiClientRegistry {

    private final Map<String, AiClient> byProvider;

    public AiClientRegistry(List<AiClient> clients) {
        this.byProvider = clients.stream()
                .filter(c -> c.providerId() != null)
                .collect(Collectors.toMap(AiClient::providerId, Function.identity(), (a, b) -> a));
    }

    /** Must be called on the request thread: hosted providers use the key sent with the request. */
    public AiClient forOption(AnalysisOptionId option) {
        if (option == null || option.kind() != AnalysisOptionId.Kind.SERVER) {
            throw new CvfitException(ErrorCode.OPTION_NOT_ENABLED);
        }
        AiClient client = forProvider(option.provider());
        if (client == null) {
            throw new CvfitException(ErrorCode.OPTION_NOT_ENABLED);
        }
        if (!option.needsUserKey()) {
            return client;
        }
        try {
            return client.withKey(UserApiKey.require());
        } catch (CvfitException e) {
            throw e.withOption(option.name());
        }
    }

    /** Overridable in tests. */
    public AiClient forProvider(String providerId) {
        return byProvider.get(providerId);
    }
}
