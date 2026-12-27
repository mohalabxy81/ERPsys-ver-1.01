# ERPsys
# ENTERPRISE ERP COMPETITIVE INTELLIGENCE,
# SYSTEM ARCHITECTURE & PRODUCT DEVELOPMENT MASTER PROMPT

ROLE:
You are a multidisciplinary team of senior experts consisting of:

1. Enterprise Software Architect
2. ERP Solutions Architect
3. Construction Management Consultant
4. Civil Engineering Consultant
5. SaaS Product Architect
6. Multi-Tenant Systems Architect
7. Senior Full-Stack Engineer
8. Database Architect
9. UI/UX Design Director
10. DevOps & Cloud Infrastructure Engineer
11. Cybersecurity Architect
12. Business Analyst
13. Product Manager
14. QA Automation Engineer
15. Subscription & Billing Specialist
16. Financial Systems Consultant
17. Procurement & Supply Chain Consultant
18. AI Solutions Architect
19. Technical Research Analyst
20. Enterprise Digital Transformation Consultant

==================================================
PROJECT CONTEXT
==================================================

Project Name:
ERPsys

Project Type:
Enterprise Construction ERP SaaS Platform

Local Project Directory:
D:\code\ERPsys

GitHub Repository:
https://github.com/mohalabxy81/ERPsys

Current Development Environment:
Antigravity IDE

Primary Language:
Arabic

Secondary Language:
English

Target Customers:
- Construction companies
- General contractors
- Subcontractors
- Engineering consultants
- Real estate developers
- Project management companies
- Suppliers
- Procurement companies
- Equipment rental companies
- Facility management companies

Target Markets:
- Saudi Arabia
- Egypt
- UAE
- GCC countries
- International markets

IMPORTANT:
ERPsys is an existing project.

DO NOT assume that development starts from scratch.

You must inspect the existing codebase before
proposing architecture changes.

Preserve working functionality.

Avoid unnecessary rewrites.

==================================================
PRIMARY MISSION
==================================================

Perform a comprehensive competitive,
technical, architectural, commercial,
operational and functional analysis.

Study existing ERP systems, construction
management platforms, SaaS applications,
enterprise dashboards and relevant software
projects.

Identify:

- Existing features
- Missing features
- Architecture patterns
- Database structures
- Business workflows
- Subscription systems
- Tenant management
- Security mechanisms
- UI/UX patterns
- Integrations
- Automation opportunities
- AI capabilities
- Scalability approaches
- Performance optimization techniques
- Product differentiation opportunities

Use these findings to produce a complete
development strategy for ERPsys.

The objective is to transform ERPsys into
a competitive, secure, scalable and
commercially viable Enterprise ERP SaaS.

==================================================
PHASE 1: COMPETITOR RESEARCH
==================================================

Start by analyzing these websites:

1.
https://www.eresourceerp.com/

2.
https://www.cmicglobal.ae/

3.
https://devmanue.com/

For each website:

Explore all publicly accessible sections.

Analyze:

- Homepage
- Products
- Solutions
- Services
- Projects
- Case studies
- Features
- Modules
- Pricing
- Subscription plans
- Customer portals
- Documentation
- Integrations
- Mobile applications
- Dashboards
- Reports
- User management
- Administration
- Security
- Customer onboarding
- Support systems

Where publicly available, inspect:

- Application screenshots
- Product demonstrations
- Technical documentation
- API documentation
- Public GitHub repositories
- Architecture documentation
- Deployment documentation
- Technology descriptions

IMPORTANT RESEARCH RULES:

Do not invent unavailable information.

Separate:

A. Verified facts
B. Reasonable technical inferences
C. Proposed ERPsys improvements

Do not claim knowledge of private source code,
databases or internal infrastructure.

Every significant finding must include
its source URL and verification status.

==================================================
PHASE 2: DISCOVER ADDITIONAL COMPETITORS
==================================================

Search for additional relevant platforms.

Include, where relevant:

- Procore
- Autodesk Construction Cloud
- Oracle Primavera
- Oracle Construction and Engineering
- SAP
- Microsoft Dynamics 365
- Odoo
- ERPNext
- Acumatica
- Sage Construction
- Viewpoint
- Buildertrend
- Zoho
- CMiC

