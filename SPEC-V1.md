# VERSION 1 — LEARNER MANAGEMENT SYSTEM

## 1. ROLE AND OBJECTIVE

Act as a senior full-stack software engineer, backend architect, frontend engineer, database designer and QA engineer.

Your task is to implement VERSION 1 (V1) of the Driving School Management System.

The project is designed for FirstGear Driving School, a driving school that handles approximately 120 new learners every month.

The objective of V1 is to replace manual learner registration, WhatsApp-based enquiry tracking and physical document folders with a centralized digital learner management system.

Build a complete, functional, production-oriented application module.

IMPORTANT:
- Do not create a static demonstration.
- Do not implement buttons that do nothing.
- Do not use mock data as a substitute for backend integration.
- Do not leave unfinished forms or placeholder functionality.
- Every implemented feature must work with the actual backend and database.
- Prioritize readable, maintainable and understandable code.
- Follow a modular architecture with clear separation of responsibilities.

First inspect the existing repository, its current architecture, installed dependencies, frontend design and backend implementation.

If a project already exists, extend it without unnecessarily replacing existing working code.

Do not destroy or redesign unrelated modules.

---

## 2. TECHNOLOGY STACK — STRICT REQUIREMENTS

## Frontend

- React.js
- Next.js
- TypeScript
- Tailwind CSS
- TanStack Query for server-state management
- Zustand for global UI state
- React Hook Form for form management
- Zod for frontend validation
- Axios for API communication
- Lucide React for icons

## Backend

- Python
- FastAPI
- SQLAlchemy ORM
- Alembic database migrations
- Pydantic for request and response validation
- JWT authentication
- Role-based access control
- Password hashing using Argon2 or bcrypt

## Database and storage

- PostgreSQL as the primary database.
- Redis reserved for caching and future background jobs.
- S3-compatible object storage for private document storage.

## Development and testing

- Docker
- Docker Compose
- Pytest
- Vitest
- Playwright
- Git for version control

Do not introduce a different backend framework.

FastAPI must remain the main backend framework.

Use PostgreSQL as the source of truth.

---

## 3. VERSION 1 SCOPE

Implement the following six core modules.

V1.1 — Enquiry Management
V1.2 — Learner Profile Management
V1.3 — Trial Lesson Management
V1.4 — Course Selection and Enrollment
V1.5 — Document Management
V1.6 — Digital Enrollment Forms and Signatures

All six modules must work together as one connected system.

---

## 4. MODULE V1.1 — ENQUIRY MANAGEMENT

## Objective

Record every potential learner who contacts the driving school.

Enquiries can originate from:

- Phone calls
- Walk-in visitors
- WhatsApp
- Other sources

## Enquiry form fields

Required fields:

- Full name
- Phone number
- Enquiry source
- Interested course
- Preferred vehicle type

Additional fields:

- Email address
- Age or date of birth
- Address
- Preferred pickup location
- Existing learner's licence status
- Preferred contact time
- Additional requirements
- Staff member who registered the enquiry

## Enquiry status

Support these statuses:

1. New
2. Contacted
3. Trial Requested
4. Trial Scheduled
5. Trial Completed
6. Converted to Learner
7. Not Interested

## Required functionality

- Create an enquiry.
- View all enquiries.
- Edit enquiry information.
- Search by name and phone number.
- Filter by course, source and status.
- Update enquiry status.
- View enquiry history.
- Convert an enquiry into a learner.
- Prevent accidental duplicate enquiries.
- Maintain the original enquiry record after conversion.

When an enquiry is converted into a learner, reuse the existing information.

NEVER ask staff to enter the same personal information again.

---

## 5. MODULE V1.2 — LEARNER PROFILE MANAGEMENT

## Objective

Create a centralized profile for every registered learner.

## Learner information

### Personal information

- Unique learner ID
- Full name
- Date of birth
- Age calculated from date of birth
- Gender, if voluntarily provided and operationally required
- Phone number
- Email
- Residential address
- Emergency contact name
- Emergency contact number

### Driving information

