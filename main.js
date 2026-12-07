// Forks in the Forecast: prototype
// One region selection drives every chart on the page.

// ---------- shared settings ----------
const regionNames = {
  "Arabian-Peninsula": "Arabian Peninsula", "C.Australia": "Central Australia",
  "C.North-America": "Central North America", "Caribbean": "Caribbean",
  "Central-Africa": "Central Africa", "E.Antarctica": "East Antarctica",
  "E.Asia": "East Asia", "E.Australia": "Eastern Australia",
  "E.C.Asia": "East Central Asia", "E.Europe": "Eastern Europe",
  "E.North-America": "Eastern North America", "E.Siberia": "East Siberia",
  "E.Southern-Africa": "East Southern Africa", "Greenland/Iceland": "Greenland and Iceland",
  "Madagascar": "Madagascar", "Mediterranean": "Mediterranean",
  "N.Australia": "Northern Australia", "N.Central-America": "Northern Central America",
  "N.E.North-America": "Northeastern North America", "N.E.South-America": "Northeastern South America",
  "N.Eastern-Africa": "Northeastern Africa", "N.Europe": "Northern Europe",
  "N.South-America": "Northern South America", "N.W.North-America": "Northwestern North America",
  "N.W.South-America": "Northwestern South America", "New-Zealand": "New Zealand",
  "Russian-Arctic": "Russian Arctic", "Russian-Far-East": "Russian Far East",
  "S.Asia": "South Asia", "S.Australia": "Southern Australia",
  "S.Central-America": "Southern Central America", "S.E.Asia": "Southeast Asia",
  "S.E.South-America": "Southeastern South America", "S.Eastern-Africa": "Southeastern Africa",
  "S.South-America": "Southern South America", "S.W.South-America": "Southwestern South America",
  "Sahara": "Sahara", "South-American-Monsoon": "South American Monsoon",
  "Tibetan-Plateau": "Tibetan Plateau", "W.Antarctica": "West Antarctica",
  "W.C.Asia": "West Central Asia", "W.North-America": "Western North America",
  "W.Siberia": "West Siberia", "W.Southern-Africa": "West Southern Africa",
  "West&Central-Europe": "Western and Central Europe", "Western-Africa": "Western Africa"
};
const pretty = r => regionNames[r] || r.replace(/[.-]/g, " ");

// regions grouped by part of the world for the dropdown
const regionGroups = [
  ["North America", ["W.North-America", "C.North-America", "E.North-America", "N.W.North-America", "N.E.North-America"]],
  ["Central America & Caribbean", ["N.Central-America", "S.Central-America", "Caribbean"]],
  ["South America", ["N.W.South-America", "N.South-America", "N.E.South-America", "South-American-Monsoon",
    "S.W.South-America", "S.E.South-America", "S.South-America"]],
  ["Europe", ["N.Europe", "West&Central-Europe", "E.Europe", "Mediterranean"]],
  ["Africa", ["Sahara", "Western-Africa", "Central-Africa", "N.Eastern-Africa", "S.Eastern-Africa",
    "W.Southern-Africa", "E.Southern-Africa", "Madagascar"]],
  ["Asia", ["Arabian-Peninsula", "W.C.Asia", "E.C.Asia", "Tibetan-Plateau", "E.Asia", "S.Asia", "S.E.Asia",
    "W.Siberia", "E.Siberia", "Russian-Far-East"]],
  ["Oceania", ["N.Australia", "C.Australia", "E.Australia", "S.Australia", "New-Zealand"]],
  ["Polar regions", ["Greenland/Iceland", "Russian-Arctic", "E.Antarctica", "W.Antarctica"]]
];

const colors = {
  historical: "#b7bdc6", ssp126: "#45c47a", ssp245: "#fdae61",
  ssp370: "#f46d43", ssp585: "#ff4d64"
};
const textColors = { ...colors };   // darker orange so text stays readable
const names = {
  historical: "Historical", ssp126: "SSP1-2.6 (low emissions)", ssp245: "SSP2-4.5 (middle)",
  ssp370: "SSP3-7.0 (high)", ssp585: "SSP5-8.5 (very high)"
};
const shortNames = { ssp126: "Low", ssp245: "Middle", ssp370: "High", ssp585: "Very high" };
const futures = ["ssp126", "ssp245", "ssp370", "ssp585"];
const fmt = d3.format("+.1f");
const W = 850;

// charts animate the first time they scroll into view
const revealed = { stripes: false, fork: false, threshold: false, cost: false };
const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = { region: "W.North-America", active: new Set(["historical", ...futures]), threshold: 2 };
const tooltip = d3.select("#tooltip");

function showTip(e, html) {
  const left = e.clientX > window.innerWidth - 360 ? e.pageX - 350 : e.pageX + 14;
  tooltip.style("display", "block").style("left", left + "px").style("top", (e.pageY - 14) + "px").html(html);
}
const hideTip = () => tooltip.style("display", "none");

function makeSvg(sel, height, margin) {
  const svg = d3.select(sel).append("svg").attr("viewBox", [0, 0, W, height]);
  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  return { g, w: W - margin.left - margin.right, h: height - margin.top - margin.bottom };
}

// one-line descriptions for the fork chart's info window
const scenarioBlurbs = {
  historical: "What the models simulate for the past, from 1850 to 2014.",
  ssp126: "The world shifts quickly to clean energy. Emissions reach net zero in the second half of the century.",
  ssp245: "Roughly today's trends. Emissions stay near current levels until mid-century, then slowly fall.",
  ssp370: "Countries cooperate less and focus on their own security. Emissions roughly double by 2100.",
  ssp585: "Fast growth powered by fossil fuels. Emissions roughly double by 2050 and stay high."
};
// ---------- load data once, then build every chart ----------
Promise.all([
  d3.csv("data/climate_paths.csv", d3.autoType),
  d3.json("data/regions.geojson"),
  d3.json("data/land.geojson")
]).then(([raw, regionGeo, land]) => {
  const data = raw.filter(d => d.year <= 2100);
  const byKey = d3.group(data, d => d.region, d => d.scenario);
  const rowsFor = (r, s) => (byKey.get(r) && byKey.get(r).get(s)) || [];
  const late = (r, s) => d3.mean(rowsFor(r, s).filter(d => d.year >= 2081), d => d.median);
  // first year a series reaches t; field picks the median, or the low/high edge of the model range
  const crossing = (r, s, t, field = "median") => {
    const hit = [...rowsFor(r, "historical"), ...rowsFor(r, s)].find(d => d[field] >= t);
    return hit ? hit.year : null;
  };

  const regions = [...byKey.keys()].sort((a, b) => pretty(a).localeCompare(pretty(b)));
  if (!regions.includes(state.region)) state.region = regions[0];

  // region picker, grouped by part of the world
  const select = d3.select("#region-select");
  const listed = new Set(regionGroups.flatMap(g => g[1]));
  const groups = regionGroups.map(([name, rs]) => [name, rs.filter(r => regions.includes(r))]);
  const other = regions.filter(r => !listed.has(r));
  if (other.length) groups.push(["Other", other]);
  const fillGroups = sel => sel.selectAll("optgroup").data(groups.filter(g => g[1].length)).join("optgroup")
    .attr("label", d => d[0])
    .selectAll("option").data(d => [...d[1]].sort((a, b) => pretty(a).localeCompare(pretty(b))))
    .join("option").attr("value", d => d).text(pretty);
  fillGroups(select);
  select.property("value", state.region).on("change", e => setRegion(e.target.value));

  const gaps = regions.map(r => ({ region: r, gap: late(r, "ssp585") - late(r, "ssp126") }))
    .sort((a, b) => b.gap - a.gap);
  const hottest = [...regions].sort((a, b) => late(b, "ssp585") - late(a, "ssp585"));
  const picks = [
    { label: "Western North America", region: "W.North-America" },
    { label: `Fastest: ${pretty(hottest[0])}`, region: hottest[0] },
    { label: `Slowest: ${pretty(hottest[hottest.length - 1])}`, region: hottest[hottest.length - 1] }
  ];
  const quick = d3.select("#quick-picks");
  quick.append("span").text("Try ");
  quick.selectAll("button").data(picks).join("button").attr("class", "pick").text(d => d.label)
    .on("click", (e, d) => setRegion(d.region));

  const guess = buildGuess(late);
  const map = buildMap(regionGeo, land, rowsFor, r => setRegion(r));
  const fork = buildFork(rowsFor, late, crossing);
  const threshold = buildThreshold(crossing);
  const cost = buildCost(regions, late);
  const stats = buildStats(regions, late);

  // second region to overlay on the fork chart
  const cmpSel = d3.select("#compare-select");
  cmpSel.append("option").attr("value", "").text("None");
  fillGroups(cmpSel);
  cmpSel.on("change", e => fork.setCompare(e.target.value));

  d3.select("#threshold").on("input", e => {
    state.threshold = +e.target.value;
    d3.select("#threshold-value").text(`${fmt(state.threshold)}°C`);
    threshold.update();
  });

  function setRegion(r) {
    state.region = r;
    select.property("value", r);
    d3.selectAll(".region-name").text(pretty(r));
    guess.update(); map.update(); fork.update(); threshold.update(); cost.update();

    // numbers in the scroll steps
    const past = rowsFor(r, "historical").find(d => d.year === 2014);
    const lo = late(r, "ssp126"), hi = late(r, "ssp585");
    d3.select("#s-past").text(`${fmt(past.median)}°C`);
    d3.select("#s-lo").text(`${fmt(lo)}°C`);
    d3.select("#s-hi").text(`${fmt(hi)}°C`);
    d3.select("#s-gap").text(`${(hi - lo).toFixed(1)}°C`);
    const cHi = crossing(r, "ssp585", 2), cLo = crossing(r, "ssp126", 2);
    let cross;
    if (cLo != null && cLo < 2015) cross = `${pretty(r)} had already passed +2°C by ${cLo}, before the paths split. Every path just keeps climbing from there.`;
    else cross = `The dashed line marks +2°C. On the very high path, ${pretty(r)} crosses it around <strong>${cHi ?? "after 2100"}</strong>. ` +
      `On the low path, ${cLo == null ? "it <strong>never does</strong> before 2100" : `around <strong>${cLo}</strong>`}.`;
    d3.select("#s-cross").html(cross);

    const rank = gaps.findIndex(d => d.region === r) + 1;
    const rankText = rank === 1 ? "the largest gap" : `the ${ordinal(rank)} largest gap`;
    d3.select("#takeaway").html(
      `In <strong>${pretty(r)}</strong>, taking the low path instead of the very high one avoids about ` +
      `<strong>${(hi - lo).toFixed(1)}°C</strong> of warming by the end of the century (${fmt(lo)}°C instead of ${fmt(hi)}°C). ` +
      `That is ${rankText} of all ${gaps.length} regions.`);
  }

  setRegion(state.region);

  // ---- reading progress bar in the sticky picker ----
  const bar = document.getElementById("progress");
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.width = `${Math.min(100, 100 * scrollY / Math.max(1, max))}%`;
  };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // ---- scrollytelling: each step sets the fork chart's stage ----
  const steps = document.querySelectorAll(".step");
  if (!("IntersectionObserver" in window) || reduceMotion) {
    steps.forEach(el => el.classList.add("active"));
    fork.setStage(6, false);
  } else {
    fork.setStage(1, false);
    const stepIO = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        steps.forEach(el => el.classList.toggle("active", el === entry.target));
        fork.setStage(+entry.target.dataset.stage);
      });
    }, { rootMargin: "-45% 0px -45% 0px" });
    steps.forEach(el => stepIO.observe(el));
  }

  // ---- fade chapters in and play each chart's first animation ----
  const charts = { map, threshold, cost, stats };
  const fades = document.querySelectorAll(".fade");
  if (!("IntersectionObserver" in window) || reduceMotion) {
    fades.forEach(el => el.classList.add("in"));
    Object.values(charts).forEach(c => c.reveal(false));
  } else {
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("in");
        const c = charts[entry.target.dataset.chart];
        if (c) setTimeout(() => c.reveal(true), 250);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.15 });
    fades.forEach(el => io.observe(el));
  }
});

const ordinal = n => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");

