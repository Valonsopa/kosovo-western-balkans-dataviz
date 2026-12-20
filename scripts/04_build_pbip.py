"""
04_build_pbip.py - generates the Power BI Project (PBIP) from the cleaned CSV files.

Output (folder pbip/):
  Kosovo.pbip                        <- open this file in Power BI Desktop
  Kosovo.SemanticModel/              <- data model in TMDL (tables, Power Query, relationships, DAX)
  Kosovo.Report/                     <- report in PBIR (9 pages, visuals as JSON)

Design notes
  * Every table is loaded from data/clean/*.csv by the Power Query function fnLoadCsv, using the
    parameter DataFolder. If the project folder moves: Transform data > Edit parameters > DataFolder.
  * The year slicer uses a disconnected table 'Year Selector'. KPI cards and snapshot visuals use the
    "(Sel)" measures, which read the selected year, while the trend charts keep all years.
    This is the same pattern a Power BI developer would use instead of editing visual interactions.

Run:  python -I -X utf8 scripts/04_build_pbip.py [output folder] [data folder]
      e.g. python -I -X utf8 scripts/04_build_pbip.py pbip C:\\KosovoWB\\data\\clean
"""
import csv, json, re, shutil, sys, uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLEAN = ROOT / 'data' / 'clean'
THEME_SRC = ROOT / 'powerbi' / 'KosovoWB_theme.json'
# output folder: pbip/ by default, or the folder given as first argument (keep it short: Windows paths max ~256 chars)
OUT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / 'pbip'
NAME = 'Kosovo'
SM = OUT / f'{NAME}.SemanticModel'
RP = OUT / f'{NAME}.Report'
BASE_THEME_DIR = Path(r'C:\Program Files\Microsoft Power BI Desktop\bin\WebView2Resources\minerva\sharedresources\BaseThemes')
BASE_THEME = 'CY24SU10'
SCHEMA = 'https://developer.microsoft.com/json-schemas/fabric/'


def tag(*parts):
    """stable lineage tags, so re-running the script does not create a 'new' model"""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, 'kosovowb/' + '/'.join(map(str, parts))))


def q(name):
    """TMDL object name: quote when it is not a plain identifier"""
    return name if re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*', name) else "'" + name.replace("'", "''") + "'"


# ----------------------------------------------------------------------------------------------
# 1. Tables & column types (inferred from the CSVs, with overrides for code columns)
# ----------------------------------------------------------------------------------------------
TEXT_COLS = {'CountryKey', 'ISO2', 'IndicatorKey', 'WB_Code', 'Format', 'HigherIsBetter', 'COICOPCode', 'HSSection',
             'ActivityCode', 'PartnerKey', 'Gender', 'AgeGroup', 'AgeGroupLFS', 'Month', 'Quarter', 'YearMonth', 'Sector'}
DATE_COLS = {'Date'}
HIDDEN = {  # fact keys are hidden: users slice by the dimension columns
    'FactIndicator': {'CountryKey', 'Year', 'IndicatorKey', 'ValueSource'}, 'FactCensus': {'MunicipalityKey', 'Gender', 'AgeGroup'},
    'FactPopulation': {'MunicipalityKey', 'Year'}, 'FactLabour': {'Year', 'Gender'}, 'FactUnemploymentAge': {'Year', 'Gender'},
    'FactEmployment': {'Year', 'Gender', 'ActivityCode'}, 'FactGVA': {'Year', 'ActivityCode'}, 'FactGDP': {'Year'},
    'FactWages': {'Year'}, 'FactCPI': {'Date'}, 'FactCPIGroup': {'Year', 'COICOPCode'},
    'FactTradePartner': {'Year', 'PartnerKey'}, 'FactTradeHS': {'Year', 'HSSection'},
    'DimAgeGroup': {'SortOrder'}, 'DimGender': {'SortOrder', 'IsTotal'}, 'DimCountry': {'SortOrder', 'Color', 'IsKosovo'},
}
SORT_BY = {('DimAgeGroup', 'AgeGroup'): 'SortOrder', ('DimGender', 'Gender'): 'SortOrder',
           ('DimCountry', 'Country'): 'SortOrder', ('DimDate', 'Month'): 'MonthNo'}
DATA_CATEGORY = {('DimCountry', 'Country'): 'Country', ('DimMunicipality', 'Municipality'): 'Place'}


def infer(table, col, values):
    if col in DATE_COLS:
        return 'dateTime'
    if col in TEXT_COLS:
        return 'string'
    vals = [v for v in values if v != '']
    if not vals:
        return 'double'
    try:
        if all(re.fullmatch(r'-?\d+', v) for v in vals):
            return 'int64'
        [float(v) for v in vals]
        return 'double'
    except ValueError:
        return 'string'


tables = {}
for f in sorted(CLEAN.glob('*.csv')):
    with open(f, encoding='utf-8-sig', newline='') as fh:
        rows = list(csv.reader(fh))
    header, data = rows[0], rows[1:]
    tables[f.stem] = [(c, infer(f.stem, c, [r[i] for r in data])) for i, c in enumerate(header)]

M_TYPE = {'string': 'type text', 'int64': 'Int64.Type', 'double': 'type number', 'dateTime': 'type date'}

# ----------------------------------------------------------------------------------------------
# 2. Relationships (many-to-one, single direction)
# ----------------------------------------------------------------------------------------------
RELS = [('FactIndicator', 'CountryKey', 'DimCountry', 'CountryKey'), ('FactIndicator', 'IndicatorKey', 'DimIndicator', 'IndicatorKey')]
for t in ['FactIndicator', 'FactPopulation', 'FactLabour', 'FactUnemploymentAge', 'FactEmployment', 'FactGVA', 'FactGDP',
          'FactWages', 'FactCPIGroup', 'FactTradePartner', 'FactTradeHS']:
    RELS.append((t, 'Year', 'DimYear', 'Year'))
RELS += [
    ('FactCPI', 'Date', 'DimDate', 'Date'), ('DimDate', 'Year', 'DimYear', 'Year'),
    ('FactCensus', 'MunicipalityKey', 'DimMunicipality', 'MunicipalityKey'), ('FactPopulation', 'MunicipalityKey', 'DimMunicipality', 'MunicipalityKey'),
    ('FactCensus', 'Gender', 'DimGender', 'Gender'), ('FactLabour', 'Gender', 'DimGender', 'Gender'),
    ('FactUnemploymentAge', 'Gender', 'DimGender', 'Gender'), ('FactEmployment', 'Gender', 'DimGender', 'Gender'),
    ('FactCensus', 'AgeGroup', 'DimAgeGroup', 'AgeGroup'),
    ('FactEmployment', 'ActivityCode', 'DimActivity', 'ActivityCode'), ('FactGVA', 'ActivityCode', 'DimActivity', 'ActivityCode'),
    ('FactTradePartner', 'PartnerKey', 'DimPartner', 'PartnerKey'), ('FactTradeHS', 'HSSection', 'DimHSSection', 'HSSection'),
    ('FactCPIGroup', 'COICOPCode', 'DimCOICOP', 'COICOPCode'),
]

# ----------------------------------------------------------------------------------------------
# 3. DAX measures: (folder, name, expression, formatString)
# ----------------------------------------------------------------------------------------------
PCT, PCT_PTS, EUR, INT, DEC1, DEC2 = '0.0%', '0.0', '€#,0', '#,0', '#,0.0', '#,0.00'


def sel(measure, extra=''):
    return f'VAR y = [Sel Year]\nRETURN CALCULATE ( {measure}, DimYear[Year] = y{extra} )'


def wb_key(key):
    return f'CALCULATE ( [Indicator Value], REMOVEFILTERS ( DimIndicator ), DimIndicator[IndicatorKey] = "{key}" )'


def wb_key_sel(key):
    return f'CALCULATE ( [Indicator Value (Sel Year)], REMOVEFILTERS ( DimIndicator ), DimIndicator[IndicatorKey] = "{key}" )'


def lfs(col, table='FactLabour'):
    return (f'IF ( ISFILTERED ( DimGender[Gender] ),\n    AVERAGE ( {table}[{col}] ),\n'
            f'    CALCULATE ( AVERAGE ( {table}[{col}] ), DimGender[Gender] = "Total" ) ) / 100')


