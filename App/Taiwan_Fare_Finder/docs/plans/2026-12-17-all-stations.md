# All stations and real metro fares: design and plan

**Goal:** let people pick any HSR, TRA or metro station and see a real price. Approved by Felix on 2026-12-17.

**Data:** `research/tdx-2026-12-17/` (read `NOTES.md` first). Built in one session by Claude; Felix commits, so there are no commit steps.

## Design

- One generated list of places, `lib/config/places.g.dart`, replaces the 13 hand-written places and the two station maps. Each place knows its HSR id, TRA id and metro station ids, so one pick works for every mode. Stations that share a building or a name within 700 m become one place.
- The 13 old places keep their ids and tokens (`Taipei`), so saved routes keep working. New places use a station code as their token (`tra:7000`, `thsr:0990`, `trtc:R01`). Every code of a place resolves to it, so a later merge can't orphan a saved route.
- TRA fares: one TDX table per starting station instead of one table for 12 stations. The Worker keeps fare tables for 7 days (timetable 1 day) and accepts only the requests the app makes, because the free TDX plan has a monthly cap.
- TRA price: the express (Tze-Chiang) fare when express trains stop at both stations, otherwise the local-train fare. The card says which.
- Metro fares ship in the app as `assets/stations/metro.json`, dated. Two networks that don't connect are "not served". A trip across two companies' lines has no single TDX price, and the app says that.
- No invented student price on live results: the card says discounts depend on the train. Fare types TDX doesn't list are left out, never guessed.
- TDX's credit line and logo go in Settings → About.
- Mock mode stays made up. Bus and YouBike stay estimates, with distances from real coordinates.
- `scripts/update_stations.py` rebuilds the list and the fares, and reports what changed.

**Left out:** Maokong Gondola (TDX lists NT$180 for every trip, which isn't a normal single fare), adding two companies' fares together, real bus fares.

## Tasks (tests first in each)

1. `scripts/update_stations.py`: `build` makes the two generated files, `check` lists new, renamed and closed stations, `fetch` downloads with a TDX key.
2. `Location` + `LocationService`: token, ids, coordinates, ranked search, token lookup. Tests: old tokens, every code resolves, no duplicate tokens, `suao` finds Su'ao, an exact name comes first, every name has a city.
3. `TdxFareService`: one table per origin, at most 10 kept in memory, local or express fare, no student guess.
4. Worker: exact requests only, 7-day and 1-day caches, 30-day backup.
5. `MetroFareService` and `FareService`: metro in API mode, offline mode for metro-only searches, split-fare message.
6. UI: picker shows the modes at each place and builds a city's list only when opened; card notes and "Official price" badge; About credit.
7. All four ARB files, Terms, Privacy (the relay now sees the starting TRA station), store text, README, both CLAUDE.md files.

## Review focus

- A route saved before the update still opens and finds its fare.
- Two stations with the same name (Zhongli, City Hall, Shalun) can be told apart.
- Small stations with no express trains show the local price.
- Opening the picker with 500 places stays quick, also at 200% text.
- A metro trip with no price never shows a made-up one.
