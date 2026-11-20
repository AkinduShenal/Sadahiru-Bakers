"""Read-only OOXML inspection; never modifies the supplied workbooks."""
import json, zipfile, xml.etree.ElementTree as ET, pathlib, collections

ROOT = pathlib.Path(__file__).resolve().parents[1]
FILES = [
    'Advanced_Payroll_System_Delivery_Clear_Grid_Lines.xlsx',
    'Bakery_25Items_Destination_Vehicle_Total_Removed_All_Blocks_Colored.xlsx',
    'Bakery_Raw_Material_UsedOnly_31Days.xlsx',
]
NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
report = []
for name in FILES:
    with zipfile.ZipFile(pathlib.Path('/Users/akindushenal/Downloads') / name) as z:
        strings = []
        if 'xl/sharedStrings.xml' in z.namelist():
            strings = [''.join(n.itertext()) for n in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', NS)]
        rels = {r.attrib['Id']: r.attrib['Target'].lstrip('/') for r in ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))}
        book = {'file': name, 'sheets': []}
        for s in ET.fromstring(z.read('xl/workbook.xml')).findall('m:sheets/m:sheet', NS):
            target = rels[s.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']]
            if not target.startswith('xl/'): target = 'xl/' + target
            root = ET.fromstring(z.read(target))
            cells = []
            for c in root.findall('.//m:sheetData/m:row/m:c', NS):
                v = c.find('m:v', NS)
                value = v.text if v is not None else None
                if c.attrib.get('t') == 's' and value is not None: value = strings[int(value)]
                elif c.attrib.get('t') == 'inlineStr':
                    inline = c.find('m:is', NS)
                    value = ''.join(inline.itertext()) if inline is not None else None
                f = c.find('m:f', NS)
                if value is None and f is None: continue
                cells.append({'cell': c.attrib['r'], 'value': value, **({'formula': f.text, 'formula_attrs': f.attrib} if f is not None else {})})
            sheet = {'name': s.attrib['name'], 'dimension': (root.find('m:dimension', NS).attrib if root.find('m:dimension', NS) is not None else {}), 'cells': cells, 'merges': [n.attrib['ref'] for n in root.findall('m:mergeCells/m:mergeCell', NS)], 'validations': [ET.tostring(n, encoding='unicode') for n in root.findall('m:dataValidations/m:dataValidation', NS)]}
            book['sheets'].append(sheet)
        report.append(book)
(ROOT / 'docs/workbook-analysis.json').write_text(json.dumps(report, indent=2, ensure_ascii=False))
for b in report:
    print('\nFILE:', b['file'])
    for s in b['sheets']:
        print('\nSHEET:', s['name'], s['dimension'], 'nonempty:', len(s['cells']), 'formulas:', sum('formula' in c for c in s['cells']))
        rows = collections.defaultdict(list)
        for c in s['cells']: rows[''.join(filter(str.isdigit, c['cell']))].append(c)
        limit = 22 if len(b['sheets']) > 5 else 50
        for row, cells in list(rows.items())[:limit]:
            print(' | '.join(c['cell'] + ': ' + ('=' + str(c['formula']) if 'formula' in c else str(c['value'])) for c in cells)[:1600])
        if s['validations']: print('VALIDATION:', s['validations'])
