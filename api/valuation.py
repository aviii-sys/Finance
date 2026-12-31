"""Stateless FCFF scenario calculator. All cash amounts and share counts in millions."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from models import run
from automatic import research
from narrative import report
from analyst import augment
from statements import screen, statements
from urllib.parse import parse_qs, urlsplit
from decimal import Decimal as D, InvalidOperation
from http.server import BaseHTTPRequestHandler, HTTPServer


def compute(payload, with_grid=True):
    def field(k):
        x = D(str(payload[k]))
        if not x.is_finite() or abs(x) > D("1e12"):
            raise ValueError("Check input size.")
        return x

    w, g = field("wacc") / 100, field("growth") / 100
    debt, cash, shares = field("debt"), field("cash"), field("shares")
    flows = [field("y" + str(i)) for i in range(1, 6)]
    if not (0 < w <= 1 and -1 < g < w and w - g >= D(".0001")):
        raise ValueError(
            "WACC must be positive, at most 100%, and exceed long-term growth by at least 0.01 percentage points. Growth must exceed −100%."
        )
    if shares < D(".000001") or min(cash, debt) < 0 or flows[-1] <= 0:
        raise ValueError(
            "Enter positive diluted shares and final cash flow, and nonnegative cash and claims."
        )
    pv = [v / (1 + w) ** i for i, v in enumerate(flows, 1)]
    terminal = flows[-1] * (1 + g) / (w - g) / (1 + w) ** 5
    ev = sum(pv) + terminal
    equity = ev + cash - debt
    result = {
        "discounted": pv,
        "terminal": terminal,
        "enterprise": ev,
        "equity": equity,
        "price": equity / shares,
        "weight": terminal * 100 / ev if ev > 0 else None,
    }

    if with_grid:
        shifts = [D(i) / 2 for i in range(-2, 3)]
        rates = [100 * w + i for i in shifts]
        growths = [100 * g + i for i in shifts]
        grid = []
        for rate in rates:
            row = []
            for growth in growths:
                try:
                    row.append(
                        compute(dict(payload, wacc=rate, growth=growth), False)["price"]
                    )
                except ValueError:
                    row.append(None)
            grid.append(row)
        result.update(rates=rates, growths=growths, grid=grid)
    return result


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        params = parse_qs(urlsplit(self.path).query)
        try:
            body = statements(params.get("symbol", [""])[0])
            code = 200
        except (ValueError, KeyError, TypeError, OSError, IndexError):
            code = 502
            body = {"error": "Financial statements unavailable for this listing."}
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header(
            "Vercel-CDN-Cache-Control",
            "public, s-maxage=21600" if code == 200 else "no-store",
        )
        self.end_headers()
        self.wfile.write(json.dumps(body, allow_nan=False).encode())

    def do_POST(self):
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 0 < n <= 15 * 1024 * 1024:
                raise ValueError("Invalid payload size.")
            payload = json.loads(self.rfile.read(n))
            if not isinstance(payload, dict):
                raise ValueError("Expected a JSON object.")
            result = (
                augment(report(research(payload, compute)))
                if payload.get("mode") == "research"
                else screen(payload)
                if payload.get("mode") == "screen"
                else run(payload)
                if "mode" in payload
                else compute(payload)
            )
            code = 200
        except (
            InvalidOperation,
            KeyError,
            TypeError,
            ArithmeticError,
            ValueError,
        ) as exc:
            result = {
                "error": str(exc)
                if type(exc) == ValueError
                and not str(exc).startswith("could not convert")
                else "Check all required inputs and file format."
            }
            code = 400
        data = json.dumps(result, default=float).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    from http.server import ThreadingHTTPServer

    ThreadingHTTPServer(("127.0.0.1", 8765), handler).serve_forever()
