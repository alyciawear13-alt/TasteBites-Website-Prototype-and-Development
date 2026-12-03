/* =========================================================
   TrustBites – shared helpers used on every page
   ---------------------------------------------------------
   There is no database yet. Anything a visitor saves (their
   profile, reviews, a restaurant they list) is kept in their
   own browser with localStorage, so it only shows up for them.
   ========================================================= */

var STORAGE_KEYS = {
  profile: "tastebites.profile",
  reviews: "tastebites.reviews",           // reviews written in this browser
  restaurants: "tastebites.restaurants",   // restaurants listed in this browser
  disclosure: "trustbites.disclosureAccepted", // cross-contamination disclosure accepted?
  role: "trustbites.role"                       // "diner" or "restaurant"
};

// ---------- localStorage helpers ----------
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

// ---------- Diner profile ----------
function getProfile() {
  return loadJSON(STORAGE_KEYS.profile, { name: "", email: "", phone: "", allergies: [] });
}

function saveProfile(profile) {
  return saveJSON(STORAGE_KEYS.profile, profile);
}

// ---------- Restaurants ----------
// Sample restaurants from data.js + any listed in this browser.
function getAllRestaurants() {
  var added = loadJSON(STORAGE_KEYS.restaurants, []);
  var extraReviews = loadJSON(STORAGE_KEYS.reviews, {});
  return SAMPLE_RESTAURANTS.concat(added).map(function (r) {
    var copy = Object.assign({}, r);
    copy.reviews = (r.reviews || []).concat(extraReviews[r.id] || []);
    return copy;
  });
}

function getRestaurantById(id) {
  return getAllRestaurants().find(function (r) { return r.id === id; });
}

function addReview(restaurantId, review) {
  var all = loadJSON(STORAGE_KEYS.reviews, {});
  all[restaurantId] = (all[restaurantId] || []).concat([review]);
  return saveJSON(STORAGE_KEYS.reviews, all);
}

function addRestaurant(restaurant) {
  var added = loadJSON(STORAGE_KEYS.restaurants, []);
  added = added.filter(function (r) { return r.id !== restaurant.id; });
  added.push(restaurant);
  return saveJSON(STORAGE_KEYS.restaurants, added);
}

// ---------- Allergen helpers ----------
function allergenLabel(id) {
  var a = ALLERGENS.find(function (x) { return x.id === id; });
  return a ? a.label : id;
}

function statusFor(restaurant, allergenId) {
  return (restaurant.accommodates && restaurant.accommodates[allergenId]) || "ask";
}

var STATUS_TEXT = { yes: "Can accommodate", ask: "Ask staff", no: "Cannot accommodate" };

/*
  Compare a restaurant with the diner's allergies.
  Returns { level: "good" | "warn" | "bad" | "none", text: "..." }
*/
function matchRestaurant(restaurant, allergies) {
  if (!allergies || allergies.length === 0) {
    return { level: "none", text: "" };
  }
  var no = allergies.filter(function (a) { return statusFor(restaurant, a) === "no"; });
  var ask = allergies.filter(function (a) { return statusFor(restaurant, a) === "ask"; });
  if (no.length) {
    return { level: "bad", text: "Can't accommodate: " + no.map(allergenLabel).join(", ") };
  }
  if (ask.length) {
    return { level: "warn", text: "Ask staff about: " + ask.map(allergenLabel).join(", ") };
  }
  return { level: "good", text: "Says it can accommodate all your allergies" };
}

/*
  Can this menu item work for the diner?
  Returns { fits: true/false, mustRemove: [...], blocking: [...] }
*/
function checkMenuItem(item, allergies) {
  var hits = (item.contains || []).filter(function (a) { return allergies.indexOf(a) !== -1; });
  var removable = item.canRemove || [];
  var mustRemove = hits.filter(function (a) { return removable.indexOf(a) !== -1; });
  var blocking = hits.filter(function (a) { return removable.indexOf(a) === -1; });
  return { fits: blocking.length === 0, mustRemove: mustRemove, blocking: blocking };
}

// ---------- Small display helpers ----------
function priceText(level) {
  return "$$$".slice(0, level || 1);
}

function stars(n) {
  return n + " / 5";
}

function averageRating(reviews) {
  if (!reviews || reviews.length === 0) return null;
  var sum = reviews.reduce(function (t, r) { return t + Number(r.rating); }, 0);
  return Math.round((sum / reviews.length) * 10) / 10;
}

