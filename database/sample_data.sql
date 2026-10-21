-- ====================================================================
-- Blink2Speak DBMS: Realistic Sample Seed Data (10-20 Rows Per Table)
-- All passwords hashed with bcrypt for 'password123'
-- Hash: $2b$10$y5q5h4Rz5Gk4u9w0hF6Lpe8K5T1p9J2K1Qz.w.tZ4G0D8G9o6uH/G
-- ====================================================================

USE blink2speak_db;

-- 1. User_Account (15 users across 4 roles)
INSERT INTO User_Account (user_id, username, password_hash, role, is_active, created_at) VALUES
(1, 'admin', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Admin', 1, '2026-01-10 09:00:00'),
(2, 'dr_arun', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Doctor', 1, '2026-01-11 10:15:00'),
(3, 'dr_meera', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Doctor', 1, '2026-01-12 11:30:00'),
(4, 'care_priya', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Caregiver', 1, '2026-01-15 08:00:00'),
(5, 'care_rahul', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Caregiver', 1, '2026-01-16 08:30:00'),
(6, 'care_sneha', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Caregiver', 1, '2026-01-17 09:00:00'),
(7, 'patient_ramesh', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Patient', 1, '2026-02-01 10:00:00'),
(8, 'patient_anita', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Patient', 1, '2026-02-05 11:00:00'),
(9, 'patient_vijay', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Patient', 1, '2026-02-10 14:00:00'),
(10, 'patient_sunita', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Patient', 1, '2026-02-15 15:30:00'),
(11, 'patient_kavita', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Patient', 1, '2026-02-20 09:45:00'),
(12, 'patient_suresh', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Patient', 1, '2026-03-01 12:15:00'),
(13, 'patient_deepa', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Patient', 1, '2026-03-05 16:00:00'),
(14, 'care_amit', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Caregiver', 1, '2026-03-06 07:00:00'),
(15, 'dr_kulkarni', '$2b$10$3euPcmQ1gHwK26uH0jU70.1L/LhT3jJcR8G70t7f4aU4/6D7B4n7K', 'Doctor', 1, '2026-03-07 08:30:00');

-- 2. Hospital (10 rows)
INSERT INTO Hospital (hospital_id, name, address, contact) VALUES
(1, 'Apollo Neuro Rehabilitation Center', 'Bannerghatta Road, Bengaluru, KA', '+91-80-2630-4050'),
(2, 'Fortis Memorial Research Institute', 'Sector 44, Gurugram, HR', '+91-124-492-1020'),
(3, 'Manipal Hospital Neurological Institute', 'HAL Airport Road, Bengaluru, KA', '+91-80-2502-4444'),
(4, 'NIMHANS Special Care Center', 'Hosur Road, Bengaluru, KA', '+91-80-2699-5000'),
(5, 'Max Super Speciality Hospital', 'Saket, New Delhi, DL', '+91-11-2651-5050'),
(6, 'Kokilaben Dhirubhai Ambani Hospital', 'Andheri West, Mumbai, MH', '+91-22-3099-9999'),
(7, 'Christian Medical College Rehab Hospital', 'Vellore, Tamil Nadu, TN', '+91-416-228-1000'),
(8, 'Medanta The Medicity Neuro Ward', 'CH Bakhtawar Singh Road, Gurugram', '+91-124-414-1414'),
(9, 'Ruby Hall Clinic Neuro Care', 'Sassoon Road, Pune, MH', '+91-20-6645-5100'),
(10, 'KIMS Neurosciences Center', 'Minister Road, Secunderabad, TS', '+91-40-4488-5000');

-- 3. Patient (10 rows)
INSERT INTO Patient (patient_id, user_id, name, age, gender, condition_desc, severity_level, clinical_notes, hospital_id, admission_date) VALUES
(1, 7, 'Ramesh Sharma', 58, 'Male', 'Amyotrophic Lateral Sclerosis (ALS) Stage 3', 'Severe', 'Stable blink reflex, requires high contrast text and calm TTS.', 1, '2026-02-01'),
(2, 8, 'Anita Desai', 62, 'Female', 'Motor Neuron Disease with Bulbar Onset', 'Critical', 'Bulbar weakness observed, prioritize quick emergency alert buttons.', 1, '2026-02-05'),
(3, 9, 'Vijay Kumar', 47, 'Male', 'Locked-in Syndrome post Brainstem Stroke', 'Critical', 'Fully alert, vertical eye movement intact, responds well to Morse.', 2, '2026-02-10'),
(4, 10, 'Sunita Patel', 53, 'Female', 'Advanced Primary Lateral Sclerosis', 'Moderate', 'Slow eye fatigue in evening sessions; sensitivity set to 5.', 3, '2026-02-15'),
(5, 11, 'Kavita Iyer', 66, 'Female', 'ALS with Upper Limb Quadriplegia', 'Severe', 'Good Morse code comprehension, uses saved phrases frequently.', 4, '2026-02-20'),
(6, 12, 'Suresh Menon', 51, 'Male', 'Cervical Spinal Cord Injury C3-C4', 'Severe', 'Switch/spacebar input preferred over camera tracking.', 1, '2026-03-01'),
(7, 13, 'Deepa Rao', 44, 'Female', 'Progressive Bulbar Palsy', 'Moderate', 'Speech declining, eye blinks sharp and consistent.', 2, '2026-03-05');

-- 4. Caregiver (10 rows)
INSERT INTO Caregiver (caregiver_id, user_id, name, phone, relation, shift) VALUES
(1, 4, 'Priya Nair', '+91-98765-43210', 'Primary Nurse', 'Day'),
(2, 5, 'Rahul Verma', '+91-98765-43211', 'Specialist Nurse', 'Night'),
(3, 6, 'Sneha Patil', '+91-98765-43212', 'Family Member / Daughter', 'Rotating'),
(4, 14, 'Amit Joshi', '+91-98765-43213', 'ICU Care Assistant', 'On-Call');

-- 5. Doctor (10 rows)
INSERT INTO Doctor (doctor_id, user_id, name, specialization, hospital_id) VALUES
(1, 2, 'Dr. Arun Mukherjee', 'Consultant Neurologist', 1),
(2, 3, 'Dr. Meera Nambiar', 'Neuro-Rehabilitation Specialist', 2),
(3, 15, 'Dr. Sandeep Kulkarni', 'Chief Critical Care Neurologist', 3);

-- 6. Patient_Caregiver_Assignment (10 rows)
INSERT INTO Patient_Caregiver_Assignment (patient_id, caregiver_id, start_date, end_date) VALUES
(1, 1, '2026-02-01', NULL),
(1, 2, '2026-02-01', NULL),
(2, 1, '2026-02-05', NULL),
(2, 3, '2026-02-05', NULL),
(3, 2, '2026-02-10', NULL),
(3, 4, '2026-02-10', NULL),
(4, 3, '2026-02-15', NULL),
(5, 1, '2026-02-20', NULL),
(6, 2, '2026-03-01', NULL),
(7, 4, '2026-03-05', NULL);

-- 7. Device (10 rows)
INSERT INTO Device (device_id, camera_type, patient_id, status, last_calibrated) VALUES
(1, 'Logitech Brio 4K Ultra HD', 1, 'Active', '2026-03-20 10:00:00'),
(2, 'Integrated HD Webcam (1080p)', 2, 'Active', '2026-03-21 09:30:00'),
(3, 'Razer Kiyo Pro HDR', 3, 'Active', '2026-03-22 14:15:00'),
(4, 'Tobii Eye Tracker 5 Hybrid', 4, 'Standby', '2026-03-18 11:00:00'),
(5, 'Microsoft Modern Webcam', 5, 'Active', '2026-03-23 16:45:00'),
(6, 'Logitech C922 Pro Stream', 6, 'Calibrating', '2026-03-24 08:30:00'),
(7, 'Anker PowerConf C200', 7, 'Active', '2026-03-24 10:20:00'),
(8, 'Logitech StreamCam USB-C', NULL, 'Standby', '2026-03-15 12:00:00'),
(9, 'AverMedia Live Streamer CAM', NULL, 'Maintenance', '2026-03-10 15:00:00'),
(10, 'Creative Live! Cam Sync 1080p', NULL, 'Standby', '2026-03-12 17:00:00');

-- 8. Session (12 rows)
INSERT INTO Session (session_id, patient_id, device_id, start_time, end_time, accuracy) VALUES
(1, 1, 1, '2026-03-20 09:00:00', '2026-03-20 09:45:00', 92.50),
(2, 1, 1, '2026-03-21 14:00:00', '2026-03-21 14:35:00', 88.00),
(3, 2, 2, '2026-03-21 10:00:00', '2026-03-21 10:30:00', 84.20),
(4, 2, 2, '2026-03-22 11:15:00', '2026-03-22 12:00:00', 90.00),
(5, 3, 3, '2026-03-22 15:00:00', '2026-03-22 15:40:00', 79.50),
(6, 3, 3, '2026-03-23 09:30:00', '2026-03-23 10:15:00', 86.40),
(7, 4, 4, '2026-03-23 11:00:00', '2026-03-23 11:45:00', 94.00),
(8, 5, 5, '2026-03-23 16:00:00', '2026-03-23 16:50:00', 89.20),
(9, 6, 6, '2026-03-24 09:00:00', '2026-03-24 09:30:00', 82.00),
(10, 7, 7, '2026-03-24 10:30:00', '2026-03-24 11:15:00', 91.50),
(11, 1, 1, '2026-03-24 14:00:00', '2026-03-24 14:40:00', 95.00),
(12, 2, 2, '2026-03-24 16:00:00', '2026-03-24 16:30:00', 87.50);

-- 9. Blink_Event (15 realistic events)
INSERT INTO Blink_Event (event_id, session_id, timestamp, duration_ms, type) VALUES
(1, 1, '2026-03-20 09:05:10', 180, 'short'),
(2, 1, '2026-03-20 09:05:12', 520, 'long'),
(3, 1, '2026-03-20 09:05:15', 190, 'short'),
(4, 1, '2026-03-20 09:05:22', 170, 'short'),
(5, 2, '2026-03-21 14:02:10', 550, 'long'),
(6, 2, '2026-03-21 14:02:13', 530, 'long'),
(7, 3, '2026-03-21 10:04:00', 210, 'short'),
(8, 3, '2026-03-21 10:04:02', 195, 'short'),
(9, 3, '2026-03-21 10:04:05', 400, 'double'),
(10, 4, '2026-03-22 11:20:10', 510, 'long'),
(11, 5, '2026-03-22 15:05:30', 200, 'short'),
(12, 6, '2026-03-23 09:35:12', 490, 'long'),
(13, 7, '2026-03-23 11:05:00', 180, 'short'),
(14, 8, '2026-03-23 16:08:45', 540, 'long'),
(15, 11, '2026-03-24 14:05:00', 190, 'short');

-- 10. Morse_Code (Full English Alphabet + Digits 0-9)
INSERT INTO Morse_Code (symbol, morse_pattern) VALUES
('A', '.-'), ('B', '-...'), ('C', '-.-.'), ('D', '-..'), ('E', '.'),
('F', '..-.'), ('G', '--.'), ('H', '....'), ('I', '..'), ('J', '.---'),
('K', '-.-'), ('L', '.-..'), ('M', '--'), ('N', '-.'), ('O', '---'),
('P', '.--.'), ('Q', '--.-'), ('R', '.-.'), ('S', '...'), ('T', '-'),
('U', '..-'), ('V', '...-'), ('W', '.--'), ('X', '-..-'), ('Y', '-.--'),
('Z', '--..'),
('0', '-----'), ('1', '.----'), ('2', '..---'), ('3', '...--'), ('4', '....-'),
('5', '.....'), ('6', '-....'), ('7', '--...'), ('8', '---..'), ('9', '----.');

-- 11. Message_Category (6 categories)
INSERT INTO Message_Category (category_id, name) VALUES
(1, 'Emergency'),
(2, 'Basic Needs'),
(3, 'Comfort & Pain'),
(4, 'Medical Request'),
(5, 'Social & Greetings'),
(6, 'Questions');

-- 12. Saved_Message (15 phrases)
INSERT INTO Saved_Message (msg_id, patient_id, category_id, text, priority) VALUES
(1, NULL, 1, 'I need immediate medical help', 'Critical'),
(2, NULL, 1, 'I cannot breathe comfortably', 'Critical'),
(3, NULL, 1, 'Severe acute pain in chest', 'Critical'),
(4, NULL, 2, 'I need water please', 'High'),
(5, NULL, 2, 'I am hungry, please feed me', 'Medium'),
(6, NULL, 2, 'I need assistance to use restroom', 'High'),
(7, NULL, 3, 'Please adjust my bed position', 'Medium'),
(8, NULL, 3, 'I feel very cold, need a blanket', 'Low'),
(9, NULL, 3, 'Turn on the fan or AC', 'Low'),
(10, NULL, 4, 'Please call the on-duty doctor', 'High'),
(11, NULL, 4, 'Time for my scheduled medication', 'Medium'),
(12, NULL, 5, 'Yes', 'Low'),
(13, NULL, 5, 'No', 'Low'),
(14, NULL, 5, 'Thank you so much', 'Low'),
(15, 1, 3, 'My right shoulder is aching', 'Medium');

-- 13. Message_History (15 logs)
INSERT INTO Message_History (history_id, session_id, patient_id, message_text, method, timestamp, delivered_to) VALUES
(1, 1, 1, 'WATER PLEASE', 'morse', '2026-03-20 09:12:00', 'Caregiver Desk'),
(2, 1, 1, 'THANK YOU', 'morse', '2026-03-20 09:30:00', 'Caregiver Desk'),
(3, 2, 1, 'I am in pain', 'predefined', '2026-03-21 14:10:00', 'Caregiver Alert Monitor'),
(4, 3, 2, 'HELP', 'morse', '2026-03-21 10:15:00', 'Caregiver Alert Monitor'),
(5, 4, 2, 'I need water please', 'predefined', '2026-03-22 11:30:00', 'Caregiver Desk'),
(6, 5, 3, 'COLD', 'morse', '2026-03-22 15:10:00', 'Caregiver Desk'),
(7, 6, 3, 'Emergency situation', 'predefined', '2026-03-23 09:45:00', 'Emergency Station'),
(8, 7, 4, 'YES', 'letter-scan', '2026-03-23 11:15:00', 'Caregiver Desk'),
(9, 8, 5, 'Please adjust my bed position', 'predefined', '2026-03-23 16:20:00', 'Caregiver Desk'),
(10, 9, 6, 'CALL DOCTOR', 'morse', '2026-03-24 09:15:00', 'Doctor Station'),
(11, 10, 7, 'I need immediate medical help', 'predefined', '2026-03-24 10:45:00', 'Emergency Station'),
(12, 11, 1, 'I cannot breathe comfortably', 'predefined', '2026-03-24 14:15:00', 'Emergency Station'),
(13, 11, 1, 'FEEL BETTER NOW', 'morse', '2026-03-24 14:35:00', 'Caregiver Desk'),
(14, 12, 2, 'NO', 'morse', '2026-03-24 16:10:00', 'Caregiver Desk'),
(15, 12, 2, 'Call someone immediately', 'predefined', '2026-03-24 16:25:00', 'Caregiver Alert Monitor');

-- 14. Alert (10 realistic alerts)
INSERT INTO Alert (alert_id, patient_id, history_id, severity, status, raised_at, acknowledged_by, acknowledged_at) VALUES
(1, 1, 3, 'High', 'resolved', '2026-03-21 14:10:00', 1, '2026-03-21 14:13:20'),
(2, 2, 4, 'Critical', 'resolved', '2026-03-21 10:15:00', 1, '2026-03-21 10:17:05'),
(3, 3, 7, 'Critical', 'resolved', '2026-03-23 09:45:00', 2, '2026-03-23 09:47:30'),
(4, 6, 10, 'High', 'resolved', '2026-03-24 09:15:00', 2, '2026-03-24 09:19:10'),
(5, 7, 11, 'Critical', 'acknowledged', '2026-03-24 10:45:00', 4, '2026-03-24 10:48:15'),
(6, 1, 12, 'Critical', 'acknowledged', '2026-03-24 14:15:00', 1, '2026-03-24 14:16:40'),
(7, 2, 15, 'Critical', 'pending', '2026-03-24 16:25:00', NULL, NULL),
(8, 3, NULL, 'High', 'pending', '2026-03-24 16:40:00', NULL, NULL),
(9, 5, NULL, 'Medium', 'resolved', '2026-03-23 16:20:00', 1, '2026-03-23 16:25:00'),
(10, 4, NULL, 'Low', 'resolved', '2026-03-23 11:15:00', 3, '2026-03-23 11:22:00');

-- 15. User_Settings (7 patient profiles)
INSERT INTO User_Settings (patient_id, blink_threshold, sensitivity, voice_type, language, speech_speed) VALUES
(1, 0.22, 6, 'calm', 'en-IN', 0.85),
(2, 0.18, 4, 'bright', 'en-IN', 0.90),
(3, 0.25, 7, 'robotic', 'en-US', 0.80),
(4, 0.20, 5, 'calm', 'en-IN', 0.95),
(5, 0.21, 5, 'calm', 'en-GB', 0.90),
(6, 0.24, 6, 'bright', 'en-IN', 0.85),
(7, 0.19, 4, 'calm', 'en-IN', 1.00);

-- 16. Audit_Log (10 realistic rows)
INSERT INTO Audit_Log (log_id, user_id, table_name, action, old_value, new_value, changed_at) VALUES
(1, 1, 'Patient', 'INSERT', NULL, '{"patient_id": 1, "name": "Ramesh Sharma", "condition": "ALS Stage 3"}', '2026-02-01 10:05:00'),
(2, 1, 'Patient', 'INSERT', NULL, '{"patient_id": 2, "name": "Anita Desai", "condition": "Bulbar Onset"}', '2026-02-05 11:05:00'),
(3, 1, 'Device', 'INSERT', NULL, '{"device_id": 1, "patient_id": 1, "model": "Logitech Brio"}', '2026-02-01 10:15:00'),
(4, 2, 'Patient', 'UPDATE', '{"severity": "Moderate"}', '{"severity": "Severe"}', '2026-02-15 14:20:00'),
(5, 1, 'Saved_Message', 'INSERT', NULL, '{"msg_id": 15, "patient_id": 1, "text": "My right shoulder is aching"}', '2026-02-16 09:30:00'),
(6, 2, 'User_Settings', 'UPDATE', '{"sensitivity": 5}', '{"sensitivity": 6}', '2026-03-20 10:30:00'),
(7, 4, 'Alert', 'UPDATE', '{"status": "pending"}', '{"status": "resolved", "ack_by": 1}', '2026-03-21 14:13:20'),
(8, 1, 'Device', 'UPDATE', '{"status": "Active"}', '{"status": "Maintenance"}', '2026-03-10 15:00:00'),
(9, 3, 'User_Settings', 'UPDATE', '{"speech_speed": 0.90}', '{"speech_speed": 0.80}', '2026-03-22 16:00:00'),
(10, 1, 'Saved_Message', 'UPDATE', '{"priority": "High"}', '{"priority": "Critical"}', '2026-03-24 11:00:00');
