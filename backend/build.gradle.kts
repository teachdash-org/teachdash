plugins {
	java
	id("org.springframework.boot") version "4.1.2"
	id("io.spring.dependency-management") version "1.1.7"
	id("com.diffplug.spotless") version "8.12.0"
}

group = "com.teachdash"
version = "0.0.1-SNAPSHOT"

java {
	sourceCompatibility = JavaVersion.VERSION_25
	targetCompatibility = JavaVersion.VERSION_25
}

tasks.withType<JavaCompile> {
	options.release = 25
}

val mockitoAgent = configurations.create("mockitoAgent") {
	isTransitive = false
}

repositories {
	mavenCentral()
}

dependencies {
	implementation("org.springframework.boot:spring-boot-starter-actuator")
	implementation("org.springframework.boot:spring-boot-starter-data-jdbc")
	implementation("org.springframework.boot:spring-boot-starter-flyway")
	implementation("org.springframework.boot:spring-boot-starter-mail")
	implementation("org.springframework.boot:spring-boot-starter-security")
	implementation("org.springframework.boot:spring-boot-starter-session-jdbc")
	implementation("org.springframework.boot:spring-boot-starter-validation")
	implementation("org.springframework.boot:spring-boot-starter-webmvc")
	implementation("org.flywaydb:flyway-database-postgresql")
	// PDF import (#548): the pages are drawn by PDFBox; the two codecs decode JBIG2 and JPEG 2000 images in a PDF.
	implementation("org.apache.pdfbox:pdfbox:3.0.8")
	runtimeOnly("org.apache.pdfbox:jbig2-imageio:3.0.5")
	runtimeOnly("com.github.jai-imageio:jai-imageio-jpeg2000:1.4.0")
	implementation("org.postgresql:postgresql")
	testImplementation("org.springframework.boot:spring-boot-starter-actuator-test")
	testImplementation("org.springframework.boot:spring-boot-starter-data-jdbc-test")
	testImplementation("org.springframework.boot:spring-boot-starter-flyway-test")
	testImplementation("org.springframework.boot:spring-boot-starter-security-test")
	testImplementation("org.springframework.boot:spring-boot-starter-session-jdbc-test")
	testImplementation("org.springframework.boot:spring-boot-starter-validation-test")
	testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
	testImplementation("org.springframework.boot:spring-boot-testcontainers")
	testImplementation("org.testcontainers:testcontainers-junit-jupiter")
	testImplementation("org.testcontainers:testcontainers-postgresql")
	testImplementation("io.rest-assured:rest-assured:6.0.0")
	testImplementation("com.icegreen:greenmail-junit5:2.1.18") {
		exclude(group = "junit", module = "junit")
	}
	mockitoAgent("org.mockito:mockito-core")
	testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

tasks.withType<Test>().configureEach {
	useJUnitPlatform()
	// One test starts the render process from the packaged application jar, as production does.
	val bootJar = tasks.named<org.springframework.boot.gradle.tasks.bundling.BootJar>("bootJar")
	dependsOn(bootJar)
	systemProperty("teachdash.test.boot-jar", bootJar.get().archiveFile.get().asFile.absolutePath)
	// PDFBox caches its scan of the system fonts here, not in the home directory.
	systemProperty("pdfbox.fontcache", layout.buildDirectory.get().asFile.absolutePath)
	maxParallelForks = (Runtime.getRuntime().availableProcessors() * 6 / 10).coerceAtLeast(2)
	// Up to 32 cached Spring contexts live in one JVM; with the default of 512m it mostly collects garbage.
	maxHeapSize = "1g"
	// The JVMs live for minutes: the optimising compiler costs more processor time than it saves.
	jvmArgs("-XX:TieredStopAtLevel=1", "-XX:+UseSerialGC", "-javaagent:${mockitoAgent.asPath}")
	// Colima: Ryuk cannot mount the host socket path; harmless elsewhere
	if (System.getenv("TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE") == null) {
		environment("TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE", "/var/run/docker.sock")
	}
	// -PtestShard=<i>/<n>: run only the classes of shard i (CI splits the suite over n runners).
	// The shard of a class is floorMod(String.hashCode of its top-level class name, n) + 1;
	// String.hashCode is fixed by the Java specification, so it is the same on every JVM and
	// platform. Nested and inner classes follow their outer class.
	val shardProperty = providers.gradleProperty("testShard").orNull
	if (shardProperty != null) {
		val match = Regex("^([1-9][0-9]*)/([1-9][0-9]*)$").matchEntire(shardProperty)
		val shardIndex = match?.groupValues?.get(1)?.toIntOrNull()
		val shardCount = match?.groupValues?.get(2)?.toIntOrNull()
		if (shardIndex == null || shardCount == null || shardIndex > shardCount) {
			throw GradleException("testShard must look like <i>/<n> with 1 <= i <= n, for example 1/3; got '$shardProperty'")
		}
		include { element ->
			if (element.isDirectory) {
				true
			} else {
				val topLevel = element.relativePath.pathString.removeSuffix(".class").substringBefore('$').replace('/', '.')
				Math.floorMod(topLevel.hashCode(), shardCount) + 1 == shardIndex
			}
		}
	}
}

// llmCheck asks a real model (see "Test runs" in openspec/workflow.md): run by hand, never part of test, build or CI.
tasks.test {
	useJUnitPlatform { excludeTags("llm") }
}

tasks.register<Test>("llmCheck") {
	description = "Runs translation and import against a real model and prints the passes per case"
	group = "verification"
	testClassesDirs = sourceSets.test.get().output.classesDirs
	classpath = sourceSets.test.get().runtimeClasspath
	useJUnitPlatform { includeTags("llm") }
	maxParallelForks = 1
	systemProperty("teachdash.llmCheck", "true")
	outputs.upToDateWhen { false }
	testLogging {
		showStandardStreams = true
		exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
	}
}

spotless {
	java {
		target("src/main/**/*.java", "src/test/**/*.java")
		eclipse("4.41").configFile("config/eclipse-formatter.xml")
	}
}

// CI resolves every test dependency with retries before the Test step.
tasks.register("resolveTestDependencies") {
	val classpath: FileCollection = configurations.testRuntimeClasspath.get()
	doLast {
		classpath.files
	}
}
