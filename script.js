// ═══════════════════════════════════════════════════════════════════════════
// CHART 1 — BUBBLE CHART
// ═══════════════════════════════════════════════════════════════════════════
// REFERENCE & AUTHORSHIP                                                                                                                        
// The animation scaffold below — the Play/Pause buttons (updatemenus),      
// the per-frame data (buildFrames), the slider steps (buildSliderSteps),    
// and the Plotly.newPlot + addFrames structure — is ADAPTED from Plotly's   
// official "Gapminder / Adding Sliders to Animations" example:              
//  https://plotly.com/javascript/gapminder-example/                                                                                           
// WHAT I CHANGED (my own work, with AI assistance from Claude to help implement my idea :)                                               
// • Gapminder MOVES bubbles every frame (x, y and size all change).        
// Mine deliberately FREEZES x/y/size and animates ONLY colour, so the    
// reader's eye tracks "which countries turn teal" rather than chasing    
// moving dots. This was my design decision to fit the law-adoption story
// • Added buildFixedPositions() to pin each country to its adoption-decade 
// column and its region row — not part of the Gapminder example.         
// • Added the deterministic jitter() hash so bubbles in the same cell
// don't overlap but never jump between frames.                           
// • Added fillEntities() to clean my own CSV, and a sqrt radius scale      
// tuned to my population data.                                           
// • Replaced Plotly's default hover with my own custom HTML tooltip        
//   (attachCustomTooltip), matching the look of my other two charts.       
// • Colour encoding, palette, axis layout and copy are all mine.           


var DECADES = ['1970s', '1980s', '1990s', '2000s', '2010s', '2020s'];
var REGIONS = ['Europe', 'Americas', 'Asia', 'Africa', 'Middle East', 'Oceania'];
var COLOR_PROTECTED = "#0b4b4b";
var COLOR_UNPROTECTED = '#d6492f';

// turn region names into Y-axis numbers (Europe = 6 at top, Oceania = 1 at bottom)
// loop backwards so the first region in the list ends up highest on the chart
var REGION_Y = {};
for (var ri = 0; ri < REGIONS.length; ri++) {
  REGION_Y[REGIONS[ri]] = REGIONS.length - ri;  // e.g. Europe → 6, Americas → 5 etc.
}


// walks down the rows and copies the last seen country name downward
function fillEntities(data) {
  var current = '';                           // remembers the most recent country name
  for (var i = 0; i < data.length; i++) {
    if (data[i].Entity && data[i].Entity.trim() !== '') {
      current = data[i].Entity.trim();        // new country name found and save it
    }
    data[i].Entity = current;                 // stamp every row with the current name

    // CSV numbers can arrive as strings, remove commas, then cast to number
    data[i].Population = +String(data[i].Population).replace(/,/g, '');
    data[i].Protected  = +data[i].Protected;  // "1" → 1, "0" → 0
  }
  return data;
}



// use square-root (not linear) so a country 4× bigger doesn't look 4× as large —
// that would make small countries invisible
function buildRadiusScale(data) {
  var maxPop = d3.max(data, function(d) { return d.Population; });   // largest population
  return d3.scaleSqrt()
    .domain([0, maxPop])   // input range: 0 … biggest population
    .range([4, 28]);        // output range: 4 px (tiny) … 28 px (largest bubble)
}


// every country in the same region & decade piles up on one point wthout jitter
function jitter(seed, range) {
  // turn the seed string into a large integer via a simple hash function
  var h = 0;
  for (var i = 0; i < seed.length; i++) {
    h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0;   // bit-safe integer multiply
  }
  // math.sin produces a value between -1 and +1; the multiply spreads it out
  var t = Math.sin(h) * 43758.5453123;
  // keep only the fractional part, shift to -0.5 … +0.5, then scale by range
  return (t - Math.floor(t) - 0.5) * range;
}



