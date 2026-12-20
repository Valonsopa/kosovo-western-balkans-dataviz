# Power BI Build Guide: *Kosova in the Western Balkans: Economy & Demographics*

Follow this guide from top to bottom in **Power BI Desktop**. All the data is already in `data/clean/`: 24 CSV files, 11 dimension tables and 13 fact tables.

---

## 0. What you have

| Folder | Content |
|---|---|
| `scripts/01_download.py` | Downloads raw data from the **World Bank API**, the **Kosova Agency of Statistics (ASK) PxWeb API** and **geoBoundaries** |
| `scripts/02_clean.py` | Cleans the raw data and builds the star-schema CSVs (the cleaning steps are explained at the top of the file) |
| `data/clean/*.csv` | Tables to load into Power BI |
| `powerbi/KosovoWB_theme.json` | Report theme (colours, fonts, card style) |
| `powerbi/kosovo_municipalities.topo.json` | Map shapes for the **Shape map** visual |

To refresh the data later, run:
```powershell
python scripts/01_download.py
```
```powershell
python scripts/02_clean.py
```
Then click **Refresh** in Power BI.

---

## 1. Load the data with Power Query

1. **Home → Transform data → Manage parameters → New parameter**. Name it `DataFolder`, Type: Text, Current value: the full path of `data\clean\` (ending with `\`).
2. **Home → New source → Blank query**, then open the Advanced Editor and paste this function. Name the query `fnLoadCsv`:
   ```m
   (fileName as text) as table =>
   let
       Source   = Csv.Document(File.Contents(DataFolder & fileName & ".csv"),
                               [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
       Promoted = Table.PromoteHeaders(Source, [PromoteAllScalars = true])
   in
       Promoted
   ```
3. For **each** table, create a blank query named after the file (for example `FactTradePartner`) with:
   ```m
   let
       Source = fnLoadCsv("FactTradePartner"),
       Typed  = Table.TransformColumnTypes(Source, {
                   {"Year", Int64.Type}, {"PartnerKey", type text},
                   {"ExportsEURm", type number}, {"ImportsEURm", type number}}, "en-US")
   in
       Typed
   ```
   > Always pass the **"en-US" culture** to `Table.TransformColumnTypes`. The CSVs use a decimal **point**, and an Albanian or German Windows setting would otherwise read `10.5` as `105`.
4. Set `fnLoadCsv` to **Enable load = off**, because it's a helper function and not a table.

### Transformations done in Power Query (show these in the presentation)

| Query | Step | Why |
|---|---|---|
| `FactGDP` | Select `Year`, then **Unpivot other columns** → `Component`, `ValueEURm`. Then add a conditional column `Side` = "Uses" for consumption, investment and exports, and "Minus" for imports | The GDP components arrive wide, but charts need long format |
| `FactWages` | Keep as is (Gross and Net side by side), then add a column `TaxAndContribPct = 1 - [NetWageEUR]/[GrossWageEUR]` | A derived column |
| `FactTradePartner` | Add a column `BalanceEURm = [ExportsEURm] - [ImportsEURm]` | Trade balance per partner |
| `FactLabour` | Change all rate columns to **Decimal number**, and **Replace errors** with null | Data quality |
| `DimPartner` | **Replace values** `"Other / Unspecified"` → `"Other"`, then **Trim** and **Clean** `PartnerCountry` | Tidy labels |
| `FactCensus` | **Group by** on `CensusYear` (just to *check*: 2024 = 1,585,566, 2011 = 1,739,825), then delete the step | Data validation |
| `DimMunicipality` | Add a column `Label = [Municipality] & " (" & [Region] & ")"` | Tooltip label |

The steps already done in Python are explained in the header of `scripts/02_clean.py`:
- unpivoting the JSON-stat cubes
- removing total rows
- matching **municipality names across 4 different spellings**
- translating Albanian labels
- harmonising units
- filling missing Kosova labour-survey values

---

## 2. Data model

This is a **constellation (galaxy) schema**: several fact tables share the same dimension tables.

```
                    DimCountry ─┐                 ┌─ DimIndicator
                                ▼                 ▼
                              FactIndicator (World Bank, 6 countries)
                                      ▲
 DimDate ──► FactCPI                  │
    │                               DimYear ◄──────────────────────────────┐
    └──────────(Year)──────────────►  │                                    │
                                      ├─► FactPopulation ◄── DimMunicipality ──► FactCensus ◄── DimAgeGroup
                                      ├─► FactLabour ◄──┐                                ▲
                                      ├─► FactUnemploymentAge ◄── DimGender ─────────────┘
                                      ├─► FactEmployment ◄──┘   ▲
                                      ├─► FactGVA ◄──────── DimActivity
                                      ├─► FactGDP, FactWages
                                      ├─► FactCPIGroup ◄─── DimCOICOP
                                      ├─► FactTradePartner ◄─ DimPartner
                                      └─► FactTradeHS ◄────── DimHSSection
```

Create these relationships in **Model view**. All are **many-to-one (*:1)** with a **single** cross-filter direction from the dimension to the fact:

| From (many) | To (one) |
|---|---|
| FactIndicator[CountryKey] | DimCountry[CountryKey] |
| FactIndicator[IndicatorKey] | DimIndicator[IndicatorKey] |
| FactIndicator[Year], FactPopulation[Year], FactLabour[Year], FactUnemploymentAge[Year], FactEmployment[Year], FactGVA[Year], FactGDP[Year], FactWages[Year], FactCPIGroup[Year], FactTradePartner[Year], FactTradeHS[Year] | DimYear[Year] |
| FactCPI[Date] | DimDate[Date] |
| DimDate[Year] | DimYear[Year] (a snowflake link, so the year slicer also filters the monthly CPI) |
| FactCensus[MunicipalityKey], FactPopulation[MunicipalityKey] | DimMunicipality[MunicipalityKey] |
| FactCensus[Gender], FactLabour[Gender], FactUnemploymentAge[Gender], FactEmployment[Gender] | DimGender[Gender] |
| FactCensus[AgeGroup] | DimAgeGroup[AgeGroup] |
| FactEmployment[ActivityCode], FactGVA[ActivityCode] | DimActivity[ActivityCode] |
| FactTradePartner[PartnerKey] | DimPartner[PartnerKey] |
| FactTradeHS[HSSection] | DimHSSection[HSSection] |
| FactCPIGroup[COICOPCode] | DimCOICOP[COICOPCode] |

**Design decisions you should be able to defend:**
- **FactCensus is not related to DimYear.** Censuses exist only for 2011 and 2024, so `FactCensus[CensusYear]` gets its own slicer and the measures pick the census year themselves.
- **DimGender has a "Total" row.** Survey **rates** (for example the unemployment rate) can't be added up from male and female rates, so the survey publishes a Total. Summable facts (census population, employment counts) contain only Male and Female.
- **Sort by column:**
  - `DimAgeGroup[AgeGroup]` → `SortOrder`
  - `DimGender[Gender]` → `SortOrder`
  - `DimCountry[Country]` → `SortOrder`
  - `DimDate[Month]` → `MonthNo`
- **Hide** every key column in the fact tables (right-click → Hide in report view), so users only see dimension fields.
- **Mark DimDate as a date table:** Table tools → Mark as date table → `Date`.
- **Data categories:** `DimCountry[Country]` = Country, `DimMunicipality[GeoName]` = Place.

---

## 3. DAX measures

Create an empty table to hold the measures: **Home → Enter data → name `_Measures`**, then delete the column it creates. Put the measures into **display folders**.

```dax
-- ===================== General =====================
Selected Year = SELECTEDVALUE ( DimYear[Year], 2024 )

-- ===================== World Bank (6 countries) =====================
Indicator Value = AVERAGE ( FactIndicator[Value] )

Indicator Value (Selected Year) =
CALCULATE ( [Indicator Value], DimYear[Year] = [Selected Year] )

WB6 Average =
CALCULATE ( AVERAGEX ( VALUES ( DimCountry[CountryKey] ), [Indicator Value] ),
            REMOVEFILTERS ( DimCountry ) )

Kosova Value =
CALCULATE ( [Indicator Value], DimCountry[CountryKey] = "XKX" )

Kosova vs WB6 =
[Kosova Value] - [WB6 Average]

Rank in WB6 =
VAR higherBetter = SELECTEDVALUE ( DimIndicator[HigherIsBetter] )
RETURN
IF ( HASONEVALUE ( DimCountry[CountryKey] ) && NOT ISBLANK ( [Indicator Value] ),
     RANKX ( ALL ( DimCountry ), [Indicator Value], , IF ( higherBetter = "0", ASC, DESC ), Dense ) )

GDP per capita USD     = CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = "gdp_pc_usd" )
GDP per capita PPP     = CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = "gdp_pc_ppp" )
GDP growth %           = CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = "gdp_growth" )
Inflation % (WB)       = CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = "inflation" )
Unemployment % (WB)    = CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = "unemployment" )
Remittances % GDP      = CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = "remittances_pct_gdp" )
Population (WB)        = CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = "population" )