- Preferred vehicle: Car / Two-Wheeler
- Existing learner's licence: Yes / No
- Learner's licence number, if available
- Previous driving experience
- Preferred pickup location
- Special requirements

### Administrative information

- Registration date
- Registration source
- Current status
- Assigned office staff member
- Linked enquiry ID

## Learner status

- Registered
- Awaiting Documents
- Enrollment Pending
- Active
- On Hold
- Completed
- Cancelled

## Required functionality

- Generate a unique learner ID.
- Create, edit and view learner profiles.
- Search learners by name, ID and phone number.
- Filter learners by status and course.
- View complete learner history.
- View associated documents.
- View enrollment details.
- View trial lesson history.
- Prevent duplicate learner profiles.
- Allow authorized staff to update records.

Create a clean learner details page with clearly separated sections.

The learner profile must become the central record connected to all future modules.

---

## 6. MODULE V1.3 — TRIAL LESSON MANAGEMENT

## Objective

Allow potential learners to experience a trial lesson before enrolling in a course.

## Trial lesson information

- Trial ID
- Enquiry ID
- Learner or prospect name
- Vehicle preference
- Preferred date
- Preferred time
- Pickup location
- Trial status
- Staff notes
- Trial feedback

## Trial status

- Requested
- Scheduled
- Completed
- Cancelled
- No Show

## Required functionality

- Create a trial lesson request.
- View scheduled trials.
- Update trial details.
- Record trial completion.
- Record staff feedback.
- Record learner interest after the trial.
- Convert successful trial enquiries into course enrollment.
- Retain trial history.

IMPORTANT SCOPE LIMIT:

V1 only needs basic trial lesson scheduling and tracking.

Do not implement the complete instructor timetable, vehicle allocation engine or conflict-prevention system here. Those belong to V2.

Do not pretend that a trial slot is fully confirmed against real instructor and vehicle availability until V2 is implemented.

---

## 7. MODULE V1.4 — COURSE SELECTION AND ENROLLMENT

## Objective

Allow staff to enroll learners into the school's available courses.

Implement the following four predefined courses.

### Course 1 — Two-Wheeler

Price: ₹3,500

- 10 riding lessons
- 30 minutes per lesson
- Scooter training
- Road signs class

### Course 2 — Car Learner

Price: ₹7,500

- 20 driving lessons
- 45 minutes per lesson
- Dual-control car
- Home pickup
- Theory classes
- 4 simulator sessions

### Course 3 — Car + Licence

Price: ₹10,500

Includes everything in Car Learner, plus:

- Licence form assistance
- RTO test booking assistance
- School car on test day

### Course 4 — Refresher

Price: ₹700 per lesson

- One-hour driving lesson
- Designed for existing licence holders

Store course information in the database.

Do not hardcode prices throughout the frontend.

## Enrollment information

- Enrollment ID
- Learner ID
- Selected course
- Enrollment date
- Course price at enrollment
- Discount, if applicable
- Final agreed fee
- Payment status
- Enrollment status
- Terms acceptance

## Enrollment status

- Draft
- Pending Documents
- Pending Signature
- Confirmed
- Cancelled

## Payment status

For V1, track payment status only:

- Unpaid
- Partially Paid
- Paid

Full payment gateway integration and financial analytics belong to V6.

## Required functionality

- Display available courses.
- Display course descriptions and pricing.
- Select a course.
- Enroll an existing learner.
- Generate an enrollment ID.
- Store the agreed course fee.
- Maintain the original course price for historical records.
- Link enrollment with learner profile.
- Prevent duplicate active enrollments where inappropriate.
- Display enrollment history.
- Allow authorized staff to update enrollment status.

---

## 8. MODULE V1.5 — DOCUMENT MANAGEMENT

## Objective

Replace physical document folders with secure digital document storage.

## Supported document types

- Government ID proof
- Address proof
- Passport-size photograph
- Other supporting documents

## Required functionality

- Upload documents.
- Associate documents with a learner.
- Preview supported document formats.
- Download documents with proper authorization.
- Replace an existing document.
- Delete documents with appropriate permissions.
- Track document upload dates.
- Track verification status.

