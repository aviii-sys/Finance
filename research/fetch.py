"""Restore the study inputs without silently changing the research vintage."""
import hashlib
import json
import urllib.request
from study import ROOT, FILES

manifest=json.loads((ROOT.parent/'app'/'study.json').read_text())['sources']
(ROOT/'data').mkdir(exist_ok=True)
for name, source in zip(FILES,manifest,strict=True):
    path=ROOT/'data'/(name+'.zip')
    data=path.read_bytes() if path.exists() else urllib.request.urlopen(source['url'],timeout=30).read()
    if hashlib.sha256(data).hexdigest()!=source['sha256']:
        raise ValueError('Vintage changed. Supply archived October 2026 file for '+name)
    if not path.exists():
        path.write_bytes(data)
    print(name,'verified')
