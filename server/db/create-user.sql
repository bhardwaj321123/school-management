-- Run once as the MySQL root user. It matches the defaults in .env.example.
-- The password is for local development only.
-- Each school has its own database, such as school_school1. The \_ means a real underscore.
CREATE USER IF NOT EXISTS 'school'@'%' IDENTIFIED BY 'school';
GRANT ALL PRIVILEGES ON `school\_%`.* TO 'school'@'%';