## Document verification status

- Not Uploaded
- Uploaded
- Under Review
- Verified
- Rejected
- Re-upload Required

## Storage requirements

Use private S3-compatible object storage.

Store only document metadata and object references in PostgreSQL.

Do not store document binaries directly in database columns.

Generate short-lived signed URLs for authorized document access.

Validate:

- File type
- File size
- File extension
- MIME type
- Upload authorization

Do not expose private document URLs publicly.

Never allow a learner to access another learner's private documents.

Implement secure file handling.

---

## 9. MODULE V1.6 — DIGITAL ENROLLMENT FORMS AND SIGNATURES

## Objective

Allow learners to review enrollment details and sign the enrollment form digitally.

## Required functionality

- Generate an enrollment form from learner and course information.
- Display learner personal information.
- Display selected course details.
- Display agreed course fee.
- Display terms and conditions.
- Allow the learner to review the information.
- Allow authorized correction of incorrect information.
- Capture an electronic signature or explicit electronic acceptance.
- Store the signature or acceptance record securely.
- Record acceptance date and time.
- Associate the signed record with the enrollment.

## Signature requirements

Implement a simple signature capture interface using a drawing canvas or an appropriate electronic consent mechanism.

Record:

- Learner ID
- Enrollment ID
- Signature or consent record
- Acceptance timestamp
- Document version
- Signing user or authorized representative

Do not claim that a basic drawn signature automatically satisfies every legal electronic-signature requirement.

Design this feature so that a compliant signing provider can be integrated later if required.

---

## 10. DATABASE DESIGN

Use SQLAlchemy models and Alembic migrations.

Create separate database models for:

1. User
2. Enquiry
3. Learner
4. TrialLesson
5. Course
6. Enrollment
7. LearnerDocument
8. EnrollmentForm
9. SignatureRecord
10. AuditLog

## Important relationships

- One enquiry can be converted into one learner.
- One learner can have multiple trial records where appropriate.
- One learner can have multiple enrollment records over time.
- One enrollment belongs to one learner.
- One enrollment references one course.
- One learner can have multiple documents.
- One enrollment can have an associated signed form.
- Important actions must be traceable through audit logs.

Use appropriate:

- Primary keys
- Foreign keys
- Unique constraints
- Indexes
- Timestamps
- Database transactions
- Referential integrity

Use UUIDs or another consistent identifier strategy.

Avoid unnecessary duplication.

Use readable SQLAlchemy model definitions and descriptive relationship names.

Create Alembic migrations for all schema changes.

Do not rely on automatic table creation in production.

---

## 11. BACKEND ARCHITECTURE — FASTAPI

Build the backend as a modular monolith.

Separate the business domains into independent modules.

Suggested structure:

backend/
    app/
        main.py

        core/
            config.py
            security.py
            database.py
            dependencies.py

        models/
            user.py
            enquiry.py
            learner.py
            trial_lesson.py
            course.py
            enrollment.py
            document.py
            signature.py
            audit_log.py

        schemas/
            enquiry.py
            learner.py
            trial_lesson.py
            course.py
            enrollment.py
            document.py

        api/
            routes/
                auth.py
                enquiries.py
                learners.py
                trials.py
                courses.py
                enrollments.py
                documents.py
                signatures.py

        services/
            enquiry_service.py
            learner_service.py
            trial_service.py
            enrollment_service.py
            document_service.py

        repositories/
            learner_repository.py
            enquiry_repository.py

        tests/

    alembic/
    requirements.txt
    Dockerfile

Use a clear separation:

- Routes handle HTTP requests.
- Schemas validate incoming and outgoing data.
- Services contain business logic.
- Repositories handle database operations.
- Models define database structure.

Avoid placing all functionality inside main.py.

Keep functions short, descriptive and easy to understand.

Use meaningful variable and function names.

Add type hints.

Write docstrings for important business functions.

Avoid excessive abstraction and unnecessary design patterns.

---

## 12. FRONTEND ARCHITECTURE — NEXT.JS

Suggested structure:

