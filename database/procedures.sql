-- ====================================================================
-- Blink2Speak DBMS: Stored Procedures & Transactions
-- Database Engine: MySQL 8.0+
-- ====================================================================

USE blink2speak_db;

DELIMITER $$

-- --------------------------------------------------------------------
-- PROCEDURE 1: GetPatientReport
-- PURPOSE: Compiles a comprehensive clinical summary report for a specific patient.
-- --------------------------------------------------------------------
DROP PROCEDURE IF EXISTS GetPatientReport$$
CREATE PROCEDURE GetPatientReport(IN p_patient_id INT)
BEGIN
    -- Result Set 1: Patient Demographics & Hospital Information
    SELECT 
        p.patient_id,
        p.name AS patient_name,
        p.age,
        p.gender,
        p.condition_desc,
        p.severity_level,
        p.clinical_notes,
        p.admission_date,
        h.name AS hospital_name,
        h.contact AS hospital_contact
    FROM Patient p
    JOIN Hospital h ON p.hospital_id = h.hospital_id
    WHERE p.patient_id = p_patient_id;

    -- Result Set 2: Assigned Caregivers
    SELECT 
        c.caregiver_id,
        c.name AS caregiver_name,
        c.phone,
        c.relation,
        c.shift,
        pca.start_date,
        pca.end_date
    FROM Patient_Caregiver_Assignment pca
    JOIN Caregiver c ON pca.caregiver_id = c.caregiver_id
    WHERE pca.patient_id = p_patient_id
      AND (pca.end_date IS NULL OR pca.end_date >= CURDATE());

    -- Result Set 3: Communication Aggregates & Device Status
    SELECT 
        COUNT(DISTINCT s.session_id) AS total_sessions,
        COUNT(DISTINCT mh.history_id) AS total_messages_sent,
        COUNT(DISTINCT b.event_id) AS total_blinks_detected,
        ROUND(AVG(s.accuracy), 2) AS overall_avg_accuracy,
        d.camera_type AS active_camera,
        d.status AS device_status,
        d.last_calibrated
    FROM Patient p
    LEFT JOIN Session s ON p.patient_id = s.patient_id
    LEFT JOIN Message_History mh ON p.patient_id = mh.patient_id
    LEFT JOIN Blink_Event b ON s.session_id = b.session_id
    LEFT JOIN Device d ON p.patient_id = d.patient_id
    WHERE p.patient_id = p_patient_id
    GROUP BY p.patient_id, d.camera_type, d.status, d.last_calibrated;

    -- Result Set 4: Recent 10 Messages
    SELECT 
        history_id,
        message_text,
        method,
        timestamp,
        delivered_to
    FROM Message_History
    WHERE patient_id = p_patient_id
    ORDER BY timestamp DESC
    LIMIT 10;
END$$


-- --------------------------------------------------------------------
-- PROCEDURE 2: EndSession (Demonstrates ACID Transaction with COMMIT / ROLLBACK)
-- PURPOSE: Finalizes a communication session, calculates accuracy, and logs
-- audit entry atomically.
-- --------------------------------------------------------------------
DROP PROCEDURE IF EXISTS EndSession$$
CREATE PROCEDURE EndSession(
    IN p_session_id INT,
    IN p_accuracy DECIMAL(5,2)
)
BEGIN
    DECLARE v_patient_id INT;
    DECLARE v_device_id INT;
    DECLARE exit handler FOR SQLEXCEPTION
    BEGIN
        -- Rollback on any database error
        ROLLBACK;
        RESIGNAL;
    END;

    -- Begin atomic transaction
    START TRANSACTION;

        -- Retrieve patient and device from the active session
        SELECT patient_id, device_id 
        INTO v_patient_id, v_device_id
        FROM Session
        WHERE session_id = p_session_id;

        -- Update Session end timestamp and calculated accuracy
        UPDATE Session
        SET end_time = NOW(),
            accuracy = p_accuracy
        WHERE session_id = p_session_id;

        -- Ensure linked device returns to 'Active' status
        IF v_device_id IS NOT NULL THEN
            UPDATE Device
            SET status = 'Active'
            WHERE device_id = v_device_id;
        END IF;

        -- Write transaction completion to audit log
        INSERT INTO Audit_Log (user_id, table_name, action, old_value, new_value, changed_at)
        VALUES (
            NULL,
            'Session',
            'UPDATE',
            JSON_OBJECT('session_id', p_session_id, 'status', 'Running'),
            JSON_OBJECT('session_id', p_session_id, 'status', 'Completed', 'accuracy', p_accuracy),
            NOW()
        );

    -- Commit atomic transaction
    COMMIT;
