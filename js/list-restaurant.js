/* =========================================================
   List Your Restaurant page (list-restaurant.html)
   Builds the form, then saves the restaurant in this browser.
   ========================================================= */

document.addEventListener("DOMContentLoaded", function () {

  // ---------- Build the form pieces from data.js ----------
  document.getElementById("f-cuisine").innerHTML = CUISINES.map(function (c) {
    return "<option>" + c + "</option>";
  }).join("");

  document.getElementById("f-meals").innerHTML = MEALS.map(function (m) {
    return '<label><input type="checkbox" name="meal" value="' + m + '"> ' + m + "</label>";
  }).join("");

  document.getElementById("f-facility").innerHTML = ALLERGENS.map(function (a) {
    return '<label><input type="checkbox" name="facility" value="' + a.id + '"> ' + a.label + "</label>";
  }).join("");

  document.getElementById("f-accommodates").innerHTML = ALLERGENS.map(function (a) {
    return "<tr><td>" + a.label + "</td><td>" +
      '<select name="acc-' + a.id + '" style="width:auto">' +
        '<option value="yes">Can accommodate</option>' +
        '<option value="ask" selected>Ask staff</option>' +
        '<option value="no">Cannot accommodate</option>' +
      "</select></td></tr>";
  }).join("");

  // ---------- Menu: one block per dish ----------
  // `dish` is optional: { name, price, description, contains: [...] } to fill it in.
  var dishCount = 0;
  function addDish(dish) {
    dish = dish || {};
    dishCount++;
    var contains = dish.contains || [];
    var canRemove = dish.canRemove || [];
    var div = document.createElement("div");
    div.className = "menu-item dish";
    div.innerHTML =
      (dish.fromPdf ? '<p class="small auto-note" style="margin:0 0 10px">Read from your PDF. Check the name, price and allergens.</p>' : "") +
      '<div class="grid-2">' +
        '<div class="field"><label>Dish name</label><input type="text" class="d-name"></div>' +
        '<div class="field"><label>Price ($)</label><input type="text" class="d-price" inputmode="decimal"></div>' +
      "</div>" +
      '<div class="field" style="margin-top:10px"><label>Description</label><input type="text" class="d-desc"></div>' +
      '<div class="field" style="margin-top:10px"><label>Contains</label><div class="check-grid">' +
        ALLERGENS.map(function (a) {
          var on = contains.indexOf(a.id) !== -1 ? " checked" : "";
          return '<label><input type="checkbox" class="d-contains" value="' + a.id + '"' + on + "> " + a.label + "</label>";
        }).join("") +
      "</div></div>" +
      '<div class="field" style="margin-top:10px"><label>Can be made without</label><div class="check-grid">' +
        ALLERGENS.map(function (a) {
          var on = canRemove.indexOf(a.id) !== -1 ? " checked" : "";
          return '<label><input type="checkbox" class="d-remove" value="' + a.id + '"' + on + "> " + a.label + "</label>";
        }).join("") +
      "</div></div>" +
      '<button type="button" class="btn secondary remove-dish" style="margin-top:10px">Remove this dish</button>';
    // Set values with .value (not inside the HTML) so text from a PDF can't break the page
    div.querySelector(".d-name").value = dish.name || "";
    div.querySelector(".d-price").value = dish.price || "";
    div.querySelector(".d-desc").value = dish.description || "";
    div.querySelector(".remove-dish").addEventListener("click", function () { div.remove(); });
    document.getElementById("f-menu").appendChild(div);
  }
  document.getElementById("add-dish").addEventListener("click", function () { addDish(); });

  // ---------- Menu PDF upload ----------
  var statusEl = document.getElementById("menu-status");
  function showStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = "parse-status small " + (kind || "");
  }

  function handlePdf(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      showStatus("That file isn't a PDF. Please choose a .pdf file.", "warn");
      return;
    }
    showStatus("Reading " + file.name + "...", "");
    readMenuPdf(file).then(function (result) {
      if (result.lineCount === 0) {
        showStatus("We couldn't find any text in this PDF. It may be a scanned photo of a menu, which we can't read yet. Please add your dishes by hand below.", "warn");
        return;
      }
      if (result.dishes.length === 0) {
        showStatus("We read the PDF but couldn't find dishes with prices. Please add your dishes by hand below.", "warn");
        return;
      }
      // Remove empty dish blocks, keep any the restaurant already typed
      document.querySelectorAll("#f-menu .dish").forEach(function (d) {
        if (!d.querySelector(".d-name").value.trim()) d.remove();
      });
      result.dishes.forEach(function (dish) {
        dish.fromPdf = true;
        addDish(dish);
      });
      showStatus("Found " + result.dishes.length + " dishes on " + result.pages + (result.pages === 1 ? " page" : " pages") +
        ". Allergens are suggestions based on the words in each dish, so please check every one before publishing.", "ok");
    }).catch(function (err) {
      showStatus("Sorry, we couldn't read that PDF. " + (err && err.message ? err.message : ""), "warn");
    });
  }

  document.getElementById("menu-pdf").addEventListener("change", function (e) {
    handlePdf(e.target.files[0]);
  });
  // Drag and drop a PDF onto the box
  var drop = document.getElementById("menu-drop");
  ["dragenter", "dragover"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("dragging"); });
  });
  ["dragleave", "drop"].forEach(function (ev) {
    drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("dragging"); });
  });
  drop.addEventListener("drop", function (e) {
    handlePdf(e.dataTransfer.files[0]);
  });

  addDish(); // start with one empty dish

  // ---------- Save ----------
  function checked(selector, root) {
    return Array.prototype.map.call((root || document).querySelectorAll(selector + ":checked"), function (el) { return el.value; });
  }
  function val(id) { return document.getElementById(id).value.trim(); }

  document.getElementById("restaurant-form").addEventListener("submit", function (e) {
    e.preventDefault();

    var name = val("f-name");
    var accommodates = {};
    ALLERGENS.forEach(function (a) {
      accommodates[a.id] = document.querySelector('select[name="acc-' + a.id + '"]').value;
    });

    var menu = Array.prototype.map.call(document.querySelectorAll(".dish"), function (d) {
      return {
        name: d.querySelector(".d-name").value.trim(),
        price: d.querySelector(".d-price").value.trim(),
        description: d.querySelector(".d-desc").value.trim(),
        contains: checked(".d-contains", d),
        canRemove: checked(".d-remove", d)
      };
    }).filter(function (item) { return item.name; });

    var restaurant = {
      // id like "joes-diner-1730000000000" so it never clashes with another one
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") + "-" + Date.now(),
      name: name,
      cuisine: val("f-cuisine"),
      meals: checked('input[name="meal"]'),
      price: Number(val("f-price")),
      address: val("f-address"),
      phone: val("f-phone"),
      hours: val("f-hours"),
      // No real address lookup yet, so place the pin near downtown SLO.
      lat: MAP_CENTER.lat + (Math.random() - 0.5) * 0.008,
      lng: MAP_CENTER.lng + (Math.random() - 0.5) * 0.008,
      certified: false,
      lastUpdated: new Date().toISOString().slice(0, 10),
      bio: val("f-bio"),
      practices: val("f-practices").split("\n").map(function (s) { return s.trim(); }).filter(Boolean),
      allergensInFacility: checked('input[name="facility"]'),
      accommodates: accommodates,
      menu: menu,
      reviews: []
    };

    addRestaurant(restaurant);
    document.getElementById("restaurant-form").classList.add("hidden");
    document.getElementById("done-link").href = "restaurant.html?id=" + encodeURIComponent(restaurant.id);
    document.getElementById("done").classList.remove("hidden");
    window.scrollTo(0, 0);
  });
});
