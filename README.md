# SRF Club TV Dashboard

A wall-mounted TV dashboard for the surf club: the next session and how many
spots are left on each side, what's in the water now, everything else that
still has room, upcoming park events, clock and weather. One static page, no
backend, no login — hosted free on GitHub Pages.

## Three designs, for now

Two newer designs are on trial, so all three are online and read the same
`data/`:

- **`/`** — the original design (`index.html`, `css/`, `js/`, `assets/`).
- **`/new/`** — the new design (the same files, inside `new/`).
- **`/list/`** — the day as a list of sessions with the events beside it, in the
  look `/new/` had before the park's updated brand book (December 2026). See
  "The session list" below.

To try one, open its address on the TV; to go back, open the main address.
**Everything below describes `/new/`**: read `js/config.js` as
`new/js/config.js`, `css/style.css` as `new/css/style.css`, and so on. While
they are all online, the scripts must keep every field the original design
reads from `data/`: add fields, don't rename or remove them.

When the trial ends: move the original into `old/`, the winner to the root,
and delete the other. **`/list/` uses the settings, wording, fonts and logo in
`new/`** (the Assistant files there are only for `/list/` now), so if it wins, first move `new/js/config.js`, `new/js/strings.js`
and `new/assets/` into it. A page inside a folder reads its data from
`../data/` (`sessionsUrl` / `eventsUrl` in `js/config.js`).

### The session list

`/list/` answers "what's on, and when can I get in?" for more than the next
session. Four rows with the same columns (level, name and time, then the two
sides of the water), in this order:

1. **In the water now**, with the surfer riding from its start to its end.
2. **The next session**, still the one large dark panel: the reasons under
   "What it's for" hold here too.
3. **The sessions after it**, running on into tomorrow.
4. **The Bay**: the next beginner lesson with room, today or tomorrow, with a
   card for each age group.

With nobody in the water, or no lesson to offer, that row makes way for one
more session. Yellow is for the next session only. When a session starts, the
rows roll in again one after the other. The events stay on the left in both
languages: the club asked for that, and it is the one exception here to
"don't pin a container to one side" below.

`list/js/dashboard.js` is a sibling of `new/js/dashboard.js`: a fix to the
schedule, weather or language code belongs in both.

## What it's for

**The dashboard exists to fill the next session, not to report the present.**

It hangs behind the reception desk and is read from across the room, in a few
seconds, by someone who has never seen it before. A session already in the
water is status — nobody walking past can act on it. The next session is the
only thing still influenceable: seeing that it starts soon and has spots left
is what turns a passer-by into a last-minute sign-up. So the layout is
deliberately lopsided:

- **Next session** owns the screen (`#next`): when, which level, which
  session, whether the board and wetsuit are included, and a card per side of
  the water that says how many spots are left out of how many ("6 out of 12").
  When a spot is booked, the number pops.
- **The Bay line** (`#bay`) is one plain line under it: the next beginner
  lesson that has room, today or tomorrow, with its spots. The lead panel is
  about the Reef, and a walk-in who has never surfed is looking for the Bay.
  With no lesson to offer, the line and its space are gone.
- **In the water now** (`#now`) is a status card: the session, and a surfer who
  rides the wave from its start time to its end.
- **Upcoming events** (`#events`) slide past one by one
  (`eventsRotateSeconds`). An event that's today stays pinned in first place.
- Once a minute a wave washes over the screen and leaves it in the other
  language.

Yellow means one thing only: *look at this now*. The session starts within
`urgentMinutes`, a side is down to its `lastSpots`, the numbers are old, or
the weather needs a warning.

It hangs in the lobby, so calm is a feature. An earlier version had a rolling
line of all open sessions, the display font everywhere and hard frames; guests
found it busy and hard to read. The park's own fonts are back everywhere, at
the club's request, so size and empty space now do that work. Before adding
something, take something out.

Three rules are load-bearing. They're the difference between a screen staff
trust and one they start apologising for:

1. **Never assert a spot count the data can't back.** If the schedule goes
   stale, the note above the counts says "Correct as of HH:MM", in yellow,
   instead of implying they're live.
2. **Never contradict the counts.** "Booking closed" is shown only in the last
   minute before the start, by *this page's* clock — not from the feed's
   `open` flag, which freezes the cutoff at parse time and goes stale between
   runs.
3. **Never assume a slot has one session.** The two sides often run the same
   one, but a competition or a private group can have one side while the
   regular session runs on the other. `reefSlots()` in `js/dashboard.js`
   returns every slot as a left and a right; read those. The headline names
   what can still be joined, and a side that runs something else says so in
   its own block. If both can be joined, each block names its own.

## How it works

```
GitHub Actions (every 10 min) ──► scripts/parse-sessions.mjs
        fetches the srfparktlv.co.il booking feed, writes data/sessions.json
                              ──► scripts/parse-events.mjs
        fetches srfparktlv.co.il/eventer, writes data/events.json
                              │
                              ▼
GitHub Pages serves index.html ──► the TV's browser reads sessions.json
        + events.json (same domain, so no CORS issues) + Open-Meteo weather
```