// bubbles don't jump around when you press Play.\
// press Play — only their colour changes. This keeps the animation readable.\
function buildFixedPositions(allCountries, rPx) {
  return allCountries.map(function(c) {
    // find the first decade index where this country had "Protected = 1"
    var adoptionIdx = -1;           // -1 means "never adopted a law"
    for (var d = 0; d < DECADES.length; d++) {
      var row = c.rows[DECADES[d]];
      if (row && +row.Protected === 1) {
        adoptionIdx = d;
        break;                      // stop as soon as we find the first protected decade
      }
    }

    // countries that never passed a law are placed in the rightmost column (index 5)
    var xBase = adoptionIdx === -1 ? 5 : adoptionIdx;

    // grab one row to read region and population (both are the same across all decades)
    var anyRow = c.rows[DECADES[0]] || c.rows[DECADES[5]];
    var region = anyRow ? anyRow.Region : '';
    var pop    = anyRow ? +String(anyRow.Population).replace(/,/g, '') : 0;

    return {
      entity: c.entity,
      // add a tiny random nudge so bubbles in the same cell don't overlap perfectly
      x: xBase + jitter(c.entity + 'x', 0.55),
      y: (REGION_Y[region] || 3.5) + jitter(c.entity + 'y', 0.55),
      size: rPx(pop) * 2,       // diameter
      pop: pop,
      adoptionIdx: adoptionIdx,
    };
  });
}


// build the very first frame of the chart (shown before the user presses Play)
// currentDecadeIdx = 0 means start at the 1970s
function buildInitialTrace(fixed, currentDecadeIdx) {
  // decide colour for every bubble at the starting decade
  var colors = fixed.map(function(f) {
    // teal if the country had already adopted the law by this decade; red otherwise
    return (f.adoptionIdx !== -1 && currentDecadeIdx >= f.adoptionIdx)
      ? COLOR_PROTECTED
      : COLOR_UNPROTECTED;
  });

  return [{
    x: fixed.map(function(f) { return f.x; }),       // bubble X positions
    y: fixed.map(function(f) { return f.y; }),       // bubble Y positions
    text:fixed.map(function(f) { return f.entity; }), // country names (for tooltip)

    // customdata travels with each point so our tooltip can read it
    customdata: fixed.map(function(f) {
      return {
        protected: colors[fixed.indexOf(f)] === COLOR_PROTECTED ? 1 : 0,
        pop: f.pop,
      };
    }),

    mode: 'markers',   // draw circles, not lines
    marker: {
      size: fixed.map(function(f) { return f.size; }),
      sizemode: 'diameter',                              
      color: colors,
      opacity:  0.82,
      line: { width: 0.5, color: 'rgba(255,255,255,0.25)' }, 
    },
    hoverinfo:'none',  
    showlegend: false,
  }];
}


// build one animation frame per decade
// [Adapted from the Plotly Gapminder example — see header. The Gapminder
//  version passes NEW x/y/size each frame; mine passes only a new colour
//  array, which is my key change.]
// Each frame only updates the bubble colours — X, Y, and size stay the same.
// Plotly merges the frame data with the existing trace, so only colour is redrawn.
function buildFrames(fixed) {
  return DECADES.map(function(decade, di) {
    var colors = fixed.map(function(f) {
      // di = decade index (0 = 1970s … 5 = 2020s)
      return (f.adoptionIdx !== -1 && di >= f.adoptionIdx)
        ? COLOR_PROTECTED
        : COLOR_UNPROTECTED;
    });
    return {
      name: decade,                          // plotly matches frames to slider steps by name
      data: [{ marker: { color: colors } }], // only the colour array is updated
    };
  });
}


// build the clickable decade labels on the slider
// [Adapted from the Plotly Gapminder example — see header. Structure follows
//  their sliderSteps pattern; labels and timings are tuned for my decades.]
// Each step tells Plotly "when clicked, animate to frame named <decade>"
function buildSliderSteps() {
  return DECADES.map(function(decade) {
    return {
      method: 'animate',
      label: decade,
      args: [
        [decade],   // which frame to jump to (matched by name)
        {
          mode: 'immediate',
          transition: { duration: 400 },   // colour fade takes 400 ms
          frame: { duration: 500, redraw: false },  // frame holds for 500 ms
        },
      ],
    };
  });
}


