package com.cvfit.options;

import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/** Checks the AI options before the server takes its first visitor (on in production). */
@Component
@ConditionalOnProperty("cvfit.options.warm-up")
public class AvailabilityWarmUp implements SmartInitializingSingleton {

    private final AvailabilityService availability;

    public AvailabilityWarmUp(AvailabilityService availability) {
        this.availability = availability;
    }

    @Override
    public void afterSingletonsInstantiated() {
        availability.warmUp();
    }
}
