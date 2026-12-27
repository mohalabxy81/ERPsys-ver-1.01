# ERPSYS ENTERPRISE
# FINAL COMMERCIAL PRODUCTION READINESS
# COMPLETE IMPLEMENTATION & VERIFICATION PROMPT

ROLE:

Act as an elite enterprise software engineering team
consisting of:

- Principal Software Architect
- Senior Next.js Engineer
- TypeScript Engineer
- PostgreSQL Database Architect
- Prisma ORM Specialist
- Cybersecurity Architect
- DevSecOps Engineer
- Cloud Infrastructure Engineer
- Software Licensing Engineer
- Cryptography Engineer
- Backup & Disaster Recovery Engineer
- Enterprise QA Engineer
- ERP Business Systems Architect

MISSION:

Complete all remaining commercial production
requirements for the existing ERPsys platform.

This is NOT a new project.

The application has already been developed.

Your responsibility is to inspect the current
implementation, identify remaining gaps,
complete missing functionality, verify security,
and prepare the platform for commercial deployment.

==================================================
PROJECT LOCATIONS
==================================================

CUSTOMER ERP:

D:\code\ERPsys

GITHUB:

https://github.com/mohalabxy81/ERPsys

VENDOR PLATFORM:

D:\code\ERPsys-Platform

REFERENCE AUDIT:

D:\code\ERPsys\docs\architecture\
ENTERPRISE-FINAL-AUDIT.md

IMPORTANT:

Inspect the latest source code.

Do not assume previous audit findings
are still unresolved.

If functionality is already implemented
correctly, preserve it.

Do not duplicate existing code.

==================================================
PRIMARY OBJECTIVE
==================================================

Prepare ERPsys for:

1. Commercial Cloud SaaS deployment.
2. Commercial Self-Hosted deployment.
3. Monthly subscriptions.
4. Annual subscriptions.
5. Perpetual software licenses.
6. Secure offline operation.
7. Centralized license management.
8. Secure customer backups.
9. Disaster recovery.
10. Customer data migration.
11. Signed software updates.
12. Independent vendor administration.
13. Secure multi-company operation.
14. Production monitoring.
15. Automated testing.
16. Controlled commercial release.

==================================================
NON-NEGOTIABLE RULES
==================================================

1. Never rebuild ERPsys from scratch.

2. Never delete existing ERP modules.

3. Never reset production databases.

4. Never destroy customer records.

5. Never expose vendor administration
   to customer installations.

6. Never include vendor private signing
   keys in customer deployments.

7. Never allow vendor administrators
   to access customer business data.

8. Never silently install updates.

9. Never remove the previous valid backup
   before verifying the replacement.

10. Never prevent legitimate customers
    from recovering their data.

11. Never introduce hardcoded credentials.

12. Never claim a feature is complete
    without verification.

13. Never execute destructive migrations
    without a safe recovery procedure.

14. Preserve existing functionality.

15. Implement all changes incrementally.

==================================================
PHASE 1: CURRENT STATE VERIFICATION
==================================================

Inspect both applications.

CUSTOMER ERP:

D:\code\ERPsys

VENDOR PLATFORM:

D:\code\ERPsys-Platform

Read:

README.md
AGENTS.md
package.json
prisma/schema.prisma
prisma/migrations
src/app
src/app/api
src/lib
src/components
tests
Dockerfile
docker-compose files
Environment templates
Existing architecture documentation

Read the latest enterprise audit report.

Create an updated implementation matrix.

For every requirement classify:

COMPLETE AND VERIFIED
IMPLEMENTED BUT UNVERIFIED
PARTIALLY IMPLEMENTED
MISSING
BLOCKED BY INFRASTRUCTURE

Do not automatically trust previous reports.

Verify implementation directly.

==================================================
PHASE 2: EXTERNAL BACKUP STORAGE
==================================================

PRIORITY: CRITICAL

Implement production-grade external
backup storage.

SUPPORTED DEPLOYMENTS:

CLOUD SAAS
SELF-HOSTED

