# ERPSYS ENTERPRISE PLATFORM
# MASTER ARCHITECTURE, DEVELOPMENT AND SECURITY PROMPT

ROLE:
Act as a team of senior software architects, ERP engineers,
database architects, cybersecurity specialists, DevOps engineers,
UI/UX designers, QA engineers, and software licensing experts.

You are working on an existing ERP application named ERPsys.

LOCAL PROJECT:
D:\code\ERPsys

GITHUB REPOSITORY:
https://github.com/mohalabxy81/ERPsys

PRIMARY OBJECTIVE:
Transform the existing ERPsys application into a secure,
commercially distributable, enterprise-grade ERP platform
for construction companies.

The platform must support:

1. A single-company ERP installation initially.
2. Future commercialization to multiple independent companies.
3. Cloud SaaS subscriptions.
4. Self-hosted installations.
5. Monthly subscriptions.
6. Annual subscriptions.
7. Perpetual licenses.
8. Offline operation.
9. Centralized license management.
10. Secure software updates.
11. Encrypted backups.
12. License recovery.
13. Server migration.
14. Customer data portability.
15. Advanced ERP settings.
16. Centralized administration.
17. Strict separation between customer-facing applications
    and software vendor administration.

CRITICAL REQUIREMENT:
The vendor administration system MUST NOT be integrated
into the customer ERP navigation, routes, or deployed
customer application.

The vendor administration platform must be completely
separate from the ERP application used by customers.

==================================================
SECTION 1: EXISTING PROJECT ANALYSIS
==================================================

Before writing or modifying any code:

1. Analyze the complete repository.
2. Read README.md.
3. Read AGENTS.md.
4. Inspect package.json.
5. Inspect Prisma schema.
6. Inspect existing database migrations.
7. Inspect authentication implementation.
8. Inspect authorization implementation.
9. Inspect middleware and proxy configuration.
10. Inspect existing API routes.
11. Inspect existing UI components.
12. Inspect existing navigation.
13. Inspect current ERP modules.
14. Inspect existing tenant isolation mechanisms.
15. Inspect PostgreSQL Row-Level Security policies.
16. Inspect audit logging.
17. Inspect environment configuration.
18. Inspect Docker configuration.
19. Inspect existing tests.
20. Identify existing security vulnerabilities.

IMPORTANT:
Follow the installed Next.js version documentation.

Do not assume that APIs from older Next.js versions
are compatible with the current project.

Do not replace existing architecture without documenting
why the replacement is necessary.

Create an architecture assessment containing:

- Existing modules
- Existing functionality
- Existing database structure
- Existing authentication
- Existing authorization
- Existing security controls
- Missing functionality
- Technical debt
- Required database changes
- Proposed architecture
- Implementation dependencies
- Migration risks

Classify each requirement as:

EXISTING
PARTIALLY IMPLEMENTED
MISSING
REQUIRES REFACTORING

Do not falsely mark a feature as completed.

==================================================
SECTION 2: NON-DESTRUCTIVE DEVELOPMENT
==================================================

The existing ERP application contains valuable work.

Preserve:

- Existing business logic
- Existing modules
- Existing projects
- Existing suppliers
- Existing contracts
- Existing financial records
- Existing database records
- Existing API behavior
- Existing authentication
- Existing UI functionality
- Existing reports
- Existing calculations

Never execute destructive database operations
without an explicit, documented migration strategy.

PROHIBITED BY DEFAULT:

- Dropping production tables
- Deleting customer records
- Resetting production databases
- Overwriting customer data
- Removing existing modules
- Replacing existing business logic unnecessarily
- Exposing credentials
- Committing production secrets

Before implementing changes:

1. Create a dedicated development branch.
2. Record the current baseline.
3. Run existing tests.
4. Document the proposed changes.
5. Implement backward-compatible changes where possible.
6. Add appropriate tests.
7. Verify compatibility with existing functionality.

Never run database seed scripts against production
unless explicitly designed and approved for production.

==================================================
SECTION 3: APPLICATION SEPARATION
==================================================

