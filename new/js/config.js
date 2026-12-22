// ---------------------------------------------------------------------------
// Dashboard configuration — the only file staff should ever need to edit.
// ---------------------------------------------------------------------------
window.CONFIG = {
  // Languages to rotate between (keys of window.STRINGS) and how long each
  // stays on screen. A single-entry list disables rotation.
  languages: ["en", "he"],
  languageIntervalSeconds: 60,

  // Where the parsed schedule lives (written by the GitHub Actions job).
  sessionsUrl: "../data/sessions.json",

  // Where the parsed park events live (written by the same Actions job).
  eventsUrl: "../data/events.json",

  // How long each upcoming event stays before the row slides on by one.
  // Slow on purpose: a wall display should feel alive, not busy.
  eventsRotateSeconds: 10,

  // The countdown turns yellow when the next session is this close, to push
  // the last-minute sign-up the dashboard exists to drive. Minutes.
  urgentMinutes: 20,

  // A side with this many spots left or fewer turns yellow: "last spots".
  lastSpots: 3,

  // The moving line at the bottom: how many sessions it lists, and how fast
  // it moves (percent of the screen's width per second).
  tickerSessions: 12,
  tickerSpeed: 5,

  // Weather: Open-Meteo, free, no API key, CORS-enabled.
  // Coordinates for the park (Tel Aviv coast). Adjust if needed.
  weather: {
    latitude: 32.0853,
    longitude: 34.7818,
    refreshMinutes: 10,
  },

  // How often to re-read sessions.json (seconds).
  sessionsRefreshSeconds: 60,

  // Flag the spot counts as old if sessions.json is older than this.
  staleWarnMinutes: 30,
};
