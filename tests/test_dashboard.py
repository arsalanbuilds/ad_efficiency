import math
import unittest

import numpy as np
import app as dashboard


class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.client = dashboard.app.test_client()
        self.client.post('/dashboard_reset')

    def test_synthetic_scaler_is_fitted_on_training_rows_only(self):
        raw = np.random.RandomState(42).randn(10000, 13).astype(np.float32)
        np.testing.assert_allclose(dashboard.scaler.mean_, raw[:8000].mean(axis=0), rtol=1e-5, atol=1e-6)

    def test_data_provenance_and_baseline_match_evaluation_data(self):
        health = self.client.get('/health').get_json()
        self.assertEqual(health['data_source'], 'synthetic')
        majority_class = float(dashboard.y_train.mean()) >= 0.5
        correct = ((dashboard.y_test >= 0.5) == majority_class).float().mean().item() * 100
        self.assertAlmostEqual(dashboard.baseline_acc, correct, delta=0.1)
        html = self.client.get('/').get_data(as_text=True)
        self.assertIn('Synthetic data', html)
        self.assertIn('Financial values are simulated', html)

    def test_reset_replaces_trained_model_and_metrics(self):
        original = dashboard.fresh_model
        trained = self.client.post('/train_step')
        self.assertEqual(trained.status_code, 200)
        self.assertGreater(trained.get_json()['epoch'], 0)
        self.assertTrue(dashboard.fresh_optimizer.state)
        response = self.client.post('/dashboard_reset')
        self.assertEqual(response.get_json()['status'], 'reset')
        self.assertIsNot(original, dashboard.fresh_model)
        self.assertFalse(dashboard.fresh_optimizer.state)
        self.assertEqual(dashboard.state['epoch'], 0)
        self.assertEqual(dashboard.state['losses'], [])
        again = self.client.post('/train_step').get_json()
        self.assertEqual(again['epoch'], trained.get_json()['epoch'])

    def test_what_if_uses_order_value_and_rejects_bad_inputs(self):
        dashboard.state['accuracy'] = min(100, dashboard.baseline_acc + 10)
        a = self.client.post('/roi', json={'users': 1000, 'budget': 1000, 'order_value': 10})
        b = self.client.post('/roi', json={'users': 1000, 'budget': 1000, 'order_value': 20})
        self.assertEqual(a.status_code, 200)
        self.assertAlmostEqual(b.get_json()['revenue_gained'], 2 * a.get_json()['revenue_gained'], places=2)
        self.assertIn('not measured ROI', a.get_json()['real_data_note'])
        for values in [dict(users=0, budget=100), dict(users=10, budget=-1), dict(users=10, budget=100, order_value='nan')]:
            self.assertEqual(self.client.post('/roi', json=values).status_code, 400)


if __name__ == '__main__':
    unittest.main()

