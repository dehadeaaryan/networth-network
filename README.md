# Networth Network

A browser sandbox about money and who hears things first. Open **index.html** directly in a browser to play. No installation or build step is needed.

You start at the bus stop with $69. Use WASD, arrow keys, or tap to move. The camera follows you around Networth Ave and the surrounding streets. Walk up to an orange doorstep to enter automatically. Press Escape or Back to street to leave. The Fullscreen button expands the game to fill the display when supported.

Follow the argument to the Diner and talk to Rosa, the owner, for an interview. Rosa can reply through OpenRouter, or you can use answer choices if chat is unavailable. If she turns you down, wait two periods and ask residents for spare change in the meantime. Buy baggy pants from the Market or earn a friend's reference to make a better first impression. Get to know residents over multiple periods to unlock gossip. Work two diner shifts and interview at The Corp. From there, earn promotions, bring evidence and a trusted witness to the Town Hall, and change how the town does business. Reloading starts a new story while keeping each resident’s conversation history in this browser.

## Work hours and pay

The Diner pays California’s 2026 statewide minimum of $16.90 per hour, or $67.60 per four-hour shift. The clock advances five in-game minutes per real minute during ordinary play. Diner shifts must fit between 8 AM and 11 PM. The Corp and the Market run shifts between 8 AM and 5 PM.

Open a free checking account at the Bank before working a diner shift. The Bank is east of the main block, past the Doctor, on the north side of the road. Diner pay goes straight into checking. The wallet holds $150 and the bank can hold the rest. Businesses close at their local hours, and a closed doorway shows the next opening time. Town Hall has public records to study and hosts the vote on The Corp’s contracts.

The Schedule can route you to three more places. The Temp Agency offers one two-hour assignment per day, with a start deadline and the option to release it. Two completed gigs qualify you for a reference and count toward a Corp interview. The Laundromat offers a $4 wash that keeps your outfit presentable for 24 in-game hours, and neighbors sometimes stop in. At the Local Newspaper, earn Bea’s confidence and study the public records to corroborate her invoices, or bring the ledger yourself. Publishing with a source willing to testify opens a path to Town Hall and the whistleblower ending.


## Energy, health, and skills

You start with 50% energy, 80% health, and 20 points each in charisma, intelligence, strength, and fitness, which have no maximum. Movement and activities use energy. Sleep outside for free to recover to 50%, or rent one of six 30-day leases at the Apartments, from a $995 shared room (70% recovery) to a $6,500 penthouse (100% recovery). Rent is prepaid, and you can cancel for a prorated refund minus the room’s cancellation fee. Buy snacks at the Market and eat them from the backpack.

Get a $12 checkup at the Doctor every 30 in-game days to maintain health. Study at the Town Hall to reach 30 intelligence for The Corp. Train at the gym to reach 40 strength for deliveries. Fitness helps with walking, charisma gives residents more patience, and a bar scuffle can lower health and strength.

## Structure

- **game/town.js** owns residents, savings goals, knowledge, movement and job claims. Each fixed tick advances 50 ms of game time. Simulation state has no browser or network dependency.
- **game/draw.js** caches the static pixel-art block once and interpolates positions between simulation ticks for display.
- **game/play.js** handles input, the frame clock, HUD and resident conversations. Residents make gameplay decisions locally. Chat uses OpenRouter when you send a message.
- **server.cjs** optionally serves the game and brokers OpenRouter chat requests. The key stays on the server.

## Resident conversations

Approaching a resident shows an immediate callout. Click **Talk** and type a message to start a conversation. Each resident has a distinct voice and keeps its last twelve exchanges in this browser, including across reloads. Chat requires the local server and an OpenRouter key. Callouts work offline.

In macOS Terminal with zsh, run the following from the project directory. Paste your OpenRouter key at the hidden prompt.

```sh
read -rs 'OPENROUTER_API_KEY?OpenRouter API key: '
export OPENROUTER_API_KEY
bun server.cjs
```

Open http://127.0.0.1:4317. If you use Node.js 20 or newer, you can also run `node server.cjs`. Chat defaults to `google/gemini-3.1-flash-lite`. Set `OPENROUTER_CHAT_MODEL` to use a different OpenRouter chat model. Messages and conversation history are sent to OpenRouter when you submit a message. At the first diner shift and the ledger discovery, the narrator separately sends the milestone and a few numeric player stats to choose a playable event. If that request fails or you are offline, the game selects an event locally.

## Debug controls

Add `?debug=1` to the game URL or press F2 after the opening scene to show **Debug**. Use **Skip interview** for the diner job, or edit cash, energy, health, skills, career rank, shift count, and time. Changes apply to the current run.

## Checks

```sh
node --test
```

## First VPS playtest

The server listens on `127.0.0.1:4317`. Put it behind an HTTPS reverse proxy on the VPS. This setup assumes a dedicated game hostname, a Node runtime, and Caddy. A different reverse proxy works if it forwards the public Host header and preserves the browser Origin header.

Set these environment variables for the game process:

- `PUBLIC_ORIGIN` is the exact HTTPS origin, for example `https://play.example.com`, without a trailing slash.
- `PLAYTEST_PASSWORD` is a private password of at least 16 characters. The browser login username is `player`.
- `OPENROUTER_API_KEY` is a server-side key for dialogue and narrator calls. Use a separate project key with a credit limit for playtests.

Point the hostname at the VPS and add a site block to its Caddy configuration:

```caddyfile
play.example.com {
    reverse_proxy 127.0.0.1:4317
}
```

Run `node server.cjs` from the project root under your VPS process manager with those environment variables. Keep the app port on loopback and serve the game through the HTTPS hostname. Verify that the page asks for the playtest password and that an authenticated player can open Rosa’s interview and receive a reply. The prototype shares one active dialogue request across players, so use this build with a small invited group. Rosa’s answer choices keep the career playable if dialogue is unavailable.

### Coolify

Create a Git-based application for the `main` branch. Choose **Railpack**, **Dynamic / Web application**, base directory `/`, and exposed internal port `4317`. Set the start command to `node server.cjs`. The game serves its files directly and has no frontend build step.

Set `HOST=0.0.0.0` and `PORT=4317` alongside the hosted playtest variables above. Use the same HTTPS URL for the Coolify domain and `PUBLIC_ORIGIN`. Add secrets as runtime variables only. Set the HTTP health check path to `/healthz`, which returns a simple status without asking for the playtest password. Let Coolify’s proxy route to the internal port.

For a temporary HTTP demo on Coolify’s generated `sslip.io` URL, set `HTTP_PREVIEW=1` and set `PUBLIC_ORIGIN` to the exact generated `http://…sslip.io` origin, with no trailing slash. Leave `OPENROUTER_API_KEY` and `PLAYTEST_PASSWORD` unset. This mode serves the public offline game, including Rosa’s answer-choice interview. If Coolify separately restricts access to the entire app, including `/api/*`, you can opt into live AI with `HTTP_PREVIEW_ALLOW_AI=1` and `OPENROUTER_API_KEY`. Keep port `4317` internal to Coolify so requests go through that restriction. HTTP preview relies on Coolify for access control. For the built-in password login, remove `HTTP_PREVIEW` and use the HTTPS configuration above.