// ---------- guess first: reader estimates, then sees the models ----------
function buildGuess(late) {
  const input = d3.select("#guess-input"), out = d3.select("#guess-value");
  let revealedGuess = false;
  input.on("input", () => { out.text(`${fmt(+input.property("value"))}°C`); if (revealedGuess) draw(false); });
  d3.select("#guess-btn").on("click", () => {
    revealedGuess = true;
    d3.select("#guess-result").attr("hidden", null);
    d3.select("#guess-btn").text("Try another region above, or change your guess");
    draw(true);
  });

  const Wd = 760, H = 150, m = { l: 20, r: 20 };
  const svg = d3.select("#guess-chart").append("svg").attr("viewBox", [0, 0, Wd, H]);
  const x = d3.scaleLinear().domain([0, 12]).range([m.l, Wd - m.r]);
  svg.append("g").attr("transform", `translate(0,${H - 24})`)
    .call(d3.axisBottom(x).ticks(12).tickFormat(d => `+${d}°C`)).call(a => a.select(".domain").attr("stroke", "#4a525e"))
    .selectAll("text").attr("font-size", 11);
  const range = svg.append("line").attr("y1", H - 80).attr("y2", H - 80).attr("stroke", "#2c333e").attr("stroke-width", 6)
    .attr("stroke-linecap", "round");
  const marks = [
    { k: "guess", label: "Your guess", color: "#ece9e3", dy: -1 },
    { k: "ssp126", label: "Low path", color: colors.ssp126, dy: 1 },
    { k: "ssp585", label: "Very high path", color: colors.ssp585, dy: 1 }
  ];
  const mg = svg.selectAll("g.mark").data(marks).join("g").attr("class", "mark");
  mg.append("circle").attr("r", d => d.k === "guess" ? 7 : 9).attr("fill", d => d.k === "guess" ? "#161b23" : d.color)
    .attr("stroke", d => d.color).attr("stroke-width", d => d.k === "guess" ? 3 : 2);
  mg.append("text").attr("class", "l1").attr("text-anchor", "middle").attr("font-size", 12).attr("font-weight", 700)
    .attr("fill", d => d.k === "ssp585" ? textColors.ssp585 : d.color);

  function value(d) {
    if (d.k === "guess") return +input.property("value");
    return late(state.region, d.k);
  }
  function draw(animate) {
    const vals = Object.fromEntries(marks.map(d => [d.k, value(d)]));
    range.attr("x1", x(vals.ssp126)).attr("x2", x(vals.ssp585));
    const g = animate ? mg.attr("transform", d => `translate(${x(vals.guess)},${H - 80})`).transition().duration(900).ease(d3.easeCubicOut) : mg;
    g.attr("transform", d => `translate(${x(vals[d.k])},${H - 80})`);
    // labels: guess above, model answers stacked above too but offset if close
    mg.select(".l1").attr("y", d => d.k === "guess" ? 30 : (d.k === "ssp126" ? -16 : -30))
      .text(d => `${d.label} ${fmt(vals[d.k])}°C`);
    const diff = vals.ssp585 - vals.guess;
    const verdict = Math.abs(diff) < 0.5 ? "That's right on the very high path."
      : diff > 0 ? `That's about <strong>${diff.toFixed(1)}°C lower</strong> than the models project on the very high path.`
        : `That's about <strong>${(-diff).toFixed(1)}°C higher</strong> than the models project on the very high path.`;
    d3.select("#guess-text").html(
      `You guessed <strong>${fmt(vals.guess)}°C</strong> for ${pretty(state.region)}. ${verdict} ` +
      `The models say about <strong style="color:${textColors.ssp585}">${fmt(vals.ssp585)}°C</strong> if fossil fuel use stays very high, ` +
      `but only <strong style="color:${colors.ssp126}">${fmt(vals.ssp126)}°C</strong> if the world cuts emissions quickly. Scroll on to see why.`);
  }
  return { update: () => { if (revealedGuess) draw(false); } };
}

// ---------- by the numbers (numbers count up when the cards scroll in) ----------
function buildStats(regions, late) {
  const hot = d3.greatest(regions, r => late(r, "ssp585"));
  const gapOf = r => late(r, "ssp585") - late(r, "ssp126");
  const big = d3.greatest(regions, gapOf), small = d3.least(regions, gapOf);
  const under3 = s => regions.filter(r => late(r, s) < 3).length;
  const cards = [
    { vals: [late(hot, "ssp585")], show: v => `+${v[0].toFixed(1)}°C`,
      label: `${pretty(hot)} by 2081 to 2100 on the very high path`, sub: "The fastest-warming region in our data" },
    { vals: [gapOf(big)], show: v => `${v[0].toFixed(1)}°C`,
      label: `Difference between the low and very high paths in ${pretty(big)}`, sub: `Compared to ${gapOf(small).toFixed(1)}°C in ${pretty(small)}, the smallest gap` },
    { vals: [under3("ssp126"), under3("ssp585")], show: v => `${Math.round(v[0])} vs ${Math.round(v[1])}`,
      label: "Regions that stay under +3°C on the low path vs the very high path", sub: `Out of ${regions.length} land regions` }
  ];
  const c = d3.select("#stats").selectAll("div").data(cards).join("div").attr("class", "stat");
  const nums = c.append("p").attr("class", "num").text(d => d.show(d.vals));
  c.append("p").attr("class", "label").text(d => d.label);
  c.append("p").attr("class", "sub").text(d => d.sub);
  let played = false;
  const reveal = animate => {
    if (played || !animate) return; played = true;
    nums.text(d => d.show(d.vals.map(() => 0)))
      .transition().delay((d, i) => 200 + i * 180).duration(1400).ease(d3.easeCubicOut)
      .tween("text", function (d) { return t => { this.textContent = d.show(d.vals.map(v => v * t)); }; });
  };
  return { reveal };
}
// ---------- 0. map / globe of the regions ----------
function buildMap(regionGeo, land, rowsFor, onPick) {
  const H = 440;
  const svg = d3.select("#map").append("svg").attr("viewBox", [0, 0, W, H]);
  const mapState = { view: "globe", scenario: "ssp585", year: 2100 };

  // shared color scale: fixed across scenarios and years so colors are comparable
  const maxWarm = d3.max(regionGeo.features, f => d3.max(rowsFor(f.properties.region, "ssp585"), d => d.median));
  const color = d3.scaleSequential(d3.interpolateYlOrRd).domain([0, Math.ceil(maxWarm)]);
  const valueFor = r => {
    const row = rowsFor(r, mapState.scenario).find(d => d.year === mapState.year);
    return row ? row.median : null;
  };

  const flat = d3.geoNaturalEarth1().fitExtent([[10, 10], [W - 10, H - 50]], { type: "Sphere" });
  const globe = d3.geoOrthographic().fitExtent([[W / 2 - 190, 10], [W / 2 + 190, H - 50]], { type: "Sphere" })
    .clipAngle(90).rotate([100, -30]);
  let projection = globe;   // the globe is the default view
  const path = d3.geoPath(projection);
  const graticule = d3.geoGraticule10();

  const defs = svg.append("defs");
  const landClip = defs.append("clipPath").attr("id", "land-clip").append("path");
  const sphere = svg.append("path").attr("fill", "#111823").attr("stroke", "#2a3441");
  const grid = svg.append("path").attr("fill", "none").attr("stroke", "#1b2430").attr("stroke-width", 0.6);
  const landPath = svg.append("path").attr("fill", "#262d37");
  // regions are drawn only where there is land, so the blocky IPCC boxes don't color the ocean
  const regionG = svg.append("g").attr("clip-path", "url(#land-clip)");
  const outline = svg.append("path").attr("fill", "none").attr("stroke", "#ffffff").attr("stroke-width", 2.2)
    .style("pointer-events", "none");

  const shapes = regionG.selectAll("path").data(regionGeo.features).join("path")
    .attr("stroke", "#161b23").attr("stroke-width", 0.6).style("cursor", "pointer")
    .on("mousemove", (e, f) => {
      const v = valueFor(f.properties.region);
      showTip(e, `<strong>${pretty(f.properties.region)}</strong><br>${names[mapState.scenario]}, ${mapState.year}: ` +
        (v == null ? "n/a" : `${fmt(v)}°C`) + `<br><span style="color:#8f98a3">Click to explore this region</span>`);
    })
    .on("mouseleave", hideTip)
    .on("click", (e, f) => onPick(f.properties.region));

  // color legend
  const lg = svg.append("g").attr("transform", `translate(${W / 2 - 150},${H - 30})`);
  const grad = defs.append("linearGradient").attr("id", "map-grad");
  d3.range(0, 1.01, 0.1).forEach(t => grad.append("stop").attr("offset", t).attr("stop-color", color(t * color.domain()[1])));
  lg.append("rect").attr("width", 300).attr("height", 10).attr("rx", 2).attr("fill", "url(#map-grad)");
  lg.append("g").attr("transform", "translate(0,10)")
    .call(d3.axisBottom(d3.scaleLinear().domain(color.domain()).range([0, 300])).ticks(6).tickFormat(d => `+${d}°C`).tickSize(3))
    .call(a => a.select(".domain").remove()).selectAll("text").attr("font-size", 10);

  function redraw() {
    path.projection(projection);
    sphere.attr("d", path({ type: "Sphere" }));
    grid.attr("d", path(graticule));
    landPath.attr("d", path(land));
    landClip.attr("d", path(land));
    shapes.attr("d", path);
    const sel = regionGeo.features.find(f => f.properties.region === state.region);
    outline.attr("d", sel ? path(sel) : null);
  }
  function recolor(animate) {
    (animate ? shapes.transition().duration(400) : shapes)
      .attr("fill", f => { const v = valueFor(f.properties.region); return v == null ? "#39414c" : color(v); });
    d3.select("#map-note").html(`Showing <strong>${names[mapState.scenario]}</strong> in <strong>${mapState.year}</strong>. ` +
      `Click any region to explore it below.`);
  }

  // spin the globe so the chosen region faces the reader
  function centerOn(region, animate) {
    if (mapState.view !== "globe") return;
    const f = regionGeo.features.find(d => d.properties.region === region);
    if (!f) return;
    const [lon, lat] = d3.geoCentroid(f);
    const target = [-lon, -Math.max(-60, Math.min(60, lat))];
    if (!animate) { globe.rotate(target); redraw(); return; }
    const interp = d3.interpolate(globe.rotate(), target);
    svg.transition("spin").duration(900).tween("rotate", () => t => { globe.rotate(interp(t)); redraw(); });
  }

  // drag to spin the globe
  svg.call(d3.drag().filter(() => mapState.view === "globe").on("drag", e => {
    const [lambda, phi] = globe.rotate();
    globe.rotate([lambda + e.dx * 0.4, Math.max(-80, Math.min(80, phi - e.dy * 0.4))]);
    redraw();
  }));

  // controls: view, scenario, year
  d3.select("#map-view").selectAll("button").data([["globe", "Globe"], ["flat", "Flat map"]]).join("button")
    .attr("class", d => "seg" + (d[0] === mapState.view ? " on" : "")).text(d => d[1])
    .on("click", (e, d) => {
      mapState.view = d[0];
      projection = d[0] === "flat" ? flat : globe;
      d3.selectAll("#map-view .seg").classed("on", b => b[0] === mapState.view);
      svg.style("cursor", d[0] === "globe" ? "grab" : null);
      d3.select("#map-hint").text(d[0] === "globe" ? "Drag to spin the globe." : "");
      redraw(); centerOn(state.region, false);
    });
  d3.select("#map-scenarios").selectAll("button").data(futures).join("button")
    .attr("class", d => "toggle" + (d === mapState.scenario ? " on" : "")).style("--c", d => colors[d]).text(d => shortNames[d])
    .on("click", (e, d) => {
      mapState.scenario = d;
      d3.selectAll("#map-scenarios .toggle").classed("on", k => k === d);
      recolor(true);
    });
  d3.select("#map-year").on("input", e => {
    mapState.year = +e.target.value;
    d3.select("#map-year-value").text(mapState.year);
    recolor(false);
  });

  function update() { redraw(); recolor(false); centerOn(state.region, true); }
  function reveal() {}
  svg.style("cursor", "grab");
  d3.select("#map-hint").text("Drag to spin the globe.");
  redraw(); recolor(false);
  return { update, reveal };
}
// ---------- 2. the fork: lines + model-range bands ----------
// dash patterns so the paths can be told apart without relying on color
const dashes = { historical: null, ssp126: "9 4", ssp245: "4 4", ssp370: "1.5 3", ssp585: null };
const CMP = "#5b9bff";   // color for the second (compare) region