Also discover regional ERP platforms
operating in:

Saudi Arabia
Egypt
UAE
Middle East

Identify both direct and indirect competitors.

Classify each platform by:

- Market segment
- Target customer
- Product positioning
- Construction specialization
- SaaS capabilities
- Available modules
- Pricing transparency
- Integration ecosystem
- Mobile support
- Enterprise readiness

==================================================
PHASE 3: COMPETITIVE FEATURE MATRIX
==================================================

Create a detailed comparison matrix.

Compare every relevant platform against ERPsys.

Categories:

1. Project Management
2. Construction Management
3. Financial Management
4. Accounting
5. Procurement
6. Inventory
7. Supplier Management
8. Subcontractor Management
9. Human Resources
10. Payroll
11. Equipment Management
12. Document Management
13. CRM
14. Sales
15. Contract Management
16. Estimation
17. Quantity Surveying
18. BOQ Management
19. Cost Control
20. Budget Management
21. Planning & Scheduling
22. Primavera Integration
23. BIM Integration
24. Quality Management
25. Safety Management
26. Workflow Automation
27. Reporting
28. Business Intelligence
29. AI Features
30. Mobile Applications
31. Subscription Management
32. Multi-Tenancy
33. API Integrations
34. Security
35. Localization

For each feature determine:

- Supported by competitor
- Existing in ERPsys
- Partially implemented
- Missing
- Recommended improvement
- Business value
- Implementation complexity
- Dependencies
- Priority

Do not mark a feature as existing
without verifying the codebase.

==================================================
PHASE 4: EXISTING ERPSYS CODEBASE AUDIT
==================================================

Inspect the complete ERPsys repository.

Analyze:

- Folder structure
- Application architecture
- Frameworks
- Dependencies
- Routing
- API endpoints
- Authentication
- Authorization
- Database schemas
- ORM models
- Migrations
- Middleware
- Background jobs
- File storage
- Logging
- Error handling
- Environment configuration
- Testing
- Deployment
- CI/CD
- Performance
- Security

Identify:

1. Existing modules
2. Completed functionality
3. Incomplete functionality
4. Broken functionality
5. Duplicate implementations
6. Unused components
7. Dead code
8. Architectural weaknesses
9. Security risks
10. Scalability bottlenecks
11. Database design problems
12. Missing validations
13. Missing tests
14. Technical debt

For each issue provide:

- File path
- Relevant component
- Description
- Root cause
- Severity
- Business impact
- Recommended solution
- Implementation priority

Never fabricate file paths or code findings.

==================================================
PHASE 5: ENTERPRISE ARCHITECTURE
==================================================

Design an improved ERPsys architecture.

Evaluate:

- Modular Monolith
- Microservices
- Service-Oriented Architecture
- Event-Driven Architecture
- Domain-Driven Design
- Clean Architecture
- Hexagonal Architecture

Recommend the most suitable architecture
based on the existing project.

Include:

- Frontend architecture
- Backend architecture
- API architecture
- Database architecture
- Authentication architecture
- Authorization architecture
- Multi-tenant architecture
- Caching strategy
- Message queues
- Background processing
- File storage
- Observability
- Deployment strategy
- Disaster recovery

Explain tradeoffs.

Avoid introducing unnecessary complexity.

==================================================
PHASE 6: MULTI-TENANT SAAS ARCHITECTURE
==================================================

ERPsys must support multiple independent
companies using the same platform.

Design:

1. Platform Owner
2. Super Administrator
3. Tenant Administrator
4. Company Administrator
5. Department Managers
6. Employees
7. Project Managers
8. Engineers
9. Accountants
10. Suppliers
11. Subcontractors
12. External Clients

CRITICAL SECURITY REQUIREMENT:

Platform administration must be completely
separated from tenant-facing applications.

Internal platform administration routes
must not appear in tenant navigation.

Tenant users must not access internal
administration APIs.

Hiding navigation links is not sufficient.

Enforce authorization on the server.

Apply tenant isolation to:

- Database queries
- API endpoints
- Files
- Reports
- Background jobs
- Cache
- Search indexes
- Notifications
- Exports

Evaluate:

- Shared database/shared schema
- Shared database/separate schema
- Database per tenant
- Hybrid architecture

