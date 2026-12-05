# ERD

```mermaid
erDiagram
  UNIVERSITY ||--o{ USER : enrolls
  UNIVERSITY ||--o{ HOUSING : has_housing
  UNIVERSITY ||--o{ FOOD_PLACE : has_food
  DEPARTMENT ||--o{ COURSE : has
  DEPARTMENT ||--o{ MAJOR : has
  DEPARTMENT ||--o{ MINOR : has
  MAJOR ||--o{ MAJOR_REQUIREMENT : needs
  COURSE ||--o{ MAJOR_REQUIREMENT : counts_for
  MINOR ||--o{ MINOR_REQUIREMENT : needs
  COURSE ||--o{ MINOR_REQUIREMENT : counts_for
  COURSE ||--o{ PREREQUISITE : requires
  COURSE ||--o{ PREREQUISITE : required_by
  USER ||--|| PROFILE : has
  USER ||--o{ COURSE_PLAN_ENTRY : plans
  USER ||--o| ROOMMATE_PREFERENCE : sets
  USER ||--o{ SAVED_ROOMMATE : saves
  USER ||--o{ SAVED_ROOMMATE : saved_by
  USER ||--o{ ROOMMATE_REQUEST : sends
  USER ||--o{ ROOMMATE_REQUEST : receives
  USER ||--o{ REVIEW : writes
  USER ||--o{ POSTED_COURSE_PLAN : publishes
  USER ||--o{ ROOMMATE_POST : posts
  USER ||--o{ ROOMMATE_POST_COMMENT : writes
  ROOMMATE_POST ||--o{ ROOMMATE_POST_COMMENT : has
  ROOMMATE_POST_COMMENT |o--o{ ROOMMATE_POST_COMMENT : replies_to
  HOUSING |o--o| MAP_TACK : pin
  FOOD_PLACE |o--o| MAP_TACK : pin

  UNIVERSITY {
    int university_id PK
    string name
    string email_domain
    string city
    string state
  }
  USER {
    int user_id PK
    int university_id FK
    string email
    string password_hash
    string display_name
    string google_id
    string avatar_url
    string auth_provider
    string s3_object_key
    string pending_s3_object_key
    string upload_status
    timestamp created_at
  }
  PROFILE {
    int profile_id PK
    int user_id FK
    string bio
    string interests
    int graduation_year
  }
  DEPARTMENT {
    string alpha_code PK
    string department_name
  }
  COURSE {
    uuid course_id PK
    string alpha_code FK
    string numeric_code
    string title
    string description
    int credit_hours
  }
  MAJOR {
    uuid major_id PK
    string alpha_code FK
    string title
    string description
    string type
  }
  MINOR {
    uuid minor_id PK
    string alpha_code FK
    string title
    string description
  }
  MAJOR_REQUIREMENT {
    uuid major_id PK, FK
    uuid course_id PK, FK
  }
  MINOR_REQUIREMENT {
    uuid minor_id PK, FK
    uuid course_id PK, FK
  }
  PREREQUISITE {
    uuid course_id PK, FK
    uuid required_course_id PK, FK
  }
  COURSE_PLAN_ENTRY {
    int entry_id PK
    int user_id FK
    uuid course_id FK
    int plan_year
    string plan_semester
    string notes
    timestamp created_at
  }
  ROOMMATE_PREFERENCE {
    int preference_id PK
    int user_id FK
    boolean is_seeking
    int budget_max
    string sleep_schedule
    string cleanliness
    boolean pets_ok
    boolean smoking_ok
    string pet_policy
    string smoking_policy
    string study_habit
    string social_habit
    string overnight_guests
    string move_in_term
    string housing_preference
    jsonb preferred_areas
    jsonb amenities
    string major
    string degree_level
    int graduation_year
    string bio
    string interests
    timestamp created_at
    timestamp updated_at
  }
  SAVED_ROOMMATE {
    int user_id PK, FK
    int target_user_id PK, FK
    timestamp created_at
  }
  ROOMMATE_REQUEST {
    int request_id PK
    int sender_id FK
    int receiver_id FK
    string message
    string status
    timestamp created_at
    timestamp updated_at
  }
  HOUSING {
    int housing_id PK
    int university_id FK
    string name
    string address
    int monthly_rent
    float crime_score
    float noise_score
  }
  FOOD_PLACE {
    int food_place_id PK
    int university_id FK
    string name
    string type
    string address
  }
  MAP_TACK {
    int tack_id PK
    int housing_id FK
    int food_place_id FK
    float latitude
    float longitude
  }
  REVIEW {
    int review_id PK
    int user_id FK
    string target_type
    string target_id
    int rating
    string title
    string comment
    timestamp created_at
    timestamp updated_at
  }
  POSTED_COURSE_PLAN {
    int plan_id PK
    int user_id FK
    string title
    string description
    string major_id
    jsonb plan_data
    boolean is_public
    timestamp created_at
    timestamp updated_at
  }
  ROOMMATE_POST {
    int post_id PK
    int user_id FK
    string title
    string description
    int budget_max
    string housing_status
    string location_preference
    string move_in_term
    string sleep_schedule
    string cleanliness
    boolean pets_ok
    boolean smoking_ok
    string contact_info
    string status
    timestamp created_at
    timestamp updated_at
  }
  ROOMMATE_POST_COMMENT {
    int comment_id PK
    int post_id FK
    int user_id FK
    int parent_comment_id FK
    string content
    timestamp created_at
  }
```

> **Note on `REVIEW`:** `reviews` is polymorphic (`target_type` in `'map_tack' | 'course' | 'major' | 'minor' | 'course_plan'`, `target_id` stored as `varchar(64)`) rather than holding separate `course_id`, `housing_id`, `food_place_id`, `major_id`, or `minor_id` foreign-key columns.