function buildFork(rowsFor, late, crossing) {
  const margin = { top: 20, right: 80, bottom: 36, left: 52 };
  const { g, w, h } = makeSvg("#fork", 440, margin);
  const fullDomain = [1850, 2100];
  const x = d3.scaleLinear().domain(fullDomain).range([0, w]);
  const y = d3.scaleLinear().range([h, 0]);
  const xAxis = g.append("g").attr("transform", `translate(0,${h})`);
  const yAxis = g.append("g");
  g.append("text").attr("x", -h / 2).attr("y", -38).attr("transform", "rotate(-90)")
    .attr("text-anchor", "middle").attr("font-size", 13).text("Warming vs 1850-1900 (°C)");
  const ref = g.append("g");

  // data is clipped to the plot area (also used to "draw" the chart on first view)
  const forkDefs = d3.select(g.node().ownerSVGElement).append("defs");
  forkDefs.append("marker").attr("id", "fork-arrow").attr("viewBox", "0 0 10 10").attr("refX", 9).attr("refY", 5)
    .attr("markerWidth", 7).attr("markerHeight", 7).attr("orient", "auto")
    .append("path").attr("d", "M0,0 L10,5 L0,10 z").attr("fill", "#b7bdc6");
  const clipRect = forkDefs.append("clipPath").attr("id", "fork-clip")
    .append("rect").attr("x", 0).attr("y", -20).attr("height", h + 40).attr("width", w);
  const plot = g.append("g").attr("clip-path", "url(#fork-clip)");
  const split = plot.append("g");
  split.append("line").attr("y1", 0).attr("y2", h).attr("stroke", "#5d6672").attr("stroke-dasharray", "4 4");
  split.append("text").attr("x", 5).attr("y", 12).attr("font-size", 12).attr("fill", "#8f98a3").text("Paths split");
  const dataG = plot.append("g");
  const cmpG = plot.append("g");                 // second region (compare)
  const crossG = plot.append("g");               // +2°C crossing markers
  const bracketG = g.append("g");   // low vs very high gap
  const labelG = g.append("g");
  // story stage, set by the scroll steps: 1 past only, 2 the four paths, 3 model ranges,
  // 4 the +2°C line and crossing years, 5 the gap, 6 everything (explore)
  let stage = 6;

  const area = d3.area().x(d => x(d.year)).y0(d => y(d.low)).y1(d => y(d.high));
  const line = d3.line().x(d => x(d.year)).y(d => y(d.median));
  let current = [], series = [], focus = null, compare = null, cmpSeries = [];

  d3.select("#scenario-toggles").selectAll("button").data(futures).join("button")
    .attr("class", "toggle on").style("--c", d => colors[d]).text(d => names[d])
    .on("click", (e, d) => {
      state.active.has(d) ? state.active.delete(d) : state.active.add(d);
      d3.select(e.currentTarget).classed("on", state.active.has(d));
      if (!state.active.has(focus)) focus = null;
      update();
    });

  // ---- hover marks + brush (drag to zoom, click to focus a path) ----
  const hoverLine = g.append("line").attr("y1", 0).attr("y2", h).attr("stroke", "#d5d9de")
    .style("pointer-events", "none").style("display", "none");
  const marks = g.append("g").style("pointer-events", "none");
  const brush = d3.brushX().extent([[0, 0], [w, h]]).on("end", brushed);
  const brushG = g.append("g").attr("class", "brush").call(brush);
  brushG.selectAll(".overlay").style("cursor", "crosshair");
  brushG.on("mousemove", hover).on("mouseleave", () => {
    hoverLine.style("display", "none"); marks.style("display", "none"); hideTip();
  }).on("dblclick", resetZoom);

  function hover(e) {
    const [mx] = d3.pointer(e, g.node());
    const year = Math.round(x.invert(mx));
    const rows = current.filter(d => d.year === year);
    if (!rows.length) return;
    hoverLine.style("display", null).attr("x1", x(year)).attr("x2", x(year));
    marks.style("display", null);
    marks.selectAll("circle").data(rows, d => d.scenario).join("circle")
      .attr("cx", x(year)).attr("cy", d => y(d.median)).attr("r", 5)
      .attr("fill", d => colors[d.scenario]).attr("stroke", "#161b23").attr("stroke-width", 2)
      .attr("opacity", d => !focus || d.scenario === focus ? 1 : 0.25);
    const fmtRows = rs => [...rs].sort((a, b) => b.median - a.median)
      .map(d => `<span class="dot" style="background:${colors[d.scenario]}"></span>${names[d.scenario]}: ` +
        `${fmt(d.median)}°C <span style="color:#8f98a3">(${fmt(d.low)} to ${fmt(d.high)})</span>`).join("<br>");
    const cmpRows = cmpSeries.flatMap(s => s[1]).filter(d => d.year === year);
    showTip(e, `<strong>${year} · ${pretty(state.region)}</strong><br>` + fmtRows(rows) +
      (compare && cmpRows.length ? `<br><strong style="color:${CMP}">${pretty(compare)} (blue lines)</strong><br>` + fmtRows(cmpRows) : "") +
      `<br><span style="color:#8f98a3">Click a path for details · drag to zoom</span>`);
  }

  function brushed(e) {
    if (!e.sourceEvent) return;               // ignore the programmatic clear below
    if (e.selection) {                        // drag: zoom into those years
      const [y0, y1] = e.selection.map(x.invert).map(Math.round);
      brushG.call(brush.move, null);
      if (y1 - y0 < 5) return;
      x.domain([y0, y1]);
      d3.select("#fork-reset").style("display", null);
      draw(true);
      return;
    }
    // click: focus the path nearest to the cursor at that year (or clear focus)
    const [mx, my] = d3.pointer(e.sourceEvent, g.node());
    const year = Math.round(x.invert(mx));
    const rows = current.filter(d => d.year === year);
    const near = d3.least(rows, d => Math.abs(y(d.median) - my));
    const hit = near && Math.abs(y(near.median) - my) < 28 ? near.scenario : null;
    focus = hit && hit !== focus ? hit : null;
    styleFocus(); detail();
  }

  function resetZoom() {
    x.domain(fullDomain);
    d3.select("#fork-reset").style("display", "none");
    draw(true);
  }
  d3.select("#fork-reset").on("click", resetZoom);

  function styleFocus() {
    const op = k => !focus || k === focus ? 1 : 0.15;
    const many = series.length > 3;
    dataG.selectAll(".band").attr("opacity", d => {
      if (stage < 3 && d[0] !== "historical") return 0;        // future ranges appear at step 3
      return focus ? (d[0] === focus ? 0.22 : 0) : (many ? 0.08 : 0.13);
    });
    dataG.selectAll(".path").attr("opacity", d => op(d[0])).attr("stroke-width", d => d[0] === focus ? 3.5 : 2);
    labelG.selectAll(".label").attr("opacity", d => op(d.k));
  }

  // info window for the focused path
  function detail() {
    const box = d3.select("#fork-detail");
    if (!focus) { box.style("display", "none"); return; }
    const r = state.region, rows = rowsFor(r, focus);
    const at = yr => rows.find(d => d.year === yr);
    let body;
    if (focus === "historical") {
      const last = at(2014);
      body = `<p>${scenarioBlurbs.historical}</p>
        <p>By 2014: <strong>${fmt(last.median)}°C</strong> <span class="muted">(models: ${fmt(last.low)} to ${fmt(last.high)})</span></p>`;
    } else {
      const m = at(2050), c2 = crossing(r, focus, 2);
      body = `<p>${scenarioBlurbs[focus]}</p>
        <ul>
          <li>By 2050: <strong>${fmt(m.median)}°C</strong> <span class="muted">(models: ${fmt(m.low)} to ${fmt(m.high)})</span></li>
          <li>2081-2100 average: <strong>${fmt(late(r, focus))}°C</strong></li>
          <li>Passes +2°C: <strong>${c2 == null ? "not by 2100" : c2 < 2015 ? `already by ${c2}` : `around ${c2}`}</strong></li>
        </ul>`;
    }
    box.style("display", null).style("--c", colors[focus]).html(
      `<button class="close" aria-label="Close">×</button>
       <h4 style="color:${textColors[focus]}">${names[focus]} · ${pretty(r)}</h4>${body}`);
    box.select(".close").on("click", () => { focus = null; styleFocus(); detail(); });
  }

  function draw(animate) {
    const t = d => animate ? d.transition().duration(500) : d;
    t(xAxis).call(d3.axisBottom(x).tickFormat(d3.format("d")));
    const [d0, d1] = x.domain();
    split.attr("display", d0 < 2015 && 2015 < d1 ? null : "none");
    t(split).attr("transform", `translate(${x(2015)},0)`);

    // fit the y-axis to what is visible in the current year range
    const vis = current.concat(cmpSeries.flatMap(s => s[1])).filter(d => d.year >= d0 && d.year <= d1);
    const top = d3.max(vis, d => d.high);
    y.domain([Math.min(0, d3.min(vis, d => d.low)), top + Math.max(1, top * 0.25)]).nice();   // headroom for the gap box
    t(yAxis).call(d3.axisLeft(y));

    dataG.selectAll(".band").data(series, d => d[0]).join("path").attr("class", "band")
      .attr("fill", d => colors[d[0]]).call(s => t(s).attr("d", d => area(d[1])));
    dataG.selectAll(".path").data(series, d => d[0]).join("path").attr("class", "path")
      .attr("fill", "none").attr("stroke", d => colors[d[0]]).attr("stroke-dasharray", d => dashes[d[0]])
      .call(s => t(s).attr("d", d => line(d[1])));
    // compare region: all in one blue (same dash per path), so it reads as a separate region
    cmpG.selectAll(".cmp").data(cmpSeries, d => d[0]).join("path").attr("class", "cmp")
      .attr("fill", "none").attr("stroke", CMP).attr("stroke-width", 1.7).attr("opacity", 0.85)
      .attr("stroke-dasharray", d => dashes[d[0]]).call(s => t(s).attr("d", d => line(d[1])));
    cmpG.selectAll(".cmp-label").data(cmpSeries.filter(s => s[0] !== "historical").slice(-1), d => d[0])
      .join("text").attr("class", "cmp-label").attr("font-size", 11).attr("font-weight", 700).attr("fill", CMP)
      .attr("text-anchor", "end").attr("paint-order", "stroke").attr("stroke", "#161b23").attr("stroke-width", 3)
      .text(pretty(compare || ""))
      .call(s => t(s).attr("x", w - 4).attr("y", d => { const r = d[1].find(v => v.year === Math.round(d1)); return r ? y(r.median) - 8 : -99; }));
    d3.select("#fork-legend").style("display", cmpSeries.length ? null : "none").html(cmpSeries.length ?
      `<span class="sw" style="background:#b7bdc6"></span><strong>${pretty(state.region)}</strong> (colored lines) ` +
      `<span class="sw" style="background:${CMP}"></span><strong style="color:${CMP}">${pretty(compare)}</strong> (blue lines)` : "");

    const show2 = y.domain()[1] > 2 && y.domain()[0] < 2;
    ref.selectAll("line").data(show2 ? [2] : []).join("line").attr("x1", 0).attr("x2", w)
      .attr("stroke", "#d5d9de").attr("stroke-dasharray", "2 4").attr("opacity", 0.6)
      .call(s => t(s).attr("y1", y(2)).attr("y2", y(2)));
    ref.selectAll("text").data(show2 ? [2] : []).join("text").attr("x", 4).attr("font-size", 11)
      .text("+2°C regional warming").call(s => t(s).attr("y", y(2) - 4));

    // mark where each visible path first reaches +2°C
    const marks2 = !show2 ? [] : series.filter(s => s[0] !== "historical").map(([k]) => ({ k, yr: crossing(state.region, k, 2) }))
      .filter(d => d.yr != null && d.yr >= 2015 && d.yr >= d0 && d.yr <= d1).sort((a, b) => a.yr - b.yr);
    const already = show2 ? crossing(state.region, "ssp585", 2) : null;
    if (already != null && already < 2015 && already >= d0) marks2.unshift({ k: "historical", yr: already });
    // stack the year labels under the +2°C line so close years don't collide
    marks2.forEach((d, i) => { d.dy = 16 + i * 12; });
    const cm = crossG.selectAll("g.cross").data(marks2, d => d.k).join(enter => {
      const e = enter.append("g").attr("class", "cross");
      e.append("circle").attr("r", 4.5).attr("stroke", "#161b23").attr("stroke-width", 1.5);
      e.append("text").attr("text-anchor", "middle").attr("font-size", 10.5).attr("font-weight", 600)
        .attr("paint-order", "stroke").attr("stroke", "#161b23").attr("stroke-width", 3);
      return e;
    });
    cm.select("circle").attr("fill", d => colors[d.k]);
    cm.select("text").attr("fill", d => textColors[d.k]).attr("y", d => d.dy).text(d => d.yr);
    t(cm).attr("transform", d => `translate(${x(d.yr)},${y(2)})`);
    // title for the dots, to the left of the first one
    const first = marks2[0];
    crossG.selectAll("text.cross-title").data(first ? [first] : []).join("text").attr("class", "cross-title")
      .attr("text-anchor", "end").attr("font-size", 11).attr("font-weight", 700).attr("fill", "#d5d9de")
      .attr("paint-order", "stroke").attr("stroke", "#161b23").attr("stroke-width", 3)
      .text("First year above +2°C →")
      .call(s => t(s).attr("x", d => x(d.yr) - 20).attr("y", y(2) + 18));

    // bracket: the end-of-century gap between the low and very high paths
    const hasBoth = state.active.has("ssp126") && state.active.has("ssp585") && d1 >= 2100 && d0 <= 1950;
    const bLo = late(state.region, "ssp126"), bHi = late(state.region, "ssp585");
    const bx = w + 3;
    const br = bracketG.selectAll("g.bracket").data(hasBoth ? [1] : []).join(enter => {
      const e = enter.append("g").attr("class", "bracket");
      e.append("path").attr("class", "brace").attr("fill", "none").attr("stroke", "#d5d9de").attr("stroke-width", 1.2);
      e.append("path").attr("class", "arrow").attr("fill", "none").attr("stroke", "#b7bdc6").attr("stroke-width", 1.2)
        .attr("marker-end", "url(#fork-arrow)");
      const box = e.append("g").attr("class", "gap-box").attr("transform", `translate(${w - 250},4)`);
      box.append("rect").attr("width", 236).attr("height", 50).attr("rx", 6)
        .attr("fill", "#161b23").attr("stroke", "#4a525e");
      box.append("text").attr("class", "t1").attr("x", 10).attr("y", 21).attr("font-size", 13).attr("font-weight", 700);
      box.append("text").attr("class", "t2").attr("x", 10).attr("y", 39).attr("font-size", 11.5).attr("fill", "#b7bdc6")
        .text("between the low and very high paths");
      return e;
    });
    const mid = (y(bLo) + y(bHi)) / 2;
    t(br.select(".brace")).attr("d", `M${bx},${y(bLo)} h4 V${y(bHi)} h-4`);
    br.select(".t1").text(`${(bHi - bLo).toFixed(1)}°C gap by 2081-2100`);
    // curved arrow from the box to the middle of the bracket
    t(br.select(".arrow")).attr("d", `M${w - 20},54 C ${w - 10},${(54 + y(bHi)) / 2} ${bx + 14},${y(bHi) - 30} ${bx + 6},${y(bHi) - 4}`);

    // end labels at the right edge of the visible range, nudged apart
    const endYear = Math.round(d1);
    const labels = series.filter(s => s[0] !== "historical")
      .map(([k, rows]) => ({ k, row: rows.find(d => d.year === endYear) }))
      .filter(d => d.row).map(d => ({ k: d.k, y: y(d.row.median) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 14);
    labelG.selectAll(".label").data(labels, d => d.k).join("text").attr("class", "label")
      .attr("x", w + 12).attr("font-size", 12).attr("font-weight", 600).attr("dominant-baseline", "middle")
      .attr("fill", d => textColors[d.k]).text(d => shortNames[d.k]).call(s => t(s).attr("y", d => d.y));
    styleFocus();
    zoomNote();
    if (!stageAnimating) clipRect.attr("width", stage < 2 ? x(2015) : w);
  }

  // show or hide each layer for the current story stage
  let stageAnimating = false;
  function applyStage(animate) {
    const t = s => animate ? s.transition().duration(600) : s;
    t(labelG).attr("opacity", stage >= 2 ? 1 : 0);
    t(ref).attr("opacity", stage >= 4 ? 1 : 0);
    t(crossG).attr("opacity", stage >= 4 ? 1 : 0);
    t(bracketG).attr("opacity", stage >= 5 ? 1 : 0);
    const target = stage < 2 ? x(2015) : w;
    if (animate) {
      stageAnimating = true;
      clipRect.transition("stage").duration(stage < 2 ? 700 : 2200).ease(d3.easeCubicInOut)
        .attr("width", target).on("end interrupt", () => { stageAnimating = false; });
    } else clipRect.attr("width", target);
    styleFocus();
    d3.select("#fork-tools").classed("dim", stage < 6);
    d3.select(".graphic-card").classed("locked", stage < 6);
  }
  function setStage(n, animate = true) {
    if (n === stage) return;
    stage = n;
    applyStage(animate);
  }

  // when zoomed in, say how much each path warms across the chosen years
  function zoomNote() {
    const box = d3.select("#fork-zoom-note");
    const [d0, d1] = x.domain().map(Math.round);
    if (d0 === fullDomain[0] && d1 === fullDomain[1]) { box.style("display", "none"); return; }
    const val = (k, yr) => {
      const s = yr <= 2014 ? rowsFor(state.region, "historical") : rowsFor(state.region, k);
      const r = s.find(d => d.year === yr); return r ? r.median : null;
    };
    const parts = futures.filter(k => state.active.has(k)).map(k => {
      const a = val(k, d0), b = val(k, d1);
      return a == null || b == null ? null : `<span style="color:${textColors[k]};font-weight:600">${shortNames[k]}</span> ${fmt(b - a)}°C`;
    }).filter(Boolean);
    box.style("display", null).html(`<strong>${d0} to ${d1}:</strong> warming changes by ` + parts.join(" · ") +
      ` <span class="muted">(double-click the chart or press Reset zoom to go back)</span>`);
  }

  function setCompare(r) {
    compare = r || null;
    update();
  }

  function update() {
    const keys = ["historical", ...futures].filter(k => state.active.has(k));
    series = keys.map(k => [k, rowsFor(state.region, k)]);
    cmpSeries = compare && compare !== state.region ? keys.map(k => [k, rowsFor(compare, k)]) : [];
    current = series.flatMap(s => s[1]);
    draw(true);
    detail();
    const lo = late(state.region, "ssp126"), hi = late(state.region, "ssp585");
    d3.select("#fork-note").html(
      `By the end of the century (2081-2100 average), ${pretty(state.region)} is about <strong>${fmt(lo)}°C</strong> ` +
      `warmer on the low path and <strong>${fmt(hi)}°C</strong> warmer on the very high path. Same past, very different futures.` +
      (cmpSeries.length ? ` For comparison, ${pretty(compare)} (blue lines) is about <strong>${fmt(late(compare, "ssp126"))}°C</strong> ` +
        `and <strong>${fmt(late(compare, "ssp585"))}°C</strong>.` : ""));
  }
  const reveal = () => {};
  return { update, reveal, setCompare, setStage };
}// ---------- 3. threshold timeline: median year + range across models ----------
function buildThreshold(crossing) {
  const margin = { top: 22, right: 30, bottom: 36, left: 150 };
  const { g, w, h } = makeSvg("#threshold-chart", 240, margin);
  const plotW = w - 90;
  const x = d3.scaleLinear().domain([1950, 2100]).range([0, plotW]);
  const y = d3.scaleBand().domain(futures).range([0, h]).padding(0.3);
  const neverX = w - 40;
  const cy = k => y(k) + y.bandwidth() / 2;

  g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).tickFormat(d3.format("d")));
  g.append("g").call(d3.axisLeft(y).tickFormat(k => names[k]).tickSize(0))
    .call(a => a.select(".domain").remove()).selectAll("text").attr("font-size", 12)
    .attr("fill", k => textColors[k]).attr("font-weight", 600);
  g.selectAll(".row").data(futures).join("line").attr("class", "row")
    .attr("x1", 0).attr("x2", w).attr("y1", cy).attr("y2", cy).attr("stroke", "#20262f");
  g.append("line").attr("x1", x(2015)).attr("x2", x(2015)).attr("y1", 0).attr("y2", h)
    .attr("stroke", "#5d6672").attr("stroke-dasharray", "4 4");
  g.append("line").attr("x1", plotW + 30).attr("x2", plotW + 30).attr("y1", 0).attr("y2", h).attr("stroke", "#2c333e");
  g.append("text").attr("x", neverX).attr("y", h + 24).attr("text-anchor", "middle")
    .attr("font-size", 11).attr("fill", "#8f98a3").text("not by 2100");

  // small legend: dot = median of 7 models, bar = range across models
  const lg = g.append("g").attr("transform", `translate(0,-12)`);
  lg.append("line").attr("x1", 0).attr("x2", 26).attr("stroke", "#8f98a3").attr("stroke-width", 8)
    .attr("stroke-linecap", "round").attr("opacity", 0.3);
  lg.append("circle").attr("cx", 13).attr("r", 5).attr("fill", "#8f98a3");
  lg.append("text").attr("x", 34).attr("y", 4).attr("font-size", 11).attr("fill", "#b7bdc6")
    .text("dot = middle of 7 models · bar = earliest to latest model");

  const ranges = g.append("g"), dots = g.append("g");
  const px = yr => yr == null ? neverX : x(Math.max(1950, yr));
  let rows = [];

  function compute() {
    const t = state.threshold;
    rows = futures.map(k => ({
      k,
      year: crossing(state.region, k, t),
      early: crossing(state.region, k, t, "high"),   // warmest model gets there first
      late: crossing(state.region, k, t, "low")      // coolest model gets there last (or never)
    }));
  }

  function update() {
    compute();
    const t = state.threshold;
    const rs = ranges.selectAll("line").data(rows, d => d.k).join("line")
      .attr("stroke", d => colors[d.k]).attr("stroke-width", 10).attr("stroke-linecap", "round")
      .attr("y1", d => cy(d.k)).attr("y2", d => cy(d.k));
    const sel = dots.selectAll("g.dot").data(rows, d => d.k).join(enter => {
      const e = enter.append("g").attr("class", "dot");
      e.append("circle").attr("r", 8).attr("stroke", "#161b23").attr("stroke-width", 2);
      e.append("text").attr("font-size", 12).attr("font-weight", 600).attr("dy", -13).attr("text-anchor", "middle");
      return e;
    });
    if (!revealed.threshold) {
      sel.attr("opacity", 0).attr("transform", d => `translate(${x(2015)},${cy(d.k)})`);
      rs.attr("opacity", 0).attr("x1", x(2015)).attr("x2", x(2015));
    } else {
      sel.attr("opacity", 1).transition().duration(350).attr("transform", d => `translate(${px(d.year)},${cy(d.k)})`);
      rs.attr("opacity", 0.28).transition().duration(350).attr("x1", d => px(d.early)).attr("x2", d => px(d.late));
    }
    const tip = d => `<strong>${names[d.k]}</strong><br>` +
      (d.year == null ? `Middle of the models: does not reach ${fmt(t)}°C by 2100` : `Middle of the models: ${d.year}`) +
      `<br>Range across models: ${d.early == null ? "none reach it by 2100" :
        `${d.early} to ${d.late == null ? "not by 2100" : d.late}`}`;
    sel.on("mousemove", (e, d) => showTip(e, tip(d))).on("mouseleave", hideTip);
    rs.on("mousemove", (e, d) => showTip(e, tip(d))).on("mouseleave", hideTip);
    sel.select("circle").attr("fill", d => d.year == null ? "#161b23" : colors[d.k])
      .attr("stroke", d => d.year == null ? colors[d.k] : "#161b23");
    sel.select("text").attr("fill", d => textColors[d.k]).text(d => d.year == null ? "" : d.year);

    const lo = rows[0], hi = rows[3];
    const span = d => d.early == null ? "" : ` (models range from ${d.early} to ${d.late == null ? "after 2100" : d.late})`;
    let note;
    if (hi.year == null) note = `${pretty(state.region)} does not reach ${fmt(t)}°C by 2100 on any path, using the middle of the models.`;
    else if (lo.year != null && lo.year < 2015) note = `${pretty(state.region)} had already passed ${fmt(t)}°C by ${lo.year}, before the paths split.`;
    else if (lo.year == null) note = `On the very high path, ${pretty(state.region)} reaches ${fmt(t)}°C around ${hi.year}${span(hi)}. On the low path, it never does.`;
    else note = `On the very high path, ${pretty(state.region)} reaches ${fmt(t)}°C around ${hi.year}${span(hi)}. On the low path, around ${lo.year}${span(lo)}.`;
    // the paths barely separate before the 2040s, so low thresholds look almost the same on every path
    const spread = d3.extent(rows.filter(d => d.year != null && d.year >= 2015), d => d.year);
    const allCross = rows.every(d => d.year != null && d.year >= 2015);
    if (allCross && spread[1] - spread[0] <= 10)
      note += ` At this level the four paths cross within about a decade of each other, because they have barely split yet. Try a higher level to see them pull apart.`;
    d3.select("#threshold-note").text(note);
  }
  // dots start at the 2015 split and slide out to their years; model ranges fade in after
  function reveal(animate) {
    revealed.threshold = true;
    compute();
    const sel = dots.selectAll("g.dot").data(rows, d => d.k);
    const rs = ranges.selectAll("line").data(rows, d => d.k);
    if (!animate) {
      sel.attr("opacity", 1).attr("transform", d => `translate(${px(d.year)},${cy(d.k)})`);
      rs.attr("opacity", 0.28).attr("x1", d => px(d.early)).attr("x2", d => px(d.late));
      return;
    }
    sel.transition("reveal").delay((d, i) => i * 180).duration(900).ease(d3.easeCubicOut)
      .attr("opacity", 1).attr("transform", d => `translate(${px(d.year)},${cy(d.k)})`);
    rs.attr("x1", d => px(d.year)).attr("x2", d => px(d.year))
      .transition("reveal").delay((d, i) => 900 + i * 120).duration(700)
      .attr("opacity", 0.28).attr("x1", d => px(d.early)).attr("x2", d => px(d.late));
  }
  return { update, reveal };
}
// ---------- 4. the choice: each region's end-of-century warming under the selected paths ----------
function buildCost(regions, late) {
  const all = regions.map(r => {
    const v = {};
    futures.forEach(k => { v[k] = late(r, k); });
    return { region: r, v };
  });
  const xMax = d3.max(all, d => d3.max(futures, k => d.v[k]));
  const shown = new Set(["ssp126", "ssp585"]);   // paths drawn on this chart
  let showAll = false;

  d3.select("#cost-toggles").selectAll("button").data(futures).join("button")
    .attr("class", d => "toggle" + (shown.has(d) ? " on" : "")).style("--c", d => colors[d]).text(d => names[d])
    .on("click", (e, d) => {
      if (shown.has(d) && shown.size === 1) return;    // keep at least one path on
      shown.has(d) ? shown.delete(d) : shown.add(d);
      d3.select(e.currentTarget).classed("on", shown.has(d));
      draw(false);
    });

  const btn = d3.select("#cost-toggle").on("click", () => {
    showAll = !showAll;
    btn.text(showAll ? "Show fewer regions" : `Show all ${all.length} regions`);
    draw(false);
  });

  const keys = () => futures.filter(k => shown.has(k));
  // spread between the coolest and warmest selected path (or the value itself if only one is on)
  const spread = d => {
    const vals = keys().map(k => d.v[k]);
    return vals.length > 1 ? d3.max(vals) - d3.min(vals) : vals[0];
  };

  // short view: the 5 largest, the 5 smallest, and the reader's region if it isn't already there
  function rowsToShow() {
    const sorted = [...all].sort((a, b) => spread(b) - spread(a));
    if (showAll) return sorted;
    const top = sorted.slice(0, 5), bottom = sorted.slice(-5);
    const mine = sorted.find(d => d.region === state.region);
    const rows = [...top];
    if (!top.includes(mine) && !bottom.includes(mine)) rows.push({ sep: "a" }, mine, { sep: "b" });
    else rows.push({ sep: "a" });
    return rows.concat(bottom);
  }

  function draw(animate) {
    d3.select("#cost").selectAll("svg").remove();
    const ks = keys(), multi = ks.length > 1;
    const rows = rowsToShow();
    const rowH = showAll ? 18 : 30, font = showAll ? 11 : 13, r = showAll ? 4.5 : 6;
    const margin = { top: 34, right: 90, bottom: 36, left: showAll ? 190 : 220 };
    const { g, w, h } = makeSvg("#cost", rows.length * rowH + margin.top + margin.bottom, margin);
    const x = d3.scaleLinear().domain([0, xMax]).nice().range([0, w]);
    const ypos = i => i * rowH + rowH / 2;

    g.append("g").attr("transform", `translate(0,${h})`).call(d3.axisBottom(x).tickFormat(d => `+${d}°C`));
    g.append("g").selectAll("line").data(x.ticks()).join("line")
      .attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", 0).attr("y2", h).attr("stroke", "#1f252e");
    g.append("text").attr("x", w / 2).attr("y", h + 32).attr("text-anchor", "middle").attr("font-size", 12)
      .attr("fill", "#b7bdc6").text("Average warming in 2081-2100 vs 1850-1900");

    const lg = g.append("g").attr("transform", "translate(0,-22)");
    ks.forEach((k, i) => {
      lg.append("circle").attr("cx", i * 120 + 6).attr("r", 6).attr("fill", colors[k]);
      lg.append("text").attr("x", i * 120 + 16).attr("y", 4).attr("font-size", 12).text(shortNames[k] + " path");
    });
    lg.append("text").attr("x", w + 10).attr("y", 4).attr("font-size", 11).attr("fill", "#8f98a3").text(multi ? "spread" : "warming");

    const row = g.selectAll(".row").data(rows).join("g").attr("class", "row")
      .attr("transform", (d, i) => `translate(0,${ypos(i)})`);
    row.filter(d => d.sep).append("text").attr("x", -10).attr("text-anchor", "end").attr("dy", 4)
      .attr("font-size", 14).attr("fill", "#5d6672").text("···");

    const real = row.filter(d => !d.sep);
    const isMine = d => d.region === state.region;
    const lo = d => d3.min(ks, k => d.v[k]), hi = d => d3.max(ks, k => d.v[k]);
    real.append("rect").attr("x", -margin.left).attr("y", -rowH / 2).attr("width", w + margin.left + margin.right)
      .attr("height", rowH).attr("fill", d => isMine(d) ? "rgba(255,77,100,0.14)" : "transparent")
      .on("mousemove", (e, d) => showTip(e, `<strong>${pretty(d.region)}</strong><br>` + futures.map(k =>
        `<span class="dot" style="background:${colors[k]};opacity:${shown.has(k) ? 1 : 0.35}"></span>` +
        `${names[k]}: ${fmt(d.v[k])}°C`).join("<br>")))
      .on("mouseleave", hideTip);
    real.append("text").attr("x", -10).attr("dy", 4).attr("text-anchor", "end").attr("font-size", font)
      .attr("font-weight", d => isMine(d) ? 700 : 400).attr("fill", d => isMine(d) ? "#ff8a99" : "#d5d9de")
      .text(d => pretty(d.region)).style("pointer-events", "none");

    const grow = animate && !revealed.cost;
    const line = real.append("line").attr("x1", d => x(lo(d))).attr("x2", d => grow ? x(lo(d)) : x(hi(d)))
      .attr("stroke", d => isMine(d) ? "#ff8a99" : "#4a525e").attr("stroke-width", showAll ? 2 : 3)
      .style("pointer-events", "none");
    const dots = real.selectAll("circle").data((d, i) => ks.map(k => ({ k, val: d.v[k], lo: lo(d), i }))).join("circle")
      .attr("r", r).attr("fill", d => colors[d.k]).attr("stroke", "#161b23").attr("stroke-width", 1)
      .attr("cx", d => grow ? x(d.lo) : x(d.val)).attr("opacity", d => grow && d.val !== d.lo ? 0 : 1)
      .style("pointer-events", "none");
    const val = real.append("text").attr("x", w + 10).attr("dy", 4).attr("font-size", font)
      .attr("font-weight", d => isMine(d) ? 700 : 400).attr("fill", d => isMine(d) ? "#ff8a99" : "#8f98a3")
      .attr("opacity", grow ? 0 : 1).text(d => multi ? `${spread(d).toFixed(1)}°C` : `${fmt(spread(d))}°C`)
      .style("pointer-events", "none");

    if (!revealed.cost && !animate) {   // not on screen yet: wait for the scroll reveal
      line.attr("x2", d => x(lo(d))); dots.attr("cx", d => x(d.lo)).attr("opacity", d => d.val === d.lo ? 1 : 0);
      val.attr("opacity", 0);
    }
    if (grow) {
      revealed.cost = true;
      line.transition().delay((d, i) => i * 60).duration(800).ease(d3.easeCubicOut).attr("x2", d => x(hi(d)));
      dots.transition().delay(d => d.i * 60).duration(800)
        .ease(d3.easeCubicOut).attr("cx", d => x(d.val)).attr("opacity", 1);
      val.transition().delay((d, i) => i * 60 + 600).duration(300).attr("opacity", 1);
    }
  }

  const update = () => draw(false);
  // lines stretch from the coolest selected path to the warmest, row by row
  function reveal(animate) {
    if (!animate) { revealed.cost = true; draw(false); return; }
    draw(true);
  }
  return { update, reveal };
}

