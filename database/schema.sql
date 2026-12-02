-- ====================================================================
-- Blink2Speak DBMS: Relational Database Schema (3NF)
-- Database Engine: MySQL 8.0+
-- ====================================================================

DROP DATABASE IF EXISTS blink2speak_db;
CREATE DATABASE blink2speak_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE blink2speak_db;

-- 1. User_Account Table (Central Authentication & RBAC)
CREATE TABLE User_Account (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('Patient', 'Caregiver', 'Doctor', 'Admin') NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. Hospital Table
CREATE TABLE Hospital (
    hospital_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    address VARCHAR(255) NOT NULL,
    contact VARCHAR(50) NOT NULL
) ENGINE=InnoDB;

-- 3. Patient Table
CREATE TABLE Patient (
    patient_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    age INT NOT NULL CHECK (age > 0 AND age <= 120),
    gender ENUM('Male', 'Female', 'Other') NOT NULL,
    condition_desc VARCHAR(150) NOT NULL,
    severity_level ENUM('Mild', 'Moderate', 'Severe', 'Critical') NOT NULL,
    clinical_notes TEXT NULL,
    hospital_id INT NOT NULL,
    admission_date DATE NOT NULL,
    FOREIGN KEY (user_id) REFERENCES User_Account(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (hospital_id) REFERENCES Hospital(hospital_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 4. Caregiver Table
CREATE TABLE Caregiver (
    caregiver_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(30) NOT NULL,
    relation VARCHAR(50) NOT NULL,
    shift ENUM('Day', 'Night', 'Rotating', 'On-Call') NOT NULL DEFAULT 'Day',
    FOREIGN KEY (user_id) REFERENCES User_Account(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 5. Doctor Table
CREATE TABLE Doctor (
    doctor_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNIQUE NOT NULL,
    name VARCHAR(100) NOT NULL,
    specialization VARCHAR(100) NOT NULL,
    hospital_id INT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES User_Account(user_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (hospital_id) REFERENCES Hospital(hospital_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 6. Patient_Caregiver_Assignment Table (Many-to-Many Bridge)
CREATE TABLE Patient_Caregiver_Assignment (
    patient_id INT NOT NULL,
    caregiver_id INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    PRIMARY KEY (patient_id, caregiver_id, start_date),
    FOREIGN KEY (patient_id) REFERENCES Patient(patient_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (caregiver_id) REFERENCES Caregiver(caregiver_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 7. Device Table
CREATE TABLE Device (
    device_id INT AUTO_INCREMENT PRIMARY KEY,
    camera_type VARCHAR(100) NOT NULL,
    patient_id INT NULL,
    status ENUM('Active', 'Standby', 'Calibrating', 'Maintenance') NOT NULL DEFAULT 'Active',
    last_calibrated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patient_id) REFERENCES Patient(patient_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 8. Session Table
CREATE TABLE Session (
    session_id INT AUTO_INCREMENT PRIMARY KEY,
    patient_id INT NOT NULL,
    device_id INT NULL,
    start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    end_time TIMESTAMP NULL,
    accuracy DECIMAL(5,2) DEFAULT 0.00 CHECK (accuracy >= 0.00 AND accuracy <= 100.00),
    FOREIGN KEY (patient_id) REFERENCES Patient(patient_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (device_id) REFERENCES Device(device_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 9. Blink_Event Table
CREATE TABLE Blink_Event (
    event_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    duration_ms INT NOT NULL CHECK (duration_ms > 0),
    type ENUM('short', 'long', 'double') NOT NULL,
    FOREIGN KEY (session_id) REFERENCES Session(session_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 10. Morse_Code Table
CREATE TABLE Morse_Code (
    symbol CHAR(1) PRIMARY KEY,
    morse_pattern VARCHAR(10) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- 11. Message_Category Table
CREATE TABLE Message_Category (
    category_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;

-- 12. Saved_Message Table
CREATE TABLE Saved_Message (
    msg_id INT AUTO_INCREMENT PRIMARY KEY,
    patient_id INT NULL,
    category_id INT NOT NULL,
    text VARCHAR(255) NOT NULL,
    priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
    FOREIGN KEY (patient_id) REFERENCES Patient(patient_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (category_id) REFERENCES Message_Category(category_id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 13. Message_History Table
CREATE TABLE Message_History (
    history_id INT AUTO_INCREMENT PRIMARY KEY,
    session_id INT NULL,
    patient_id INT NOT NULL,
    message_text VARCHAR(500) NOT NULL,
    method ENUM('morse', 'predefined', 'letter-scan', 'tap') NOT NULL DEFAULT 'morse',
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    delivered_to VARCHAR(100) DEFAULT 'Caregiver Desk',
    FOREIGN KEY (session_id) REFERENCES Session(session_id)
        ON DELETE SET NULL ON UPDATE CASCADE,
    FOREIGN KEY (patient_id) REFERENCES Patient(patient_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 14. Alert Table
CREATE TABLE Alert (
    alert_id INT AUTO_INCREMENT PRIMARY KEY,
    patient_id INT NOT NULL,
    history_id INT NULL,
    severity ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'High',
    status ENUM('pending', 'acknowledged', 'resolved') NOT NULL DEFAULT 'pending',
    raised_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    acknowledged_by INT NULL,
    acknowledged_at TIMESTAMP NULL,
    FOREIGN KEY (patient_id) REFERENCES Patient(patient_id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY (history_id) REFERENCES Message_History(history_id)
        ON DELETE SET NULL ON UPDATE CASCADE,
    FOREIGN KEY (acknowledged_by) REFERENCES Caregiver(caregiver_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 15. User_Settings Table
CREATE TABLE User_Settings (
    patient_id INT PRIMARY KEY,
    blink_threshold DECIMAL(4,2) DEFAULT 0.20 CHECK (blink_threshold > 0.00 AND blink_threshold < 1.00),
    sensitivity INT DEFAULT 5 CHECK (sensitivity BETWEEN 1 AND 10),
    voice_type VARCHAR(50) DEFAULT 'calm',
    language VARCHAR(20) DEFAULT 'en-IN',
    speech_speed DECIMAL(3,2) DEFAULT 0.90 CHECK (speech_speed >= 0.20 AND speech_speed <= 2.50),
    FOREIGN KEY (patient_id) REFERENCES Patient(patient_id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 16. Audit_Log Table
CREATE TABLE Audit_Log (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    table_name VARCHAR(50) NOT NULL,
    action ENUM('INSERT', 'UPDATE', 'DELETE') NOT NULL,
    old_value JSON NULL,
    new_value JSON NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES User_Account(user_id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;
