import { describe, expect, it } from "vitest";
import {
  compileRoundDictionary,
  damerauLevenshtein,
  matchGuess,
  type MatchCandidate,
} from "../matcher.js";

const SAMPLE_BOSSES_AND_RELICS: MatchCandidate[] = [
  { entityId: "boss_slime", canonicalName: "Slime Boss", aliases: [] },
  { entityId: "boss_guardian", canonicalName: "The Guardian", aliases: ["Guardian"] },
  { entityId: "boss_hexaghost", canonicalName: "Hexaghost", aliases: [] },
  { entityId: "boss_champ", canonicalName: "The Champ", aliases: [] },
  { entityId: "boss_collector", canonicalName: "The Collector", aliases: [] },
  { entityId: "boss_automaton", canonicalName: "Bronze Automaton", aliases: ["Automaton"] },
  { entityId: "boss_time_eater", canonicalName: "Time Eater", aliases: [] },
  { entityId: "boss_awakened", canonicalName: "Awakened One", aliases: [] },
  { entityId: "boss_donu_deca", canonicalName: "Donu and Deca", aliases: [] },
  { entityId: "boss_heart", canonicalName: "Corrupt Heart", aliases: ["The Heart"] },
  { entityId: "boss_kin", canonicalName: "The Kin", aliases: [] },
  { entityId: "relic_burning_blood", canonicalName: "Burning Blood", aliases: [] },
  { entityId: "relic_snecko_eye", canonicalName: "Snecko Eye", aliases: [] },
  { entityId: "relic_runic_pyramid", canonicalName: "Runic Pyramid", aliases: [] },
  { entityId: "relic_philosophers_stone", canonicalName: "Philosopher's Stone", aliases: ["Philo Stone"] },
  { entityId: "relic_dead_branch", canonicalName: "Dead Branch", aliases: [] },
  { entityId: "relic_tungsten_rod", canonicalName: "Tungsten Rod", aliases: [] },
  { entityId: "relic_mummified_hand", canonicalName: "Mummified Hand", aliases: [] },
  { entityId: "relic_bird_faced_urn", canonicalName: "Bird-Faced Urn", aliases: [] },
  { entityId: "relic_fossilized_helix", canonicalName: "Fossilized Helix", aliases: [] },
  { entityId: "relic_incense_burner", canonicalName: "Incense Burner", aliases: [] },
  { entityId: "relic_ice_cream", canonicalName: "Ice Cream", aliases: [] },
  { entityId: "relic_sozu", canonicalName: "Sozu", aliases: [] },
  { entityId: "relic_torii", canonicalName: "Torii", aliases: [] },
  { entityId: "relic_kunai", canonicalName: "Kunai", aliases: [] },
];

describe("damerauLevenshtein", () => {
  it("computes basic edit distances and counts adjacent transpositions as 1", () => {
    expect(damerauLevenshtein("", "")).toBe(0);
    expect(damerauLevenshtein("abc", "")).toBe(3);
    expect(damerauLevenshtein("hexaghost", "hexaghost")).toBe(0);
    expect(damerauLevenshtein("hexaghost", "heaxghost")).toBe(1);
    expect(damerauLevenshtein("snecko", "nsecko")).toBe(1);
    expect(damerauLevenshtein("kitten", "sitting")).toBe(3);
  });
});

