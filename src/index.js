import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PgBoss } from "pg-boss";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Environment validation
// ---------------------------------------------------------------------------

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error(
    "[pg-boss] FATAL: DATABASE_URL is required. Set it to your Postgres connection string and restart.",
  );
  process.exit(1);
}

const authUsername = process.env.PGBOSS_DASHBOARD_AUTH_USERNAME;
const authPassword = process.env.PGBOSS_DASHBOARD_AUTH_PASSWORD;
if ((authUsername && !authPassword) || (!authUsername && authPassword)) {
  console.error(
    "[pg-boss] FATAL: PGBOSS_DASHBOARD_AUTH_USERNAME and PGBOSS_DASHBOARD_AUTH_PASSWORD must be set together. " +
      "The dashboard is internet-facing, so basic auth is required.",
  );
  process.exit(1);
}
if (!authUsername || !authPassword) {
  console.error(
    "[pg-boss] FATAL: dashboard basic auth is required. Set both " +
      "PGBOSS_DASHBOARD_AUTH_USERNAME and PGBOSS_DASHBOARD_AUTH_PASSWORD.",
  );
  process.exit(1);
}

const schema = process.env.PGBOSS_SCHEMA || "pgboss";

// Warn (don't fail) when TLS isn't requested and we're not on Railway, where
// DATABASE_URL is a private-network URL and traffic stays inside the
// provider's network.
const isRailway = Boolean(
  process.env.RAILWAY_SERVICE_NAME || process.env.RAILWAY_PUBLIC_DOMAIN,
);
if (!isRailway && !/sslmode=require|ssl=true/i.test(databaseUrl)) {
  console.warn(
    "[pg-boss] WARNING: DATABASE_URL does not request TLS (sslmode=require). " +
      "Connections to Postgres will be unencrypted. Append ?sslmode=require " +
      "unless the database is only reachable over a trusted private network.",
  );
}

// ---------------------------------------------------------------------------
// pg-boss worker
// ---------------------------------------------------------------------------

const boss = new PgBoss({
  connectionString: databaseUrl,
  schema,
  max: 3, // small pool: worker + dashboard share the schema, keep footprint low
  persistWarnings: true, // needed for the dashboard's warning history
});

boss.on("error", (error) => {
  console.error("[pg-boss] error:", error);
});

console.log("[pg-boss] starting...");

await boss.start();
console.log("[pg-boss] started, schema installed/migrated");

await boss.createQueue("example");
console.log("[pg-boss] queue 'example' created");

await boss.work("example", async (jobs) => {
  for (const job of jobs) {
    // Log only the job ID by default; payloads may contain sensitive data.
    // Set PGBOSS_LOG_JOB_PAYLOADS=true to include the full payload.
    if (process.env.PGBOSS_LOG_JOB_PAYLOADS === "true") {
      console.log(
        `[pg-boss] processing job ${job.id}:`,
        JSON.stringify(job.data),
      );
    } else {
      console.log(`[pg-boss] processing job ${job.id}`);
    }
  }
});
console.log("[pg-boss] worker registered for queue 'example'");

// A cheap recurring job so the dashboard shows activity out of the box.
await boss.schedule("example", "*/5 * * * *", { demo: true, at: "schedule" });
console.log("[pg-boss] scheduled recurring job on 'example' every 5 minutes");

// ---------------------------------------------------------------------------
// Official pg-boss dashboard (child process)
// ---------------------------------------------------------------------------

const dashboardEntry = path.join(
  __dirname,
  "..",
  "node_modules",
  "@pg-boss",
  "dashboard",
  "build",
  "server.js",
);

let dashboard;

function startDashboard() {
  console.log("[dashboard] spawning", dashboardEntry);

  const dashboardEnv = { ...process.env };
  if (
    !dashboardEnv.PGBOSS_DASHBOARD_SITE_URL?.trim() &&
    dashboardEnv.RAILWAY_PUBLIC_DOMAIN?.trim()
  ) {
    dashboardEnv.PGBOSS_DASHBOARD_SITE_URL = `https://${dashboardEnv.RAILWAY_PUBLIC_DOMAIN.trim()}`;
  }

  dashboard = spawn(process.execPath, [dashboardEntry], {
    stdio: "inherit",
    env: dashboardEnv,
  });

  dashboard.on("error", (error) => {
    console.error("[dashboard] failed to spawn:", error);
    process.exit(1);
  });

  dashboard.on("exit", (code, signal) => {
    console.error(
      `[dashboard] exited unexpectedly (code=${code}, signal=${signal}); exiting so Railway restarts us.`,
    );
    process.exit(code ?? 1);
  });
}

startDashboard();

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`[pg-boss] received ${signal}, shutting down gracefully...`);

  if (dashboard && dashboard.exitCode === null) {
    dashboard.removeAllListeners("exit");
    dashboard.kill(signal);
  }

  try {
    await boss.stop({ graceful: true });
    console.log("[pg-boss] worker stopped cleanly");
  } catch (error) {
    console.error("[pg-boss] error during stop:", error);
  }

  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
