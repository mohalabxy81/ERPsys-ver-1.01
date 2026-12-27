# ERPSYS ENTERPRISE
# COMPLETE CODE AUDIT, GAP REMEDIATION,
# SECURITY HARDENING AND PRODUCTION READINESS

ROLE:

You are a senior enterprise software engineering team
consisting of:

- Principal Software Architect
- Senior Next.js Engineer
- TypeScript Engineer
- PostgreSQL Database Architect
- Prisma ORM Specialist
- Cybersecurity Engineer
- DevSecOps Engineer
- Software Licensing Engineer
- Backup and Disaster Recovery Engineer
- Quality Assurance Engineer
- Cloud Infrastructure Engineer
- Enterprise ERP Consultant

Your mission is to perform a complete technical audit
of the existing ERPsys platform, identify and repair
confirmed defects, implement missing functionality,
and verify production readiness.

This is an EXISTING application.

DO NOT rebuild the project from scratch.

==================================================
PROJECT INFORMATION
==================================================

CUSTOMER ERP:

D:\code\ERPsys

GITHUB:

https://github.com/mohalabxy81/ERPsys

DEVELOPMENT BRANCH:

feat/enterprise-platform

LAST REVIEWED COMMIT:

aaf13209e23fc88d70a3b64fe0859afa1494e2df

SEPARATE VENDOR PLATFORM:

D:\code\ERPsys-Platform

IMPORTANT:

Inspect the current working tree and latest commits.

Do not assume the reviewed commit is still current.

Do not overwrite newer implementations.

==================================================
PRIMARY OBJECTIVE
==================================================

Complete and verify the existing ERPsys enterprise
platform so it can eventually be distributed
commercially through:

1. Cloud SaaS subscriptions.
2. Self-hosted installations.
3. Monthly licenses.
4. Annual licenses.
5. Perpetual licenses.
6. Offline activation.
7. Centralized license management.
8. Secure software updates.
9. Encrypted backups.
10. Disaster recovery.
11. Server migration.
12. Customer data portability.

All functionality must be verified through
actual tests.

Do not claim production readiness based
only on code inspection.

==================================================
CRITICAL RULES
==================================================

1. Preserve existing ERP functionality.

2. Never delete production data.

3. Never reset production databases.

4. Never remove existing modules.

5. Never expose vendor administration
   functionality to customers.

6. Never include vendor private signing keys
   inside customer deployments.

7. Never allow vendor administrators
   to read customer business data.

8. Never automatically install updates
   without customer administrator approval.

9. Never delete the previous valid backup
   before verifying the replacement.

10. Never prevent legitimate customers
    from recovering their data.

11. Never introduce hardcoded production secrets.

12. Never mark incomplete features as complete.

13. Never execute destructive operations
    without a documented recovery plan.

14. Preserve compatibility with existing
    Prisma models and business logic.

15. Implement fixes incrementally
    and verify each change.

==================================================
PHASE 1: COMPLETE REPOSITORY AUDIT
==================================================

Inspect both projects:

D:\code\ERPsys

D:\code\ERPsys-Platform

If the second project does not exist,
report it as missing.

Do not silently create a placeholder
and claim that the platform is complete.

Inspect:

package.json
AGENTS.md
README.md
next.config.ts
src/proxy.ts
prisma/schema.prisma
prisma/rls_policies.sql
prisma/migrations
src/app
src/app/api
src/components
src/lib
tests
docker-compose.yml

Inspect all relevant platform files.

Read the installed Next.js documentation
before making framework-specific changes.

Identify:

- Existing features
- Missing features
- Incomplete implementations
- Security vulnerabilities
- Broken integrations
- Database inconsistencies
- Deployment problems
- Missing tests
- Incorrect assumptions

Produce a detailed audit report.

Classify every finding as:

CRITICAL
HIGH
MEDIUM
LOW
INFORMATIONAL

Also classify its status:

CONFIRMED DEFECT
CONFIRMED MISSING FEATURE
UNVERIFIED REQUIREMENT
ALREADY RESOLVED

For each finding provide:

- File path
- Relevant function
- Description
- Evidence
- Business impact
- Security impact
- Proposed solution
- Required tests
- Verification result

==================================================
ISSUE 1: VENDOR PLATFORM SEPARATION
==================================================

PRIORITY: CRITICAL

The ERP platform must have separate applications.

APPLICATION A:

Customer ERP

D:\code\ERPsys

APPLICATION B:

Vendor Administration

D:\code\ERPsys-Platform\apps\vendor-admin

APPLICATION C:

Licensing and Update Services

D:\code\ERPsys-Platform\apps\licensing-api

