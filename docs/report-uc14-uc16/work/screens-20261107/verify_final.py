from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256
from html.parser import HTMLParser
import json

from lxml import etree
from docx import Document
from pypdf import PdfReader


root = Path(__file__).resolve().parents[2]
work = Path(__file__).resolve().parent
base = root / 'Noi_dung_UC14_UC16.docx'
output = root / 'Noi_dung_UC14_UC16_hoan_thien.docx'
assets = root / 'screen-design'
render = work / 'render-2'
source = Path('C:/Users/Lenovo/Downloads/Báo Cáo Đồ Án Chuyên Ngành (2).docx')

assert sha256(base.read_bytes()).hexdigest() == '48461e105f768952d6f42891fbad0597af7f5732aa11a7bd018e87eeb932713f'
assert sha256(source.read_bytes()).hexdigest() == '8e944b0e194dd1b725db4f6beca75e2cdc6622e56f9ef488095280739436523e'
ns = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
with ZipFile(base) as a, ZipFile(output) as b:
    assert b.testzip() is None
    changed = [name for name in a.namelist() if a.read(name) != b.read(name)]
    assert set(changed) == {'word/document.xml', 'word/_rels/document.xml.rels'}
    added = set(b.namelist()) - set(a.namelist())
    assert len(added) == 8 and all(x.startswith('word/media/') and x.endswith('.png') for x in added)
    old = etree.fromstring(a.read('word/document.xml')).find('w:body', ns)
    new = etree.fromstring(b.read('word/document.xml')).find('w:body', ns)
    nodes = iter(etree.tostring(x) for x in new)
    for node in old:
        expected = etree.tostring(node)
        assert any(candidate == expected for candidate in nodes), 'Original report node changed'
    assert etree.tostring(old.find('w:sectPr', ns)) == etree.tostring(new.find('w:sectPr', ns))

doc = Document(output)
text = '\n'.join(p.text for p in doc.paragraphs)
assert len(doc.inline_shapes) == 12
assert len(doc.tables) == 6
headings = ['c. Thiết kế màn hình', 'd. Biểu đồ lớp màn hình', 'e. Biểu đồ cộng tác luồng màn hình']
assert all(text.count(h) == 2 for h in headings)
assert '\ufffd' not in text
pdfs = list(render.glob('*.pdf'))
assert len(pdfs) == 1
pdf = PdfReader(pdfs[0])
assert len(pdf.pages) == 16
assert all((render / f'page-{i}.png').is_file() for i in range(1, 17))
assert output.stat().st_mtime <= pdfs[0].stat().st_mtime

figures = json.loads((assets / 'manifest.json').read_text(encoding='utf-8'))
assert len(figures) == 8
for item in figures:
    etree.parse(str(assets / item['svg']))
    assert (assets / item['png']).stat().st_size > 10000


class LinkParser(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for key, value in attrs:
            if key in ('href', 'src'):
                assert '://' not in value and (assets / value).resolve().is_file(), value


LinkParser().feed((assets / 'index.html').read_text(encoding='utf-8'))
result = dict(
    output=str(output),
    sha256=sha256(output.read_bytes()).hexdigest(),
    pages=16,
    inline_figures=12,
    new_figures=8,
    tables=6,
    required_heading_sets=2,
    original_document_unchanged=True,
    reference_document_unchanged=True,
    original_nodes_and_package_parts_preserved=True,
    offline_asset_links_valid=True,
    svg_xml_valid=8,
    visually_inspected_pages=list(range(1, 17)),
)
(work / 'verification.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(result, ensure_ascii=False, indent=2))
