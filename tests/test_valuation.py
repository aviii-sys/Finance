import unittest
from api.valuation import compute

class TestValuation(unittest.TestCase):
    def setUp(self):
        self.inputs=dict(y1=100,y2=100,y3=100,y4=100,y5=100,shares=100,wacc=10,growth=0,debt=0,cash=0)

    def test_perpetuity(self):
        self.assertAlmostEqual(float(compute(self.inputs)['price']),10)

    def test_bridge(self):
        self.assertAlmostEqual(float(compute(dict(self.inputs,debt=100,cash=20))['price']),9.2)

    def test_invalid_inputs(self):
        for override in (dict(wacc=0),dict(growth=11),dict(shares=0),dict(y5=-10),dict(cash=-100),dict(debt='NaN')):
            with self.assertRaises(ValueError):
                compute({**self.inputs,**override})

    def test_sensitivity(self):
        r = compute(self.inputs)
        self.assertEqual(r['grid'][2][2],r['price'])
        self.assertGreater(r['grid'][1][2],r['price'])
        self.assertGreater(r['grid'][2][3],r['price'])
        self.assertIsNone(compute(dict(self.inputs,growth=9))['grid'][0][4])
