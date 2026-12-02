const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const BOOK_CODES: Record<string, string> = {
  "Genesis": "GEN", "Exodus": "EXO", "Leviticus": "LEV", "Numbers": "NUM",
  "Deuteronomy": "DEU", "Joshua": "JOS", "Judges": "JDG", "Ruth": "RUT",
  "1 Samuel": "1SA", "2 Samuel": "2SA", "1 Kings": "1KI", "2 Kings": "2KI",
  "1 Chronicles": "1CH", "2 Chronicles": "2CH", "Ezra": "EZR", "Nehemiah": "NEH",
  "Esther": "EST", "Job": "JOB", "Psalms": "PSA", "Proverbs": "PRO",
  "Ecclesiastes": "ECC", "Song of Solomon": "SNG", "Isaiah": "ISA", "Jeremiah": "JER",
  "Lamentations": "LAM", "Ezekiel": "EZK", "Daniel": "DAN", "Hosea": "HOS",
  "Joel": "JOL", "Amos": "AMO", "Obadiah": "OBA", "Jonah": "JON", "Micah": "MIC",
  "Nahum": "NAM", "Habakkuk": "HAB", "Zephaniah": "ZEP", "Haggai": "HAG",
  "Zechariah": "ZEC", "Malachi": "MAL", "Matthew": "MAT", "Mark": "MRK",
  "Luke": "LUK", "John": "JHN", "Acts": "ACT", "Romans": "ROM",
  "1 Corinthians": "1CO", "2 Corinthians": "2CO", "Galatians": "GAL",
  "Ephesians": "EPH", "Philippians": "PHP", "Colossians": "COL",
  "1 Thessalonians": "1TH", "2 Thessalonians": "2TH", "1 Timothy": "1TI",
  "2 Timothy": "2TI", "Titus": "TIT", "Philemon": "PHM", "Hebrews": "HEB",
  "James": "JAS", "1 Peter": "1PE", "2 Peter": "2PE", "1 John": "1JN",
  "2 John": "2JN", "3 John": "3JN", "Jude": "JUD", "Revelation": "REV",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ success: false, error: "Method not allowed." }, 405);
  }

  try {
    const body = await req.json();
    const version = typeof body.version === "string" ? body.version.toUpperCase() : "";
    let book = typeof body.book === "string" ? body.book.trim() : "";
    let chapter = Number(body.chapter);
    let verse = Number(body.verse);
    let endVerse = body.endVerse == null || body.endVerse === "" ? null : Number(body.endVerse);

    if (body.action === "reference") {
      const input = typeof body.reference === "string" ? body.reference.trim() : "";
      const aliases: Record<string, string> = {
        "psalm": "Psalms",
        "song of songs": "Song of Solomon",
      };
      const matchedInput = Object.keys({ ...BOOK_CODES, ...aliases })
        .sort((a, b) => b.length - a.length)
        .find((name) => input.toLowerCase().startsWith(`${name.toLowerCase()} `));
      const passageMatch = matchedInput
        ? input.slice(matchedInput.length).trim().match(/^(\d+):(\d+)(?:[-–](\d+))?$/)
        : null;
      if (!matchedInput || !passageMatch) {
        return jsonResponse({
          success: false,
          error: "Enter a full verse reference, such as John 3:16 or Psalm 23:1-4.",
        }, 400);
      }
      book = aliases[matchedInput.toLowerCase()] || matchedInput;
      chapter = Number(passageMatch[1]);
      verse = Number(passageMatch[2]);
      endVerse = passageMatch[3] ? Number(passageMatch[3]) : null;
    }

    if (!BOOK_CODES[book]) {
      return jsonResponse({ success: false, error: "Choose a valid Bible book." }, 400);
    }
    if (!Number.isInteger(chapter) || chapter < 1 || !Number.isInteger(verse) || verse < 1) {
      return jsonResponse({ success: false, error: "Chapter and verse must be positive whole numbers." }, 400);
    }
    if (endVerse !== null && (!Number.isInteger(endVerse) || endVerse < verse || endVerse > 200)) {
      return jsonResponse({ success: false, error: "The ending verse must be between the starting verse and 200." }, 400);
    }
    if (!["KJV", "NIV", "ESV"].includes(version)) {
      return jsonResponse({ success: false, error: "The selected Bible translation is not supported." }, 400);
    }

    const versePart = endVerse === null ? `${verse}` : `${verse}-${endVerse}`;
    const reference = `${book} ${chapter}:${versePart}`;

    if (version === "KJV") {
      const url = new URL(`https://bible-api.com/${encodeURIComponent(reference)}`);
      url.searchParams.set("translation", "kjv");
      const response = await fetch(url);
      const result = await response.json();
      if (!response.ok) {
        return jsonResponse({ success: false, error: result.error || "Could not fetch this KJV passage." }, response.status);
      }
      const text = typeof result.text === "string"
        ? result.text.trim()
        : Array.isArray(result.verses)
          ? result.verses.map((item: { text?: string }) => item.text || "").join(" ").trim()
          : "";
      if (!text) {
        return jsonResponse({ success: false, error: "No scripture was found for that reference." }, 404);
      }
      return jsonResponse({
        success: true,
        reference: result.reference || reference,
        text,
        version,
        copyright: typeof result.copyright === "string" ? result.copyright : "",
      });
    }

    const apiKey = Deno.env.get("BIBLE_API_KEY");
    const bibleId = Deno.env.get(`BIBLE_API_ID_${version}`);
    if (!apiKey || !bibleId) {
      return jsonResponse({
        success: false,
        error: `${version} is not configured. Set BIBLE_API_KEY and BIBLE_API_ID_${version} from your licensed API.Bible account.`,
      }, 503);
    }

    const code = BOOK_CODES[book];
    const passageId = `${code}.${chapter}.${verse}${endVerse === null ? "" : `-${code}.${chapter}.${endVerse}`}`;
    const url = new URL(`https://api.scripture.api.bible/v1/bibles/${encodeURIComponent(bibleId)}/passages/${encodeURIComponent(passageId)}`);
    url.searchParams.set("content-type", "text");
    url.searchParams.set("include-verse-numbers", "false");
    url.searchParams.set("include-titles", "false");
    url.searchParams.set("include-chapter-numbers", "false");

    const response = await fetch(url, { headers: { "api-key": apiKey } });
    const result = await response.json();
    if (!response.ok) {
      const message = result.message || result.error || `API.Bible request failed (${response.status}).`;
      return jsonResponse({ success: false, error: message }, response.status);
    }
    const text = typeof result.data?.content === "string" ? result.data.content.trim() : "";
    if (!text) {
      return jsonResponse({ success: false, error: "No scripture was returned for that reference." }, 404);
    }
    return jsonResponse({
      success: true,
      reference: result.data.reference || reference,
      text,
      version,
      copyright: typeof result.data.copyright === "string" ? result.data.copyright : "",
    });
  } catch (error) {
    console.error("Bible passage lookup failed:", error);
    return jsonResponse({
      success: false,
      error: error instanceof Error ? error.message : "Could not fetch the Bible passage.",
    }, 500);
  }
});
