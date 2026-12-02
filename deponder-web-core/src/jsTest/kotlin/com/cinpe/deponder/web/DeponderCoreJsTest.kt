package com.cinpe.deponder.web

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue
import org.khronos.webgl.Float32Array
import org.khronos.webgl.get

class DeponderCoreJsTest {
    @Test
    fun physicsSteppingUnfoldAndSettleToIdle() {
        val world = DeponderBridgeWorld()
        world.updateViewport(800f, 600f)
        val preset = getPresetBalanced()
        world.updateEnvironment(
            initScale = DeponderCoreDefaults.ROOT_INIT_SCALE,
            maxScale = DeponderCoreDefaults.ROOT_MAX_SCALE,
            minScale = DeponderCoreDefaults.ROOT_MIN_SCALE,
            airDamping = preset.airDamping,
            wallRepulsionDp = preset.wallRepulsionDp,
            wallElasticityStart = DeponderCoreDefaults.ROOT_WALL_ELASTICITY_START,
            wallElasticityTop = DeponderCoreDefaults.ROOT_WALL_ELASTICITY_TOP,
            wallElasticityEnd = DeponderCoreDefaults.ROOT_WALL_ELASTICITY_END,
            wallElasticityBottom = DeponderCoreDefaults.ROOT_WALL_ELASTICITY_BOTTOM,
            density = 1f,
            reheatSimulation = false,
        )

        world.upsertPlanet(
            id = "core",
            initialX = 400f,
            initialY = 300f,
            mass = DeponderCoreDefaults.PLANET_MASS,
            repulsionRadiusDp = preset.planetRepulsionDp,
            elasticity = preset.planetElasticity,
            pinned = true,
            density = 1f,
            scale = 1f,
        )
        world.upsertPlanet(
            id = "ui",
            initialX = 400f,
            initialY = 300f,
            mass = DeponderCoreDefaults.PLANET_MASS,
            repulsionRadiusDp = preset.planetRepulsionDp,
            elasticity = preset.planetElasticity,
            pinned = false,
            density = 1f,
            scale = 1f,
        )
        world.setBodySize("core", 120f, 60f, 1f)
        world.setBodySize("ui", 100f, 50f, 1f)

        val naturalLen = resolveRubberNaturalLengthPx(
            naturalLengthDp = DeponderCoreDefaults.AUTO_LENGTH,
            contentPaddingDp = DeponderCoreDefaults.RUBBER_CONTENT_PADDING_DP,
            minLengthDp = preset.rubberNaturalLengthDp,
            maxLengthDp = DeponderCoreDefaults.INFINITE_RANGE,
            contentWidthPx = 48f,
            density = 1f,
        )
        assertEquals(128f, naturalLen)

        world.upsertRubber("core", "ui", preset.rubberElasticity, naturalLen, 1f)
        world.unfold()

        var settled = false
        for (frame in 0 until 600) {
            if (!world.stepSync(0.016f, 1f)) {
                settled = true
                break
            }
        }
        assertTrue(settled, "Expected 2-node balanced spring graph to settle within 600 frames")
        assertFalse(world.stepSync(0.016f, 1f))

        val rubberState = assertNotNull(
            world.getRubberState(
                startId = "core",
                endId = "ui",
                startInsetMode = DeponderCoreDefaults.INSET_MODE_CONTOUR,
                startInsetValueDp = DeponderCoreDefaults.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
                endInsetMode = DeponderCoreDefaults.INSET_MODE_CONTOUR,
                endInsetValueDp = DeponderCoreDefaults.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
                density = 1f,
            ),
        )
        assertTrue(rubberState.isActive)
        assertTrue(rubberState.resolvedStartInsetPx > 0f)
        assertTrue(rubberState.resolvedEndInsetPx > 0f)
        assertTrue(rubberState.resolvedLength > 0f)
        assertTrue(rubberState.resolvedLength < rubberState.centerDistance)

        val planetBuf = Float32Array(2 * DeponderCoreDefaults.PLANET_SNAPSHOT_STRIDE)
        assertEquals(2, world.writePlanetTransforms(planetBuf))
        val coreState = assertNotNull(world.getPlanetState("core"))
        assertEquals(coreState.x, planetBuf[0], 1e-4f)
        assertEquals(coreState.y, planetBuf[1], 1e-4f)
        assertEquals(coreState.dx, planetBuf[2], 1e-4f)
        assertEquals(coreState.dy, planetBuf[3], 1e-4f)

        val rubberBuf = Float32Array(DeponderCoreDefaults.RUBBER_SNAPSHOT_STRIDE)
        assertTrue(
            world.writeRubberPose(
                startId = "core",
                endId = "ui",
                startInsetMode = DeponderCoreDefaults.INSET_MODE_CONTOUR,
                startInsetValueDp = DeponderCoreDefaults.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
                endInsetMode = DeponderCoreDefaults.INSET_MODE_CONTOUR,
                endInsetValueDp = DeponderCoreDefaults.RUBBER_DEFAULT_ENDPOINT_GAP_DP,
                density = 1f,
                out = rubberBuf,
                offset = 0,
            ),
        )
        assertEquals(1f, rubberBuf[0])
        assertEquals(rubberState.resolvedLength, rubberBuf[10], 1e-4f)
    }
}