def top_n(measure, column, n=12):
    return f'IF ( RANKX ( ALLSELECTED ( {column} ), {measure},, DESC ) <= {n}, {measure} )'


MEASURES = [
    # General
    ('0 General', 'Sel Year', "SELECTEDVALUE ( 'Year Selector'[Year], 2024 )", '0'),
    ('0 General', 'Sel Indicator Key', 'SELECTEDVALUE ( DimIndicator[IndicatorKey], "gdp_pc_ppp" )', None),
    ('0 General', 'Title Overview', '"Kosovo at a glance, " & [Sel Year]', None),
    ('0 General', 'Title Compare', 'VAR k = [Sel Indicator Key]\nRETURN LOOKUPVALUE ( DimIndicator[Indicator], DimIndicator[IndicatorKey], k ) & " ("\n    & LOOKUPVALUE ( DimIndicator[Unit], DimIndicator[IndicatorKey], k ) & "), " & [Sel Year]', None),
    # World Bank
    ('1 World Bank', 'Indicator Value', 'AVERAGE ( FactIndicator[Value] )', DEC1),
    ('1 World Bank', 'Indicator Value (Selected)', 'VAR k = [Sel Indicator Key]\nRETURN CALCULATE ( [Indicator Value], DimIndicator[IndicatorKey] = k )', DEC1),
    ('1 World Bank', 'Indicator Value (Sel Year)',
     '-- latest year with data that is <= the selected year (some indicators end in 2023)\n'
     'VAR y = [Sel Year]\nVAR k = [Sel Indicator Key]\n'
     'VAR lastY = CALCULATE ( MAX ( FactIndicator[Year] ), DimYear[Year] <= y, DimIndicator[IndicatorKey] = k, NOT ISBLANK ( FactIndicator[Value] ) )\n'
     'RETURN CALCULATE ( [Indicator Value], DimYear[Year] = lastY, DimIndicator[IndicatorKey] = k )', DEC1),
    ('1 World Bank', 'WB6 Average (Sel Year)', '-- ALL over the whole table: visuals filter DimCountry[Country], not only the key\nAVERAGEX ( ALL ( DimCountry ), [Indicator Value (Sel Year)] )', DEC1),
    ('1 World Bank', 'Kosovo vs WB6', 'CALCULATE ( [Indicator Value (Sel Year)], DimCountry[CountryKey] = "XKX" ) - [WB6 Average (Sel Year)]', DEC1),
    ('1 World Bank', 'Rank in WB6',
     'VAR k = [Sel Indicator Key]\nVAR hb = LOOKUPVALUE ( DimIndicator[HigherIsBetter], DimIndicator[IndicatorKey], k )\n'
     'VAR v = [Indicator Value (Sel Year)]\n'
     'RETURN IF ( HASONEVALUE ( DimCountry[CountryKey] ) && NOT ISBLANK ( v ) && hb <> "",\n'
     '    RANKX ( ALL ( DimCountry ), IF ( hb = "0", -[Indicator Value (Sel Year)], [Indicator Value (Sel Year)] ),, DESC, Dense ) )', '0'),
    ('1 World Bank', 'GDP per capita PPP $', wb_key('gdp_pc_ppp'), INT),
    ('1 World Bank', 'GDP growth % (WB)', wb_key('gdp_growth'), PCT_PTS),
    ('1 World Bank', 'Inflation % (WB)', wb_key('inflation'), PCT_PTS),
    ('1 World Bank', 'Unemployment % (WB)', wb_key('unemployment'), PCT_PTS),
    ('1 World Bank', 'Remittances % GDP', wb_key('remittances_pct_gdp'), PCT_PTS),
    ('1 World Bank', 'Net migration (WB)', wb_key('net_migration'), INT),
    ('1 World Bank', 'GDP per capita PPP $ (Sel)', wb_key_sel('gdp_pc_ppp'), INT),
    ('1 World Bank', 'Unemployment % (WB) (Sel)', wb_key_sel('unemployment'), PCT_PTS),
    ('1 World Bank', 'Population (WB) (Sel)', wb_key_sel('population'), INT),
    ('1 World Bank', 'Kosovo Remittances % GDP (Sel)', f'CALCULATE ( {wb_key_sel("remittances_pct_gdp")}, DimCountry[CountryKey] = "XKX" )', PCT_PTS),
    ('1 World Bank', 'Kosovo Real GDP growth % (Sel)', f'CALCULATE ( {wb_key_sel("gdp_growth")}, DimCountry[CountryKey] = "XKX" )', PCT_PTS),
    ('1 World Bank', 'Scorecard Color',
     '-- background colour for the scorecard matrix: green = best in WB6, red = worst\nVAR r = [Rank in WB6]\n'
     'RETURN SWITCH ( r, 1, "#CDEFD9", 2, "#E4F5EA", 3, "#F4F6F9", 4, "#F4F6F9", 5, "#FCE6DA", 6, "#F9D3D3", BLANK () )', None),
    # Population
    ('2 Population', 'Census Population',
     '-- the census-year slicer picks 2011 or 2024; default 2024\nVAR cy = SELECTEDVALUE ( FactCensus[CensusYear], 2024 )\n'
     'RETURN CALCULATE ( SUM ( FactCensus[Population] ), FactCensus[CensusYear] = cy )', INT),
    ('2 Population', 'Population 2024', 'CALCULATE ( SUM ( FactCensus[Population] ), FactCensus[CensusYear] = 2024 )', INT),
    ('2 Population', 'Population 2011', 'CALCULATE ( SUM ( FactCensus[Population] ), FactCensus[CensusYear] = 2011 )', INT),
    ('2 Population', 'Population Change % 2011-2024',
     '-- the 4 northern municipalities have no 2011 census data: compare only the common ones\n'
     'VAR common = FILTER ( VALUES ( DimMunicipality[MunicipalityKey] ), NOT ISBLANK ( [Population 2011] ) )\n'
     'VAR p24 = CALCULATE ( [Population 2024], common )\nVAR p11 = CALCULATE ( [Population 2011], common )\n'
     'RETURN DIVIDE ( p24 - p11, p11 )', PCT),
    ('2 Population', 'Male Population (pyramid)', '- CALCULATE ( [Census Population], DimGender[Gender] = "Male" )', '#,0;#,0'),
    ('2 Population', 'Female Population (pyramid)', 'CALCULATE ( [Census Population], DimGender[Gender] = "Female" )', '#,0;#,0'),
    ('2 Population', 'Population Density', 'DIVIDE ( [Population 2024], SUM ( DimMunicipality[AreaKm2] ) )', INT),
    ('2 Population', 'Share 0-14', 'DIVIDE ( CALCULATE ( [Census Population], DimAgeGroup[BroadAgeGroup] = "0-14 Children" ),\n    CALCULATE ( [Census Population], REMOVEFILTERS ( DimAgeGroup ) ) )', PCT),
    ('2 Population', 'Share 65+', 'DIVIDE ( CALCULATE ( [Census Population], DimAgeGroup[BroadAgeGroup] = "65+ Elderly" ),\n    CALCULATE ( [Census Population], REMOVEFILTERS ( DimAgeGroup ) ) )', PCT),
    ('2 Population', 'Estimated Population', 'SUM ( FactPopulation[Population] )', INT),
    ('2 Population', 'Map Longitude', 'AVERAGE ( DimMunicipality[Longitude] )', '0.000'),
    ('2 Population', 'Map Latitude', 'AVERAGE ( DimMunicipality[Latitude] )', '0.000'),
    # Migration
    ('3 Migration', 'Emigrants', 'SUM ( FactPopulation[IntEmigration] )', INT),
    ('3 Migration', 'Immigrants', 'SUM ( FactPopulation[IntImmigration] )', INT),
    ('3 Migration', 'Emigrants (Sel)', sel('[Emigrants]'), INT),
    ('3 Migration', 'Net International Migration (Sel)', sel('[Immigrants] - [Emigrants]'), INT),
    ('3 Migration', 'Emigration per 1,000 (Sel)', sel('DIVIDE ( [Emigrants], [Estimated Population] ) * 1000'), DEC1),
    ('3 Migration', 'Emigration per 1,000 (Top 12)', top_n('[Emigration per 1,000 (Sel)]', 'DimMunicipality[Municipality]'), DEC1),
    ('3 Migration', 'Cumulative Emigrants (Sel)', 'VAR y = [Sel Year]\nRETURN CALCULATE ( [Emigrants], DimYear[Year] <= y )', INT),
    # Labour
    ('4 Labour', 'Unemployment Rate', lfs('UnemploymentRate'), PCT),
    ('4 Labour', 'Youth Unemployment Rate', lfs('YouthUnemploymentRate'), PCT),
    ('4 Labour', 'Participation Rate', lfs('ParticipationRate'), PCT),
    ('4 Labour', 'Employment Rate', lfs('EmploymentRate'), PCT),
    ('4 Labour', 'NEET Rate', lfs('NEETRate'), PCT),
    ('4 Labour', 'Unemployment Rate (Sel)', sel('[Unemployment Rate]'), PCT),
    ('4 Labour', 'Youth Unemployment Rate (Sel)', sel('[Youth Unemployment Rate]'), PCT),
    ('4 Labour', 'Participation Rate (Sel)', sel('[Participation Rate]'), PCT),
    ('4 Labour', 'Employment Rate (Sel)', sel('[Employment Rate]'), PCT),
    ('4 Labour', 'NEET Rate (Sel)', sel('[NEET Rate]'), PCT),
    ('4 Labour', 'Unemployment Rate by Age (Sel)',
     'IF ( SELECTEDVALUE ( FactUnemploymentAge[AgeGroupLFS] ) = "15-64", BLANK (),\n    ' + sel(lfs('UnemploymentRate', 'FactUnemploymentAge')).replace('\n', '\n    ') + ' )', PCT),
    ('4 Labour', 'Gender Gap Participation (pp) (Sel)',
     'VAR y = [Sel Year]\nRETURN CALCULATE ( AVERAGE ( FactLabour[ParticipationRate] ), DimYear[Year] = y, DimGender[Gender] = "Male" )\n'
     '    - CALCULATE ( AVERAGE ( FactLabour[ParticipationRate] ), DimYear[Year] = y, DimGender[Gender] = "Female" )', PCT_PTS),
    ('4 Labour', 'Employed (000) (Sel)', sel('SUM ( FactEmployment[Employed000] )'), DEC1),
    ('4 Labour', 'Avg Net Wage €', 'CALCULATE ( AVERAGE ( FactWages[NetWageEUR] ), FactWages[Sector] = "All sectors" )', EUR),
    ('4 Labour', 'Public Net Wage €', 'CALCULATE ( AVERAGE ( FactWages[NetWageEUR] ), FactWages[Sector] = "Public sector" )', EUR),
    ('4 Labour', 'Private Net Wage €', 'CALCULATE ( AVERAGE ( FactWages[NetWageEUR] ), FactWages[Sector] = "Private Sector" )', EUR),
    ('4 Labour', 'Avg Net Wage € (Sel)', sel('[Avg Net Wage €]'), EUR),
    # Economy
    ('5 Economy', 'GDP (€ m)', 'SUM ( FactGDP[GDP] )', INT),
    ('5 Economy', 'GDP (€ bn) (Sel)', sel('[GDP (€ m)]') + ' / 1000', DEC2),
    ('5 Economy', 'Nominal GDP Growth % (Sel)', 'VAR y = [Sel Year]\nVAR cur = CALCULATE ( [GDP (€ m)], DimYear[Year] = y )\nVAR prev = CALCULATE ( [GDP (€ m)], DimYear[Year] = y - 1 )\nRETURN DIVIDE ( cur - prev, prev )', PCT),
    ('5 Economy', 'GDP per capita € (Sel)', sel('AVERAGE ( FactGDP[GDPperCapitaEUR] )'), EUR),
    ('5 Economy', 'Investment % GDP (Sel)', sel('DIVIDE ( SUM ( FactGDP[InvestmentGFCF] ), [GDP (€ m)] )'), PCT),
    ('5 Economy', 'Household Consumption % GDP (Sel)', sel('DIVIDE ( SUM ( FactGDP[Householdconsumption] ), [GDP (€ m)] )'), PCT),
    ('5 Economy', 'Household consumption (Sel)', sel('SUM ( FactGDP[Householdconsumption] )'), INT),
    ('5 Economy', 'Government consumption (Sel)', sel('SUM ( FactGDP[Governmentconsumption] )'), INT),
    ('5 Economy', 'Investment GFCF (Sel)', sel('SUM ( FactGDP[InvestmentGFCF] )'), INT),
    ('5 Economy', 'Exports G&S (Sel)', sel('SUM ( FactGDP[Exportsofgoods] ) + SUM ( FactGDP[Exportsofservices] )'), INT),
    ('5 Economy', 'Imports G&S (Sel)', sel('- ( SUM ( FactGDP[Importsofgoods] ) + SUM ( FactGDP[Importsofservices] ) )'), INT),
    ('5 Economy', 'GVA (€ m)', 'SUM ( FactGVA[GVA_EURm] )', INT),
    ('5 Economy', 'GVA (€ m) (Sel)', sel('[GVA (€ m)]'), INT),
    ('5 Economy', 'GVA Share', 'DIVIDE ( [GVA (€ m)], CALCULATE ( [GVA (€ m)], REMOVEFILTERS ( DimActivity ) ) )', PCT),
    # Trade
    ('6 Trade', 'Exports (€ m)', 'SUM ( FactTradePartner[ExportsEURm] )', INT),
    ('6 Trade', 'Imports (€ m)', 'SUM ( FactTradePartner[ImportsEURm] )', INT),
    ('6 Trade', 'Exports (€ m) (Sel)', sel('[Exports (€ m)]'), INT),
    ('6 Trade', 'Imports (€ m) (Sel)', sel('[Imports (€ m)]'), INT),
    ('6 Trade', 'Trade Balance (€ m) (Sel)', '[Exports (€ m) (Sel)] - [Imports (€ m) (Sel)]', INT),
    ('6 Trade', 'Export Coverage % (Sel)', 'DIVIDE ( [Exports (€ m) (Sel)], [Imports (€ m) (Sel)] )', PCT),
    ('6 Trade', 'EU Share of Exports (Sel)', 'DIVIDE ( CALCULATE ( [Exports (€ m) (Sel)], DimPartner[Region] = "EU-27" ),\n    CALCULATE ( [Exports (€ m) (Sel)], REMOVEFILTERS ( DimPartner ) ) )', PCT),
    ('6 Trade', 'Exports YoY % (Sel)', 'VAR y = [Sel Year]\nVAR prev = CALCULATE ( [Exports (€ m)], DimYear[Year] = y - 1 )\nRETURN DIVIDE ( [Exports (€ m) (Sel)] - prev, prev )', PCT),
    ('6 Trade', 'Imports YoY % (Sel)', 'VAR y = [Sel Year]\nVAR prev = CALCULATE ( [Imports (€ m)], DimYear[Year] = y - 1 )\nRETURN DIVIDE ( [Imports (€ m) (Sel)] - prev, prev )', PCT),
    ('6 Trade', 'Top 12 Import Partners (€ m)', top_n('[Imports (€ m) (Sel)]', 'DimPartner[PartnerCountry]'), INT),
    ('6 Trade', 'Top 12 Export Partners (€ m)', top_n('[Exports (€ m) (Sel)]', 'DimPartner[PartnerCountry]'), INT),
    ('6 Trade', 'Partner Title', '"Trade with " & SELECTEDVALUE ( DimPartner[PartnerCountry], "the selected partner" ) & ", 2010-2025"', None),
    ('6 Trade', 'Partner Share of Imports (Sel)', 'DIVIDE ( [Imports (€ m) (Sel)], CALCULATE ( [Imports (€ m) (Sel)], REMOVEFILTERS ( DimPartner ) ) )', PCT),
    ('6 Trade', 'Partner Share of Exports (Sel)', 'DIVIDE ( [Exports (€ m) (Sel)], CALCULATE ( [Exports (€ m) (Sel)], REMOVEFILTERS ( DimPartner ) ) )', PCT),
    ('6 Trade', 'Imports by HS (€ m) (Sel)', sel('SUM ( FactTradeHS[ImportsEURm] )'), INT),
    ('6 Trade', 'Exports by HS (€ m) (Sel)', sel('SUM ( FactTradeHS[ExportsEURm] )'), INT),
    # Prices
    ('7 Prices', 'CPI YoY %', 'AVERAGE ( FactCPI[YoYChange] ) / 100', PCT),
    ('7 Prices', 'Avg Annual Inflation % (Sel)', 'VAR y = [Sel Year]\nRETURN CALCULATE ( AVERAGEX ( VALUES ( DimDate[YearMonth] ), [CPI YoY %] ), DimDate[Year] = y )', PCT),
    ('7 Prices', 'Peak Inflation %', 'MAXX ( ALL ( DimDate[YearMonth] ), [CPI YoY %] )', PCT),
    ('7 Prices', 'Peak Inflation Month', 'VAR peak = [Peak Inflation %]\nRETURN MAXX ( FILTER ( ALL ( DimDate[YearMonth] ), [CPI YoY %] = peak ), DimDate[YearMonth] )', None),
    ('7 Prices', 'Latest CPI YoY %', '-- (a variable cannot be called lastDate: LASTDATE is a DAX function)\nVAR lastD = CALCULATE ( MAX ( FactCPI[Date] ), REMOVEFILTERS ( DimDate ), NOT ISBLANK ( FactCPI[YoYChange] ) )\nRETURN CALCULATE ( [CPI YoY %], REMOVEFILTERS ( DimDate ), FactCPI[Date] = lastD )', PCT),
    ('7 Prices', 'Price Level vs 2015 (Sel)', 'VAR y = [Sel Year]\nRETURN CALCULATE ( AVERAGE ( FactCPI[Index2015] ), DimDate[Year] = y ) / 100 - 1', PCT),
    ('7 Prices', 'COICOP Change %', 'AVERAGE ( FactCPIGroup[AnnualChangePct] ) / 100', PCT),
    ('7 Prices', 'COICOP Color',
     '-- diverging heatmap colour: blue = prices falling, grey = stable, red = prices rising\nVAR v = [COICOP Change %]\n'
     'RETURN SWITCH ( TRUE (), ISBLANK ( v ), BLANK (), v <= -0.02, "#9CC3F0", v < 0, "#D6E6F9", v < 0.02, "#F4F6F9",\n'
     '    v < 0.05, "#FBD9C9", v < 0.10, "#F6A98A", "#EC6B5E" )', None),
    ('7 Prices', 'COICOP Change % (Sel)', 'VAR y = [Sel Year]\nVAR lastY = MIN ( y, CALCULATE ( MAX ( FactCPIGroup[Year] ), REMOVEFILTERS ( DimYear ) ) )\nRETURN CALCULATE ( [COICOP Change %], DimYear[Year] = lastY )', PCT),
]
MEASURE_NAMES = {m[1] for m in MEASURES}

