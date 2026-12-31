from unittest import TestCase
from unittest.mock import patch
from datetime import datetime, timezone
from automatic import market, risk, bank, forensic_review, research, volatility_model


class ResearchTests(TestCase):
    def test_local_month_and_stale_quote(self):
        now = datetime.now(timezone.utc)
        meta = dict(
            symbol="TEST",
            exchangeTimezoneName="Asia/Tokyo",
            regularMarketTime=now.timestamp(),
            regularMarketPrice=50,
            currency="JPY",
        )
        data = dict(
            meta=meta,
            timestamp=[
                datetime(2021, 1, 31, 15, tzinfo=timezone.utc).timestamp(),
                now.timestamp(),
            ],
            indicators={"adjclose": [{"adjclose": [45, 50]}]},
        )
        with patch("automatic.get", return_value={"chart": {"result": [data]}}):
            self.assertEqual(market("TEST")["closes"], {"2021-02": 45})
            meta["regularMarketTime"] -= 864000
            with self.assertRaises(ValueError):
                market("TEST")

    def test_risk(self):
        prices = {
            f"{2019 + i // 12}-{i % 12 + 1:02}": 100 + i + i % 4 for i in range(50)
        }
        data = {"closes": prices}
        result = risk(data, data, {"price": 1})
        self.assertAlmostEqual(result["beta"], 1)
        self.assertEqual(result["ml"]["months"], 12)
        self.assertIsNone(risk(data, data, {"closes": {}}))
        self.assertIsNone(volatility_model([0.01] * 30))

    def test_bank(self):
        rows = [
            {"fields": {"CommonStockEquity": 100, "NetIncomeCommonStockholders": 10}}
        ] * 2
        s = bank(dict(assumptions=[], shares=10, price=10), rows, rows, 10)
        self.assertAlmostEqual(s["fair"], 10)
        self.assertNotIn("simulation", s)

    def test_missing_data(self):
        check = forensic_review([dict(fields={})])
        for k in ("f", "z", "m"):
            self.assertIsNone(check[k])
        with self.assertRaises(ValueError):
            research({"symbol": "../test"}, None)
