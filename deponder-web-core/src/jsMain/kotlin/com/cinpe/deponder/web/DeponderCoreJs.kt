@file:OptIn(ExperimentalJsExport::class)

package com.cinpe.deponder.web

import com.cinpe.deponder.core.DeponderDefaults
import com.cinpe.deponder.core.DeponderRubberInsets
import com.cinpe.deponder.core.EdgeKey
import com.cinpe.deponder.core.PlanetBody
import com.cinpe.deponder.core.PlanetPhysics
import com.cinpe.deponder.core.RootPhysics
import com.cinpe.deponder.core.RubberPhysics
import com.cinpe.deponder.core.RubberPose
import com.cinpe.deponder.core.RubberSpec
import com.cinpe.deponder.core.SimulationWorld
import kotlin.js.ExperimentalJsExport
import kotlin.js.JsExport
import org.khronos.webgl.Float32Array
import org.khronos.webgl.set

@JsExport
public object DeponderCoreDefaults {
    public val INFINITE_RANGE: Float = DeponderDefaults.INFINITE_RANGE
    public val AUTO_LENGTH: Float = DeponderDefaults.AUTO_LENGTH

    public val ROOT_INIT_SCALE: Float = DeponderDefaults.Root.INIT_SCALE
    public val ROOT_MAX_SCALE: Float = DeponderDefaults.Root.MAX_SCALE
    public val ROOT_MIN_SCALE: Float = DeponderDefaults.Root.MIN_SCALE
    public val ROOT_AIR_DAMPING: Float = DeponderDefaults.Root.AIR_DAMPING
    public val ROOT_WALL_REPULSION_DP: Float = DeponderDefaults.Root.WALL_REPULSION_DP
    public val ROOT_WALL_ELASTICITY_START: Float = DeponderDefaults.Root.WALL_ELASTICITY_START
    public val ROOT_WALL_ELASTICITY_TOP: Float = DeponderDefaults.Root.WALL_ELASTICITY_TOP
    public val ROOT_WALL_ELASTICITY_END: Float = DeponderDefaults.Root.WALL_ELASTICITY_END
    public val ROOT_WALL_ELASTICITY_BOTTOM: Float = DeponderDefaults.Root.WALL_ELASTICITY_BOTTOM

    public val PLANET_MASS: Float = DeponderDefaults.Planet.MASS
    public val PLANET_REPULSION_RADIUS_DP: Float = DeponderDefaults.Planet.REPULSION_RADIUS_DP
    public val PLANET_ELASTICITY: Float = DeponderDefaults.Planet.ELASTICITY
    public val PLANET_INFINITE_CHARGE_STRENGTH: Float = DeponderDefaults.Planet.INFINITE_CHARGE_STRENGTH

    public val RUBBER_ELASTICITY: Float = DeponderDefaults.Rubber.ELASTICITY
    public val RUBBER_NATURAL_LENGTH_DP: Float = DeponderDefaults.Rubber.NATURAL_LENGTH_DP
    public val RUBBER_CONTENT_PADDING_DP: Float = DeponderDefaults.Rubber.CONTENT_PADDING_DP
    public val RUBBER_DEFAULT_ENDPOINT_GAP_DP: Float = DeponderDefaults.Rubber.DEFAULT_ENDPOINT_GAP_DP
    public val RUBBER_DEFAULT_THICKNESS_DP: Float = DeponderDefaults.Rubber.DEFAULT_THICKNESS_DP
    public val RUBBER_DEFAULT_ARROW_SIZE_DP: Float = DeponderDefaults.Rubber.DEFAULT_ARROW_SIZE_DP
    public val RUBBER_DEFAULT_LABEL_OFFSET_DP: Float = DeponderDefaults.Rubber.DEFAULT_LABEL_OFFSET_DP
    public val RUBBER_DEFAULT_LABEL_TEXT_SIZE_SP: Float = DeponderDefaults.Rubber.DEFAULT_LABEL_TEXT_SIZE_SP

    public val MAX_DT_SECONDS: Float = DeponderDefaults.Simulation.MAX_DT_SECONDS
    public val MAX_SUBSTEP_DT_SECONDS: Float = DeponderDefaults.Simulation.MAX_SUBSTEP_DT_SECONDS
    public val MAX_SUBSTEPS: Int = DeponderDefaults.Simulation.MAX_SUBSTEPS
    public val REST_SPEED_PX_PER_SEC: Float = DeponderDefaults.Simulation.REST_SPEED_PX_PER_SEC
    public val REST_ACCEL_PX_PER_SEC_SQ: Float = DeponderDefaults.Simulation.REST_ACCEL_PX_PER_SEC_SQ
    public val SETTLE_DURATION_SECONDS: Float = DeponderDefaults.Simulation.SETTLE_DURATION_SECONDS

