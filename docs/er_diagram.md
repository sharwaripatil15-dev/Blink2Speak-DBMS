# Entity-Relationship (ER) Diagram — Blink2Speak DBMS

The Blink2Speak database is designed to model the clinical, hardware, and communication dynamics of assistive eye-tracking communication.

```mermaid
erDiagram
    HOSPITAL ||--o{ PATIENT : "admits"
    HOSPITAL ||--o{ DOCTOR : "employs"
    USER_ACCOUNT ||--o| PATIENT : "authenticates"
    USER_ACCOUNT ||--o| CAREGIVER : "authenticates"
    USER_ACCOUNT ||--o| DOCTOR : "authenticates"
    USER_ACCOUNT ||--o{ AUDIT_LOG : "triggers"
    
    PATIENT ||--o{ PATIENT_CAREGIVER_ASSIGNMENT : "assigned to"
    CAREGIVER ||--o{ PATIENT_CAREGIVER_ASSIGNMENT : "cares for"
    
    PATIENT ||--o| USER_SETTINGS : "configures"
    PATIENT ||--o{ DEVICE : "uses"
    PATIENT ||--o{ SESSION : "conducts"
    DEVICE ||--o{ SESSION : "records"
    
    SESSION ||--o{ BLINK_EVENT : "logs"
    SESSION ||--o{ MESSAGE_HISTORY : "produces"
    PATIENT ||--o{ MESSAGE_HISTORY : "sends"
    
    MESSAGE_CATEGORY ||--o{ SAVED_MESSAGE : "classifies"
    PATIENT ||--o{ SAVED_MESSAGE : "customizes"
    
    PATIENT ||--o{ ALERT : "raises"
    MESSAGE_HISTORY ||--o| ALERT : "triggers"
    CAREGIVER ||--o{ ALERT : "acknowledges"

    USER_ACCOUNT {
        int user_id PK
        string username UK
        string password_hash
        enum role
        timestamp created_at
    }

    HOSPITAL {
        int hospital_id PK
        string name
        string address
        string contact
    }

    PATIENT {
        int patient_id PK
        int user_id FK,UK
        string name
        int age
        enum gender
        string condition_desc
        enum severity_level
        int hospital_id FK
        date admission_date
    }

    CAREGIVER {
        int caregiver_id PK
        int user_id FK,UK
        string name
        string phone
        string relation
        enum shift
    }

    DOCTOR {
        int doctor_id PK
        int user_id FK,UK
        string name
        string specialization
        int hospital_id FK
    }

    PATIENT_CAREGIVER_ASSIGNMENT {
        int patient_id PK,FK
        int caregiver_id PK,FK
        date start_date PK
        date end_date
    }

    DEVICE {
        int device_id PK
        string camera_type
        int patient_id FK
        enum status
        timestamp last_calibrated
    }

    SESSION {
        int session_id PK
        int patient_id FK
        int device_id FK
        timestamp start_time
        timestamp end_time
        decimal accuracy
    }

    BLINK_EVENT {
        int event_id PK
        int session_id FK
        timestamp timestamp
        int duration_ms
        enum type
    }

    MORSE_CODE {
        char symbol PK
        string morse_pattern UK
    }

    MESSAGE_CATEGORY {
        int category_id PK
        string name UK
    }

    SAVED_MESSAGE {
        int msg_id PK
        int patient_id FK
        int category_id FK
        string text
        enum priority
    }

    MESSAGE_HISTORY {
        int history_id PK
        int session_id FK
        int patient_id FK
        string message_text
        enum method
        timestamp timestamp
        string delivered_to
    }

    ALERT {
        int alert_id PK
        int patient_id FK
        int history_id FK
        enum severity
        enum status
        timestamp raised_at
        int acknowledged_by FK
        timestamp acknowledged_at
    }

    USER_SETTINGS {
        int patient_id PK,FK
        decimal blink_threshold
        int sensitivity
        string voice_type
        string language
        decimal speech_speed
    }

    AUDIT_LOG {
        int log_id PK
        int user_id FK
        string table_name
        enum action
        json old_value
        json new_value
        timestamp changed_at
    }
```
