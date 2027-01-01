#!/usr/bin/env python3
"""Build the Bhagavad Gītā bundle from the gita/gita dataset (repo: Unlicense).

IMPORTANT licensing note baked into the bundle: the repository licence cannot waive the
copyright of third-party translators. Sanskrit root text and the classical Sanskrit
commentaries (Śaṅkara, Rāmānuja, Madhva, Śrīdhara, Abhinavagupta…) are public domain.
Modern translations (Sivananda, Gambirananda, Adidevananda, Purohit Swami, Ramsukhdas,
Tejomayananda) and the word-by-word glosses are marked `clearance: 'required'` and the
app must hide them behind a licence flag until rights are confirmed.
"""
import json, sys, pathlib, re
DATA = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('../data')
OUT  = pathlib.Path(__file__).resolve().parents[1] / 'web/data/gita.json'
G = DATA/'gita'
verses = json.load(open(G/'verse.json')); trans = json.load(open(G/'translation.json'))
comm = json.load(open(G/'commentary.json')); chapters = json.load(open(G/'chapters.json'))

PD = {'type': 'Public domain', 'url': None}
VERSIONS = {
 'sa':   {'lang':'sa','label':'संस्कृत (mūla)','translator':None,'license':PD,'clearance':'clear'},
 'iast': {'lang':'sa-Latn','label':'IAST transliteration','translator':'gita/gita dataset','license':{'type':'Unlicense (dataset)','url':'https://github.com/gita/gita'},'clearance':'review'},
 'en_sivananda':  {'lang':'en','label':'English — Swami Sivananda','translator':'Swami Sivananda (Divine Life Society)','license':{'type':'© Divine Life Society','url':None},'clearance':'required'},
 'en_purohit':    {'lang':'en','label':'English — Shri Purohit Swami (1935)','translator':'Shri Purohit Swami','license':{'type':'PD in India; US until 2031','url':None},'clearance':'review'},
 'hi_ramsukhdas': {'lang':'hi','label':'हिन्दी — स्वामी रामसुखदास','translator':'Swami Ramsukhdas (Gita Press)','license':{'type':'© Gita Press','url':None},'clearance':'required'},
 'hi_tejomayananda':{'lang':'hi','label':'हिन्दी — स्वामी तेजोमयानन्द','translator':'Swami Tejomayananda (Chinmaya Mission)','license':{'type':'© Chinmaya Mission','url':None},'clearance':'required'},
}
TMAP = {'Swami Sivananda':'en_sivananda','Shri Purohit Swami':'en_purohit','Swami Ramsukhdas':'hi_ramsukhdas','Swami Tejomayananda':'hi_tejomayananda'}
COMM = {  # classical, public-domain Sanskrit commentaries + one modern English (clearance required)
 'Sri Shankaracharya': ('sa','Śaṅkarācārya (Advaita)', 'clear'),
 'Sri Ramanujacharya': ('sa','Rāmānujācārya (Viśiṣṭādvaita)', 'clear'),
 'Swami Sivananda':    ('en','Swami Sivananda', 'required'),
}
def clean_comm(t, lang):
    """Sivananda's English import lost its gloss separators (they arrive as '?') and glues the
    'Commentary' heading onto the last gloss. Restore readable paragraphs; leave Sanskrit alone."""
    t = re.sub(r'^\s*(।।\s*\d+\.\d+\s*।।|\d+\.\d+)\s*', '', t.strip())
    if lang != 'en': return t
    if 'No Commentary' in t:
        t = t.replace('No Commentary', ''); body = ''
        gloss = t
    else:
        gloss, _, body = t.partition('Commentary')
    gloss = re.sub(r'\?\s*', ', ', gloss).rstrip(' .,')
    body = body.strip()
    if not body: return 'Word by word: ' + gloss + '.'
    body = re.sub(r'\.(?=[A-Z])', '. ', body)
    return 'Word by word: ' + gloss + '.\n\n' + body
def trunc(t, n=900):
    if len(t) <= n: return t
    cut = t[:n].rsplit(' ', 1)[0]
    return cut + ' …'
by_verse = {}
for t in trans:
    k = TMAP.get(t['authorName']);  
    if k: by_verse.setdefault(t['verse_id'], {}).setdefault('tr', {})[k] = t['description'].strip()
for c in comm:
    if c['authorName'] in COMM and 'did not comment on this' not in c['description']:
        lang, label, clr = COMM[c['authorName']]
        by_verse.setdefault(c['verse_id'], {}).setdefault('cm', []).append({'who': label, 'lang': lang, 'clearance': clr, 'text': trunc(clean_comm(c['description'], lang))})
chap = {c['chapter_number']: c for c in chapters}
out = []
for v in sorted(verses, key=lambda x: x['verse_order']):
    ch, vn = v['chapter_number'], v['verse_number']
    text = re.sub(r'\s*।।\d+\.\d+।।\s*$', '', v['text'].strip())
    rec = {'n': v['verse_order'], 'ref': f'BG {ch}.{vn}', 'chapter': ch, 'verse': vn,
           'chapter_name': {'sa': chap[ch]['name'], 'iast': chap[ch]['name_transliterated'], 'en': chap[ch]['name_translation']},
           'lines': {'sa': [l.strip() for l in text.split('\n') if l.strip()],
                     'iast': [l.strip() for l in v['transliteration'].strip().split('\n') if l.strip()]},
           'word_meanings': v['word_meanings'].strip(), 'notes': []}
    bv = by_verse.get(v['id'], {})
    for k, txt in bv.get('tr', {}).items(): rec['lines'][k] = [l.strip() for l in txt.split('\n') if l.strip()]
    rec['commentary'] = bv.get('cm', [])
    out.append(rec)
bundle = {'tradition':'hinduism','work':'Bhagavad Gītā','work_native':'श्रीमद्भगवद्गीता','unit':'śloka','count':len(out),
  'source':{'name':'gita/gita (The Gita Initiative)','url':'https://github.com/gita/gita','license':'Unlicense (repository only; see clearance per version)'},
  'versions':VERSIONS, 'chapters':[{'n':c['chapter_number'],'sa':c['name'],'iast':c['name_transliterated'],'en':c['name_translation'],'verses':c['verses_count']} for c in chapters],
  'verses':out}
OUT.parent.mkdir(parents=True, exist_ok=True)
json.dump(bundle, open(OUT,'w'), ensure_ascii=False, separators=(',',':'))
print(f'wrote {OUT} verses={len(out)} size={OUT.stat().st_size//1024}KB')
