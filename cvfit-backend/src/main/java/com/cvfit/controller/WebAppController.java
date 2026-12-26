package com.cvfit.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Serves the web app's own pages when it is packed with the backend (see Dockerfile). */
@Controller
public class WebAppController {

    @GetMapping({"/power", "/jobs", "/privacy"})
    public String page() {
        return "forward:/index.html";
    }
}
