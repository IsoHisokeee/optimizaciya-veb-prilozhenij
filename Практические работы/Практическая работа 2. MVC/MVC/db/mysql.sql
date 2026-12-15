CREATE DATABASE mvc_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE mvc_demo;
CREATE TABLE articles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
SOURCE db/seed.sql;