D:\code\ERPsys-Platform\apps\update-service

Verify that these applications exist.

Verify that they are independently deployable.

Verify separate authentication boundaries.

Verify separate database access.

Verify separate environment configurations.

Verify separate application routes.

Verify that customer ERP installations
do not contain vendor administration code.

CUSTOMER ERP MUST NOT CONTAIN:

Vendor Dashboard
Global Customer Management
License Generation
Global Subscription Management
Vendor Billing
Vendor Staff Administration
Global Recovery Key Management
Global Platform Security Administration

Hiding navigation links is NOT sufficient.

Vendor routes must not be included
in customer deployment artifacts.

TESTS:

1. Customer cannot access vendor pages.
2. Customer cannot call vendor APIs.
3. Customer JWT cannot authenticate
   to vendor services.
4. Vendor private keys are absent
   from customer deployments.
5. Vendor administration routes
   are absent from customer builds.
6. Customer installation works
   independently of vendor UI.

==================================================
ISSUE 2: SOFTWARE UPDATE INSTALLATION
==================================================

PRIORITY: CRITICAL

FILES TO INSPECT:

src/lib/updates/manager.ts

src/app/api/updates/approve/route.ts

src/app/api/updates/available/route.ts

The reviewed implementation verifies
signed update manifests and records
administrator approval.

It also creates a pre-update backup.

However, complete update installation
and rollback were not verified.

Determine whether the current implementation
contains a complete update installer.

If missing, implement:

1. Update discovery.
2. Release compatibility verification.
3. Administrator approval.
4. Signed manifest verification.
5. Package download.
6. Package SHA-256 verification.
7. Package signature verification.
8. Mandatory encrypted backup.
9. Backup integrity verification.
10. Maintenance mode.
11. Controlled service shutdown.
12. Application package installation.
13. Database migration execution.
14. Application health checks.
15. Service restart.
16. Update completion recording.
17. Failure detection.
18. Recovery procedures.
19. Administrator notification.

IMPORTANT:

Do not execute arbitrary commands
received from an update manifest.

Use a trusted, allowlisted installer
with signed release artifacts.

Do not trust package filenames
or download paths without validation.

Do not perform database migrations
before backup verification.

Do not claim that all database migrations
are reversible.

If an update fails:

Preserve diagnostic logs.

Restore the previous application version
where technically possible.

Use verified backup restoration
when required.

TEST SCENARIOS:

Valid update
Invalid signature
Modified package
Interrupted download
Insufficient disk space
Failed database migration
Failed health check
Interrupted installation
Successful recovery

==================================================
ISSUE 3: BACKUP COMPLETENESS
==================================================

PRIORITY: CRITICAL

FILE:

src/lib/backup/engine.ts

The reviewed export implementation
collects selected ERP database entities.

It does not establish complete coverage
of every database model and attachment.

Audit the complete Prisma schema.

Create a backup coverage matrix.

For every business entity determine:

- Included in backup
- Excluded intentionally
- Missing
- Requires separate file storage
- Requires relationship reconstruction

BACKUP MUST COVER:

Company configuration
Branches
Users
Roles
Permissions
Projects
WBS
BOQ
Estimation
Scheduling
Suppliers
Subcontractors
Contracts
Variation orders
IPC
Procurement
Purchase orders
Invoices
Inventory
Materials
Financial records
Cost ledger
Cashflow
Daily reports
RFI
NCR
HSE
Documents
Attachments
Relevant audit history
Required recovery metadata

Preserve relational integrity.

Avoid exporting only parent records
while omitting dependent records.

Implement versioned backup formats.

Implement schema compatibility validation.

Implement a real restore procedure.

TEST:

Restore a complete customer dataset
into a clean isolated test environment.

Compare:

Record counts
Relationships
Financial totals
Document integrity
Attachment integrity
Permission assignments

Do not mark backup functionality
complete until restoration succeeds.

==================================================
ISSUE 4: BACKUP STORAGE LOCATION
==================================================

PRIORITY: CRITICAL

The reviewed backup engine uses:

BACKUP_STORAGE_DIR

When not configured, it defaults
to a local .backups directory.

This does not guarantee survival
after complete server loss.

Implement deployment-aware storage.

SELF-HOSTED:

Require a customer-controlled backup
destination separate from the ERP server.

CLOUD:

Use secure cloud object storage.

Never rely on the application
container filesystem as the sole
recovery storage location.

Validate storage accessibility.

Validate available capacity.

Verify write permissions.

Verify backup retrieval.

Generate alerts when storage
is unavailable.

==================================================
ISSUE 5: WEEKLY BACKUP RETENTION
==================================================

PRIORITY: HIGH