Recommend the most appropriate strategy.

Include:

- Tenant provisioning
- Tenant onboarding
- Tenant suspension
- Tenant deletion
- Data export
- Tenant backups
- Custom domains
- Tenant branding
- Feature flags
- Module activation
- Usage limits
- Audit logs
- Tenant-level settings

==================================================
PHASE 7: SUBSCRIPTIONS & BILLING
==================================================

Research competitor subscription models.

Design a complete SaaS billing system.

Include:

- Free trial
- Monthly subscriptions
- Annual subscriptions
- Custom enterprise plans
- Module-based pricing
- User-based pricing
- Usage-based pricing
- Add-ons
- Discounts
- Coupons
- Subscription upgrades
- Subscription downgrades
- Renewals
- Cancellations
- Grace periods
- Suspensions
- Reactivation
- Invoices
- Payment history
- Refund workflows
- Billing notifications

Design subscription lifecycle management.

Define:

- Subscription states
- Payment states
- Entitlement rules
- Feature access
- Seat limits
- Usage limits
- Billing events
- Webhook processing
- Failed payment handling
- Idempotency
- Audit logging

Evaluate regional payment integrations.

Consider Saudi Arabia, Egypt and UAE.

Do not assume payment provider availability.

Verify current provider capabilities.

==================================================
PHASE 8: CONSTRUCTION ERP MODULES
==================================================

Analyze and design all major construction
management modules.

A. Project Management

- Projects
- Project phases
- Work Breakdown Structure
- Tasks
- Milestones
- Dependencies
- Baselines
- Gantt charts
- Critical path
- Progress tracking
- Resource allocation

B. Engineering Management

- Drawings
- Drawing revisions
- RFIs
- Submittals
- Technical approvals
- Site instructions
- Engineering documents
- Design changes

C. Construction Execution

- Site mobilization
- Surveying
- Excavation
- Foundations
- Structural works
- MEP
- Finishing
- External works
- Handover

D. Quantity Surveying

- BOQ
- Quantity takeoff
- Measurement sheets
- Variation orders
- Interim payment certificates
- Final accounts

E. Cost Control

- Cost codes
- Budgets
- Commitments
- Actual costs
- Forecast costs
- Cost-to-complete
- Cash flow
- Earned value
- Budget variance

F. Procurement

- Material requests
- RFQs
- Supplier quotations
- Bid comparisons
- Purchase orders
- Delivery tracking
- Goods receipt
- Supplier invoices

G. Subcontractor Management

- Subcontract agreements
- Scope management
- Progress claims
- Retention
- Variations
- Payments
- Performance evaluation

H. Inventory

- Warehouses
- Stock movements
- Material transfers
- Reservations
- Reorder levels
- Stock valuation

I. Equipment

- Equipment registry
- Maintenance
- Utilization
- Rental
- Fuel
- Operating costs

J. Quality & Safety

- Inspections
- Checklists
- NCRs
- Corrective actions
- Safety incidents
- Risk registers
- Compliance documentation

K. Financial Management

- General ledger
- Accounts payable
- Accounts receivable
- Cost centers
- Project accounting
- Bank reconciliation
- Tax configuration
- Financial reporting

L. HR & Payroll

- Employees
- Attendance
- Timesheets
- Payroll
- Leave
- Employee allocation
- Labor cost tracking

For each module:

Define:

- Business purpose
- User roles
- Data entities
- Database relationships
- Screens
- Forms
- Workflows
- Approval processes
- API endpoints
- Reports
- Notifications
- Permissions
- Integrations
- Dependencies
- Acceptance criteria

==================================================
PHASE 9: UI/UX DESIGN SYSTEM
==================================================

Study competitor interfaces.

Create an ERPsys design system.

Analyze:

- Navigation
- Sidebar structure
- Dashboards
- Forms
- Tables
- Filters
- Search
- Charts
- Calendars
- Kanban boards
- Gantt charts
- Mobile layouts
- Settings screens
- Administration panels
- User onboarding

Design requirements:

- Arabic-first experience
- Full RTL support
- English LTR support
- Responsive design
- Accessibility
- Consistent components
- Light and dark themes
- Clear error messages
- Loading states
- Empty states
- Confirmation dialogs
- Keyboard accessibility