// assemble the full chart layout (axes, legend annotations, Play button, slider)
function buildLayout(sliderSteps) {
  return {
    paper_bgcolor: '#f4efe5',   
    plot_bgcolor:  '#f4efe5',   
    font: { color: '#2a2a2a', family: 'DM Sans, sans-serif' },

    xaxis: {
      tickvals: [0, 1, 2, 3, 4, 5],   // numeric positions of the axis ticks
      ticktext: DECADES,               // labels shown at those positions
      tickfont: { size: 13, color: '#6b6258' },
      showgrid: true,
      gridcolor: '#ddd8cf',
      zeroline: false,
      fixedrange: true,   // prevents the user from zooming/panning the X-axis
    },

    yaxis: {
      tickvals: [1, 2, 3, 4, 5, 6],
      ticktext: REGIONS,
      tickfont: { size: 13, color: '#6b6258' },
      showgrid: true,
      gridcolor: '#ddd8cf',
      zeroline: false,
      fixedrange: true,
      range: [0.3, 6.7],   // a little padding above and below the outermost rows
    },

    // text at the top chart
    annotations: [
      {
        x: 0.5, 
        y: 1.13, 
        xref: 'paper', 
        yref: 'paper',
        text: 'BUBBLE COLOUR = LEGAL PROTECTION STATUS',
        showarrow: false,
        font: { size: 12, color: '#9a9088', family: 'DM Sans, sans-serif' },
        xanchor: 'center'
      },
      {
        x: 0.36,
        y: 1.08, 
        xref: 'paper', 
        yref: 'paper',
        text: '<span style="color:#d6492f; font-size:20px">●</span>  No Legal Protection',
        font: { size: 15, color: '#2a2a2a' }, 
        xanchor: 'center',
        showarrow: false
      },
      {
        x: 0.64, 
        y: 1.08, 
        xref: 'paper', 
        yref: 'paper',
        text: '<span style="color:#0b4b4b; font-size:20px">●</span>  Protected by Law',
        font: { size: 15, color: '#2a2a2a' },
        xanchor: 'center',
        showarrow: false
      },
    ],

    showlegend: false,      // we use annotations instead of Plotly's built-in legend
    hovermode: 'closest',   // highlight the single nearest bubble on hover

    margin: { t: 75, b: 130, l: 110, r: 30 },  // space around the plot for labels

    // The Play / Pause buttons
    // [Adapted from the Plotly Gapminder example — see header. The null /
    //  [null] args trick for play vs. pause comes from their docs; positioning,
    //  labels and styling are mine.]
    updatemenus: [{
      x: -0.1, y: -0.1, xanchor: 'left', yanchor: 'top',
      type: 'buttons', direction: 'left', showactive: false,
      pad: { t: 30, r: 10 },
      buttons: [
        {
          label: '▶  Play',
          method: 'animate',
          args: [null, {   // null = play all frames in order
            mode: 'immediate',
            fromcurrent: true,                      // resume from current position
            transition: { duration: 400 },
            frame: { duration: 850, redraw: false },
          }],
        },
        {
          label: '⏸  Pause',
          method: 'animate',
          args: [[null], {   // [null] = stop immediately
            mode: 'immediate',
            transition: { duration: 0 },
            frame: { duration: 0, redraw: false },
          }],
        },
      ],
    }],

    // slider below the chart
    sliders: [{
      x: 0.09, len: 0.82,                    
      pad: { l: 0, r: 0, t: 50, b: 10 },
      currentvalue: {
        visible: true,
        prefix: 'Decade: ',
        xanchor: 'right',
        font: { size: 16, color: '#3bbfbf' },  
      },
      ticklen: 0,                              // hide slider tick marks
      tickcolor: 'rgba(0,0,0,0)',
      font: { color: 'rgba(0,0,0,0)', size: 1 },  // hide slider's own text (we use currentvalue instead)
      steps: sliderSteps,
    }],
  };
}