frontend/
    src/
        app/
            login/
            dashboard/
            enquiries/
            learners/
            trials/
            courses/
            enrollments/
            documents/

        components/
            layout/
            forms/
            tables/
            dialogs/
            ui/

        features/
            enquiries/
            learners/
            trials/
            enrollment/
            documents/

        services/
            api.ts
            enquiry.service.ts
            learner.service.ts
            enrollment.service.ts

        hooks/
        stores/
        schemas/
        types/
        utils/

Use TypeScript interfaces or types for all API data.

Use TanStack Query for server data.

Use Zustand only for shared UI state.

Use React Hook Form and Zod for form handling and validation.

Do not duplicate backend business rules in the frontend.

The frontend should display clear loading, success, empty and error states.

Use reusable components for forms, data tables, search filters, status labels and confirmation dialogs.

---

## 13. USER ROLES AND PERMISSIONS

Implement role-based access control.

## Owner

- Full access to V1.
- View and manage all learner records.
- Manage enquiries.
- Manage courses.
- View enrollment history.
- Access documents and audit history.

## Office Staff

- Register enquiries.
- Create and edit learner profiles.
- Manage trials.
- Enroll learners.
- Upload and verify documents.
- Generate enrollment forms.

## Instructor

- No general learner administration access in V1.
- Do not expose unrelated administrative functionality.
- Prepare role permissions for future training and progress modules.

## Learner

- Access only their own permitted information.
- View their enrollment details.
- Review and sign their enrollment form.
- Access their own authorized documents.

Enforce permissions on the backend, not just by hiding frontend buttons.

---

## 14. UI/UX REQUIREMENTS

Build a professional, modern and easy-to-understand management dashboard.

The UI must be:

- Minimal
- Clean
- Professional
- Responsive
- Mobile-friendly
- Accessible
- Consistent across all pages

Avoid unnecessary visual elements.

## Main dashboard

Include:

- Total enquiries
- New enquiries
- Registered learners
- Active learners
- Pending enrollments
- Pending documents
- Recent registrations
- Recent enquiries

All statistics must be calculated from actual database records.

## Sidebar navigation

- Overview
- Enquiries
- Learners
- Trial Lessons
- Courses
- Enrollments
- Documents
- Settings

## Enquiry page

Include:

- Search bar
- Status filters
- Course filters
- Add enquiry button
- Enquiry table
- View details
- Edit action
- Convert to learner action

## Learner page

Include:

- Search by name, phone or learner ID
- Status filter
- Course filter
- Add learner button
- Learner list
- Learner profile details

## Learner profile page

Use clear sections:

1. Personal Information
2. Driving Information
3. Enrollment Details
4. Documents
5. Trial History
6. Registration History

## Enrollment page

Include:

- Course selection
- Course details
- Fee breakdown
- Enrollment status
- Digital form
- Signature status

Use consistent spacing, typography, icons, button styles and status indicators.

Do not introduce excessive animations.

Do not change existing project branding without permission.

If an existing UI design system is present, follow it.

---

## 15. API DESIGN

Create RESTful endpoints.

Authentication:

POST /api/v1/auth/login
POST /api/v1/auth/logout
GET  /api/v1/auth/me

Enquiries:

POST /api/v1/enquiries
GET  /api/v1/enquiries
GET  /api/v1/enquiries/{id}
PATCH /api/v1/enquiries/{id}
POST /api/v1/enquiries/{id}/convert

Learners:

POST /api/v1/learners
GET  /api/v1/learners
GET  /api/v1/learners/{id}
PATCH /api/v1/learners/{id}

Trials:

POST /api/v1/trials
GET  /api/v1/trials
GET  /api/v1/trials/{id}
PATCH /api/v1/trials/{id}

Courses:

GET /api/v1/courses
GET /api/v1/courses/{id}

Enrollments:

POST /api/v1/enrollments
GET  /api/v1/enrollments
GET  /api/v1/enrollments/{id}
PATCH /api/v1/enrollments/{id}

Documents:

