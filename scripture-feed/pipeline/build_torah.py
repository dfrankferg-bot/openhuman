#!/usr/bin/env python3
"""Build the Torah bundle (Genesis / Bereshit as the first book) from Sefaria-Export.

Every version is kept with the licence Sefaria records for it. Versions that are
Public Domain / CC0 / CC-BY ship as `clearance: 'clear'`; CC-BY-NC(-ND) versions are
kept but marked `clearance: 'noncommercial'` so a paid app must hide them.
Commentary = Rashi (Hebrew PD; English Rosenbaum–Silbermann 1929–34 PD; German Bamberger 1922 PD).
"""
import json, re, sys, pathlib, html
DATA = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path('../data')
OUT  = pathlib.Path(__file__).resolve().parents[1] / 'web/data/torah.json'
V = DATA/'torah/versions'
def ld(name): return json.load(open(V/name))
TAG = re.compile(r'<[^>]+>'); FOOT = re.compile(r'<i class="footnote">.*?</i>|<sup class="footnote-marker">.*?</sup>', re.S)
def clean(s):
    s = FOOT.sub('', s); s = TAG.sub('', s); s = html.unescape(s)
    return re.sub(r'\s+', ' ', s).strip()
def clearance(lic):
    if lic in ('Public Domain','CC0','CC-BY','CC-BY-SA'): return 'clear'
    if lic and 'NC' in lic: return 'noncommercial'
    return 'review'
VERSIONS = [
 # key, file, lang, label, rtl
 ('he',  "Genesis_Tanach_with_Ta_amei_Hamikra.json", 'he', 'עברית — נוסח המסורה (עם טעמים)', True),
 ('en',  "Genesis_The_Holy_Scriptures_A_New_Translation_JPS_1917.json", 'en', 'English — JPS 1917', False),
 ('en2', "Genesis_Metsudah_Chumash_Metsudah_Publications_2009.json", 'en', 'English — Metsudah Chumash (2009)', False),
 ('fr',  "Genesis_Bible_du_Rabbinat_1899_fr_.json", 'fr', 'Français — Bible du Rabbinat (1899)', False),
 ('de',  "Genesis_Die_f_nf_B_cher_Moses_trans_Dr_J_Wohlgemuth_R_delheim_1899_de_.json", 'de', 'Deutsch — Wohlgemuth (1899)', False),
 ('it',  "Genesis_Il_Pentateuco_Traduzione_italiana_di_Samuel_David_Luzzatto_1872_it_.json", 'it', 'Italiano — Luzzatto (1872)', False),
 ('pl',  "Genesis_Bible_in_Polish_trans_Izaak_Cylkow_1841_1908_pl_.json", 'pl', 'Polski — Cylkow', False),
 ('yi',  "Genesis_Yehoyesh_s_Yiddish_Tanakh_Translation_yi_.json", 'yi', 'ייִדיש — יהואש', True),
 ('ru',  "Genesis_Russian_Torah_translation_by_Dmitri_Slivniak_Ph_D_edited_by_Dr_Itzhak_Streshinsky_Da_Project_2011_ru_.json", 'ru', 'Русский — Сливняк (2011)', False),
 ('es',  "Genesis_Tanaj_Espa_ol_trans_Rav_Yehuda_Ribco_2026_es_.json", 'es', 'Español — Ribco (2026)', False),
 ('ro',  "Genesis_Tora_n_rom_n_tradus_de_rabin_lomo_Sorin_Rosen_2023_ro_.json", 'ro', 'Română — Rosen (2023)', False),
]
files = {k: ld(f) for k, f, *_ in VERSIONS}
rashi = {'he': ld("Rashi_on_Genesis_On_Your_Way.json"),
         'en': ld("Rashi_on_Genesis_Pentateuch_with_Rashi_s_commentary_by_M_Rosenbaum_and_A_M_Silbermann_1929_1934.json"),
         'de': ld("Rashi_on_Genesis_Raschis_Pentateuchkommentar_trans_Rabb_Dr_Selig_Bamberger_Hamburg_1922_Edited_by_Igor_Itkin_de_.json")}
