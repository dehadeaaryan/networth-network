# Networth Network

A single-block browser sandbox about money and who hears things first. Open **index.html** directly in a browser to play. No installation or build step is needed.

You start at the bus stop with $12. Press E or Interact to read the opening, then walk to Crown Diner and interact to earn $24. Use arrow keys or tap the street. Six residents can learn the same lead and take the shift first. Interacting beside a resident trades information. Another opening appears every 15 seconds of active play. Reloading starts a new town.

## Structure

- **game/town.js** owns residents, savings goals, knowledge, movement and job claims. Each fixed tick advances 50 ms of game time. Simulation state has no browser or network dependency.
- **game/draw.js** caches the static pixel-art block once and interpolates positions between simulation ticks for display.
- **game/play.js** handles input, the frame clock, HUD and optional planner replies. The town continues making local decisions while waiting.
- **server.cjs** optionally serves the game and brokers OpenRouter requests. The key stays on the server. The server accepts one planning request at a time and at most one start per ten seconds across all tabs. Slow requests time out after four seconds. The client checks that a reply still fits the resident's plan and current shift before applying it.

## Optional model decisions

With Node.js 20 or newer, set OPENROUTER_API_KEY and OPENROUTER_MODEL in your local environment, then run:

```sh
node server.cjs
```

Open http://127.0.0.1:4317. Set the model variable to a chat model ID available to your OpenRouter account. Model requests use your OpenRouter credits. The planner rotates among residents while the game runs. Each request contains one fictional resident’s goal, finances, current destination, lead status and available actions. Local rules cover decisions between requests and during outages. The HUD reports planner availability.

## Checks

```sh
node --test
```
