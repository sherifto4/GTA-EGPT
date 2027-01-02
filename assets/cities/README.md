# City data architecture

- `../assets/cities/city-manifest.json` is the current city/region registry.
- `../redline-city-registry.js` loads the manifest and dispatches road builders by city ID.
- `egypt/roads.js` currently owns the shared Egypt-world traffic road builder. It receives
  runtime road/terrain context from the game and returns traffic road segments.

## Current limitation

This is a partial extraction. The main HTML still owns most world geometry, city-specific
road construction, Alexandria world generation, spawn/mission definitions, and some traffic
setup. Do not claim that a new city can yet be added without any main HTML integration.

## Adding a city

A future city module should export/register a road builder with the same context-to-road
contract, declare its ID and module path in the city manifest, and provide separate world
creation/ground/spawn adapters before it is considered fully independent. Keep vehicle
model filenames and physics profiles out of city files.
