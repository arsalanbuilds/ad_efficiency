// Presentation only. Animation never submits or samples a simulation decision.
export const AD_KEYS = ['tech_ad', 'shopping_ad', 'general_ad'];
export function sceneState({ stage = 0, selectedAd = 'tech_ad', bid = 10, result = null, observation = null } = {}) {
  return {
    stage, selected: Math.max(0, AD_KEYS.indexOf(selectedAd)), bid,
    committed: Boolean(result), clicked: result ? Boolean(result.info.clicked) : null,
    budget: observation?.current_budget ?? 100,
    impressions: observation?.impressions_shown ?? 0,
    ctr: observation?.current_ctr ?? 0,
    reward: result?.reward.value ?? 0,
  };
}
export function deliveryProgress(elapsed, reducedMotion) {
  return reducedMotion ? 1 : Math.min(1, Math.max(0, elapsed / 1.65));
}

// Small shifts preserve spatial continuity and leave the whole studio recognizable.
export function cameraShot(stage, compact = false) {
  const shots = [
    { x: -.48, y: 1.15, yaw: .40, zoom: 1.04 },
    { x: -.12, y: 1.30, yaw: .26, zoom: 1.08 },
    { x: .05, y: 1.25, yaw: .21, zoom: 1.08 },
    { x: -.48, y: 1.25, yaw: .37, zoom: 1.06 },
    { x: .65, y: 1.20, yaw: .18, zoom: 1.06 },
  ];
  const shot = shots[stage] ?? shots[0];
  return { ...shot, zoom: compact ? Math.min(shot.zoom, 1.03) : shot.zoom };
}