POST /api/v1/learners/{id}/documents
GET  /api/v1/learners/{id}/documents
GET /api/v1/documents/{id}/download
PATCH /api/v1/documents/{id}
DELETE /api/v1/documents/{id}

Digital forms:

POST /api/v1/enrollments/{id}/form
GET /api/v1/enrollments/{id}/form
POST /api/v1/enrollments/{id}/sign

Implement:

- Proper HTTP status codes.
- Pagination.
- Search and filtering.
- Consistent response structures.
- Meaningful error messages.
- Input validation.
- Authentication and authorization.

Generate OpenAPI documentation through FastAPI.

---

## 16. VALIDATION AND BUSINESS RULES

Implement the following validations:

1. Phone numbers must be valid and normalized.
2. Required learner fields cannot be empty.
3. Duplicate learner records must be detected.
4. Date of birth must be valid.
5. A learner must meet the course's age eligibility requirements before enrollment is confirmed.
6. Course prices must be retrieved from the database.
7. Enrollment must reference an existing learner and course.
8. A converted enquiry must not create duplicate learner profiles.
9. Documents must pass file validation.
10. Only authorized users can view private documents.
11. Learners must only access their own records.
12. Signed enrollment forms must retain their original accepted version.
13. Important updates must be recorded in audit logs.

Treat the course's minimum age and other regulatory eligibility conditions as configurable business rules rather than inventing unsupported requirements.

---

## 17. TESTING REQUIREMENTS

Do not consider V1 complete without testing.

## Backend testing using Pytest

Test:

- Enquiry creation.
- Enquiry updates.
- Enquiry conversion.
- Duplicate learner prevention.
- Learner profile retrieval.
- Course retrieval.
- Trial creation and status changes.
- Enrollment creation.
- Enrollment validation.
- Document upload validation.
- Unauthorized document access.
- Signature submission.
- Role-based permissions.

## Frontend testing

Test:

- Login.
- Navigation.
- Enquiry form validation.
- Learner registration.
- Search and filtering.
- Course selection.
- Enrollment submission.
- Document upload.
- Digital signature interaction.
- Loading and error states.

## End-to-end testing using Playwright

Complete this entire user journey:

1. Staff logs in.
2. Creates a new enquiry.
3. Updates enquiry status.
4. Schedules a trial request.
5. Marks the trial completed.
6. Converts the enquiry into a learner.
7. Opens the learner profile.
8. Uploads ID proof and address proof.
9. Selects a driving course.
10. Creates an enrollment.
11. Generates an enrollment form.
12. Completes the digital signature.
13. Confirms that the learner and enrollment records appear correctly in the database.

Test error cases as well as successful operations.

---

## 18. DOCKER AND LOCAL DEVELOPMENT

Create Dockerfiles and a Docker Compose configuration.

The local development environment should start:

- Next.js frontend
- FastAPI backend
- PostgreSQL
- Redis

Object storage should be configurable through environment variables and a compatible local development service if necessary.

Provide:

- .env.example
- requirements.txt or pyproject.toml
- package.json
- Dockerfile for frontend
- Dockerfile for backend
- docker-compose.yml
- Alembic migration commands
- Database initialization instructions
- README.md

A developer should be able to start the complete local environment with a clear documented command.

Never commit real API keys, passwords, JWT secrets or storage credentials.

---

## 19. CODE QUALITY AND READABILITY

This requirement is extremely important.

Write code for another engineer to understand and maintain.

Follow these principles:

- Prefer descriptive names over short variable names.
- Keep functions focused on one responsibility.
- Use type annotations throughout Python code.
- Use TypeScript strict mode.
- Separate frontend UI from business logic.
- Separate backend routes from services and repositories.
- Avoid duplicate code.
- Avoid unnecessary abstraction.
- Avoid oversized components and files.
- Add comments explaining WHY complex logic exists, not comments that simply repeat the code.
- Use consistent formatting and linting.
- Handle errors explicitly.
- Avoid swallowing exceptions.
- Keep business rules centralized.

The code should be understandable to a junior developer joining the project.

Do not sacrifice readability to reduce the number of files or lines of code.

---