    public val INSET_MODE_NONE: Int = 0
    public val INSET_MODE_CONTOUR: Int = 1
    public val INSET_MODE_FIXED: Int = 2

    public val PLANET_SNAPSHOT_STRIDE: Int = 7
    public val RUBBER_SNAPSHOT_STRIDE: Int = 13
}

@JsExport
public class DeponderPresetData(
    public val airDamping: Float,
    public val wallRepulsionDp: Float,
    public val planetRepulsionDp: Float,
    public val planetElasticity: Float,
    public val rubberNaturalLengthDp: Float,
    public val rubberElasticity: Float,
)

private fun DeponderDefaults.Preset.toJsPreset(): DeponderPresetData =
    DeponderPresetData(
        airDamping = airDamping,
        wallRepulsionDp = wallRepulsionDp,
        planetRepulsionDp = planetRepulsionDp,
        planetElasticity = planetElasticity,
        rubberNaturalLengthDp = rubberNaturalLengthDp,
        rubberElasticity = rubberElasticity,
    )

@JsExport
public fun getPresetBalanced(): DeponderPresetData =
    DeponderDefaults.Presets.Balanced.toJsPreset()

@JsExport
public fun getPresetCrisp(): DeponderPresetData =
    DeponderDefaults.Presets.Crisp.toJsPreset()

@JsExport
public fun getPresetGalaxyInfinite(): DeponderPresetData =
    DeponderDefaults.Presets.GalaxyInfinite.toJsPreset()

@JsExport
public fun encodeEdgeKey(a: String, b: String): String =
    EdgeKey.encode(a, b)

private fun safeDensity(density: Float): Float =
    if (density.isFinite() && density > 0f) density else 1f

@JsExport
public fun resolveRubberNaturalLengthPx(
    naturalLengthDp: Float,
    contentPaddingDp: Float,
    minLengthDp: Float,
    maxLengthDp: Float,
    contentWidthPx: Float,
    density: Float,
): Float {
    val safeD = safeDensity(density)
    val physics = if (naturalLengthDp < 0f) {
        RubberPhysics.auto(
            contentPaddingDp = contentPaddingDp,
            minLengthDp = minLengthDp,
            maxLengthDp = maxLengthDp,
        )
    } else {
        RubberPhysics.fixed(naturalLengthDp = naturalLengthDp)
    }
    return physics.resolveNaturalLengthPx(density = safeD, contentWidthPx = contentWidthPx)
}

@JsExport
public class DeponderPlanetState(
    public val id: String,
    public val x: Float,
    public val y: Float,
    public val vx: Float,
    public val vy: Float,
    public val dx: Float,
    public val dy: Float,
    public val halfWidthPx: Float,
    public val halfHeightPx: Float,
    public val isPressed: Boolean,
    public val pinned: Boolean,
    public val degree: Int,
)

@JsExport
public class DeponderRubberState(
    public val isActive: Boolean,
    public val centerX: Float,
    public val centerY: Float,
    public val centerDistance: Float,
    public val directionX: Float,
    public val directionY: Float,
    public val startContourPx: Float,
    public val endContourPx: Float,
    public val rotationDeg: Float,
    public val scale: Float,
    public val resolvedCenterX: Float,
    public val resolvedCenterY: Float,
    public val resolvedLength: Float,
    public val resolvedStartInsetPx: Float,
    public val resolvedEndInsetPx: Float,
)

private fun buildRubberInsets(
    startInsetMode: Int,
    startInsetValueDp: Float,
    endInsetMode: Int,
    endInsetValueDp: Float,
): DeponderRubberInsets {
    var insets = DeponderRubberInsets.none()
    insets = when (startInsetMode) {
        DeponderCoreDefaults.INSET_MODE_CONTOUR -> insets.withStartContour(startInsetValueDp)
        DeponderCoreDefaults.INSET_MODE_FIXED ->
            if (startInsetValueDp == 0f) insets.withStartNone() else insets.withStartFixed(startInsetValueDp)
        else -> insets.withStartNone()
    }
    insets = when (endInsetMode) {
        DeponderCoreDefaults.INSET_MODE_CONTOUR -> insets.withEndContour(endInsetValueDp)
        DeponderCoreDefaults.INSET_MODE_FIXED ->
            if (endInsetValueDp == 0f) insets.withEndNone() else insets.withEndFixed(endInsetValueDp)
        else -> insets.withEndNone()
    }
    return insets
}

@JsExport
public class DeponderBridgeWorld {
    private val world = SimulationWorld()

    public val viewportWidthPx: Float
        get() = world.viewportWidthPx

    public val viewportHeightPx: Float
        get() = world.viewportHeightPx

    public val planetCount: Int
        get() = world.bodies.size

    public val rubberCount: Int
        get() = world.rubbers.size

