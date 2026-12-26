# The whole site in one container: the backend also serves the web app.
FROM node:22-slim AS web
WORKDIR /web
COPY cvfit-web/package.json cvfit-web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY cvfit-web/ ./
RUN npx ng build

FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /api
COPY cvfit-backend/pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY cvfit-backend/src ./src
COPY --from=web /web/dist/cvfit-web/browser ./src/main/resources/static
# Tests run in CI
RUN mvn -B -q package -DskipTests \
 && java -Djarmode=tools -jar target/cvfit-backend-*.jar extract --destination /out \
 && mv /out/cvfit-backend-*.jar /out/app.jar

FROM eclipse-temurin:21-jre
RUN useradd --system --no-create-home cvfit
WORKDIR /app
COPY --from=api /out ./
ENV SPRING_PROFILES_ACTIVE=prod
# Saves the loaded classes, so the site wakes up faster
RUN java -XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh -jar app.jar > /dev/null
USER cvfit
# Sized for 512 MB of memory and a small CPU
ENV JAVA_TOOL_OPTIONS="-XX:SharedArchiveFile=/app/app.jsa -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:MaxRAMPercentage=45 -Xss512k -XX:+ExitOnOutOfMemoryError"
EXPOSE 8080
CMD ["java", "-jar", "app.jar"]