// a custom floating tooltip that follows the mouse 
function attachCustomTooltip(chartId) {
  var tip = document.getElementById('custom-tooltip'); 
  var chartEl = document.getElementById(chartId);

  // When the mouse enters a bubble, populate and show the tooltip
  chartEl.on('plotly_hover', function(eventData) {
    var pt = eventData.points[0];         // the bubble being hovered
    var cd = pt.customdata;               // the {protected, pop} object we attached earlier

    tip.querySelector('.tip-country').textContent = pt.text;  // country name
    tip.querySelector('.tip-pop').textContent = 'Population: ' + cd.pop.toLocaleString();

    var badge = tip.querySelector('.tip-badge');
    badge.textContent = cd.protected === 1 ? '✓ Protected' : '✗ No Protection';
    badge.className = 'tip-badge ' + (cd.protected === 1 ? 'yes' : 'no');  // CSS colouring

    tip.style.display = 'block';   // make the tooltip visible
  });

  // hide tooltip when the mouse leaves a bubble
  chartEl.on('plotly_unhover', function() { tip.style.display = 'none'; });

  // move the tooltip with the mouse, keeping it inside the window
  chartEl.addEventListener('mousemove', function(e) {
    var left = e.clientX + 18;   // 18 px to the right of the cursor
    var top  = e.clientY + 18;   // 18 px below the cursor

    // flip to the left if the tooltip would overflow the right edge of the screen
    if (left + 220 > window.innerWidth) left = e.clientX - 220 - 18;
    // flip upward if the tooltip would overflow the bottom of the screen
    if (top + 120 > window.innerHeight) top  = e.clientY - 120 - 18;

    tip.style.left = left + 'px';
    tip.style.top = top  + 'px';
  });
}


// load the CSV, build all chart pieces, and draw the chart
d3.csv('bubble_chart_data.csv').then(function(rawData) {
  var data = fillEntities(rawData);   // clean up the raw CSV rows
  var rPx  = buildRadiusScale(data);  // create the population → radius converter

  // group rows by country name so each country has all its decade rows in one object
  // e.g. entityMap['France'] = { entity: 'France', rows: { '1970s': {…}, '1980s': {…} } }
  var entityMap = {};
  for (var i = 0; i < data.length; i++) {
    var row = data[i];
    if (!entityMap[row.Entity]) {
      entityMap[row.Entity] = { entity: row.Entity, rows: {} };
    }
    entityMap[row.Entity].rows[row.Decade] = row;
  }
  var allCountries = Object.values(entityMap);   // convert the map to a plain array

  // Build all the pieces
  var fixed = buildFixedPositions(allCountries, rPx);  // stable X/Y/size per country
  var traces = buildInitialTrace(fixed, 0);              // starting state (1970s)
  var frames = buildFrames(fixed);                       // colour update for each decade
  var sliderSteps = buildSliderSteps();                       // slider click handlers
  var layout = buildLayout(sliderSteps);                 // full chart configuration

  // Draw the chart, then add animation frames and the custom tooltip
  Plotly.newPlot('bubble-chart', traces, layout, { displayModeBar: false }).then(function() {
    Plotly.addFrames('bubble-chart', frames);
    attachCustomTooltip('bubble-chart');
  });
});


// ═══════════════════════════════════════════════════════════════════════════
// CHART 2 — LAYERED AREA CHART
// ═══════════════════════════════════════════════════════════════════════════

var AREA_COLOR_MALE   = '#0b4b4b';   // men
var AREA_COLOR_FEMALE = '#ec7e6d';   // women


// parse the raw CSV rows into clean number objects
// also skips the "Grand Total" summary row that some exports include.
function parseAreaData(rawData) {
  var parsed = [];
  for (var i = 0; i < rawData.length; i++) {
    var row = rawData[i];
    if (row.Year === 'Grand Total') continue;   // skip the totals row

    parsed.push({
      year: +row.Year,                              // string "1990" → number 1990
      maleRate: parseFloat(row.Male_labour_rate),       // e.g. "61.3" → 61.3
      femaleRate: parseFloat(row.Female_labour_rate),
    });
  }
  parsed.sort(function(a, b) { return a.year - b.year; });  // ensure chronological order
  return parsed;
}


