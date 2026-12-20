"""
STEP 3 - Export the SAME clean star-schema tables (data/clean/*.csv) to JSON for the React app,
so Power BI and the web application show identical numbers.

Output: web/public/data/model.json  +  web/public/data/geo/*.geojson
Run:    python scripts/03_export_web.py
"""
import csv
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLEAN = ROOT / "data" / "clean"
OUT = ROOT / "web" / "public" / "data"
TEXT_COLS = {"CountryKey", "IndicatorKey", "PartnerKey", "HSSection", "COICOPCode", "ActivityCode", "ISO2",
             "Date", "YearMonth", "AgeGroup", "AgeGroupLFS", "Gender", "HigherIsBetter", "Color", "Format"}


def convert(col, v):
    if v == "" or col in TEXT_COLS:
        return None if v == "" else v
    try:
        f = float(v)
        return int(f) if f.is_integer() and "." not in v else f
    except ValueError:
        return v


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    model = {}
    for f in sorted(CLEAN.glob("*.csv")):
        with open(f, encoding="utf-8-sig") as fh:
            rows = list(csv.DictReader(fh))
        model[f.stem] = [{k: convert(k, v) for k, v in r.items()} for r in rows]
    for r in model["DimIndicator"]:
        r.pop("Definition", None) if len(r.get("Definition") or "") > 400 else None
    path = OUT / "model.json"
    path.write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"model.json: {len(model)} tables, {path.stat().st_size // 1024} KB")

    geo_out = OUT / "geo"
    geo_out.mkdir(exist_ok=True)
    for g in (ROOT / "data" / "raw" / "geo").glob("*.geojson"):
        shutil.copy(g, geo_out / g.name)
    print("geo files copied")


if __name__ == "__main__":
    main()
