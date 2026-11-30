fetch("data/covers.json")
    .then(response => response.json())
    .then(covers => {
        renderFeatured(covers);
        renderPopCulture(covers);
        renderBrowseCollection(covers);
    });


// "Sedona, Arizona, United States" / "Kyoto, Kyoto Prefecture, Japan".
// The region is skipped when it just repeats the city (Taipei / Taipei City).
function locationLabel(cover) {
    const parts = [cover.city];
    if (cover.region && !regionMatchesCity(cover.region, cover.city)) {
        parts.push(cover.region);
    }
    parts.push(cover.country);
    return parts.filter(Boolean).join(", ");
}

function regionMatchesCity(region, city) {
    const base = region.replace(/\s+(City|County|Prefecture)$/i, "");
    return base.toLowerCase() === (city || "").toLowerCase();
}

function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

// showLocation: false in Browse, where the region/city headings already say where it is.
// list: the covers the viewer's arrows step through when this card is opened.
function createCoverCard(cover, { showLocation = true, list = [cover] } = {}) {
    const card = document.createElement("div");

    const location = showLocation ? `<p>${locationLabel(cover)}</p>` : "";

    card.innerHTML = `
        <img
            src="${cover.thumb}"
            alt="${cover.short_description || cover.title}"
            class="gallery-thumbnail"
            loading="lazy"
        >
        <h3>${cover.short_description || cover.title}</h3>
        ${location}
    `;

    card.addEventListener("click", () => {
        openImageModal(list, list.indexOf(cover));
    });

    return card;
}

function renderTaggedSection(covers, sectionId, tag) {
    const section = document.getElementById(sectionId);

    const grid = document.createElement("div");
    grid.className = "thumbnail-grid";

    const tagged = covers.filter(cover => cover.tags.includes(tag));
    tagged.forEach(cover => grid.appendChild(createCoverCard(cover, { list: tagged })));

    section.appendChild(grid);
}

function renderFeatured(covers) {
    renderTaggedSection(covers, "featured", "featured");
}

function renderPopCulture(covers) {
    renderTaggedSection(covers, "pop-culture", "pop culture");
}

function renderBrowseCollection(covers) {

    const browseSection = document.getElementById("browse");

    // country -> region -> city -> [covers]
    const grouped = {};

    covers.forEach(cover => {
        const country = cover.country || "Other";
        const region = cover.region || "Other";
        const city = cover.city || "Other";

        grouped[country] ??= {};
        grouped[country][region] ??= {};
        grouped[country][region][city] ??= [];
        grouped[country][region][city].push(cover);
    });

    const countries = Object.keys(grouped).sort();
    const countByCountry = country =>
        covers.filter(cover => (cover.country || "Other") === country).length;

    // Row of country buttons
    const buttonRow = document.createElement("nav");
    buttonRow.className = "country-buttons";
    buttonRow.setAttribute("aria-label", "Choose a country");

    const results = document.createElement("div");
    results.className = "browse-results";

    const buttons = {};

    countries.forEach(country => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "country-button";
        button.innerHTML = `${country} <span class="count">${countByCountry(country)}</span>`;
        button.addEventListener("click", () => {
            history.replaceState(null, "", `#${slugify(country)}`);
            showCountry(country);
        });
        buttons[country] = button;
        buttonRow.appendChild(button);
    });

    browseSection.appendChild(buttonRow);
    browseSection.appendChild(results);

    function showCountry(country) {
        countries.forEach(c => {
            const isActive = c === country;
            buttons[c].classList.toggle("active", isActive);
            buttons[c].setAttribute("aria-pressed", isActive);
        });

        results.innerHTML = "";

        const regions = grouped[country];

        // Every cover in this country, in the order shown, so the viewer's
        // arrows carry on from one city to the next.
        const countryList = Object.keys(regions).sort().flatMap(region =>
            Object.keys(regions[region]).sort().flatMap(city => regions[region][city])
        );

        Object.keys(regions).sort().forEach(region => {

            const regionHeading = document.createElement("h3");
            regionHeading.className = "region-heading";
            regionHeading.textContent = region;
            results.appendChild(regionHeading);

            const cities = regions[region];

            Object.keys(cities).sort().forEach(city => {

                // Don't repeat the name when region and city are the same place
                if (!regionMatchesCity(region, city)) {
                    const cityHeading = document.createElement("h4");
                    cityHeading.textContent = city;
                    results.appendChild(cityHeading);
                }

                const grid = document.createElement("div");
                grid.className = "thumbnail-grid";

                cities[city].forEach(cover =>
                    grid.appendChild(createCoverCard(cover, { showLocation: false, list: countryList }))
                );

                results.appendChild(grid);
            });
        });
    }

    // Open the country named in the URL (e.g. #united-states), else the first one
    const fromHash = countries.find(c => slugify(c) === location.hash.slice(1));
    showCountry(fromHash || countries[0]);
}