-- ===================== Population (Census + estimates) =====================
Census Population =
SUM ( FactCensus[Population] )

Population 2024 = CALCULATE ( [Census Population], FactCensus[CensusYear] = 2024 )
Population 2011 = CALCULATE ( [Census Population], FactCensus[CensusYear] = 2011 )

Population Change % 2011-2024 =
-- the 4 northern municipalities have no 2011 census data: compare only the common ones
VAR common =
    FILTER ( VALUES ( DimMunicipality[MunicipalityKey] ), NOT ISBLANK ( [Population 2011] ) )
RETURN DIVIDE ( CALCULATE ( [Population 2024], common ) - CALCULATE ( [Population 2011], common ),
                CALCULATE ( [Population 2011], common ) )

Male Population (pyramid)   = - CALCULATE ( [Census Population], DimGender[Gender] = "Male" )
Female Population (pyramid) =   CALCULATE ( [Census Population], DimGender[Gender] = "Female" )

Population Density = DIVIDE ( [Population 2024], SUM ( DimMunicipality[AreaKm2] ) )

Share 65+ =
DIVIDE ( CALCULATE ( [Population 2024], DimAgeGroup[BroadAgeGroup] = "65+ Elderly" ),
         CALCULATE ( [Population 2024], REMOVEFILTERS ( DimAgeGroup ) ) )

