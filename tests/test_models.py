import unittest
import base64
from models import expectations, forensic, forecast, documents


class Models(unittest.TestCase):
    def setUp(self):
        self.inputs = dict(
            mode="monte",
            sales=1000,
            shares=100,
            market=10,
            cash=0,
            debt=0,
            tax=0,
            reinvest=0,
            margin=10,
            wacc=10,
            terminal=0,
            cagr=0,
            dg=0,
            dm=0,
            dw=0,
            dt=0,
        )

    def test_perpetual_equivalence(self):
        r = expectations(self.inputs)
        for key in ("impliedMargin", "base"):
            self.assertAlmostEqual(r[key], 10)
        self.assertAlmostEqual(r["impliedGrowth"], 0)
        self.assertAlmostEqual(r["percentiles"]["P90"], 10)
        self.assertEqual(r["probability"], 0)
        self.assertEqual(r["bins"], [10000])

    def test_seed_and_domain(self):
        d = dict(self.inputs, dm=3, dw=1, dt=2, dg=5)
        x = expectations(d)
        self.assertEqual(x, expectations(d))
        self.assertEqual(sum(x["bins"]), 10000)
        self.assertLess(x["percentiles"]["P10"], x["percentiles"]["P90"])
        with self.assertRaises(ValueError):
            expectations(dict(d, dw=9))
        r = expectations(dict(d, mode="reverse", cash=5000))
        self.assertIsNone(r["impliedMargin"])
        self.assertIsNone(r["impliedGrowth"])

    def test_forecast(self):
        d = dict(
            sales=100,
            cash=10,
            ppe=60,
            debt=50,
            other=0,
            liab=0,
            wc=10,
            equity=30,
            days=36.5,
            rate=10,
            tax=20,
            cap=6,
            da=10,
            payout=0,
        )
        for k, v in [("units", 0), ("price", 0), ("margin", 20), ("borrow", 0)]:
            d.update({k + str(i): v for i in range(1, 6)})
        r = forecast(d)["rows"]
        self.assertEqual(len(r), 5)
        for year in r:
            self.assertAlmostEqual(year["FCFF"], 16)
            self.assertEqual(year["Balance check"], 0)
            self.assertEqual(year["Cash check"], 0)
        self.assertAlmostEqual(r[-1]["Cash"], 70)
        for patch in [dict(equity=42), dict(borrow3=-100)]:
            with self.assertRaises(ValueError):
                forecast(dict(d, **patch))

    def test_forensic(self):
        sample = dict(
            sales=120,
            cost=50,
            net=10,
            cfo=10,
            assets=100,
            ca=40,
            cl=20,
            ltd=20,
            ar=10,
            ppe=30,
            securities=10,
            dep=3,
            sga=12,
        )
        d = dict(
            opening=100,
            issued=0,
            sector="services",
            liabilities=50,
            retained=20,
            ebit=12,
        )
        for prefix in ("prev_", "now_"):
            d.update({prefix + k: v for k, v in sample.items()})
        r = forensic(d)
        self.assertEqual(r["f"], 3)
        self.assertAlmostEqual(
            r["m"], -4.84 + 0.92 + 0.528 + 0.404 + 0.892 + 0.115 - 0.172 - 0.327
        )
        self.assertAlmostEqual(r["z"], 6.56 * 0.2 + 3.26 * 0.2 + 6.72 * 0.12 + 1.05)
        self.assertIsNone(forensic(dict(d, prev_ar=0))["m"])
        with self.assertRaises(ValueError):
            forensic(dict(d, sector="financial"))

    def test_evidence(self):
        source = b"The company expects increased volume and revenue next quarter.\fThe investment in infrastructure consumed operating cash flow."
        r = documents({"file": base64.b64encode(source), "query": "infrastructure"})
        self.assertEqual(r["topics"]["Research question"][0]["page"], 2)
        self.assertEqual(r["topics"]["Accounting risk"], [])

    def test_transcript(self):
        text = " ".join(
            "We expect sales of %d million from product group %d." % (i, i + 10)
            for i in range(15)
        )
        r = documents(
            dict(file=base64.b64encode(text.encode()), kind="Earnings transcript")
        )
        self.assertGreater(r["rank"], 0)
        self.assertEqual(len(r["topics"]["Quantitative guidance candidates"]), 8)
        self.assertEqual(r["topics"]["Accounting risk"], [])
