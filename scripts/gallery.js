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
function createCoverCard(cover, { showLocation = true } = {}) {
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
        openImageModal(cover);
    });

    return card;
}

function renderTaggedSection(covers, sectionId, tag) {
    const section = document.getElementById(sectionId);

    const grid = document.createElement("div");
    grid.className = "thumbnail-grid";

    covers
        .filter(cover => cover.tags.includes(tag))
        .forEach(cover => grid.appendChild(createCoverCard(cover)));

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
                    grid.appendChild(createCoverCard(cover, { showLocation: false }))
                );

                results.appendChild(grid);
            });
        });
    }

    // Open the country named in the URL (e.g. #united-states), else the first one
    const fromHash = countries.find(c => slugify(c) === location.hash.slice(1));
    showCountry(fromHash || countries[0]);
}

function openImageModal(cover) {
    const modal = document.getElementById("image-modal");
    const modalImg = document.getElementById("image-modal-img");
    const modalTitle = document.getElementById("image-modal-title");
    const modalLocation = document.getElementById("image-modal-location");
    const modalDescription = document.getElementById("image-modal-description");

    modalImg.src = cover.large;
    modalImg.alt = cover.short_description || cover.title;

    modalTitle.textContent = cover.short_description || cover.title;
    modalLocation.textContent = locationLabel(cover);
    modalDescription.textContent = cover.description || "";

    modal.classList.remove("hidden");
}

const modal = document.getElementById("image-modal");
const closeButton = document.getElementById("image-modal-close");

closeButton.addEventListener("click", (event) => {
    event.stopPropagation();
    modal.classList.add("hidden");
});

modal.addEventListener("click", (event) => {
    if (event.target === modal) {
        modal.classList.add("hidden");
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        modal.classList.add("hidden");
    }
});