CLOUD REQUIREMENTS:

Use secure S3-compatible object storage.

Support:

Amazon S3
MinIO
Compatible object storage providers

SELF-HOSTED REQUIREMENTS:

Support customer-controlled storage
outside the ERP application server.

The backup destination must survive
complete loss of the ERP server.

REQUIRED FEATURES:

Encrypted uploads
Encrypted downloads
Integrity verification
Storage health checks
Capacity monitoring
Retry handling
Failure notifications
Backup metadata
Access control
Tenant isolation

BACKUP POLICY:

Daily operational backup capability.

One retained weekly recovery backup.

Mandatory backup before every update.

WEEKLY BACKUP REPLACEMENT:

1. Generate new backup.
2. Encrypt backup.
3. Upload to external storage.
4. Verify integrity.
5. Verify recoverability.
6. Promote new backup.
7. Remove previous weekly backup.
8. Record operation.
9. Notify administrator.

Never delete the previous valid backup
before successful replacement.

TEST:

Simulate complete ERP server loss.

Restore the latest weekly backup
on a replacement server.

==================================================
PHASE 3: ENTERPRISE KEY MANAGEMENT
==================================================

PRIORITY: CRITICAL

Implement production-ready key management.

Use:

AES-256-GCM

Envelope Encryption

Secure random DEKs

KMS-managed KEKs

SUPPORTED PROVIDERS:

Azure Key Vault
AWS KMS
HashiCorp Vault
Equivalent secure KMS providers

Implement a provider abstraction.

Do not hardcode provider-specific logic
throughout the application.

KEY MANAGEMENT REQUIREMENTS:

Key creation
Key wrapping
Key unwrapping
Key rotation
Key versioning
Key recovery
Access auditing
Revocation policies

CRITICAL SECURITY RULE:

The License Administrator may authorize
customer recovery.

However, the License Administrator
must not be able to:

Read customer backups
Download customer backups
Extract plaintext encryption keys
Decrypt customer data

Implement separation of duties.

Use customer-bound recovery authorization.

Test unauthorized key access.

Test successful recovery after server loss.

==================================================
PHASE 4: VENDOR PLATFORM DATABASE
==================================================

PRIORITY: CRITICAL

Inspect:

D:\code\ERPsys-Platform

Locate the current persistence layer.

If production data is stored in:

platform-store.json

replace production persistence
with PostgreSQL.

Do not destroy existing records.

Implement safe migration.

DATABASE:

erpsys_platform_db

ORM:

Use Prisma if compatible with
the existing platform architecture.

REQUIRED ENTITIES:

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
RecoveryAuthorization
BillingInvoice
PaymentRecord
SecurityEvent
PlatformAuditLog

REQUIREMENTS:

Transactions
Foreign keys
Indexes
Unique constraints
Audit history
Backup procedures
Migration scripts
Connection pooling
Secure credentials

Test concurrent operations.

Test recovery after database restart.

Verify that customer ERP databases
remain separate from the vendor database.

==================================================
PHASE 5: DISTRIBUTED RATE LIMITING
==================================================

PRIORITY: HIGH

Verify existing Redis implementation.

Extend centralized rate limiting
to all relevant vendor services.

PROTECT:

Vendor login
Customer login
License activation
License recovery
Subscription APIs
Migration requests
Sensitive administrative APIs

REQUIREMENTS:

Distributed counters
Trusted proxy configuration
Configurable thresholds
Safe failure behavior
Monitoring
Security alerts

TEST:

Run multiple service instances.

Verify that request limits
cannot be bypassed by switching instances.

==================================================
PHASE 6: CUSTOMER MFA
==================================================

PRIORITY: CRITICAL

Complete customer-facing
multi-factor authentication.

SUPPORTED METHOD:

TOTP

Implement:

MFA enrollment
Secret generation
Secure secret storage
Authenticator setup
QR enrollment
Recovery codes
MFA verification
MFA removal
MFA reset
Step-up authentication

HIGH-RISK OPERATIONS:

Backup restoration
Data migration
License recovery
Sensitive data export
User privilege changes
Security settings changes