// ---------- animated climate scenes behind the text-only sections ----------
// Plain canvas drawing (no plotting library). Each scene only animates while it is on screen,
// restarts its story when it comes back into view, and the site's highlight colors follow it.
(function () {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const ease = p => { p = clamp01(p); return p * p * (3 - 2 * p); };
  // 0 -> 1 over most of the loop, hold, then ease back to 0 so the loop restarts smoothly
  const story = (t, P) => { const p = (t / P) % 1; return p < 0.72 ? ease(p / 0.72) : p < 0.86 ? 1 : 1 - ease((p - 0.86) / 0.14); };

  // ---------- color palettes, one per scene ----------
  const palettes = {
    fire:   { a: "#ff6b4a", g1: "#fdae61", g2: "#e5394f" },
    flood:  { a: "#58b7ff", g1: "#a6dcff", g2: "#2f7fe0" },
    forest: { a: "#5fd38d", g1: "#c8f08e", g2: "#2fa86a" },
    ice:    { a: "#8fdcff", g1: "#eaf8ff", g2: "#62b3ee" },
    heat:   { a: "#ffb347", g1: "#ffe08a", g2: "#ff7a3d" },
    reef:   { a: "#3fd6c6", g1: "#a7f3ea", g2: "#ff7f6e" }
  };
  let currentPalette = null;
  function setPalette(key) {
    if (!palettes[key] || key === currentPalette) return;
    currentPalette = key;
    const p = palettes[key], s = document.documentElement.style;
    s.setProperty("--accent", p.a); s.setProperty("--g1", p.g1); s.setProperty("--g2", p.g2);
  }

  // shared state (declared up front so scenes can use it from their first frame)
  let owner = null, splitIdx = 0, heroK = 0;
  const heroEl = document.querySelector(".hero");
  const splitLo = document.querySelector(".split-labels .lo-label b");
  const splitHi = document.querySelector(".split-labels .hi-label b");

  // ---------- shared drawing helpers ----------
  function offscreen(w, h) { const cv = document.createElement("canvas"); cv.width = Math.ceil(w); cv.height = Math.ceil(h); return [cv, cv.getContext("2d")]; }
  // a wide pine: three stacked triangles plus a short trunk, base at (0, 0)
  function pine(c, hgt, wd, sway, fill, trunk) {
    if (trunk) { c.fillStyle = trunk; c.fillRect(-wd * 0.06, -hgt * 0.1, wd * 0.12, hgt * 0.1); }
    c.fillStyle = fill; c.beginPath();
    for (let k = 0; k < 3; k++) {
      const y0 = -hgt * (0.08 + k * 0.27), y1 = -hgt * (0.5 + k * 0.25), half = wd * (1 - k * 0.24) / 2;
      c.moveTo(-half, y0); c.lineTo(sway * (k + 1) / 3, y1); c.lineTo(half, y0); c.closePath();
    }
    c.fill();
  }
  function makeTrees(w, n, hMin, hMax) {
    return d3.range(n).map(i => {
      const hgt = rand(hMin, hMax);
      return { x: (i + rand(0.1, 0.9)) * w / n, hgt, wd: hgt * rand(0.55, 0.68), ph: rand(0, TAU), th: rand(0.05, 0.62), dir: Math.random() < 0.5 ? -1 : 1 };
    });
  }
  function hillBand(c, w, y, amp, seed, fill, h) {
    c.fillStyle = fill; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 10) c.lineTo(x, y - amp * (0.5 + 0.5 * Math.sin(x * 0.006 + seed) * Math.cos(x * 0.0023 + seed * 2)));
    c.lineTo(w, h); c.closePath(); c.fill();
  }
  function flame(c, x, base, fw, fh, t, s) {
    const H = fh * (0.82 + 0.12 * Math.sin(t * 9 + s) + 0.08 * Math.sin(t * 17 + s * 2.3));
    const sway = Math.sin(t * 3.2 + s) * fw * 0.3;
    const g = c.createLinearGradient(0, base, 0, base - H);
    g.addColorStop(0, "rgba(255,210,120,0.85)"); g.addColorStop(0.3, "rgba(255,140,40,0.75)");
    g.addColorStop(0.7, "rgba(220,55,25,0.45)"); g.addColorStop(1, "rgba(160,20,10,0)");
    c.fillStyle = g; c.beginPath();
    c.moveTo(x - fw / 2, base);
    c.bezierCurveTo(x - fw * 0.65, base - H * 0.45, x + sway - fw * 0.2, base - H * 0.72, x + sway, base - H);
    c.bezierCurveTo(x + sway + fw * 0.2, base - H * 0.72, x + fw * 0.65, base - H * 0.45, x + fw / 2, base);
    c.fill();
  }

  // ---------- scenes: make(w, h, opts) returns draw(ctx, t, dt); t restarts at 0 when the scene appears ----------
  const scenes = {
    // burning forest: charred pines, flames, smoke, embers
    fire(w, h) {
      const ground = h * 0.9;
      const back = makeTrees(w, Math.round(w / 34), h * 0.14, h * 0.22);
      const front = makeTrees(w, Math.round(w / 55), h * 0.18, h * 0.3);
      const flames = front.flatMap(tr => [
        { x: tr.x, fw: tr.wd * 0.9, fh: tr.hgt * rand(0.8, 1.25), s: rand(0, 99) },
        { x: tr.x + rand(-20, 20), fw: tr.wd * 0.5, fh: tr.hgt * rand(0.4, 0.7), s: rand(0, 99) }
      ]);
      const smoke = d3.range(26).map(() => ({ x: rand(0, w), y: rand(h * 0.1, ground), r: rand(30, 90), vy: rand(12, 26), a: rand(0.05, 0.11) }));
      const embers = d3.range(Math.round(w / 10)).map(() => ({ x: rand(0, w), y: rand(0, h), r: rand(0.8, 2.4), vy: rand(30, 80), ph: rand(0, TAU), hue: rand(14, 45) }));
      return (c, t, dt) => {
        const sky = c.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "rgba(60,15,10,0.15)"); sky.addColorStop(0.6, "rgba(170,50,20,0.35)"); sky.addColorStop(1, "rgba(255,120,40,0.55)");
        c.fillStyle = sky; c.fillRect(0, 0, w, h);
        smoke.forEach(s => {
          s.y -= s.vy * dt; s.x += 8 * dt; s.r += 4 * dt;
          if (s.y + s.r < 0) { s.y = ground; s.x = rand(0, w); s.r = rand(30, 60); }
          const g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
          g.addColorStop(0, `rgba(70,55,55,${s.a})`); g.addColorStop(1, "rgba(70,55,55,0)");
          c.fillStyle = g; c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
        });
        back.forEach(tr => { c.save(); c.translate(tr.x, ground - 4); pine(c, tr.hgt, tr.wd, 0, "rgba(90,25,15,0.85)"); c.restore(); });
        front.forEach(tr => { c.save(); c.translate(tr.x, ground); pine(c, tr.hgt, tr.wd, Math.sin(t * 2 + tr.ph) * 2, "rgba(18,8,6,0.97)", "rgba(18,8,6,1)"); c.restore(); });
        flames.forEach(f => flame(c, f.x, ground, f.fw, f.fh, t, f.s));
        c.globalCompositeOperation = "lighter";
        const gl = c.createLinearGradient(0, ground - h * 0.25, 0, ground);
        gl.addColorStop(0, "rgba(255,110,30,0)"); gl.addColorStop(1, "rgba(255,110,30,0.18)");
        c.fillStyle = gl; c.fillRect(0, ground - h * 0.25, w, h * 0.25);
        embers.forEach(e => {
          e.y -= e.vy * dt; e.x += Math.sin(t * 1.5 + e.ph) * 0.7 + 10 * dt;
          if (e.y < -10) { e.y = ground; e.x = rand(0, w); }
          c.fillStyle = `hsla(${e.hue},100%,62%,${0.35 + 0.5 * Math.abs(Math.sin(t * 5 + e.ph))})`;
          c.beginPath(); c.arc(e.x, e.y, e.r, 0, TAU); c.fill();
        });
        c.globalCompositeOperation = "source-over";
        c.fillStyle = "rgba(15,6,4,0.95)"; c.fillRect(0, ground, w, h - ground);
      };
    },

    // coastal town behind a sea wall; in the rising version the sea climbs to the doorsteps
    flood(w, h, opts = {}) {
      const calm = !!opts.calm, P = opts.period || 16;
      const ground = h * 0.8, wallH = h * 0.05;
      const base = ground + h * 0.1, top = ground - h * 0.022;   // sea level then vs. at its highest
      const blds = []; let x = -10;
      while (x < w + 10) {
        const house = Math.random() < 0.6, bw = house ? rand(48, 70) : rand(40, 64), bh = house ? rand(36, 54) : rand(70, 140);
        const wins = [];
        for (let wy = 10; wy < bh - 12; wy += 16) for (let wx = 8; wx < bw - 10; wx += 14) if (Math.random() < 0.45) wins.push([wx, wy]);
        blds.push({ x, bw, bh, house, wins, roof: rand(16, 26) }); x += bw + rand(4, 22);
      }
      const lamps = d3.range(Math.round(w / 140)).map(i => (i + 0.5) * 140);
      const drops = d3.range(Math.round(w / 9)).map(() => ({ x: rand(0, w * 1.2), y: rand(-h, h), l: rand(10, 20), v: rand(500, 750) }));
      const spray = [];
      const wave = (x, t, k) => Math.sin(x * 0.02 + t * 1.6) * k + Math.sin(x * 0.05 - t * 2.3) * k * 0.5;
      return (c, t, dt) => {
        const sky = c.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, calm ? "rgba(40,80,120,0.12)" : "rgba(40,55,80,0.3)"); sky.addColorStop(1, calm ? "rgba(70,120,170,0.28)" : "rgba(50,80,115,0.35)");
        c.fillStyle = sky; c.fillRect(0, 0, w, h);
        blds.forEach(b => {
          const tp = ground - b.bh;
          c.fillStyle = "rgba(24,31,44,0.98)"; c.fillRect(b.x, tp, b.bw, b.bh);
          if (b.house) { c.beginPath(); c.moveTo(b.x - 4, tp); c.lineTo(b.x + b.bw / 2, tp - b.roof); c.lineTo(b.x + b.bw + 4, tp); c.fill(); }
          c.fillStyle = "rgba(255,206,120,0.85)"; b.wins.forEach(([wx, wy]) => c.fillRect(b.x + wx, tp + wy, 6, 8));
        });
        // promenade + sea wall
        c.fillStyle = "rgba(60,66,76,1)"; c.fillRect(0, ground, w, wallH);
        c.fillStyle = "rgba(95,102,114,1)"; c.fillRect(0, ground, w, 3);
        c.strokeStyle = "rgba(40,45,54,1)"; c.lineWidth = 1; c.beginPath();
        for (let bx = 0; bx < w; bx += 26) { c.moveTo(bx, ground + 3); c.lineTo(bx, ground + wallH); } c.stroke();
        lamps.forEach(lx => {
          c.fillStyle = "rgba(30,35,44,1)"; c.fillRect(lx - 1.5, ground - 34, 3, 34);
          c.fillStyle = "rgba(255,214,140,0.9)"; c.beginPath(); c.arc(lx, ground - 36, 3.5, 0, TAU); c.fill();
          const g = c.createRadialGradient(lx, ground - 36, 0, lx, ground - 36, 26); g.addColorStop(0, "rgba(255,214,140,0.25)"); g.addColorStop(1, "rgba(255,214,140,0)");
          c.fillStyle = g; c.fillRect(lx - 26, ground - 62, 52, 52);
        });
        const rise = calm ? 0 : opts.once ? ease(t / opts.once) : story(t, P);
        const level = base - rise * (base - top);
        // old sea-level line + tide gauge
        if (!calm) {
          c.setLineDash([6, 6]); c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 1;
          c.beginPath(); c.moveTo(0, base); c.lineTo(w, base); c.stroke(); c.setLineDash([]);
          c.fillStyle = "rgba(255,255,255,0.6)"; c.font = "600 11px Inter, sans-serif"; c.fillText("SEA LEVEL TODAY", w * 0.12 + 14, base - 6);
          const gx = w * 0.12;
          c.fillStyle = "rgba(230,230,230,0.9)"; c.fillRect(gx - 3, top - h * 0.05, 6, h - top + h * 0.05);
          for (let k = 0; k < 12; k++) { const ty = top - h * 0.05 + k * h * 0.02; c.fillStyle = k % 2 ? "rgba(200,40,40,0.9)" : "rgba(240,240,240,0.95)"; c.fillRect(gx - 3, ty, 6, h * 0.02); }
        }
        // sea
        const sea = c.createLinearGradient(0, level, 0, h);
        sea.addColorStop(0, "rgba(60,125,170,0.82)"); sea.addColorStop(1, "rgba(12,38,68,0.96)");
        c.fillStyle = sea; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 6) c.lineTo(x, level + wave(x, t, calm ? 2 : 4));
        c.lineTo(w, h); c.closePath(); c.fill();
        c.strokeStyle = "rgba(200,230,255,0.45)"; c.lineWidth = 1.3; c.beginPath();
        for (let x = 0; x <= w; x += 6) c.lineTo(x, level + wave(x, t, calm ? 2 : 4)); c.stroke();
        if (!calm) {
          if (level < ground + wallH * 1.2 && Math.random() < 30 * dt) spray.push({ x: rand(0, w), y: ground + 2, vx: rand(-20, 20), vy: rand(-90, -40), life: 1 });
          c.fillStyle = "rgba(220,240,255,0.7)";
          for (let i = spray.length - 1; i >= 0; i--) {
            const s = spray[i]; s.vy += 200 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.2;
            if (s.life <= 0) { spray.splice(i, 1); continue; }
            c.globalAlpha *= 1; c.beginPath(); c.arc(s.x, s.y, 1.5, 0, TAU); c.fill();
          }
          c.strokeStyle = "rgba(170,200,240,0.25)"; c.lineWidth = 1; c.beginPath();
          drops.forEach(d => {
            d.y += d.v * dt; d.x -= d.v * dt * 0.2;
            if (d.y > level) { d.y = rand(-60, 0); d.x = rand(0, w * 1.2); }
            c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * 0.2, d.y - d.l);
          });
          c.stroke();
        }
      };
    },

    // pine forest; trees are cut down one by one (stumps left), then it regrows
    forest(w, h, opts = {}) {
      const shrink = opts.shrink !== false, P = opts.period || 16, ground = h * 0.9;
      const layers = [
        { trees: makeTrees(w, Math.round(w / 46), h * 0.15, h * 0.22), col: "rgba(60,130,95,0.6)", band: "rgba(28,62,44,1)", y: ground - 16, amp: 10, seed: 1 },
        { trees: makeTrees(w, Math.round(w / 52), h * 0.2, h * 0.3), col: "rgba(38,100,70,0.9)", band: "rgba(22,50,36,1)", y: ground - 6, amp: 6, seed: 3 },
        { trees: makeTrees(w, Math.round(w / 64), h * 0.26, h * 0.38), col: "rgba(18,58,42,1)", band: "rgba(16,36,26,1)", y: ground, amp: 3, seed: 5 }
      ];
      // each tree stands exactly on its own band of ground
      const bandY = (L, x) => L.y - L.amp * (0.5 + 0.5 * Math.sin(x * 0.006 + L.seed) * Math.cos(x * 0.0023 + L.seed * 2));
      const flies = d3.range(36).map(() => ({ x: rand(0, w), y: rand(h * 0.35, ground), ph: rand(0, TAU), s: rand(0.3, 0.9) }));
      return (c, t) => {
        const sky = c.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "rgba(20,50,45,0.15)"); sky.addColorStop(1, "rgba(40,110,80,0.35)");
        c.fillStyle = sky; c.fillRect(0, 0, w, h);
        const p = shrink ? (t / P) % 1 : 0;
        let standing = 0, total = 0;
        layers.forEach(L => {
          L.trees.forEach(tr => {
            total++;
            const by = bandY(L, tr.x) + 2, sway = Math.sin(t * 0.8 + tr.ph) * 2.5;
            c.save(); c.translate(tr.x, by);
            if (!shrink || p < tr.th) { pine(c, tr.hgt, tr.wd, sway, L.col, "rgba(60,40,25,0.9)"); standing++; }
            else if (p < tr.th + 0.05) {                       // falling over, pivoting at the stump
              const f = ease((p - tr.th) / 0.05);
              c.save(); c.rotate(tr.dir * f * Math.PI / 2.1); c.globalAlpha *= 1 - f * 0.85;
              pine(c, tr.hgt, tr.wd, 0, L.col, "rgba(60,40,25,0.9)"); c.restore();
              c.fillStyle = "rgba(78,54,34,1)"; c.fillRect(-tr.wd * 0.05, -5, tr.wd * 0.1, 5);
            } else if (p > 0.86) {                              // regrowing from the stump
              const g = ease((p - 0.86) / 0.14); c.scale(g, g);
              pine(c, tr.hgt, tr.wd, sway, L.col, "rgba(60,40,25,0.9)");
            } else {                                            // stump
              c.fillStyle = "rgba(78,54,34,1)"; c.fillRect(-tr.wd * 0.05, -5, tr.wd * 0.1, 5);
              c.fillStyle = "rgba(140,108,72,0.9)"; c.beginPath(); c.ellipse(0, -5, tr.wd * 0.05, 1.2, 0, 0, TAU); c.fill();
            }
            c.restore();
          });
          hillBand(c, w, L.y, L.amp, L.seed, L.band, h);
        });
        const alive = standing / total;
        c.globalCompositeOperation = "lighter";
        flies.forEach((f, i) => {
          if (i / flies.length > alive + 0.1) return;
          const x = f.x + Math.sin(t * f.s + f.ph) * 30, y = f.y + Math.cos(t * f.s * 1.3 + f.ph) * 20;
          c.fillStyle = `rgba(190,255,150,${0.25 + 0.5 * Math.max(0, Math.sin(t * 1.5 + f.ph))})`;
          c.beginPath(); c.arc(x, y, 1.8, 0, TAU); c.fill();
        });
        c.globalCompositeOperation = "source-over";
      };
    },

    // glacier wall + faceted icebergs; in the melting version chunks calve off and bergs crack and split apart
    ice(w, h, opts = {}) {
      const melt = opts.melt !== false, sea = h * 0.74;
      // glacier wall in the back
      const wallTop = []; for (let x = -20; x <= w + 40; x += rand(18, 40)) wallTop.push([x, sea - h * rand(0.13, 0.17)]);
      const crev = d3.range(Math.round(w / 22)).map(() => { const x = rand(0, w); return { x, y0: rand(0, 0.3), y1: rand(0.45, 1), jx: rand(-4, 4) }; });
      const wallY = x => { for (let i = 1; i < wallTop.length; i++) if (wallTop[i][0] >= x) { const [x0, y0] = wallTop[i - 1], [x1, y1] = wallTop[i]; return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return sea - h * 0.15; };
      const makeBerg = x => {
        const W = rand(150, 240), n = 7, top = [];
        for (let i = 1; i < n; i++) top.push([-W / 2 + (W * i) / n + rand(-7, 7), -W * rand(0.16, 0.42)]);
        const peak = top.reduce((p, q) => (q[1] < p[1] ? q : p));
        // a jagged crack from the top to the waterline, roughly through the middle
        const cx0 = rand(-W * 0.12, W * 0.12), crack = [];
        const all = [[-W / 2, 0], ...top, [W / 2, 0]];
        let yTop = -W * 0.2;
        for (let i = 1; i < all.length; i++) if (all[i][0] >= cx0) { const [x0, y0] = all[i - 1], [x1, y1] = all[i]; yTop = y0 + (y1 - y0) * (cx0 - x0) / (x1 - x0) + 3; break; }
        for (let k = 0; k <= 6; k++) crack.push([cx0 + (k ? rand(-W * 0.05, W * 0.05) : 0), yTop + (k / 6) * (-yTop - 1)]);
        const crevs = d3.range(3).map(() => { const tx = rand(-W * 0.35, W * 0.35); return [tx, rand(0.2, 0.6)]; });
        return { x, W, top, peak, crack, crevs, ph: rand(0, TAU), v: rand(10, 16) };
      };
      const bergs = d3.range(3).map(i => makeBerg((i + 0.5) * (w + 260) / 3 - 130));
      const drips = [], ripples = [], chunks = [];
      let nextCalve = opts.once ? 0.3 : 1.5;

      function body(c, b, t) {
        const half = b.W / 2, pts = [[-half, 0], ...b.top, [half, 0]];
        // underwater mass
        c.beginPath(); c.moveTo(-half * 1.15, 0); b.top.forEach(([x, y]) => c.lineTo(x * 1.25, -y * 1.6)); c.lineTo(half * 1.15, 0); c.closePath();
        c.fillStyle = "rgba(120,200,230,0.18)"; c.fill();
        // base body
        c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath();
        const bg = c.createLinearGradient(0, b.peak[1], 0, 0);
        bg.addColorStop(0, "rgba(246,252,255,0.98)"); bg.addColorStop(1, "rgba(170,212,238,0.96)");
        c.fillStyle = bg; c.fill();
        // facets: each strip under a top edge is shaded by which way it faces
        for (let i = 0; i < pts.length - 1; i++) {
          const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], slope = (y1 - y0) / Math.max(1, x1 - x0);
          c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x1 - (x1 - x0) * 0.15, 0); c.lineTo(x0 + (x1 - x0) * 0.1, 0); c.closePath();
          c.fillStyle = slope > 0 ? `rgba(60,120,175,${Math.min(0.45, 0.12 + slope * 0.35)})` : `rgba(255,255,255,${Math.min(0.35, -slope * 0.3)})`;
          c.fill();
        }
        // blue crevasses
        c.strokeStyle = "rgba(60,130,190,0.55)"; c.lineWidth = 1.2;
        b.crevs.forEach(([tx, len]) => { const ty = d3.min(b.top, p => Math.abs(p[0] - tx) < b.W * 0.12 ? p[1] : 0) * 0.85; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx + 3, ty * (1 - len)); c.lineTo(tx - 2, ty * (1 - len * 1.4)); c.stroke(); });
        // snow rim and waterline foam
        c.strokeStyle = "rgba(255,255,255,0.95)"; c.lineWidth = 1.8;
        c.beginPath(); pts.slice(0, -1).forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
        c.strokeStyle = "rgba(230,245,255,0.7)"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-half, -1); c.lineTo(half, -1); c.stroke();
      }

      return (c, t, dt) => {
        const sky = c.createLinearGradient(0, 0, 0, sea);
        sky.addColorStop(0, "rgba(80,140,190,0.1)"); sky.addColorStop(1, "rgba(140,200,235,0.3)");
        c.fillStyle = sky; c.fillRect(0, 0, w, sea);
        // glacier wall
        c.beginPath(); c.moveTo(-20, sea); wallTop.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(w + 40, sea); c.closePath();
        const wg = c.createLinearGradient(0, sea - h * 0.17, 0, sea);
        wg.addColorStop(0, "rgba(225,242,252,0.6)"); wg.addColorStop(1, "rgba(110,170,215,0.55)");
        c.fillStyle = wg; c.fill();
        c.strokeStyle = "rgba(255,255,255,0.6)"; c.lineWidth = 1.2; c.beginPath(); wallTop.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
        c.strokeStyle = "rgba(55,115,170,0.45)"; c.lineWidth = 1;
        crev.forEach(cv => { const yt = wallY(cv.x), H = sea - yt; c.beginPath(); c.moveTo(cv.x, yt + H * cv.y0); c.lineTo(cv.x + cv.jx, yt + H * (cv.y0 + cv.y1) / 2); c.lineTo(cv.x, yt + H * cv.y1); c.stroke(); });
        // calving chunks fall off the wall
        if (melt) {
          nextCalve -= dt;
          if (nextCalve <= 0) {
            nextCalve = opts.once ? rand(0.5, 1) : rand(2.5, 4.5);
            const x = rand(w * 0.05, w * 0.95), yt = wallY(x), cw = rand(16, 30);
            chunks.push({ x, y: yt + 4, w: cw, h: rand(18, 34), vy: 0, rot: 0, vr: rand(-1.2, 1.2) });
          }
          for (let i = chunks.length - 1; i >= 0; i--) {
            const k = chunks[i]; k.vy += 220 * dt; k.y += k.vy * dt; k.rot += k.vr * dt;
            if (k.y > sea) {
              for (let j = 0; j < 14; j++) drips.push({ x: k.x + rand(-k.w, k.w) * 0.5, y: sea - 2, vy: rand(-140, -60), vx: rand(-40, 40) });
              ripples.push({ x: k.x, r: 2, big: true }); chunks.splice(i, 1); continue;
            }
            c.save(); c.translate(k.x, k.y); c.rotate(k.rot);
            c.fillStyle = "rgba(230,245,255,0.95)"; c.fillRect(-k.w / 2, -k.h / 2, k.w, k.h);
            c.fillStyle = "rgba(70,130,185,0.4)"; c.fillRect(k.w * 0.1, -k.h / 2, k.w * 0.4, k.h);
            c.restore();
          }
        }
        const sg = c.createLinearGradient(0, sea, 0, h);
        sg.addColorStop(0, "rgba(40,100,150,0.85)"); sg.addColorStop(1, "rgba(10,35,60,0.95)");
        c.fillStyle = sg; c.fillRect(0, sea, w, h - sea);
        bergs.forEach((b, i) => {
          if (melt && !opts.once) { b.x -= b.v * dt; if (b.x < -b.W * 1.3) bergs[i] = b = makeBerg(w + b.W); }
          const s = !melt ? 1 : opts.once ? 1 - 0.6 * ease(t / opts.once - i * 0.08) : 0.4 + 0.6 * clamp01((b.x + b.W) / (w + b.W * 2));
          const bob = Math.sin(t * 0.9 + b.ph) * 2;
          c.save(); c.translate(b.x, sea + bob); c.scale(s, s);
          const crackShow = melt ? clamp01((0.97 - s) / 0.12) : 0, split = melt ? ease((0.84 - s) / 0.2) : 0;
          if (split <= 0) {
            body(c, b, t);
            if (crackShow > 0) {   // crack spreads down from the top
              const n = Math.max(1, Math.round(crackShow * (b.crack.length - 1)));
              c.strokeStyle = "rgba(25,70,120,0.85)"; c.lineWidth = 1.6;
              c.beginPath(); b.crack.slice(0, n + 1).forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
            }
          } else {
            const gap = split * b.W * 0.26, tilt = split * 0.2;
            [-1, 1].forEach(side => {
              c.save();
              c.beginPath(); c.moveTo(side * b.W * 2, -b.W * 2); c.lineTo(b.crack[0][0], -b.W * 2);
              b.crack.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(b.crack[b.crack.length - 1][0], b.W * 2); c.lineTo(side * b.W * 2, b.W * 2); c.closePath(); c.clip();
              c.translate(side * gap, split * 3); c.rotate(side * tilt);
              body(c, b, t);
              c.strokeStyle = "rgba(120,185,230,0.9)"; c.lineWidth = 2;   // freshly exposed blue ice along the break
              c.beginPath(); b.crack.forEach(([x, y], k) => k ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
              c.restore();
            });
          }
          c.restore();
          if (melt && Math.random() < 3 * dt) drips.push({ x: b.x + rand(-b.W / 2, b.W / 2) * s, y: sea - rand(4, 30) * s, vy: 0, vx: 0 });
        });
        c.strokeStyle = "rgba(200,235,255,0.5)"; c.lineWidth = 1.2; c.beginPath();
        for (let x = 0; x <= w; x += 6) c.lineTo(x, sea + Math.sin(x * 0.03 + t * 1.2) * 1.5);
        c.stroke();
        c.fillStyle = "rgba(210,240,255,0.9)";
        for (let i = drips.length - 1; i >= 0; i--) {
          const d = drips[i]; d.vy += 300 * dt; d.y += d.vy * dt; d.x += (d.vx || 0) * dt;
          if (d.y >= sea && d.vy > 0) { if (Math.random() < 0.5) ripples.push({ x: d.x, r: 1 }); drips.splice(i, 1); continue; }
          c.beginPath(); c.arc(d.x, d.y, 1.6, 0, TAU); c.fill();
        }
        c.lineWidth = 1;
        for (let i = ripples.length - 1; i >= 0; i--) {
          const r = ripples[i], max = r.big ? 40 : 14; r.r += (r.big ? 30 : 18) * dt;
          if (r.r > max) { ripples.splice(i, 1); continue; }
          c.strokeStyle = `rgba(200,235,255,${0.6 * (1 - r.r / max)})`;
          c.beginPath(); c.ellipse(r.x, sea + 2, r.r, r.r * 0.3, 0, 0, TAU); c.stroke();
        }
      };
    },

    // drought: cracked, textured dirt and a rolling tumbleweed. calm version: a green meadow
    heat(w, h, opts = {}) {
      const calm = !!opts.calm, horizon = h * 0.72;
      // static ground painted once
      const [bg, g] = offscreen(w, h);
      // distant hills
      g.fillStyle = calm ? "rgba(50,100,70,0.55)" : "rgba(120,70,40,0.5)"; g.beginPath(); g.moveTo(0, horizon);
      for (let x = 0; x <= w; x += 12) g.lineTo(x, horizon - h * 0.05 - Math.abs(Math.sin(x * 0.004 + 1)) * h * 0.06 - (Math.sin(x * 0.02) > 0.92 ? h * 0.03 : 0));
      g.lineTo(w, horizon); g.closePath(); g.fill();
      const dirt = g.createLinearGradient(0, horizon, 0, h);
      if (calm) { dirt.addColorStop(0, "rgba(60,120,70,1)"); dirt.addColorStop(1, "rgba(25,60,35,1)"); }
      else { dirt.addColorStop(0, "rgba(150,100,62,1)"); dirt.addColorStop(1, "rgba(72,42,24,1)"); }
      g.fillStyle = dirt; g.fillRect(0, horizon, w, h - horizon);
      if (!calm) {
        // soft shading patches
        for (let i = 0; i < 22; i++) {
          const px = rand(0, w), py = rand(horizon, h), r = rand(60, 180);
          const sh = g.createRadialGradient(px, py, 0, px, py, r);
          sh.addColorStop(0, Math.random() < 0.55 ? "rgba(40,20,8,0.22)" : "rgba(255,210,150,0.07)"); sh.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = sh; g.fillRect(px - r, py - r, r * 2, r * 2);
        }
        // a few barely-there cracks
        g.strokeStyle = "rgba(35,18,8,0.28)"; g.lineWidth = 1;
        for (let i = 0; i < Math.round(w / 120); i++) {
          let x = rand(0, w), y = rand(horizon + 15, h - 10);
          g.beginPath(); g.moveTo(x, y);
          for (let k = 0; k < 5; k++) { x += rand(-28, 28); y += rand(-6, 8); g.lineTo(x, y); }
          g.stroke();
        }
      }
      for (let i = 0; i < w * 0.8; i++) {
        const py = rand(horizon, h);
        g.fillStyle = Math.random() < 0.5 ? "rgba(255,230,190,0.08)" : "rgba(20,10,5,0.14)";
        g.fillRect(rand(0, w), py, 1 + (py - horizon) / h * 2, 1);
      }
      if (calm) for (let i = 0; i < 40; i++) {
        const px = rand(0, w), py = rand(horizon + 8, h), s = 1 + (py - horizon) / (h - horizon) * 3;
        g.fillStyle = ["#ffd166", "#ff8fab", "#ffffff", "#c3a6ff"][i % 4]; g.beginPath(); g.arc(px, py, s * 0.9, 0, TAU); g.fill();
      }
      if (!calm) {
        g.strokeStyle = "rgba(170,140,90,0.7)"; g.lineWidth = 1.1;
        for (let i = 0; i < 10; i++) {
          const px = rand(0, w), py = rand(horizon + 10, h), s = 4 + (py - horizon) / (h - horizon) * 12;
          for (let k = 0; k < 5; k++) { const an = -Math.PI / 2 + rand(-0.9, 0.9); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(an) * s, py + Math.sin(an) * s); g.stroke(); }
        }
        const tree = (x, y, len, ang, wd, d) => {
          const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
          g.strokeStyle = "rgba(40,24,14,1)"; g.lineWidth = wd; g.lineCap = "round";
          g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
          if (d > 0) { tree(x2, y2, len * 0.72, ang - rand(0.3, 0.6), wd * 0.65, d - 1); tree(x2, y2, len * 0.7, ang + rand(0.3, 0.6), wd * 0.65, d - 1); }
        };
        tree(w * 0.1, horizon + h * 0.06, h * 0.1, -Math.PI / 2, 7, 4);
      }
      // tumbleweed sprite
      const R = Math.max(16, Math.min(w, h) * 0.045);
      const [tw, tg] = offscreen(R * 2 + 4, R * 2 + 4);
      tg.translate(R + 2, R + 2);
      for (let i = 0; i < 70; i++) {
        tg.strokeStyle = i % 3 ? "rgba(196,156,98,0.85)" : "rgba(120,86,50,0.9)"; tg.lineWidth = i % 4 ? 1 : 1.6;
        const r = rand(R * 0.25, R * 0.75), cx = rand(-R + r, R - r) * 0.6, cy = rand(-R + r, R - r) * 0.6, a0 = rand(0, TAU);
        tg.beginPath(); tg.arc(cx, cy, r, a0, a0 + rand(1.5, 3.5)); tg.stroke();
      }
      const weeds = [{ x: -R * 2, v: rand(80, 110), rot: 0, ph: 0 }, { x: -w * 0.6, v: rand(60, 80), rot: 0, ph: 1.3 }];
      const puffs = [];
      const dust = d3.range(50).map(() => ({ x: rand(0, w), y: rand(h * 0.45, horizon + 20), v: rand(15, 40), r: rand(0.6, 1.8) }));
      const blades = calm ? d3.range(Math.round(w / 5)).map(() => { const y = rand(horizon + 4, h); return { x: rand(0, w), y, len: 6 + (y - horizon) / (h - horizon) * 22, ph: rand(0, TAU) }; }) : [];
      const flies = calm ? d3.range(6).map(() => ({ x: rand(0, w), y: rand(h * 0.45, horizon), ph: rand(0, TAU), col: ["#ffd166", "#ff8fab", "#a6dcff"][Math.floor(rand(0, 3))] })) : [];
      return (c, t, dt) => {
        const sky = c.createLinearGradient(0, 0, 0, horizon);
        if (calm) { sky.addColorStop(0, "rgba(60,110,150,0.15)"); sky.addColorStop(1, "rgba(140,190,200,0.3)"); }
        else { sky.addColorStop(0, "rgba(120,60,30,0.12)"); sky.addColorStop(1, "rgba(230,140,70,0.35)"); }
        c.fillStyle = sky; c.fillRect(0, 0, w, horizon);
        const sx = w * 0.88, sy = h * 0.2, SR = Math.min(w, h) * 0.06;
        const glow = c.createRadialGradient(sx, sy, SR * 0.2, sx, sy, SR * (calm ? 3 : 6));
        glow.addColorStop(0, calm ? "rgba(255,240,190,0.4)" : "rgba(255,200,110,0.55)"); glow.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = glow; c.fillRect(0, 0, w, h);
        c.fillStyle = calm ? "rgba(255,245,210,0.55)" : "rgba(255,215,140,0.6)"; c.beginPath(); c.arc(sx, sy, SR, 0, TAU); c.fill();
        if (!calm) {
          c.strokeStyle = "rgba(255,190,120,0.13)"; c.lineWidth = 2;
          for (let k = 0; k < 7; k++) {
            const y0 = h * 0.4 + k * h * 0.045 - ((t * 12) % (h * 0.045));
            c.beginPath();
            for (let x = 0; x <= w; x += 10) c.lineTo(x, y0 + Math.sin(x * 0.03 + t * 2 + k) * 3);
            c.stroke();
          }
        }
        c.drawImage(bg, 0, 0, w, h);
        if (calm) {
          c.strokeStyle = "rgba(90,170,90,0.8)"; c.lineWidth = 1.2; c.beginPath();
          blades.forEach(b => { const s = Math.sin(t * 1.6 + b.ph + b.x * 0.01) * b.len * 0.25; c.moveTo(b.x, b.y); c.quadraticCurveTo(b.x + s * 0.4, b.y - b.len * 0.6, b.x + s, b.y - b.len); });
          c.stroke();
          flies.forEach(f => {
            const x = (f.x + t * 25) % (w + 40) - 20, y = f.y + Math.sin(t * 2 + f.ph) * 14, flap = Math.abs(Math.sin(t * 14 + f.ph));
            c.fillStyle = f.col; c.beginPath(); c.ellipse(x - 3, y, 3.5, 3.5 * flap + 0.5, -0.4, 0, TAU); c.ellipse(x + 3, y, 3.5, 3.5 * flap + 0.5, 0.4, 0, TAU); c.fill();
          });
          return;
        }
        const groundY = horizon + (h - horizon) * 0.42;
        weeds.forEach(wd => {
          wd.x += wd.v * dt; wd.rot += wd.v * dt / R; wd.ph += dt * 3.2;
          if (wd.x > w + R * 2) { wd.x = -R * 2 - rand(0, w * 0.5); wd.v = rand(70, 110); }
          const hop = Math.abs(Math.sin(wd.ph)) * R * 1.3, y = groundY - R - hop;
          if (Math.abs(Math.sin(wd.ph)) < 0.06 && Math.random() < 0.6) for (let k = 0; k < 4; k++) puffs.push({ x: wd.x + rand(-R * 0.5, R * 0.5), y: groundY - 2, r: rand(3, 7), a: 0.35, vx: rand(-30, 10) });
          c.fillStyle = `rgba(30,15,5,${0.35 - hop / (R * 6)})`;
          c.beginPath(); c.ellipse(wd.x, groundY, R * (0.9 - hop / (R * 4)), R * 0.18, 0, 0, TAU); c.fill();
          c.save(); c.translate(wd.x, y); c.rotate(wd.rot); c.drawImage(tw, -R - 2, -R - 2); c.restore();
        });
        for (let i = puffs.length - 1; i >= 0; i--) {
          const p = puffs[i]; p.r += 14 * dt; p.a -= 0.4 * dt; p.x += p.vx * dt; p.y -= 6 * dt;
          if (p.a <= 0) { puffs.splice(i, 1); continue; }
          c.fillStyle = `rgba(200,160,110,${p.a})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
        }
        c.fillStyle = "rgba(230,180,130,0.35)";
        dust.forEach(d => { d.x += d.v * dt; if (d.x > w) d.x = 0; c.beginPath(); c.arc(d.x, d.y + Math.sin(t + d.x * 0.01) * 4, d.r, 0, TAU); c.fill(); });
      };
    },

    // coral reef with fish; in the warming version the coral bleaches and the fish disappear
    reef(w, h, opts = {}) {
      const bleachOn = !opts.calm, P = opts.period || 16, floor = h * 0.86;
      const sandY = x => floor + Math.sin(x * 0.01) * 6;
      const healthy = ["#ff6f61", "#ff9e4a", "#c86bfa", "#ffd166", "#f06292", "#4dd0e1", "#7ee081"];
      const pale = "#ece7dd";
      const corals = d3.range(Math.round(w / 55)).map(i => {
        const x = (i + rand(0.1, 0.9)) * w / Math.round(w / 55), type = ["branch", "fan", "brain", "tube"][Math.floor(rand(0, 4))];
        const size = rand(0.07, 0.15) * h, col = healthy[Math.floor(rand(0, healthy.length))];
        const segs = [];
        if (type === "branch") {
          const grow = (x0, y0, len, ang, wd, d) => {
            const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len; segs.push([x0, y0, x1, y1, wd]);
            if (d > 0) [-1, 1].forEach(s => grow(x1, y1, len * rand(0.6, 0.8), ang + s * rand(0.3, 0.6), wd * 0.7, d - 1));
          };
          grow(0, 0, size * 0.45, -Math.PI / 2, size * 0.12, 3);
        }
        return { x, type, size, col, segs, ph: rand(0, TAU), tubes: d3.range(Math.floor(rand(3, 6))).map(() => [rand(-0.35, 0.35), rand(0.4, 1)]) };
      }).sort((a, b) => a.size - b.size);
      const weeds = d3.range(Math.round(w / 90)).map(() => ({ x: rand(0, w), len: rand(0.15, 0.3) * h, ph: rand(0, TAU) }));
      const fish = d3.range(26).map(i => ({ x: rand(0, w), y: rand(h * 0.3, floor - 30), v: rand(30, 70) * (Math.random() < 0.5 ? -1 : 1), s: rand(6, 13), col: healthy[i % healthy.length], ph: rand(0, TAU), rank: Math.random() }));
      const bubbles = d3.range(30).map(() => ({ x: rand(0, w), y: rand(0, h), r: rand(1, 3), v: rand(20, 50) }));
      return (c, t, dt) => {
        const b = !bleachOn ? 0 : opts.once ? ease(t / opts.once) : story(t, P);
        const water = c.createLinearGradient(0, 0, 0, h);
        water.addColorStop(0, "rgba(40,160,200,0.35)"); water.addColorStop(1, "rgba(10,50,90,0.55)");
        c.fillStyle = water; c.fillRect(0, 0, w, h);
        // light rays
        c.globalCompositeOperation = "lighter";
        for (let k = 0; k < 5; k++) {
          const x0 = w * (0.1 + k * 0.2) + Math.sin(t * 0.3 + k) * 30;
          c.fillStyle = `rgba(160,230,255,${(0.05 + 0.03 * Math.sin(t * 0.7 + k)) * (1 - b * 0.6)})`;
          c.beginPath(); c.moveTo(x0 - 20, 0); c.lineTo(x0 + 20, 0); c.lineTo(x0 + 90, floor); c.lineTo(x0 + 10, floor); c.closePath(); c.fill();
        }
        c.globalCompositeOperation = "source-over";
        const sand = c.createLinearGradient(0, floor, 0, h);
        sand.addColorStop(0, "rgba(200,180,140,0.7)"); sand.addColorStop(1, "rgba(120,100,70,0.9)");
        c.fillStyle = sand; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 12) c.lineTo(x, floor + Math.sin(x * 0.01) * 6); c.lineTo(w, h); c.closePath(); c.fill();
        weeds.forEach(wd => {
          c.strokeStyle = d3.interpolateRgb("rgba(60,170,90,0.85)", "rgba(120,110,80,0.7)")(b); c.lineWidth = 4; c.lineCap = "round";
          c.beginPath(); c.moveTo(wd.x, sandY(wd.x) + 4);
          for (let k = 1; k <= 6; k++) c.lineTo(wd.x + Math.sin(t * 1.2 + wd.ph + k * 0.6) * k * 3, sandY(wd.x) + 4 - wd.len * k / 6);
          c.stroke();
        });
        corals.forEach(cr => {
          const col = d3.interpolateRgb(cr.col, pale)(clamp01(b * 1.15 - cr.ph * 0.02));
          c.save(); c.translate(cr.x, sandY(cr.x) + 5); c.fillStyle = col; c.strokeStyle = col; c.lineCap = "round";
          if (cr.type === "branch") cr.segs.forEach(([x0, y0, x1, y1, wd]) => { c.lineWidth = wd; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); });
          else if (cr.type === "fan") {
            c.lineWidth = 1.4;
            for (let a = -2.5; a <= -0.64; a += 0.12) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a) * cr.size * 0.5, Math.sin(a) * cr.size * 0.6, Math.cos(a) * cr.size, Math.sin(a) * cr.size); c.stroke(); }
            c.lineWidth = 2; c.beginPath(); c.arc(0, 0, cr.size, -2.5, -0.64); c.stroke();
          } else if (cr.type === "brain") {
            c.beginPath(); c.ellipse(0, 0, cr.size * 0.6, cr.size * 0.45, 0, Math.PI, TAU); c.fill();
            c.strokeStyle = "rgba(0,0,0,0.2)"; c.lineWidth = 1.2;
            for (let k = 1; k < 5; k++) { c.beginPath(); for (let x = -cr.size * 0.5; x <= cr.size * 0.5; x += 4) c.lineTo(x, -cr.size * 0.08 * k + Math.sin(x * 0.4 + k) * 2); c.stroke(); }
          } else {
            cr.tubes.forEach(([dx, hh]) => {
              const tx = dx * cr.size, th = hh * cr.size, tw = cr.size * 0.16;
              c.fillStyle = col; c.fillRect(tx - tw / 2, -th, tw, th);
              c.fillStyle = "rgba(0,0,0,0.3)"; c.beginPath(); c.ellipse(tx, -th, tw / 2, tw / 5, 0, 0, TAU); c.fill();
            });
          }
          c.restore();
        });
        fish.forEach(f => {
          const a = clamp01((f.rank - b * 0.9) / 0.1);
          f.x += f.v * dt; if (f.x > w + 30) f.x = -30; if (f.x < -30) f.x = w + 30;
          if (a <= 0) return;
          const y = f.y + Math.sin(t * 1.5 + f.ph) * 8, dir = Math.sign(f.v), wag = Math.sin(t * 10 + f.ph) * 0.25;
          c.save(); c.translate(f.x, y); c.scale(dir, 1); c.globalAlpha *= a;
          c.fillStyle = f.col; c.beginPath(); c.ellipse(0, 0, f.s, f.s * 0.45, 0, 0, TAU); c.fill();
          c.beginPath(); c.moveTo(-f.s * 0.8, 0); c.lineTo(-f.s * 1.5, -f.s * 0.45 + wag * f.s); c.lineTo(-f.s * 1.5, f.s * 0.45 + wag * f.s); c.closePath(); c.fill();
          c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(-f.s * 0.2, -f.s * 0.4, f.s * 0.18, f.s * 0.8);
          c.fillStyle = "#0c0f14"; c.beginPath(); c.arc(f.s * 0.55, -f.s * 0.08, f.s * 0.09, 0, TAU); c.fill();
          c.restore();
        });
        c.fillStyle = "rgba(210,245,255,0.35)";
        bubbles.forEach(bb => { bb.y -= bb.v * dt; if (bb.y < 0) { bb.y = floor; bb.x = rand(0, w); } c.beginPath(); c.arc(bb.x + Math.sin(t + bb.y * 0.05) * 3, bb.y, bb.r, 0, TAU); c.fill(); });
        if (b > 0) { c.fillStyle = `rgba(120,125,105,${0.22 * b})`; c.fillRect(0, 0, w, h); }   // murky water as the reef dies
      };
    }
  };

  // "Same past, very different futures": left = low path, right = very high path, cycling pairs
  const PAIRS = [
    { left: ["forest", { shrink: false }], right: ["fire"], key: "fire", lo: "Forests stay standing", hi: "Forests burn" },
    { left: ["ice", { melt: false }], right: ["ice", { once: 2.6 }], key: "ice", lo: "Ice holds", hi: "Ice melts away" },
    { left: ["heat", { calm: true }], right: ["heat"], key: "heat", lo: "Fields stay green", hi: "Land dries out" },
    { left: ["flood", { calm: true }], right: ["flood", { once: 2.4 }], key: "flood", lo: "Coasts stay dry", hi: "Seas rise into towns" },
    { left: ["reef", { calm: true }], right: ["reef", { once: 2.2 }], key: "reef", lo: "Reefs stay alive", hi: "Reefs bleach and empty" }
  ];
  const SPLIT_STEP = 4.5;   // seconds per pair (the hero uses 6.5)
  function makeSplit(w, h) {
    const made = PAIRS.map(p => ({ L: scenes[p.left[0]](w, h, p.left[1]), R: scenes[p.right[0]](w, h, p.right[1]) }));
    let shown = -1;
    return (c, t, dt) => {
      t = Math.max(0, t);
      const idx = Math.floor(t / SPLIT_STEP) % PAIRS.length, prev = (idx + PAIRS.length - 1) % PAIRS.length;
      const local = t % SPLIT_STEP, a = t < SPLIT_STEP ? 1 : clamp01(local / 1.1);
      [[prev, 1 - a, local + SPLIT_STEP], [idx, a, local]].forEach(([k, alpha, lt]) => {
        if (alpha <= 0.01) return;
        c.save(); c.globalAlpha = alpha;
        c.save(); c.beginPath(); c.rect(0, 0, w / 2, h); c.clip(); made[k].L(c, lt, dt); c.restore();
        c.save(); c.beginPath(); c.rect(w / 2, 0, w / 2, h); c.clip(); made[k].R(c, lt, dt); c.restore();
        c.restore();
      });
      const m = c.createLinearGradient(w * 0.42, 0, w * 0.58, 0);
      m.addColorStop(0, "rgba(12,15,20,0)"); m.addColorStop(0.5, "rgba(12,15,20,0.9)"); m.addColorStop(1, "rgba(12,15,20,0)");
      c.fillStyle = m; c.fillRect(w * 0.42, 0, w * 0.16, h);
      if (idx !== shown) {
        shown = idx; splitIdx = idx;
        if (splitLo) { splitLo.textContent = PAIRS[idx].lo; splitHi.textContent = PAIRS[idx].hi; }
        if (owner && owner !== heroEl && owner.querySelector("canvas[data-scene=split]")) setPalette(PAIRS[idx].key);
      }
    };
  }

  // ---------- mounting ----------
  const HERO_PERIODS = { forest: 8, flood: 8, reef: 8 };   // hero stories play out within one 6.5 s showing
  const live = new Set();
  function mount(canvas) {
    const kind = canvas.dataset.scene, inHero = !!canvas.closest(".hero-scenes");
    const ctx = canvas.getContext("2d");
    const item = { canvas, ctx, kind, draw: null, w: 0, h: 0, visible: false, active: true, t0: performance.now() / 1000 };
    const size = () => {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(1.5, devicePixelRatio || 1);
      if (!r.width || !r.height) return;
      item.w = r.width; item.h = r.height;
      canvas.width = r.width * dpr; canvas.height = r.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      item.draw = kind === "split" ? makeSplit(item.w, item.h) : scenes[kind](item.w, item.h, inHero ? { period: HERO_PERIODS[kind] } : {});
      if (reduceMotion) { ctx.clearRect(0, 0, item.w, item.h); item.draw(ctx, kind === "split" ? 0.5 : 2, 0); }
    };
    size();
    new ResizeObserver(size).observe(canvas);
    if ("IntersectionObserver" in window)
      new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting && !item.visible && !inHero) item.t0 = performance.now() / 1000;   // restart the story when it comes back into view
        item.visible = e.isIntersecting;
      })).observe(canvas);
    else item.visible = true;
    live.add(item);
    return item;
  }
  document.querySelectorAll("canvas.scene").forEach(mount);

  // ---------- hero cycling ----------
  const heroItems = [...live].filter(i => i.canvas.closest(".hero-scenes"));
  const labels = [...document.querySelectorAll(".scene-label span")];
  if (heroItems.length) {
    const show = i => {
      heroItems.forEach((it, j) => it.canvas.classList.toggle("on", j === i));
      labels.forEach((el, j) => el.classList.toggle("on", j === i));
    };
    heroItems.forEach(it => { it.active = false; });
    show(0); heroItems[0].active = true; heroItems[0].t0 = performance.now() / 1000;
    if (!reduceMotion) setInterval(() => {
      const prev = heroItems[heroK]; heroK = (heroK + 1) % heroItems.length;
      heroItems[heroK].active = true; heroItems[heroK].t0 = performance.now() / 1000; show(heroK);
      setTimeout(() => { prev.active = false; }, 1800);
      pickPalette();
    }, 6500);
  }

  // ---------- palette follows the section most in view ----------
  const ratios = new Map();
  const keyFor = el => {
    if (el === heroEl) return heroItems.length ? heroItems[heroK].kind : "fire";
    const k = el.querySelector("canvas.scene").dataset.scene;
    return k === "split" ? PAIRS[splitIdx].key : k;
  };
  owner = heroEl;
  function pickPalette() {
    let best = null, bestR = 0.3;
    ratios.forEach((r, el) => { if (r > bestR) { best = el; bestR = r; } });
    if (best) owner = best;
    if (owner) setPalette(keyFor(owner));
  }
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => { es.forEach(e => ratios.set(e.target, e.intersectionRatio)); pickPalette(); },
      { threshold: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9] });
    [heroEl, ...document.querySelectorAll(".interlude")].forEach(el => el && io.observe(el));
  }
  setPalette("fire");

  if (reduceMotion) return;
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    live.forEach(it => {
      if (!it.visible || !it.active || !it.draw) return;
      it.ctx.clearRect(0, 0, it.w, it.h);
      it.draw(it.ctx, Math.max(0, now / 1000 - it.t0), dt);
    });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