Share 0-14 =
DIVIDE ( CALCULATE ( [Population 2024], DimAgeGroup[BroadAgeGroup] = "0-14 Children" ),
         CALCULATE ( [Population 2024], REMOVEFILTERS ( DimAgeGroup ) ) )

Female Share = DIVIDE ( [Female Population (pyramid)], [Census Population] )

Estimated Population = SUM ( FactPopulation[Population] )

-- ===================== Migration =====================
Emigrants (international)   = SUM ( FactPopulation[IntEmigration] )
Immigrants (international)  = SUM ( FactPopulation[IntImmigration] )
Net International Migration = [Immigrants (international)] - [Emigrants (international)]
Emigration per 1,000 = DIVIDE ( [Emigrants (international)], [Estimated Population] ) * 1000
Cumulative Emigrants 2017+ =
CALCULATE ( [Emigrants (international)],
            FILTER ( ALL ( DimYear[Year] ), DimYear[Year] <= MAX ( DimYear[Year] ) ) )

-- ===================== Labour market (LFS) =====================
-- Rates: use the survey "Total" row unless the user picked a gender

Unemployment Rate =
IF ( ISFILTERED ( DimGender[Gender] ),
     AVERAGE ( FactLabour[UnemploymentRate] ),
     CALCULATE ( AVERAGE ( FactLabour[UnemploymentRate] ), DimGender[Gender] = "Total" ) ) / 100

Youth Unemployment Rate =
IF ( ISFILTERED ( DimGender[Gender] ),
     AVERAGE ( FactLabour[YouthUnemploymentRate] ),
     CALCULATE ( AVERAGE ( FactLabour[YouthUnemploymentRate] ), DimGender[Gender] = "Total" ) ) / 100

Participation Rate =
IF ( ISFILTERED ( DimGender[Gender] ),
     AVERAGE ( FactLabour[ParticipationRate] ),
     CALCULATE ( AVERAGE ( FactLabour[ParticipationRate] ), DimGender[Gender] = "Total" ) ) / 100

Employment Rate =
IF ( ISFILTERED ( DimGender[Gender] ),
     AVERAGE ( FactLabour[EmploymentRate] ),
     CALCULATE ( AVERAGE ( FactLabour[EmploymentRate] ), DimGender[Gender] = "Total" ) ) / 100