onk = ld("Onkelos_Genesis_Targum_Onkelos_vocalized_according_to_the_Yemenite_Taj_.json")
PARASHOT = [  # Genesis parashah starts (chapter, verse) → name
 ((1,1),'Bereshit','בְּרֵאשִׁית'),((6,9),'Noach','נֹחַ'),((12,1),'Lech Lecha','לֶךְ-לְךָ'),((18,1),'Vayera','וַיֵּרָא'),
 ((23,1),'Chayei Sarah','חַיֵּי שָׂרָה'),((25,19),'Toldot','תּוֹלְדֹת'),((28,10),'Vayetze','וַיֵּצֵא'),((32,4),'Vayishlach','וַיִּשְׁלַח'),
 ((37,1),'Vayeshev','וַיֵּשֶׁב'),((41,1),'Miketz','מִקֵּץ'),((44,18),'Vayigash','וַיִּגַּשׁ'),((47,28),'Vayechi','וַיְחִי')]
def parashah(c, v):
    cur = PARASHOT[0]
    for p in PARASHOT:
        if (c, v) >= p[0]: cur = p
    return cur[1], cur[2]
he = files['he']['text']
out = []; n = 0
for ci, chapter in enumerate(he):
    for vi, _ in enumerate(chapter):
        n += 1; c, v = ci+1, vi+1
        lines = {}
        for k, *_ in VERSIONS:
            t = files[k]['text']
            try: s = t[ci][vi]
            except IndexError: s = ''
            if isinstance(s, list): s = ' '.join(s)
            lines[k] = [clean(s)] if s else []
        try: lines['arc'] = [clean(onk['text'][ci][vi])]
        except IndexError: lines['arc'] = []
        cm = []
        for lang, who in (('he','רש״י'),('en','Rashi (tr. Rosenbaum & Silbermann, 1929–34)'),('de','Raschi (übers. Bamberger, 1922)')):
            try: items = rashi[lang]['text'][ci][vi]
            except IndexError: items = []
            for it in (items if isinstance(items, list) else [items]):
                s = clean(it)
                if s: cm.append({'who': who, 'lang': lang, 'clearance': 'clear', 'text': s})
        pn, ph = parashah(c, v)
        out.append({'n': n, 'ref': f'Genesis {c}:{v}', 'ref_he': f'בראשית {c}:{v}', 'chapter': c, 'verse': v,
                    'parashah': {'en': pn, 'he': ph}, 'lines': lines, 'commentary': cm, 'notes': []})
versions = {}
for k, f, lang, label, rtl in VERSIONS:
    lic = files[k].get('license'); src = files[k].get('versions', [[None, None]])[0]
    versions[k] = {'lang': lang, 'label': label, 'rtl': rtl, 'translator': files[k].get('versionTitle'),
                   'license': {'type': lic, 'url': src[1] if src else None}, 'clearance': clearance(lic)}
versions['arc'] = {'lang': 'arc', 'label': 'ארמית — תרגום אונקלוס', 'rtl': True, 'translator': onk.get('versionTitle'),
                   'license': {'type': onk.get('license'), 'url': None}, 'clearance': clearance(onk.get('license'))}
bundle = {'tradition': 'judaism', 'work': 'Torah — Bereshit (Genesis)', 'work_native': 'תּוֹרָה — בְּרֵאשִׁית', 'unit': 'pasuk', 'count': len(out),
  'source': {'name': 'Sefaria-Export', 'url': 'https://github.com/Sefaria/Sefaria-Export', 'license': 'per text (field license)'},
  'versions': versions,
  'commentary_sources': [{'who': 'Rashi', 'he': 'Public Domain (On Your Way ed.)', 'en': 'Public Domain (Rosenbaum & Silbermann 1929–34)', 'de': 'Public Domain (Bamberger 1922)'}],
  'verses': out}
OUT.parent.mkdir(parents=True, exist_ok=True)
json.dump(bundle, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
miss = {k: sum(1 for v in out if not v['lines'][k]) for k in list(versions)}
print(f'wrote {OUT} verses={len(out)} size={OUT.stat().st_size//1024}KB missing per version={miss}')
