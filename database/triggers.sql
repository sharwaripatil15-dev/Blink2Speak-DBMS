-- ====================================================================
-- Blink2Speak DBMS: Triggers for Automation and Audit Logging
-- Database Engine: MySQL 8.0+
-- ====================================================================

USE blink2speak_db;

DELIMITER $$

-- --------------------------------------------------------------------
-- TRIGGER 1: Auto-create Emergency Alert on Critical Message
-- FIRES: AFTER INSERT ON Message_History
-- RATIONALE: ALS patients may suddenly experience acute distress (e.g. choking,
-- severe pain, suffocation). Rather than relying on frontend application logic,
-- the DBMS guarantees that any message containing emergency keywords or 
-- matching emergency patterns immediately creates a pending Alert record.
-- --------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_auto_create_emergency_alert$$
CREATE TRIGGER trg_auto_create_emergency_alert
AFTER INSERT ON Message_History
FOR EACH ROW
BEGIN
    DECLARE is_emergency INT DEFAULT 0;
    DECLARE alert_severity VARCHAR(20) DEFAULT 'High';
    DECLARE matching_saved_count INT DEFAULT 0;

    -- Check for high-urgency keywords in the incoming message
    IF (LOWER(NEW.message_text) LIKE '%help%' OR 
        LOWER(NEW.message_text) LIKE '%pain%' OR 
        LOWER(NEW.message_text) LIKE '%emergency%' OR 
        LOWER(NEW.message_text) LIKE '%breath%' OR 
        LOWER(NEW.message_text) LIKE '%suffocat%' OR 
        LOWER(NEW.message_text) LIKE '%doctor%' OR
        LOWER(NEW.message_text) LIKE '%toilet%' OR
        LOWER(NEW.message_text) LIKE '%restroom%' OR
        LOWER(NEW.message_text) LIKE '%water%' OR
        LOWER(NEW.message_text) LIKE '%chok%' OR
        LOWER(NEW.message_text) LIKE '%fall%' OR
        LOWER(NEW.message_text) LIKE '%urgent%' OR
        LOWER(NEW.message_text) LIKE '%nurse%' OR
        LOWER(NEW.message_text) LIKE '%call someone%') THEN
        SET is_emergency = 1;
        
        -- Escalate to Critical if breathing, suffocating, choking or emergency is explicitly mentioned
        IF (LOWER(NEW.message_text) LIKE '%breath%' OR 
            LOWER(NEW.message_text) LIKE '%emergency%' OR
            LOWER(NEW.message_text) LIKE '%suffocat%' OR
            LOWER(NEW.message_text) LIKE '%chok%') THEN
            SET alert_severity = 'Critical';
        END IF;
    ELSE
        -- Also check if message matches any saved emergency phrase
        SELECT COUNT(*) INTO matching_saved_count
        FROM Saved_Message sm
        JOIN Message_Category mc ON sm.category_id = mc.category_id
        WHERE LOWER(sm.text) = LOWER(TRIM(NEW.message_text))
          AND (mc.name = 'Emergency' OR sm.priority IN ('Critical', 'High'));

        IF matching_saved_count > 0 THEN
            SET is_emergency = 1;
            SET alert_severity = 'Critical';
        END IF;
    END IF;

    -- If recognized as an emergency, automatically spawn an Alert row
    IF is_emergency = 1 THEN
        INSERT INTO Alert (patient_id, history_id, severity, status, raised_at)
        VALUES (NEW.patient_id, NEW.history_id, alert_severity, 'pending', NOW());
    END IF;
END$$