NEET Rate =
IF ( ISFILTERED ( DimGender[Gender] ),
     AVERAGE ( FactLabour[NEETRate] ),
     CALCULATE ( AVERAGE ( FactLabour[NEETRate] ), DimGender[Gender] = "Total" ) ) / 100

Gender Gap Participation (pp) =
( CALCULATE ( AVERAGE ( FactLabour[ParticipationRate] ), DimGender[Gender] = "Male" )
- CALCULATE ( AVERAGE ( FactLabour[ParticipationRate] ), DimGender[Gender] = "Female" ) )

Unemployment Rate by Age =
IF ( ISFILTERED ( DimGender[Gender] ),
     AVERAGE ( FactUnemploymentAge[UnemploymentRate] ),
     CALCULATE ( AVERAGE ( FactUnemploymentAge[UnemploymentRate] ), DimGender[Gender] = "Total" ) ) / 100

Employed (000) = SUM ( FactEmployment[Employed000] )
Female Share of Employment =
DIVIDE ( CALCULATE ( [Employed (000)], DimGender[Gender] = "Female" ), [Employed (000)] )

Avg Net Wage € =
CALCULATE ( AVERAGE ( FactWages[NetWageEUR] ), FactWages[Sector] = "All sectors" )
Public Net Wage €  = CALCULATE ( AVERAGE ( FactWages[NetWageEUR] ), FactWages[Sector] = "Public sector" )
Private Net Wage € = CALCULATE ( AVERAGE ( FactWages[NetWageEUR] ), FactWages[Sector] = "Private Sector" )
Public-Private Wage Gap % = DIVIDE ( [Public Net Wage €] - [Private Net Wage €], [Private Net Wage €] )

-- ===================== Economy (ASK, million EUR) =====================
GDP €m = SUM ( FactGDP[GDP] )
GDP €bn = DIVIDE ( [GDP €m], 1000 )
GDP per capita € = AVERAGE ( FactGDP[GDPperCapitaEUR] )
GDP €m PY = CALCULATE ( [GDP €m], DimYear[Year] = MAX ( DimYear[Year] ) - 1, REMOVEFILTERS ( DimYear ) )
Nominal GDP Growth % = DIVIDE ( [GDP €m] - [GDP €m PY], [GDP €m PY] )
GVA €m = SUM ( FactGVA[GVA_EURm] )
GVA Share = DIVIDE ( [GVA €m], CALCULATE ( [GVA €m], REMOVEFILTERS ( DimActivity ) ) )
Household Consumption % GDP = DIVIDE ( SUM ( FactGDP[Householdconsumption] ), [GDP €m] )
Investment % GDP = DIVIDE ( SUM ( FactGDP[InvestmentGFCF] ), [GDP €m] )

-- ===================== Trade (ASK, million EUR) =====================
Exports €m = SUM ( FactTradePartner[ExportsEURm] )
Imports €m = SUM ( FactTradePartner[ImportsEURm] )
Trade Balance €m = [Exports €m] - [Imports €m]
Export Coverage % = DIVIDE ( [Exports €m], [Imports €m] )
Total Trade €m = [Exports €m] + [Imports €m]
Exports €m PY = CALCULATE ( [Exports €m], DimYear[Year] = MAX ( DimYear[Year] ) - 1, REMOVEFILTERS ( DimYear ) )
Exports YoY % = DIVIDE ( [Exports €m] - [Exports €m PY], [Exports €m PY] )
Imports €m PY = CALCULATE ( [Imports €m], DimYear[Year] = MAX ( DimYear[Year] ) - 1, REMOVEFILTERS ( DimYear ) )
Imports YoY % = DIVIDE ( [Imports €m] - [Imports €m PY], [Imports €m PY] )
Partner Share of Imports = DIVIDE ( [Imports €m], CALCULATE ( [Imports €m], REMOVEFILTERS ( DimPartner ) ) )
EU Share of Exports = DIVIDE ( CALCULATE ( [Exports €m], DimPartner[Region] = "EU-27" ),
                               CALCULATE ( [Exports €m], REMOVEFILTERS ( DimPartner ) ) )
Exports by HS €m = SUM ( FactTradeHS[ExportsEURm] )
Imports by HS €m = SUM ( FactTradeHS[ImportsEURm] )

