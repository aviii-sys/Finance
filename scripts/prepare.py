"""Transcribed from Consolidated Statements of Operations in the linked 10-Ks, USD millions."""
import json
from pathlib import Path
from decimal import Decimal as D

def company(name,symbol,paths,rows):
    history=[]
    links=['https://www.sec.gov/Archives/edgar/data/'+p for p in paths]
    for i,(rev,op,ni) in enumerate(rows):
        raw=[rev,op,ni]
        values=raw+[round(float(D(v)*100/rev),2) for v in raw[1:]]
        growth=[round(float((D(v)/p-1)*100),2) if p>0 else None for v,p in zip(raw,rows[i-1])] if i else [None]*3
        history.append(dict(year=i+2021,values=values,growth=growth,source=links[int(i>=2)]))
    return dict(name=name,symbol=symbol,history=history)

data=[
company('Airbnb','ABNB',['1559720/000155972024000006/abnb-20231231.htm','1559720/000155972026000004/abnb-20251231.htm'],
[(5992,429,-352),(8399,1802,1893),(9917,1518,4792),(11102,2553,2648),(12241,2544,2511)]),
company('Booking Holdings','BKNG',['1075531/000107553124000014/bkng-20231231.htm','1075531/000107553126000009/bkng-20251231.htm'],
[(10958,2496,1165),(17090,5102,3058),(21365,5835,4289),(23739,7555,5882),(26917,8825,5404)])]
Path('app/companies.json').write_text(json.dumps(data,indent=2)+'\n')