    public fun updateEnvironment(
        initScale: Float,
        maxScale: Float,
        minScale: Float,
        airDamping: Float,
        wallRepulsionDp: Float,
        wallElasticityStart: Float,
        wallElasticityTop: Float,
        wallElasticityEnd: Float,
        wallElasticityBottom: Float,
        density: Float,
        reheatSimulation: Boolean,
    ) {
        val safeMin = if (minScale.isFinite() && minScale > 0f) minScale else DeponderDefaults.Root.MIN_SCALE
        val safeMax = if (maxScale.isFinite() && maxScale >= safeMin) {
            maxScale
        } else {
            kotlin.math.max(safeMin, DeponderDefaults.Root.MAX_SCALE)
        }
        val safeInit = if (initScale.isFinite()) {
            initScale.coerceIn(safeMin, safeMax)
        } else {
            DeponderDefaults.Root.INIT_SCALE.coerceIn(safeMin, safeMax)
        }
        val safeAir = if (airDamping.isFinite() && airDamping >= 0f) airDamping else DeponderDefaults.Root.AIR_DAMPING
        val safeWallRep = if (wallRepulsionDp.isFinite()) wallRepulsionDp else DeponderDefaults.Root.WALL_REPULSION_DP
        val safeWS = if (wallElasticityStart.isFinite() && wallElasticityStart >= 0f) wallElasticityStart else DeponderDefaults.Root.WALL_ELASTICITY_START
        val safeWT = if (wallElasticityTop.isFinite() && wallElasticityTop >= 0f) wallElasticityTop else DeponderDefaults.Root.WALL_ELASTICITY_TOP
        val safeWE = if (wallElasticityEnd.isFinite() && wallElasticityEnd >= 0f) wallElasticityEnd else DeponderDefaults.Root.WALL_ELASTICITY_END
        val safeWB = if (wallElasticityBottom.isFinite() && wallElasticityBottom >= 0f) wallElasticityBottom else DeponderDefaults.Root.WALL_ELASTICITY_BOTTOM
        val env = RootPhysics(
            initScale = safeInit,
            maxScale = safeMax,
            minScale = safeMin,
            airDamping = safeAir,
            wallRepulsionDp = safeWallRep,
            wallElasticityStart = safeWS,
            wallElasticityTop = safeWT,
            wallElasticityEnd = safeWE,
            wallElasticityBottom = safeWB,
        ).toEnvironmentSpec(safeDensity(density))
        world.updateEnvironment(env, reheatSimulation = reheatSimulation)
    }

    public fun updateViewport(widthPx: Float, heightPx: Float) {
        world.updateViewport(widthPx = widthPx, heightPx = heightPx)
    }

    public fun upsertPlanet(
        id: String,
        initialX: Float,
        initialY: Float,
        mass: Float,
        repulsionRadiusDp: Float,
        elasticity: Float,
        pinned: Boolean,
        density: Float,
        scale: Float,
    ) {
        val spec = PlanetPhysics(
            mass = mass,
            repulsionRadiusDp = repulsionRadiusDp,
            elasticity = elasticity,
            pinned = pinned,
        ).toPlanetSpec(id = id, density = safeDensity(density))
        world.upsertPlanet(spec = spec, initialX = initialX, initialY = initialY, scale = scale)
    }

    public fun removePlanet(id: String, scale: Float): Boolean =
        world.removePlanet(id = id, scale = scale)

    public fun setBodySize(id: String, widthPx: Float, heightPx: Float, scale: Float) {
        world.setBodySize(id = id, widthPx = widthPx, heightPx = heightPx, scale = scale)
    }

    public fun setBodyPosition(id: String, x: Float, y: Float, scale: Float) {
        world.setBodyPosition(id = id, x = x, y = y, scale = scale)
    }

    public fun offsetBodyPosition(id: String, dx: Float, dy: Float, scale: Float) {
        world.offsetBodyPosition(id = id, dx = dx, dy = dy, scale = scale)
    }

    public fun setBodyPinned(id: String, pinned: Boolean) {
        world.setBodyPinned(id = id, pinned = pinned)
    }

    public fun setBodyPressed(id: String, pressed: Boolean) {
        world.setBodyPressed(id = id, pressed = pressed)
    }

    public fun upsertRubber(
        startId: String,
        endId: String,
        elasticity: Float,
        naturalLengthPx: Float,
        scale: Float,
    ) {
        val spec = RubberSpec(
            startId = startId,
            endId = endId,
            elasticity = elasticity,
            naturalLengthPx = naturalLengthPx,
        )
        world.upsertRubber(spec = spec, scale = scale)
    }

    public fun removeRubber(startId: String, endId: String, scale: Float): Boolean =
        world.removeRubber(key = EdgeKey(startId, endId), scale = scale)

    public fun updateAllRubbersElasticity(elasticity: Float) {
        world.updateAllRubbersElasticity(elasticity = elasticity)
    }