describe("matchGuess", () => {
  const dict = compileRoundDictionary(SAMPLE_BOSSES_AND_RELICS);

  it("matches exact canonical names, aliases, upgrades, punctuation, and articles", () => {
    expect(matchGuess("The Kin", dict)).toEqual({
      kind: "matched",
      entityId: "boss_kin",
      matchType: "exact",
      distance: 0,
    });
    expect(matchGuess("Kin", dict)).toEqual({
      kind: "matched",
      entityId: "boss_kin",
      matchType: "exact",
      distance: 0,
    });
    expect(matchGuess("Philosopher’s Stone", dict)).toEqual({
      kind: "matched",
      entityId: "relic_philosophers_stone",
      matchType: "exact",
      distance: 0,
    });
    expect(matchGuess("Bird Faced Urn", dict)).toEqual({
      kind: "matched",
      entityId: "relic_bird_faced_urn",
      matchType: "exact",
      distance: 0,
    });
    expect(matchGuess("Philo Stone+", dict)).toEqual({
      kind: "matched",
      entityId: "relic_philosophers_stone",
      matchType: "exact",
      distance: 0,
    });
  });

  it("returns no_match for empty or punctuation-only inputs", () => {
    expect(matchGuess("", dict)).toEqual({ kind: "no_match" });
    expect(matchGuess("   ---   ", dict)).toEqual({ kind: "no_match" });
  });

  it("disables fuzzy matching for normalized inputs <= 5 characters", () => {
    // "kunai" is 5 chars; 1-char typo "kunae" (5 chars) must NOT fuzzy match
    expect(matchGuess("kunae", dict)).toEqual({ kind: "no_match" });
    // "sozu" is 4 chars; "soza" must NOT fuzzy match
    expect(matchGuess("soza", dict)).toEqual({ kind: "no_match" });
    // "torii" is 5 chars; "tori" (4 chars) must NOT fuzzy match
    expect(matchGuess("tori", dict)).toEqual({ kind: "no_match" });
    // "champ" is 5 chars (from "The Champ"); "chmap" must NOT fuzzy match
    expect(matchGuess("chmap", dict)).toEqual({ kind: "no_match" });
  });

  it("supports guarded fuzzy matching for lengths 6..10 (dist <= 1, first char or transposition)", () => {
    // "hexaghost" (9 chars): 1-char typo "heaxghost" -> matched
    expect(matchGuess("heaxghost", dict)).toEqual({
      kind: "matched",
      entityId: "boss_hexaghost",
      matchType: "fuzzy",
      distance: 1,
    });
    // "guardian" (8 chars): transposed first 2 chars "ugardian" -> matched
    expect(matchGuess("ugardian", dict)).toEqual({
      kind: "matched",
      entityId: "boss_guardian",
      matchType: "fuzzy",
      distance: 1,
    });
    // "guardian" (8 chars): different first char substitution "zuardian" -> no_match
    expect(matchGuess("zuardian", dict)).toEqual({ kind: "no_match" });
    // "collector" (9 chars): 2 edits "collecotrx" -> no_match because maxLen <= 10 allows dist <= 1
    expect(matchGuess("collecotrx", dict)).toEqual({ kind: "no_match" });
  });

  it("supports adaptive fuzzy matching for lengths >= 11 with ratio and word-count guards", () => {
    // "fossilized helix" (16 chars, 2 words): 2 edits ("fosilized helxi") -> dist=2, 2/16=0.125 <= 0.15
    expect(matchGuess("fosilized helxi", dict)).toEqual({
      kind: "matched",
      entityId: "relic_fossilized_helix",
      matchType: "fuzzy",
      distance: 2,
    });
    // "mummified hand" (14 chars, 2 words): 2 edits ("mumified hnad") -> dist=2, 2/14=0.1428 <= 0.15
    expect(matchGuess("mumified hnad", dict)).toEqual({
      kind: "matched",
      entityId: "relic_mummified_hand",
      matchType: "fuzzy",
      distance: 2,
    });
    // Single-word input matching a 2-word >= 11 char phrase is disallowed ("mummifiedhand", 1 word)
    expect(matchGuess("mummifiedhand", dict)).toEqual({ kind: "no_match" });
  });

  it("returns ambiguous when multiple entities share an exact or best fuzzy match", () => {
    const ambigDict = compileRoundDictionary([
      { entityId: "card_1", canonicalName: "The Echo", aliases: ["Echo Form"] },
      { entityId: "card_2", canonicalName: "Echo", aliases: [] },
      { entityId: "relic_1", canonicalName: "Alpha Stone", aliases: [] },
      { entityId: "relic_2", canonicalName: "Alpha Stonk", aliases: [] },
    ]);

    // Typing "The Echo" uniquely matches card_1
    expect(matchGuess("The Echo", ambigDict)).toEqual({
      kind: "matched",
      entityId: "card_1",
      matchType: "exact",
      distance: 0,
    });

    // Typing "Echo" hits both card_1 and card_2
    const exactAmbig = matchGuess("Echo", ambigDict);
    expect(exactAmbig.kind).toBe("ambiguous");
    if (exactAmbig.kind === "ambiguous") {
      expect(exactAmbig.candidateIds.sort()).toEqual(["card_1", "card_2"]);
    }

    // Typing "Alpha Stonx" is dist 1 from both "Alpha Stone" and "Alpha Stonk"
    const fuzzyAmbig = matchGuess("Alpha Stonx", ambigDict);
    expect(fuzzyAmbig.kind).toBe("ambiguous");
    if (fuzzyAmbig.kind === "ambiguous") {
      expect(fuzzyAmbig.candidateIds.sort()).toEqual(["relic_1", "relic_2"]);
    }
  });

  it("has 0 false positives across 550+ common English words and out-of-category StS terms", () => {
    const commonEnglishWords = [
      "about", "above", "across", "action", "active", "actual", "added", "adjust",
      "admit", "adopt", "adult", "advice", "affair", "affect", "afford", "afraid",
      "after", "again", "against", "agency", "agenda", "agent", "agree", "ahead",
      "alarm", "album", "alert", "alike", "alive", "allow", "almost", "alone",
      "along", "already", "also", "alter", "always", "amount", "anchor", "ancient",
      "angel", "angle", "angry", "animal", "annual", "answer", "anyone", "anyway",
      "appeal", "appear", "apple", "apply", "arctic", "arena", "argue", "arise",
      "armed", "armor", "around", "arrive", "arrow", "artist", "aspect", "assess",
      "asset", "assign", "assist", "assume", "attach", "attack", "attempt", "attend",
      "august", "author", "autumn", "avenue", "average", "avoid", "award", "aware",
      "awful", "backed", "backup", "balance", "banana", "banded", "banner", "barely",
      "barrel", "basket", "battle", "beacon", "beauty", "became", "become", "before",
      "behalf", "behave", "behind", "belief", "belong", "below", "beneath", "benefit",
      "beside", "better", "between", "beyond", "bicycle", "bigger", "binary", "bishop",
      "bitter", "black", "blade", "blame", "blank", "blast", "bleed", "blend",
      "bless", "blind", "block", "blonde", "blood", "bloom", "board", "boast",
      "bonus", "border", "bottle", "bottom", "bought", "bounce", "bound", "brain",
      "brand", "brave", "bread", "break", "breath", "breed", "brick", "bride",
      "brief", "bright", "bring", "broad", "broken", "broker", "bronze", "brother",
      "brought", "brown", "brush", "bubble", "bucket", "budget", "build", "bullet",
      "bundle", "burden", "bureau", "burger", "buried", "burner", "burst", "butter",
      "button", "buyer", "buying", "cabin", "cable", "cactus", "caged", "camera",
      "campus", "cancel", "cancer", "candle", "candy", "cannon", "canvas", "canyon",
      "capable", "capital", "captain", "capture", "carbon", "career", "careful", "carpet",
      "carrier", "carrot", "carry", "castle", "casual", "catch", "cattle", "caught",
      "cause", "cease", "ceiling", "center", "central", "century", "cereal", "certain",
      "chain", "chair", "chalk", "chamber", "chance", "change", "channel", "chaos",
      "chapter", "charge", "charity", "charlie", "charm", "chart", "chase", "cheap",
      "check", "cheese", "cherry", "chest", "chicken", "chief", "child", "choice",
      "choose", "chosen", "chronic", "church", "cinema", "circle", "circuit", "citizen",
      "civil", "claim", "class", "classic", "clean", "clear", "clerk", "click",
      "client", "cliff", "climate", "climb", "clinic", "clock", "close", "closed",
      "closer", "cloth", "cloud", "clown", "cluster", "coach", "coast", "coffee",
      "collar", "collect", "college", "colony", "color", "column", "combat", "combine",
      "comedy", "comfort", "command", "comment", "commit", "common", "company", "compare",
      "compete", "compile", "complex", "concept", "concern", "concert", "conduct", "confirm",
      "connect", "consent", "consist", "console", "consult", "consume", "contact", "contain",
      "content", "contest", "context", "control", "convert", "cookie", "copper", "corner",
      "correct", "cosmic", "cotton", "council", "counter", "country", "county", "couple",
      "course", "court", "cousin", "cover", "cowboy", "crack", "craft", "crash",
      "crazy", "create", "credit", "creek", "crime", "crisis", "critic", "cross",
      "crowd", "crown", "crucial", "cruise", "crystal", "culture", "cupboard", "curious",
      "current", "curtain", "curve", "custom", "customer", "cycle", "damage", "danger",
      "daniel", "darker", "dashed", "dating", "dealer", "debate", "decade", "decent",
      "decide", "declare", "decline", "default", "defeat", "defend", "define", "degree",
      "delay", "delete", "deliver", "demand", "denial", "dental", "depend", "deposit",
      "depth", "deputy", "derive", "desert", "design", "desire", "detail", "detect",
      "device", "devote", "dialog", "diamond", "diary", "differ", "digest", "digital",
      "dinner", "direct", "dirty", "discuss", "disease", "display", "dispute", "distant",
      "divide", "doctor", "dollar", "domain", "donate", "double", "doubt", "dozen",
      "draft", "dragon", "drama", "drawn", "dream", "dress", "drift", "drink",
      "drive", "driver", "driven", "dropped", "drought", "drowned", "during", "dusty",
      "eager", "eagle", "early", "earth", "easily", "easter", "eating", "editor",
      "effect", "effort", "eighth", "either", "elder", "elect", "element", "eleven",
      "emerge", "empire", "employ", "enable", "ending", "endless", "energy", "engage",
      "engine", "enough", "ensure", "enter", "entire", "entity", "entry", "equal",
      "equip", "escape", "estate", "ethics", "ethnic", "europe", "event", "every",
      "exact", "examine", "example", "exceed", "except", "excess", "excuse", "execute",
      "exempt", "exhibit", "exist", "expand", "expect", "expert", "explain", "explore",
      "export", "expose", "extend", "extent", "extra", "fabric", "facial", "factor",
      "failed", "fairly", "fallen", "family", "famous", "farmer", "father", "fault",
      "favor", "feast", "feature", "federal", "feeling", "fellow", "female", "fence",
      "ferry", "fewer", "fiber", "fiction", "field", "fifth", "fifty", "fight",
      "figure", "filter", "final", "finance", "finding", "finger", "finish", "finite",
      "firing", "fiscal", "fisher", "fitted", "fixed", "flame", "flash", "flavor",
      "fleet", "flesh", "flight", "float", "flood", "floor", "flour", "flower",
      "fluid", "flying", "focus", "follow", "forced", "forest", "forget", "formal",
      "format", "former", "fortune", "forum", "fossil", "foster", "fought", "found",
      "fourth", "frame", "frank", "fraud", "fresh", "friend", "fright", "front",
      "frost", "frozen", "fruit", "fully", "funded", "funny", "fusion", "future",
      "galaxy", "gallery", "gallon", "gaming", "garage", "garden", "garlic", "gather",
      "gauge", "gender", "general", "genius", "gentle", "genuine", "gesture", "ghost",
      "giant", "gifted", "ginger", "given", "glance", "glass", "global", "glory",
      "glove", "golden", "govern", "grace", "grade", "grain", "grand", "grant",
      "grape", "graph", "grasp", "grass", "grave", "great", "green", "greet",
      "grief", "grill", "grind", "gross", "ground", "group", "growth", "guard",
    ];

    const outOfCategoryStsTerms = [
      "Bash", "Strike", "Defend", "Neutralize", "Survivor", "Zap", "Dualcast",
      "Eruption", "Vigilance", "Pommel Strike", "Twin Strike", "Perfected Strike",
      "Whirlwind", "Bludgeon", "Fiend Fire", "Immolate", "Demon Form", "Barricade",
      "Juggernaut", "Corruption", "Dark Embrace", "Feel No Pain", "Catalyst",
      "Noxious Fumes", "Footwork", "Wraith Form", "After Image", "Blade Dance",
      "Cloak and Dagger", "Echo Form", "Electrodynamics", "Biased Cognition",
      "Creative AI", "Meteor Strike", "Hyperbeam", "All For One", "Fire Potion",
      "Block Potion", "Dexterity Potion", "Strength Potion", "Cultist Potion",
      "Fruit Juice", "Fairy in a Bottle", "Entropic Brew", "Gamblers Brew",
      "Smoke Bomb", "Gremlin Nob", "Lagavulin", "Three Sentries", "Book of Stabbing",
      "Gremlin Leader", "Taskmaster", "Giant Head", "Nemesis", "Reptomancer",
      "Jaw Worm", "Cultist", "Fungi Beast", "Byrd", "Chosen", "Shelled Parasite",
      "Snecko", "Writhing Mass", "Spire Growth", "Transient",
    ];

    const adversarialInputs = [...commonEnglishWords, ...outOfCategoryStsTerms];
    expect(adversarialInputs.length).toBeGreaterThanOrEqual(550);

    const falsePositives: Array<{ input: string; result: unknown }> = [];
    for (const term of adversarialInputs) {
      const res = matchGuess(term, dict);
      if (res.kind !== "no_match") {
        falsePositives.push({ input: term, result: res });
      }
    }

    expect(falsePositives).toEqual([]);
  });
});
