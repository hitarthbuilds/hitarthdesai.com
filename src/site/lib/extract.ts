/*
  A browser sketch of the idea behind confident-extract: repair almost-JSON deterministically,
  keep a trace of what had to be fixed, and score how clean the input was. No model call.
  This is not the library. The library is Python: pip install confident-extract
*/

export type ExtractResult = {
  ok: boolean;
  data: unknown;
  trace: string[];
  score: number;
  label: "high" | "medium" | "low" | "failed";
  error?: string;
};

/* How much each kind of repair costs the confidence score. */
const PENALTY: Record<string, number> = {
  strip_code_fence: 0.02,
  extract_from_prose: 0.05,
  strip_comments: 0.04,
  remove_trailing_commas: 0.04,
  normalize_quotes: 0.06,
  quote_bare_keys: 0.07,
  python_literals: 0.05,
  quote_bare_values: 0.15,
  close_truncated: 0.3,
};

const LITERALS: Record<string, string> = { True: "true", False: "false", None: "null", NaN: "null", undefined: "null", true: "true", false: "false", null: "null" };

function tryParse(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/* Index of the bracket that closes the one at `start`, skipping anything inside strings. */
function matchingEnd(body: string, start: number): number {
  let depth = 0;
  let q: string | null = null;
  for (let i = start; i < body.length; i++) {
    const c = body[i];
    if (q) {
      if (c === "\\") i++;
      else if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'") q = c;
    else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function repairSyntax(body: string, mark: (name: string) => void): string {
  let out = "";
  const stack: string[] = [];
  const n = body.length;
  let i = 0;

  while (i < n) {
    const c = body[i];

    // a string, in either kind of quote
    if (c === '"' || c === "'") {
      const q = c;
      let j = i + 1;
      let str = "";
      let closed = false;
      while (j < n) {
        const d = body[j];
        if (d === "\\" && j + 1 < n) {
          str += q === "'" && body[j + 1] === "'" ? "'" : d + body[j + 1];
          j += 2;
          continue;
        }
        if (d === q) {
          closed = true;
          j++;
          break;
        }
        if (d === '"') str += '\\"';
        else if (d === "\n") str += "\\n";
        else str += d;
        j++;
      }
      if (q === "'") mark("normalize_quotes");
      if (!closed) mark("close_truncated");
      out += '"' + str + '"';
      i = j;
      continue;
    }

    if (c === "/" && body[i + 1] === "/") {
      mark("strip_comments");
      while (i < n && body[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && body[i + 1] === "*") {
      mark("strip_comments");
      const e = body.indexOf("*/", i + 2);
      i = e === -1 ? n : e + 2;
      continue;
    }
    if (c === "#") {
      mark("strip_comments");
      while (i < n && body[i] !== "\n") i++;
      continue;
    }

    if (c === "{" || c === "[") {
      stack.push(c);
      out += c;
      i++;
      continue;
    }
    if (c === "}" || c === "]") {
      const trimmed = out.replace(/,\s*$/, "");
      if (trimmed !== out) {
        mark("remove_trailing_commas");
        out = trimmed;
      }
      stack.pop();
      out += c;
      i++;
      continue;
    }

    // a bare word: key, literal or unquoted value
    if (/[A-Za-z_$]/.test(c)) {
      let k = i;
      while (k < n && /[\w$.-]/.test(body[k])) k++;
      const word = body.slice(i, k);
      let m = k;
      while (m < n && /\s/.test(body[m])) m++;
      if (body[m] === ":" && stack[stack.length - 1] === "{") {
        mark("quote_bare_keys");
        out += '"' + word + '"';
      } else if (Object.prototype.hasOwnProperty.call(LITERALS, word)) {
        if (LITERALS[word] !== word) mark("python_literals");
        out += LITERALS[word];
      } else {
        mark("quote_bare_values");
        out += '"' + word + '"';
      }
      i = k;
      continue;
    }

    out += c;
    i++;
  }

  // cut off mid-stream: close what is open
  if (stack.length) {
    mark("close_truncated");
    out = out.replace(/[,:\s]+$/, "");
    if (/[{,]\s*"[^"]*"$/.test(out) && stack[stack.length - 1] === "{") out += ": null"; // a key with no value
    while (stack.length) out += stack.pop() === "{" ? "}" : "]";
  }
  return out;
}

export function extract(input: string): ExtractResult {
  const trace: string[] = [];
  const mark = (name: string) => {
    if (!trace.includes(name)) trace.push(name);
  };
  const text = String(input ?? "").trim();
  if (!text) return { ok: false, data: null, trace: [], score: 0, label: "failed", error: "Nothing to extract yet. Paste some model output." };

  const direct = tryParse(text);
  if (direct.ok && direct.value !== null && typeof direct.value === "object") return { ok: true, data: direct.value, trace: [], score: 1, label: "high" };

  let body = text;
  const fence = body.match(/```[a-zA-Z]*\s*([\s\S]*?)(```|$)/);
  if (fence && /[[{]/.test(fence[1])) {
    body = fence[1];
    mark("strip_code_fence");
    if (text.replace(fence[0], "").trim()) mark("extract_from_prose");
  }

  const start = body.search(/[[{]/);
  if (start === -1) return { ok: false, data: null, trace, score: 0, label: "failed", error: "No object or array found in this text." };
  const end = matchingEnd(body, start); // -1 when the structure never closes
  if (body.slice(0, start).trim() || (end !== -1 && body.slice(end + 1).trim())) mark("extract_from_prose");
  body = end !== -1 ? body.slice(start, end + 1) : body.slice(start);

  const parsed = tryParse(repairSyntax(body, mark));
  if (!parsed.ok) {
    return { ok: false, data: null, trace, score: 0, label: "failed", error: `Could not repair this deterministically (${parsed.error}). This is the record you would route to a retry or a human.` };
  }

  let score = 1;
  trace.forEach((t) => (score -= PENALTY[t] ?? 0.05));
  score = Math.max(0.05, Math.round(score * 100) / 100);
  return { ok: true, data: parsed.value, trace, score, label: score >= 0.85 ? "high" : score >= 0.6 ? "medium" : "low" };
}

export const samples: Record<string, { label: string; text: string }> = {
  chatty: {
    label: "Chatty model",
    text: "Sure! Here is the invoice you asked for:\n\n```json\n{\n  'invoice_id': 'INV-2041',\n  vendor: \"Acme Traders\",\n  total: 18450.50,   // rupees, GST included\n  'paid': True,\n  notes: None,\n  \"line_items\": [\n    {'sku': 'A-17', 'qty': 3,},\n    {'sku': 'B-02', 'qty': 1,},\n  ],\n}\n```\n\nLet me know if you need anything else.",
  },
  python: {
    label: "Python dict",
    text: "{'invoice_id': 'INV-2042', 'vendor': 'Northwind', 'total': 990.0, 'paid': False, 'due': None, 'tags': ['net-30', 'priority',]}",
  },
  cut: {
    label: "Cut off mid-stream",
    text: '{"invoice_id": "INV-2043", "vendor": "Globex", "line_items": [{"sku": "C-9", "qty": 12}, {"sku": "D-1", "qty',
  },
  clean: {
    label: "Already clean",
    text: '{\n  "invoice_id": "INV-2044",\n  "vendor": "Initech",\n  "total": 4200,\n  "paid": true\n}',
  },
};