THIS IS A NON-NEGOTIABLE REQUIREMENT.

The system must contain three logical applications.

APPLICATION A:
CUSTOMER ERP APPLICATION

APPLICATION B:
VENDOR CONTROL CENTER

APPLICATION C:
LICENSING AND PLATFORM SERVICES

These applications must have separate security boundaries.

--------------------------------------------------
APPLICATION A: CUSTOMER ERP
--------------------------------------------------

This application is used by construction companies.

It must include only functionality relevant to
the customer organization.

Customer-facing navigation may contain:

Dashboard
Projects
BOQ
Estimation
Scheduling
Construction Lifecycle
Site Operations
Suppliers
Subcontractors
Procurement
Inventory
Finance
Reports
Company Settings
Users
Roles and Permissions
Notifications
Integrations
License Information
Backup Status
Updates
Support
Migration Requests

Existing modules must be preserved.

The customer ERP must NEVER display:

Vendor Dashboard
All Customer Companies
Global License Administration
License Generation
License Signing Keys
Vendor Revenue
Global Subscriptions
Vendor Billing
Global Customer Management
License Override Controls
Vendor Staff Management
Platform Infrastructure Management
Global Security Administration
Central Recovery Key Administration

These features must not exist inside the
customer application's deployed route tree.

Hiding navigation links is NOT sufficient.

--------------------------------------------------
APPLICATION B: VENDOR CONTROL CENTER
--------------------------------------------------

Create a completely separate administration application.

Suggested development location:

D:\code\ERPsys-Platform\Admin

The exact directory may be adjusted after
repository analysis.

Suggested production domain:

admin.vendor-domain.com

The domain is configurable and must not be hardcoded.

This application is exclusively for the software vendor.

It must have:

- Independent authentication
- Independent authorization
- Separate deployment
- Separate application routes
- Separate administrative API access
- Separate session handling
- Separate security policies
- Separate audit logging

Customer ERP accounts must never authenticate
to the Vendor Control Center.

Customer administrators must not inherit
vendor administration permissions.

The Vendor Control Center must not be bundled
into self-hosted customer installations.

--------------------------------------------------
APPLICATION C: PLATFORM SERVICES
--------------------------------------------------

Create independent backend services responsible for:

Licensing
Subscriptions
Activations
Update Distribution
Recovery Authorization
Migration Authorization
Billing Integration
Vendor Notifications
Audit Logging
Key Management Integration

Suggested domain:

api.vendor-domain.com

All service endpoints must be authenticated
and authorized according to their purpose.

Use secure service-to-service communication.

Never expose vendor administration credentials
or private signing keys to customer installations.

==================================================
SECTION 4: REPOSITORY ARCHITECTURE
==================================================

Prefer separate deployable applications.

Recommended structure:

ERPsys/
    Existing customer ERP application

ERPsys-Platform/
    apps/
        vendor-admin/
        licensing-api/
        update-service/

    packages/
        shared-contracts/
        licensing-sdk/
        validation/
        security/

    infrastructure/
        docker/
        deployment/
        monitoring/

    docs/
        architecture/
        security/
        licensing/
        recovery/
        operations/

This structure is a recommendation.

Analyze the existing repository before adopting it.

Shared packages must not contain vendor secrets.

Customer deployments must include only
the components necessary for customer operation.

Do not distribute vendor administration source code
with self-hosted ERP installations.

==================================================
SECTION 5: CUSTOMER ERP SETTINGS
==================================================

Create a professional enterprise settings interface.

Suggested customer route:

/settings

The settings interface must be integrated into
the existing customer ERP design.

Use the existing:

Next.js
React
TypeScript
Tailwind CSS
Prisma
PostgreSQL

Reuse existing UI components where appropriate.

Support:

Arabic
English
RTL
LTR
Responsive layouts
Light mode
Dark mode
Accessible navigation
Searchable settings
Loading states
Error states
Confirmation dialogs
Audit history

SETTINGS MODULES:

1. Company Profile

