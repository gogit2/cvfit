package com.cvfit;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class CvfitApplication {

    public static void main(String[] args) {
        SpringApplication.run(CvfitApplication.class, args);
    }
}