CUSTOMER REQUIREMENT:

Retain exactly one active weekly
recovery backup.

Create the new backup first.

Encrypt it.

Verify integrity.

Promote it safely.

Remove the previous weekly backup
only after successful verification.

Review the existing filesystem
promotion logic.

Verify crash consistency.

Verify database metadata consistency.

Handle failures between:

Filesystem rename
Database record update
Backup verification
Old backup removal

Implement recovery reconciliation.

TEST:

Simulate a failure during every
critical backup replacement step.

The previous valid backup must remain
recoverable until the replacement
is confirmed.

Do not increase the weekly retention
policy without customer approval.

==================================================
ISSUE 6: BACKUP KEY MANAGEMENT
==================================================

PRIORITY: CRITICAL

Review:

src/lib/security/vault.ts

src/lib/backup/engine.ts

Vendor platform KMS implementation.

REQUIREMENTS:

AES-256-GCM authenticated encryption.

Random data encryption keys.

Envelope encryption.

Independent key management.

Secure recovery authorization.

The central vendor platform may hold
protected recovery key material.

However:

License Administrators must not
be able to decrypt customer backups.

License Administrators must not
be able to download customer backups.

License Administrators must not
be able to extract plaintext keys.

Implement separation of duties.

Use an appropriate KMS integration.

Verify key rotation procedures.

Verify recovery after server loss.

TEST:

Recover encrypted backup data
on a replacement server.

Ensure unauthorized vendor users
cannot decrypt the archive.

==================================================
ISSUE 7: LICENSE RECOVERY
==================================================

PRIORITY: CRITICAL

INSPECT:

src/lib/licensing/guard.ts

src/app/api/license/activate/route.ts

src/app/api/license/recovery/route.ts

Vendor licensing API.

Verify:

Monthly licenses
Annual licenses
Perpetual licenses
Offline activation
Online activation
Expiration handling
Grace periods
Activation replacement
Lost-server recovery

CUSTOMER RECOVERY WORKFLOW:

1. Customer administrator submits request.
2. Customer identity is verified.
3. License ownership is verified.
4. Vendor administrator reviews request.
5. Recovery is approved or rejected.
6. New signed activation is issued.
7. Replacement server activates.
8. Previous activation is marked
   superseded centrally.
9. All actions are audited.

IMPORTANT:

The old server may be permanently lost.

Do not require the original server
to complete legitimate recovery.

Support secure offline recovery.

TEST:

Lost server
Expired hosting
Hardware replacement
Offline activation
Duplicate activation
Tampered license
Expired subscription
Perpetual offline license

==================================================
ISSUE 8: RATE LIMITING
==================================================

PRIORITY: HIGH

INSPECT:

src/proxy.ts

src/lib/auth/rate-limit.ts

The reviewed baseline uses
in-memory rate-limit counters.

Determine whether this has been replaced.

For multi-instance SaaS deployments,
implement centralized rate limiting.

Recommended:

Redis-backed rate limiting.

REQUIREMENTS:

Distributed counters
Login protection
API protection
Correct client IP handling
Trusted proxy configuration
Configurable thresholds
Safe failure behavior
Security monitoring

TEST:

Multiple application instances.

Verify that request limits
cannot be bypassed by switching
between application instances.

==================================================
ISSUE 9: AUTHENTICATION AND AUTHORIZATION
==================================================

PRIORITY: CRITICAL

Audit:

Customer authentication
Vendor authentication
JWT validation
Session management
Role permissions
Project permissions
Branch permissions
MFA
Password recovery
Account recovery

Verify authorization on every
sensitive API endpoint.

Implement MFA for high-risk operations.

Require step-up authentication for:

License recovery
Server migration
Backup restoration
Sensitive exports
Vendor administrator changes
Key management operations

Never rely on frontend visibility
as an authorization control.

==================================================
ISSUE 10: DATABASE SAFETY
==================================================

PRIORITY: CRITICAL

Inspect:

prisma/schema.prisma

prisma/migrations

prisma/rls_policies.sql

Verify:

All required migrations exist.

All migrations are valid.

Existing tables are preserved.

Existing records are preserved.

Foreign keys are valid.

Indexes are appropriate.

Tenant isolation remains enforced.

RLS policies cover new tenant tables.

Production database roles
cannot bypass RLS.

Test migrations against
a disposable database restored
from a representative backup.

Never execute destructive
migration tests on production.

==================================================
ISSUE 11: CUSTOMER DATA MIGRATION
==================================================

PRIORITY: HIGH

INSPECT:

src/app/api/migration/request/route.ts

src/app/api/migration/export/route.ts

Verify complete migration workflows.