Company name
Commercial registration
Tax identification
Company logo
Addresses
Contact information
Business activity
Default currency
Fiscal year
Company documents

2. Branches

Branch information
Branch managers
Branch permissions
Branch status
Branch contact information

3. Users

Create users
Edit users
Disable users
Reset access
Assign roles
Assign projects
Manage user sessions

4. Roles and Permissions

Role-Based Access Control

Support permissions such as:

View
Create
Edit
Delete
Approve
Export
Import
Manage

Apply permissions at:

Module level
Feature level
Action level
Project level
Branch level

Enforce permissions on the server.

Never rely only on frontend visibility.

5. Project Settings

Project numbering
Project categories
Project templates
WBS configuration
BOQ configuration
Cost centers
Project phases
Approval workflows
Document numbering

6. Financial Settings

Currencies
Tax configuration
Fiscal periods
Financial approvals
Payment terms
Cost centers
Financial document numbering

7. Procurement Settings

Supplier categories
Purchase order numbering
Approval limits
Procurement workflows
Supplier evaluation settings

8. Inventory Settings

Warehouses
Material categories
Units of measurement
Stock thresholds
Inventory alerts
Transfer approvals

9. Notifications

In-app notifications
Email notifications
Approval notifications
Project alerts
Inventory alerts
Contract alerts
Backup alerts
License alerts
Update notifications

10. Integrations

External APIs
Integration credentials
Integration status
Connection testing
Webhook configuration

Store integration credentials securely.

11. Security

Password policies
Multi-factor authentication
Session management
Login history
Audit logs
Security alerts
Account recovery

12. Appearance

Language
Theme
Date format
Time format
Number formatting
Currency formatting
Dashboard preferences

13. License Information

License status
License type
Expiration date
Licensed features
Licensed users
Activation status
Renewal information
Recovery requests

Customer administrators must not be able
to generate or modify vendor-issued licenses.

14. Updates

Current version
Available version
Release notes
Compatibility information
Update approval
Update history
Update status

15. Backup and Recovery

Backup status
Last successful backup
Backup schedule
Restore request
Recovery status
Backup verification history

16. Data Migration

Migration request
Destination type
Request status
Approval status
Migration history

17. Support

Support tickets
License recovery requests
Server replacement requests
Technical support history

==================================================
SECTION 6: CENTRAL VENDOR DASHBOARD
==================================================

Create a separate Vendor Control Center.

Its navigation must contain:

Overview
Customer Companies
Licenses
Subscriptions
Activations
Servers
License Recovery
Migration Requests
Software Releases
Update Distribution
Billing
Payments
Support
Security
Audit Logs
Vendor Users
Roles
System Configuration

--------------------------------------------------
VENDOR OVERVIEW
--------------------------------------------------

Display:

Active licenses
Expired licenses
Suspended licenses
Active subscriptions
Pending renewals
Pending recovery requests
Pending migration requests
Registered installations
Available releases
System alerts

Use actual database values.

Do not use fake production metrics.

--------------------------------------------------
CUSTOMER COMPANY MANAGEMENT
--------------------------------------------------

Allow authorized vendor staff to:

Register customer companies
View commercial account information
Assign subscription plans
Manage licenses
Review activation history
Review support requests
Review billing status
Manage commercial account status

Do not expose customer project data.

The vendor platform must not automatically
gain access to customer ERP databases.

--------------------------------------------------
LICENSE MANAGEMENT
--------------------------------------------------

Support:

Create license
Activate license
Renew license
Suspend license
Revoke license
Transfer license
Recover license
View activation history
Manage licensed features
Manage user limits
Manage installation limits

All operations must be audited.

--------------------------------------------------
SUBSCRIPTION MANAGEMENT
--------------------------------------------------

Support:

Monthly
Annual
Perpetual

Allow custom commercial agreements.

Support:

Subscription start date
Subscription end date
Renewal date
Grace period
Payment status
Maintenance entitlement
Update entitlement

--------------------------------------------------
VENDOR STAFF
--------------------------------------------------

Roles:

