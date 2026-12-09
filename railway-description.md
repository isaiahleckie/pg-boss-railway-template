# Deploy and Host pg-boss on Railway

[![Deploy on Railway](https://railway.app/button.svg)](https://railway.com/deploy/haqhQq)

pg-boss is an open source job queue for Node.js built on PostgreSQL. It runs background jobs, retries, delayed tasks, and recurring schedules using the database you already have, with no Redis or separate message broker. Because jobs live in Postgres, you can enqueue them in the same transaction as your data.

## About Hosting pg-boss

Hosting pg-boss means running a Node.js worker connected to a PostgreSQL database. On first start, pg-boss creates its own schema and tables, then processes jobs from your queues. This template runs the worker and the official monitoring dashboard together in one lightweight service, protected by basic auth, alongside a Railway Postgres database connected over the private network. Other services can enqueue jobs by connecting to the same database. Replace the example worker in `src/index.js` with your own queues and handlers, then scale up with more resources or more workers.

## Common Use Cases

- Background processing such as sending emails, generating reports, or resizing images without blocking web requests
- Scheduled and recurring jobs like nightly cleanups, billing runs, or data syncs
- Reliable retries and delayed work for webhooks, API calls, and other tasks that can fail

## Dependencies for pg-boss Hosting

- PostgreSQL database (provisioned automatically by this template)
- Node.js 22.22 or later, with the `pg-boss` and `@pg-boss/dashboard` npm packages

### Implementation Details

The template exposes these environment variables on the app service:

| Variable | Description |
|---|---|
| `DATABASE_URL` | Postgres connection string, referenced from the Railway Postgres service |
| `PGBOSS_DASHBOARD_AUTH_USERNAME` | Dashboard username (must be set together with the password) |
| `PGBOSS_DASHBOARD_AUTH_PASSWORD` | Dashboard password, generated on deploy |
| `PGBOSS_SCHEMA` | Optional; overrides the default `pgboss` schema name |
| `PGBOSS_DASHBOARD_SITE_URL` | Optional; the browser-facing HTTPS origin, e.g. `https://${{RAILWAY_PUBLIC_DOMAIN}}` |
| `PGBOSS_LOG_JOB_PAYLOADS` | Optional; set to `true` to log full job payloads (off by default — payloads may contain sensitive data) |

To enqueue jobs from another service, connect to the same database:

```js
import { PgBoss } from 'pg-boss';

const boss = new PgBoss(process.env.DATABASE_URL);
await boss.start();
await boss.send('example', { hello: 'world' });
```

Credits: pg-boss and its dashboard are created and maintained by [timgit](https://github.com/timgit/pg-boss) and contributors. This template is an unofficial deployment starter and is not affiliated with the maintainers.

## Why Deploy pg-boss on Railway?

<!-- Recommended: Keep this section as shown below -->
Railway is a singular platform to deploy your infrastructure stack. Railway will host your infrastructure so you don't have to deal with configuration, while allowing you to vertically and horizontally scale it.

By deploying pg-boss on Railway, you are one step closer to supporting a complete full-stack application with minimal burden. Host your servers, databases, AI agents, and more on Railway.
<!-- End recommended section -->