# ----------------------------------------------------------------------------------------------
# 4. Write the semantic model (TMDL)
# ----------------------------------------------------------------------------------------------
def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding='utf-8', newline='\n')


def write_json(path, obj):
    write(path, json.dumps(obj, indent=2, ensure_ascii=False) + '\n')


def indent(text, n):
    return '\n'.join('\t' * n + line if line else line for line in text.split('\n'))


def table_tmdl(name, cols, m_expr, hidden=frozenset(), extra=''):
    out = [f'table {q(name)}', f'\tlineageTag: {tag(name)}', '']
    for c, dt in cols:
        out.append(f'\tcolumn {q(c)}')
        out.append(f'\t\tdataType: {dt}')
        if dt == 'int64':
            out.append(f'\t\tformatString: {"0" if c in ("Year", "CensusYear", "MunicipalityKey", "SortOrder", "MonthNo") or c.startswith("Is") else "#,0"}')
        elif dt == 'double':
            out.append('\t\tformatString: #,0.0##')
        elif dt == 'dateTime':
            out.append('\t\tformatString: yyyy-mm-dd')
        if c in hidden:
            out.append('\t\tisHidden')
        out.append(f'\t\tlineageTag: {tag(name, c)}')
        out.append('\t\tsummarizeBy: none')
        out.append(f'\t\tsourceColumn: {c}')
        if (name, c) in SORT_BY:
            out.append(f'\t\tsortByColumn: {SORT_BY[(name, c)]}')
        if (name, c) in DATA_CATEGORY:
            out.append(f'\t\tdataCategory: {DATA_CATEGORY[(name, c)]}')
        out.append('')
        out.append('\t\tannotation SummarizationSetBy = Automatic')
        if dt == 'dateTime':
            out.append('')
            out.append('\t\tannotation UnderlyingDateTimeDataType = Date')
        out.append('')
    if extra:
        out.append(extra)
    out.append(f'\tpartition {q(name)} = m')
    out.append('\t\tmode: import')
    out.append('\t\tsource =')
    out.append(indent(m_expr, 4))
    out.append('')
    out.append('\tannotation PBI_ResultType = Table')
    out.append('')
    return '\n'.join(out)


