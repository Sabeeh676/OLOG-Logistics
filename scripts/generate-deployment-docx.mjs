/**
 * Generates OLOG Logistics Deployment Requirements document (DOCX).
 * Run: node scripts/generate-deployment-docx.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  AlignmentType,
  PageBreak,
} from "docx";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outPath = path.join(__dirname, "..", "docs", "OLOG_Deployment_Requirements.docx");

function h1(text) {
  return new Paragraph({ text, heading: HeadingLevel.HEADING_1, spacing: { before: 360, after: 200 } });
}
function h2(text) {
  return new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 160 } });
}
function h3(text) {
  return new Paragraph({ text, heading: HeadingLevel.HEADING_3, spacing: { before: 200, after: 120 } });
}
function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: 120 },
    alignment: opts.center ? AlignmentType.CENTER : undefined,
    children: [new TextRun({ text, bold: opts.bold, italics: opts.italic })],
  });
}
function bullet(text) {
  return new Paragraph({
    text,
    bullet: { level: 0 },
    spacing: { after: 80 },
  });
}
function numbered(text) {
  return new Paragraph({
    text,
    numbering: { reference: "default-numbering", level: 0 },
    spacing: { after: 80 },
  });
}

function table(headers, rows) {
  const border = { style: BorderStyle.SINGLE, size: 1, color: "CCCCCC" };
  const borders = { top: border, bottom: border, left: border, right: border };
  const headerCells = headers.map(
    (h) =>
      new TableCell({
        borders,
        shading: { fill: "1F4E79" },
        children: [
          new Paragraph({
            children: [new TextRun({ text: h, bold: true, color: "FFFFFF", size: 20 })],
          }),
        ],
      })
  );
  const dataRows = rows.map(
    (row) =>
      new TableRow({
        children: row.map(
          (cell) =>
            new TableCell({
              borders,
              children: [new Paragraph({ children: [new TextRun({ text: cell, size: 20 })] })],
            })
        ),
      })
  );
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [new TableRow({ children: headerCells }), ...dataRows],
  });
}

const doc = new Document({
  numbering: {
    config: [
      {
        reference: "default-numbering",
        levels: [
          {
            level: 0,
            format: "decimal",
            text: "%1.",
            alignment: AlignmentType.LEFT,
          },
        ],
      },
    ],
  },
  sections: [
    {
      properties: {},
      children: [
        // Cover
        new Paragraph({ spacing: { before: 2000 } }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 200 },
          children: [new TextRun({ text: "OLOG Logistics", bold: true, size: 56, color: "1F4E79" })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 400 },
          children: [new TextRun({ text: "Deployment Requirements Document", bold: true, size: 36 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 120 },
          children: [new TextRun({ text: "Web Platform & Mobile Application", size: 24, italics: true })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 600 },
          children: [new TextRun({ text: "Version 1.0  |  June 2026", size: 22, color: "666666" })],
        }),
        p(
          "This document describes the infrastructure, software, and configuration required to deploy OLOG Logistics in production. It covers deployment on Microsoft Azure as well as lower-cost standard web hosting alternatives (VPS, managed platforms, and Docker).",
          { italic: true }
        ),

        new Paragraph({ children: [new PageBreak()] }),

        // 1. Overview
        h1("1. Document Purpose"),
        p(
          "OLOG Logistics is a multi-tenant workforce and logistics SaaS platform consisting of a web administration portal, a REST API backend, a PostgreSQL database, and a native mobile driver application (iOS and Android). This document provides your technical team with everything needed to plan, provision, and deploy the system in your own cloud or hosting environment."
        ),
        p(
          "Yes — the application can be deployed as a standard website on affordable hosting providers. Azure is fully supported but is not required. Several hosting options are documented below, including cost-effective alternatives."
        ),

        h1("2. System Architecture"),
        p("The platform uses a single backend API that serves both the web portal and the mobile app:"),
        bullet("Web Portal + API — Next.js 16 (Node.js 20), deployed as a web application"),
        bullet("Database — PostgreSQL 16 (multi-tenant data store)"),
        bullet("Mobile App — Expo React Native (iOS & Android), built separately via Expo EAS"),
        bullet("Email — SMTP provider for onboarding and notification emails"),
        bullet("Scheduled Jobs — Cron endpoints for automated workforce compliance tasks"),
        p("Architecture diagram (logical):"),
        p("  [ Web Browser ]  ──┐"),
        p("                      ├──►  [ Next.js App + API ]  ──►  [ PostgreSQL 16 ]"),
        p("  [ Mobile App ]   ──┘"),
        p(""),
        p("The web and mobile frontends are separate installable products that communicate with the same backend URL over HTTPS."),

        h1("3. Minimum Infrastructure Requirements"),
        h2("3.1 Web Application Server"),
        table(
          ["Requirement", "Minimum", "Recommended"],
          [
            ["Runtime", "Node.js 20 LTS", "Node.js 20 LTS"],
            ["CPU", "1 vCPU", "2+ vCPUs"],
            ["RAM", "1 GB", "2–4 GB"],
            ["Storage", "5 GB (app only)", "20 GB (with logs)"],
            ["HTTPS / TLS", "Required", "Required (Let's Encrypt or managed cert)"],
            ["Public domain", "Required", "e.g. app.yourcompany.com"],
          ]
        ),
        new Paragraph({ spacing: { after: 200 } }),

        h2("3.2 Database"),
        table(
          ["Requirement", "Specification"],
          [
            ["Engine", "PostgreSQL 16 or newer"],
            ["Storage", "10 GB minimum (scales with workforce data)"],
            ["Backups", "Daily automated backups recommended"],
            ["Network", "Private network preferred; SSL connection supported"],
            ["Initial state", "Empty database — do NOT copy developer/demo database"],
          ]
        ),
        new Paragraph({ spacing: { after: 200 } }),

        h2("3.3 Email (SMTP)"),
        p("A live SMTP provider is required for production to send:"),
        bullet("System administrator activation emails"),
        bullet("Tenant and employee onboarding invitations"),
        bullet("Password reset and account notifications"),
        p("Compatible providers include SendGrid, Mailgun, AWS SES, Microsoft 365 SMTP, or any standard SMTP service."),

        h2("3.4 Mobile App (Separate from Web Hosting)"),
        table(
          ["Requirement", "Details"],
          [
            ["Build platform", "Expo Application Services (EAS) — expo.dev"],
            ["iOS distribution", "Apple Developer account ($99/year) for App Store / TestFlight"],
            ["Android distribution", "Google Play Console ($25 one-time) or direct APK"],
            ["API connection", "Mobile app points to production APP_URL via EXPO_PUBLIC_API_URL"],
          ]
        ),
        new Paragraph({ spacing: { after: 200 } }),

        h1("4. Required Environment Variables"),
        p("Copy .env.production.example to .env.production and configure the following before deployment:"),
        table(
          ["Variable", "Required", "Description"],
          [
            ["IS_PRODUCTION", "Yes", "Set to true — disables demo data and dev shortcuts"],
            ["NEXT_PUBLIC_IS_PRODUCTION", "Yes", "Set to true — hides dev UI in browser"],
            ["NODE_ENV", "Yes", "production"],
            ["APP_URL", "Yes", "Public HTTPS URL, e.g. https://app.yourdomain.com"],
            ["DATABASE_URL", "Yes", "PostgreSQL connection string"],
            ["JWT_SECRET", "Yes", "48+ char random secret (openssl rand -base64 48)"],
            ["CRON_SECRET", "Yes", "48+ char random secret for scheduled job endpoints"],
            ["EMAIL_ENABLED", "Yes", "true"],
            ["SMTP_HOST / PORT / USER / PASS", "Yes", "Live mail provider credentials"],
            ["SMTP_FROM", "Yes", "Sender address, e.g. OLOG <noreply@yourdomain.com>"],
            ["BOOTSTRAP_SYSTEM_ADMIN_EMAIL", "Once", "First platform admin email (run once at setup)"],
            ["REDIS_URL", "Optional", "For Socket.io scaling (single-server deploy can omit)"],
            ["STORAGE_*", "Optional", "S3-compatible object storage for file uploads"],
          ]
        ),
        new Paragraph({ spacing: { after: 200 } }),
        p("Validate configuration before deploying: npm run prod:validate"),

        new Paragraph({ children: [new PageBreak()] }),

        h1("5. Deployment Options"),
        p(
          "OLOG Logistics supports multiple hosting models. Choose based on your budget, technical capacity, and preference for managed vs. self-hosted infrastructure."
        ),

        h2("5.1 Option A — Standard Website Hosting (Recommended for Cost Savings)"),
        p(
          "This is the most affordable approach and treats OLOG as a normal website deployed on a VPS or managed platform. No Azure subscription is required.",
          { bold: true }
        ),

        h3("A1. Docker VPS (DigitalOcean, Linode, Hetzner, AWS EC2, etc.)"),
        p("Estimated cost: $12–$40/month for a small VPS including database."),
        numbered("Provision a Linux VPS (Ubuntu 22.04+) with at least 2 GB RAM"),
        numbered("Install Docker and Docker Compose"),
        numbered("Copy the application repository to the server"),
        numbered("Create .env.production from .env.production.example"),
        numbered("Run: npm run prod:init  (first-time schema setup)"),
        numbered("Run: npm run db:bootstrap-admin  (create platform administrator)"),
        numbered("Run: npm run prod:up  (starts app + PostgreSQL containers)"),
        numbered("Point your domain DNS to the VPS IP; configure reverse proxy (Nginx/Caddy) with TLS"),
        numbered("Enable cron jobs: docker compose --profile cron up -d  OR add system crontab entries"),
        p("Included in repository: docker-compose.prod.yml, Dockerfile, scripts/crontab.example"),

        h3("A2. Managed Platform — Vercel + External Database (Lowest Ops Overhead)"),
        p("Estimated cost: $0–$20/month (Vercel hobby/pro) + $0–$25/month (Neon/Supabase PostgreSQL free tier available)."),
        numbered("Create a Vercel account and connect the Git repository"),
        numbered("Provision managed PostgreSQL (Neon, Supabase, or Render Postgres)"),
        numbered("Set all production environment variables in Vercel project settings"),
        numbered("Deploy — Vercel builds and hosts the Next.js application automatically"),
        numbered("Cron jobs are configured automatically via vercel.json (requires CRON_SECRET)"),
        numbered("Run database setup once via Vercel shell or local machine: npx prisma db push && npm run db:bootstrap-admin"),
        numbered("Point custom domain to Vercel"),

        h3("A3. Render / Railway"),
        p("Estimated cost: $7–$25/month for web service + $7–$15/month for managed PostgreSQL."),
        numbered("Create Web Service from repository (Build: npm run build, Start: npm start)"),
        numbered("Add PostgreSQL database add-on"),
        numbered("Configure environment variables from .env.production.example"),
        numbered("Run one-off shell command: npx prisma db push"),
        numbered("Run bootstrap: npm run db:bootstrap-admin"),
        numbered("Configure cron using scripts/cron-invoke.sh (see scripts/crontab.example)"),

        h2("5.2 Option B — Microsoft Azure Deployment"),
        p(
          "Azure is a fully supported enterprise option but typically costs more than VPS or managed-platform alternatives. Use when your organization already has Azure subscriptions, compliance requirements, or existing Azure expertise.",
          { bold: true }
        ),
        p("Estimated cost: $80–$250+/month depending on tier and redundancy."),

        h3("B1. Azure App Service + Azure Database for PostgreSQL"),
        numbered("Create Azure Database for PostgreSQL Flexible Server (version 16, Burstable B1ms or higher)"),
        numbered("Create Azure App Service (Linux, Node.js 20 runtime, B1 or P1v3 plan)"),
        numbered("Configure App Service environment variables from .env.production.example"),
        numbered("Set DATABASE_URL to Azure PostgreSQL connection string (enable SSL)"),
        numbered("Deploy via GitHub Actions, Azure DevOps, or zip deploy from npm run build output"),
        numbered("Configure custom domain + Azure-managed TLS certificate"),
        numbered("Run database initialization: npx prisma db push && npm run prod:verify-db"),
        numbered("Run once: npm run db:bootstrap-admin"),
        numbered("Schedule cron jobs via Azure Functions Timer Trigger or Logic Apps calling /api/v1/cron/* with CRON_SECRET header"),

        h3("B2. Azure Container Apps + Azure Database for PostgreSQL"),
        numbered("Build Docker image from included Dockerfile"),
        numbered("Push image to Azure Container Registry"),
        numbered("Deploy container to Azure Container Apps with min replicas = 1"),
        numbered("Provision Azure Database for PostgreSQL Flexible Server"),
        numbered("Configure secrets as Container Apps environment variables"),
        numbered("Follow same database bootstrap steps as B1"),

        h3("B3. Azure VM (Similar to VPS)"),
        numbered("Provision Azure VM (Ubuntu, Standard_B2s or higher)"),
        numbered("Follow Docker VPS steps from Section 5.1 A1"),
        p("This option is often more cost-effective within Azure than App Service for small deployments."),

        h2("5.3 Hosting Option Comparison"),
        table(
          ["Option", "Est. Monthly Cost", "Difficulty", "Best For"],
          [
            ["Docker VPS (Hetzner/DO)", "$12–$40", "Medium", "Best value, full control"],
            ["Vercel + Neon Postgres", "$0–$45", "Low", "Fastest setup, minimal ops"],
            ["Render / Railway", "$15–$40", "Low", "Simple managed hosting"],
            ["Azure App Service", "$80–$250+", "Medium–High", "Enterprise / existing Azure"],
            ["Azure VM + Docker", "$30–$80", "Medium", "Azure with lower cost than PaaS"],
          ]
        ),
        new Paragraph({ spacing: { after: 200 } }),

        new Paragraph({ children: [new PageBreak()] }),

        h1("6. Production Deployment Procedure"),
        p("Follow this sequence for any hosting option (order is critical):"),

        h2("Step 1 — Prepare Environment File"),
        bullet("Copy .env.production.example → .env.production"),
        bullet("Fill in all secrets, APP_URL, DATABASE_URL, and SMTP credentials"),
        bullet("Run: npm run prod:validate"),

        h2("Step 2 — Provision Empty PostgreSQL Database"),
        bullet("Create a new, empty PostgreSQL 16 database"),
        bullet("Do NOT import or copy the developer database"),
        bullet("Do NOT run npm run db:seed in production (blocked when IS_PRODUCTION=true)"),

        h2("Step 3 — Initialize Database Schema"),
        bullet("Run: npx prisma db push"),
        bullet("Run: npm run prod:verify-db  (confirms no demo data exists)"),

        h2("Step 4 — Bootstrap Platform Administrator (Once)"),
        bullet("Set BOOTSTRAP_SYSTEM_ADMIN_EMAIL and name fields in .env.production"),
        bullet("Run: npm run db:bootstrap-admin"),
        bullet("Administrator receives activation email via SMTP"),

        h2("Step 5 — Deploy Application"),
        bullet("Build: npm run build"),
        bullet("Start: npm start  (or Docker / platform-specific deploy)"),
        bullet("Verify health endpoint: GET /api/v1/health returns 200"),

        h2("Step 6 — Enable Scheduled Jobs"),
        table(
          ["Job", "Schedule", "Endpoint"],
          [
            ["Missed clock-in alerts", "Every 10 minutes", "POST /api/v1/cron/missed-clock-in"],
            ["License compliance check", "Daily at 00:00 UTC", "POST /api/v1/cron/license-compliance"],
            ["Document expiry check", "Daily at 01:00 UTC", "POST /api/v1/cron/document-expiry"],
          ]
        ),
        new Paragraph({ spacing: { after: 120 } }),
        p("All cron requests must include header: Authorization: Bearer <CRON_SECRET>"),

        h2("Step 7 — Onboard First Customer Tenant"),
        numbered("System administrator signs in after email activation"),
        numbered("Navigate to /admin/tenants → Provision New Tenant"),
        numbered("Company admin receives onboarding email and activates account"),
        numbered("Company admin provisions employees through the web portal"),

        h1("7. Mobile App Deployment"),
        p("The mobile driver app is deployed separately from the website. It is not hosted on the same server."),
        numbered("Install Expo EAS CLI and create an Expo account"),
        numbered("Set EXPO_PUBLIC_API_URL=https://app.yourdomain.com in EAS build secrets"),
        numbered("Set EXPO_PUBLIC_IS_PRODUCTION=true"),
        numbered("Customize bundle IDs: IOS_BUNDLE_ID and ANDROID_PACKAGE for your organization"),
        numbered("Build: npm run build:production:android and npm run build:production:ios (from apps/mobile/)"),
        numbered("Submit to Google Play Store and Apple App Store (or distribute APK/TestFlight for pilot)"),
        p("Detailed mobile instructions: apps/mobile/README.md and docs/MOBILE_RELEASE.md"),

        h1("8. Security Requirements"),
        bullet("HTTPS/TLS required on all public endpoints"),
        bullet("Strong random secrets for JWT_SECRET and CRON_SECRET (48+ characters)"),
        bullet("ENABLE_MOCK_AUTH must be false in production"),
        bullet("Database should not be publicly accessible without firewall rules"),
        bullet("Environment files (.env.production) must never be committed to version control"),
        bullet("Regular PostgreSQL backups configured at infrastructure level"),
        bullet("SMTP credentials stored as platform secrets, not in source code"),

        h1("9. Post-Deployment Verification Checklist"),
        table(
          ["Check", "Expected Result"],
          [
            ["GET /api/v1/health", "200 OK — healthy"],
            ["/login page", "No demo account shortcuts visible"],
            ["npm run prod:verify-db", "Passes — no demo tenants"],
            ["Provision tenant + SMTP", "Onboarding email delivered"],
            ["Cron without secret", "401 Unauthorized"],
            ["Cron with valid CRON_SECRET", "200 OK"],
            ["Mobile app login", "Works with provisioned driver account"],
          ]
        ),
        new Paragraph({ spacing: { after: 200 } }),
        p("Run automated handoff verification: npm run handoff:verify"),

        h1("10. Ongoing Operations"),
        table(
          ["Task", "Action"],
          [
            ["Database backups", "Configure via hosting provider (daily recommended)"],
            ["Schema updates", "npx prisma db push or prisma migrate deploy"],
            ["Health monitoring", "Poll GET /api/v1/health"],
            ["Secret rotation", "Update env vars, redeploy, sessions will re-authenticate"],
            ["Log review", "Monitor application and cron job logs"],
          ]
        ),
        new Paragraph({ spacing: { after: 200 } }),

        h1("11. Repository Reference Files"),
        bullet("docs/CLIENT_HANDOFF.md — Full client deployment guide"),
        bullet("docs/production-cutover.md — Production database bootstrap checklist"),
        bullet(".env.production.example — Production environment template"),
        bullet("docker-compose.prod.yml — Docker production stack"),
        bullet("vercel.json — Vercel cron job configuration"),
        bullet("scripts/crontab.example — VPS cron schedule template"),
        bullet("scripts/validate-production-env.ts — Pre-deploy validation script"),

        h1("12. Support & Scope"),
        p(
          "The web platform v1.0 is pilot-ready for workforce and logistics operations including scheduling, time clock, timesheets, leave management, payroll export, fleet management, dispatch, inspections, and multi-tenant provisioning."
        ),
        p(
          "The mobile app v1.0 is the driver field client (login, assigned shifts, GPS clock-in/out). Additional mobile features are documented as Phase 2 in docs/PRODUCT_SCOPE.md."
        ),

        new Paragraph({ spacing: { before: 400 } }),
        p("— End of Document —", { center: true, italic: true }),
      ],
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, buffer);
console.log(`Created: ${outPath}`);
