# Scripture feed apps — pipeline and prototype

Three vertical-scroll scripture apps (Torah, Dhammapada, Bhagavad Gītā) modelled on the
"Scroll the Bible" format, built only from openly licensed sources, with attributed
commentary and no generated interpretation.

## Layout

```
pipeline/
  build_torah.py    Sefaria-Export → web/data/torah.json   (Bereshit: Hebrew + 10 translations + Rashi he/en/de + Onkelos)
  build_dhamma.py   SuttaCentral bilara-data → web/data/dhamma.json (423 verses: Pāli + en×2, de, vi + Sujato notes, all CC0)
  build_gita.py     gita/gita → web/data/gita.json         (700 ślokas: Sanskrit + IAST + Śaṅkara/Rāmānuja + flagged modern translations)
web/
  index.html        The prototype app (vanilla JS, snap feed, hash routes #torah #dhamma #gita)
  plan.html         The product/engineering plan
  data/*.json       Built bundles (fetched lazily by the app)
```

## Rebuild the bundles

The builders read a `data/` folder with the raw downloads (see the fetch commands in the session log):

```
python3 -I pipeline/build_dhamma.py /path/to/data
python3 -I pipeline/build_torah.py  /path/to/data
python3 -I pipeline/build_gita.py   /path/to/data
```

## Bundle schema (shared by all three)

```
{ tradition, work, work_native, unit, count,
  source: { name, url, license },
  versions: { key: { lang, label, translator, rtl?, license: {type, url}, clearance: clear|review|noncommercial|required } },
  verses: [ { n, ref, chapter, verse, lines: { key: [..] }, commentary: [ {who, lang, clearance, text} ], notes: [..] } ] }
```

`clearance` drives what the app may show per release channel. Nothing with `required`
or `noncommercial` ships in a paid build.

## Licensing summary

- Torah: Hebrew (PD), JPS 1917 (PD), Metsudah (CC-BY), fr/de/it/pl (PD), Yiddish (CC0), Onkelos (CC-BY-SA), Rashi he/en/de (PD). ru/es/ro are CC-BY-NC → flagged.
- Dhammapada: everything CC0 (SuttaCentral requires CC0 for all its translations).
- Gītā: Sanskrit + classical Sanskrit commentary PD. Modern English/Hindi translations are copyrighted by their publishers despite the repo's Unlicense → flagged `required`.