def m_load(name, cols):
    types = ', '.join(f'{{"{c}", {M_TYPE[dt]}}}' for c, dt in cols)
    return (f'let\n    Source = fnLoadCsv("{name}"),\n'
            f'    Typed = Table.TransformColumnTypes(Source, {{{types}}}, "en-US")\nin\n    Typed')


if SM.exists():
    shutil.rmtree(SM)
D = SM / 'definition'
write_json(SM / 'definition.pbism', {'$schema': SCHEMA + 'item/semanticModel/definitionProperties/1.0.0/schema.json', 'version': '4.2', 'settings': {}})
write(D / 'database.tmdl', 'database\n\tcompatibilityLevel: 1600\n')

all_tables = list(tables) + ['Year Selector', '_Measures']
query_order = ['DataFolder', 'fnLoadCsv'] + all_tables
write(D / 'model.tmdl', '\n'.join([
    'model Model', '\tculture: en-US', '\tdefaultPowerBIDataSourceVersion: powerBI_V3', '\tsourceQueryCulture: en-US',
    '\tdataAccessOptions', '\t\tlegacyRedirects', '\t\treturnErrorValuesAsNull', '',
    f'annotation PBI_QueryOrder = {json.dumps(query_order)}', '',
    'annotation __PBI_TimeIntelligenceEnabled = 0', '',
    'annotation PBI_ProTooling = ["DevMode"]', '',
    *[f'ref table {q(t)}' for t in all_tables], '',
]))

# optional 2nd argument: the data\clean folder as seen on the PC that opens the report
data_folder = (sys.argv[2].rstrip('\\/') if len(sys.argv) > 2 else str(CLEAN)) + '\\'
write(D / 'expressions.tmdl', '\n'.join([
    f'expression DataFolder = "{data_folder}" meta [IsParameterQuery=true, Type="Text", IsParameterQueryRequired=true]',
    f'\tlineageTag: {tag("expr", "DataFolder")}', '',
    '\tannotation PBI_ResultType = Text', '',
    'expression fnLoadCsv =',
    indent('(fileName as text) as table =>\nlet\n    Source = Csv.Document(File.Contents(DataFolder & fileName & ".csv"),\n'
           '        [Delimiter = ",", Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),\n'
           '    Promoted = Table.PromoteHeaders(Source, [PromoteAllScalars = true])\nin\n    Promoted', 2),
    f'\tlineageTag: {tag("expr", "fnLoadCsv")}', '',
    '\tannotation PBI_NavigationStepName = Navigation', '',
    '\tannotation PBI_ResultType = Function', '',
]))

for name, cols in tables.items():
    write(D / 'tables' / f'{name}.tmdl', table_tmdl(name, cols, m_load(name, cols), HIDDEN.get(name, set())))

# disconnected year slicer table
write(D / 'tables' / 'Year Selector.tmdl', table_tmdl('Year Selector', [('Year', 'int64')],
      'let\n    Source = fnLoadCsv("DimYear"),\n    Typed = Table.TransformColumnTypes(Source, {{"Year", Int64.Type}}, "en-US"),\n'
      '    Years = Table.SelectRows(Table.SelectColumns(Typed, {"Year"}), each [Year] >= 2010 and [Year] <= 2025)\nin\n    Years'))

