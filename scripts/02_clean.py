"""
STEP 2 - Clean, transform and model the raw data into a STAR SCHEMA (CSV files for Power BI).

Main cleaning operations (explain these in the presentation):
  1. JSON-stat2 cubes from ASK are "flattened" (unpivoted) into long tables.
  2. Total / aggregate rows (KOSOVA, Total, Gjithsej, GDP, GVA ...) are removed so
     Power BI can SUM without double counting - totals are rebuilt with DAX measures.
  3. Municipality names come in 3+ spellings (Gllogoc/Drenas, Pristina/Prishtine,
     Mitrovica Veriore/North Mitrovica ...) -> normalised + mapped to one key.
  4. Albanian labels (Gjinia, Viti, Eksport ...) are translated to English.
  5. Units are harmonised (thousand EUR -> million EUR, '000 persons kept with suffix).
  6. World Bank: Kosova has no ILO-modelled labour data -> we fall back to the
     national estimate and record it in column ValueSource.
  7. Empty values (None / "..") are dropped; years limited to 2010-2025.
  8. Lookup (dimension) tables are generated: Country, Indicator, Year, Date,
     Municipality (+ region and area computed from the boundaries), Gender,
     AgeGroup, Partner country (+ world region), Activity (NACE), HS section, COICOP.

Output: data/clean/*.csv  (UTF-8 with BOM)
Run:    python scripts/02_clean.py
"""
import csv
import json
import math
import re
import unicodedata
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
CLEAN = ROOT / "data" / "clean"
CLEAN.mkdir(parents=True, exist_ok=True)
YEAR_MIN, YEAR_MAX = 2010, 2025