// build the two stacked area traces for Plotly
function buildAreaTraces(data) {
  // use the raw data directly — boundary is straight line segments between data points
  var years = data.map(function(d) { return d.year; });
  var femaleRates = data.map(function(d) { return d.femaleRate; });
  var maleRates = data.map(function(d) { return d.maleRate; });

  // Women's band
  var femaleTrace = {
    name: 'Women',
    x: years,
    y: femaleRates,
    mode: 'none',          // no visible line, just the filled area
    type: 'scatter',
    stackgroup: 'labour',  // ties this trace to the male trace for stacking
    groupnorm: 'percent',  // normalises both bands so they always total 100 %
    fillcolor: AREA_COLOR_FEMALE,
    hoverinfo: 'none',     
  };

  // Men's band — automatically stacks on top of the women's band
  var maleTrace = {
    name: 'Men',
    x: years,
    y: maleRates,
    mode: 'none',
    type: 'scatter',
    stackgroup: 'labour',
    groupnorm: 'percent',
    fillcolor: AREA_COLOR_MALE,
    hoverinfo: 'none',
  };

  return [femaleTrace, maleTrace];
}


// build the layout for the area chart 
function buildAreaLayout() {
  return {
    paper_bgcolor: '#f4efe5',
    plot_bgcolor:  '#f4efe5',
    font: { color: '#2a2a2a', family: 'DM Sans, sans-serif' },

    xaxis: {
      tickfont: { size: 15, color: '#767676' },
      showgrid: false,
      zeroline: false,
      linecolor: '#ddd8cf',
      tickformat: 'd',   // display years as whole integers (no decimals)
      ticklen: 8,        // length of the small tick marks below the axis
      tickpad: 10,       // gap between tick mark and its label
      showspikes: true,           // show a vertical crosshair line on hover
      spikemode: 'across',        // the spike runs the full height of the chart
      spikethickness: 0.1,
      spikecolor: 'rgb(255, 255, 255)',
      spikedash: 'solid',
    },

    yaxis: {
      range: [0, 100],
      ticksuffix: '%',    // append "%" to every Y-axis tick label
      tickfont: { size: 15, color: '#767676', family: 'DM Sans, sans-serif' },
      gridcolor: 'rgba(0,0,0,0.07)',
      zeroline: false,
      automargin: true,   // automatically makes room so the axis title doesn't get clipped
      title: {
        text: 'Share of Global Labour Force',
        font: { size: 20, color: '#767676' },
        standoff: 15,     // extra gap between the title and the axis ticks
      },
      ticklen: 8,
      tickpad: 10,
    },

    // dashed line across the middle at 50 % 
    shapes: [{
      type: 'line',
      x0: 0,
      x1: 1, 
      xref: 'paper',   // full width of the chart
      y0: 50, 
      y1: 50, 
      yref: 'y',
      line: { color: 'rgba(255,255,255,0.7)', width: 1, dash: 'dash' },
    }],

    // text labels on the chart
    annotations: [
      {
        x: 0.5, 
        xref: 'paper',
        y: 1.05, 
        yref: 'paper',
        text: '↓ Hover over the chart to see exact values',
        showarrow: false,
        font: { size: 13, color: '#9a9088', family: 'DM Sans, sans-serif' },
        xanchor: 'center',
      },
      {
        // "GENDER EQUALITY (50%)" label just above the dashed line
        x: 0.5,
        xref: 'paper',
        y: 51.5, 
        yref: 'y',
        text: 'GENDER EQUALITY (50%)',
        showarrow: false,
        font: { size: 15, color: 'rgba(255,255,255,0.75)', family: 'DM Sans, sans-serif' },
        xanchor: 'center',
      },
      {
        // "MEN" label centred in the teal band
        x: 0.96, 
        xref: 'paper',
        y: 75, 
        yref: 'y',
        text: 'MEN',
        showarrow: false,
        font: { size: 30, color: 'rgba(255,255,255,0.55)', family: 'DM Sans, sans-serif' },
        xanchor: 'right',
      },
      {
        // "WOMEN" label centred in the coral band
        x: 0.96, 
        xref: 'paper',
        y: 18, 
        yref: 'y',
        text: 'WOMEN',
        showarrow: false,
        font: { size: 30, color: 'rgba(255,255,255,0.55)', family: 'DM Sans, sans-serif' },
        xanchor: 'right',
      },
    ],

    showlegend: false,
    hovermode: 'x unified',   // show one tooltip aligned to the X position across both traces
    margin: { t: 20, b: 60, l: 60, r: 40 },
  };
}