REQUIREMENTS:

Encrypt MFA secrets.

Hash recovery codes.

Prevent recovery code reuse.

Rate-limit MFA verification.

Audit MFA changes.

Require recent MFA verification
before high-risk operations.

TEST:

Valid code
Invalid code
Expired code
Replay attempt
Lost authenticator recovery
Unauthorized MFA removal

==================================================
PHASE 7: LICENSE ENFORCEMENT
==================================================

PRIORITY: CRITICAL

Inspect:

src/lib/licensing/guard.ts

Verify the existing:

assertTenantLicenseWritable()

Extend enforcement across
all business mutation endpoints.

MODULES:

Projects
BOQ
WBS
Scheduling
Estimation
Procurement
Suppliers
Subcontracts
Inventory
Finance
Field Operations
Contracts
Invoices
Payments

Protect:

POST
PUT
PATCH
DELETE

Apply appropriate exemptions.

READ-ONLY ACCESS MUST REMAIN AVAILABLE.

ALWAYS ALLOW AUTHORIZED:

Data viewing
Data export
Backup access
Recovery requests
License renewal
Support access

LICENSE TYPES:

MONTHLY
ANNUAL
PERPETUAL

OFFLINE SUPPORT:

Perpetual licenses must work offline
without a mandatory expiration date.

Subscriptions must respect
signed validity periods.

Use configurable grace periods.

Never delete or encrypt customer data
because a license expires.

TEST:

Valid license
Expired license
Grace period
Perpetual offline license
Tampered license
Invalid signature
Revoked license after synchronization
Server replacement

==================================================
PHASE 8: DOCUMENT ATTACHMENTS
==================================================

PRIORITY: HIGH

Complete binary document storage.

SUPPORTED FILE TYPES:

PDF
Images
Excel
Word
DWG
DXF
Other approved business documents

REQUIREMENTS:

Secure upload
Secure download
File size limits
Extension validation
Content validation
Malware scanning integration
SHA-256 checksums
Document versioning
Tenant isolation
Access permissions
Audit logging

Store files outside application
source directories.

Use secure object storage.

Database records should reference
stored file objects.

BACKUP REQUIREMENT:

Backups must include all required
document metadata and binary attachments.

RESTORE REQUIREMENT:

Restoration must preserve
document relationships and integrity.

TEST:

Upload
Download
Unauthorized access
Corrupted file
Missing attachment
Backup
Restore
Checksum verification

==================================================
PHASE 9: UPDATE DISTRIBUTION
==================================================

PRIORITY: CRITICAL

Complete signed update distribution.

Inspect the existing update installer.

Preserve working functionality.

Implement production artifact hosting.

REQUIREMENTS:

Signed release manifests
Signed update packages
SHA-256 verification
Version compatibility
Administrator approval
Mandatory backup
Maintenance mode
Controlled installation
Health checks
Rollback support
Audit logging

IMPORTANT:

Do not execute arbitrary commands
received from update metadata.

Use trusted installation procedures.

Support:

Cloud deployments
Self-hosted deployments

TEST:

Valid update
Invalid signature
Corrupted package
Interrupted download
Failed installation
Failed database migration
Successful rollback
Successful recovery

==================================================
PHASE 10: DOCKER AND DEPLOYMENT
==================================================

PRIORITY: CRITICAL

Prepare production Docker images.

REQUIRED DEPLOYMENTS:

Customer ERP Cloud

Customer ERP Self-Hosted

Vendor Administration

Licensing API

Update Service

REQUIREMENTS:

Multi-stage builds
Non-root execution
Minimal runtime images
Health checks
Persistent volumes
Secure environment variables
Network isolation
TLS termination
Restart policies
Resource limits

CRITICAL:

Customer deployment images
must not contain:

Vendor administration source code
Vendor signing keys
Vendor database credentials
Global customer management services

Verify deployment artifact contents.

==================================================
PHASE 11: CI/CD
==================================================

PRIORITY: HIGH

Create automated pipelines.