-- ===================== Prices =====================
CPI YoY % (monthly) = AVERAGE ( FactCPI[YoYChange] ) / 100
CPI Index (2015=100) = AVERAGE ( FactCPI[Index2015] )
Avg Annual Inflation % = AVERAGEX ( VALUES ( DimDate[YearMonth] ), [CPI YoY % (monthly)] )
Peak Inflation % =
MAXX ( ALL ( DimDate[YearMonth] ), [CPI YoY % (monthly)] )
Peak Inflation Month =
VAR peak = [Peak Inflation %]
RETURN MAXX ( FILTER ( ALL ( DimDate[YearMonth] ), [CPI YoY % (monthly)] = peak ), DimDate[YearMonth] )
Latest CPI YoY % =
VAR lastDate = CALCULATE ( MAX ( FactCPI[Date] ), REMOVEFILTERS ( DimDate ), NOT ISBLANK ( FactCPI[YoYChange] ) )
RETURN CALCULATE ( [CPI YoY % (monthly)], REMOVEFILTERS ( DimDate ), FactCPI[Date] = lastDate )
COICOP Change % = AVERAGE ( FactCPIGroup[AnnualChangePct] ) / 100

-- ===================== Dynamic titles =====================
Title Overview = "Kosova at a glance — " & [Selected Year]
Title Compare  = SELECTEDVALUE ( DimIndicator[Indicator], "Indicator" ) & " (" &
                 SELECTEDVALUE ( DimIndicator[Unit] ) & "), " & [Selected Year]
```
> **Formats:** measures that are percentages (`/100`, `DIVIDE` ratios) use *Percentage, 1 decimal*. The € measures use *Whole number with thousands separator*.

---

## 4. Report pages (9 pages, 16:9, 1280 × 720)

**Apply the theme:** View → Themes → Browse for themes → `powerbi/KosovoWB_theme.json`.

**Common layout on every page:**
- A **left navy bar** (rectangle, `#0F1B3D`, 200 px wide) holding **page navigator** buttons (Insert → Buttons → Navigator → Page navigator)
- A **title** text box at the top with a subtitle that names the source
- A **slicer row** on the right: Year (single select, default **2024**, Dropdown) and Gender where relevant
- Use **Sync slicers** (View → Sync slicers) so the Year selection follows the user across pages

**Interaction rule:** trend charts show all years, so on each page use *Format → Edit interactions* and set the **Year slicer → None** for trend visuals.

### Page 1: Overview *"Kosova at a glance"*
- 6 **KPI cards** (new Card visual): Population 2024 (census), GDP €bn, GDP per capita €, Unemployment Rate, Latest CPI YoY %, Remittances % GDP (Kosova).
- **Line chart:** GDP per capita PPP over years, legend = Country (Kosova highlighted, the others grey).
- **Clustered bar:** `Rank in WB6` table → a **matrix** with Indicator in rows and Country in columns showing `Indicator Value (Selected Year)`, with **conditional formatting** (background colour scale, reversed when HigherIsBetter = 0).
- **Smart narrative** or a text box with 3 key insights.

### Page 2: Population & Demographics
- Slicer: `FactCensus[CensusYear]` (2011 | 2024), plus Region.
- Cards: Population 2024, Change % 2011-2024, Share 0-14, Share 65+, Density.
- **Population pyramid:** *Clustered bar*, Y = DimAgeGroup[AgeGroup] (sorted descending), X = `Male Population (pyramid)` and `Female Population (pyramid)`. Overlap 100%, and a custom format string `#,0;#,0` so the negative male values display as positive.
- **Shape map:** Format → Map settings → Custom map → `powerbi/kosovo_municipalities.topo.json`. Location = DimMunicipality[GeoName], colour saturation = `Population Change % 2011-2024`.
- **Line:** Estimated Population 2012-2025 (FactPopulation).
- **Table:** Municipality, Region, Population 2024, Change %, Density, with data bars.