// custom floating tooltip for the area chart
// on hover, we look up the real value for the year under the cursor.
function attachAreaTooltip(data) {
  var tip = document.getElementById('area-tooltip');
  var chartEl = document.getElementById('layered-chart');

  document.getElementById('dot-female').style.background = AREA_COLOR_FEMALE;
  document.getElementById('dot-male').style.background = AREA_COLOR_MALE;

  // build a lookup table: year number → data row, for fast tooltip retrieval
  var byYear = {};
  data.forEach(function(d) { byYear[d.year] = d; });

  chartEl.on('plotly_hover', function(eventData) {
    var rawYear = eventData.points[0].x;
    var year = Math.round(rawYear);   // snap to the nearest whole year
    var row = byYear[year];
    if (!row) return;                    // skip if year not in lookup

    tip.querySelector('.area-tip-year').textContent = year;
    document.getElementById('val-female').textContent = row.femaleRate.toFixed(1) + '%';
    document.getElementById('val-male').textContent   = row.maleRate.toFixed(1) + '%';
    tip.style.display = 'block';
  });

  chartEl.on('plotly_unhover', function() { tip.style.display = 'none'; });

  // keep the tooltip near the cursor but prevent it from going off-screen
  chartEl.addEventListener('mousemove', function(e) {
    var offset = 18;
    var left = e.clientX + offset;
    var top = e.clientY + offset;
    if (left + 200 > window.innerWidth) left = e.clientX - 200 - offset;
    if (top + 110 > window.innerHeight) top  = e.clientY - 110 - offset;
    tip.style.left = left + 'px';
    tip.style.top = top  + 'px';
  });
}


// load CSV, build traces and layout, draw the chart
d3.csv('layer_area_chart_data.csv').then(function(rawData) {
  var data = parseAreaData(rawData);
  var traces = buildAreaTraces(data);
  var layout = buildAreaLayout();

  Plotly.newPlot('layered-chart', traces, layout, { displayModeBar: false }).then(function() {
    attachAreaTooltip(data);
  });
});


// ═══════════════════════════════════════════════════════════════════════════
// CHART 3 — DIVERGING BAR CHART
// ═══════════════════════════════════════════════════════════════════════════

var DIV_COLOR_FEMALE = '#ec7e6d';   // coral for women
var DIV_COLOR_MALE   = '#0b4b4b';   // teal for men


// parse the raw CSV: convert percentage strings to numbers
function parseDivergingData(rawData) {
  // [AI-ASSISTED — adapted by me] The MEASURE lookup and the measure/sourceUrl
  // fields below were added with help from Claude (Anthropic), then reviewed and
  // adapted by me. Purpose: clarify that each row is a DIFFERENT measure (not one
  // shared metric) and carry the source URL through for the click-to-source feature.
  // The wording of each measure label is mine, written to match my data.
  var MEASURE = {
    'Unpaid household & care work time': 'Share of total hours spent',
    'Part-time employment': 'Share of part-time workers',
    'Managerial & senior roles': 'Share of positions held',
    'Pay gap': 'Share of total earnings',
  };

  return rawData.map(function(row) {
    return {
      factor: row.factor,
      femalePercent: parseFloat(row.female_precent),   // "precent" is a typo in the CSV header
      malePercent: parseFloat(row.male_precent),
      measure: MEASURE[row.factor] || '',        
      sourceUrl: row.source_url,                   
    };
  });
}