# measure table
mt = ['table _Measures', f'\tlineageTag: {tag("_Measures")}', '']
for folder, name, expr, fmt in MEASURES:
    if '\n' in expr:
        mt.append(f'\tmeasure {q(name)} =')
        mt.append(indent(expr, 3))
    else:
        mt.append(f'\tmeasure {q(name)} = {expr}')
    if fmt:
        mt.append(f'\t\tformatString: {fmt}')
    mt.append(f'\t\tdisplayFolder: {folder}')
    mt.append(f'\t\tlineageTag: {tag("measure", name)}')
    mt.append('')
mt += ['\tcolumn Dummy', '\t\tdataType: string', '\t\tisHidden', f'\t\tlineageTag: {tag("_Measures", "Dummy")}',
       '\t\tsummarizeBy: none', '\t\tsourceColumn: Dummy', '', '\t\tannotation SummarizationSetBy = Automatic', '',
       '\tpartition _Measures = m', '\t\tmode: import', '\t\tsource =',
       indent('let\n    Source = #table(type table [Dummy = text], {})\nin\n    Source', 4), '',
       '\tannotation PBI_ResultType = Table', '']
write(D / 'tables' / '_Measures.tmdl', '\n'.join(mt))

rel = []
for ft, fc, tt, tc in RELS:
    rel += [f'relationship {tag("rel", ft, fc, tt)}', f'\tfromColumn: {q(ft)}.{q(fc)}', f'\ttoColumn: {q(tt)}.{q(tc)}', '']
write(D / 'relationships.tmdl', '\n'.join(rel))

# ----------------------------------------------------------------------------------------------
# 5. Report (PBIR)
# ----------------------------------------------------------------------------------------------
TABLE_COLS = {t: {c for c, _ in cols} for t, cols in tables.items()}
TABLE_COLS['Year Selector'] = {'Year'}


def lit(v):
    if isinstance(v, bool):
        return {'expr': {'Literal': {'Value': 'true' if v else 'false'}}}
    if isinstance(v, (int, float)):
        return {'expr': {'Literal': {'Value': f'{v}D'}}}
    return {'expr': {'Literal': {'Value': "'" + str(v).replace("'", "''") + "'"}}}


def col(ref):
    t, c = ref.split('.', 1)
    assert c in TABLE_COLS[t], ref
    return {'Column': {'Expression': {'SourceRef': {'Entity': t}}, 'Property': c}}


def meas(name):
    assert name in MEASURE_NAMES, name
    return {'Measure': {'Expression': {'SourceRef': {'Entity': '_Measures'}}, 'Property': name}}


def field(ref):
    """'Table.Column' or '[Measure]'"""
    if ref.startswith('['):
        name = ref[1:-1]
        return meas(name), f'_Measures.{name}'
    return col(ref), ref


def projection(ref, display=None):
    f, qr = field(ref)
    p = {'field': f, 'queryRef': qr, 'nativeQueryRef': qr.split('.', 1)[1]}
    if display:
        p['displayName'] = display
    return p


class Page:
    def __init__(self, key, title, extra=None):
        self.key, self.title, self.visuals, self.extra = key, title, [], extra or {}

    def add(self, vtype, x, y, w, h, roles=None, title=None, sort=None, objects=None, container=None):
        v = {'visualType': vtype}
        if roles:
            qs = {}
            for role, refs in roles.items():
                qs[role] = {'projections': [projection(*r) if isinstance(r, tuple) else projection(r) for r in refs]}
            v['query'] = {'queryState': qs}
            if sort:
                ref, direction = sort
                v['query']['sortDefinition'] = {'sort': [{'field': field(ref)[0], 'direction': direction}], 'isDefaultSort': False}
        if objects:
            v['objects'] = objects
        vco = dict(container or {})
        if title:
            vco['title'] = [{'properties': {'show': lit(True), 'text': lit(title)}}]
        if vco:
            v['visualContainerObjects'] = vco
        name = f'{self.key}_{len(self.visuals):02d}'
        self.visuals.append({'$schema': SCHEMA + 'item/report/definition/visualContainer/1.4.0/schema.json', 'name': name,
                             'position': {'x': x, 'y': y, 'z': len(self.visuals) * 1000, 'width': w, 'height': h, 'tabOrder': len(self.visuals) * 1000},
                             'visual': v})
        return self

    # --- helpers -------------------------------------------------------------------------------
    def text(self, x, y, w, h, paragraphs):
        """paragraphs: list of (text, size, bold, color)"""
        paras = []
        for text, size, bold, color in paragraphs:
            style = {'fontSize': f'{size}pt', 'color': color}
            if bold:
                style['fontWeight'] = 'bold'
            paras.append({'textRuns': [{'value': text, 'textStyle': style}]})
        return self.add('textbox', x, y, w, h, objects={'general': [{'properties': {'paragraphs': paras}}]})

    def header(self, title, subtitle):
        return self.text(20, 6, 860, 76, [(title, 17, True, '#0F172A'), (subtitle, 9, False, '#475569')])

    def year_slicer(self, x=1100, w=160):
        return self.slicer('Year Selector.Year', x, 14, w, 58, 'Year', dropdown=True, single=True)

    def slicer(self, ref, x, y, w, h, title, dropdown=True, single=False):
        obj = {'data': [{'properties': {'mode': lit('Dropdown' if dropdown else 'Basic')}}]}
        if single:
            # single select without 'force selection': when nothing is picked, the measures fall back to
            # their defaults (year 2024, census 2024, gender Total)
            obj['selection'] = [{'properties': {'singleSelect': lit(True)}}]
        obj['header'] = [{'properties': {'text': lit(title)}}]
        return self.add('slicer', x, y, w, h, {'Values': [ref]}, objects=obj)

    def cards(self, items, y=88, h=92, x0=20, x1=1260, gap=12):
        n = len(items)
        w = (x1 - x0 - gap * (n - 1)) / n
        for i, (ref, label) in enumerate(items):
            self.add('card', round(x0 + i * (w + gap)), y, round(w), h, {'Values': [(ref, label)]},
                     objects={'labels': [{'properties': {'labelDisplayUnits': lit(1)}}],
                              'categoryLabels': [{'properties': {'show': lit(True)}}]})
        return self


def cell_color(color_measure, value_measure):
    """matrix conditional formatting: background colour from a DAX measure that returns a hex colour (Format style = Field value)"""
    return {'values': [{'properties': {'backColor': {'solid': {'color': {'expr': meas(color_measure)}}}},
                        'selector': {'data': [{'dataViewWildcard': {'matchingOption': 1}}], 'metadata': f'_Measures.{value_measure}'}}]}


NO_TOTALS = {'subTotals': [{'properties': {'rowSubtotals': lit(False), 'columnSubtotals': lit(False)}}]}
P = []

# ---- Page 1: Overview ------------------------------------------------------------------------
p = Page('ov', '1. Overview')
p.header('Kosovo at a glance', 'Main indicators for Kosovo and how it compares with the other five Western Balkan countries.  Sources: World Bank WDI, Kosovo Agency of Statistics.')
p.year_slicer()
p.cards([('[Population 2024]', 'Population (Census 2024)'), ('[GDP (€ bn) (Sel)]', 'GDP (€ bn)'), ('[GDP per capita € (Sel)]', 'GDP per capita (€)'),
         ('[Unemployment Rate (Sel)]', 'Unemployment rate'), ('[Avg Annual Inflation % (Sel)]', 'Average inflation (CPI)'),
         ('[Kosovo Remittances % GDP (Sel)]', 'Remittances (% of GDP)')])
p.add('lineChart', 20, 192, 760, 250, {'Category': ['DimYear.Year'], 'Y': ['[GDP per capita PPP $]'], 'Series': ['DimCountry.Country']},
      title='GDP per capita, PPP (current international $): Kosovo vs. the region')