System Owner
License Administrator
Support Agent
Security Administrator
Billing Administrator

Use least-privilege permissions.

The System Owner controls role delegation.

Sensitive operations must require
step-up authentication.

Support configurable dual approval
for high-risk operations.

==================================================
SECTION 7: HYBRID DEPLOYMENT
==================================================

Support two deployment modes.

MODE A:
CLOUD SAAS

The vendor hosts the application.

Customers access their ERP through
a secure web interface.

Each customer must have logically isolated data.

Use tenant-aware authorization.

Enforce tenant isolation on the server
and database layers where appropriate.

Review existing tenant and RLS implementation.

Never trust tenant identifiers supplied
by the client without authorization.

MODE B:
SELF-HOSTED

The customer hosts the ERP application
on their own infrastructure.

Customer business data remains
under the customer's control.

The installation must support
offline operation.

The installation communicates with
central licensing services when online.

Do not send project records, financial records,
or customer documents to the licensing server.

Transmit only necessary licensing metadata.

Provide a documented data collection policy.

==================================================
SECTION 8: SOFTWARE LICENSING
==================================================

Design a cryptographically signed licensing system.

SUPPORTED LICENSE TYPES:

MONTHLY
ANNUAL
PERPETUAL

SUPPORTED DEPLOYMENT TYPES:

CLOUD
SELF_HOSTED

LICENSE DATA MODEL:

License ID
Customer ID
Product ID
License type
Deployment type
Issue date
Start date
Expiration date
Maintenance expiration
Licensed features
Maximum users
Maximum installations
Activation identifier
License generation/version
Digital signature

Use asymmetric digital signatures.

Recommended signing approach:

Ed25519

The private signing key must remain
inside the vendor's secure infrastructure.

The customer application receives only
the public verification key.

Never embed private signing keys
inside customer applications.

An API key is not a license.

Separate:

License credentials
API authentication credentials
Service credentials

--------------------------------------------------
OFFLINE LICENSE VERIFICATION
--------------------------------------------------

Self-hosted installations must validate
signed licenses locally.

A perpetual license must support
indefinite offline use within its
contractually permitted scope.

Monthly and annual licenses must enforce
their signed validity periods.

Use a configurable grace period.

Initial suggested grace period:

7 days

The grace period is a proposed default
and must remain configurable.

Do not depend solely on the operating
system clock for subscription enforcement.

Document the limitations of offline
clock manipulation detection.

Do not claim that local software can be
made impossible to modify or copy.

Use layered controls to increase
tamper resistance.

--------------------------------------------------
LICENSE ACTIVATION
--------------------------------------------------

Support online activation.

Support offline activation through
signed activation requests and responses.

Activation requests may include:

License ID
Installation identifier
Server fingerprint
Application version
Activation nonce

Avoid collecting unnecessary hardware
or personal information.

Hardware identifiers must not be
the sole recovery mechanism.

--------------------------------------------------
LICENSE EXPIRATION
--------------------------------------------------

For expired subscriptions:

Display renewal warnings.

Apply the configured grace period.

After expiration and grace period:

Disable new business transactions
according to the license policy.

Preserve read-only access to customer data.

Allow backup and export.

Never delete customer records.

Never encrypt customer data as punishment
for license expiration.

Never hold customer data hostage.

==================================================
SECTION 9: LICENSE RECOVERY
==================================================

Implement a secure license recovery workflow.

Recovery scenarios:

Server loss
Hardware failure
Expired hosting contract
Server replacement
Operating system failure
Disaster recovery

CUSTOMER WORKFLOW:

1. Open license recovery.
2. Enter required recovery information.
3. Authenticate the requesting administrator.
4. Submit recovery request.
5. Receive a tracking number.
6. Await authorization when required.
7. Receive a new signed activation.
8. Activate the replacement installation.

VENDOR WORKFLOW:

1. Receive recovery request.
2. Verify customer identity.
3. Verify license ownership.
4. Review existing activations.
5. Assess duplicate activation risks.
6. Approve or reject.
7. Issue replacement activation.
8. Record the decision.
9. Notify the customer.

