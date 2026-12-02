import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream
import org.gradle.api.DefaultTask
import org.gradle.api.file.ConfigurableFileCollection
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.tasks.InputFiles
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction
import org.gradle.work.DisableCachingByDefault

plugins {
    alias(libs.plugins.kotlin.multiplatform)
}

kotlin {
    explicitApi()

    js {
        outputModuleName.set("deponder-core-bridge")
        useEsModules()
        browser()
        nodejs {
            testTask {
                useMocha {
                    timeout = "10s"
                }
            }
        }
        binaries.library()
        generateTypeScriptDefinitions()
        compilerOptions {
            target.set("es2015")
        }
    }

    sourceSets {
        jsMain.dependencies {
            implementation(project(":deponder-core"))
        }
        jsTest.dependencies {
            implementation(kotlin("test"))
        }
    }
}

@DisableCachingByDefault(because = "Syncs JS(IR) ESM + .d.ts production library distribution into web/packages/core/generated")
abstract class AssembleDeponderWebCorePackageTask : DefaultTask() {

    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val productionDistFiles: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun assemble() {
        val targetDir = outputDir.get().asFile
        targetDir.deleteRecursively()
        targetDir.mkdirs()

        val sourceByName = linkedMapOf<String, File>()
        productionDistFiles.files
            .flatMap { root -> if (root.isDirectory) root.walkTopDown().filter { it.isFile }.toList() else listOf(root) }
            .filter { file ->
                file.extension == "mjs" ||
                    file.extension == "js" ||
                    file.name.endsWith(".d.ts") ||
                    file.name.endsWith(".d.mts")
            }
            .sortedBy { it.name }
            .forEach { file ->
                sourceByName[file.name] = file
            }

        val entryJsName = "deponder-core-bridge.mjs"
        val relativeImportRegex = Regex("""(?:from\s+|import\s+)['"]\./([^'"]+\.m?js)['"]""")
        val sourceMappingCommentRegex = Regex("""(?m)^//# sourceMappingURL=.*\r?\n?""")
        val reachableJs = linkedSetOf<String>()
        val queue = ArrayDeque<String>()
        if (entryJsName in sourceByName) {
            reachableJs.add(entryJsName)
            queue.add(entryJsName)
        }
        while (queue.isNotEmpty()) {
            val currentName = queue.removeFirst()
            val text = sourceByName[currentName]?.readText(Charsets.UTF_8).orEmpty()
            for (match in relativeImportRegex.findAll(text)) {
                val importedName = match.groupValues[1]
                if (importedName in sourceByName && reachableJs.add(importedName)) {
                    queue.add(importedName)
                }
            }
        }

        val copiedFiles = mutableListOf<File>()
        sourceByName.values
            .filter { src ->
                src.name.endsWith(".d.ts") ||
                    src.name.endsWith(".d.mts") ||
                    (reachableJs.isEmpty() || src.name in reachableJs)
            }
            .forEach { src ->
                val dst = File(targetDir, src.name)
                if (src.extension == "mjs" || src.extension == "js") {
                    val sanitized = sourceMappingCommentRegex
                        .replace(src.readText(Charsets.UTF_8), "")
                        .trimEnd() + "\n"
                    dst.writeText(sanitized, Charsets.UTF_8)
                } else {
                    src.copyTo(dst, overwrite = true)
                }
                copiedFiles.add(dst)
            }

        check(copiedFiles.any { it.extension == "mjs" }) {
            "Expected at least one .mjs bundle in ${targetDir.absolutePath}"
        }
        check(copiedFiles.any { it.name.endsWith(".d.ts") || it.name.endsWith(".d.mts") }) {
            "Expected at least one .d.ts file in ${targetDir.absolutePath}"
        }

        println("Assembled @cinpecan/deponder-core bridge artifacts in ${targetDir.absolutePath}:")
        copiedFiles.forEach { file ->
            val rawBytes = file.readBytes()
            val gzipBytes = ByteArrayOutputStream().use { baos ->
                GZIPOutputStream(baos).use { gz -> gz.write(rawBytes) }
                baos.toByteArray()
            }
            println("  - ${file.name}: ${rawBytes.size} B raw, ${gzipBytes.size} B gzip")
        }
    }
}

val jsBrowserProdDist = tasks.named("jsBrowserProductionLibraryDistribution")

tasks.register<AssembleDeponderWebCorePackageTask>("assembleDeponderWebCorePackage") {
    group = "build"
    description = "Builds JS(IR) ESM + .d.ts production distribution and copies it into web/packages/core/generated."
    dependsOn(jsBrowserProdDist)
    productionDistFiles.from(jsBrowserProdDist.map { it.outputs.files })
    outputDir.set(rootProject.layout.projectDirectory.dir("web/packages/core/generated"))
}