    public fun refreshRubberPoses(scale: Float) {
        world.refreshRubberPoses(scale = scale)
    }

    public fun unfold() {
        world.unfold()
    }

    public fun stepSync(dtSeconds: Float, scale: Float): Boolean =
        world.stepSync(dtSeconds = dtSeconds, scale = scale)

    public fun getPlanetIds(): Array<String> {
        val bodies = world.bodies
        return Array(bodies.size) { index -> bodies[index].spec.id }
    }

    public fun getPlanetState(id: String): DeponderPlanetState? {
        val body: PlanetBody = world.bodyOf(id) ?: return null
        return DeponderPlanetState(
            id = body.spec.id,
            x = body.x,
            y = body.y,
            vx = body.vx,
            vy = body.vy,
            dx = body.dx,
            dy = body.dy,
            halfWidthPx = body.halfWidthPx,
            halfHeightPx = body.halfHeightPx,
            isPressed = body.isPressed,
            pinned = body.spec.pinned,
            degree = body.degree,
        )
    }

    public fun getRubberState(
        startId: String,
        endId: String,
        startInsetMode: Int,
        startInsetValueDp: Float,
        endInsetMode: Int,
        endInsetValueDp: Float,
        density: Float,
    ): DeponderRubberState? {
        val pose: RubberPose = world.rubberOf(EdgeKey(startId, endId)) ?: return null
        val insets = buildRubberInsets(
            startInsetMode = startInsetMode,
            startInsetValueDp = startInsetValueDp,
            endInsetMode = endInsetMode,
            endInsetValueDp = endInsetValueDp,
        )
        val safeD = safeDensity(density)
        return DeponderRubberState(
            isActive = pose.isActive,
            centerX = pose.centerX,
            centerY = pose.centerY,
            centerDistance = pose.centerDistance,
            directionX = pose.directionX,
            directionY = pose.directionY,
            startContourPx = pose.startContourPx,
            endContourPx = pose.endContourPx,
            rotationDeg = pose.rotationDeg,
            scale = pose.scale,
            resolvedCenterX = pose.resolvedCenterX(insets, safeD),
            resolvedCenterY = pose.resolvedCenterY(insets, safeD),
            resolvedLength = pose.resolvedLength(insets, safeD),
            resolvedStartInsetPx = pose.resolvedStartInsetPx(insets, safeD),
            resolvedEndInsetPx = pose.resolvedEndInsetPx(insets, safeD),
        )
    }

    public fun writePlanetTransforms(out: Float32Array): Int {
        val stride = DeponderCoreDefaults.PLANET_SNAPSHOT_STRIDE
        if (out.length < stride) return 0
        val bodies = world.bodies
        val maxCount = out.length / stride
        val count = if (bodies.size < maxCount) bodies.size else maxCount
        var base = 0
        for (i in 0 until count) {
            val b = bodies[i]
            out[base] = b.x
            out[base + 1] = b.y
            out[base + 2] = b.dx
            out[base + 3] = b.dy
            out[base + 4] = b.halfWidthPx
            out[base + 5] = b.halfHeightPx
            out[base + 6] = if (b.isPressed) 1f else 0f
            base += stride
        }
        return count
    }

    public fun writeRubberPose(
        startId: String,
        endId: String,
        startInsetMode: Int,
        startInsetValueDp: Float,
        endInsetMode: Int,
        endInsetValueDp: Float,
        density: Float,
        out: Float32Array,
        offset: Int,
    ): Boolean {
        val stride = DeponderCoreDefaults.RUBBER_SNAPSHOT_STRIDE
        if (offset < 0 || offset + stride > out.length) return false
        val safeD = safeDensity(density)
        val pose = world.rubberOf(EdgeKey(startId, endId)) ?: return false
        val insets = buildRubberInsets(
            startInsetMode = startInsetMode,
            startInsetValueDp = startInsetValueDp,
            endInsetMode = endInsetMode,
            endInsetValueDp = endInsetValueDp,
        )
        out[offset] = if (pose.isActive) 1f else 0f
        out[offset + 1] = pose.centerX
        out[offset + 2] = pose.centerY
        out[offset + 3] = pose.centerDistance
        out[offset + 4] = pose.directionX
        out[offset + 5] = pose.directionY
        out[offset + 6] = pose.rotationDeg
        out[offset + 7] = pose.scale
        out[offset + 8] = pose.resolvedCenterX(insets, safeD)
        out[offset + 9] = pose.resolvedCenterY(insets, safeD)
        out[offset + 10] = pose.resolvedLength(insets, safeD)
        out[offset + 11] = pose.resolvedStartInsetPx(insets, safeD)
        out[offset + 12] = pose.resolvedEndInsetPx(insets, safeD)
        return true
    }
}
