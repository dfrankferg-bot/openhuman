#!/usr/bin/env python3
"""Build the Dhammapada bundle from SuttaCentral bilara-data (CC0).

Input : data/dhp/*.json (root Pali + translations + Sujato's notes), data/pub.json
Output: web/data/dhamma.json

Every text carries provenance (source, translator, license) so the app can show it.
No interpretation is generated here: notes are the translator's own published notes.
"""
import glob, json, re, sys, collections, pathlib
DATA = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('../data')
OUT  = pathlib.Path(__file__).resolve().parents[1] / 'web/data/dhamma.json'

pub = json.load(open(DATA/'pub.json'))
def lic(key): 
    p = pub[key]; return {'type': p['license']['license_abbreviation'], 'url': p['license']['license_url']}

VERSIONS = {
  # id        file prefix            lang  label                              translator            publication
  'pli':  ('root_pli_',           'pli','Pāli (Mahāsaṅgīti ed.)',             'Mahāsaṅgīti Tipiṭaka', None),
  'en':   ('en_sujato_',          'en', 'English — Bhikkhu Sujato',            'Bhikkhu Sujato',     'scpub7'),
  'en2':  ('en_suddhaso_',        'en', 'English — Bhikkhu Suddhāso',          'Bhikkhu Suddhāso',   'scpub53'),
  'de':   ('de_sabbamitta_',      'de', 'Deutsch — Sabbamitta',                'Sabbamitta',         'scpub29'),
  'vi':   ('vi_phantuananh_',     'vi', 'Tiếng Việt — Phan Tuấn Anh',          'Phan Tuấn Anh',      'scpub43'),
}
def load(prefix):
    out = {}
    for f in sorted(glob.glob(str(DATA/'dhp'/(prefix+'*.json')))): out.update(json.load(open(f)))
    return out
texts = {k: load(v[0]) for k, v in VERSIONS.items()}
notes = load('comment_en_sujato_')

VAGGA_EN = {}  # chapter titles from Sujato's headings
verses = collections.OrderedDict()
for key, val in texts['pli'].items():
    m = re.match(r'dhp(\d+):(\d+)(?:\.(\d+))?$', key)
    if not m: continue
    n, seg, sub = int(m.group(1)), int(m.group(2)), m.group(3)
    v = verses.setdefault(n, {'n': n, 'ref': f'Dhp {n}', 'uid': f'dhp{n}', 'lines': {k: [] for k in VERSIONS}, 'notes': []})
    if seg == 0:
        if sub == '3': v['vagga_pli'] = val.strip(); VAGGA_EN[n] = texts['en'].get(key, '').strip()
        continue
    for k in VERSIONS: v['lines'][k].append(texts[k].get(key, '').strip())
    if key in notes: v['notes'].append(notes[key])

# propagate chapter title to every verse of the vagga
cur_pli = cur_en = None
for n, v in verses.items():
    if 'vagga_pli' in v: cur_pli, cur_en = v['vagga_pli'], re.sub(r'^\d+\.\s*', '', VAGGA_EN.get(n, ''))
    v['chapter'] = {'pli': cur_pli, 'en': cur_en}

bundle = {
  'tradition': 'buddhism', 'work': 'Dhammapada', 'work_native': 'Dhammapada',
  'unit': 'verse', 'count': len(verses),
  'source': {'name': 'SuttaCentral bilara-data', 'url': 'https://github.com/suttacentral/bilara-data', 'branch': 'published'},
  'versions': {k: {'lang': v[1], 'label': v[2], 'translator': v[3],
                   'license': lic(v[4]) if v[4] else {'type': 'Public domain', 'url': 'https://suttacentral.net/licensing'},
                   'publication': v[4]} for k, v in VERSIONS.items()},
  'notes_source': {'label': "Translator's notes — Bhikkhu Sujato", 'license': lic('scpub7')},
  'verses': list(verses.values()),
}
OUT.parent.mkdir(parents=True, exist_ok=True)
json.dump(bundle, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'wrote {OUT} verses={len(verses)} notes={sum(1 for v in verses.values() if v["notes"])} size={OUT.stat().st_size//1024}KB')
