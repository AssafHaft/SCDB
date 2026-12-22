// ---------------------------------------------------------------------------
// All display text lives here, in one place. The dashboard rotates between
// the languages listed in CONFIG.languages (js/config.js); each block also
// carries its direction and the few formatters that differ per language
// (durations, counts, weather wording).
//
// Names of things follow the club's website ("Left Reef", not "Reef Left").
// Session names are not here: they come from the club's feed, see
// sessionName() in js/dashboard.js.
// ---------------------------------------------------------------------------
window.STRINGS = {
  en: {
    dir: "ltr",
    nextSession: "Next session",
    now: "In the water now",
    spotsLeft: "Spots left",
    moreOpen: "More open sessions",
    eventsTitle: "Upcoming events",

    startsIn: (d) => `In ${d}`,
    endsIn: (d) => `Ends in ${d}`,
    today: "Today",
    tomorrow: "Tomorrow",

    left: "Left Reef",
    right: "Right Reef",
    bay: "Bay",
    splitSlot: "A different session on each side",
    full: "Full",
    closed: "Closed",
    noSession: "No session",
    outOf: "out of", // "6 out of 12"
    spots: (n) => (n === 1 ? "1 spot" : `${n} spots`),
    surfers: (n) => (n === 1 ? "1 surfer" : `${n} surfers`),
    gear: (board, suit) =>
      board && suit ? "Softboard & wetsuit included" : board ? "Softboard included" : "Wetsuit included",

    noMoreToday: "No more sessions today",
    nothingInWater: "No session right now",
    bookingClosed: "Booking closed",
    noEvents: "No upcoming events",

    updated: (m) => (m < 1 ? "Updated just now" : `Updated ${m} min ago`),
    asOf: (t) => `Correct as of ${t}`,
    noData: "Schedule unavailable",

    feelsLike: (t) => `feels like ${t}°`,
    kmh: "km/h",
    uv: (n, l) => `UV ${n}, ${l}`,
    uvLevels: ["low", "moderate", "high", "very high", "extreme"],
    rainChance: (p) => `Rain ${p}%`,
    dust: "Dust haze",

    dur: (mins) => {
      if (mins < 60) return `${mins} min`;
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m ? `${h}h ${m}m` : `${h}h`;
    },
    date: (d) =>
      d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
    dow: (d) => d.toLocaleDateString("en-GB", { weekday: "short" }),
    wmo: {
      0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
      45: "Fog", 48: "Fog", 51: "Drizzle", 53: "Drizzle", 55: "Drizzle",
      61: "Light rain", 63: "Rain", 65: "Heavy rain", 80: "Showers",
      81: "Showers", 82: "Heavy showers", 95: "Thunderstorm",
      96: "Thunderstorm, hail", 99: "Thunderstorm, hail",
    },
  },

  he: {
    dir: "rtl",
    nextSession: "הסשן הבא",
    now: "עכשיו במים",
    spotsLeft: "מקומות פנויים",
    moreOpen: "עוד סשנים פנויים",
    eventsTitle: "אירועים קרובים",

    startsIn: (d) => `בעוד ${d}`,
    endsIn: (d) => `מסתיים בעוד ${d}`,
    today: "היום",
    tomorrow: "מחר",

    left: "ריף שמאל",
    right: "ריף ימין",
    bay: "ביי",
    splitSlot: "סשן שונה בכל\u00A0צד",
    full: "מלא",
    closed: "סגור",
    noSession: "אין סשן",
    outOf: "מתוך",
    spots: (n) => (n === 1 ? "מקום אחד" : `${n} מקומות`),
    surfers: (n) => (n === 1 ? "גולש אחד" : `${n} גולשים`),
    gear: (board, suit) =>
      board && suit ? "כולל גלשן סופט וחליפה" : board ? "כולל גלשן סופט" : "כולל חליפה",

    noMoreToday: "אין סשנים נוספים היום",
    nothingInWater: "אין סשן כרגע",
    bookingClosed: "ההרשמה נסגרה",
    noEvents: "אין אירועים קרובים",

    updated: (m) => (m < 1 ? "עודכן ממש עכשיו" : `עודכן לפני ${m} דק׳`),
    asOf: (t) => `נכון לשעה ${t}`,
    noData: "לוח הזמנים אינו זמין",

    feelsLike: (t) => `מרגיש כמו ${t}°`,
    kmh: "קמ״ש",
    uv: (n, l) => `UV ${n}, ${l}`,
    uvLevels: ["נמוך", "בינוני", "גבוה", "גבוה מאוד", "קיצוני"],
    rainChance: (p) => `גשם ${p}%`,
    dust: "אובך",

    dur: (mins) => {
      if (mins < 60) return `${mins} דק׳`;
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m ? `${h} שע׳ ${m} דק׳` : `${h} שע׳`;
    },
    date: (d) =>
      d.toLocaleDateString("he-IL", { weekday: "long", day: "numeric", month: "long" }),
    dow: (d) => d.toLocaleDateString("he-IL", { weekday: "short" }),
    wmo: {
      0: "בהיר", 1: "בהיר ברובו", 2: "מעונן חלקית", 3: "מעונן",
      45: "ערפל", 48: "ערפל", 51: "טפטוף", 53: "טפטוף", 55: "טפטוף",
      61: "גשם קל", 63: "גשם", 65: "גשם כבד", 80: "ממטרים",
      81: "ממטרים", 82: "ממטרים עזים", 95: "סופת רעמים",
      96: "סופת רעמים וברד", 99: "סופת רעמים וברד",
    },
  },
};

// Startup language; js/dashboard.js re-points this when rotating.
window.T = window.STRINGS.en;