### Page 3: Migration & Diaspora
- Cards: Emigrants (int'l) in the selected year, Net International Migration, Emigration per 1,000, Remittances % GDP.
- **Column chart:** International emigration vs. immigration by year (2017-2025).
- **Bar:** Top 15 municipalities by `Emigration per 1,000` (Top N filter).
- **Line:** Remittances % GDP, all 6 countries.
- **Line:** Net migration (WB), all 6 countries.

### Page 4: Labour Market
- Gender slicer (tiles: Male / Female, **visual-level filter: IsTotal = 0**).
- Cards: Unemployment Rate, Youth Unemployment Rate, Participation Rate, Employment Rate, NEET Rate.
- **Line:** Unemployment Rate by year with Gender as the legend (2012-2024).
- **Column:** `Unemployment Rate by Age` by AgeGroupLFS (exclude "15-64").
- **Stacked bar:** Employed (000) by DimActivity[ActivityShort], legend = Gender, top 10.
- **Line:** Public vs. Private Net Wage € (2012-2025).
- **Card:** Gender Gap Participation (pp).

### Page 5: Economy & GDP
- Cards: GDP €bn, Nominal GDP Growth %, GDP per capita €, Investment % GDP.
- **Column:** GDP €m by year.
- **Treemap:** GVA €m by DimActivity[Sector] → ActivityShort (drill down).
- **Stacked column (100%):** GVA Share by Sector over the years.
- **Line:** GDP growth % for the 6 countries (WB), Kosova highlighted.
- **Waterfall:** FactGDP components after the Power Query unpivot (Household + Government + Investment + Exports − Imports = GDP).

### Page 6: Foreign Trade
- Cards: Exports €m, Imports €m, Trade Balance €m, Export Coverage %, EU Share of Exports.
- **Line/area:** Exports and Imports by year (2010-2025).
- **Bar:** Top 10 import partners and top 10 export partners (two visuals, Top N filter).
- **Donut:** Imports by DimPartner[Region].
- **Treemap:** Imports by HS section, plus a bar of Exports by HS section.
- **Drill-through page (hidden):** "Partner details". Right-click any partner → shows the yearly history for that partner.

### Page 7: Prices & Inflation
- Cards: Latest CPI YoY %, Peak Inflation % (+ Peak Inflation Month), Avg Annual Inflation % for the selected year.
- **Line:** CPI YoY % (monthly) by DimDate[Date] 2010-2026, with a constant line at 2% (the ECB target).
- **Matrix heatmap:** COICOP group × Year, `COICOP Change %`, with a diverging colour scale.
- **Bar:** COICOP Change % by group for the selected year.
- **Line:** Inflation % (WB) for the 6 countries.

### Page 8: Western Balkans Comparison
- Slicer: `DimIndicator[Indicator]` (single select, dropdown) and `DimIndicator[Category]`.
- **Dynamic title:** a card showing the measure `Title Compare`.
- **Bar:** Indicator Value (Selected Year) by Country, sorted, with a **constant line** = WB6 Average.
- **Line:** Indicator Value by Year and Country.
- **Scatter:** X = GDP per capita PPP, Y = Unemployment % (WB), size = Population (WB), legend = Country, **Play axis = Year**.
- **Table:** Country, EUStatus, Currency, AreaKm2.

### Page 9: About & Methodology
- Sources with links, the cleaning steps (bullet list), a picture of the model (screenshot of Model view), and your name.

### Extra features (they impress in the presentation)
- **Tooltip page:** create a page sized as *Tooltip* showing a country's mini trend, and assign it to the bars on Page 8.
- **Bookmarks:** on Page 6, a toggle between "Exports" and "Imports" views.
- **Drill-through:** Page 6 → Partner details; Page 2 → Municipality details.
- **Field parameter (optional):** Modeling → New parameter → Fields, to switch the Page 1 line between GDP pc, Unemployment and Inflation.

---

## 5. Publish to Power BI Service
1. **File → Save** as `Kosovo_WesternBalkans.pbix`.
2. **Home → Publish** → sign in with your **university account** → choose *My workspace* (or a course workspace).
3. In the Service, open the report and check that every page looks the same as on your computer.
4. (Optional) **Create a dashboard:** pin the KPI cards from Page 1.
5. (Optional) Set up a **scheduled refresh**. This needs an on-premises data gateway because the data comes from local CSV files. Without one, just republish when the data changes.
6. Share the link with your professor: **Share** → enter their e-mail, or *File → Embed report → Publish to web* if your organisation allows it.
