# BM Apps — Personal APK Distribution Platform

**Your Apps. One Place.**

BM Apps is a personal Android APK distribution website with a luxury dark navy and gold design, light/dark theme support, individual app pages (`/apps/<slug>`), and a protected administrator dashboard (`/admin`).

> **Runtime note:** In Google AI Studio, this workspace runs **React + Vite + TypeScript + Express** (`server.ts`) rather than Next.js. The API, authentication, Vercel Blob client upload workflow, and JSON manifest persistence are all built and configured so the same repository works both in Google AI Studio and when deployed to **Vercel**.

---

## Features

- **Public Storefront (`/`)**: Hero showcase, live search, featured apps, latest uploads, and download buttons.
- **Individual App Pages (`/apps/<slug>`)**: App icon, version, Android compatibility, file size, last updated date, download count, real APK download button, share link, QR code, and safety notice.
- **Protected Admin Dashboard (`/admin`)**:
  - Secure admin login backed by `ADMIN_PASSWORD` environment variable (no hardcoded passwords).
  - HTTP-only, `SameSite=None; Secure; Partitioned` session cookies with login rate limiting (5 failed tries per 15 min).
  - Upload new APKs and app icons with real upload progress.
  - Edit app details and feature/unfeature apps on the homepage.
  - Replace an existing APK with a newer version (removes the old file automatically).
  - Delete applications and view upload/update history.
- **Persistent Storage**:
  - **Vercel Blob** (automatic when `BLOB_READ_WRITE_TOKEN` is set): uses official `@vercel/blob/client` direct uploads for large APKs and stores metadata in `manifest/bm-apps.json`.
  - **Server-side disk fallback** (for local preview before Vercel Blob is connected): saves metadata and files inside `data/` (git-ignored).

---

## Environment Variables

Configure these variables in **Vercel → Project Settings → Environment Variables** (and never commit real values to GitHub):

| Variable | Required on Vercel? | Description |
| --- | --- | --- |
| `ADMIN_PASSWORD` | **Yes** | Strong unique password used to sign in at `/admin`. |
| `BLOB_READ_WRITE_TOKEN` | **Yes** | Created automatically when you connect a **Public** Vercel Blob store to your project. |

Optional variable:
- `SESSION_SECRET`: Long random string for signing session cookies across cold starts in production.

---

## Beginner Setup Guide

### 1. Run in Google AI Studio
- In the preview, visit `/admin`.
- If `ADMIN_PASSWORD` is not yet set in Secrets, a **one-time Admin Setup** form lets you create your password for preview testing. (Set `ADMIN_PASSWORD` in Secrets before sharing.)
- Upload your first `.apk` and optional icon image, then share its `/apps/<slug>` link.

### 2. Sync to GitHub
- Push this repository to your GitHub account.
- `.gitignore` already excludes `data/` and `.env*` so neither APK binaries nor passwords are ever committed to GitHub.

### 3. Deploy to Vercel
1. Go to [vercel.com](https://vercel.com) and click **Add New → Project**.
2. Import your GitHub repository.
3. Click **Deploy** (Vercel automatically detects Vite and the `/api` serverless function).

### 4. Connect Vercel Blob (for permanent storage & large APKs)
1. Open your project in Vercel → **Storage** tab → **Create Database / Store** → select **Blob**.
2. Choose **Public** access (required so friends can download APKs directly).
3. Click **Connect to Project** — Vercel automatically adds `BLOB_READ_WRITE_TOKEN` to your Environment Variables.
4. Go to **Settings → Environment Variables** and add `ADMIN_PASSWORD` (and optionally `SESSION_SECRET`).
5. Trigger a **Redeploy** from the **Deployments** tab.
6. Visit `https://your-site.vercel.app/admin`, sign in with `ADMIN_PASSWORD`, and upload your APKs!

---

## Security Highlights

- Administrator password is never hardcoded and never sent to the browser.
- `BLOB_READ_WRITE_TOKEN` stays strictly on the server; the browser only receives short-lived scoped upload tokens after passing admin session verification.
- All upload, edit, replace, and delete endpoints verify the signed HTTP-only admin cookie and request origin/CSRF header.
- Login attempts are rate-limited per IP (5 attempts per 15 minutes).
- APK downloads use clean filenames (e.g. `tailormate-v1.0.0.apk`) and increment the download counter server-side.
