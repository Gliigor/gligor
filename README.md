# gligor.xyz

Personal site and tools, plus **Vee**, a friendly AI helper in progress.
See [docs/vee/README.md](docs/vee/README.md) for how Vee is built, how to
deploy it on Vercel, and the per-phase test checklists.

**Plannr** — a financial planning tool for Dutch planners and DGA's — lives in
[`plannr/`](plannr/README.md) as a separate Next.js + Supabase app with its own
setup guide.

**Gligor.ai admin** — the private dashboard (clients, logbook, tickets, payments) lives in
[`gligor-admin/`](gligor-admin/README.md) as a separate Next.js + Supabase app.

**Pepetle** (the Gauntlet in code): a puzzle race (`/#/pepetle`) built from small seeded mini-games in
[`src/gauntlet/`](src/gauntlet). To add a game, follow
[docs/gauntlet/game-contract.md](docs/gauntlet/game-contract.md). The forest landing page lives in
[`src/forest/`](src/forest). `npm test` runs the unit tests (including the game contract check).

**gligor.ai** — the landing page for the AI consultancy — lives in
[`gligor-ai/`](gligor-ai/README.md) as a separate static Astro + Tailwind site.

---

# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)
