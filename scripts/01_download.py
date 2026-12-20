"""
STEP 1 - Download raw data from official sources (Python standard library only).

Sources
  * World Bank - World Development Indicators API (6 Western Balkan countries)
  * Kosovo Agency of Statistics (ASK) - PxWeb API (askdata.rks-gov.net)
  * geoBoundaries - open administrative boundaries (municipalities + countries)

Output: data/raw/wb/*.json, data/raw/ask/*.json (JSON-stat2), data/raw/geo/*.geojson
Run:    python scripts/01_download.py
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
UA = {"User-Agent": "student-dataviz-project/1.0"}

COUNTRIES = ["XKX", "ALB", "SRB", "MKD", "MNE", "BIH"]
YEARS = "2010:2025"

# World Bank indicator code -> short key used in the project
WB_INDICATORS = {
    "SP.POP.TOTL": "population",
    "SP.POP.GROW": "pop_growth",
    "SP.DYN.LE00.IN": "life_expectancy",
    "SP.DYN.TFRT.IN": "fertility_rate",
    "SP.URB.TOTL.IN.ZS": "urban_pct",
    "SP.POP.0014.TO.ZS": "age_0_14_pct",
    "SP.POP.65UP.TO.ZS": "age_65_plus_pct",
    "SM.POP.NETM": "net_migration",
    "NY.GDP.MKTP.CD": "gdp_usd",
    "NY.GDP.PCAP.CD": "gdp_pc_usd",
    "NY.GDP.PCAP.PP.CD": "gdp_pc_ppp",
    "NY.GDP.MKTP.KD.ZG": "gdp_growth",
    "FP.CPI.TOTL.ZG": "inflation",
    "SL.UEM.TOTL.ZS": "unemployment",
    "SL.UEM.TOTL.NE.ZS": "unemployment_nat",
    "SL.UEM.1524.ZS": "youth_unemployment",
    "SL.UEM.1524.NE.ZS": "youth_unemployment_nat",
    "SL.TLF.CACT.ZS": "lf_participation",
    "SL.TLF.CACT.NE.ZS": "lf_participation_nat",
    "SL.TLF.CACT.FE.ZS": "lf_participation_female",
    "BX.TRF.PWKR.DT.GD.ZS": "remittances_pct_gdp",
    "BX.TRF.PWKR.CD.DT": "remittances_usd",
    "NE.EXP.GNFS.ZS": "exports_pct_gdp",
    "NE.IMP.GNFS.ZS": "imports_pct_gdp",
    "BX.KLT.DINV.WD.GD.ZS": "fdi_pct_gdp",
    "NV.AGR.TOTL.ZS": "agriculture_pct_gdp",
    "NV.IND.TOTL.ZS": "industry_pct_gdp",
    "NV.SRV.TOTL.ZS": "services_pct_gdp",
    "IT.NET.USER.ZS": "internet_users_pct",
}

# ASK PxWeb tables: output file -> path in the ASK database
ASK_BASE = "https://askdata.rks-gov.net/api/v1/en/ASKdata"
ASK_TABLES = {
    "census_pop_muni_age_sex": ["Census population", "1_Demographic_Characteristics", "tab05census.px"],
    "pop_estimate_muni": ["Population", "Estimate, projection and structure of population", "Population estimate", "tab001.px"],
    "pop_migration": ["Population", "Estimate, projection and structure of population", "Population estimate", "tab02.px"],
    "lfs_main_pct": ["Labour market", "Anketa e Fuqisë Punëtore", "Annual labour market", "tab1b.px"],
    "lfs_unemp_sex_age": ["Labour market", "Anketa e Fuqisë Punëtore", "Annual labour market", "tab19.px"],
    "lfs_emp_activity": ["Labour market", "Anketa e Fuqisë Punëtore", "Annual labour market", "tab9.px"],
    "wages": ["Labour market", "Niveli i Pagave", "tab01.px"],
    "cpi_monthly": ["Prices", "Consumer Price Index", "Monthly indicators", "cpi01.px"],
    "cpi_annual_groups": ["Prices", "Consumer Price Index", "Annual indicators", "T5CPI.px"],
    "gdp_activity_current": ["National and government accounts", "National accounts", "Annual national accounts", "gdp09.px"],
    "gdp_expenditure_current": ["National and government accounts", "National accounts", "Annual national accounts", "gdp13.px"],
    "trade_partner": ["External trade", "Yearly indicators", "tab02.px"],
    "trade_hs_section": ["External trade", "Yearly indicators", "tab04.px"],
}


def http(url, data=None, tries=4):
    body = json.dumps(data).encode() if data is not None else None
    headers = dict(UA)
    if body:
        headers["Content-Type"] = "application/json"
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=body, headers=headers)
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read()
        except Exception as e:  # retry on network hiccups / rate limits
            print(f"   retry {i + 1}: {e}")
            time.sleep(2 * (i + 1))
    raise RuntimeError(f"failed: {url}")


def download_world_bank():
    out = RAW / "wb"
    out.mkdir(parents=True, exist_ok=True)
    meta = {}
    for code, key in WB_INDICATORS.items():
        url = (f"https://api.worldbank.org/v2/country/{';'.join(COUNTRIES)}/indicator/{code}"
               f"?format=json&date={YEARS}&per_page=5000")
        res = json.loads(http(url))
        rows = res[1] if len(res) > 1 and res[1] else []
        (out / f"{key}.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
        info = json.loads(http(f"https://api.worldbank.org/v2/indicator/{code}?format=json"))[1][0]
        meta[key] = {"code": code, "name": info["name"], "source": info["source"]["value"],
                     "note": info.get("sourceNote", ""), "unit": info.get("unit", "")}
        filled = sum(1 for r in rows if r["value"] is not None)
        print(f"WB  {code:22} {key:26} {filled:3} values")
    (out / "_indicators.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")


def download_ask():
    out = RAW / "ask"
    out.mkdir(parents=True, exist_ok=True)
    for name, path in ASK_TABLES.items():
        url = ASK_BASE + "/" + "/".join(urllib.parse.quote(p) for p in path)
        meta = json.loads(http(url))
        query = {"query": [{"code": v["code"], "selection": {"filter": "all", "values": ["*"]}}
                           for v in meta["variables"]],
                 "response": {"format": "json-stat2"}}
        data = json.loads(http(url, query))
        (out / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        dims = ", ".join(f"{v['text']}({len(v['values'])})" for v in meta["variables"])
        print(f"ASK {name:26} {dims}")
        time.sleep(0.5)


def download_geo():
    out = RAW / "geo"
    out.mkdir(parents=True, exist_ok=True)
    jobs = [("XKX", "ADM2", "kosovo_municipalities")] + [(c, "ADM0", f"country_{c}") for c in COUNTRIES]
    for iso, level, fname in jobs:
        info = json.loads(http(f"https://www.geoboundaries.org/api/current/gbOpen/{iso}/{level}/"))
        geo = http(info["simplifiedGeometryGeoJSON"])
        (out / f"{fname}.geojson").write_bytes(geo)
        print(f"GEO {fname:26} {len(geo) // 1024} KB  license: {info.get('boundaryLicense')}")


if __name__ == "__main__":
    download_world_bank()
    download_ask()
    download_geo()
    print("Done.")