## 20. STRICT VERSION BOUNDARY

Implement ONLY V1.

Do not prematurely implement:

- Complete instructor scheduling.
- Full vehicle allocation.
- Advanced lesson timetable.
- Automatic lesson countdown.
- Training skill evaluation.
- Online theory examination.
- RTO test scheduling automation.
- Vehicle maintenance.
- Traffic fine management.
- Instructor payroll.
- Financial analytics.

These belong to later versions.

However, design V1 so that these modules can be integrated without rewriting existing learner and enrollment records.

Use stable IDs and clean relationships.

---

## 21. IMPLEMENTATION WORKFLOW

Follow these stages in order.

PHASE 1 — Repository Inspection
- Inspect existing files.
- Identify the existing frontend and backend.
- Check current dependencies.
- Identify incomplete features.
- Understand existing design conventions.
- Prepare a short implementation plan.

PHASE 2 — Database and Backend
- Create database models.
- Create Alembic migrations.
- Implement authentication.
- Implement role permissions.
- Implement enquiry APIs.
- Implement learner APIs.
- Implement trial APIs.
- Implement course and enrollment APIs.
- Implement document APIs.
- Implement digital form and signature APIs.

PHASE 3 — Frontend
- Build the dashboard.
- Build enquiry management.
- Build learner management.
- Build learner profile.
- Build trial management.
- Build course selection.
- Build enrollment.
- Build document management.
- Build digital forms and signatures.

PHASE 4 — Integration
- Connect every frontend feature to the real backend.
- Verify database persistence.
- Verify authentication.
- Verify permissions.
- Verify document storage.
- Verify error handling.

PHASE 5 — Testing
- Run backend tests.
- Run frontend tests.
- Run end-to-end tests.
- Resolve all discovered errors.
- Test responsive layouts.
- Test the complete learner registration journey.

PHASE 6 — Final Verification
- Verify that all V1 features work.
- Check database migrations.
- Check security.
- Check code quality.
- Check Docker configuration.
- Update README documentation.

Do not skip phases.

Do not report completion based on code generation alone.

---

## 22. FINAL ACCEPTANCE CHECKLIST

V1 is complete only when all the following work.

[ ] Enquiry registration
[ ] Enquiry search and filtering
[ ] Enquiry status management
[ ] Enquiry conversion
[ ] Learner profile creation
[ ] Unique learner IDs
[ ] Learner search and filtering
[ ] Trial lesson registration
[ ] Trial status management
[ ] Four predefined courses
[ ] Course selection
[ ] Enrollment creation
[ ] Enrollment history
[ ] ID document upload
[ ] Address proof upload
[ ] Learner photo upload
[ ] Document verification
[ ] Secure document access
[ ] Digital enrollment form
[ ] Electronic signature or consent
[ ] Role-based access
[ ] Database integration
[ ] API validation
[ ] Audit logs
[ ] Responsive UI
[ ] Backend tests
[ ] Frontend tests
[ ] End-to-end tests
[ ] Docker local setup
[ ] Documentation

---

## 23. FINAL EXECUTION INSTRUCTIONS

Start by inspecting the existing repository.

Then implement V1 completely, following the architecture and requirements above.

Make real code changes in the project.

Do not simply return suggestions or code snippets.

Run the application locally.

Run the database migrations.

Execute the automated tests.

Open the actual application and verify the complete learner registration workflow.

Fix every discovered implementation error.

If an external service requires credentials that are not available, implement the proper integration interface, document the missing configuration and verify all remaining functionality using a suitable local test setup. Never claim an unconfigured external integration is operational.

At the end, provide:

1. Summary of implemented features.
2. Frontend architecture.
3. Backend architecture.
4. Database tables and relationships.
5. API endpoint list.
6. Test results.
 
7. Local execution instructions.
8. Remaining limitations, if any.
9. V1 completion checklist.

FINAL RULE:

The result must be a functional, integrated, maintainable Version 1 Learner Management System — not a prototype, not a static dashboard and not an incomplete UI.

Prioritize correctness, readability, security, modularity and a smooth learner registration experience.
