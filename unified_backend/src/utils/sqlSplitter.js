/**
 * Split a PostgreSQL script into individual statements.
 *
 * Used by dbBootstrap to run schema / migration / seed files statement by
 * statement through node-pg. It understands the parts of PostgreSQL's lexer
 * that can contain a `;` which must NOT end a statement:
 *
 *   - single-quoted strings, with '' escapes          'it''s; fine'
 *   - escape strings, with backslash escapes            E'a\'; b'
 *   - double-quoted identifiers, with "" escapes        "weird;name"
 *   - dollar-quoted bodies, closed only by the exact
 *     same tag (so $fn$ … $fn$ can nest inside $$ … $$) DO $$ … $fn$ … $fn$ … $$
 *   - -- line comments and nested block comments      /* a; /* b; *\/ *\/
 *
 * A `$` that is part of an identifier (foo$bar) or a positional parameter
 * ($1) never opens a dollar quote. Statements consisting only of comments
 * and whitespace are dropped. Unterminated quotes/comments swallow the rest
 * of the input into the current statement, so PostgreSQL reports the real
 * syntax error instead of the splitter silently mangling the script.
 */

// PostgreSQL identifier characters (letters, digits, _, $ and any non-ASCII).
const IDENT_CHAR = /[A-Za-z0-9_$\u0080-\uffff]/;
// A dollar-quote tag: $$ or $tag$ where tag starts with a letter/_ (not a digit).
const DOLLAR_TAG = /\$(?:[A-Za-z_\u0080-\uffff][A-Za-z0-9_\u0080-\uffff]*)?\$/y;

function isIdentChar(ch) {
  return ch !== undefined && IDENT_CHAR.test(ch);
}

/** Index just past the end of a '…' string starting at `i` (the quote). */
function skipSingleQuoted(sql, i, backslashEscapes) {
  let j = i + 1;
  while (j < sql.length) {
    const ch = sql[j];
    if (backslashEscapes && ch === '\\') {
      j += 2;
      continue;
    }
    if (ch === "'") {
      if (sql[j + 1] === "'") {
        j += 2;
        continue;
      }
      return j + 1;
    }
    j += 1;
  }
  return sql.length;
}

/** Index just past the end of a "…" identifier starting at `i`. */
function skipDoubleQuoted(sql, i) {
  let j = i + 1;
  while (j < sql.length) {
    if (sql[j] === '"') {
      if (sql[j + 1] === '"') {
        j += 2;
        continue;
      }
      return j + 1;
    }
    j += 1;
  }
  return sql.length;
}

/** Index just past the end of a (possibly nested) block comment at `i`. */
function skipBlockComment(sql, i) {
  let depth = 1;
  let j = i + 2;
  while (j < sql.length && depth > 0) {
    if (sql[j] === '/' && sql[j + 1] === '*') {
      depth += 1;
      j += 2;
    } else if (sql[j] === '*' && sql[j + 1] === '/') {
      depth -= 1;
      j += 2;
    } else {
      j += 1;
    }
  }
  return j;
}

function splitSqlStatements(sql) {
  const statements = [];
  let segmentStart = 0;
  let hasCode = false; // segment contains something other than comments/whitespace
  let i = 0;

  const pushSegment = (end) => {
    if (hasCode) {
      const statement = sql.slice(segmentStart, end).trim();
      if (statement) statements.push(statement);
    }
    hasCode = false;
  };

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (ch === '-' && next === '-') {
      const eol = sql.indexOf('\n', i);
      i = eol === -1 ? sql.length : eol + 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      i = skipBlockComment(sql, i);
      continue;
    }

    if (ch === ';') {
      pushSegment(i);
      i += 1;
      segmentStart = i;
      continue;
    }

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    hasCode = true;

    if (ch === "'") {
      // E'…' / e'…' strings use backslash escapes; the E must be its own token.
      const prev = sql[i - 1];
      const escapeString = (prev === 'E' || prev === 'e') && !isIdentChar(sql[i - 2]);
      i = skipSingleQuoted(sql, i, escapeString);
      continue;
    }

    if (ch === '"') {
      i = skipDoubleQuoted(sql, i);
      continue;
    }

    if (ch === '$' && !isIdentChar(sql[i - 1])) {
      DOLLAR_TAG.lastIndex = i;
      const match = DOLLAR_TAG.exec(sql);
      if (match) {
        const tag = match[0];
        const close = sql.indexOf(tag, i + tag.length);
        i = close === -1 ? sql.length : close + tag.length;
        continue;
      }
    }

    i += 1;
  }

  pushSegment(sql.length);
  return statements;
}

module.exports = { splitSqlStatements };
