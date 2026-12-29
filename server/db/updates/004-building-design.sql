-- What the admin chose in the building editor, as JSON. NULL means the building as it came.
ALTER TABLE school ADD COLUMN design VARCHAR(600) NULL;
