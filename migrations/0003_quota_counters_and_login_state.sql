-- Per-book byte counters maintained by triggers, so saves no longer rescan
-- every chapter and snapshot. Plus the last successful login IP hash, used to
-- keep the sole account reachable when the global failure bucket is flooded.

CREATE TABLE book_totals (
  book_id INTEGER PRIMARY KEY,
  bytes INTEGER NOT NULL DEFAULT 0
);

INSERT INTO book_totals (book_id, bytes)
SELECT b.id,
  COALESCE((SELECT SUM(length(CAST(content AS BLOB))) FROM chapters WHERE book_id = b.id), 0) +
  COALESCE((SELECT SUM(length(CAST(content AS BLOB))) FROM chapter_snapshots WHERE book_id = b.id), 0)
FROM books b;

CREATE TRIGGER books_totals_insert AFTER INSERT ON books BEGIN
  INSERT OR IGNORE INTO book_totals (book_id, bytes) VALUES (NEW.id, 0);
END;

CREATE TRIGGER books_totals_delete AFTER DELETE ON books BEGIN
  DELETE FROM book_totals WHERE book_id = OLD.id;
END;

CREATE TRIGGER chapters_totals_insert AFTER INSERT ON chapters BEGIN
  UPDATE book_totals SET bytes = bytes + length(CAST(NEW.content AS BLOB)) WHERE book_id = NEW.book_id;
END;

CREATE TRIGGER chapters_totals_update AFTER UPDATE OF content ON chapters BEGIN
  UPDATE book_totals SET bytes = bytes + length(CAST(NEW.content AS BLOB)) - length(CAST(OLD.content AS BLOB)) WHERE book_id = NEW.book_id;
END;

CREATE TRIGGER chapters_totals_delete AFTER DELETE ON chapters BEGIN
  UPDATE book_totals SET bytes = bytes - length(CAST(OLD.content AS BLOB)) WHERE book_id = OLD.book_id;
END;

CREATE TRIGGER snapshots_totals_insert AFTER INSERT ON chapter_snapshots BEGIN
  UPDATE book_totals SET bytes = bytes + length(CAST(NEW.content AS BLOB)) WHERE book_id = NEW.book_id;
END;

CREATE TRIGGER snapshots_totals_delete AFTER DELETE ON chapter_snapshots BEGIN
  UPDATE book_totals SET bytes = bytes - length(CAST(OLD.content AS BLOB)) WHERE book_id = OLD.book_id;
END;

CREATE TABLE login_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  last_ip_hash TEXT NOT NULL DEFAULT ''
);
INSERT INTO login_state (id) VALUES (1);