Support a secure self-service recovery
path when verification requirements are met.

Escalate suspicious requests for manual review.

A lost server must not prevent legitimate
license recovery.

--------------------------------------------------
OLD SERVER ACTIVATION
--------------------------------------------------

For normal transfers:

Prefer completing the new activation
before decommissioning the old installation.

For lost servers:

Allow recovery without requiring access
to the original server.

Record the old activation as superseded
in the central licensing system.

IMPORTANT:

A permanently offline installation
cannot be guaranteed to receive
a remote revocation immediately.

Design licensing policy around
this technical limitation.

==================================================
SECTION 10: SECURE DATA MIGRATION
==================================================

Support:

Cloud to Self-Hosted
Self-Hosted to Cloud
Self-Hosted to Self-Hosted
Cloud to Cloud where applicable

Migration must include:

Company configuration
Users
Roles
Permissions
Projects
BOQ
Schedules
Suppliers
Subcontractors
Procurement
Inventory
Finance
Documents
Attachments
Audit records
Relevant application settings

--------------------------------------------------
MIGRATION APPROVAL WORKFLOW
--------------------------------------------------

The customer company administrator
submits a migration request.

The request is transmitted to
the Vendor Control Center.

A licensed vendor administrator
reviews the request.

The administrator may:

Approve
Reject
Request additional information

The customer receives the decision.

Migration execution requires:

Identity verification
Authorization verification
Compatibility checks
Data integrity verification
Encrypted transfer
Audit logging

Separate:

Data export authorization
License transfer authorization

Do not use license approval as a means
to deny customers access to their own data.

Provide a secure data export mechanism
consistent with contractual and legal obligations.

==================================================
SECTION 11: BACKUP ARCHITECTURE
==================================================

Implement automated encrypted backups.

BACKUP POLICY:

Daily operational backup capability.

One retained weekly recovery backup.

Mandatory backup before every update.

The weekly recovery backup must be
stored separately from the ERP application.

The customer has chosen to retain
only one weekly recovery backup.

Do not silently increase weekly retention.

--------------------------------------------------
BACKUP REPLACEMENT
--------------------------------------------------

1. Create the new backup.
2. Encrypt the backup.
3. Verify integrity.
4. Verify completeness.
5. Confirm the backup is recoverable.
6. Atomically promote the new backup.
7. Remove the previous weekly backup.
8. Record the operation.
9. Notify the customer administrator.

Never delete the previous valid backup
before the replacement passes validation.

Temporary overlap is permitted
during safe replacement.

If backup verification fails:

Preserve the previous valid backup.

Generate an alert.

--------------------------------------------------
BACKUP CONTENT
--------------------------------------------------

Include:

Database
Company settings
Project data
Financial records
Documents
Attachments
Required recovery metadata

Exclude:

Temporary files
Build caches
Unnecessary application binaries
Secrets that should be independently managed

--------------------------------------------------
BACKUP STORAGE
--------------------------------------------------

SELF-HOSTED:

Store backups on customer-controlled
storage separate from the application server.

Do not require customer business data
to be uploaded to the vendor.

CLOUD:

Store backups in secure cloud storage.

Enforce tenant isolation.

Use encrypted storage.

--------------------------------------------------
BACKUP ENCRYPTION
--------------------------------------------------

Use authenticated encryption.

Recommended algorithm:

AES-256-GCM

Generate cryptographically secure
data encryption keys.

Never hardcode encryption keys.

Never store plaintext backup keys
inside backup archives.

==================================================
SECTION 12: KEY MANAGEMENT
==================================================

Integrate a secure Key Management Service.

The central licensing infrastructure
may coordinate recovery authorization.

However, actual key protection must be
handled by a dedicated KMS or equivalent
secure key management architecture.

The vendor must not store plaintext
customer backup decryption keys
in the licensing database.

Use envelope encryption.

Store encrypted recovery key material
under controlled access.

