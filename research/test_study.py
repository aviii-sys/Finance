import unittest
import numpy as np
from study import allocate, simulate, returns, inputs, bootstrap, FACTORS

class StudyChecks(unittest.TestCase):
    def setUp(self):
        self.data = inputs()[0]

    def test_risk_and_cap(self):
        w,rc = allocate(self.data[FACTORS].values[:60],.25,'erc')
        np.testing.assert_allclose(rc,1/6)
        self.assertLessEqual(w.sum(),2.0000001)
        self.assertTrue((w>0).all())

    def test_no_lookahead(self):
        data=self.data.loc[:'2006-03'].copy()
        baseline=simulate(data,'erc')
        data.loc['2005-12':, 'HML'] += .3
        altered=simulate(data,'erc')
        np.testing.assert_allclose(baseline[FACTORS].iloc[0],altered[FACTORS].iloc[0])
        self.assertFalse(np.allclose(baseline[FACTORS].iloc[1],altered[FACTORS].iloc[1]))

    def test_cost_and_wealth(self):
        book=simulate(self.data,'equal')
        r=returns(self.data,book)
        self.assertEqual(len(r),240)
        np.testing.assert_allclose(book.gross_excess-r.excess,.001*book.traded,atol=1e-12)
        self.assertAlmostEqual((1+r.total).prod(),r.wealth.iloc[-1])
        np.testing.assert_allclose(bootstrap(r.excess.values,r.excess.values,trials=20),0)