// build the two bar traces 
// The trick: female values are made NEGATIVE so they point left on the X-axis.
// Plotly renders negative values as bars going left from zero.
function buildDivergingTraces(data) {
  var labels = data.map(function(d) { return d.factor; });
  var femaleVals = data.map(function(d) { return -d.femalePercent; });  // negative → left
  var maleVals = data.map(function(d) { return  d.malePercent;  });  // positive → right

  // text labels shown outside the bars (always show the positive %, not the negative internal value)
  // [AI-ASSISTED] Claude spotted that my original code read .toFixed(0.3) (a bug —
  // toFixed expects an integer). Fixed to .toFixed(1) to keep one decimal place.
  var femaleText = data.map(function(d) { return d.femalePercent.toFixed(1) + '%'; });
  var maleText = data.map(function(d) { return d.malePercent.toFixed(1)   + '%'; });

  var femaleTrace = {
    name: 'Women',
    type: 'bar',
    orientation: 'h',         // horizontal bars
    x: femaleVals,            // negative values → bars go left
    y: labels,                // each factor is a row
    text: femaleText,
    textposition: 'outside',  // label sits outside the end of the bar
    insidetextanchor: 'middle',
    textfont: { size: 13, color: '#ffffff', family: 'DM Sans, sans-serif' },
    outsidetextfont: { size: 13, color: DIV_COLOR_FEMALE, family: 'DM Sans, sans-serif' },
    constraintext: 'none',    // never truncate or hide the label
    cliponaxis: false,        // allow labels to extend beyond the axis bounds
    marker: { color: DIV_COLOR_FEMALE },
    hoverinfo: 'none',
    width: 0.5,               // bar thickness 
  };

  var maleTrace = {
    name: 'Men',
    type: 'bar',
    orientation: 'h',
    x: maleVals,
    y: labels,
    text: maleText,
    textposition: 'outside',
    insidetextanchor: 'middle',
    textfont: { size: 13, color: '#ffffff', family: 'DM Sans, sans-serif' },
    outsidetextfont: { size: 13, color: DIV_COLOR_MALE, family: 'DM Sans, sans-serif' },
    constraintext: 'none',
    cliponaxis: false,
    marker: { color: DIV_COLOR_MALE },
    hoverinfo: 'none',
    width: 0.5,
  };

  return [femaleTrace, maleTrace];
}


// build the layout for the diverging chart
function buildDivergingLayout() {
  return {
    paper_bgcolor: '#f4efe5',
    plot_bgcolor:  '#f4efe5',
    font: { color: '#2a2a2a', family: 'DM Sans, sans-serif' },
    barmode: 'relative',   // bars from the two traces share the same baseline (zero)
    showlegend: false,

    xaxis: {
      range: [-115, 115],   // extend a bit beyond ±100 to leave room for outside labels
      // show positive labels on both sides — the negative internal values are an implementation detail
      tickvals: [-100, -75, -50, -25, 0, 25, 50, 75, 100],
      ticktext: ['100%', '75%', '50%', '25%', '0%', '25%', '50%', '75%', '100%'],
      tickfont: { size: 13, color: '#767676' },
      showgrid: true,
      gridcolor: 'rgba(0,0,0,0.07)',
      zeroline: true,            // draw a visible line at x = 0 (the centre divider)
      zerolinecolor: 'rgba(0,0,0,0.2)',
      zerolinewidth: 2,
      ticklen: 5,
      tickpad: 8,
      automargin: true,
    },

    yaxis: {
      automargin: true,   // automatically widen the left margin if factor labels are long
      tickfont: { size: 13, color: '#2a2a2a', family: 'DM Sans, sans-serif' },
      ticklen: 0,         // no tick marks on the Y-axis (labels are enough)
      tickpad: 12,
    },

    // "← WOMEN" and "MEN →" header labels above the chart
    annotations: [
      // [AI-ASSISTED] The hover hint and the "each row is a separate measure" note
      // below were suggested by Claude to (a) advertise the new interactions and
      // (b) fix a clarity issue — the four rows are different measures, not one
      // shared metric. Wording adjusted by me to match my chart.
      {
        x: 0.45, 
        xref: 'paper',
        y: 1.15, 
        yref: 'paper',
        text: '↓ Hover over a bar to see exact values, click to view source',
        showarrow: false,
        font: { size: 13, color: '#9a9088', family: 'DM Sans, sans-serif' },
        xanchor: 'center',
      },
      {
        x: -12.5, 
        xref: 'x',
        y: 1.06,  
        yref: 'paper',
        text: '← WOMEN',
        showarrow: false,
        font: { size: 18, color: '#ec7e6d', family: 'DM Sans, sans-serif', weight: 1000 },
        xanchor: 'center',
      },
      {
        x: 10.5, 
        xref: 'x',
        y: 1.06, 
        yref: 'paper',
        text: 'MEN →',
        showarrow: false,
        font: { size: 18, color: '#0b4b4b', family: 'DM Sans, sans-serif', weight: 1000 },
        xanchor: 'center',
      },
    ],

    hovermode: 'closest',
    margin: { t: 95, b: 50, l: 10, r: 30 },
  };
}


