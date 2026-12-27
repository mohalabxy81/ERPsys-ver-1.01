-- Safe rollback for 20261226_enterprise_platform_customer (only drops the 6 new additive tables!)
DROP TABLE IF EXISTS "CustomerSupportTicket";
DROP TABLE IF EXISTS "CustomerRecoveryRequest";
DROP TABLE IF EXISTS "CustomerMigrationRequest";
DROP TABLE IF EXISTS "CustomerUpdateRequest";
DROP TABLE IF EXISTS "CustomerBackupRecord";
DROP TABLE IF EXISTS "CustomerLicenseState";
