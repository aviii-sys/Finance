import io
from urllib.error import HTTPError
import json
from unittest import TestCase
from unittest.mock import patch

from analyst import HEADINGS, augment


def response(text, refs):
    note = {k: dict(body=text, citations=refs) for k in HEADINGS}
    return io.BytesIO(
        json.dumps(
            dict(
                model="test-model",
                status="completed",
                output=[
                    dict(
                        type="message",
                        content=[dict(type="output_text", text=json.dumps(note))],
                    )
                ],
            )
        ).encode()
    )


@patch.dict(
    "os.environ",
    OPENAI_API_KEY="secret-test",
    GOOGLE_API_KEY="",
    GEMINI_API_KEY="",
    GEMINI_MODEL="",
)
@patch("analyst.reserve", new=lambda: True)
class AnalystTests(TestCase):
    def setUp(self):
        self.report = dict(
            symbol="ABC",
            name="Example",
            sector="Test",
            currency="EUR",
            price=42,
            fair=None,
            gap=None,
            verdict="Withheld",
            stamp="2026",
            thesis=[],
            sections=[dict(title="History")],
            audit=dict(
                history=[dict(date="2025", sales=300)],
                financial=False,
                facts=dict(annual=[dict(date="2025", fields=dict(TotalRevenue=300))]),
            ),
        )

    @patch("analyst.urlopen")
    def test_request_and_grounding(self, call):
        call.return_value = response(
            "Revenue of {{sales}} needs to be reviewed alongside cash conversion.",
            ["E1"],
        )
        r = augment(self.report)
        req = call.call_args.args[0]
        self.assertEqual(req.full_url, "https://api.openai.com/v1/responses")
        body = json.loads(req.data)
        self.assertFalse(body["store"])
        self.assertIn("TotalRevenue", body["input"])
        self.assertTrue(body["text"]["format"]["strict"])
        self.assertNotIn("secret-test", json.dumps(r))
        note = r["analyst"]["paragraphs"]
        self.assertEqual(len(note), 6)
        self.assertIn("300.00 million EUR", note[0]["body"])
        self.assertEqual(note[0]["citations"], ["Overview", "E1"])
        self.assertIsNone(r["fair"])

    @patch("analyst.urlopen")
    def test_invalid(self, call):
        for token, ref in [
            ("999", "Overview"),
            ("{{value}}", "Overview"),
            ("{{quote}}", "E99"),
        ]:
            call.return_value = response(
                "The reported observation needs further verification " + token, [ref]
            )
            self.assertEqual(augment(self.report)["analyst"]["status"], "invalid")

    @patch("analyst.urlopen", side_effect=TimeoutError)
    def test_timeout(self, call):
        self.assertEqual(augment(self.report)["analyst"]["status"], "unavailable")

    @patch.dict("os.environ", OPENAI_API_KEY="")
    @patch("analyst.urlopen")
    def test_disabled(self, call):
        self.assertEqual(augment(self.report)["analyst"]["status"], "unconfigured")
        call.assert_not_called()

    @patch("analyst.reserve", return_value=True)
    @patch("analyst.urlopen")
    def test_provider_limits(self, call, reserve):
        for code, expected in [
            ("insufficient_quota", "quota"),
            ("rate_limit_exceeded", "limited"),
        ]:
            body = json.dumps({"error": {"code": code, "message": "private"}}).encode()
            call.side_effect = HTTPError(
                "https://api.openai.com", 429, "", {}, io.BytesIO(body)
            )
            self.assertEqual(
                augment(self.report)["analyst"],
                {"status": expected, "provider": "OpenAI"},
            )

    @patch.dict("os.environ", GOOGLE_API_KEY="google-test")
    @patch("analyst.urlopen")
    def test_gemini(self, call):
        note = {
            k: dict(
                body=[
                    "Review revenue alongside cash flow.",
                    "Avoid extrapolating changes in working capital.",
                    "An unsupported figure of 90.",
                ],
                citations=["E1"],
            )
            for k in HEADINGS
        }
        candidate = dict(
            finishReason="STOP",
            content=dict(
                parts=[{"thought": True, "text": "discard"}, {"text": json.dumps(note)}]
            ),
        )
        call.return_value = io.BytesIO(
            json.dumps(
                dict(modelVersion="gemini-test", candidates=[candidate])
            ).encode()
        )
        result = augment(self.report)
        req = call.call_args.args[0]
        self.assertTrue(req.full_url.endswith("gemini-3.1-flash-lite:generateContent"))
        self.assertEqual(req.get_header("X-goog-api-key"), "google-test")
        self.assertNotIn("google-test", req.full_url + json.dumps(result))
        body = json.loads(req.data)
        self.assertIn("TotalRevenue", body["contents"][0]["parts"][0]["text"])
        self.assertEqual(
            body["generationConfig"]["responseJsonSchema"]["required"], list(HEADINGS)
        )
        self.assertEqual(result["analyst"]["provider"], "Gemini")
        self.assertIn(
            "FY revenue · 300.00 million EUR",
            result["analyst"]["paragraphs"][1]["metrics"],
        )
        self.assertNotIn("90", result["analyst"]["paragraphs"][0]["body"])

    @patch.dict("os.environ", GEMINI_API_KEY="gemini-test")
    @patch("analyst.urlopen")
    def test_gemini_truncated(self, call):
        call.return_value = io.BytesIO(
            b'{"candidates":[{"finishReason":"MAX_TOKENS"}]}'
        )
        self.assertEqual(
            augment(self.report)["analyst"], {"status": "invalid", "provider": "Gemini"}
        )
        call.assert_called_once()