// Distance in miles between two { lat, lng } points.
function milesBetween(a, b) {
  var toRad = function (d) { return (d * Math.PI) / 180; };
  var R = 3958.8;
  var dLat = toRad(b.lat - a.lat);
  var dLng = toRad(b.lng - a.lng);
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Turn user-typed text into safe HTML text (stops broken pages and script injection).
function escapeHTML(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDate(iso) {
  if (!iso) return "";
  var d = new Date(iso + "T12:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ---------- Runs on every page ----------
document.addEventListener("DOMContentLoaded", function () {
  // Mobile menu button (the "Menu" button)
  var toggle = document.querySelector(".menu-toggle");
  var links = document.querySelector(".nav-links");
  if (toggle && links) {
    toggle.addEventListener("click", function () {
      var open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // Highlight the current page in the menu
  var page = location.pathname.split("/").pop() || "index.html";
  document.querySelectorAll(".nav-links a").forEach(function (a) {
    if (a.getAttribute("href") === page) a.classList.add("active");
  });

  // Show the diner's first name on the Profile link once they've saved one
  var profile = getProfile();
  var profileLink = document.querySelector(".profile-link");
  if (profileLink && profile.name) {
    profileLink.textContent = profile.name.split(" ")[0];
  }

  // Show only the parts of a page meant for this visitor (diner or restaurant)
  applyRole(loadJSON(STORAGE_KEYS.role, null));

  // Footer links: read the disclosure again, or switch between diner and restaurant
  document.querySelectorAll("[data-show-disclosure]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); openGate("disclosure", { review: true }); });
  });
  document.querySelectorAll("[data-change-role]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); openGate("role", { review: true }); });
  });

  // First visit: disclosure first, then diner or restaurant, then the full site.
  // Both answers are remembered in this browser, so returning visitors skip this.
  if (loadJSON(STORAGE_KEYS.disclosure, false) !== true) {
    openGate("disclosure");
  } else if (!loadJSON(STORAGE_KEYS.role, null)) {
    openGate("role");
  }
});

/* =========================================================
   Welcome steps (the "gate")
   ---------------------------------------------------------
   Step 1: the cross-contamination disclosure. The visitor has
           to tick the box and press Continue.
   Step 2: are you a diner or a restaurant?
   After step 2 a first-time visitor is sent to trust.html
   ("Why trust TrustBites / How it works").
   ========================================================= */

var DISCLOSURE_HTML =
  '<p class="eyebrow">Before you continue</p>' +
  '<h2 id="gate-title">Cross-contamination disclosure</h2>' +
  "<p>TrustBites shares allergy information provided by restaurants and by diner reviews. It is a guide, not a guarantee.</p>" +
  "<ul>" +
    "<li>Restaurants that list an allergen as accommodated still prepare food in shared kitchens. Cross-contact through shared fryers, surfaces, tools and air can happen.</li>" +
    "<li>A TrustBites Certified badge means the restaurant's training and procedures were checked. It does not mean any meal is allergen-free.</li>" +
    "<li>Menus and ingredients change. Always tell your server about your allergy and confirm before you order.</li>" +
    "<li>You choose where and what to eat at your own risk. TrustBites is not medical advice.</li>" +
  "</ul>";

function applyRole(role) {
  document.documentElement.setAttribute("data-role", role || "none");
  document.querySelectorAll("[data-role-only]").forEach(function (el) {
    el.classList.toggle("hidden", !!role && el.getAttribute("data-role-only") !== role);
  });
  // Before a choice is made, show the diner version
  if (!role) {
    document.querySelectorAll('[data-role-only="restaurant"]').forEach(function (el) { el.classList.add("hidden"); });
  }
}

function closeGate() {
  var el = document.getElementById("gate");
  if (el) el.remove();
  document.body.classList.remove("gate-open");
}

// step: "disclosure" or "role". options.review = opened from a footer link.
function openGate(step, options) {
  options = options || {};
  closeGate();
  document.body.classList.add("gate-open");

  var overlay = document.createElement("div");
  overlay.id = "gate";
  overlay.className = "gate";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "gate-title");

  var panel = document.createElement("div");
  panel.className = "gate-panel";
  overlay.appendChild(panel);

  if (step === "disclosure") {
    var already = loadJSON(STORAGE_KEYS.disclosure, false) === true;
    panel.innerHTML =
      '<div class="gate-brand">TrustBites</div>' +
      DISCLOSURE_HTML +
      '<label class="gate-check"><input type="checkbox" id="gate-agree"' + (already ? " checked" : "") + "> " +
        "I have read and understand this disclosure.</label>" +
      '<div class="gate-actions"><button class="btn" id="gate-continue"' + (already ? "" : " disabled") + ">Continue</button></div>" +
      '<p class="gate-step small muted">Step 1 of 2</p>';
    var agree = panel.querySelector("#gate-agree");
    var cont = panel.querySelector("#gate-continue");
    agree.addEventListener("change", function () { cont.disabled = !agree.checked; });
    cont.addEventListener("click", function () {
      saveJSON(STORAGE_KEYS.disclosure, true);
      if (options.review && loadJSON(STORAGE_KEYS.role, null)) closeGate();
      else openGate("role");
    });
  } else {
    panel.innerHTML =
      '<div class="gate-brand">TrustBites</div>' +
      '<h2 id="gate-title">How will you use TrustBites?</h2>' +
      '<p class="muted">This sets up the site for you. You can switch any time from the bottom of every page.</p>' +
      '<div class="gate-roles">' +
        '<button class="role-option" data-role="diner">' +
          "<strong>I'm a diner</strong>" +
          "<span>Save my allergies and find restaurants and dishes that fit them.</span>" +
        "</button>" +
        '<button class="role-option" data-role="restaurant">' +
          "<strong>I'm a restaurant</strong>" +
          "<span>Create a profile, upload my menu and show diners how we handle allergies.</span>" +
        "</button>" +
      "</div>" +
      (options.review ? "" : '<p class="gate-step small muted">Step 2 of 2</p>');
    panel.querySelectorAll(".role-option").forEach(function (b) {
      b.addEventListener("click", function () {
        var role = b.getAttribute("data-role");
        saveJSON(STORAGE_KEYS.role, role);
        applyRole(role);
        closeGate();
        // First time through: show the "Why trust TrustBites / How it works" page next
        if (!options.review && !/trust\.html$/.test(location.pathname)) {
          location.href = "trust.html";
        }
      });
    });
  }

  document.body.appendChild(overlay);
  var first = panel.querySelector("input, button");
  if (first) first.focus();
}