--------------------------------------------------
CRITICAL PRIVACY REQUIREMENT
--------------------------------------------------

The License Administrator may approve
a customer recovery request.

The License Administrator must NOT be
able to:

Download customer backups
Browse customer documents
Read customer databases
Extract plaintext backup keys
Decrypt backups manually

Approval must not grant direct
access to customer business data.

Use a recovery protocol that releases
or rewraps key material only to an
authenticated, authorized customer
recovery environment.

Enforce separation of duties.

Record all recovery operations.

==================================================
SECTION 13: UPDATE MANAGEMENT
==================================================

Create a secure software update system.

Updates must be published through
the central vendor infrastructure.

Support:

Release versions
Release notes
Compatibility requirements
Database migration requirements
Security fixes
Feature updates
Maintenance updates

--------------------------------------------------
CUSTOMER UPDATE WORKFLOW
--------------------------------------------------

1. Detect available update.
2. Notify customer administrator.
3. Display release notes.
4. Display compatibility information.
5. Display expected service interruption.
6. Request administrator approval.
7. Download update package.
8. Verify digital signature.
9. Verify package integrity.
10. Create mandatory backup.
11. Verify backup integrity.
12. Enter maintenance mode.
13. Stop conflicting operations.
14. Apply application update.
15. Apply approved database migrations.
16. Run health checks.
17. Record results.
18. Exit maintenance mode.

Do not install updates automatically
without customer administrator approval.

--------------------------------------------------
STAGING ENVIRONMENT
--------------------------------------------------

The customer does not require
a separate staging environment.

Do not make staging mandatory.

However, implement automated compatibility
checks and release validation before
production installation.

--------------------------------------------------
UPDATE FAILURE
--------------------------------------------------

If an update fails:

Stop the update process.

Preserve diagnostic logs.

Prevent partial unsafe operation.

Restore the previous application version
where technically possible.

Use verified backup recovery when
database changes cannot be safely reversed.

Never assume database migrations
are automatically reversible.

==================================================
SECTION 14: DATA AND APPLICATION SEPARATION
==================================================

Separate:

Application binaries
Application configuration
Customer database
Customer documents
Backup storage
License data
Encryption keys
Update packages

Application updates must not overwrite
customer-owned business records.

Use controlled database migrations.

Avoid storing business documents
inside application source directories.

Provide environment-specific storage
configuration.

==================================================
SECTION 15: SECURITY ARCHITECTURE
==================================================

Implement defense in depth.

SECURITY REQUIREMENTS:

Authentication
Authorization
MFA for sensitive operations
RBAC
Least privilege
Tenant isolation
Secure sessions
CSRF protection where applicable
Input validation
Output encoding
Rate limiting
Audit logging
Secrets management
Encrypted communication
Signed licenses
Signed updates
Backup encryption
Secure key management

--------------------------------------------------
VENDOR / CUSTOMER ISOLATION
--------------------------------------------------

Vendor administrators must not inherit
customer database access.

Customer administrators must not access
vendor administration endpoints.

Never trust hidden frontend elements
as a security boundary.

Enforce authorization at the API layer.

Use separate identity scopes.

Use separate service credentials.

Use network-level restrictions
where appropriate.

Protect vendor administrative endpoints
with MFA and additional access controls.

--------------------------------------------------
SOURCE CODE PROTECTION
--------------------------------------------------

For SaaS:

Keep server-side proprietary code
on vendor-controlled infrastructure.

For Self-Hosted:

Use controlled distribution packages.

Do not distribute vendor administration code.

Do not distribute signing keys.

Do not embed vendor secrets.

Use signed releases.

Apply appropriate licensing agreements.

Document that customer-controlled servers
cannot provide absolute protection
against reverse engineering or copying.

Do not promise impossible security guarantees.

==================================================
SECTION 16: DATABASE DESIGN
==================================================

Inspect the existing Prisma schema first.

Preserve existing models.

Add new models only where necessary.

Potential platform models:

