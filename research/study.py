"""Walk-forward global equity factor allocation study. Run with Python 3.12."""
import hashlib
import json
import re
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm

ROOT = Path(__file__).resolve().parent
FACTORS = ['Mkt-RF', 'SMB', 'HML', 'RMW', 'CMA', 'WML']
FILES = {'factors': 'Developed_5_Factors_CSV.zip', 'momentum': 'Developed_MOM_Factor_CSV.zip'}
BASE = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/'


def inputs():
    sources = []
    frames = []
    for name, filename in FILES.items():
        path = ROOT / 'data' / (name + '.zip')
        with zipfile.ZipFile(path) as z:
            lines = z.read(z.namelist()[0]).decode('latin1').splitlines()
        sources.append(dict(url=BASE + filename, vintage=lines[0],
                            sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
        header = next(line.strip(', ').split(',') for line in lines if line.startswith(','))
        rows = [line.split(',') for line in lines if re.match(r'^\s*\d{6}\s*,', line)]
        frame = pd.DataFrame([r[1:] for r in rows], columns=header, dtype=float,
                             index=pd.PeriodIndex([r[0].strip() for r in rows], freq='M'))
        if not frame.index.is_unique:
            raise ValueError('Duplicate dates')
        frames.append(frame / 100)
    index = pd.period_range('1995-01', '2025-12', freq='M')
    data = pd.concat(frames, axis=1).reindex(index)[FACTORS + ['RF']]
    if not np.isfinite(data.values).all() or (data <= -.9999).any().any():
        raise ValueError('Missing factor months or sentinel values')
    return data, sources


def allocate(sample, shrink, method):
    raw = np.cov(sample, rowvar=False) * 12
    cov = (1 - shrink) * raw + shrink * np.diag(np.diag(raw))
    if np.linalg.eigvalsh(cov)[0] <= 0:
        raise ValueError('Non-positive covariance')
    x = np.ones(len(cov))
    if method == 'erc':
        # Coordinate minimization of 0.5 x'Cx - sum(log x_i).
        x /= np.sqrt(np.diag(cov))
        for _ in range(500):
            for i, a in enumerate(np.diag(cov)):
                b = cov[i] @ x - a * x[i]
                x[i] = (np.sqrt(b*b + 4*a) - b) / (2*a)
            if np.max(np.abs(x * (cov @ x) - 1)) < 1e-9:
                break
        else:
            raise ArithmeticError('Risk budget failed to converge')
    elif method != 'equal':
        raise ValueError(method)
    w = x / x.sum()
    w *= min(2, .10 / np.sqrt(w @ cov @ w))
    return w, w * (cov @ w) / (w @ cov @ w)


def simulate(data, method, window=60, shrink=.25, delay=2):
    f = data[FACTORS].values
    if delay < 1 or window < 12 or not 0 <= shrink <= 1:
        raise ValueError('Invalid estimation settings')
    records = []
    previous = np.zeros(len(FACTORS))
    for i, date in enumerate(data.index):
        if date.year < 2006:
            continue
        end = i - delay + 1
        if end < window:
            raise ValueError('Insufficient history')
        w, rc = allocate(f[end-window:end], shrink, method)
        records.append([str(date), str(data.index[end-1]), w @ f[i], abs(w-previous).sum(),
                        np.max(rc), *w, *rc])
        previous = w
    return pd.DataFrame(records, columns=['month','last_input','gross_excess','traded','max_risk_share',
                        *FACTORS, *['risk_'+k for k in FACTORS]]).set_index('month')


def returns(data, book, bps=10):
    excess = book.gross_excess.values - book.traded.values * bps / 10000
    total = excess + data.RF.loc['2006-01':].values
    if np.any(total <= -1):
        raise ValueError('Portfolio exhausted')
    wealth = np.cumprod(1 + total)
    dd = wealth / np.maximum.accumulate(np.r_[1, wealth])[1:] - 1
    return pd.DataFrame(dict(excess=excess, total=total, wealth=wealth, drawdown=dd), index=book.index)


def sharpe(x):
    return np.sqrt(12) * x.mean(axis=-1) / x.std(axis=-1, ddof=1)


def metrics(r, book):
    return dict(cagr=100*(r.wealth.iloc[-1]**(12/len(r))-1), vol=r.excess.std()*np.sqrt(12)*100,
                sharpe=sharpe(r.excess.values), drawdown=100*r.drawdown.min(),
                es=100*r.total.nsmallest(int(np.ceil(.05*len(r)))).mean(),
                traded=12*book.traded.mean(), concentration=100*book.max_risk_share.mean())


def bootstrap(x, y, block=12, trials=10000):
    rng = np.random.default_rng(42)
    n = len(x)
    start = rng.integers(0, n, (trials, int(np.ceil(n/block)), 1))
    idx = ((start + np.arange(block)) % n).reshape(trials, -1)[:, :n]
    return sharpe(x[idx]) - sharpe(y[idx])


def attribution(data, spread):
    X = sm.add_constant(data.loc['2006-01':, FACTORS].values)
    model = sm.OLS(spread, X).fit(cov_type='HAC', cov_kwds={'maxlags':6})
    return dict(alpha=1200*model.params[0], t=model.tvalues[0], p=model.pvalues[0],
                betas=dict(zip(FACTORS, model.params[1:])), r2=model.rsquared)


def study():
    data, sources = inputs()
    scenarios, books = [], {}
    for window, shrink, delay in [(60,.25,2),(36,.25,2),(120,.25,2),(60,0,2),(60,.5,2),(60,.25,3)]:
        pair = [simulate(data, method, window, shrink, delay) for method in ('erc','equal')]
        for cost in ([10,0,25,50] if not scenarios else [10]):
            a,b = [returns(data, book, cost) for book in pair]
            x,y = a.excess.values, b.excess.values
            scenarios.append(dict(window=window, shrink=100*shrink, delay=delay, cost=cost,
                                  erc=sharpe(x), equal=sharpe(y), gap=sharpe(x)-sharpe(y)))
            if len(scenarios)==1:
                for label,book,r in zip(['erc','equal'], pair, [a,b]):
                    books[label]=book.join(r)
    a,b = books.values()
    x,y = a.excess.values, b.excess.values
    ledger = a.add_prefix('erc_').join(b.add_prefix('equal_'))
    summary = dict(sources=sources, erc=metrics(a,a), equal=metrics(b,b), scenarios=scenarios,
                   regression=attribution(data,x-y),
                   intervals=[dict(block=k, bounds=np.quantile(bootstrap(x,y,k),[.025,.975]).tolist())
                              for k in (12,6,24)],
                   periods=[dict(start=a.index[i], end=a.index[i+59], erc=sharpe(x[i:i+60]),
                                 equal=sharpe(y[i:i+60])) for i in range(0,len(x),60)],
                   series=[[d,*vals] for d,vals in zip(a.index,ledger[['erc_wealth','equal_wealth',
                           'erc_drawdown','equal_drawdown']].values.tolist())])
    return summary, ledger


if __name__ == '__main__':
    report, ledger = study()
    out = ROOT.parent / 'public'
    ledger.to_csv(out/'factor-ledger.csv',float_format='%.10f')
    (ROOT.parent/'app'/'study.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    print(report['erc'],report['equal'],report['intervals'],report['regression'])
