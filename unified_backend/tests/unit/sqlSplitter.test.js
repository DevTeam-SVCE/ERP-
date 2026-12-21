const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { splitSqlStatements } = require('../../src/utils/sqlSplitter');

test('splits simple statements and trims them', () => {
  assert.deepEqual(
    splitSqlStatements('SELECT 1;\n  SELECT 2 ;\nSELECT 3'),
    ['SELECT 1', 'SELECT 2', 'SELECT 3'],
  );
});

test('nested $fn$ inside DO $$ … $$ stays one statement (z_013 regression)', () => {
  const sql = `
DO $$
BEGIN
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION f() RETURNS trigger AS $body$
    BEGIN
      RAISE EXCEPTION 'x; y';
      RETURN NEW;
    END;
    $body$ LANGUAGE plpgsql
  $fn$;
END;
$$;
SELECT 2;`;
  const out = splitSqlStatements(sql);
  assert.equal(out.length, 2);
  assert.ok(out[0].startsWith('DO $$'));
  assert.ok(out[0].endsWith('$$'));
  assert.ok(out[0].includes('$fn$;\nEND;'));
  assert.equal(out[1], 'SELECT 2');
});

test('a lone $ inside $$ does not close the quote', () => {
  const sql = "DO $$ BEGIN RAISE NOTICE 'cost: $5; tax: $'; PERFORM 1; END $$; SELECT 1;";
  const out = splitSqlStatements(sql);
  assert.deepEqual(out, [
    "DO $$ BEGIN RAISE NOTICE 'cost: $5; tax: $'; PERFORM 1; END $$",
    'SELECT 1',
  ]);
});

test('$body$ function bodies with ; inside', () => {
  const sql = `CREATE FUNCTION g() RETURNS int AS $body$
BEGIN
  PERFORM 1; PERFORM 2;
  RETURN 3;
END;
$body$ LANGUAGE plpgsql;
CREATE TRIGGER t AFTER INSERT ON x FOR EACH ROW EXECUTE FUNCTION g();`;
  const out = splitSqlStatements(sql);
  assert.equal(out.length, 2);
  assert.ok(out[0].endsWith('LANGUAGE plpgsql'));
  assert.ok(out[1].startsWith('CREATE TRIGGER'));
});

test('a different tag inside a dollar body does not close it', () => {
  const out = splitSqlStatements('SELECT $a$ x $b$ ; $b$ y $a$; SELECT 1;');
  assert.deepEqual(out, ['SELECT $a$ x $b$ ; $b$ y $a$', 'SELECT 1']);
});

test('strings containing ; and $ do not split or open a dollar quote', () => {
  const sql = "INSERT INTO t VALUES ('a;b', '$$', '$x$ ; '); SELECT 1;";
  assert.deepEqual(splitSqlStatements(sql), [
    "INSERT INTO t VALUES ('a;b', '$$', '$x$ ; ')",
    'SELECT 1',
  ]);
});

test("'' escaped quotes inside strings", () => {
  const sql = "SELECT 'it''s; fine', ''''; SELECT 'x''';";
  assert.deepEqual(splitSqlStatements(sql), ["SELECT 'it''s; fine', ''''", "SELECT 'x'''"]);
});

test("E'' strings honour backslash escapes, plain strings do not", () => {
  assert.deepEqual(splitSqlStatements("SELECT E'a\\'; b'; SELECT 2;"), ["SELECT E'a\\'; b'", 'SELECT 2']);
  // In a standard string a backslash is literal, so the quote after it closes the string.
  assert.deepEqual(splitSqlStatements("SELECT 'a\\'; SELECT 2;"), ["SELECT 'a\\'", 'SELECT 2']);
  // An identifier ending in e is not an E-string prefix.
  assert.deepEqual(splitSqlStatements("SELECT name'x\\'; SELECT 2;"), ["SELECT name'x\\'", 'SELECT 2']);
});

test('-- comments containing ; and $$ do not split or open quotes', () => {
  const sql = `-- header; with $$ dollar
SELECT 1; -- trailing; comment $tag$
SELECT 2 -- inline; comment
;
-- only a comment at the end;`;
  const out = splitSqlStatements(sql);
  assert.equal(out.length, 2);
  assert.ok(out[0].endsWith('SELECT 1'));
  assert.ok(out[1].startsWith('-- trailing; comment $tag$'));
  assert.ok(out[1].includes('SELECT 2'));
});

test('/* */ comments (including nested) containing ; and $ do not split', () => {
  const sql = '/* a; $$ /* nested; */ still comment; */ SELECT 1; SELECT /* x; */ 2;';
  const out = splitSqlStatements(sql);
  assert.equal(out.length, 2);
  assert.ok(out[0].endsWith('SELECT 1'));
  assert.equal(out[1], 'SELECT /* x; */ 2');
});

test('comment-only segments are dropped', () => {
  assert.deepEqual(splitSqlStatements('-- a;\n/* b; */\n;;  ;'), []);
});

test('double-quoted identifiers containing ; and $', () => {
  assert.deepEqual(splitSqlStatements('SELECT 1 AS "a;b$$""c"; SELECT 2;'), ['SELECT 1 AS "a;b$$""c"', 'SELECT 2']);
});

test('$1 parameters and identifiers containing $ do not open dollar quotes', () => {
  assert.deepEqual(splitSqlStatements('SELECT $1; SELECT foo$bar$ FROM t; SELECT 3;'), [
    'SELECT $1',
    'SELECT foo$bar$ FROM t',
    'SELECT 3',
  ]);
});

test('unterminated dollar quote swallows the rest (PostgreSQL reports the error)', () => {
  const out = splitSqlStatements('SELECT 1; DO $$ BEGIN; END; SELECT 2;');
  assert.deepEqual(out, ['SELECT 1', 'DO $$ BEGIN; END; SELECT 2;']);
});

test('every repository SQL file splits into balanced statements', () => {
  const root = path.join(__dirname, '..', '..', '..');
  const dirs = [path.join(root, 'database'), path.join(root, 'database', 'migrations'),
    path.join(root, 'unified_backend', 'database', 'migrations')];
  for (const dir of dirs) {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql') && f !== 'erp_complete_backup.sql')) {
      const statements = splitSqlStatements(fs.readFileSync(path.join(dir, file), 'utf8'));
      for (const st of statements) {
        // Every $tag$ that opens must close in the same statement.
        const tags = st.replace(/--[^\n]*/g, '').match(/(?<![A-Za-z0-9_$])\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/g) || [];
        const counts = {};
        for (const t of tags) counts[t] = (counts[t] || 0) + 1;
        const outer = tags[0];
        if (outer) {
          assert.ok(counts[outer] % 2 === 0,
            `${file}: statement with ${outer} looks unbalanced:\n${st.slice(0, 200)}`);
        }
      }
    }
  }
});
