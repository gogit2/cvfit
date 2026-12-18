package com.cvfit.power.tex;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A segmented LaTeX document. {@code assemble(Map.of(), Map.of())} returns the original source
 * exactly (tested on every fixture).
 */
public record TexDocument(List<Piece> pieces, Map<String, Segment> segments, Map<String, Group> groups,
                          List<String> notes) {

    public TexDocument {
        pieces = List.copyOf(pieces);
        segments = java.util.Collections.unmodifiableMap(new LinkedHashMap<>(segments));
        groups = java.util.Collections.unmodifiableMap(new LinkedHashMap<>(groups));
        notes = List.copyOf(notes);
    }

    /**
     * @param segmentText replacement text per segment id (others keep their original)
     * @param groupOrder  item id order per group id (others keep their original order)
     */
    public String assemble(Map<String, String> segmentText, Map<String, List<String>> groupOrder) {
        StringBuilder sb = new StringBuilder();
        append(sb, pieces, segmentText, groupOrder);
        return sb.toString();
    }

    private void append(StringBuilder sb, List<Piece> list, Map<String, String> segmentText,
                        Map<String, List<String>> groupOrder) {
        for (Piece p : list) {
            switch (p) {
                case Piece.Fixed f -> sb.append(f.text());
                case Piece.SegmentRef s -> sb.append(segmentText.getOrDefault(s.segmentId(),
                        segments.get(s.segmentId()).original()));
                case Piece.GroupRef g -> {
                    Group group = groups.get(g.groupId());
                    List<String> order = groupOrder.get(g.groupId());
                    Map<String, Group.GroupItem> byId = new LinkedHashMap<>();
                    group.items().forEach(i -> byId.put(i.id(), i));
                    List<Group.GroupItem> items = order == null ? group.items()
                            : order.stream().map(byId::get).toList();
                    for (int k = 0; k < items.size(); k++) {
                        append(sb, items.get(k).pieces(), segmentText, groupOrder);
                        if (k < group.separators().size()) {
                            sb.append(group.separators().get(k));
                        }
                    }
                }
            }
        }
    }
}
