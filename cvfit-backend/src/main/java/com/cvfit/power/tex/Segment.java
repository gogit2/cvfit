package com.cvfit.power.tex;

/**
 * A run of CV text inside the document. {@code original} is the exact source (it may contain
 * allowlisted inline commands such as {@code \textbf{}}). {@link #toString()} omits it.
 */
public record Segment(String id, String original, Kind kind, String section, boolean locked, LockReason lockReason) {

    public enum Kind { BULLET, PARAGRAPH, ARGUMENT, SKILLS }

    public enum LockReason { SHORT_FACT, CONTACT, HEADER, CAP }

    /** Header segments (name, contact block) are never sent to an AI or put in a prompt. */
    public boolean isHeader() {
        return lockReason == LockReason.HEADER;
    }

    @Override
    public String toString() {
        return "Segment[id=" + id + ", kind=" + kind + ", locked=" + locked + ", lockReason=" + lockReason
                + ", chars=" + original.length() + "]";
    }
}