END$$


-- --------------------------------------------------------------------
-- PROCEDURE 3: AcknowledgeAlert (ACID Transaction)
-- PURPOSE: Atomically updates an alert status and records response timestamp.
-- --------------------------------------------------------------------
DROP PROCEDURE IF EXISTS AcknowledgeAlert$$
CREATE PROCEDURE AcknowledgeAlert(
    IN p_alert_id INT,
    IN p_caregiver_id INT
)
BEGIN
    DECLARE exit handler FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

        UPDATE Alert
        SET status = 'acknowledged',
            acknowledged_by = p_caregiver_id,
            acknowledged_at = NOW()
        WHERE alert_id = p_alert_id 
          AND status = 'pending';

        INSERT INTO Audit_Log (user_id, table_name, action, old_value, new_value, changed_at)
        VALUES (
            (SELECT user_id FROM Caregiver WHERE caregiver_id = p_caregiver_id),
            'Alert',
            'UPDATE',
            JSON_OBJECT('alert_id', p_alert_id, 'status', 'pending'),
            JSON_OBJECT('alert_id', p_alert_id, 'status', 'acknowledged', 'ack_by', p_caregiver_id),
            NOW()
        );

    COMMIT;
END$$


-- --------------------------------------------------------------------
-- PROCEDURE 4: ResolveAlert (ACID Transaction)
-- PURPOSE: Atomically updates an alert status to resolved and logs audit entry.
-- --------------------------------------------------------------------
DROP PROCEDURE IF EXISTS ResolveAlert$$
CREATE PROCEDURE ResolveAlert(
    IN p_alert_id INT,
    IN p_caregiver_id INT
)
BEGIN
    DECLARE exit handler FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

        UPDATE Alert
        SET status = 'resolved'
        WHERE alert_id = p_alert_id;

        INSERT INTO Audit_Log (user_id, table_name, action, old_value, new_value, changed_at)
        VALUES (
            (SELECT user_id FROM Caregiver WHERE caregiver_id = p_caregiver_id),
            'Alert',
            'UPDATE',
            JSON_OBJECT('alert_id', p_alert_id, 'status', 'acknowledged'),
            JSON_OBJECT('alert_id', p_alert_id, 'status', 'resolved', 'resolved_by', p_caregiver_id),
            NOW()
        );

    COMMIT;
END$$


-- --------------------------------------------------------------------
-- PROCEDURE 4: RegisterNewPatient (Multi-Table Transaction)
-- PURPOSE: Atomic insertion into User_Account, Patient, and User_Settings.
-- --------------------------------------------------------------------
DROP PROCEDURE IF EXISTS RegisterNewPatient$$
CREATE PROCEDURE RegisterNewPatient(
    IN p_username VARCHAR(50),
    IN p_password_hash VARCHAR(255),
    IN p_name VARCHAR(100),
    IN p_age INT,
    IN p_gender VARCHAR(10),
    IN p_condition VARCHAR(150),
    IN p_severity VARCHAR(20),
    IN p_hospital_id INT,
    OUT p_new_patient_id INT
)
BEGIN
    DECLARE v_new_user_id INT;

    DECLARE exit handler FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    START TRANSACTION;

        -- Step 1: Create login account
        INSERT INTO User_Account (username, password_hash, role)
        VALUES (p_username, p_password_hash, 'Patient');
        SET v_new_user_id = LAST_INSERT_ID();

        -- Step 2: Create Patient record
        INSERT INTO Patient (user_id, name, age, gender, condition_desc, severity_level, hospital_id, admission_date)
        VALUES (v_new_user_id, p_name, p_age, p_gender, p_condition, p_severity, p_hospital_id, CURDATE());
        SET p_new_patient_id = LAST_INSERT_ID();

        -- Step 3: Initialize default patient calibration settings
        INSERT INTO User_Settings (patient_id, blink_threshold, sensitivity, voice_type, language, speech_speed)
        VALUES (p_new_patient_id, 0.20, 5, 'calm', 'en-IN', 0.90);

    COMMIT;
END$$

DELIMITER ;
