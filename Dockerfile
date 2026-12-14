# ReactiveOrb in one image: the API serves the built front end on the same origin.
#   docker compose up --build      then open http://localhost:8080

# 1. Front end: type-check and build the static bundle.
FROM node:24-slim AS web
WORKDIR /web
COPY src/ReactiveOrb.Sphere/package.json src/ReactiveOrb.Sphere/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY src/ReactiveOrb.Sphere/ ./
RUN npm run build

# 2. API: restore first, so the packages stay cached while the code changes.
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY global.json ./
COPY src/ReactiveOrb/ReactiveOrb.API.csproj src/ReactiveOrb/
RUN dotnet restore src/ReactiveOrb/ReactiveOrb.API.csproj
COPY src/ReactiveOrb/ src/ReactiveOrb/
RUN dotnet publish src/ReactiveOrb/ReactiveOrb.API.csproj -c Release -o /app --no-restore

# 3. Runtime: ASP.NET Core only, as the non-root user of the base image.
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /app ./
COPY --from=web /web/dist ./wwwroot
# "Demo": a self-contained showcase with demo tokens and a random signing key per run.
# Set ASPNETCORE_ENVIRONMENT=Production and ReactiveOrb__JwtKey for a real deployment.
ENV ASPNETCORE_ENVIRONMENT=Demo \
    ASPNETCORE_HTTP_PORTS=8080
# GET /health answers 200 for orchestrators (the base image has no curl for a HEALTHCHECK).
EXPOSE 8080
USER app
ENTRYPOINT ["dotnet", "ReactiveOrb.API.dll"]