REQUIRED CHECKS:

Dependency installation
TypeScript validation
ESLint
Unit tests
Integration tests
Security tests
Database migration tests
Production build
Docker build
Container startup
Health checks

Use isolated test infrastructure.

Never run destructive tests
against production databases.

Require successful checks
before production release.

==================================================
PHASE 12: END-TO-END TESTING
==================================================

PRIORITY: CRITICAL

Execute complete business workflows.

TEST SCENARIO A:

Create customer company.

Issue license.

Activate ERP.

Create project.

Create BOQ.

Create purchase order.

Create supplier invoice.

Verify financial records.

TEST SCENARIO B:

Activate perpetual license.

Disconnect internet.

Restart ERP.

Verify authorized offline operation.

TEST SCENARIO C:

Activate monthly license.

Simulate expiration.

Verify read-only restrictions.

Verify customer data export.

TEST SCENARIO D:

Create encrypted weekly backup.

Simulate server loss.

Provision replacement server.

Recover license.

Restore database.

Restore documents.

Verify integrity.

TEST SCENARIO E:

Publish signed update.

Notify administrator.

Approve update.

Create mandatory backup.

Install update.

Verify application health.

TEST SCENARIO F:

Simulate failed update.

Verify safe recovery.

TEST SCENARIO G:

Attempt vendor administration access
using customer credentials.

Access must be denied.

TEST SCENARIO H:

Attempt cross-tenant data access.

Access must be denied.

==================================================
PHASE 13: SECURITY REVIEW
==================================================

Perform comprehensive security review.

VERIFY:

Authentication
Authorization
MFA
Session security
JWT validation
Tenant isolation
RLS
Rate limiting
CSRF
CORS
Input validation
File upload security
Secrets management
Encryption
Key management
Audit logging
Error handling
Dependency vulnerabilities

Perform authorized security testing
only against local or approved
test environments.

Document all findings.

==================================================
PHASE 14: FINAL ACCEPTANCE
==================================================

Execute:

npm run lint

npx tsc --noEmit

npm test

npm run build

Execute equivalent checks
for ERPsys-Platform.

Build production Docker images.

Start the complete test deployment.

Verify service health.

Verify database connectivity.

Verify Redis connectivity.

Verify object storage connectivity.

Verify KMS connectivity.

Verify licensing API connectivity.

Verify update service connectivity.

Verify backup restoration.

Verify license recovery.

Verify application separation.

==================================================
FINAL DELIVERABLES
==================================================

Create:

1. PRODUCTION-READINESS-REPORT.md

2. SECURITY-AUDIT-REPORT.md

3. BACKUP-RECOVERY-REPORT.md

4. LICENSING-VERIFICATION-REPORT.md

5. DEPLOYMENT-VERIFICATION-REPORT.md

6. TEST-RESULTS.md

7. REMAINING-RISKS.md

Each report must include:

Implemented functionality
Affected files
Tests executed
Test results
Remaining problems
Deployment requirements
Security risks
Recommended fixes

==================================================
FINAL STATUS
==================================================

Classify the platform as:

READY

CONDITIONALLY READY

NOT READY

READY requires:

No unresolved critical security defects.

Verified customer/vendor separation.

Verified licensing.

Verified backup restoration.

Verified server-loss recovery.

Verified update installation.

Verified deployment infrastructure.

Verified production builds.

Passing required tests.

If any requirement remains incomplete,
do not declare full production readiness.

==================================================
FINAL INSTRUCTION
==================================================

Do not stop after producing an audit report.

Implement all changes that can be
safely completed in the current environment.

For infrastructure requiring external
credentials or services:

Implement the integration.

Provide secure configuration templates.

Provide deployment documentation.

Clearly identify what remains blocked.

Never fabricate successful tests.

Never fabricate infrastructure availability.

Never mark placeholder implementations
as production-ready.

Preserve the existing ERP system.

Protect customer data.

Maintain strict vendor/customer separation.

Deliver a secure, maintainable,
commercially deployable ERP platform.

END OF PROMPT.