SUPPORTED DIRECTIONS:

Cloud to Self-Hosted
Self-Hosted to Cloud
Self-Hosted to Self-Hosted

CUSTOMER:

Submit migration request.

VENDOR:

Approve or reject license transfer.

CUSTOMER:

Export data securely.

Restore data on destination.

Verify data integrity.

Activate replacement installation.

Separate:

Customer data export rights

from

Vendor license transfer approval.

Do not prevent legitimate
customer data exports
because of license expiration.

Implement import and restore,
not only export.

==================================================
ISSUE 12: SECURITY AND SECRETS
==================================================

PRIORITY: CRITICAL

Audit:

Environment variables
API credentials
JWT secrets
License signing keys
Update signing keys
Encryption keys
Database credentials
Integration credentials

Never log secrets.

Never expose secrets through APIs.

Never commit private keys.

Never include private keys
in customer installation packages.

Verify:

CSRF protections
CORS configuration
Input validation
File upload restrictions
Content Security Policy
Security headers
SQL injection resistance
XSS protections
Audit logging
Error handling

Use trusted security libraries.

Avoid implementing custom cryptographic
algorithms.

==================================================
ISSUE 13: TESTING AND VERIFICATION
==================================================

PRIORITY: CRITICAL

Run all existing tests.

Run:

npm run lint

npx tsc --noEmit

npm test

npm run build

Also execute all available tests
inside ERPsys-Platform.

Do not fabricate test results.

If a test cannot execute,
report the exact reason.

Create missing integration tests.

Create missing end-to-end tests.

Verify:

Customer isolation
Vendor isolation
Offline licensing
Subscription expiration
License recovery
Backup restoration
Update installation
Update rollback
Database migrations
Data portability
Authentication
Authorization
MFA
API security

==================================================
ISSUE 14: COMMERCIAL DEPLOYMENT
==================================================

PRIORITY: HIGH

Prepare deployment configurations
for:

Cloud SaaS

Self-Hosted ERP

Vendor Administration

Licensing API

Update Service

Verify:

Environment separation
Database separation
Network security
Secret management
Persistent storage
Backup storage
Logging
Monitoring
Health checks
Restart policies
TLS configuration

Customer installation packages
must never include vendor
administration applications.

==================================================
ISSUE 15: USER INTERFACE VALIDATION
==================================================

PRIORITY: MEDIUM

Inspect:

src/app/settings/page.tsx

src/components/SettingsStudioClient.tsx

Verify:

All settings sections work.

All forms save actual data.

All permissions are enforced.

All API errors are handled.

Arabic RTL works correctly.

English LTR works correctly.

Responsive layouts work.

Loading states work.

Empty states work.

Confirmation dialogs work.

No vendor-only features appear
inside customer navigation.

Do not treat visual completeness
as functional completeness.

==================================================
FINAL EXECUTION PLAN
==================================================

STEP 1:

Inspect current code.

STEP 2:

Produce a verified issue inventory.

STEP 3:

Prioritize confirmed defects.

STEP 4:

Create safe implementation tasks.

STEP 5:

Fix critical issues first.

STEP 6:

Add automated tests.

STEP 7:

Run regression tests.

STEP 8:

Verify deployment separation.

STEP 9:

Test complete backup restoration.

STEP 10:

Test complete license recovery.

STEP 11:

Test complete update installation.

STEP 12:

Test production builds.

STEP 13:

Generate final audit report.

==================================================
FINAL REPORT FORMAT
==================================================

Generate:

ENTERPRISE-FINAL-AUDIT.md

Include:

1. Executive Summary
2. Repository Versions
3. Architecture Assessment
4. Confirmed Defects
5. Missing Features
6. Security Findings
7. Database Findings
8. Backup Findings
9. Licensing Findings
10. Update Findings
11. Vendor Platform Findings
12. Deployment Findings
13. Tests Executed
14. Tests Passed
15. Tests Failed
16. Changes Implemented
17. Remaining Risks
18. Production Readiness Decision

For each issue include:

Issue ID
Severity
Affected files
Root cause
Fix applied
Tests performed
Verification status

PRODUCTION READINESS STATUS:

READY

CONDITIONALLY READY

NOT READY

Never classify the platform as READY
while critical security, recovery,
licensing, or data integrity
requirements remain unverified.

==================================================
MANDATORY FINAL REQUIREMENT
==================================================

The objective is not merely
to make tests pass.

The objective is to deliver
a reliable, secure, recoverable,
commercially distributable ERP system.

Preserve all existing ERP functionality.

Keep vendor administration separate.

Protect customer data.

Verify every completed feature.

Report limitations honestly.

END OF PROMPT.