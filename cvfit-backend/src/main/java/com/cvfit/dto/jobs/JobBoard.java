package com.cvfit.dto.jobs;

/** Supported job boards and the kinds of items they offer. */
public enum JobBoard {

    WUZZUF(true, false),
    INDEED(true, false),
    NAUKRIGULF(true, false),
    BAYT(true, false),
    LINKEDIN(true, true),
    FACEBOOK(false, true);

    private final boolean ads;
    private final boolean posts;

    JobBoard(boolean ads, boolean posts) {
        this.ads = ads;
        this.posts = posts;
    }

    public boolean supportsAds() {
        return ads;
    }

    public boolean supportsPosts() {
        return posts;
    }

    public String configKey() {
        return name().toLowerCase(java.util.Locale.ROOT);
    }
}