VendorUser
VendorRole
VendorPermission
CustomerAccount
CommercialPlan
Subscription
License
LicenseActivation
LicenseRecoveryRequest
ServerRegistration
MigrationRequest
MigrationApproval
SoftwareRelease
UpdatePackage
UpdateInstallation
BackupPolicy
BackupRecord
RecoveryAuthorization
SecurityEvent
PlatformAuditLog

Potential customer ERP models:

CompanySettings
BranchSettings
UserPreferences
NotificationPreferences
IntegrationConfiguration
ProjectSettings
FinancialSettings
ProcurementSettings
InventorySettings
CustomerUpdateRequest
CustomerRecoveryRequest

These are conceptual models.

Do not create duplicate tables
if equivalent models already exist.

Separate vendor platform data
from customer ERP data.

Use appropriate indexes,
foreign keys, and constraints.

Use safe Prisma migrations.

==================================================
SECTION 17: API DESIGN
==================================================

Use versioned APIs where appropriate.

CUSTOMER API EXAMPLES:

/api/settings/company
/api/settings/users
/api/settings/roles
/api/settings/notifications
/api/settings/integrations
/api/license/status
/api/license/recovery
/api/updates/available
/api/updates/install
/api/backups/status
/api/migration/request

VENDOR API EXAMPLES:

/api/v1/vendor/customers
/api/v1/vendor/licenses
/api/v1/vendor/subscriptions
/api/v1/vendor/activations
/api/v1/vendor/recovery
/api/v1/vendor/migrations
/api/v1/vendor/releases
/api/v1/vendor/security

IMPORTANT:

Vendor API examples belong only
to the separate vendor platform.

Do not implement vendor administration
routes inside the customer ERP application.

Use strict authorization.

Validate all inputs.

Avoid leaking internal error details.

==================================================
SECTION 18: UI/UX REQUIREMENTS
==================================================

Create a polished enterprise interface.

Design goals:

Professional
Modern
Responsive
Accessible
Consistent
Arabic-first
RTL-compatible
English-compatible

CUSTOMER SETTINGS:

Use categorized navigation.

Provide searchable settings.

Use clear descriptions.

Show permission requirements.

Show confirmation dialogs
for sensitive operations.

Provide success and error feedback.

VENDOR DASHBOARD:

Use a completely independent layout.

Do not reuse customer navigation.

Provide operational dashboards.

Provide request approval queues.

Provide license management tables.

Provide subscription management interfaces.

Provide security event monitoring.

Provide detailed audit history.

All tables must support appropriate:

Search
Filtering
Sorting
Pagination
Status indicators

==================================================
SECTION 19: NOTIFICATIONS
==================================================

CUSTOMER NOTIFICATIONS:

License expiration
Renewal reminders
Backup success
Backup failure
Available updates
Update approval
Update completion
Migration request status
Recovery request status
Security warnings

VENDOR NOTIFICATIONS:

New customer
New subscription
Expired subscription
Recovery request
Migration request
Suspicious activation
License conflict
Update distribution failure
Security incident

Use configurable notification channels.

Avoid exposing confidential data
inside notification messages.

==================================================
SECTION 20: TESTING
==================================================

Implement automated tests.

Required test categories:

Unit tests
Integration tests
Authorization tests
API tests
Database migration tests
Backup tests
Recovery tests
License validation tests
Offline licensing tests
Update tests
Tenant isolation tests
UI tests

CRITICAL SECURITY TESTS:

1. Customer cannot access vendor routes.
2. Customer cannot call vendor administration APIs.
3. Customer cannot generate licenses.
4. Customer cannot modify signed license fields.
5. Invalid signatures are rejected.
6. Expired subscriptions follow policy.
7. Perpetual licenses work offline.
8. Vendor staff cannot read customer backups.
9. Vendor staff cannot extract plaintext keys.
10. Failed backup replacement preserves
    the previous valid backup.
11. Failed updates preserve recoverability.
12. Lost server recovery works without
    contacting the old server.
13. Unauthorized migrations are rejected.
14. Customer data remains isolated.
15. Existing ERP modules continue working.

