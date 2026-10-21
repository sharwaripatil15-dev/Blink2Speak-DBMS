# Normalization Process & Functional Dependencies (UNF to 3NF) — Blink2Speak DBMS

This document details the rigorous relational database normalization steps followed in the Blink2Speak project to guarantee data integrity, eliminate update/insert/delete anomalies, and achieve **Third Normal Form (3NF)**.

---

## 1. Unnormalized Form (UNF)

Initially, in an unnormalized clinical communication log, data is represented as a single flat spreadsheet record containing non-atomic fields and repeating groups:

`COMMUNICATION_RECORD_UNF` = (
  patient_id, patient_name, patient_age, patient_gender, condition, severity,
  hospital_id, hospital_name, hospital_address, hospital_contact,
  { caregiver_id, caregiver_name, caregiver_phone, shift, start_date },
  device_id, camera_type, last_calibrated,
  session_id, session_start, session_end, session_accuracy,
  { blink_event_id, blink_time, duration_ms, blink_type },
  { message_id, message_text, method, timestamp, category_name, priority },
  { alert_id, alert_severity, alert_status, raised_at, ack_by_caregiver, ack_at },
  blink_threshold, sensitivity, voice_type, speech_speed
)

### Anomalies in UNF:
1. **Redundancy**: Repeating hospital name/address for every patient.
2. **Insertion Anomaly**: Cannot register a hospital or caregiver without assigning an active patient.
3. **Deletion Anomaly**: Deleting a patient accidentally removes the entire history of hospital and device records.
4. **Update Anomaly**: If a hospital changes contact number, hundreds of records must be updated.

---

## 2. Conversion to First Normal Form (1NF)

**Definition of 1NF**:
- Each attribute must contain only atomic (indivisible) values.
- No repeating groups or multivalued attributes.
- Each table must have a designated Primary Key.

### Steps Taken:
1. Flattened repeating groups into distinct entities:
   - Blink events moved to `Blink_Event`.
   - Message entries moved to `Message_History`.
   - Caregiver assignments moved to `Patient_Caregiver_Assignment`.
   - Saved phrase categories moved to `Saved_Message` and `Message_Category`.
2. Each tuple is uniquely identifiable via primary keys:
   - `patient_id`, `caregiver_id`, `session_id`, `event_id`, `history_id`, `alert_id`.

---

## 3. Conversion to Second Normal Form (2NF)

**Definition of 2NF**:
- The relation must be in 1NF.
- All non-prime attributes must be **fully functionally dependent** on the whole Candidate Key (no partial key dependencies).

### Partial Dependency Analysis:
In the bridge table `Patient_Caregiver_Assignment`, the candidate primary key is composite:
`{patient_id, caregiver_id, start_date}`.

- If we kept `caregiver_name`, `phone`, or `shift` in this table:
  - `{patient_id, caregiver_id, start_date} -> caregiver_name` is a **partial dependency**, because:
    `caregiver_id -> caregiver_name` (depends only on part of the composite key).
- Similarly, if we kept `patient_name` or `condition` in this table:
  - `patient_id -> patient_name` (partial dependency).

### Decomposition to 2NF:
We decomposed into three separate tables:
1. `Patient` (`patient_id` PK, name, age, gender, condition_desc, severity_level, hospital_id, admission_date)
2. `Caregiver` (`caregiver_id` PK, name, phone, relation, shift)
3. `Patient_Caregiver_Assignment` (`patient_id` PK,FK, `caregiver_id` PK,FK, `start_date` PK, `end_date`)

All non-prime attributes in `Patient_Caregiver_Assignment` (`end_date`) now fully depend on `{patient_id, caregiver_id, start_date}`.

---

## 4. Conversion to Third Normal Form (3NF)

**Definition of 3NF**:
- The relation must be in 2NF.
- There must be **no transitive dependencies**: non-prime attributes must not depend on other non-prime attributes ($X \rightarrow Y$ and $Y \rightarrow Z$, where $X$ is candidate key and $Y$ is non-prime).
- *Strict Rule: Every non-key attribute must provide a fact about the key, the whole key, and nothing but the key.*

### Transitive Dependency 1: Hospital Details in Patient
- `patient_id -> hospital_id`
- `hospital_id -> hospital_name, hospital_address, hospital_contact`
- Therefore: `patient_id -> hospital_name` was transitive!
- **Resolution**: Extracted `Hospital` (`hospital_id` PK, name, address, contact), retaining only `hospital_id` as foreign key in `Patient`.

### Transitive Dependency 2: Category Name in Saved Messages
- `msg_id -> category_id`
- `category_id -> category_name`
- Therefore: `msg_id -> category_name` was transitive!
- **Resolution**: Extracted `Message_Category` (`category_id` PK, name), retaining only `category_id` as foreign key in `Saved_Message`.

### Transitive Dependency 3: Authentication and Person Records
- `patient_id -> user_id -> username, password_hash, role`
- `caregiver_id -> user_id -> username, password_hash, role`
- `doctor_id -> user_id -> username, password_hash, role`
- **Resolution**: Centralized authentication into `User_Account` (`user_id` PK, username, password_hash, role), with 1-to-1 foreign keys in `Patient`, `Caregiver`, and `Doctor`.

---

## 5. Functional Dependencies (FD Set)

| Relation | Functional Dependencies |
| :--- | :--- |
| **`User_Account`** | `user_id -> username, password_hash, role, created_at`<br>`username -> user_id, password_hash, role, created_at` |
| **`Hospital`** | `hospital_id -> name, address, contact` |
| **`Patient`** | `patient_id -> user_id, name, age, gender, condition_desc, severity_level, hospital_id, admission_date`<br>`user_id -> patient_id` |
| **`Caregiver`** | `caregiver_id -> user_id, name, phone, relation, shift`<br>`user_id -> caregiver_id` |
| **`Doctor`** | `doctor_id -> user_id, name, specialization, hospital_id`<br>`user_id -> doctor_id` |
| **`Patient_Caregiver_Assignment`** | `{patient_id, caregiver_id, start_date} -> end_date` |
| **`Device`** | `device_id -> camera_type, patient_id, status, last_calibrated` |
| **`Session`** | `session_id -> patient_id, device_id, start_time, end_time, accuracy` |
| **`Blink_Event`** | `event_id -> session_id, timestamp, duration_ms, type` |
| **`Morse_Code`** | `symbol -> morse_pattern`<br>`morse_pattern -> symbol` |
| **`Message_Category`** | `category_id -> name`<br>`name -> category_id` |
| **`Saved_Message`** | `msg_id -> patient_id, category_id, text, priority` |
| **`Message_History`** | `history_id -> session_id, patient_id, message_text, method, timestamp, delivered_to` |
| **`Alert`** | `alert_id -> patient_id, history_id, severity, status, raised_at, acknowledged_by, acknowledged_at` |
| **`User_Settings`** | `patient_id -> blink_threshold, sensitivity, voice_type, language, speech_speed` |
| **`Audit_Log`** | `log_id -> user_id, table_name, action, old_value, new_value, changed_at` |

---

## 6. Normalization Proof Summary
1. All relations possess atomic scalar values with no nested repeating tables (**1NF Verified**).
2. All non-prime attributes depend entirely on the respective candidate primary keys (**2NF Verified**).
3. No non-prime attribute is determined by another non-prime attribute; all functional dependencies have a superkey on the left-hand side (**3NF Verified**).
4. Lossless join decomposition and dependency preservation are guaranteed.
