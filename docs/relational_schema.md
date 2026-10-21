# Relational Schema Specification — Blink2Speak DBMS

Primary keys are marked with `(PK)`, foreign keys with `(FK)`, unique constraints with `(UK)`.

### 1. `User_Account`
- `user_id` (PK, INT, AUTO_INCREMENT)
- `username` (UK, VARCHAR(50), NOT NULL)
- `password_hash` (VARCHAR(255), NOT NULL)
- `role` (ENUM('Patient', 'Caregiver', 'Doctor', 'Admin'), NOT NULL)
- `created_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)

### 2. `Hospital`
- `hospital_id` (PK, INT, AUTO_INCREMENT)
- `name` (VARCHAR(120), NOT NULL)
- `address` (VARCHAR(255), NOT NULL)
- `contact` (VARCHAR(50), NOT NULL)

### 3. `Patient`
- `patient_id` (PK, INT, AUTO_INCREMENT)
- `user_id` (FK -> User_Account.user_id, UK, NOT NULL, ON DELETE CASCADE)
- `name` (VARCHAR(100), NOT NULL)
- `age` (INT, CHECK(age > 0 AND age <= 120))
- `gender` (ENUM('Male', 'Female', 'Other'), NOT NULL)
- `condition_desc` (VARCHAR(150), NOT NULL)
- `severity_level` (ENUM('Mild', 'Moderate', 'Severe', 'Critical'), NOT NULL)
- `hospital_id` (FK -> Hospital.hospital_id, INT, NOT NULL, ON DELETE RESTRICT)
- `admission_date` (DATE, NOT NULL)

### 4. `Caregiver`
- `caregiver_id` (PK, INT, AUTO_INCREMENT)
- `user_id` (FK -> User_Account.user_id, UK, NOT NULL, ON DELETE CASCADE)
- `name` (VARCHAR(100), NOT NULL)
- `phone` (VARCHAR(30), NOT NULL)
- `relation` (VARCHAR(50), NOT NULL)
- `shift` (ENUM('Day', 'Night', 'Rotating', 'On-Call'), DEFAULT 'Day')

### 5. `Doctor`
- `doctor_id` (PK, INT, AUTO_INCREMENT)
- `user_id` (FK -> User_Account.user_id, UK, NOT NULL, ON DELETE CASCADE)
- `name` (VARCHAR(100), NOT NULL)
- `specialization` (VARCHAR(100), NOT NULL)
- `hospital_id` (FK -> Hospital.hospital_id, INT, NOT NULL, ON DELETE RESTRICT)

### 6. `Patient_Caregiver_Assignment`
- `patient_id` (PK, FK -> Patient.patient_id, ON DELETE CASCADE)
- `caregiver_id` (PK, FK -> Caregiver.caregiver_id, ON DELETE CASCADE)
- `start_date` (PK, DATE, NOT NULL)
- `end_date` (DATE, NULL)

### 7. `Device`
- `device_id` (PK, INT, AUTO_INCREMENT)
- `camera_type` (VARCHAR(100), NOT NULL)
- `patient_id` (FK -> Patient.patient_id, NULLABLE, ON DELETE SET NULL)
- `status` (ENUM('Active', 'Standby', 'Calibrating', 'Maintenance'), DEFAULT 'Active')
- `last_calibrated` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)

### 8. `Session`
- `session_id` (PK, INT, AUTO_INCREMENT)
- `patient_id` (FK -> Patient.patient_id, NOT NULL, ON DELETE CASCADE)
- `device_id` (FK -> Device.device_id, NULLABLE, ON DELETE SET NULL)
- `start_time` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
- `end_time` (TIMESTAMP, NULLABLE)
- `accuracy` (DECIMAL(5,2), CHECK(accuracy BETWEEN 0 AND 100))

### 9. `Blink_Event`
- `event_id` (PK, INT, AUTO_INCREMENT)
- `session_id` (FK -> Session.session_id, NOT NULL, ON DELETE CASCADE)
- `timestamp` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
- `duration_ms` (INT, CHECK(duration_ms > 0))
- `type` (ENUM('short', 'long', 'double'), NOT NULL)

### 10. `Morse_Code`
- `symbol` (PK, CHAR(1))
- `morse_pattern` (UK, VARCHAR(10), NOT NULL)

### 11. `Message_Category`
- `category_id` (PK, INT, AUTO_INCREMENT)
- `name` (UK, VARCHAR(50), NOT NULL)

### 12. `Saved_Message`
- `msg_id` (PK, INT, AUTO_INCREMENT)
- `patient_id` (FK -> Patient.patient_id, NULLABLE, ON DELETE CASCADE)
- `category_id` (FK -> Message_Category.category_id, NOT NULL, ON DELETE RESTRICT)
- `text` (VARCHAR(255), NOT NULL)
- `priority` (ENUM('Low', 'Medium', 'High', 'Critical'), DEFAULT 'Medium')

### 13. `Message_History`
- `history_id` (PK, INT, AUTO_INCREMENT)
- `session_id` (FK -> Session.session_id, NULLABLE, ON DELETE SET NULL)
- `patient_id` (FK -> Patient.patient_id, NOT NULL, ON DELETE CASCADE)
- `message_text` (VARCHAR(500), NOT NULL)
- `method` (ENUM('morse', 'predefined', 'letter-scan'), NOT NULL)
- `timestamp` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
- `delivered_to` (VARCHAR(100), DEFAULT 'Caregiver Desk')

### 14. `Alert`
- `alert_id` (PK, INT, AUTO_INCREMENT)
- `patient_id` (FK -> Patient.patient_id, NOT NULL, ON DELETE CASCADE)
- `history_id` (FK -> Message_History.history_id, NULLABLE, ON DELETE SET NULL)
- `severity` (ENUM('Low', 'Medium', 'High', 'Critical'), DEFAULT 'High')
- `status` (ENUM('pending', 'acknowledged', 'resolved'), DEFAULT 'pending')
- `raised_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
- `acknowledged_by` (FK -> Caregiver.caregiver_id, NULLABLE, ON DELETE SET NULL)
- `acknowledged_at` (TIMESTAMP, NULLABLE)

### 15. `User_Settings`
- `patient_id` (PK, FK -> Patient.patient_id, ON DELETE CASCADE)
- `blink_threshold` (DECIMAL(4,2), DEFAULT 0.20)
- `sensitivity` (INT, CHECK(sensitivity BETWEEN 1 AND 10))
- `voice_type` (VARCHAR(50), DEFAULT 'calm')
- `language` (VARCHAR(20), DEFAULT 'en-IN')
- `speech_speed` (DECIMAL(3,2), DEFAULT 0.90)

### 16. `Audit_Log`
- `log_id` (PK, INT, AUTO_INCREMENT)
- `user_id` (FK -> User_Account.user_id, NULLABLE, ON DELETE SET NULL)
- `table_name` (VARCHAR(50), NOT NULL)
- `action` (ENUM('INSERT', 'UPDATE', 'DELETE'), NOT NULL)
- `old_value` (JSON, NULLABLE)
- `new_value` (JSON, NULLABLE)
- `changed_at` (TIMESTAMP, DEFAULT CURRENT_TIMESTAMP)