# ----------------------------------------------------------------------------- helpers
def write_csv(name, rows, cols):
    with open(CLEAN / f"{name}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for r in rows:
            w.writerow({c: r.get(c, "") for c in cols})
    print(f"  {name:28} {len(rows):6} rows")


def jsonstat_rows(fname):
    """Flatten a JSON-stat2 cube into a list of dicts {dimLabel: categoryLabel, ..., 'value': v}."""
    d = json.loads((RAW / "ask" / f"{fname}.json").read_text(encoding="utf-8"))
    ids, sizes = d["id"], d["size"]
    cats = []
    for k in ids:
        c = d["dimension"][k]["category"]
        idx = c["index"]
        order = sorted(idx, key=idx.get) if isinstance(idx, dict) else idx
        cats.append([c["label"].get(code, code) for code in order])
    values = d["value"]
    if isinstance(values, dict):  # sparse cube
        values = [values.get(str(i)) for i in range(math.prod(sizes))]
    out = []
    for flat, v in enumerate(values):
        if v is None:
            continue
        row, rem = {}, flat
        for pos in range(len(ids) - 1, -1, -1):
            row[pos] = cats[pos][rem % sizes[pos]]
            rem //= sizes[pos]
        out.append({**{i: row[i].strip() for i in range(len(ids))}, "value": v})
    return out


def norm(s):
    s = unicodedata.normalize("NFKD", s.lower().replace("municipality of", ""))
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", s).strip()


def title(s):
    small = {"and", "of", "the", "de", "da", "del"}
    return " ".join(w if w in small else w.capitalize() for w in s.lower().split())


# ----------------------------------------------------------------------------- dimensions
COUNTRIES = [
    # key, name, iso2, capital, currency, EU status (end of 2025), sort
    ("XKX", "Kosova", "XK", "Prishtinë", "EUR", "Potential candidate", 1),
    ("ALB", "Albania", "AL", "Tirana", "ALL", "Candidate (negotiating)", 2),
    ("SRB", "Serbia", "RS", "Belgrade", "RSD", "Candidate (negotiating)", 3),
    ("MKD", "North Macedonia", "MK", "Skopje", "MKD", "Candidate (negotiating)", 4),
    ("MNE", "Montenegro", "ME", "Podgorica", "EUR", "Candidate (negotiating)", 5),
    ("BIH", "Bosnia and Herzegovina", "BA", "Sarajevo", "BAM", "Candidate", 6),
]
# validated colour-blind-safe categorical order (same in Power BI theme and web app)
COUNTRY_COLORS = {"XKX": "#257DE0", "ALB": "#F47230", "SRB": "#00B894",
                  "MKD": "#F2A600", "MNE": "#EE7FAC", "BIH": "#008A17"}

# Municipality: canonical name -> region (7 official districts / regions)
MUNICIPALITIES = {
    "Prishtinë": "Prishtinë", "Fushë Kosovë": "Prishtinë", "Obiliq": "Prishtinë", "Lipjan": "Prishtinë",
    "Podujevë": "Prishtinë", "Drenas": "Prishtinë", "Graçanicë": "Prishtinë", "Novobërdë": "Prishtinë",
    "Mitrovicë": "Mitrovicë", "Mitrovicë e Veriut": "Mitrovicë", "Vushtrri": "Mitrovicë", "Skenderaj": "Mitrovicë",
    "Zveçan": "Mitrovicë", "Zubin Potok": "Mitrovicë", "Leposaviq": "Mitrovicë",
    "Pejë": "Pejë", "Istog": "Pejë", "Klinë": "Pejë",
    "Gjakovë": "Gjakovë", "Deçan": "Gjakovë", "Junik": "Gjakovë", "Rahovec": "Gjakovë",
    "Prizren": "Prizren", "Dragash": "Prizren", "Suharekë": "Prizren", "Malishevë": "Prizren", "Mamushë": "Prizren",
    "Ferizaj": "Ferizaj", "Kaçanik": "Ferizaj", "Shtime": "Ferizaj", "Shtërpcë": "Ferizaj", "Hani i Elezit": "Ferizaj",
    "Gjilan": "Gjilan", "Kamenicë": "Gjilan", "Viti": "Gjilan", "Ranillug": "Gjilan", "Partesh": "Gjilan", "Kllokot": "Gjilan",
}
MUNI_KEY = {norm(n): i + 1 for i, n in enumerate(MUNICIPALITIES)}
ALIASES = {
    "gllogoc": "drenas", "gjakova": "gjakove", "klina": "kline", "klin": "kline", "fushe kosovo": "fushe kosove",
    "kamenica": "kamenice", "mitrovica": "mitrovice", "peja": "peje", "podujeva": "podujeve",
    "pristina": "prishtine", "sknderaj": "skenderaj", "suhareka": "suhareke", "zveqan": "zvecan",
    "malisheva": "malisheve", "mamusha": "mamushe", "han i elezit": "hani i elezit",
    "gracanica": "gracanice", "mitrovica veriore": "mitrovice e veriut", "mitrovica e v.": "mitrovice e veriut",
    "north mitrovica": "mitrovice e veriut",
}
TOTAL_LABELS = {"kosova", "kosovo", "total", "gjithsej"}


def muni_key(name):
    n = norm(name)
    n = ALIASES.get(n, n)
    if n in TOTAL_LABELS:
        return None
    if n not in MUNI_KEY:
        raise KeyError(f"Unmapped municipality: {name!r}")
    return MUNI_KEY[n]


def ring_area_km2(coords):
    """Spherical polygon area (same formula as turf.js / d3) in km2."""
    r, total = 6378.137, 0.0
    for (x1, y1), (x2, y2) in zip(coords, coords[1:] + coords[:1]):
        total += math.radians(x2 - x1) * (2 + math.sin(math.radians(y1)) + math.sin(math.radians(y2)))
    return abs(total * r * r / 2)


def feature_area(geom):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    return sum(ring_area_km2(p[0]) - sum(ring_area_km2(h) for h in p[1:]) for p in polys)


def feature_centroid(geom):
    """area-weighted centroid (lon, lat) of the outer rings - used for the bubble map in Power BI"""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    A = cx = cy = 0.0
    for p in polys:
        ring = p[0]
        for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
            c = x0 * y1 - x1 * y0
            A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
    return cx / (3 * A), cy / (3 * A)


AGE_ORDER = ["0-4", "5-9", "10-14", "15-19", "20-24", "25-29", "30-34", "35-39", "40-44",
             "45-49", "50-54", "55-59", "60-64", "65-69", "70-74", "75-79", "80-84", "85+"]


def broad_age(a):
    lo = int(a.split("-")[0].rstrip("+"))
    return "0-14 Children" if lo < 15 else ("15-64 Working age" if lo < 65 else "65+ Elderly")


EU27 = set("AT BE BG HR CY CZ DK EE FI FR DE GR EL HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split())
WB5 = set("AL RS MK ME BA CS XS XM YU".split())  # incl. old Serbia/Montenegro/Yugoslavia codes
OTHER_EUROPE = set("CH NO IS LI GB UK TR UA RU BY MD MC SM VA AD GI FO GG JE IM XK".split())
AMERICAS = set(("US CA MX BR AR CL CO PE VE EC UY PY BO CR PA GT HN SV NI DO CU JM HT TT BS BB BZ GY SR AG AI "
                "AW BM KY DM GD KN LC VC VG VI MS TC PR AN CW SX GL PM GF GP MQ FK BQ BL MF").split())
AFRICA = set(("DZ EG LY MA TN SD SS ET ER DJ SO KE UG TZ RW BI CD CG CF CM GA GQ TD NE NG BJ TG GH CI BF ML "
              "SN GM GN GW SL LR MR CV ST AO ZM ZW MW MZ MG MU SC KM NA BW ZA LS SZ RE YT SH EH IO").split())
OCEANIA = set("AU NZ PG FJ SB VU NC PF WS TO KI TV NR PW FM MH CK NU TK WF AS GU MP UM NF CX CC PN HM".split())
ASIA = set(("CN JP KR KP IN PK BD LK NP BT MV AF IR IQ SY LB JO IL PS SA AE QA KW BH OM YE TH VN LA KH MM MY "
            "SG ID PH BN TL MN KZ UZ TM KG TJ AZ AM GE HK MO TW CY BU").split()) - EU27


# ASK keeps outdated / ISO-style long names -> modern short names
PARTNER_NAMES = {
    "XS": "Serbia", "XM": "Montenegro (old code)", "MK": "North Macedonia", "CS": "Serbia and Montenegro",
    "TR": "Türkiye", "KR": "South Korea", "KP": "North Korea", "RU": "Russia", "IR": "Iran", "SY": "Syria",
    "MD": "Moldova", "TW": "Taiwan", "TZ": "Tanzania", "VN": "Vietnam", "LA": "Laos", "BO": "Bolivia",
    "VE": "Venezuela", "CD": "DR Congo", "FM": "Micronesia", "PS": "Palestine", "CZ": "Czechia",
    "XL": "Melilla", "XC": "Ceuta", "YU": "Yugoslavia (former)",
}


def partner_region(iso2):
    if iso2 in EU27 or iso2 in ("XC", "XL"): return "EU-27"  # Ceuta & Melilla (Spain)
    if iso2 in WB5: return "Western Balkans"
    if iso2 in OTHER_EUROPE: return "Other Europe"
    if iso2 in AMERICAS: return "Americas"
    if iso2 in ASIA: return "Asia"
    if iso2 in AFRICA or iso2 in OCEANIA: return "Africa & Oceania"
    return "Other / Unspecified"


NACE_SECTOR = {**{c: "Agriculture" for c in "A"}, **{c: "Industry" for c in "BCDE"}, "F": "Construction",
               **{c: "Services" for c in "GHIJKLMNOPQRSTU"}}

INDICATORS = {  # key: (display name, category, unit, format, higher_is_better)
    "population": ("Population", "Demography", "persons", "#,0", ""),
    "pop_growth": ("Population growth", "Demography", "% per year", "0.0", "1"),
    "life_expectancy": ("Life expectancy at birth", "Demography", "years", "0.0", "1"),
    "fertility_rate": ("Fertility rate", "Demography", "births per woman", "0.00", ""),
    "urban_pct": ("Urban population", "Demography", "% of population", "0.0", ""),
    "age_0_14_pct": ("Population aged 0-14", "Demography", "% of population", "0.0", ""),
    "age_65_plus_pct": ("Population aged 65+", "Demography", "% of population", "0.0", ""),
    "net_migration": ("Net migration", "Migration", "persons", "#,0", "1"),
    "gdp_usd": ("GDP", "Economy", "current US$", "#,0", "1"),
    "gdp_pc_usd": ("GDP per capita", "Economy", "current US$", "#,0", "1"),
    "gdp_pc_ppp": ("GDP per capita, PPP", "Economy", "current international $", "#,0", "1"),
    "gdp_growth": ("GDP growth", "Economy", "% annual", "0.0", "1"),
    "inflation": ("Inflation (consumer prices)", "Prices", "% annual", "0.0", "0"),
    "unemployment": ("Unemployment rate", "Labour", "% of labour force", "0.0", "0"),
    "youth_unemployment": ("Youth unemployment rate (15-24)", "Labour", "% of youth labour force", "0.0", "0"),
    "lf_participation": ("Labour force participation", "Labour", "% of population 15+", "0.0", "1"),
    "lf_participation_female": ("Female labour force participation", "Labour", "% of female pop. 15+", "0.0", "1"),
    "remittances_pct_gdp": ("Personal remittances received", "Migration", "% of GDP", "0.0", ""),
    "remittances_usd": ("Personal remittances received", "Migration", "current US$", "#,0", ""),
    "exports_pct_gdp": ("Exports of goods and services", "Trade", "% of GDP", "0.0", "1"),
    "imports_pct_gdp": ("Imports of goods and services", "Trade", "% of GDP", "0.0", ""),
    "fdi_pct_gdp": ("Foreign direct investment, net inflows", "Economy", "% of GDP", "0.0", "1"),
    "agriculture_pct_gdp": ("Agriculture value added", "Economy", "% of GDP", "0.0", ""),
    "industry_pct_gdp": ("Industry value added", "Economy", "% of GDP", "0.0", ""),
    "services_pct_gdp": ("Services value added", "Economy", "% of GDP", "0.0", ""),
    "internet_users_pct": ("Internet users", "Digital", "% of population", "0.0", "1"),
}
NAT_FALLBACK = {"unemployment": "unemployment_nat", "youth_unemployment": "youth_unemployment_nat",
                "lf_participation": "lf_participation_nat"}


def build():
    print("Writing clean tables to", CLEAN)

    # --- DimYear
    def period(y):
        if y <= 2014: return "2010-14 Post-crisis"
        if y <= 2019: return "2015-19 Steady growth"
        if y <= 2021: return "2020-21 COVID shock"
        return "2022-26 Inflation & recovery"
    write_csv("DimYear", [{"Year": y, "Period": period(y), "Decade": f"{y // 10 * 10}s",
                           "IsCensusYear": int(y in (2011, 2024))} for y in range(YEAR_MIN, YEAR_MAX + 2)],
              ["Year", "Period", "Decade", "IsCensusYear"])

    # --- DimDate (monthly, for the CPI)
    months = []
    for y in range(YEAR_MIN, 2027):
        for m in range(1, 13):
            d = date(y, m, 1)
            months.append({"Date": d.isoformat(), "Year": y, "MonthNo": m, "Month": d.strftime("%b"),
                           "Quarter": f"Q{(m - 1) // 3 + 1}", "YearMonth": d.strftime("%Y-%m")})
    write_csv("DimDate", months, ["Date", "Year", "MonthNo", "Month", "Quarter", "YearMonth"])

    # --- DimCountry (+ area from boundaries)
    rows = []
    for key, name, iso2, cap, cur, eu, sort in COUNTRIES:
        g = json.loads((RAW / "geo" / f"country_{key}.geojson").read_text(encoding="utf-8"))
        area = sum(feature_area(f["geometry"]) for f in g["features"])
        rows.append({"CountryKey": key, "Country": name, "ISO2": iso2, "Capital": cap, "Currency": cur,
                     "EUStatus": eu, "AreaKm2": round(area), "IsKosovo": int(key == "XKX"),
                     "Color": COUNTRY_COLORS[key], "SortOrder": sort})
    write_csv("DimCountry", rows, ["CountryKey", "Country", "ISO2", "Capital", "Currency", "EUStatus",
                                   "AreaKm2", "IsKosovo", "Color", "SortOrder"])

    # --- DimIndicator + FactIndicator (World Bank)
    meta = json.loads((RAW / "wb" / "_indicators.json").read_text(encoding="utf-8"))
    write_csv("DimIndicator", [{"IndicatorKey": k, "Indicator": v[0], "Category": v[1], "Unit": v[2],
                                "Format": v[3], "HigherIsBetter": v[4], "WB_Code": meta[k]["code"],
                                "Definition": meta[k]["note"][:400]} for k, v in INDICATORS.items()],
              ["IndicatorKey", "Indicator", "Category", "Unit", "Format", "HigherIsBetter", "WB_Code", "Definition"])

    def wb(key):
        rows = json.loads((RAW / "wb" / f"{key}.json").read_text(encoding="utf-8"))
        return {(r["countryiso3code"], int(r["date"])): r["value"] for r in rows if r["value"] is not None}

    fact = []
    for key in INDICATORS:
        vals, src = wb(key), {}
        src = {k: "World Bank (ILO modelled)" if key in NAT_FALLBACK else "World Bank" for k in vals}
        if key in NAT_FALLBACK:  # fill gaps (Kosova) from the national estimate
            for k, v in wb(NAT_FALLBACK[key]).items():
                if k not in vals:
                    vals[k], src[k] = v, "World Bank (national estimate)"
        for (c, y), v in sorted(vals.items()):
            if YEAR_MIN <= y <= YEAR_MAX:
                fact.append({"CountryKey": c, "Year": y, "IndicatorKey": key, "Value": round(v, 4),
                             "ValueSource": src[(c, y)]})
    write_csv("FactIndicator", fact, ["CountryKey", "Year", "IndicatorKey", "Value", "ValueSource"])

    # --- DimMunicipality (+ area from boundaries)
    geo = json.loads((RAW / "geo" / "kosovo_municipalities.geojson").read_text(encoding="utf-8"))
    areas, geo_names, cents = {}, {}, {}
    for f in geo["features"]:
        k = muni_key(f["properties"]["shapeName"])
        areas[k] = feature_area(f["geometry"])
        geo_names[k] = f["properties"]["shapeName"]
        cents[k] = feature_centroid(f["geometry"])
    write_csv("DimMunicipality", [{"MunicipalityKey": i + 1, "Municipality": n, "Region": r,
                                   "AreaKm2": round(areas[i + 1], 1), "GeoName": geo_names[i + 1],
                                   "Longitude": round(cents[i + 1][0], 5), "Latitude": round(cents[i + 1][1], 5)}
                                  for i, (n, r) in enumerate(MUNICIPALITIES.items())],
              ["MunicipalityKey", "Municipality", "Region", "AreaKm2", "GeoName", "Longitude", "Latitude"])

    # "Total" exists because survey RATES (FactLabour) cannot be summed from Male + Female
    write_csv("DimGender", [{"Gender": "Male", "SortOrder": 1, "IsTotal": 0}, {"Gender": "Female", "SortOrder": 2, "IsTotal": 0},
                            {"Gender": "Total", "SortOrder": 3, "IsTotal": 1}], ["Gender", "SortOrder", "IsTotal"])
    write_csv("DimAgeGroup", [{"AgeGroup": a, "SortOrder": i + 1, "BroadAgeGroup": broad_age(a)}
                              for i, a in enumerate(AGE_ORDER)], ["AgeGroup", "SortOrder", "BroadAgeGroup"])

    # --- FactCensus: census 2011 & 2024 by municipality, sex and age group
    gmap = {"Male": "Male", "Female": "Female"}
    rows = []
    for r in jsonstat_rows("census_pop_muni_age_sex"):
        yr, sex, muni, age = r[0], r[1], r[2], r[3]
        k = muni_key(muni)
        if k is None or sex not in gmap or age == "Total":
            continue  # drop totals -> rebuilt in DAX
        rows.append({"CensusYear": int(yr), "MunicipalityKey": k, "Gender": gmap[sex], "AgeGroup": age,
                     "Population": int(r["value"])})
    write_csv("FactCensus", rows, ["CensusYear", "MunicipalityKey", "Gender", "AgeGroup", "Population"])

    # --- FactPopulationEstimate (2012-2025) + migration flows (2017-2025)
    est = {}
    for r in jsonstat_rows("pop_estimate_muni"):
        k = muni_key(r[0])
        if k:
            est[(k, int(r[1]))] = int(r["value"])
    mig_cols = {
        "International Migration  - Immigration": "IntImmigration",
        "International Migration  - Emmigration": "IntEmigration",
        "National Migration - Immigration": "NatImmigration",
        "National Migration  - Emmigration": "NatEmigration",
    }
    mig = {}
    for r in jsonstat_rows("pop_migration"):
        k = muni_key(r[1])
        col = mig_cols.get(r[2])
        if k and col:
            mig.setdefault((k, int(r[0])), {})[col] = int(r["value"])
    rows = []
    for (k, y), pop in sorted(est.items()):
        m = mig.get((k, y), {})
        rows.append({"MunicipalityKey": k, "Year": y, "Population": pop, **m})
    write_csv("FactPopulation", rows, ["MunicipalityKey", "Year", "Population", "IntImmigration",
                                       "IntEmigration", "NatImmigration", "NatEmigration"])

    # --- FactLabour (main LFS indicators, %)
    lab = {
        "Labor force participation rate (15-64 years)": "ParticipationRate",
        "Rate of the economically inactive population as a share of the working age population (15-64 years)": "InactivityRate",
        "Employment to population ratio - employment rate (15-64 years old)": "EmploymentRate",
        "Unemployment rate (15-64 years old)": "UnemploymentRate",
        "Youth labor force (age 15-24) rate": "YouthParticipationRate",
        "Youth employment-to-population ratio - youth employment rate (15-24 years old)": "YouthEmploymentRate",
        "Youth unemployment rate (15-24 years old)": "YouthUnemploymentRate",
        "Participation of NEET youth in the youth population (15-24 years)": "NEETRate",
        "Participation of non-sustainable employment in total employment (15-64 years)": "VulnerableEmploymentRate",
    }
    pivot = {}
    for r in jsonstat_rows("lfs_main_pct"):
        pivot.setdefault((int(r[1]), r[2]), {})[lab[r[0]]] = r["value"]
    rows = [{"Year": y, "Gender": g, **v} for (y, g), v in sorted(pivot.items())]
    write_csv("FactLabour", rows, ["Year", "Gender"] + list(lab.values()))

    # --- FactUnemploymentAge
    pivot = {}
    for r in jsonstat_rows("lfs_unemp_sex_age"):
        col = "Unemployed000" if r[0].startswith("Unemployment (") else "UnemploymentRate"
        pivot.setdefault((int(r[2]), r[3], r[1]), {})[col] = r["value"]
    rows = [{"Year": y, "Gender": g, "AgeGroupLFS": a, **v} for (y, g, a), v in sorted(pivot.items())]
    write_csv("FactUnemploymentAge", rows, ["Year", "Gender", "AgeGroupLFS", "Unemployed000", "UnemploymentRate"])

    # --- DimActivity (NACE) + FactEmployment + FactGVA
    act_names = {}
    rows = []
    for r in jsonstat_rows("lfs_emp_activity"):
        m = re.match(r"([A-U])\s*-\s*(.+)", r[0])
        if not m:
            continue  # Total
        code = m.group(1)
        act_names[code] = re.sub(r"\s+", " ", m.group(2)).strip()
        rows.append({"Year": int(r[1]), "Gender": r[2], "ActivityCode": code, "Employed000": r["value"]})
    rows = [x for x in rows if x["Gender"] in ("Male", "Female")]
    write_csv("FactEmployment", rows, ["Year", "Gender", "ActivityCode", "Employed000"])

    rows = []
    for r in jsonstat_rows("gdp_activity_current"):
        m = re.match(r"([A-T]) ", r[1])
        if m:
            if int(r[2]) >= YEAR_MIN:
                rows.append({"Year": int(r[2]), "ActivityCode": m.group(1), "GVA_EURm": round(r["value"] / 1000, 2)})
    write_csv("FactGVA", rows, ["Year", "ActivityCode", "GVA_EURm"])
    short = {"A": "Agriculture", "B": "Mining", "C": "Manufacturing", "D": "Energy supply", "E": "Water & waste",
             "F": "Construction", "G": "Trade & repair", "H": "Transport", "I": "Accommodation & food",
             "J": "ICT", "K": "Finance & insurance", "L": "Real estate", "M": "Professional services",
             "N": "Administrative services", "O": "Public administration", "P": "Education",
             "Q": "Health & social work", "R": "Arts & recreation", "S": "Other services",
             "T": "Households as employers", "U": "Extraterritorial orgs"}
    write_csv("DimActivity", [{"ActivityCode": c, "Activity": act_names.get(c, short[c]), "ActivityShort": short[c],
                               "Sector": NACE_SECTOR[c]} for c in sorted(short)],
              ["ActivityCode", "Activity", "ActivityShort", "Sector"])

    # --- FactGDP (expenditure approach, million EUR) + GDP per capita
    comp = {"GDP at current prices": "GDP", "Final consumption of households": "Household consumption",
            "Final consumption of Government": "Government consumption",
            "Final Consumption expenditure of NPISH": "NPISH consumption",
            "Gross fixed capital formation": "Investment (GFCF)", "Changes on inventories": "Change in inventories",
            "Exports of goods": "Exports of goods", "Exports of services": "Exports of services",
            "Imports of goods (FOB)": "Imports of goods", "Imports of services": "Imports of services"}
    pivot = {}
    for r in jsonstat_rows("gdp_expenditure_current"):
        y = int(r[1])
        if y < YEAR_MIN:
            continue
        if r[0] == "GDP per capita (Euro)":
            pivot.setdefault(y, {})["GDPperCapitaEUR"] = r["value"]
        elif r[0] in comp:
            pivot.setdefault(y, {})[comp[r[0]]] = round(r["value"] / 1000, 2)
    cols = list(comp.values()) + ["GDPperCapitaEUR"]
    write_csv("FactGDP", [{"Year": y, **{re.sub(r"\W", "", c): v.get(c) for c in cols}} for y, v in sorted(pivot.items())],
              ["Year"] + [re.sub(r"\W", "", c) for c in cols])

    # --- FactWages
    pivot = {}
    for r in jsonstat_rows("wages"):
        pivot.setdefault((int(r[0]), r[1].replace("Average salary", "All sectors")), {})[f"{r[2]}WageEUR"] = r["value"]
    write_csv("FactWages", [{"Year": y, "Sector": s, **v} for (y, s), v in sorted(pivot.items())],
              ["Year", "Sector", "GrossWageEUR", "NetWageEUR"])

    # --- FactCPI (monthly) + FactCPIGroup (annual by COICOP)
    pivot = {}
    names = {"Index (2015 = 100)": "Index2015", "Monthly percentage change": "MoMChange",
             "Annual percentage change": "YoYChange"}
    for r in jsonstat_rows("cpi_monthly"):
        y, m = r[0].split("M")
        if int(y) >= YEAR_MIN:
            pivot.setdefault(date(int(y), int(m), 1).isoformat(), {})[names[r[1]]] = r["value"]
    write_csv("FactCPI", [{"Date": d, **v} for d, v in sorted(pivot.items())],
              ["Date", "Index2015", "MoMChange", "YoYChange"])
    rows, groups = [], {}
    for r in jsonstat_rows("cpi_annual_groups"):
        code, name = r[0].split(" ", 1)
        code = code.strip(".")
        if code == "00":
            continue
        groups[code] = name.strip()
        if int(r[1]) >= YEAR_MIN:
            rows.append({"Year": int(r[1]), "COICOPCode": code, "AnnualChangePct": r["value"]})
    write_csv("FactCPIGroup", rows, ["Year", "COICOPCode", "AnnualChangePct"])
    write_csv("DimCOICOP", [{"COICOPCode": c, "COICOPGroup": n} for c, n in sorted(groups.items())],
              ["COICOPCode", "COICOPGroup"])

    # --- Trade: partner country + HS section (thousand EUR -> million EUR)
    pivot, partners = {}, {}
    for r in jsonstat_rows("trade_partner"):
        iso2, name = r[0].split(":", 1)
        name = re.sub(r"^X[A-Z]\s*:\s*", "", name).strip()
        partners[iso2] = PARTNER_NAMES.get(iso2) or (title(name) if name else f"Unspecified ({iso2})")
        col = "ImportsEURm" if r[2].startswith("Import") else "ExportsEURm"
        pivot.setdefault((int(r[1]), iso2), {})[col] = r["value"] / 1000
    rows = []
    for (y, p), v in sorted(pivot.items()):
        if v.get("ImportsEURm", 0) or v.get("ExportsEURm", 0):
            rows.append({"Year": y, "PartnerKey": p, "ExportsEURm": round(v.get("ExportsEURm", 0), 4),
                         "ImportsEURm": round(v.get("ImportsEURm", 0), 4)})
    write_csv("FactTradePartner", rows, ["Year", "PartnerKey", "ExportsEURm", "ImportsEURm"])
    partners = {k: re.sub(r"\bKosovo\b", "Kosova", n) for k, n in partners.items()}  # project uses the name "Kosova"
    write_csv("DimPartner", [{"PartnerKey": k, "PartnerCountry": n, "Region": partner_region(k),
                              "IsEU": int(k in EU27)} for k, n in sorted(partners.items())],
              ["PartnerKey", "PartnerCountry", "Region", "IsEU"])

    pivot, sections = {}, {}
    for r in jsonstat_rows("trade_hs_section"):
        code, name = r[1].split(" ", 1)
        sections[code] = re.sub(r"\s+", " ", name.replace(". ", ", ")).strip().capitalize()
        col = "ImportsEURm" if r[2].startswith("Import") else "ExportsEURm"
        pivot.setdefault((int(r[0]), code), {})[col] = round(r["value"] / 1000, 4)
    write_csv("FactTradeHS", [{"Year": y, "HSSection": c, **v} for (y, c), v in sorted(pivot.items())],
              ["Year", "HSSection", "ExportsEURm", "ImportsEURm"])
    write_csv("DimHSSection", [{"HSSection": c, "HSSectionName": n} for c, n in sorted(sections.items())],
              ["HSSection", "HSSectionName"])
    print("Done.")


if __name__ == "__main__":
    build()