p.text(792, 192, 468, 250, [('Key insights', 13, True, '#0F172A'),
       ("• Kosovo's population fell by 9.3% between the 2011 and 2024 censuses (comparable municipalities), mainly because of emigration.", 10, False, '#334155'),
       ('• Remittances from the diaspora are worth about 17.3% of GDP (2024), the highest share in the Western Balkans.', 10, False, '#334155'),
       ('• Unemployment fell from 30.9% (2012) to 10.8% (2024), but only about a quarter of working-age women are in the labour force.', 10, False, '#334155'),
       ('• Imports are about 6.7 times larger than exports (2024).', 10, False, '#334155')])
p.add('pivotTable', 20, 454, 1240, 254, {'Rows': ['DimIndicator.Indicator'], 'Columns': ['DimCountry.Country'], 'Values': [('[Indicator Value (Sel Year)]', 'Value')]},
      title='Western Balkans scorecard (latest value up to the selected year; green = best, red = worst)',
      objects={**NO_TOTALS, **cell_color('Scorecard Color', 'Indicator Value (Sel Year)')})
P.append(p)

# ---- Page 2: Population ---------------------------------------------------------------------
p = Page('pop', '2. Population')
p.header('Population & Demographics', 'Census 2011 vs. Census 2024 by municipality, gender and age, plus yearly estimates.  Source: Kosovo Agency of Statistics.')
p.slicer('FactCensus.CensusYear', 920, 14, 160, 58, 'Census', dropdown=False, single=True)
p.slicer('DimMunicipality.Region', 1100, 14, 160, 58, 'Region')
p.cards([('[Census Population]', 'Population (selected census)'), ('[Population Change % 2011-2024]', 'Change 2011 → 2024'),
         ('[Share 0-14]', 'Children 0-14'), ('[Share 65+]', 'Elderly 65+'), ('[Population Density]', 'Density (per km²)')])
p.add('barChart', 20, 192, 420, 516, {'Category': ['DimAgeGroup.AgeGroup'], 'Y': [('[Male Population (pyramid)]', 'Male'), ('[Female Population (pyramid)]', 'Female')]},
      title='Population pyramid (age group and gender)', sort=('DimAgeGroup.AgeGroup', 'Descending'))
# bubble map: municipalities at their centre point (longitude/latitude from the boundary file), size = population
p.add('scatterChart', 452, 192, 420, 516, {'Category': ['DimMunicipality.Municipality'], 'Series': ['DimMunicipality.Region'],
      'X': [('[Map Longitude]', 'Longitude')], 'Y': [('[Map Latitude]', 'Latitude')], 'Size': [('[Population 2024]', 'Population 2024')]},
      title='Map of municipalities (bubble = population 2024, colour = region)',
      objects={'categoryAxis': [{'properties': {'show': lit(False), 'start': lit(20.0), 'end': lit(21.85)}}],
               'valueAxis': [{'properties': {'show': lit(False), 'start': lit(41.83), 'end': lit(43.3)}}],
               'categoryLabels': [{'properties': {'show': lit(True)}}],
               'legend': [{'properties': {'show': lit(True), 'position': lit('Bottom')}}]})
p.add('tableEx', 884, 192, 376, 316, {'Values': ['DimMunicipality.Municipality', ('[Population 2011]', '2011'),
      ('[Population 2024]', '2024'), ('[Population Change % 2011-2024]', 'Change %'), ('[Population Density]', 'per km²')]},
      title='Municipalities (Census)', sort=('[Population 2024]', 'Descending'))
p.add('lineChart', 884, 520, 376, 188, {'Category': ['DimYear.Year'], 'Y': [('[Estimated Population]', 'Population')]},
      title='Estimated population (ASK, 31 Dec.)')
P.append(p)

# ---- Page 3: Migration ----------------------------------------------------------------------
p = Page('mig', '3. Migration')
p.header('Migration & Diaspora', 'International emigration by municipality (ASK estimates, 2017-2025) and remittances from the diaspora (World Bank).')
p.year_slicer()
p.cards([('[Emigrants (Sel)]', 'Emigrants abroad'), ('[Net International Migration (Sel)]', 'Net international migration'),
         ('[Emigration per 1,000 (Sel)]', 'Emigration per 1,000 people'), ('[Cumulative Emigrants (Sel)]', 'Emigrants since 2017'),
         ('[Kosovo Remittances % GDP (Sel)]', 'Remittances (% of GDP)')])
p.add('clusteredColumnChart', 20, 192, 700, 250, {'Category': ['DimYear.Year'], 'Y': [('[Emigrants]', 'Emigration'), ('[Immigrants]', 'Immigration')]},
      title='International emigration vs. immigration (persons per year)')
p.add('clusteredBarChart', 732, 192, 528, 516, {'Category': ['DimMunicipality.Municipality'], 'Y': [('[Emigration per 1,000 (Top 12)]', 'Emigrants per 1,000')]},
      title='Top 12 municipalities by emigration rate (selected year)', sort=('[Emigration per 1,000 (Top 12)]', 'Descending'))
p.add('lineChart', 20, 454, 346, 254, {'Category': ['DimYear.Year'], 'Y': [('[Remittances % GDP]', 'Remittances % GDP')], 'Series': ['DimCountry.Country']},
      title='Remittances received (% of GDP)')
p.add('lineChart', 378, 454, 342, 254, {'Category': ['DimYear.Year'], 'Y': [('[Net migration (WB)]', 'Net migration')], 'Series': ['DimCountry.Country']},
      title='Net migration, Western Balkans')
P.append(p)

# ---- Page 4: Labour -------------------------------------------------------------------------
p = Page('lab', '4. Labour Market')
p.header('Labour Market', 'Labour Force Survey: unemployment, participation, youth and employment by activity, plus wages.  Source: Kosovo Agency of Statistics.')
p.slicer('DimGender.Gender', 920, 14, 160, 58, 'Gender', dropdown=True, single=True)
p.year_slicer()
p.cards([('[Unemployment Rate (Sel)]', 'Unemployment rate (15-64)'), ('[Youth Unemployment Rate (Sel)]', 'Youth unemployment (15-24)'),
         ('[Participation Rate (Sel)]', 'Labour force participation'), ('[Employment Rate (Sel)]', 'Employment rate'),
         ('[NEET Rate (Sel)]', 'Youth NEET'), ('[Avg Net Wage € (Sel)]', 'Avg. net wage (€/month)')])
p.add('lineChart', 20, 192, 620, 250, {'Category': ['DimYear.Year'], 'Y': [('[Unemployment Rate]', 'Unemployment rate')], 'Series': ['DimGender.Gender']},
      title='Unemployment rate by gender, 2012-2024')
p.add('clusteredColumnChart', 652, 192, 608, 250, {'Category': ['FactUnemploymentAge.AgeGroupLFS'], 'Y': [('[Unemployment Rate by Age (Sel)]', 'Unemployment rate')]},
      title='Unemployment rate by age group (selected year)', sort=('FactUnemploymentAge.AgeGroupLFS', 'Ascending'))
p.add('barChart', 20, 454, 620, 254, {'Category': ['DimActivity.ActivityShort'], 'Y': [('[Employed (000) (Sel)]', 'Employed (000)')], 'Series': ['DimGender.Gender']},
      title='Employment by economic activity, thousands (selected year)', sort=('[Employed (000) (Sel)]', 'Descending'))
p.add('lineChart', 652, 454, 608, 254, {'Category': ['DimYear.Year'], 'Y': [('[Public Net Wage €]', 'Public sector'), ('[Private Net Wage €]', 'Private sector'), ('[Avg Net Wage €]', 'All sectors')]},
      title='Average monthly net wage: public vs. private sector (€)')
P.append(p)

# ---- Page 5: Economy ------------------------------------------------------------------------
p = Page('eco', '5. Economy')
p.header('Economy & GDP', 'National accounts (ASK, € million, current prices) and real GDP growth across the Western Balkans (World Bank).')
p.year_slicer()
p.cards([('[GDP (€ bn) (Sel)]', 'GDP (€ bn)'), ('[Nominal GDP Growth % (Sel)]', 'Nominal GDP growth'), ('[Kosovo Real GDP growth % (Sel)]', 'Real GDP growth % (WB)'),
         ('[GDP per capita € (Sel)]', 'GDP per capita (€)'), ('[Investment % GDP (Sel)]', 'Investment share of GDP'), ('[Household Consumption % GDP (Sel)]', 'Household consumption % GDP')])
