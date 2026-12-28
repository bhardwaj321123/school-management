-- Schools that visitors start themselves are not shown in the public list. They are opened by their link.
ALTER TABLE school ADD COLUMN is_listed BOOLEAN NOT NULL DEFAULT TRUE;