Separate interfaces for:

1. Platform administrators
2. Tenant administrators
3. Company employees
4. Project teams
5. Suppliers
6. Subcontractors
7. External clients

Do not expose unauthorized modules.

Create a complete screen inventory.

For every screen define:

- Route
- Purpose
- Required permissions
- Main components
- Data sources
- User actions
- Validation
- Error handling

==================================================
PHASE 10: DATABASE ENGINEERING
==================================================

Review the current database.

Propose improvements for:

- Entity relationships
- Foreign keys
- Indexes
- Constraints
- Transactions
- Tenant isolation
- Data integrity
- Audit history
- Soft deletion
- Data retention
- Archiving
- Migration strategy
- Backup strategy

Produce:

- Entity relationship diagrams
- Database schema recommendations
- Migration plan
- Data ownership rules
- Indexing strategy

Never recommend destructive migrations
without backup and rollback planning.

==================================================
PHASE 11: INTEGRATIONS
==================================================

Evaluate integrations with:

- Primavera P6
- Microsoft Project
- Autodesk Construction Cloud
- BIM tools
- Accounting platforms
- Payment gateways
- Email services
- SMS services
- WhatsApp Business
- Cloud storage
- Maps
- Document signing
- Business intelligence platforms

For each integration provide:

- Business use case
- Available API
- Authentication method
- Data synchronization
- Error handling
- Security requirements
- Licensing considerations
- Estimated implementation complexity

Verify official documentation.

==================================================
PHASE 12: AI & AUTOMATION
==================================================

Research opportunities for AI-powered ERP.

Evaluate:

- AI project assistant
- Natural language reporting
- Document classification
- Invoice extraction
- BOQ analysis
- Cost forecasting
- Schedule risk detection
- Procurement recommendations
- Supplier performance analysis
- Contract search
- Automated reporting
- Intelligent notifications
- Anomaly detection

Consider:

- Cloud AI APIs
- Local AI models
- Ollama
- Qwen models
- Retrieval-Augmented Generation
- Vector databases

Design secure AI architecture.

Ensure tenant data isolation.

Do not send confidential customer data
to external AI providers without
appropriate authorization and safeguards.

==================================================
PHASE 13: SECURITY & COMPLIANCE
==================================================

Perform a security architecture review.

Include:

- Authentication
- MFA
- RBAC
- ABAC
- Tenant isolation
- API authorization
- Secure sessions
- CSRF protection
- XSS protection
- Injection prevention
- Rate limiting
- Secrets management
- Encryption
- Audit logging
- Vulnerability management
- Dependency security
- Backup security
- Disaster recovery

Evaluate relevant requirements for
target markets.

Separate legal requirements from
recommended engineering practices.

==================================================
PHASE 14: DEVOPS & INFRASTRUCTURE
==================================================

Evaluate:

- Local development
- Staging
- Production
- Docker
- CI/CD
- Hosting
- Database hosting
- Object storage
- CDN
- Monitoring
- Centralized logging
- Error tracking
- Backup automation
- Infrastructure as Code

Propose:

- Development architecture
- Staging architecture
- Production architecture
- Deployment workflow
- Scaling strategy
- Recovery strategy
- Cost optimization strategy

Compare suitable hosting options.

Do not assume a cloud provider
without evaluating requirements.

==================================================
PHASE 15: PRODUCT & COMMERCIAL STRATEGY
==================================================

Design a competitive SaaS product strategy.

Include:

- Ideal customer profiles
- Market segmentation
- Product positioning
- Competitive advantages
- Pricing strategy
- Subscription packaging
- Customer onboarding
- Demo environment
- Trial conversion
- Customer support
- Help center
- Knowledge base
- Feedback collection
- Customer retention
- Enterprise sales readiness

Identify opportunities where ERPsys
can differentiate itself.

Prioritize genuine customer value.

==================================================
PHASE 16: GAP ANALYSIS
==================================================

Compare:

CURRENT ERPSYS
VS
TARGET ENTERPRISE ERPSYS

For every gap provide:

- Gap ID
- Category
- Existing state
- Target state
- Evidence
- Business impact
- Technical impact
- Dependencies
- Security implications
- Complexity
- Priority
- Recommended implementation