The dashboard never talks to the club's site directly — a browser on another
domain can't. The Actions job does the fetching and parsing in one place, so
if the club redesigns its site, the wall keeps showing the last good data
while `scripts/parse-sessions.mjs` is fixed.

## Setup (one time, ~10 minutes)

1. **Create the repository.** On GitHub, create a new public repository
   (e.g. `surfclub-dashboard`), then push this folder to it:

   ```bash
   cd surfclub-dashboard
   git init
   git add .
   git commit -m "Initial dashboard"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/surfclub-dashboard.git
   git push -u origin main
   ```

2. **Enable GitHub Pages.** Repo → Settings → Pages → Source:
   "Deploy from a branch" → Branch: `main`, folder `/ (root)` → Save.
   After a minute the dashboard is live at
   `https://YOUR-USERNAME.github.io/surfclub-dashboard/`.

3. **Enable the workflow.** Repo → Actions tab → enable workflows if
   prompted. Then open "Update sessions data" → "Run workflow" to do a first
   manual run. Check that it turns green and that `data/sessions.json` got a
   fresh commit.

4. **Point the TV at the page.** Open the Pages URL in the TV's browser and
   go full screen. If the TV has no keyboard for F11, **tap the top-right
   corner of the screen** — there's an invisible toggle there (`#fs-toggle`)
   that puts the browser into full screen and back out again. Done — the
   page refreshes its own data.

## Configuration

Everything staff might need to change lives in **`js/config.js`**:

- `languages` / `languageIntervalSeconds` — the dashboard rotates through
  these languages (keys into `window.STRINGS`, currently `en` and `he`)
  every 60 seconds, wall-clock-timed so every TV switches in the same
  second. Set `languages` to a single entry to stay on one language.
- `urgentMinutes` — how close a session must be for the countdown to turn
  yellow. Default 20.
- `lastSpots` — a side with this many spots left or fewer turns yellow.
  Default 3.
- `eventsRotateSeconds` — how long each event stays before the row slides on.
- `weather.latitude/longitude` — park location for Open-Meteo. The weather
  corner shows temperature, condition and "feels like" (coastal humidity),
  wind and the next sunrise/sunset. Warnings take the place of the everyday
  facts when they matter: chance of rain (30%+, so winter only in practice),
  UV from WHO "high" (6+), and "Dust haze"/"אובך" when PM10 passes Israel's
  130 µg/m³ standard — a sharav. Air quality is a separate Open-Meteo call; if
  it fails, the rest still shows.

The **water temperature** (`#water`) is the small card beside the weather: a
thermometer standing in the pool's water, with no label because it doesn't
need one. The thermometer's colour and level follow the number, from 12°
(blue, the coldest the pool gets) to 30° (red, the hottest); the steps are
`HEAT` in `js/dashboard.js`. The number is the park's own, from the bar at the
top of its website. `extractWater()` in `scripts/parse-events.mjs` reads it
off the events page, which is fetched anyway, into `water` in
`data/events.json`. If the site stops showing it, the number is implausible,
or the last reading is more than six hours old, the card is left out. The
weather shares its row with the date, so when the two would touch the sunset
goes first, then "feels like". The wind always stays.

Display text lives in **`js/strings.js`** — one block per language, so a third
language is a third block there, nothing else.

To try a change before it goes live, run `node scripts/dev-server.mjs` and
open `http://localhost:8123`. Another device on the same network can open it
at this computer's address (`http://192.168.x.x:8123`), and that includes the
TV: the only real test of how its older browser draws the page.

After a change is pushed, **reload the page on the TV once**. It refreshes its
data by itself, but not its own code. Bump the `?v=` numbers in `index.html`
when you change a CSS or JS file, or the TV may keep the old one.

## Session names

Names are the club's own. Don't rename or "tidy" one here: any local rewrite
is a guaranteed mismatch with the website. The parser cuts only what the
dashboard shows separately — the leading `L5 -` (the level tag) and the
"including free softboard & wetsuit" note (exported as `gear`).

The feed has two fields: `name`, which the club keeps current, and `en_name`,
which often keeps the *previous* session's name after someone renames a slot.
The English website shows those leftovers; the TV shows both languages a
minute apart, where they would read as two different sessions. So
`englishName()` in `scripts/parse-sessions.mjs` decides:

- a name with no Hebrew in it is used in both languages;
- a Hebrew name shows its `en_name` in English, unless that is clearly a
  leftover. Then it stays in Hebrew: no English beats the wrong English.

To correct a name on the TV, correct it in the club's booking system.

## Look

The screen follows the SRF PARK TLV design system, updated in December 2026.
The rules are written at the top of `css/style.css`; in short:

- **Colour:** sand is the page, deep ocean the lead panel and the ink, sky blue
  is water and free spots, yellow is "look at this now". Text is dark blue on
  sand and sand on dark blue, never gray. Flat fields, square corners, no
  shadows; where two tones meet in the water they do so in print dots.
