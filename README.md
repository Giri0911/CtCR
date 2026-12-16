# CampusXCompany

CampusXCompany connects colleges, companies, and students through verified
opportunities, employer discovery, and campus hiring workflows.

## Development

Install dependencies and run the API and Next.js development server in separate
terminals. Login and registration require the API to be running on port 5000.

```bash
npm install
npm run dev
```

```bash
cd server
npm install
npm start
```

The application is served at `http://localhost:3000`, and the API at
`http://localhost:5000`. The API loads its database settings from
`server/.env`; use `server/.env.example` as a template and make sure the
configured SQL Server is reachable. The frontend defaults to the local API;
set `NEXT_PUBLIC_API_URL` to the reachable API base URL when hosting the
frontend elsewhere.

College staff can import up to 100 student records at once from the student
roster using its downloadable CSV template. The import validates the complete
file before saving and rolls back the batch if a database insert fails. Student
IDs and placement statuses remain college-private. Names, CGPA, and resume
links are shared with a hiring company only when the college submits a student
application; public skill passports stay anonymous.

Configure administrator access in `server/.env` with `ADMIN_EMAIL` and
`ADMIN_PASSWORD_HASH`. Generate a bcrypt hash locally with:

```bash
cd server
node -e "require('bcrypt').hash(process.argv[1], 12).then(console.log)" "your-admin-password"
```

Set the resulting hash as `ADMIN_PASSWORD_HASH`; do not use a normal college or
company login as an administrator. The admin workspace supports account
suspension and restoration, moderation queues, seven-day activity trends,
paginated CSV exports, duplicate report grouping, and an audit history.
Organization decision notices appear in college and company notification
centers. Its schema is created by the server's normal database initialization.
Set `NEXT_PUBLIC_SITE_URL` to the deployed frontend URL for sitemap and
robots metadata.

For password recovery emails, configure `SMTP_HOST`, `SMTP_PORT`,
`SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and `FRONTEND_URL`
in `server/.env`. Without SMTP configuration, development responses include
a local reset URL and the API logs it to the server console.

## Production

```bash
npm run build
npm start
```

## Application structure

The project uses the Next.js App Router under [`src/app`](./src/app). The
existing interactive dashboards and local-storage data modules live under
`src/legacy-pages`, `src/components`, and `src/Data` and are rendered through
Next.js routes. Routes include:

- `/` — landing page
- `/login` and `/register` — account access
- `/college`, `/college/companies`, and `/college/college-profile` — college workspace
- `/opportunities` — opportunity discovery
- `/company` and `/company/opportunities/new` — company workspace
- `/admin` — administration workspace

Run linting with:

```bash
npm run lint
```
