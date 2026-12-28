-- One row per student and fee. Asking a whole class for a fee adds one row for each student,
-- so a discount or a change of class only touches that student.
CREATE TABLE IF NOT EXISTS fee_dues (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  student_id      INT NOT NULL,
  title           VARCHAR(100) NOT NULL,
  amount          DECIMAL(10, 2) NOT NULL,
  discount        DECIMAL(10, 2) NOT NULL DEFAULT 0,
  discount_reason VARCHAR(200) NULL,
  due_date        DATE NOT NULL,
  created_by      INT NOT NULL,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY asked_once (student_id, title), -- pressing the button twice does not ask for the money twice
  FOREIGN KEY (student_id) REFERENCES users(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- A log like salary_payments: rows are only ever added, and a mistake is fixed with a negative row.
-- The id is also the number on the receipt.
CREATE TABLE IF NOT EXISTS fee_payments (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  due_id      INT NOT NULL,
  amount      DECIMAL(10, 2) NOT NULL,
  paid_on     DATE NOT NULL,
  method      ENUM('cash', 'upi', 'card', 'bank', 'cheque') NOT NULL,
  note        VARCHAR(200) NULL, -- such as the number of the cheque or UPI payment
  recorded_by INT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (due_id)      REFERENCES fee_dues(id),
  FOREIGN KEY (recorded_by) REFERENCES users(id)
);