// Wire up the custom floating tooltip + click-to-reveal source
// [AI-ASSISTED — adapted by me]                                            
// This whole function was built with help from Claude (Anthropic). I       
// adapted it from the tooltip pattern I had already written for my bubble  
// and area charts (attachCustomTooltip / attachAreaTooltip above) so that  
// all three charts share ONE consistent interaction model. The hover +     
// cursor-follow logic mirrors my own earlier code; the click-to-open-source
// behaviour (plotly_click → window.open) is the new part. I reviewed,       
// tested, and integrated it; the factor/measure/source content shown is     
// from my own data.                                                         
// Mirrors the tooltip pattern used by the bubble and area charts so all three
// charts share the same interaction model.
function attachDivergingTooltip(data) {
  var tip = document.getElementById('diverging-tooltip');
  var chartEl = document.getElementById('diverging-chart');

  // colour the legend dots in the tooltip to match the bar colours
  document.getElementById('div-dot-female').style.background = DIV_COLOR_FEMALE;
  document.getElementById('div-dot-male').style.background = DIV_COLOR_MALE;

  // build a lookup: factor name → data row, so hover/click can find the right row
  var byFactor = {};
  data.forEach(function(d) { byFactor[d.factor] = d; });

  chartEl.on('plotly_hover', function(eventData) {
    var pt = eventData.points[0];
    var row = byFactor[pt.y];        // y is the factor name (horizontal bars)
    if (!row) return;

    tip.querySelector('.div-tip-factor').textContent  = row.factor;
    tip.querySelector('.div-tip-measure').textContent = row.measure;
    document.getElementById('div-val-female').textContent = row.femalePercent.toFixed(1) + '%';
    document.getElementById('div-val-male').textContent   = row.malePercent.toFixed(1)   + '%';

    // only show the "click to view source" line if there is a source
    var srcLine = tip.querySelector('.div-tip-source');
    srcLine.style.display = row.sourceUrl ? 'block' : 'none';

    tip.style.display = 'block';
  });

  chartEl.on('plotly_unhover', function() {
    tip.style.display = 'none';
  });

  // click a bar → open its source in a new tab
  chartEl.on('plotly_click', function(eventData) {
    var pt  = eventData.points[0];
    var row = byFactor[pt.y];
    if (row && row.sourceUrl) {
      window.open(row.sourceUrl, '_blank', 'noopener');
    }
  });

  // keep the tooltip near the cursor but inside the viewport
  chartEl.addEventListener('mousemove', function(e) {
    var offset = 18;
    var left = e.clientX + offset;
    var top = e.clientY + offset;
    if (left + 230 > window.innerWidth)  left = e.clientX - 230 - offset;
    if (top + 150 > window.innerHeight) top  = e.clientY - 150 - offset;
    tip.style.left = left + 'px';
    tip.style.top  = top  + 'px';
  });
}


// load CSV, build traces and layout, draw the chart
d3.csv('diverging_bar_chart_data.csv').then(function(rawData) {
  var data   = parseDivergingData(rawData);
  var traces = buildDivergingTraces(data);
  var layout = buildDivergingLayout();

  Plotly.newPlot('diverging-chart', traces, layout, { displayModeBar: false }).then(function() {
    attachDivergingTooltip(data);
  });
});