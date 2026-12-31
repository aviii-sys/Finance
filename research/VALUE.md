# Global value study

This AI-assisted working paper examines lagged book-to-market and subsequent portfolio returns. It is distinct from the app's issuer-specific DCF scenarios. See public/value-study.pdf for assumptions, interpretation and the security-level extension design.

## Reproduce

From the extracted root using Python 3.12 in a clean virtual environment, run the following commands.

```
python -m pip install -r research/requirements.txt
python -m unittest discover -s research -p test_value.py
python research/value.py
python research/value_paper.py
```

The tests run offline against included results. The third command fetches 22 monthly archives from the [French library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html) and verifies research/value-sources.json before reading them. Replaced files require restoring the matching October 2026 originals to research/data/value. To inspect a source URL append the manifest filename to https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/. Do not silently refresh the manifest. The paper's interpretation is written for this frozen sample.

## Ledger dictionary

Each row is a calendar month in one universe. The panels overlap. Missing columns indicate an inapplicable sort. Rates are decimal USD returns. B1 to B5 go from lowest to highest book-to-market, equal weighting the size groups after weighting stocks by market capitalization within each cell. Emerging uses B1 through B3 and only two sizes. Size columns report the value spread within a size bracket, ascending by size. Spread is the average of those columns. Equal_weight changes weighting inside cells. Prediction columns estimate centered bucket returns from all strictly prior months beginning January 1995. Lagged_forecast_spread is the extreme prediction difference. Profitability columns compare value and growth quartiles within profitability groups ranked weak to strong for the developed panel only. Regional regressors are ordered market excess, size, profitability, investment, momentum and value. The spread cancels the cash leg.

The JSON stores estimates in annual percentage points except horizon results (cumulative points), forecast skill (percent) and loss advantage (monthly squared basis points). The noSmall or largeAlpha specifications drop only the first size bracket. P-values are two-sided asymptotic. The two separate Holm families adjust raw premiums and exploratory size gaps across seven universes. Other diagnostics are exploratory. See the PDF for the exact weights, breakpoints, vintage and limitations.
