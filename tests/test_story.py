import unittest
import app as dashboard


class StoryTests(unittest.TestCase):
    def setUp(self):
        self.client = dashboard.app.test_client()
        self.client.post('/reset', json={'session_id': 'story-test', 'task': 'easy'})

    def decision(self, **overrides):
        payload = dict(session_id='story-test', selected_ad='tech_ad', bid_amount=10,
                       request_id='decision-1', expected_step_number=0)
        payload.update(overrides)
        return self.client.post('/step', json=payload)

    def test_replay_is_idempotent_and_changed_input_is_rejected(self):
        first = self.decision()
        self.assertEqual(first.status_code, 200)
        self.assertEqual(self.decision().get_json(), first.get_json())
        state = self.client.get('/state?session_id=story-test').get_json()
        self.assertEqual(state['budget'], 90)
        self.assertEqual(state['impressions'], 1)
        self.assertEqual(self.decision(bid_amount=20).status_code, 409)
        self.assertEqual(self.decision(request_id='different').status_code, 409)

    def test_invalid_bids_and_ads_do_not_mutate_state(self):
        for bid in (-1, 'nan', 'inf', 101, 'bad'):
            self.assertEqual(self.decision(bid_amount=bid).status_code, 400)
        self.assertEqual(self.decision(selected_ad='unknown').status_code, 400)
        state = self.client.get('/state?session_id=story-test').get_json()
        self.assertEqual(state['budget'], 100)
        self.assertEqual(state['impressions'], 0)

    def test_exhaustion_and_terminal_retry(self):
        result = self.decision(bid_amount=100)
        self.assertTrue(result.get_json()['done'])
        self.assertEqual(self.decision(bid_amount=100).get_json(), result.get_json())
        self.assertEqual(self.decision(request_id='next', expected_step_number=1, bid_amount=0).status_code, 409)

    def test_ten_steps_and_session_isolation(self):
        self.client.post('/reset', json={'session_id': 'other-tab', 'task': 'hard'})
        for i in range(10):
            result = self.decision(request_id=f'step-{i}', expected_step_number=i, bid_amount=1)
            self.assertEqual(result.status_code, 200)
            self.assertEqual(result.get_json()['done'], i == 9)
        other = self.client.get('/state?session_id=other-tab').get_json()
        self.assertEqual(other['impressions'], 0)
        self.assertEqual(other['budget'], 100)

    def test_routes_and_invalid_reset(self):
        for path in ('/', '/experiments', '/static/css/story.css', '/static/js/story.js'):
            with self.client.get(path) as response:
                self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.post('/reset', json={'task': 'invalid'}).status_code, 400)
        self.assertEqual(self.client.post('/reset', json=[]).status_code, 400)
        self.assertEqual(self.client.post('/reset', json={'session_id': []}).status_code, 400)
        self.assertEqual(self.client.post('/step', json=['invalid']).status_code, 400)


if __name__ == '__main__':
    unittest.main()