p.add('clusteredColumnChart', 20, 192, 620, 250, {'Category': ['DimYear.Year'], 'Y': [('[GDP (€ m)]', 'GDP (€ m)')]}, title='Nominal GDP (€ million)')
p.add('clusteredBarChart', 652, 192, 608, 250, {'Y': [('[Household consumption (Sel)]', 'Household consumption'), ('[Government consumption (Sel)]', 'Government consumption'),
      ('[Investment GFCF (Sel)]', 'Investment (GFCF)'), ('[Exports G&S (Sel)]', 'Exports of goods & services'), ('[Imports G&S (Sel)]', 'Imports of goods & services')]},
      title='GDP by expenditure, € million (selected year)')
p.add('treemap', 20, 454, 420, 254, {'Group': ['DimActivity.Sector', 'DimActivity.ActivityShort'], 'Values': [('[GVA (€ m) (Sel)]', 'GVA (€ m)')]},
      title='Gross value added by sector and activity (selected year)')
p.add('hundredPercentStackedColumnChart', 452, 454, 380, 254, {'Category': ['DimYear.Year'], 'Y': [('[GVA (€ m)]', 'GVA')], 'Series': ['DimActivity.Sector']},
      title='Economic structure over time (share of GVA)')
p.add('lineChart', 844, 454, 416, 254, {'Category': ['DimYear.Year'], 'Y': [('[GDP growth % (WB)]', 'Real GDP growth %')], 'Series': ['DimCountry.Country']},
      title='Real GDP growth, Western Balkans (%)')
P.append(p)

# ---- Page 6: Trade --------------------------------------------------------------------------
p = Page('tr', '6. Foreign Trade')
p.header('Foreign Trade', "Kosovo's trade in goods by partner country and product group (HS sections), € million.  Source: ASK External Trade.")
p.year_slicer()
p.cards([('[Exports (€ m) (Sel)]', 'Exports (€ m)'), ('[Imports (€ m) (Sel)]', 'Imports (€ m)'), ('[Trade Balance (€ m) (Sel)]', 'Trade balance (€ m)'),
         ('[Export Coverage % (Sel)]', 'Export coverage'), ('[EU Share of Exports (Sel)]', 'EU share of exports'), ('[Exports YoY % (Sel)]', 'Exports change vs prev. year')])
p.add('areaChart', 20, 192, 520, 250, {'Category': ['DimYear.Year'], 'Y': [('[Imports (€ m)]', 'Imports'), ('[Exports (€ m)]', 'Exports')]},
      title='Exports and imports, 2010-2025 (€ million)')
p.add('donutChart', 552, 192, 300, 250, {'Category': ['DimPartner.Region'], 'Y': [('[Imports (€ m) (Sel)]', 'Imports (€ m)')]}, title='Imports by world region')
p.add('treemap', 864, 192, 396, 250, {'Group': ['DimHSSection.HSSectionName'], 'Values': [('[Imports by HS (€ m) (Sel)]', 'Imports (€ m)')]}, title='Imports by product group (HS)')
p.add('clusteredBarChart', 20, 454, 614, 254, {'Category': ['DimPartner.PartnerCountry'], 'Y': [('[Top 12 Import Partners (€ m)]', 'Imports (€ m)')]},
      title='Top 12 import partners (selected year)', sort=('[Top 12 Import Partners (€ m)]', 'Descending'))
p.add('clusteredBarChart', 646, 454, 614, 254, {'Category': ['DimPartner.PartnerCountry'], 'Y': [('[Top 12 Export Partners (€ m)]', 'Exports (€ m)')]},
      title='Top 12 export partners (selected year)', sort=('[Top 12 Export Partners (€ m)]', 'Descending'))
P.append(p)

# ---- Drill-through page: Partner details (hidden; right-click a partner > Drill through) --------
p = Page('trd', 'Partner details', extra={
    'type': 'Drillthrough', 'visibility': 'HiddenInViewMode',
    'filterConfig': {'filters': [{'name': 'partnerDrill', 'field': col('DimPartner.PartnerCountry'), 'type': 'Categorical', 'howCreated': 'Drillthrough'}]},
    'pageBinding': {'name': 'partnerBinding', 'type': 'Drillthrough', 'parameters': [
        {'name': 'partnerParam', 'boundFilter': 'partnerDrill', 'fieldExpr': col('DimPartner.PartnerCountry')}]},
})
p.header('Partner details', 'Drill-through page: right-click a partner on the Foreign Trade page and choose Drill through > Partner details.  Source: ASK External Trade.')
p.add('actionButton', 980, 24, 100, 40, objects={'icon': [{'properties': {'shapeType': lit('back')}, 'selector': {'id': 'default'}}],
               'text': [{'properties': {'show': lit(True), 'text': lit('Back'), 'fontSize': lit(11)}, 'selector': {'id': 'default'}}]},
      container={'visualLink': [{'properties': {'show': lit(True), 'type': lit('Back')}}]})
p.add('card', 20, 88, 1240, 56, {'Values': [('[Partner Title]', 'Partner')]}, objects={'categoryLabels': [{'properties': {'show': lit(False)}}]})
p.cards([('[Exports (€ m) (Sel)]', 'Exports to partner (€ m)'), ('[Imports (€ m) (Sel)]', 'Imports from partner (€ m)'),
         ('[Partner Share of Exports (Sel)]', 'Share of Kosovo exports'), ('[Partner Share of Imports (Sel)]', 'Share of Kosovo imports')], y=156, h=88)
p.add('clusteredColumnChart', 20, 256, 1240, 452, {'Category': ['DimYear.Year'], 'Y': [('[Exports (€ m)]', 'Exports'), ('[Imports (€ m)]', 'Imports')]},
      title='Exports and imports with this partner, € million')
P.append(p)
p.year_slicer()

# ---- Page 7: Prices -------------------------------------------------------------------------
p = Page('pr', '7. Prices & Inflation')
p.header('Prices & Inflation', 'Harmonised consumer price index (ASK), by month and COICOP group, and inflation across the region (World Bank).')
p.year_slicer()
p.cards([('[Latest CPI YoY %]', 'Latest inflation (YoY)'), ('[Peak Inflation %]', 'Peak inflation'), ('[Peak Inflation Month]', 'Peak month'),
         ('[Avg Annual Inflation % (Sel)]', 'Average inflation (selected year)'), ('[Price Level vs 2015 (Sel)]', 'Price level vs 2015')])
p.add('lineChart', 20, 192, 1240, 220, {'Category': ['DimDate.Date'], 'Y': [('[CPI YoY %]', 'Inflation (YoY)')]},
      title='Monthly inflation, year-on-year (%)')
p.add('pivotTable', 20, 424, 620, 284, {'Rows': ['DimCOICOP.COICOPGroup'], 'Columns': ['DimYear.Year'], 'Values': [('[COICOP Change %]', 'Change %')]},
      title='Annual price change by COICOP group (blue = falling, red = rising)',
      objects={**NO_TOTALS, **cell_color('COICOP Color', 'COICOP Change %')})
p.add('clusteredBarChart', 652, 424, 300, 284, {'Category': ['DimCOICOP.COICOPGroup'], 'Y': [('[COICOP Change % (Sel)]', 'Change %')]},
      title='Price change by group (selected year)', sort=('[COICOP Change % (Sel)]', 'Descending'))
p.add('lineChart', 964, 424, 296, 284, {'Category': ['DimYear.Year'], 'Y': [('[Inflation % (WB)]', 'Inflation %')], 'Series': ['DimCountry.Country']},
      title='Inflation, Western Balkans (%)')
P.append(p)

# ---- Page 8: Compare ------------------------------------------------------------------------
p = Page('cmp', '8. Western Balkans')
p.header('Western Balkans Comparison', 'Pick any of the 26 World Bank indicators to compare Kosovo with its five neighbours.')
p.slicer('DimIndicator.Category', 700, 14, 180, 58, 'Category')
p.slicer('DimIndicator.Indicator', 892, 14, 200, 58, 'Indicator', single=True)
p.year_slicer(x=1104, w=156)
p.add('card', 20, 84, 1240, 56, {'Values': [('[Title Compare]', 'Selected indicator')]},
      objects={'categoryLabels': [{'properties': {'show': lit(False)}}]})
