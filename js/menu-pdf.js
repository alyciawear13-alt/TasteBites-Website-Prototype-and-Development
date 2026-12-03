/* =========================================================
   Menu PDF reader (used on list-restaurant.html)
   ---------------------------------------------------------
   A restaurant uploads its menu as a PDF. Everything happens
   in the visitor's browser (there is no server yet):

   1. pdf.js (a free library from Mozilla) pulls the text and
      its position out of each page.
   2. We rebuild the lines of the menu, then look for lines
      that end in a price. Those become dishes. The lines just
      under a dish become its description.
   3. We guess the allergens in each dish from keywords
      ("cheese" = milk, "shrimp" = shellfish, and so on).

   Limits: it only reads PDFs that have real text in them. A
   scanned photo of a menu has no text, so it can't be read
   yet (that needs OCR). The allergen guesses are a starting
   point only: the restaurant must check every dish.
   ========================================================= */

var PDFJS_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
var PDFJS_WORKER_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// Load pdf.js only when someone actually uploads a menu.
function loadPdfJs() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  return new Promise(function (resolve, reject) {
    var s = document.createElement("script");
    s.src = PDFJS_URL;
    s.onload = function () {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      resolve(window.pdfjsLib);
    };
    s.onerror = function () { reject(new Error("Could not load the PDF reader. Check your internet connection.")); };
    document.head.appendChild(s);
  });
}

// ---------- Step 1: PDF file -> lines of text ----------
function pdfToLines(file) {
  return loadPdfJs().then(function (pdfjsLib) {
    return file.arrayBuffer().then(function (buf) {
      return pdfjsLib.getDocument({ data: buf }).promise;
    });
  }).then(function (pdf) {
    var pages = [];
    for (var i = 1; i <= pdf.numPages; i++) pages.push(pdf.getPage(i));
    return Promise.all(pages).then(function (list) {
      return Promise.all(list.map(function (page) { return page.getTextContent(); }));
    }).then(function (contents) {
      var lines = [];
      contents.forEach(function (content) {
        lines = lines.concat(itemsToLines(content.items));
      });
      return { lines: lines, pages: pdf.numPages };
    });
  });
}

// Group text pieces that sit at the same height into one line, left to right.
function itemsToLines(items) {
  var rows = [];
  items.forEach(function (it) {
    if (!it.str || !it.str.trim()) return;
    var x = it.transform[4];
    var y = it.transform[5];
    var size = Math.abs(it.transform[3]) || it.height || 10;
    var row = rows.find(function (r) { return Math.abs(r.y - y) < Math.max(3, size * 0.4); });
    if (!row) {
      row = { y: y, size: size, parts: [] };
      rows.push(row);
    }
    row.size = Math.max(row.size, size);
    row.parts.push({ x: x, end: x + (it.width || 0), str: it.str });
  });
  rows.sort(function (a, b) { return b.y - a.y; }); // top of the page first
  return rows.map(function (r) {
    r.parts.sort(function (a, b) { return a.x - b.x; });
    var text = "";
    var lastEnd = null;
    r.parts.forEach(function (p) {
      if (lastEnd !== null && p.x - lastEnd > 1 && !/\s$/.test(text)) text += " ";
      text += p.str;
      lastEnd = p.end;
    });
    return { text: text.replace(/\s+/g, " ").trim(), size: r.size };
  }).filter(function (l) { return l.text; });
}

// ---------- Step 2: lines -> dishes ----------
var SECTION_WORDS = /^(appetizers?|starters?|small plates|shareables|salads?|soups?|soups? (&|and) salads?|sandwiches|burgers|mains?|main courses?|entr[eé]es?|plates|pasta|pizzas?|sides?|desserts?|sweets|drinks|beverages|breakfast|brunch|lunch|dinner|kids|kids menu|specials|bowls|tacos|wraps|coffee|tea|cocktails|wine|beer)$/i;
// A price at the end of the line, like "12", "12.50", "$12", "$ 12.50", "Burger .......... 14"
var PRICE_AT_END = /^(.*?[A-Za-z].*?)[\s.·…_\-–—|]*\$?\s?(?<![\d.,])(\d{1,3}(?:[.,]\d{2})?)\s*$/;
var PRICE_ONLY = /^\$?\s?(\d{1,3}(?:[.,]\d{2})?)$/;

function looksLikeSection(text) {
  if (SECTION_WORDS.test(text.replace(/[:\-–—]+$/, "").trim())) return true;
  var words = text.split(" ");
  return words.length <= 4 && text === text.toUpperCase() && /[A-Z]/.test(text) && !/\d/.test(text);
}

function linesToDishes(lines) {
  var dishes = [];
  var current = null;
  var lastPlain = null; // last line without a price, in case the price is on the next line

  lines.forEach(function (line) {
    var text = line.text;
    var priceOnly = text.match(PRICE_ONLY);
    if (priceOnly) {
      if (lastPlain) {
        // The dish name was on the line above. Take it back out of the previous description.
        if (lastPlain.owner) {
          lastPlain.owner.descLines = lastPlain.owner.descLines.filter(function (d) { return d !== lastPlain.text; });
        }
        current = { name: lastPlain.text, price: priceOnly[1].replace(",", "."), descLines: [] };
        dishes.push(current);
        lastPlain = null;
      }
      return;
    }

    var m = text.match(PRICE_AT_END);
    if (m && m[1].replace(/[^A-Za-z]/g, "").length >= 3) {
      current = { name: m[1].trim(), price: m[2].replace(",", "."), descLines: [] };
      dishes.push(current);
      lastPlain = null;
      return;
    }

    if (looksLikeSection(text)) {
      current = null;
      lastPlain = null;
      return;
    }

    // A plain line: most likely the description of the dish above it.
    var owner = null;
    if (current && current.descLines.length < 3) {
      current.descLines.push(text);
      owner = current;
    }
    lastPlain = { text: text, owner: owner };
  });

  return dishes.map(function (d) {
    var name = d.name.replace(/[\s.·…_\-–—|]+$/, "");
    var description = d.descLines.join(" ");
    var guess = guessAllergens(name + " " + description);
    return {
      name: name, price: d.price, description: description,
      contains: guess, canRemove: canBeMadeWithout(name + " " + description, guess)
    };
  });
}

