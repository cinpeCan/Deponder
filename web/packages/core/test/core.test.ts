import test from "node:test";
import assert from "node:assert/strict";
import {
  DeponderDefaults,
  DeponderPresets,
  DeponderRubberInsets,
  DeponderWorld,
  PLANET_SNAPSHOT_STRIDE,
  RUBBER_SNAPSHOT_STRIDE,
  encodeEdgeKey,
  planetPhysicsFromPreset,
  resolveRootPhysics,
  rubberPhysicsFromPreset,
} from "@cinpecan/deponder-core";

test("DeponderWorld physics stepping, unfold, idle sleep, and zero-GC snapshots", () => {
  const preset = DeponderPresets.balanced;
  const world = new DeponderWorld(preset, 1.0);
  world.updateViewport(800, 600);

  world.upsertPlanet("core", 400, 300, planetPhysicsFromPreset(preset, true));
  world.upsertPlanet("ui", 400, 300, planetPhysicsFromPreset(preset, false));
  world.setBodySize("core", 120, 60);
  world.setBodySize("ui", 100, 50);

  const rubberPhysics = rubberPhysicsFromPreset(preset);
  world.upsertRubber("core", "ui", rubberPhysics, 48);
  assert.equal(encodeEdgeKey("ui", "core"), encodeEdgeKey("core", "ui"));

  world.unfold();

  let settled = false;
  for (let frame = 0; frame < 600; frame++) {
    if (!world.stepSync(0.016)) {
      settled = true;
      break;
    }
  }
  assert.equal(settled, true, "Expected 2-node graph to settle into idle sleep");
  assert.equal(world.stepSync(0.016), false);

  const rubber = world.getRubberState("core", "ui", DeponderRubberInsets.Default);
  assert.ok(rubber);
  assert.equal(rubber.isActive, true);
  assert.ok(rubber.resolvedLength > 0);
  assert.ok(rubber.resolvedLength < rubber.centerDistance);

  const planetBuf = new Float32Array(world.planetCount * PLANET_SNAPSHOT_STRIDE);
  assert.equal(world.writePlanetTransforms(planetBuf), 2);
  const coreState = world.getPlanetState("core");
  assert.ok(coreState);
  assert.ok(Math.abs(planetBuf[0] - coreState.x) < 1e-4);
  assert.ok(Math.abs(planetBuf[1] - coreState.y) < 1e-4);

  const rubberBuf = new Float32Array(RUBBER_SNAPSHOT_STRIDE);
  assert.equal(
    world.writeRubberPose("core", "ui", rubberBuf, 0, DeponderRubberInsets.Default),
    true,
  );
  assert.equal(rubberBuf[0], 1);
  assert.ok(Math.abs(rubberBuf[10] - rubber.resolvedLength) < 1e-4);

  // Verify default constants match core
  assert.equal(DeponderDefaults.INFINITE_RANGE, -1);
  assert.equal(DeponderDefaults.AUTO_LENGTH, -1);

  // Preset spread overrides & scale normalization + short Float32Array guard:
  const overridden = resolveRootPhysics({
    ...DeponderPresets.crisp,
    initScale: 1.4,
    minScale: 0.5,
    maxScale: 2.0,
    wallElasticityStart: 4.5,
  });
  assert.equal(overridden.initScale, 1.4);
  assert.equal(overridden.wallElasticityStart, 4.5);
  assert.equal(overridden.airDamping, DeponderPresets.crisp.airDamping);

  const clampedInit = resolveRootPhysics({ minScale: 0.8, maxScale: 1.5, initScale: 3.0, airDamping: -2 });
  assert.equal(clampedInit.initScale, 1.5);
  assert.equal(clampedInit.airDamping, 0);

  const shortBuf = new Float32Array(PLANET_SNAPSHOT_STRIDE - 1);
  assert.equal(world.writePlanetTransforms(shortBuf), 0);
});
