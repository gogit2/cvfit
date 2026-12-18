package com.cvfit.power.tex;

import java.util.List;

/**
 * A list environment whose items may be reordered. Items are whole {@code \item …} source ranges;
 * {@code separators} (whitespace only, size items − 1) stay in place between item slots.
 */
public record Group(String id, List<GroupItem> items, List<String> separators) {

    public record GroupItem(String id, List<Piece> pieces) {
    }
}
