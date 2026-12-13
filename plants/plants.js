// The Garden Beside the Trail: plant cards and the plant viewer.
// Data comes from data/plants.json (built by scripts/generate_plants_json.py).
// Image paths in the data are relative to the site root, so they get "../".

const ROOT = "../";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
                "August", "September", "October", "November", "December"];

// Order and labels for the "Browse" buttons. Types not listed here go last.
const TYPES = [
    ["cactus", "Cacti"],
    ["tree", "Trees"],
    ["shrub", "Shrubs"],
    ["succulent", "Succulents"],
    ["wildflower", "Wildflowers"],
    ["other", "Other"],
];

let plants = [];
let plantsById = {};

fetch(ROOT + "data/plants.json")
    .then(response => response.json())
    .then(data => {
        plants = data;
        plantsById = Object.fromEntries(plants.map(plant => [plant.id, plant]));
        renderThisMonth();
        renderBrowse();
        openFromHash();
    });


// ---------- Small helpers ----------

function escapeHtml(text) {
    return String(text ?? "").replace(/[&<>"']/g, ch => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));
}

function mainPhoto(plant) {
    return plant.photos[0];   // the generate script puts the main photo first
}

// [4, 5, 6] -> "April–June", [11, 12, 1, 2] -> "November–February",
// all twelve -> "Year-round", anything with gaps -> "March, May, July"
function monthRange(months) {
    const set = [...new Set(months || [])].filter(m => m >= 1 && m <= 12).sort((a, b) => a - b);
    if (set.length === 0) return "";
    if (set.length === 12) return "Year-round";
    if (set.length === 1) return MONTHS[set[0] - 1];

    // Find the one month whose previous month isn't in the list: the start of the run
    const starts = set.filter(m => !set.includes(m === 1 ? 12 : m - 1));
    if (starts.length === 1) {
        const start = starts[0];
        const end = (start + set.length - 2) % 12 + 1;
        return `${MONTHS[start - 1]}–${MONTHS[end - 1]}`;
    }
    return set.map(m => MONTHS[m - 1]).join(", ");
}

// "2026-12-10" -> "December 10, 2026"
function formatDate(isoDate) {
    if (!isoDate) return "";
    const [year, month, day] = isoDate.split("-").map(Number);
    return `${MONTHS[month - 1]} ${day}, ${year}`;
}

// "crested" -> "Crested", "nurse-tree" -> "Nurse tree". "plain" says nothing, so it's skipped.
function viewLabel(view) {
    if (!view || view === "plain") return "";
    const text = view.replace(/-/g, " ");
    return text.charAt(0).toUpperCase() + text.slice(1);
}


// ---------- Plant cards ----------

// badge: optional label over the photo, e.g. "In bloom"
function createPlantCard(plant, { badge = "" } = {}) {
    const card = document.createElement("a");
    card.className = "plant-card";
    card.href = `#${plant.id}`;

    const photo = mainPhoto(plant);
    const badgeHtml = badge ? `<span class="plant-badge">${escapeHtml(badge)}</span>` : "";

    card.innerHTML = `
        <div class="plant-card-photo">
            <img src="${ROOT + photo.thumb}" alt="${escapeHtml(plant.common_name)}"
                 width="400" height="500" loading="lazy">
            ${badgeHtml}
        </div>
        <h3>${escapeHtml(plant.common_name)}</h3>
        <p class="scientific">${escapeHtml(plant.scientific_name)}</p>
    `;

    card.addEventListener("click", event => {
        event.preventDefault();
        openPlant(plant.id);
    });

    return card;
}

function createGrid(list, badgeFor = () => "") {
    const grid = document.createElement("div");
    grid.className = "thumbnail-grid plant-grid";
    list.forEach(plant => grid.appendChild(createPlantCard(plant, { badge: badgeFor(plant) })));
    return grid;
}


// ---------- This month in the desert ----------

function renderThisMonth() {
    const month = new Date().getMonth() + 1;

    const inSeason = plants.filter(plant =>
        (plant.bloom_months || []).includes(month) || (plant.fruit_months || []).includes(month)
    );
    if (inSeason.length === 0) return;

    // Blooming plants first: they're the bigger news
    const blooming = plant => (plant.bloom_months || []).includes(month);
    inSeason.sort((a, b) => blooming(b) - blooming(a));

    const section = document.getElementById("this-month");
    section.querySelector(".section-intro").textContent =
        `What's flowering or in fruit in ${MONTHS[month - 1]}.`;

    const badgeFor = plant => {
        const fruiting = (plant.fruit_months || []).includes(month);
        if (blooming(plant) && fruiting) return "In bloom & fruit";
        return blooming(plant) ? "In bloom" : "In fruit";
    };

    section.appendChild(createGrid(inSeason, badgeFor));
    section.hidden = false;
}


// ---------- Browse by type ----------

function renderBrowse() {
    const section = document.getElementById("browse");

    const known = TYPES.map(([type]) => type);
    const typesPresent = [...new Set(plants.map(plant => plant.type || "other"))]
        .sort((a, b) => (known.indexOf(a) + 1 || 99) - (known.indexOf(b) + 1 || 99));

    const label = type => (TYPES.find(([t]) => t === type) || [type, type])[1];
    const choices = [["all", "All"], ...typesPresent.map(type => [type, label(type)])];

    const buttonRow = document.createElement("nav");
    buttonRow.className = "country-buttons";
    buttonRow.setAttribute("aria-label", "Choose a type of plant");

    const results = document.createElement("div");
    const buttons = {};

    choices.forEach(([type, text]) => {
        const count = type === "all"
            ? plants.length
            : plants.filter(plant => (plant.type || "other") === type).length;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "country-button";
        button.innerHTML = `${escapeHtml(text)} <span class="count">${count}</span>`;
        button.addEventListener("click", () => show(type));
        buttons[type] = button;
        buttonRow.appendChild(button);
    });

    section.appendChild(buttonRow);
    section.appendChild(results);

    function show(type) {
        Object.entries(buttons).forEach(([t, button]) => {
            button.classList.toggle("active", t === type);
            button.setAttribute("aria-pressed", t === type);
        });

        const list = type === "all"
            ? plants
            : plants.filter(plant => (plant.type || "other") === type);

        results.innerHTML = "";
        results.appendChild(createGrid(list));
    }

    show("all");
}


// ---------- Plant viewer ----------

const modal = document.getElementById("image-modal");
const modalImg = document.getElementById("image-modal-img");
const modalImageWrap = document.querySelector(".image-modal-image-wrap");
const modalText = document.querySelector(".image-modal-text");
const modalContent = document.querySelector(".image-modal-content");
const closeButton = document.getElementById("image-modal-close");
const prevButton = document.getElementById("image-modal-prev");
const nextButton = document.getElementById("image-modal-next");
const counter = document.getElementById("image-modal-counter");
const photoStrip = document.getElementById("plant-photo-strip");

let currentPlant = null;
let photoIndex = 0;
let focusBeforeOpen = null;
let openedWithHistoryEntry = false;   // true: closing steps Back; false: closing just clears the #link

function isViewerOpen() {
    return !modal.classList.contains("hidden");
}

// addHistory: false when the browser itself moved to this #link (Back/Forward)
function openPlant(id, { addHistory = true } = {}) {
    const plant = plantsById[id];
    if (!plant) return;

    currentPlant = plant;
    fillPlantText(plant);
    showPhoto(0);

    if (addHistory && location.hash !== `#${id}`) {
        // Gives the plant its own link, and lets the phone's Back button close it
        history.pushState({ plant: id }, "", `#${id}`);
        openedWithHistoryEntry = true;
    }

    if (isViewerOpen()) return;

    focusBeforeOpen = document.activeElement;
    modal.classList.remove("hidden");
    document.documentElement.classList.add("modal-open");
    closeButton.focus({ preventScroll: true });
}

function fillPlantText(plant) {
    document.getElementById("image-modal-title").textContent = plant.common_name;

    const scientific = document.getElementById("plant-scientific");
    scientific.innerHTML = plant.scientific_name
        ? `<i>${escapeHtml(plant.scientific_name)}</i>` +
          (plant.formerly ? ` <span class="formerly">(formerly <i>${escapeHtml(plant.formerly)}</i>)</span>` : "")
        : "";

    document.getElementById("image-modal-description").textContent =
        plant.description || plant.short_description || "";

    // Facts: only the ones that are filled in
    const facts = [
        ["Also called", (plant.other_names || []).join(", ")],
        ["Blooms", monthRange(plant.bloom_months)],
        ["Fruit", monthRange(plant.fruit_months)],
        ["Family", plant.family],
        ["Origin", plant.native === false ? "Not native to the Sonoran Desert" : ""],
        ["Notes", plant.notes],
    ].filter(([, value]) => value);

    document.getElementById("plant-facts").innerHTML = facts
        .map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`)
        .join("");

    document.getElementById("plant-links").innerHTML = plant.inaturalist_url
        ? `<a href="${escapeHtml(plant.inaturalist_url)}" target="_blank" rel="noopener">See it on iNaturalist &rarr;</a>`
        : "";

    // Small thumbnails to jump between this plant's photos
    photoStrip.innerHTML = "";
    if (plant.photos.length > 1) {
        plant.photos.forEach((photo, i) => {
            const button = document.createElement("button");
            button.type = "button";
            button.setAttribute("aria-label", `Photo ${i + 1}`);
            button.innerHTML = `<img src="${ROOT + photo.thumb}" alt="" loading="lazy">`;
            button.addEventListener("click", () => showPhoto(i));
            photoStrip.appendChild(button);
        });
    }

    modalText.scrollTop = 0;
    modalContent.scrollTop = 0;
}

function showPhoto(index) {
    const photos = currentPlant.photos;
    if (index < 0 || index >= photos.length) return;
    photoIndex = index;
    const photo = photos[index];

    modalImg.src = ROOT + photo.large;
    modalImg.alt = photo.caption || `${currentPlant.common_name} ${viewLabel(photo.view)}`.trim();

    const many = photos.length > 1;
    counter.textContent = many ? `Photo ${index + 1} of ${photos.length}` : "";
    prevButton.hidden = !many;
    nextButton.hidden = !many;
    prevButton.disabled = index === 0;
    nextButton.disabled = index === photos.length - 1;

    // Under the photo: its caption, or the view from the filename ("Crested").
    // Plain photos show nothing unless they have a caption.
    document.getElementById("plant-photo-caption").textContent =
        photo.caption || viewLabel(photo.view);

    // In the text panel: "Cave Creek Regional Park · December 10, 2026"
    const info = [
        photo.location,
        formatDate(photo.date_photographed),
    ].filter(Boolean);
    document.getElementById("plant-photo-info").textContent = info.join(" · ");

    [...photoStrip.children].forEach((button, i) =>
        button.classList.toggle("active", i === index)
    );

    // Load the neighbours now so the next swipe is instant
    [index - 1, index + 1].forEach(i => {
        if (photos[i]) new Image().src = ROOT + photos[i].large;
    });
}

function hideViewer() {
    if (!isViewerOpen()) return;
    modal.classList.add("hidden");
    document.documentElement.classList.remove("modal-open");
    if (focusBeforeOpen) focusBeforeOpen.focus({ preventScroll: true });
}

// Closed with X / Esc / backdrop
function closePlant() {
    if (!isViewerOpen()) return;

    if (openedWithHistoryEntry) {
        openedWithHistoryEntry = false;
        history.back();   // removes the #plant entry; popstate then hides the viewer
    } else {
        // Opened from a shared link: just drop the #plant from the address
        history.replaceState(null, "", location.pathname + location.search);
        hideViewer();
    }
}

function openFromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    if (plantsById[id]) {
        openPlant(id, { addHistory: false });
    } else {
        openedWithHistoryEntry = false;
        hideViewer();
    }
}

window.addEventListener("popstate", openFromHash);

closeButton.addEventListener("click", event => {
    event.stopPropagation();
    closePlant();
});

prevButton.addEventListener("click", event => {
    event.stopPropagation();
    showPhoto(photoIndex - 1);
});

nextButton.addEventListener("click", event => {
    event.stopPropagation();
    showPhoto(photoIndex + 1);
});

modal.addEventListener("click", event => {
    if (event.target === modal) closePlant();
});

document.addEventListener("keydown", event => {
    if (!isViewerOpen()) return;

    if (event.key === "Escape") closePlant();
    else if (event.key === "ArrowLeft") showPhoto(photoIndex - 1);
    else if (event.key === "ArrowRight") showPhoto(photoIndex + 1);
});

// Swipe left/right on the photo (phones and tablets)
let touchStartX = null;
let touchStartY = null;

modalImageWrap.addEventListener("touchstart", event => {
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
}, { passive: true });

modalImageWrap.addEventListener("touchend", event => {
    if (touchStartX === null) return;

    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;
    touchStartX = null;

    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) showPhoto(photoIndex + 1);
        else showPhoto(photoIndex - 1);
    }
});