-- --------------------------------------------------------------------
-- TRIGGER 2: Audit Logging on Patient UPDATE
-- FIRES: AFTER UPDATE ON Patient
-- RATIONALE: Tracks patient clinical status changes (e.g. severity escalation)
-- for compliance and medico-legal auditing.
-- --------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_audit_patient_update$$
CREATE TRIGGER trg_audit_patient_update
AFTER UPDATE ON Patient
FOR EACH ROW
BEGIN
    INSERT INTO Audit_Log (user_id, table_name, action, old_value, new_value, changed_at)
    VALUES (
        NEW.user_id,
        'Patient',
        'UPDATE',
        JSON_OBJECT(
            'patient_id', OLD.patient_id,
            'name', OLD.name,
            'condition_desc', OLD.condition_desc,
            'severity_level', OLD.severity_level,
            'clinical_notes', OLD.clinical_notes,
            'hospital_id', OLD.hospital_id
        ),
        JSON_OBJECT(
            'patient_id', NEW.patient_id,
            'name', NEW.name,
            'condition_desc', NEW.condition_desc,
            'severity_level', NEW.severity_level,
            'clinical_notes', NEW.clinical_notes,
            'hospital_id', NEW.hospital_id
        ),
        NOW()
    );
END$$


-- --------------------------------------------------------------------
-- TRIGGER 3: Audit Logging on Patient DELETE
-- FIRES: AFTER DELETE ON Patient
-- --------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_audit_patient_delete$$
CREATE TRIGGER trg_audit_patient_delete
AFTER DELETE ON Patient
FOR EACH ROW
BEGIN
    INSERT INTO Audit_Log (user_id, table_name, action, old_value, new_value, changed_at)
    VALUES (
        OLD.user_id,
        'Patient',
        'DELETE',
        JSON_OBJECT(
            'patient_id', OLD.patient_id,
            'name', OLD.name,
            'condition_desc', OLD.condition_desc,
            'hospital_id', OLD.hospital_id
        ),
        NULL,
        NOW()
    );
END$$


-- --------------------------------------------------------------------
-- TRIGGER 4: Audit Logging on Saved_Message UPDATE
-- FIRES: AFTER UPDATE ON Saved_Message
-- --------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_audit_saved_message_update$$
CREATE TRIGGER trg_audit_saved_message_update
AFTER UPDATE ON Saved_Message
FOR EACH ROW
BEGIN
    INSERT INTO Audit_Log (user_id, table_name, action, old_value, new_value, changed_at)
    VALUES (
        NULL,
        'Saved_Message',
        'UPDATE',
        JSON_OBJECT(
            'msg_id', OLD.msg_id,
            'patient_id', OLD.patient_id,
            'category_id', OLD.category_id,
            'text', OLD.text,
            'priority', OLD.priority
        ),
        JSON_OBJECT(
            'msg_id', NEW.msg_id,
            'patient_id', NEW.patient_id,
            'category_id', NEW.category_id,
            'text', NEW.text,
            'priority', NEW.priority
        ),
        NOW()
    );
END$$


-- --------------------------------------------------------------------
-- TRIGGER 5: Audit Logging on Saved_Message DELETE
-- FIRES: AFTER DELETE ON Saved_Message
-- --------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_audit_saved_message_delete$$
CREATE TRIGGER trg_audit_saved_message_delete
AFTER DELETE ON Saved_Message
FOR EACH ROW
BEGIN
    INSERT INTO Audit_Log (user_id, table_name, action, old_value, new_value, changed_at)
    VALUES (
        NULL,
        'Saved_Message',
        'DELETE',
        JSON_OBJECT(
            'msg_id', OLD.msg_id,
            'patient_id', OLD.patient_id,
            'text', OLD.text
        ),
        NULL,
        NOW()
    );
END$$


-- --------------------------------------------------------------------
-- TRIGGER 6: Auto-update Device Calibration Timestamp on Settings Change
-- FIRES: AFTER UPDATE ON User_Settings
-- --------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_update_device_calibration$$
CREATE TRIGGER trg_update_device_calibration
AFTER UPDATE ON User_Settings
FOR EACH ROW
BEGIN
    UPDATE Device 
    SET last_calibrated = NOW()
    WHERE patient_id = NEW.patient_id;
END$$

DELIMITER ;