// ---------- Step 3: guess allergens from the words used ----------
var ALLERGEN_KEYWORDS = {
  milk: ["milk", "cheese", "cheddar", "mozzarella", "parmesan", "parmigiano", "feta", "ricotta", "brie", "burrata", "goat cheese",
         "butter", "buttermilk", "cream", "creamy", "yogurt", "alfredo", "queso", "crema", "ranch", "latte", "gelato", "ice cream", "mascarpone", "pesto"],
  egg: ["egg", "eggs", "mayo", "mayonnaise", "aioli", "omelet", "omelette", "frittata", "benedict", "hollandaise", "meringue", "custard", "caesar", "brioche"],
  fish: ["fish", "salmon", "tuna", "cod", "halibut", "anchovy", "anchovies", "tilapia", "mahi", "trout", "snapper", "sea bass", "caesar", "worcestershire", "fish sauce"],
  shellfish: ["shrimp", "prawn", "prawns", "crab", "lobster", "scallop", "scallops", "clam", "clams", "mussel", "mussels", "oyster", "oysters", "crawfish", "calamari"],
  treenut: ["almond", "almonds", "walnut", "walnuts", "pecan", "pecans", "cashew", "cashews", "pistachio", "pistachios", "hazelnut", "hazelnuts",
            "macadamia", "pine nut", "pine nuts", "pesto", "praline", "nutella"],
  peanut: ["peanut", "peanuts", "satay"],
  wheat: ["bread", "bun", "buns", "flour", "pasta", "spaghetti", "linguine", "fettuccine", "penne", "ravioli", "lasagna", "gnocchi", "noodle", "noodles",
          "tortilla", "breaded", "battered", "crouton", "croutons", "pizza", "sandwich", "toast", "pancake", "pancakes", "waffle", "waffles", "wrap",
          "burger", "biscuit", "croissant", "cake", "cookie", "brioche", "pita", "naan", "panko", "tempura", "soy sauce", "teriyaki", "beer", "crust", "dumpling", "dumplings"],
  soy: ["soy", "tofu", "edamame", "miso", "teriyaki", "tempeh"],
  sesame: ["sesame", "tahini", "hummus"]
};
var GLUTEN_ONLY_KEYWORDS = ["barley", "rye", "malt"];

function hasWord(text, word) {
  return new RegExp("\\b" + word.replace(/ /g, "\\s+") + "\\b", "i").test(text);
}

function guessAllergens(text) {
  var t = text.toLowerCase();
  var found = Object.keys(ALLERGEN_KEYWORDS).filter(function (id) {
    return ALLERGEN_KEYWORDS[id].some(function (w) { return hasWord(t, w); });
  });
  if (found.indexOf("wheat") !== -1 || GLUTEN_ONLY_KEYWORDS.some(function (w) { return hasWord(t, w); })) found.push("gluten");

  // Labels on the menu override the guesses.
  // "Gluten-free bun available" means it can be made without gluten, so that is handled
  // in canBeMadeWithout() below instead of removing the guess.
  function drop(ids) { found = found.filter(function (id) { return ids.indexOf(id) === -1; }); }
  var gfOption = /gluten[\s-]?free[^.]*\b(available|option|on request|upon request|substitute)/i.test(text);
  if (!gfOption && /gluten[\s-]?free|\(gf\)|\bgf\b/i.test(text)) drop(["wheat", "gluten"]);
  if (/dairy[\s-]?free|\(df\)/i.test(text)) drop(["milk"]);
  if (/\bvegan\b/i.test(text)) drop(["milk", "egg", "fish", "shellfish"]);
  if (/corn tortilla/i.test(text) && !/flour/i.test(text)) drop(["wheat", "gluten"]);

  // Keep the same order as ALLERGENS in data.js
  return ALLERGENS.map(function (a) { return a.id; }).filter(function (id) { return found.indexOf(id) !== -1; });
}

// "Gluten-free bun available" -> the dish can be made without wheat and gluten
function canBeMadeWithout(text, contains) {
  var out = [];
  if (/gluten[\s-]?free[^.]*\b(available|option|on request|upon request|substitute)/i.test(text)) out.push("wheat", "gluten");
  if (/dairy[\s-]?free[^.]*\b(available|option|on request|upon request|substitute)/i.test(text)) out.push("milk");
  return out.filter(function (id) { return contains.indexOf(id) !== -1; });
}

// Main entry point: PDF file -> { dishes: [...], pages: n, lineCount: n }
function readMenuPdf(file) {
  return pdfToLines(file).then(function (res) {
    return { dishes: linesToDishes(res.lines), pages: res.pages, lineCount: res.lines.length };
  });
}