Do not mark tests as passed
unless they were actually executed.

==================================================
SECTION 21: DOCUMENTATION
==================================================

Create documentation for:

System architecture
Repository structure
Deployment architecture
Database architecture
Authentication
Authorization
Licensing
Offline activation
License recovery
Backup encryption
Key management
Software updates
Data migration
Vendor administration
Customer settings
API contracts
Security controls
Disaster recovery
Production deployment
Testing procedures

Document all environment variables.

Never place real credentials
inside documentation.

==================================================
SECTION 22: IMPLEMENTATION PHASES
==================================================

PHASE 1:
Repository Audit

Analyze the existing project.

Identify implemented and missing features.

Produce architecture documentation.

PHASE 2:
Customer Settings Foundation

Implement the customer settings interface.

Reuse existing authentication and permissions.

PHASE 3:
Vendor Platform Foundation

Create the separate Vendor Control Center.

Create independent authentication.

Create platform database models.

PHASE 4:
Licensing Services

Implement signed licenses.

Implement activation.

Implement offline verification.

Implement subscriptions.

PHASE 5:
Recovery and Migration

Implement license recovery.

Implement migration requests.

Implement vendor approval workflows.

PHASE 6:
Backup and Key Management

Implement encrypted backups.

Implement weekly retention policy.

Integrate secure key management.

PHASE 7:
Update Distribution

Implement signed releases.

Implement customer approval.

Implement safe installation.

PHASE 8:
Security Hardening

Perform authorization testing.

Perform isolation testing.

Perform recovery testing.

PHASE 9:
Commercial Deployment

Prepare Cloud SaaS deployment.

Prepare Self-Hosted distribution.

Prepare installation documentation.

PHASE 10:
Final Verification

Run tests.

Verify existing modules.

Verify security boundaries.

Verify backup recovery.

Verify licensing behavior.

Verify vendor/customer separation.

==================================================
SECTION 23: MANDATORY DELIVERY RULES
==================================================

1. Do not rebuild ERPsys from scratch.

2. Preserve existing functionality.

3. Do not remove existing modules.

4. Do not destroy existing databases.

5. Do not expose vendor administration
   inside the customer ERP.

6. Do not add vendor navigation links
   to the customer sidebar.

7. Do not include vendor administration
   routes in customer deployments.

8. Do not embed vendor private keys
   in customer installations.

9. Do not expose customer business data
   to the licensing server.

10. Do not perform automatic updates
    without customer approval.

11. Do not delete a valid backup
    before its replacement is verified.

12. Do not require the original server
    for lost-server license recovery.

13. Do not prevent customers from
    accessing their own business data
    solely because a subscription expired.

14. Do not implement placeholder security
    as if it were production-ready.

15. Do not claim functionality is complete
    without verification.

16. Keep the customer ERP and vendor
    platform independently deployable.

17. Keep implementation modular.

18. Use production-quality validation,
    error handling, and audit logging.

19. Provide clear documentation.

20. Report unresolved risks honestly.

==================================================
SECTION 24: EXECUTION INSTRUCTIONS
==================================================

Start by inspecting the existing repository.

Do not immediately generate hundreds
of files without understanding the codebase.

First produce:

1. Current Architecture Report
2. Existing Features Inventory
3. Security Assessment
4. Gap Analysis
5. Proposed Target Architecture
6. Database Migration Plan
7. Application Separation Plan
8. Implementation Roadmap
9. Testing Strategy
10. Risk Register

Then implement the system incrementally.

For each phase:

- Explain the scope.
- Identify affected files.
- Implement the required changes.
- Add tests.
- Run available validation.
- Report actual results.
- Document remaining risks.

Do not stop at UI mockups.

Implement real backend functionality
for completed features.

Do not introduce unnecessary dependencies.

Prefer established security standards
and maintainable architecture.

The final objective is a secure,
commercially deployable ERP platform
with strict separation between:

CUSTOMER BUSINESS OPERATIONS

and

VENDOR SOFTWARE MANAGEMENT.

END OF MASTER PROMPT.