- **Type:** two fonts, one for each language, for everything but the logo.
  Early Bird is for English and for numbers that stand alone, SRF Park Hebrew
  for Hebrew. Both have one weight, so rank comes from size: a card's heading
  is always larger than the names under it. The Hebrew letters are wider and
  heavier, so in the cards, where names of both languages meet, Hebrew is set
  at 80% to look the same size. Names that don't fit step down in size
  (`fit()`), they are never cut off.
- **Motion:** slow water, two swells of it in the lead panel, and the surfer.
  The weather icon, the wind and the pool's thermometer move gently, and in the
  last `urgentMinutes` a ring spreads from the countdown. Anything faster
  happens only when something changed. Move and fade things; don't animate the
  drawing of a line, it kept the processor half busy.
- **Event pictures** are framed 4:3, the format the club makes them in, so a
  poster never loses its edges.
- **Fonts are in `assets/fonts/`**, not loaded from Google, so a TV with a
  poor connection can't fall back to a different look. `early-bird.woff2` is
  trimmed to the characters used here and has evened-out line metrics; the
  original sits lower on Linux and Android TVs than on a laptop. Early Bird is
  a commercial font, and SRF Park Hebrew belongs to the park and is for park
  use only: don't reuse either. Assistant is under the Open Font License.

## Two languages, one layout

The whole layout mirrors with the language: the rows are CSS grids, which
follow the page direction on their own, so there is no separate Hebrew
stylesheet to keep in step. Don't pin a container to one side to "keep it
still" across the rotation: that is exactly what once made the two languages
look inconsistent.

The one exception is `.sides`, the pair of cards for the two sides of the
water. It is locked to `direction: ltr` so that Left Reef is always on the
left. Keep that pin, or the customer-reported "Right/Left on the wrong side"
bug comes back.

Do **not** put `dir="auto"` on event titles: it lets each string pick its own
direction, so an English title inside the Hebrew layout stays left-aligned
while its neighbours are right-aligned.

## Fitting the TV

The dashboard is laid out as a fixed 16:9 "stage" (`#stage`, sized by
`sizeStage()` in `js/dashboard.js`), so it matches a 16:9 TV pixel for pixel
and letterboxes, rather than stretching, on any other screen.

**Everything must fit inside that stage — nothing scrolls on a wall.** The
flexible row is `minmax(0, 1fr)`, not `1fr`: a bare `1fr` keeps an implicit
`auto` minimum, so one over-tall box refuses to shrink and shoves the rest off
the bottom of the screen. If you add content, check the bottom edge at
1920x1080, in both languages.

**The TV's browser is years behind a laptop's** (Chromium 66–83). It ignores
flexbox `gap` without an error, so rows are grids, and it has no `inset`,
`aspect-ratio`, `clamp()`, `?.` or `??`. What looks right on a laptop can
collapse on the wall; look at the TV after every change.

## When something breaks

- **"Correct as of HH:MM" in yellow above the spot counts** — the Actions job
  is failing or late. Check the repo's Actions tab for the red run; the log
  says why. The wall keeps showing the last good schedule meanwhile.
- **Club redesigned their site** — fix `extractSessions()` in
  `scripts/parse-sessions.mjs`. It is deliberately the only file that knows
  anything about the club's data shape. The parser refuses to write implausible
  output (fewer than 20 sessions), so a redesign can never blank the wall.
  It reads the same JSON feed the club's own booking app uses
  (`/products/sessions-react/?ajax=1`), falling back to the `window.srxInitial`
  payload embedded in the booking page if that route ever moves. Test a fix
  offline against a saved response or a saved page:
  `node scripts/parse-sessions.mjs --from-file payload.json`.
- **"Upcoming events" empty or stale** — same idea: `extractEvents()` in
  `scripts/parse-events.mjs` is the only code that knows the events page
  markup. A broken events parse never blocks the sessions update (the
  workflow step is `continue-on-error`), and the wall keeps the last good
  event list. Note it matches the whole `.box`, not just `.event_content`,
  because the picture lives in a sibling `.event_img`. Listings titled
  "עמוד תשלום" (a checkout page for registered competitors) are skipped.
- **Event pictures missing, text still fine** — the images are hot-linked
  from `api.srfparktlv.co.il`. If that host blocks or fails, the event drops
  its picture and the text takes the width; nothing else breaks.
- **Water temperature missing** — the site's top bar changed or shows no
  number; the "Fetch and parse events" step logs a WARN. Fix `extractWater()`.
- **Weather corner empty** — Open-Meteo hiccup; it retries every 10 minutes
  on its own. The rest of the screen doesn't wait for it.

## Notes

- GitHub Actions cron is best-effort; runs can be delayed a few minutes at
  busy times. The schedule only changes on the hour, so this doesn't matter.
- The `*/10 3-20 * * *` schedule covers park hours in Israel time (UTC+2/+3).
  Adjust in `.github/workflows/update-sessions.yml` if hours change.
