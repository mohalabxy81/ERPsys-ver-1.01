# Health Checks & Operational Monitoring

| Service | Endpoint | Expected | Alert Threshold |
|---|---|---|---|
| Vendor Control Center | `GET http://127.0.0.1:4100/health` | `200 {"status":"ok"}` | 2 consecutive failures |
| Licensing API | `GET http://127.0.0.1:4200/health` | `200 {"status":"ok"}` | 2 consecutive failures |
| Update Service | `GET http://127.0.0.1:4300/health` | `200 {"status":"ok"}` | 3 consecutive failures |
| Customer ERP | `GET https://customer/api/health` | `200` | 2 consecutive failures |

Key metrics to track in Prometheus/OpenTelemetry:
- Failed vendor login rate & MFA failures (alert on >5/15m)
- Duplicate license activation blocks (`DUPLICATE_ACTIVATION_BLOCKED`)
- Pending high-risk license recovery requests awaiting second approver
- Backup verification failures (alert immediately — never purge old valid weekly backup!)
- License expiration windows (`<= 14 days` warning, `GRACE_PERIOD`, `EXPIRED_READ_ONLY`)
