import unittest
from statements import normalize


class StatementTests(unittest.TestCase):
    def series(self, name, value, date="2025-03-31", unit="EUR", period="12M"):
        return {
            "meta": {"symbol": ["X.DE"], "type": [name]},
            name: [
                {
                    "asOfDate": date,
                    "currencyCode": unit,
                    "periodType": period,
                    "reportedValue": {"raw": value},
                }
            ],
        }

    def test_alignment(self):
        rows = normalize(
            "X.DE",
            [
                self.series("annualOperatingRevenue", 80e6, "2024-03-31"),
                self.series("annualOperatingRevenue", 100e6),
                self.series("annualOperatingIncome", 5e6),
                self.series("annualNetIncome", 0),
                self.series("annualDilutedEPS", 1.5),
                self.series("annualCashAndCashEquivalents", 10e6, unit="USD"),
                self.series("quarterlyNetIncome", 2e6, period="3M"),
                self.series("quarterlyOperatingIncome", 100, period="6M"),
            ],
        )
        self.assertEqual(rows["history"][-1]["values"], [100, 5, 0, 5, 0])
        self.assertEqual(rows["history"][-1]["growth"], [25])
        self.assertEqual(rows["history"][-1]["fields"]["DilutedEPS"], 1.5)
        self.assertNotIn("CashAndCashEquivalents", rows["history"][-1]["fields"])
        self.assertEqual(rows["quarterly"][0]["values"], [None, None, 2, None, None])

    def test_no_fabrication(self):
        with self.assertRaises(ValueError):
            normalize("OTHER", [self.series("annualNetIncome", 3)])
        rows = normalize(
            "X.DE",
            [self.series("annualTotalRevenue", 0), self.series("annualNetIncome", 1e6)],
        )
        self.assertIsNone(rows["history"][0]["values"][4])