// ---------- Image viewer ----------

const modal = document.getElementById("image-modal");
const modalImg = document.getElementById("image-modal-img");
const modalImageWrap = document.querySelector(".image-modal-image-wrap");
const modalText = document.querySelector(".image-modal-text");
const modalContent = document.querySelector(".image-modal-content");
const closeButton = document.getElementById("image-modal-close");
const prevButton = document.getElementById("image-modal-prev");
const nextButton = document.getElementById("image-modal-next");
const counter = document.getElementById("image-modal-counter");

let viewerList = [];
let viewerIndex = 0;
let focusBeforeOpen = null;
let addedHistoryEntry = false;
let waitingForBack = false;   // our own history.back() hasn't finished yet

function isViewerOpen() {
    return !modal.classList.contains("hidden");
}

function openImageModal(list, index) {
    viewerList = list;
    showCover(index);

    if (isViewerOpen()) return;

    focusBeforeOpen = document.activeElement;
    modal.classList.remove("hidden");
    document.documentElement.classList.add("modal-open");   // stop the page scrolling behind

    // Add a history entry so the phone/browser Back button closes the viewer
    // instead of leaving the site. If the previous close is still stepping
    // back through history, the popstate handler adds it once that finishes.
    if (!waitingForBack) {
        history.pushState({ viewer: true }, "", location.href);
    }
    addedHistoryEntry = true;

    closeButton.focus({ preventScroll: true });
}

function showCover(index) {
    if (index < 0 || index >= viewerList.length) return;
    viewerIndex = index;
    const cover = viewerList[index];

    modalImg.src = cover.large;
    modalImg.alt = cover.short_description || cover.title;

    document.getElementById("image-modal-title").textContent = cover.short_description || cover.title;
    document.getElementById("image-modal-location").textContent = locationLabel(cover);
    document.getElementById("image-modal-description").textContent = cover.description || "";

    const many = viewerList.length > 1;
    counter.textContent = many ? `${index + 1} of ${viewerList.length}` : "";
    prevButton.hidden = !many;
    nextButton.hidden = !many;
    prevButton.disabled = index === 0;
    nextButton.disabled = index === viewerList.length - 1;

    // Start each cover's text at the top
    modalText.scrollTop = 0;
    modalContent.scrollTop = 0;

    // Load the neighbours now so the next swipe is instant
    [index - 1, index + 1].forEach(i => {
        if (viewerList[i]) new Image().src = viewerList[i].large;
    });
}

function showPrevious() { showCover(viewerIndex - 1); }
function showNext() { showCover(viewerIndex + 1); }

function closeImageModal({ fromBackButton = false } = {}) {
    if (!isViewerOpen()) return;

    modal.classList.add("hidden");
    document.documentElement.classList.remove("modal-open");

    // Closed with X / Esc / backdrop: remove the history entry we added
    if (addedHistoryEntry && !fromBackButton) {
        waitingForBack = true;
        history.back();
    }
    addedHistoryEntry = false;

    if (focusBeforeOpen) focusBeforeOpen.focus({ preventScroll: true });
}

closeButton.addEventListener("click", (event) => {
    event.stopPropagation();
    closeImageModal();
});

prevButton.addEventListener("click", (event) => {
    event.stopPropagation();
    showPrevious();
});

nextButton.addEventListener("click", (event) => {
    event.stopPropagation();
    showNext();
});

modal.addEventListener("click", (event) => {
    if (event.target === modal) {
        closeImageModal();
    }
});

window.addEventListener("popstate", () => {
    // This popstate came from our own history.back() in closeImageModal
    if (waitingForBack) {
        waitingForBack = false;
        // Viewer was reopened before the back step finished: add its entry now
        if (isViewerOpen()) {
            history.pushState({ viewer: true }, "", location.href);
        }
        return;
    }
    closeImageModal({ fromBackButton: true });
});

document.addEventListener("keydown", (event) => {
    if (!isViewerOpen()) return;

    if (event.key === "Escape") closeImageModal();
    else if (event.key === "ArrowLeft") showPrevious();
    else if (event.key === "ArrowRight") showNext();
});

// Swipe left/right on the photo (phones and tablets)
let touchStartX = null;
let touchStartY = null;

modalImageWrap.addEventListener("touchstart", (event) => {
    touchStartX = event.touches[0].clientX;
    touchStartY = event.touches[0].clientY;
}, { passive: true });

modalImageWrap.addEventListener("touchend", (event) => {
    if (touchStartX === null) return;

    const dx = event.changedTouches[0].clientX - touchStartX;
    const dy = event.changedTouches[0].clientY - touchStartY;
    touchStartX = null;

    // A clear sideways swipe, not a scroll or a tap
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (dx < 0) showNext();
        else showPrevious();
    }
});
