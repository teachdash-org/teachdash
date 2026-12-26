FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY gradlew settings.gradle.kts build.gradle.kts ./
COPY gradle gradle
RUN ./gradlew --no-daemon dependencies > /dev/null
COPY src src
RUN ./gradlew --no-daemon bootJar -x test

# The runtime part must stay the same in Dockerfile.ci, except for where the jar comes from.
FROM eclipse-temurin:25-jre
RUN printf 'Acquire::Retries "5";\n' > /etc/apt/apt.conf.d/80-retries \
 && apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*
RUN groupadd --system --gid 10001 teachdash \
 && useradd --system --no-create-home --uid 10001 --gid 10001 teachdash \
 && mkdir -p /data/media /data/imports \
 && chown teachdash:teachdash /data/media /data/imports
WORKDIR /app
COPY --from=build /app/build/libs/*.jar app.jar
USER teachdash
EXPOSE 8080
# The backend's heap leaves room on the same host for the render process of a PDF import (docs/deployment.md)
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=40", "-Djava.awt.headless=true", "-jar", "app.jar"]
