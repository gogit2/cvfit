package com.cvfit.power.tex;

/** One piece of a segmented LaTeX document (research R1/R7). */
public sealed interface Piece permits Piece.Fixed, Piece.SegmentRef, Piece.GroupRef {

    /** LaTeX markup, comments or whitespace; never changed. */
    record Fixed(String text) implements Piece {
        @Override
        public String toString() {
            return "Fixed[" + text.length() + " chars]";
        }
    }

    record SegmentRef(String segmentId) implements Piece {
    }

    record GroupRef(String groupId) implements Piece {
    }
}