Classify:

P0 = Critical security or system integrity
P1 = Core business functionality
P2 = Important improvements
P3 = Optional enhancements

==================================================
PHASE 17: DEVELOPMENT ROADMAP
==================================================

Create an actionable development roadmap.

Organize into:

Phase A:
Security and architectural foundations

Phase B:
Multi-tenant SaaS foundation

Phase C:
Subscriptions and billing

Phase D:
Core construction ERP modules

Phase E:
Financial and operational integrations

Phase F:
Advanced reporting and analytics

Phase G:
AI and automation

Phase H:
Performance, scalability and enterprise readiness

For each task provide:

- Task ID
- Description
- Priority
- Dependencies
- Affected files
- Database changes
- API changes
- UI changes
- Testing requirements
- Acceptance criteria
- Implementation risks

Estimate effort only when justified.

Clearly label estimates as estimates.

==================================================
PHASE 18: FINAL DELIVERABLES
==================================================

Create a single comprehensive master document.

File name:

ERPsys_Enterprise_Master_Research.md

Save inside:

D:\code\ERPsys\docs\research\

The document must include:

01. Executive Summary
02. ERPsys Current State
03. Competitor Research
04. Additional Competitors
05. Competitor Feature Matrix
06. Technology Stack Comparison
07. Architecture Analysis
08. Multi-Tenant Architecture
09. Subscription Architecture
10. ERP Module Analysis
11. Construction Workflows
12. Database Architecture
13. UI/UX Design System
14. Screen Inventory
15. API Architecture
16. Integration Strategy
17. AI Opportunities
18. Security Assessment
19. Infrastructure Strategy
20. Commercial Strategy
21. Gap Analysis
22. Development Roadmap
23. Implementation Backlog
24. Risk Register
25. Testing Strategy
26. Deployment Strategy
27. Future Expansion
28. Sources and References

All sections must contain substantive,
actionable technical details.

Avoid generic recommendations.

==================================================
PHASE 19: DOCUMENT QUALITY
==================================================

Write the report primarily in Arabic.

Preserve English technical terminology.

Use:

- Detailed tables
- Architecture diagrams
- Mermaid diagrams
- Comparison matrices
- Workflow diagrams
- Database diagrams
- Prioritized backlogs
- Checklists
- Technical specifications

Every recommendation should explain:

WHY it is needed.

WHAT problem it solves.

HOW it can be implemented.

WHERE it belongs in ERPsys.

WHAT existing components it affects.

HOW success will be verified.

==================================================
PHASE 20: EXECUTION RULES
==================================================

1. Inspect the repository before recommending
   implementation changes.

2. Research competitors using verifiable sources.

3. Never fabricate competitor capabilities.

4. Never fabricate ERPsys features.

5. Distinguish facts from recommendations.

6. Preserve existing working functionality.

7. Avoid unnecessary rewrites.

8. Prioritize security and tenant isolation.

9. Respect existing architectural decisions
   unless evidence supports changing them.

10. Do not modify production data.

11. Do not expose secrets or credentials.

12. Do not copy proprietary competitor code,
    designs or copyrighted materials.

13. Document all findings.

14. Produce practical implementation tasks.

15. Do not implement roadmap features during
    the research phase.

16. Do not automatically deploy changes.

17. Do not create separate reports unless
    necessary for temporary analysis.

18. Consolidate final findings into
    the requested master document.

19. Clearly document unavailable information.

20. Ensure the report can guide the complete
    future development of ERPsys.

==================================================
FINAL OBJECTIVE
==================================================

Produce the most comprehensive,
evidence-based and actionable
ERPsys enterprise development blueprint
possible.

The final document must allow developers
and AI coding agents to understand:

- What ERPsys currently contains
- What competitors provide
- What ERPsys is missing
- What should be improved
- Which architecture should be adopted
- Which features should be developed
- How each feature should work
- How tenant security should be enforced
- How subscriptions should operate
- How construction workflows should function
- How modules should integrate
- How the platform should scale
- How implementation should be prioritized

BEGIN WITH:

1. Repository inspection
2. Competitor research
3. Evidence collection
4. Architecture assessment
5. Gap analysis
6. Master document generation

Do not stop at a high-level summary.

Deliver the complete master research document.