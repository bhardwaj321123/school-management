-- Uploaded files, for hosts that lose their disk at every restart (STORE_FILES=database, see src/fileStore.js).
-- A file is cut into parts, because databases limit the size of one row.
CREATE TABLE IF NOT EXISTS files (
  name VARCHAR(100) PRIMARY KEY,
  size INT NOT NULL
);

CREATE TABLE IF NOT EXISTS file_parts (
  name VARCHAR(100) NOT NULL,
  part INT NOT NULL,
  data MEDIUMBLOB NOT NULL,
  PRIMARY KEY (name, part)
);
