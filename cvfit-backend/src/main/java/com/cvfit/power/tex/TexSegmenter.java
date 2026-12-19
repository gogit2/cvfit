package com.cvfit.power.tex;

import com.cvfit.config.PowerProperties;
import com.cvfit.error.CvfitException;
import com.cvfit.error.ErrorCode;
import com.cvfit.privacy.ContactRedactor;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Splits LaTeX source into fixed markup and editable text segments (research R1, R2). The AI can
 * only ever change segment text and the order of list items, so the document structure is preserved
 * by construction (Principle VIII). Deterministic: the same source always gives the same ids.
 */
@Component
public class TexSegmenter {

    static final int SHORT_FACT_MAX_WORDS = 8;
    static final int HEADER_SCAN_SEGMENTS = 10;
    static final int MIN_EDITABLE_SEGMENTS = 3;
    static final int MIN_TEXT_CHARS = 200;

    /** Inline formatting commands with one argument: kept inside a text segment. */
    static final Set<String> INLINE_WITH_ARG = Set.of("textbf", "textit", "emph", "underline", "texttt",
            "textsc", "textsl", "textup", "textmd", "textrm", "textsf", "uline", "hl", "mbox");
    /** Language/direction wrappers: kept inside a segment, but must survive any edit (R4). */
    static final Set<String> LANGUAGE_WRAPPERS = Set.of("textenglish", "textarabic", "LR", "RL", "textLR", "textRL",
            "foreignlanguage");
    /** Text-like commands without arguments: kept inside a text segment. */
    static final Set<String> INLINE_NO_ARG = Set.of("ldots", "dots", "LaTeX", "TeX", "textbackslash", "textendash",
            "textemdash", "textbullet", "textbar", "quad", "qquad", "enspace", "cdot", "slash", "small",
            "footnotesize", "scriptsize", "normalsize", "large", "Large", "bfseries", "itshape", "textasciitilde",
            "today", "xspace");
    /** Commands whose arguments are never CV text (URLs, labels, files, settings, contact fields). */
    static final Set<String> FIXED_ARGS = Set.of("url", "includegraphics", "label", "ref", "pageref", "cite",
            "input", "include", "usepackage", "documentclass", "newcommand", "renewcommand", "providecommand",
            "setlength", "addtolength", "vspace", "hspace", "color", "definecolor", "pagestyle", "thispagestyle",
            "geometry", "newgeometry", "fontsize", "setmainfont", "setsansfont", "photo", "email", "phone",
            "mobile", "social", "homepage", "address", "linkedin", "github", "gitlab", "twitter", "orcid",
            "stackoverflow", "extrainfo", "moderncvstyle", "moderncvcolor", "setcounter", "addcontentsline",
            "rule", "raisebox", "hypersetup", "selectlanguage", "setdefaultlanguage", "setotherlanguage",
            "newenvironment", "renewenvironment", "titleformat", "titlespacing", "fancyhead", "fancyfoot");
    /** Commands whose first argument is not text (URL, colour, target) but later ones are. */
    static final Set<String> FIRST_ARG_FIXED = Set.of("href", "textcolor", "hyperlink", "colorbox");
    static final Set<String> DEFINITIONS = Set.of("def", "gdef", "edef", "xdef", "let");
    static final Set<String> SECTIONING = Set.of("section", "subsection", "subsubsection", "cvsection",
            "cvsubsection", "chapter", "part");
    static final Set<String> LIST_ENVS = Set.of("itemize", "enumerate", "description", "cvitems", "cvhonors");
    static final Set<String> VERBATIM_ENVS = Set.of("verbatim", "Verbatim", "lstlisting", "minted", "comment");
    /** \newcommand{\name}, \def\name, \NewDocumentCommand{\name} … (to learn custom section commands). */
    private static final Pattern COMMAND_DEF = Pattern.compile(
            "\\\\(?:(?:re)?newcommand|providecommand|DeclareRobustCommand|(?:New|Renew|Provide|Declare)DocumentCommand)\\*?"
                    + "\\s*\\{?\\s*\\\\([A-Za-z@]+)|\\\\[gex]?def\\s*\\\\([A-Za-z@]+)");
    private static final Pattern ENV_DEF = Pattern.compile(
            "\\\\(?:re)?newenvironment\\*?\\s*\\{\\s*([A-Za-z@*]+)\\s*}|\\\\(?:New|Renew)DocumentEnvironment\\s*\\{\\s*([A-Za-z@*]+)\\s*}");
    private static final Pattern YEAR = Pattern.compile("(?<!\\d)(?:19|20)\\d{2}(?!\\d)");
    private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}][\\p{L}\\p{N}'’.+#-]*");
    private static final Pattern LIST_SPLIT = Pattern.compile("\\s*(?:[,;|•·،؛]|\\\\textbullet(?:\\{\\})?|\\\\textbar)\\s*");

    private final ContactRedactor redactor;
    private final int maxSegments;

    public TexSegmenter(ContactRedactor redactor, PowerProperties properties) {
        this.redactor = redactor;
        this.maxSegments = properties.maxSegments();
    }

    public TexDocument segment(String source) {
        return new Parser(source).run();
    }

    /** Plain reading text of LaTeX source: command names, braces and escapes removed. */
    public static String plainText(String tex) {
        StringBuilder sb = new StringBuilder();
        int i = 0;
        while (i < tex.length()) {
            char c = tex.charAt(i);
            if (c == '\\' && i + 1 < tex.length()) {
                char n = tex.charAt(i + 1);
                if (Character.isLetter(n)) {
                    int j = i + 1;
                    while (j < tex.length() && Character.isLetter(tex.charAt(j))) {
                        j++;
                    }
                    String name = tex.substring(i + 1, j);
                    switch (name) {
                        case "textbullet" -> sb.append('•');
                        case "textbar" -> sb.append('|');
                        case "textendash" -> sb.append('–');
                        case "textemdash" -> sb.append('—');
                        case "ldots", "dots" -> sb.append("...");
                        case "LaTeX" -> sb.append("LaTeX");
                        case "TeX" -> sb.append("TeX");
                        case "quad", "qquad", "enspace" -> sb.append(' ');
                        default -> { }
                    }
                    i = j;
                    if (i < tex.length() && tex.charAt(i) == '{' && i + 1 < tex.length() && tex.charAt(i + 1) == '}') {
                        i += 2;
                    }
                } else {
                    sb.append(n == '\\' ? ' ' : n);
                    i += 2;
                }
            } else if (c == '{' || c == '}') {
                i++;
            } else if (c == '~') {
                sb.append(' ');
                i++;
            } else {
                sb.append(c);
                i++;
            }
        }
        return sb.toString().replace("--", "–").replaceAll("\\s+", " ").strip();
    }

    static int wordCount(String plain) {
        int n = 0;
        var m = WORD.matcher(plain);
        while (m.find()) {
            n++;
        }
        return n;
    }

    /** A comma/semicolon/bullet separated list of at least 3 short items (e.g. a skills line). */
    static boolean isList(String tex) {
        String[] parts = LIST_SPLIT.split(tex.strip());
        if (parts.length < 3) {
            return false;
        }
        int words = 0;
        for (String p : parts) {
            if (p.isBlank()) {
                return false;
            }
            words += wordCount(plainText(p));
        }
        return (double) words / parts.length <= 4.0;
    }

    /** Items of a skills list segment as plain text. */
    public static List<String> skillItems(String tex) {
        return listItems(tex);
    }

    static List<String> listItems(String tex) {
        List<String> out = new ArrayList<>();
        for (String p : LIST_SPLIT.split(tex.strip())) {
            String t = plainText(p);
            if (!t.isBlank()) {
                out.add(t);
            }
        }
        return out;
    }

    /** Parsing context for the text runs found in a region. */
    private record Ctx(boolean inItem, boolean inArgument, boolean sectionTitle) {
        static final Ctx BODY = new Ctx(false, false, false);

        Ctx item() {
            return new Ctx(true, inArgument, false);
        }

        Ctx argument(boolean title) {
            return new Ctx(inItem, true, title);
        }
    }

    private final class Parser {
        private final String s;
        private final Map<String, Segment> segments = new LinkedHashMap<>();
        private final Map<String, Group> groups = new LinkedHashMap<>();
        private final Set<String> notes = new LinkedHashSet<>();
        private int segmentCounter;
        private int groupCounter;
        private int editableCount;
        private boolean seenSection;
        private String currentSection;
        /** Built-in sectioning commands plus ones the CV defines on top of them. */
        private final Set<String> sectionCommands = new HashSet<>(SECTIONING);
        /** Environments that mark a CV section, e.g. {@code \begin{rSection}{Experience}}. */
        private final Set<String> sectionEnvs = new HashSet<>();

        Parser(String s) {
            this.s = s;
        }

        TexDocument run() {
            int begin = findUncommented("\\begin{document}", 0);
            int bodyStart;
            int bodyEnd;
            List<Piece> pieces = new ArrayList<>();
            if (begin >= 0) {
                bodyStart = begin + "\\begin{document}".length();
                int end = findUncommented("\\end{document}", bodyStart);
                bodyEnd = end < 0 ? s.length() : end;
                pieces.add(new Piece.Fixed(s.substring(0, bodyStart)));
            } else {
                bodyStart = 0;
                bodyEnd = s.length();
            }
            learnSectioning(begin >= 0 ? s.substring(0, bodyStart) : s);
            pieces.addAll(parse(bodyStart, bodyEnd, Ctx.BODY));
            if (!seenSection) {
                relockWithoutSections();
            }
            if (bodyEnd < s.length()) {
                pieces.add(new Piece.Fixed(s.substring(bodyEnd)));
            }
            List<Piece> merged = merge(pieces);
            long editable = segments.values().stream().filter(x -> !x.locked()).count();
            int textChars = segments.values().stream().filter(x -> !x.isHeader())
                    .mapToInt(x -> plainText(x.original()).replaceAll("\\s", "").length()).sum();
            if (editable < MIN_EDITABLE_SEGMENTS || textChars < MIN_TEXT_CHARS) {
                throw new CvfitException(ErrorCode.LATEX_NO_CV_CONTENT);
            }
            return new TexDocument(merged, segments, groups, List.copyOf(notes));
        }

        /** Parses s[start, end) into pieces. */
        List<Piece> parse(int start, int end, Ctx ctx) {
            List<Piece> out = new ArrayList<>();
            int i = start;
            int runStart = -1;
            while (i < end) {
                char c = s.charAt(i);
                if (c == '%') {
                    runStart = flush(out, runStart, i, ctx);
                    int j = endOfComment(i, end);
                    out.add(new Piece.Fixed(s.substring(i, j)));
                    i = j;
                } else if (c == '\\' && i + 1 < end) {
                    char n = s.charAt(i + 1);
                    if (!Character.isLetter(n)) {
                        if (n == '\\' || n == '(' || n == '[' || n == ')' || n == ']') {
                            runStart = flush(out, runStart, i, ctx);
                            int j = n == '(' ? closing(i, end, "\\)") : n == '[' ? closing(i, end, "\\]") : i + 2;
                            if (n == '\\') {
                                j = skipStarAndOptional(j, end);
                            }
                            out.add(new Piece.Fixed(s.substring(i, j)));
                            i = j;
                        } else {
                            // Escaped character or accent (\& \% \' …): part of the text.
                            if (runStart < 0) {
                                runStart = i;
                            }
                            i += 2;
                            if ("'`^\"~=.".indexOf(n) >= 0 && i < end && s.charAt(i) == '{') {
                                i = groupEnd(i, end);
                            }
                        }
                    } else {
                        int j = i + 1;
                        while (j < end && (Character.isLetter(s.charAt(j)) || s.charAt(j) == '@')) {
                            j++;
                        }
                        String name = s.substring(i + 1, j);
                        if ((INLINE_WITH_ARG.contains(name) || LANGUAGE_WRAPPERS.contains(name))
                                && j < end && (s.charAt(j) == '{' || s.charAt(j) == '[')) {
                            if (runStart < 0) {
                                runStart = i;
                            }
                            i = j;
                            while (i < end && (s.charAt(i) == '{' || s.charAt(i) == '[')) {
                                i = s.charAt(i) == '{' ? groupEnd(i, end) : bracketEnd(i, end);
                                if (!LANGUAGE_WRAPPERS.contains(name)) {
                                    break;
                                }
                            }
                        } else if (INLINE_NO_ARG.contains(name)) {
                            if (runStart < 0) {
                                runStart = i;
                            }
                            i = j;
                            if (i + 1 < end && s.charAt(i) == '{' && s.charAt(i + 1) == '}') {
                                i += 2;
                            }
                        } else {
                            runStart = flush(out, runStart, i, ctx);
                            i = command(out, i, j, name, end, ctx);
                        }
                    }
                } else if (c == '{') {
                    runStart = flush(out, runStart, i, ctx);
                    int close = groupEnd(i, end);
                    out.add(new Piece.Fixed("{"));
                    out.addAll(parse(i + 1, close - 1, ctx));
                    out.add(new Piece.Fixed("}"));
                    i = close;
                } else if (c == '}') {
                    throw unsafe();
                } else if (c == '$') {
                    runStart = flush(out, runStart, i, ctx);
                    int j = mathEnd(i, end);
                    out.add(new Piece.Fixed(s.substring(i, j)));
                    i = j;
                } else if (c == '&' || c == '#' || c == '^' || c == '_') {
                    runStart = flush(out, runStart, i, ctx);
                    out.add(new Piece.Fixed(String.valueOf(c)));
                    i++;
                } else if (c == '\n' && isParagraphBreak(i, end)) {
                    runStart = flush(out, runStart, i, ctx);
                    out.add(new Piece.Fixed("\n"));
                    i++;
                } else {
                    if (runStart < 0) {
                        runStart = i;
                    }
                    i++;
                }
            }
            flush(out, runStart, end, ctx);
            return out;
        }

        /** Handles a structural command starting at i (name ends at j); returns the next index. */
        private int command(List<Piece> out, int i, int j, String name, int end, Ctx ctx) {
            if (name.equals("begin")) {
                return environment(out, i, end, ctx);
            }
            if (name.equals("end")) {
                throw unsafe(); // an \end without its \begin in this region
            }
            if (name.equals("verb")) {
                int k = j;
                if (k < end && s.charAt(k) == '*') {
                    k++;
                }
                if (k >= end) {
                    throw unsafe();
                }
                char delim = s.charAt(k);
                int close = s.indexOf(delim, k + 1);
                if (close < 0 || close >= end) {
                    throw unsafe();
                }
                out.add(new Piece.Fixed(s.substring(i, close + 1)));
                return close + 1;
            }
            if (DEFINITIONS.contains(name)) {
                // \def\name#1{body}: everything up to the end of the body group is fixed.
                int k = j;
                while (k < end && s.charAt(k) != '{' && s.charAt(k) != '\n') {
                    k++;
                }
                int stop = k < end && s.charAt(k) == '{' ? groupEnd(k, end) : k;
                out.add(new Piece.Fixed(s.substring(i, stop)));
                return stop;
            }
            if (name.equals("input") || name.equals("include") || name.equals("subfile")) {
                int k = skipStar(j, end);
                if (k < end && s.charAt(k) == '{') {
                    int close = groupEnd(k, end);
                    notes.add("Content in other files (" + s.substring(k + 1, close - 1).strip()
                            + ") was not tailored.");
                    out.add(new Piece.Fixed(s.substring(i, close)));
                    return close;
                }
            }
            boolean sectioning = sectionCommands.contains(name);
            boolean allFixed = FIXED_ARGS.contains(name);
            int k = skipStar(j, end);
            out.add(new Piece.Fixed(s.substring(i, k)));
            int argIndex = 0;
            while (k < end && (s.charAt(k) == '{' || s.charAt(k) == '[')) {
                if (s.charAt(k) == '[') {
                    int close = bracketEnd(k, end);
                    out.add(new Piece.Fixed(s.substring(k, close)));
                    k = close;
                    continue;
                }
                int close = groupEnd(k, end);
                boolean fixed = allFixed || (argIndex == 0 && FIRST_ARG_FIXED.contains(name));
                if (fixed) {
                    out.add(new Piece.Fixed(s.substring(k, close)));
                } else {
                    out.add(new Piece.Fixed("{"));
                    out.addAll(parse(k + 1, close - 1, ctx.argument(sectioning)));
                    out.add(new Piece.Fixed("}"));
                    if (sectioning) {
                        currentSection = plainText(s.substring(k + 1, close - 1));
                        seenSection = true;
                    }
                }
                argIndex++;
                k = close;
            }
            return k;
        }

        private int environment(List<Piece> out, int i, int end, Ctx ctx) {
            int k = i + "\\begin".length();
            if (k >= end || s.charAt(k) != '{') {
                throw unsafe();
            }
            int nameClose = groupEnd(k, end);
            String env = s.substring(k + 1, nameClose - 1).strip();
            int envEnd = findEnvEnd(nameClose, end, env);
            String endTag = "\\end{" + env + "}";
            int afterEnd = envEnd + endTag.length();
            if (VERBATIM_ENVS.contains(env)) {
                out.add(new Piece.Fixed(s.substring(i, afterEnd)));
                return afterEnd;
            }
            // Arguments of \begin{env}[..]{..} are settings (column specs, titles): fixed.
            int contentStart = nameClose;
            while (contentStart < envEnd && (s.charAt(contentStart) == '{' || s.charAt(contentStart) == '[')) {
                contentStart = s.charAt(contentStart) == '{' ? groupEnd(contentStart, envEnd)
                        : bracketEnd(contentStart, envEnd);
            }
            out.add(new Piece.Fixed(s.substring(i, contentStart)));
            if (isSectionEnv(env)) {
                int t = nameClose;
                while (t < contentStart && s.charAt(t) == '[') {
                    t = bracketEnd(t, contentStart);
                }
                currentSection = t < contentStart && s.charAt(t) == '{'
                        ? plainText(s.substring(t + 1, groupEnd(t, contentStart) - 1)) : env;
                seenSection = true;
            }
            if (LIST_ENVS.contains(env)) {
                List<Integer> items = topLevelItems(contentStart, envEnd);
                if (items.size() >= 2) {
                    out.addAll(parse(contentStart, items.get(0), ctx));
                    String groupId = "G" + (++groupCounter);
                    List<Group.GroupItem> groupItems = new ArrayList<>();
                    List<String> separators = new ArrayList<>();
                    int tail = envEnd;
                    for (int n = 0; n < items.size(); n++) {
                        int from = items.get(n);
                        int to = n + 1 < items.size() ? items.get(n + 1) : envEnd;
                        int trimmed = to;
                        while (trimmed > from && Character.isWhitespace(s.charAt(trimmed - 1))) {
                            trimmed--;
                        }
                        groupItems.add(new Group.GroupItem(groupId + "." + (n + 1),
                                merge(parse(from, trimmed, ctx.item()))));
                        if (n + 1 < items.size()) {
                            separators.add(s.substring(trimmed, to));
                        } else {
                            tail = trimmed;
                        }
                    }
                    groups.put(groupId, new Group(groupId, groupItems, separators));
                    out.add(new Piece.GroupRef(groupId));
                    if (tail < envEnd) {
                        out.add(new Piece.Fixed(s.substring(tail, envEnd)));
                    }
                    out.add(new Piece.Fixed(endTag));
                    return afterEnd;
                }
                out.addAll(parse(contentStart, envEnd, ctx.item()));
            } else {
                out.addAll(parse(contentStart, envEnd, ctx));
            }
            out.add(new Piece.Fixed(endTag));
            return afterEnd;
        }

        /** Positions of {@code \item} at brace depth 0 and outside nested environments. */
        private List<Integer> topLevelItems(int start, int end) {
            List<Integer> out = new ArrayList<>();
            int i = start;
            while (i < end) {
                char c = s.charAt(i);
                if (c == '%') {
                    i = endOfComment(i, end);
                } else if (c == '{') {
                    i = groupEnd(i, end);
                } else if (c == '\\' && i + 1 < end) {
                    if (s.startsWith("\\item", i) && (i + 5 >= end || !Character.isLetter(s.charAt(i + 5)))) {
                        out.add(i);
                        i += 5;
                    } else if (s.startsWith("\\begin{", i)) {
                        int nameClose = groupEnd(i + 6, end);
                        String env = s.substring(i + 7, nameClose - 1).strip();
                        i = findEnvEnd(nameClose, end, env) + ("\\end{" + env + "}").length();
                    } else if (s.startsWith("\\verb", i) && i + 5 < end && !Character.isLetter(s.charAt(i + 5))) {
                        int k = i + 5 + (s.charAt(i + 5) == '*' ? 1 : 0);
                        int close = s.indexOf(s.charAt(k), k + 1);
                        i = close < 0 ? end : close + 1;
                    } else {
                        i += 2;
                    }
                } else {
                    i++;
                }
            }
            return out;
        }

        /** Ends the current text run (if any) at {@code end}; returns -1. */
        private int flush(List<Piece> out, int runStart, int end, Ctx ctx) {
            if (runStart < 0 || runStart >= end) {
                return -1;
            }
            String run = s.substring(runStart, end);
            int a = 0;
            while (a < run.length() && Character.isWhitespace(run.charAt(a))) {
                a++;
            }
            int b = run.length();
            while (b > a && Character.isWhitespace(run.charAt(b - 1))) {
                b--;
            }
            String core = run.substring(a, b);
            if (core.isEmpty() || plainText(core).codePoints().noneMatch(Character::isLetter)) {
                out.add(new Piece.Fixed(run));
                return -1;
            }
            if (a > 0) {
                out.add(new Piece.Fixed(run.substring(0, a)));
            }
            out.add(new Piece.SegmentRef(newSegment(core, ctx)));
            if (b < run.length()) {
                out.add(new Piece.Fixed(run.substring(b)));
            }
            return -1;
        }

        private String newSegment(String text, Ctx ctx) {
            String id = "S" + (++segmentCounter);
            String plain = plainText(text);
            // A list with a year (e.g. "BSc, University, 2018") is a fact line, not a skills list.
            boolean list = isList(text) && !YEAR.matcher(plain).find();
            Segment.Kind kind = list ? Segment.Kind.SKILLS
                    : ctx.inItem() ? Segment.Kind.BULLET
                    : ctx.inArgument() ? Segment.Kind.ARGUMENT : Segment.Kind.PARAGRAPH;
            Segment.LockReason lock = null;
            if (!seenSection && !ctx.sectionTitle()) {
                lock = Segment.LockReason.HEADER;
            } else if (redactor.containsContact(plain) || redactor.containsContact(text)) {
                lock = Segment.LockReason.CONTACT;
            } else if (ctx.sectionTitle() || (!list && wordCount(plain) <= SHORT_FACT_MAX_WORDS)) {
                lock = Segment.LockReason.SHORT_FACT;
            } else if (editableCount >= maxSegments) {
                lock = Segment.LockReason.CAP;
                notes.add("Only the first part of your CV was tailored (it has many sections).");
            }
            if (lock == null) {
                editableCount++;
            }
            String section = ctx.sectionTitle() ? null : currentSection;
            segments.put(id, new Segment(id, text, kind, section, lock != null, lock));
            return id;
        }

        private boolean isSectionEnv(String env) {
            return sectionEnvs.contains(env) || env.toLowerCase(java.util.Locale.ROOT).contains("section");
        }

        /**
         * Learns commands and environments the CV defines on top of a sectioning command, e.g.
         * {@code \newcommand{\mysection}[1]{\section*{#1}}} (repeated so chains are found too).
         */
        private void learnSectioning(String preamble) {
            List<String[]> defs = new ArrayList<>(); // {kind, name, body}
            List<int[]> spans = new ArrayList<>();
            java.util.regex.Matcher m = COMMAND_DEF.matcher(preamble);
            while (m.find()) {
                spans.add(new int[] {m.start(), m.end(), 0});
                defs.add(new String[] {"cmd", m.group(1) != null ? m.group(1) : m.group(2), null});
            }
            m = ENV_DEF.matcher(preamble);
            while (m.find()) {
                spans.add(new int[] {m.start(), m.end(), 1});
                defs.add(new String[] {"env", m.group(1) != null ? m.group(1) : m.group(2), null});
            }
            List<Integer> starts = spans.stream().map(x -> x[0]).sorted().toList();
            for (int n = 0; n < defs.size(); n++) {
                int bodyFrom = spans.get(n)[1];
                int bodyTo = starts.stream().filter(x -> x > bodyFrom).findFirst().orElse(preamble.length());
                defs.get(n)[2] = preamble.substring(bodyFrom, bodyTo);
            }
            boolean changed = true;
            while (changed) {
                changed = false;
                for (String[] d : defs) {
                    Set<String> target = d[0].equals("cmd") ? sectionCommands : sectionEnvs;
                    if (!target.contains(d[1]) && usesSectioning(d[2])) {
                        target.add(d[1]);
                        changed = true;
                    }
                }
            }
        }

        private boolean usesSectioning(String body) {
            java.util.regex.Matcher m = Pattern.compile("\\\\([A-Za-z@]+)").matcher(body);
            while (m.find()) {
                if (sectionCommands.contains(m.group(1))) {
                    return true;
                }
            }
            return false;
        }

        /**
         * No section heading was found: instead of treating the whole CV as the header, the header
         * is the top block up to the last contact line among the first segments (else the first).
         */
        private void relockWithoutSections() {
            List<Segment> all = new ArrayList<>(segments.values());
            int headerEnd = 1;
            for (int n = 0; n < Math.min(all.size(), HEADER_SCAN_SEGMENTS); n++) {
                Segment x = all.get(n);
                if (redactor.containsContact(plainText(x.original())) || redactor.containsContact(x.original())) {
                    headerEnd = n + 1;
                }
            }
            editableCount = 0;
            for (int n = 0; n < all.size(); n++) {
                Segment x = all.get(n);
                Segment.LockReason lock;
                String plain = plainText(x.original());
                if (n < headerEnd) {
                    lock = Segment.LockReason.HEADER;
                } else if (redactor.containsContact(plain) || redactor.containsContact(x.original())) {
                    lock = Segment.LockReason.CONTACT;
                } else if (x.kind() != Segment.Kind.SKILLS && wordCount(plain) <= SHORT_FACT_MAX_WORDS) {
                    lock = Segment.LockReason.SHORT_FACT;
                } else if (editableCount >= maxSegments) {
                    lock = Segment.LockReason.CAP;
                    notes.add("Only the first part of your CV was tailored (it has many sections).");
                } else {
                    lock = null;
                    editableCount++;
                }
                segments.put(x.id(), new Segment(x.id(), x.original(), x.kind(), null, lock != null, lock));
            }
        }

        // ---- scanning helpers -------------------------------------------------------------

        private int findUncommented(String needle, int from) {
            int idx = s.indexOf(needle, from);
            while (idx >= 0) {
                int lineStart = s.lastIndexOf('\n', idx - 1) + 1;
                if (!hasCommentStart(lineStart, idx)) {
                    return idx;
                }
                idx = s.indexOf(needle, idx + 1);
            }
            return -1;
        }

        private boolean hasCommentStart(int from, int to) {
            for (int i = from; i < to; i++) {
                if (s.charAt(i) == '\\') {
                    i++;
                } else if (s.charAt(i) == '%') {
                    return true;
                }
            }
            return false;
        }

        /** Comment from '%' through the end of the line (including the newline). */
        private int endOfComment(int i, int end) {
            int nl = s.indexOf('\n', i);
            return nl < 0 || nl >= end ? end : nl + 1;
        }

        private boolean isParagraphBreak(int i, int end) {
            int k = i + 1;
            while (k < end && (s.charAt(k) == ' ' || s.charAt(k) == '\t' || s.charAt(k) == '\r')) {
                k++;
            }
            return k < end && s.charAt(k) == '\n';
        }

        /** Index just after the '}' matching the '{' at {@code open}. */
        private int groupEnd(int open, int end) {
            int depth = 0;
            for (int i = open; i < end; i++) {
                char c = s.charAt(i);
                if (c == '\\') {
                    if (s.startsWith("\\verb", i) && i + 5 < end && !Character.isLetter(s.charAt(i + 5))) {
                        int k = i + 5 + (s.charAt(i + 5) == '*' ? 1 : 0);
                        int close = k < end ? s.indexOf(s.charAt(k), k + 1) : -1;
                        if (close < 0 || close >= end) {
                            throw unsafe();
                        }
                        i = close;
                    } else {
                        i++;
                    }
                } else if (c == '%') {
                    i = endOfComment(i, end) - 1;
                } else if (c == '{') {
                    depth++;
                } else if (c == '}') {
                    depth--;
                    if (depth == 0) {
                        return i + 1;
                    }
                }
            }
            throw unsafe();
        }

        private int bracketEnd(int open, int end) {
            int depth = 0;
            for (int i = open; i < end; i++) {
                char c = s.charAt(i);
                if (c == '\\') {
                    i++;
                } else if (c == '{') {
                    i = groupEnd(i, end) - 1;
                } else if (c == '[') {
                    depth++;
                } else if (c == ']') {
                    depth--;
                    if (depth == 0) {
                        return i + 1;
                    }
                }
            }
            throw unsafe();
        }

        private int mathEnd(int i, int end) {
            boolean display = i + 1 < end && s.charAt(i + 1) == '$';
            int k = i + (display ? 2 : 1);
            while (k < end) {
                char c = s.charAt(k);
                if (c == '\\') {
                    k += 2;
                    continue;
                }
                if (c == '$') {
                    if (!display) {
                        return k + 1;
                    }
                    if (k + 1 < end && s.charAt(k + 1) == '$') {
                        return k + 2;
                    }
                }
                k++;
            }
            throw unsafe();
        }

        private int closing(int i, int end, String token) {
            int close = s.indexOf(token, i + 2);
            if (close < 0 || close + token.length() > end) {
                throw unsafe();
            }
            return close + token.length();
        }

        /** Start index of the {@code \end{env}} matching a {@code \begin{env}} whose name ends at from. */
        private int findEnvEnd(int from, int end, String env) {
            String open = "\\begin{" + env + "}";
            String close = "\\end{" + env + "}";
            if (VERBATIM_ENVS.contains(env)) {
                int idx = s.indexOf(close, from);
                if (idx < 0 || idx > end) {
                    throw unsafe();
                }
                return idx;
            }
            int depth = 1;
            int i = from;
            while (i < end) {
                char c = s.charAt(i);
                if (c == '%') {
                    i = endOfComment(i, end);
                } else if (c == '\\') {
                    if (s.startsWith(open, i)) {
                        depth++;
                        i += open.length();
                    } else if (s.startsWith(close, i)) {
                        depth--;
                        if (depth == 0) {
                            return i;
                        }
                        i += close.length();
                    } else {
                        i += 2;
                    }
                } else {
                    i++;
                }
            }
            throw unsafe();
        }

        private int skipStar(int j, int end) {
            return j < end && s.charAt(j) == '*' ? j + 1 : j;
        }

        private int skipStarAndOptional(int j, int end) {
            int k = skipStar(j, end);
            return k < end && s.charAt(k) == '[' ? bracketEnd(k, end) : k;
        }

        /** Joins adjacent fixed pieces (smaller responses; same output). */
        private List<Piece> merge(List<Piece> pieces) {
            List<Piece> out = new ArrayList<>();
            StringBuilder fixed = new StringBuilder();
            for (Piece p : pieces) {
                if (p instanceof Piece.Fixed f) {
                    fixed.append(f.text());
                } else {
                    if (!fixed.isEmpty()) {
                        out.add(new Piece.Fixed(fixed.toString()));
                        fixed.setLength(0);
                    }
                    out.add(p);
                }
            }
            if (!fixed.isEmpty()) {
                out.add(new Piece.Fixed(fixed.toString()));
            }
            return out;
        }

        private CvfitException unsafe() {
            return new CvfitException(ErrorCode.LATEX_UNSAFE_TO_EDIT);
        }
    }
}