p.add('clusteredBarChart', 20, 152, 500, 270, {'Category': ['DimCountry.Country'], 'Y': [('[Indicator Value (Sel Year)]', 'Value')]},
      title='Ranking (latest value up to the selected year)', sort=('[Indicator Value (Sel Year)]', 'Descending'))
p.add('lineChart', 532, 152, 728, 270, {'Category': ['DimYear.Year'], 'Y': [('[Indicator Value (Selected)]', 'Value')], 'Series': ['DimCountry.Country']},
      title='Indicator over time')
p.add('scatterChart', 20, 434, 620, 274, {'Category': ['DimCountry.Country'], 'X': [('[GDP per capita PPP $ (Sel)]', 'GDP per capita, PPP ($)')],
      'Y': [('[Unemployment % (WB) (Sel)]', 'Unemployment %')], 'Size': [('[Population (WB) (Sel)]', 'Population')]},
      title='Prosperity vs. unemployment (bubble = population)')
p.add('tableEx', 652, 434, 608, 274, {'Values': ['DimCountry.Country', 'DimCountry.Capital', 'DimCountry.Currency', 'DimCountry.EUStatus', 'DimCountry.AreaKm2',
      ('[Indicator Value (Sel Year)]', 'Selected indicator'), ('[Rank in WB6]', 'Rank')]}, title='Country profiles', sort=('[Rank in WB6]', 'Ascending'))
P.append(p)

# ---- Page 9: About --------------------------------------------------------------------------
p = Page('ab', '9. About & Data')
p.header('About & Methodology', 'Data sources, the cleaning process and the data model behind both the Power BI report and the web application.')
p.text(20, 92, 610, 616, [
    ('Data sources', 14, True, '#0F172A'),
    ('• World Bank, World Development Indicators (API): 26 indicators for 6 countries, 2010-2025.', 10, False, '#334155'),
    ('• Kosovo Agency of Statistics (ASK) PxWeb API: Census 2011 & 2024, population estimates and migration, Labour Force Survey, wages, national accounts, CPI and external trade.', 10, False, '#334155'),
    ('• geoBoundaries: municipality and country boundaries (CC BY-SA / ODbL).', 10, False, '#334155'),
    (' ', 8, False, '#334155'),
    ('Cleaning & transformation', 14, True, '#0F172A'),
    ('• JSON-stat cubes from ASK are flattened (unpivoted) into long tables.', 10, False, '#334155'),
    ('• Total rows (KOSOVA, Total, Gjithsej) are removed so totals are not counted twice; measures recalculate them.', 10, False, '#334155'),
    ('• Municipality names in four spellings (Gllogoc/Drenas, Pristina/Prishtinë, ...) are matched to one key.', 10, False, '#334155'),
    ('• Albanian labels are translated and units harmonised (thousand € → million €).', 10, False, '#334155'),
    ('• Kosovo has no ILO-modelled labour data at the World Bank, so the national estimate is used (source kept per row).', 10, False, '#334155'),
    ('• Trade partners are grouped into world regions; historical codes (Serbia & Montenegro, Yugoslavia) are mapped.', 10, False, '#334155'),
    ('• Power Query loads every CSV with the function fnLoadCsv and the parameter DataFolder, typing columns with the en-US culture.', 10, False, '#334155'),
])
p.text(642, 92, 618, 300, [
    ('Data model', 14, True, '#0F172A'),
    ('Constellation (galaxy) schema: 11 dimension tables and 13 fact tables, all relationships many-to-one with single filter direction.', 10, False, '#334155'),
    ('• DimYear filters all yearly facts; DimDate → DimYear is a snowflake link for the monthly CPI.', 10, False, '#334155'),
    ("• FactCensus is not related to DimYear: censuses exist only for 2011 and 2024, so it has its own Census slicer.", 10, False, '#334155'),
    ("• DimGender has a 'Total' row because survey rates cannot be summed from male and female rates.", 10, False, '#334155'),
    ("• 'Year Selector' is a disconnected table: the year slicer drives the KPI cards and snapshot visuals through the (Sel) measures, while trend charts keep all years.", 10, False, '#334155'),
])
p.add('tableEx', 642, 404, 618, 304, {'Values': ['DimIndicator.Category', 'DimIndicator.Indicator', 'DimIndicator.Unit', 'DimIndicator.WB_Code']},
      title='World Bank indicators used', sort=('DimIndicator.Category', 'Ascending'))
P.append(p)

# ---- write the report -----------------------------------------------------------------------
if RP.exists():
    shutil.rmtree(RP)
write_json(RP / 'definition.pbir', {'$schema': SCHEMA + 'item/report/definitionProperties/2.0.0/schema.json', 'version': '4.0',
                                    'datasetReference': {'byPath': {'path': f'../{NAME}.SemanticModel'}}})
RD = RP / 'definition'
write_json(RD / 'version.json', {'$schema': SCHEMA + 'item/report/definition/versionMetadata/1.0.0/schema.json', 'version': '2.0.0'})
write_json(RD / 'report.json', {
    '$schema': SCHEMA + 'item/report/definition/report/1.2.0/schema.json',
    'themeCollection': {
        'baseTheme': {'name': BASE_THEME, 'reportVersionAtImport': '5.59', 'type': 'SharedResources'},
        'customTheme': {'name': 'KosovoWB_theme.json', 'reportVersionAtImport': '5.59', 'type': 'RegisteredResources'},
    },
    'layoutOptimization': 'None',
    'resourcePackages': [
        {'name': 'SharedResources', 'type': 'SharedResources', 'items': [{'name': BASE_THEME, 'path': f'BaseThemes/{BASE_THEME}.json', 'type': 'BaseTheme'}]},
        {'name': 'RegisteredResources', 'type': 'RegisteredResources', 'items': [{'name': 'KosovoWB_theme.json', 'path': 'KosovoWB_theme.json', 'type': 'CustomTheme'}]},
    ],
    'settings': {'useStylableVisualContainerHeader': True, 'defaultDrillFilterOtherVisuals': True, 'allowChangeFilterTypes': True,
                 'useEnhancedTooltips': True, 'useDefaultAggregateDisplayName': True},
})
write_json(RD / 'pages' / 'pages.json', {'$schema': SCHEMA + 'item/report/definition/pagesMetadata/1.0.0/schema.json',
                                         'pageOrder': [pg.key for pg in P], 'activePageName': P[0].key})
for pg in P:
    write_json(RD / 'pages' / pg.key / 'page.json', {'$schema': SCHEMA + 'item/report/definition/page/1.3.0/schema.json', 'name': pg.key,
                                                     'displayName': pg.title, 'displayOption': 'FitToPage', 'height': 720, 'width': 1280, **pg.extra})
    for v in pg.visuals:
        write_json(RD / 'pages' / pg.key / 'visuals' / v['name'] / 'visual.json', v)

SR = RP / 'StaticResources'
(SR / 'SharedResources' / 'BaseThemes').mkdir(parents=True, exist_ok=True)
shutil.copy(BASE_THEME_DIR / f'{BASE_THEME}.json', SR / 'SharedResources' / 'BaseThemes' / f'{BASE_THEME}.json')
(SR / 'RegisteredResources').mkdir(parents=True, exist_ok=True)
shutil.copy(THEME_SRC, SR / 'RegisteredResources' / 'KosovoWB_theme.json')

write_json(OUT / f'{NAME}.pbip', {'$schema': SCHEMA + 'pbip/pbipProperties/1.0.0/schema.json', 'version': '1.0',
                                  'artifacts': [{'report': {'path': f'{NAME}.Report'}}], 'settings': {'enableAutoRecovery': True}})
write(OUT / '.gitignore', '**/.pbi/localSettings.json\n**/.pbi/cache.abf\n')

print(f'Semantic model: {len(tables) + 2} tables, {len(RELS)} relationships, {len(MEASURES)} measures')
print(f'Report: {len(P)} pages, {sum(len(pg.visuals) for pg in P)} visuals')
print(f'DataFolder = {data_folder}')
