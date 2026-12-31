"""Offline exploratory ranking, using reported margins only."""
import json
from pathlib import Path
import numpy as np
from sklearn.ensemble import IsolationForest

root = Path(__file__).resolve().parents[1]/'app'
rows = []
for company in json.loads((root/'companies.json').read_text()):
    for r in company['history']:
        revenue, operating, net = r['values'][:3]
        rows.append(dict(ticker=company['symbol'],year=r['year'],source=r['source'],
                         operating=100*operating/revenue, gap=100*(net-operating)/revenue))
features = np.array([[r['operating'],r['gap']] for r in rows])
scores = -IsolationForest(n_estimators=500,random_state=42).fit(features).score_samples(features)
median = np.median(features[:,1])
mad = np.median(abs(features[:,1]-median))
for r, score in zip(rows,scores):
    r.update(score=float(score), robust=float(.67449*(r['gap']-median)/mad) if mad else None)
rows.sort(key=lambda r:-r['score'])
(root/'screen.json').write_text(json.dumps(rows,indent=2,allow_nan=False)+'\n')
print(rows[0])
