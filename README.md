# gligor.xyz

Gligor Jancev’s personal site, tools and games. The root app uses React, TypeScript and Vite.

## Run the site

From the repository root, use npm with Node.js 20, the version used in CI.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To play Pepo, go to `/#/play` and choose **Pepo** under solo play, or create a lobby and share the code with friends.

## Find a feature

| Feature | Route | Where to start |
| --- | --- | --- |
| Forest home | `/#/` | [Landing scene](src/forest) |
| Frog games | `/#/play` | [Shared lobby](src/pages/Play.tsx), [Pepo rules and tests](src/pepo), [multiplayer relay](relay/README.md) |
| Pepetle | `/#/pepetle` | [Puzzle race](src/gauntlet) and [guide to adding games](docs/gauntlet/game-contract.md) |
| Pepe Rally | `/#/rally` | [Simulation and leaderboard](src/rally) |
| Vee | `/#/vee` | [Setup and API configuration](docs/vee/README.md) |

## Check a change

Run the same checks as [CI](.github/workflows/ci.yml) from the root.

```sh
npm run lint:gauntlet
npm test
npm run build
```

The build writes the static site to `dist/`. Use `npm run preview` to inspect it locally.

## Other apps

[Plannr](plannr/README.md), [Gligor.ai admin](gligor-admin/README.md) and [gligor.ai](gligor-ai/README.md) each have their own setup and build.
