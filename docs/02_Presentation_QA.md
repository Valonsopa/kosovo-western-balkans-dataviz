# Presentation preparation: likely questions & answers

## About the data
**Why these sources?**
They are official. The World Bank WDI is the standard source for international comparisons. The Kosovo Agency of Statistics (ASK) is the national statistics office and has municipality-level detail. Both have public APIs, so the download can be repeated with one script.

**How did you get the data?**
`scripts/01_download.py` calls the World Bank REST API (`api.worldbank.org/v2/...`) and the ASK **PxWeb** API. For ASK, it sends a POST query that selects all values and asks for the `json-stat2` format. Map boundaries come from geoBoundaries.

**What cleaning did you do?** (The most important question. Be ready to show `02_clean.py` and Power Query.)
1. **Flattening:** JSON-stat cubes are unpivoted into long tables (one row per combination).
2. **Removing totals:** rows like KOSOVA, Total, Gjithsej, GDP and GVA were dropped. Summing totals and details together would double-count. Totals are rebuilt by DAX measures.
3. **Matching municipality names:** the same municipality appears as *Gllogoc / Drenas*, *Pristina / Prishtinë*, *Klin / Klinë*, *Mitrovica Veriore / Mitrovica e V. / North Mitrovica*. The fix normalises them (lower case, no diacritics) plus an alias table, and the script **stops with an error** if a name can't be matched. That check is how "Klin" was caught.
4. **Translation:** Albanian labels (Gjinia, Viti, Eksport) are translated to English.
5. **Units:** thousand € are converted to million €, and data types are set explicitly with the en-US culture in Power Query.
6. **Missing values:** Kosovo has no ILO-modelled unemployment at the World Bank, so the national estimate fills the gap. The `ValueSource` column records this.
7. **Outdated codes:** ASK still labels Serbia as "Serbia 06/2005" (code XS) and uses the old name for North Macedonia. Both are mapped to modern names and grouped into world regions.
8. **Derived data:** municipality and country **areas** are computed from the boundary polygons using a spherical-area formula.

**Any data quality problems?**
- The 4 northern municipalities have **no 2011 census data**, so the 2011→2024 change only uses comparable municipalities. The DAX measure handles this.
- The ASK population estimates drop sharply after 2022. This is because the estimates were **re-based on Census 2024**; it is not a real one-year collapse.
- The newest years are incomplete in some indicators (for example 2025 at the World Bank). In that case the visuals show the latest available year.

## About the model
**Why a star (constellation) schema?**
Facts (numbers) are kept apart from dimensions (descriptions). Filters flow from one side to many, the model stays small, and one slicer (for example Year) can filter many fact tables at once.

**Why is FactCensus not related to DimYear?**
A census happens only in 2011 and 2024, while most facts are yearly. A separate census-year slicer avoids misleading year filtering.

**Why does DimGender contain "Total"?**
The Labour Force Survey publishes **rates**. The total unemployment rate is not male + female (they need weights), so the survey's own Total row is used. Summable facts (population, employment counts) contain only Male and Female.

**Single or bidirectional filters?**
Single, from dimension to fact. This avoids ambiguous filter paths and is faster.

## About DAX
- `CALCULATE` changes the filter context. For example, `[Kosovo Value]` forces `CountryKey = "XKX"`.
- `REMOVEFILTERS` / `ALL` ignore a filter. They are used for the **WB6 average** and for shares (part / total).
- `RANKX` produces the 1-6 ranking. Its direction depends on `HigherIsBetter`: lower inflation and unemployment are better.
- `DIVIDE` instead of `/` avoids division-by-zero errors.
- Time intelligence: PY (previous-year) measures compare the current year with `MAX(Year) - 1`.

## About the web app
**How does it show the same data as Power BI?**
`03_export_web.py` exports the **same clean CSV tables** to one JSON file. `src/data/measures.js` contains a JavaScript version of every DAX measure (same names), so the numbers match.

**Architecture:**
- React + Vite, with React Router (one route per Power BI page).
- A React Context holds the global filters, which act like synced slicers.
- Reusable D3 chart components: line, bar, column (grouped/stacked/100%), pyramid, treemap, donut, heatmap, scatter, choropleth map.
- D3 is used for scales, shapes, `d3-hierarchy` (treemap) and `d3-geo` (maps). React renders the SVG.

**Power BI features reproduced:**

| Power BI feature | Web app equivalent |
|---|---|
| Slicers | Dropdowns and segmented buttons |
| Synced slicers | Shared context |
| Tooltips | Hover tooltips |
| Drill-through | Click a partner on the Trade page |
| Bookmarks | Imports/Exports toggle |
| Field parameter | Indicator picker on the Comparison page |
| Conditional formatting | Scorecard ranks, heatmap |
| "See data" | Chart/Table toggle on each card |

**Accessibility & design:** the categorical colours were checked for colour-blind safety, and lines have direct end labels. Every chart has a table view. Status colours always come with ▲/▼ arrows and text.

## Key findings (have these ready)
1. Kosovo's population fell about **9%** between the 2011 and 2024 censuses. The 0-14 share fell and the 65+ share rose, so the population is **ageing**.
2. **Emigration** was highest in 2021-2022 (about 42,000 people per year) and still about 37,000 in 2024. In total, about 226,000 people left between 2017 and 2024.
3. Remittances are worth about **17% of GDP**, the highest share in the Western Balkans.
4. Unemployment fell from about **31% (2012) to about 11% (2024)**, but female participation is only about 26%. Youth unemployment and NEET rates remain high.
5. There is a structural **trade deficit**: imports are about **6-7 times** exports, and the main import partners are Türkiye, Germany and China.
6. Inflation peaked at **14.2% in July 2022** (energy and food) and then came down.
7. Kosovo has the lowest GDP per capita (PPP) of the six countries, but has grown steadily.
