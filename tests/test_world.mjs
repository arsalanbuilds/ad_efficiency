import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneState, deliveryProgress, cameraShot } from '../static/js/world-state.mjs';
import * as T from '../static/vendor/three/three.module.min.js';
import { batchScene } from '../static/js/scene-batch.mjs';

test('presentation preserves a no-click result without inventing a success', () => {
  const input = { stage: 3, selectedAd: 'shopping_ad', bid: 12.5, result: { info: { clicked: false }, reward: { value: -.1 } }, observation: { current_budget: 87.5, impressions_shown: 1, current_ctr: 0 } };
  const original = structuredClone(input);
  const state = sceneState(input);
  assert.equal(state.selected, 1);
  assert.equal(state.clicked, false);
  assert.equal(state.budget, 87.5);
  assert.equal(state.reward, -.1);
  assert.equal(state.impressions, 1);
  assert.equal(state.ctr, 0);
  assert.deepEqual(input, original);
});

test('new episodes clear outcome state and keep all ad types distinct', () => {
  for (const [selected, selectedAd] of ['tech_ad', 'shopping_ad', 'general_ad'].entries()) {
    assert.equal(sceneState({ selectedAd }).selected, selected);
  }
  const state = sceneState();
  assert.equal(state.clicked, null);
  assert.equal(state.committed, false);
  assert.equal(state.budget, 100);
  assert.equal(state.impressions, 0);
});

test('delivery is bounded and reduced motion immediately shows the settled state', () => {
  assert.equal(deliveryProgress(-1, false), 0);
  assert.equal(deliveryProgress(.825, false), .5);
  assert.equal(deliveryProgress(2, false), 1);
  assert.equal(deliveryProgress(0, true), 1);
});

test('camera focuses visitor and result sides with gentler phone framing', () => {
  assert.ok(cameraShot(0).x < 0);
  assert.ok(cameraShot(4).x > 0);
  for (let stage = 0; stage < 5; stage++) {
    assert.ok(cameraShot(stage, true).zoom <= 1.03);
    assert.ok(cameraShot(stage).zoom <= 1.08);
  }
});

test('batching preserves world bounds, articulated transforms and selectable identities', () => {
  const root = new T.Group(), pivot = new T.Group(), selectable = new T.Group();
  root.add(pivot, selectable); pivot.position.set(2, 1, 0); pivot.userData.articulated = true; selectable.userData.noBatch = true;
  const material = new T.MeshBasicMaterial();
  for (const parent of [root, pivot, selectable]) {
    for (const x of [0, 1]) { const m = new T.Mesh(new T.BoxGeometry(.5, .5, .5), material); m.position.x = x; parent.add(m); }
  }
  const selected = selectable.children[0]; selected.userData.ad = 1;
  const before = new T.Box3().setFromObject(root);
  const counts = batchScene(root);
  const after = new T.Box3().setFromObject(root);
  assert.ok(after.min.distanceTo(before.min) < 1e-6 && after.max.distanceTo(before.max) < 1e-6);
  assert.ok(counts.after < counts.before);
  assert.equal(selected.parent, selectable);
  assert.equal(selected.userData.ad, 1);
  const bounds = new T.Box3().setFromObject(pivot);
  pivot.rotation.z = Math.PI / 2;
  assert.notEqual(new T.Box3().setFromObject(pivot).max.y, bounds.max.y);
  root.traverse(o => { o.geometry?.dispose(); }); material.dispose();
});
