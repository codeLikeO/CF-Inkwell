-- Normalize the single-JSON-blob library into per-book / per-chapter rows.
-- The legacy table is kept for rollback; the API no longer reads it.

ALTER TABLE books RENAME TO legacy_books;

CREATE TABLE books (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  genre TEXT,
  description TEXT NOT NULL DEFAULT '',
  cover_style TEXT NOT NULL DEFAULT 'ink',
  target_words INTEGER,
  position INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE chapters (
  book_id INTEGER NOT NULL,
  id INTEGER NOT NULL,
  position INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  word_count INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (book_id, id)
);

CREATE INDEX chapters_order ON chapters(book_id, position, id);

CREATE TABLE chapter_snapshots (
  id TEXT PRIMARY KEY,
  book_id INTEGER NOT NULL,
  chapter_id INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX snapshots_chapter ON chapter_snapshots(book_id, chapter_id, created_at DESC);

INSERT INTO books (id, title, subtitle, author, genre, description, cover_style, target_words, position, revision, created_at, updated_at)
SELECT
  l.id,
  COALESCE(json_extract(l.data, '$.title'), ''),
  COALESCE(json_extract(l.data, '$.subtitle'), ''),
  COALESCE(json_extract(l.data, '$.author'), ''),
  json_extract(l.data, '$.genre'),
  COALESCE(json_extract(l.data, '$.description'), ''),
  COALESCE(json_extract(l.data, '$.coverStyle'), 'ink'),
  json_extract(l.data, '$.targetWords'),
  l.position,
  0,
  CAST(strftime('%s', 'now') AS INTEGER),
  CAST(strftime('%s', 'now') AS INTEGER)
FROM legacy_books l;

INSERT INTO chapters (book_id, id, position, title, content, status, word_count, revision, updated_at)
SELECT
  l.id,
  CAST(json_extract(ch.value, '$.id') AS INTEGER),
  CAST(ch.key AS INTEGER),
  COALESCE(json_extract(ch.value, '$.title'), ''),
  COALESCE(json_extract(ch.value, '$.content'), ''),
  CASE WHEN json_extract(ch.value, '$.status') IN ('draft', 'revising', 'final')
       THEN json_extract(ch.value, '$.status') ELSE 'draft' END,
  length(replace(replace(replace(replace(COALESCE(json_extract(ch.value, '$.content'), ''), ' ', ''), char(10), ''), char(13), ''), char(9), '')),
  0,
  CAST(strftime('%s', 'now') AS INTEGER)
FROM legacy_books l, json_each(l.data, '$.chapters') ch
WHERE CAST(json_extract(ch.value, '$.id') AS INTEGER) > 0;

INSERT OR IGNORE INTO chapter_snapshots (id, book_id, chapter_id, label, note, content, created_at)
SELECT
  'legacy-' || l.id || '-' || json_extract(ch.value, '$.id') || '-' || r.key,
  l.id,
  CAST(json_extract(ch.value, '$.id') AS INTEGER),
  COALESCE(json_extract(r.value, '$.label'), ''),
  COALESCE(json_extract(r.value, '$.note'), ''),
  COALESCE(json_extract(r.value, '$.content'), ''),
  CAST(strftime('%s', 'now') AS INTEGER)
FROM legacy_books l, json_each(l.data, '$.chapters') ch, json_each(ch.value, '$.revisions') r
WHERE CAST(json_extract(ch.value, '$.id') AS INTEGER) > 0
-- 旧数据里 revisions[0] 是最新快照。倒序插入，使 rowid 最大的恰是最新一条，
-- 与在线快照的读取顺序（created_at DESC, rowid DESC）保持一致。
ORDER BY l.id, ch.key, r.key DESC;
