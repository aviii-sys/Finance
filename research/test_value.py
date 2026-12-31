"""Offline checks using only the published ledger, independent of revised source files."""

import unittest
import json
import numpy as np
import pandas as pd
from value import ROOT, OUT, DATES, NAMES, forecast, horizons


class StudyTests(unittest.TestCase):
    def setUp(self):
        self.ledger = pd.read_csv(OUT / "value-ledger.csv")
        self.results = json.loads((ROOT.parent / "app/value.json").read_text())

    def test_ledger(self):
        self.assertEqual(len(self.ledger), 1344)
        for region, result in zip(NAMES, self.results["regions"], strict=True):
            frame = self.ledger.query("region == @region")
            self.assertEqual(list(frame.month), list(DATES[-192:].astype(str)))
            n = 3 if region == "Emerging" else 5
            np.testing.assert_allclose(
                frame.spread, frame[f"B{n}"] - frame.B1, atol=2e-10
            )
            self.assertAlmostEqual(frame.spread.mean() * 1200, result["raw"]["mean"], 6)
            self.assertAlmostEqual(
                (frame.size_1 - frame["size_2" if n == 3 else "size_5"]).mean() * 1200,
                result["sizeGap"]["mean"],
                6,
            )
            x = frame[[f"B{i + 1}" for i in range(n)]].values
            x = x - x.mean(axis=1, keepdims=True)
            preds = frame[[f"prediction_{i + 1}" for i in range(n)]].values
            self.assertAlmostEqual(
                100 * (1 - ((x - preds) ** 2).sum() / (x * x).sum()),
                result["forecast"]["skill"],
                5,
            )
            X = np.column_stack(
                [np.ones(192), frame[["Mkt-RF", "SMB", "RMW", "CMA", "WML", "HML"]]]
            )
            self.assertAlmostEqual(
                1200 * np.linalg.lstsq(X, frame.spread, rcond=None)[0][0],
                result["full"]["mean"],
                5,
            )

    def test_timing(self):
        panel = pd.DataFrame(
            np.random.default_rng(9).normal(size=(372, 5)), index=DATES
        )
        old = forecast(panel)[0]
        panel.loc["2020-01":, 0] += 1
        new = forecast(panel)[0]
        pd.testing.assert_frame_equal(old.loc[:"2020-01"], new.loc[:"2020-01"])
        self.assertNotEqual(old.loc["2020-02", 0], new.loc["2020-02", 0])

    def test_horizons(self):
        f = self.ledger.query("region=='Developed'")[["B1", "B5"]].copy()
        f.index = DATES[-192:]
        for h, n in [(6, 16), (12, 15), (24, 14)]:
            result = horizons(f, h)
            self.assertEqual(result["n"], n)
            legs = np.array(
                [
                    np.prod(1 + f.values[i : i + h], axis=0)
                    for i in range(6, 193 - h, 12)
                ]
            )
            self.assertAlmostEqual(
                result["mean"], 100 * (legs[:, 1] - legs[:, 0]).mean()
            )

    def test_hac(self):
        x = self.ledger.query("region=='Developed'").spread.values
        n = len(x)
        x = x - x.mean()
        var = (x @ x + 2 * sum((1 - j / 7) * (x[:-j] @ x[j:]) for j in range(1, 7))) / (
            n * (n - 1)
        )
        m = self.results["regions"][0]["raw"]
        self.assertAlmostEqual(
            (m["hi"] - m["lo"]) / 2, 1200 * 1.959963985 * np.sqrt(var), 6
        )
