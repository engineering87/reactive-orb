// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE for details)
using System.Security.Cryptography;
using ReactiveOrb.API.Endpoints;
using ReactiveOrb.API.Services;
using Scalar.AspNetCore;
using WART_Core.Enum;
using WART_Core.Middleware;

const string CorsPolicy = "OrbClients";

var builder = WebApplication.CreateBuilder(args);

// "Demo" is the environment of the container image: a self-contained showcase, like Development
// but built for Release. Anything else is treated as a real deployment.
var isShowcase = builder.Environment.IsDevelopment() || builder.Environment.IsEnvironment("Demo");

var settings = builder.Configuration.GetSection("ReactiveOrb");
var hubName = settings["HubName"] ?? "ReactiveOrbHub";
var allowedOrigins = settings.GetSection("AllowedOrigins").Get<string[]>() ?? [];
var demoTokensEnabled = settings.GetValue<bool>("DemoTokens:Enabled");
var jwtKey = settings["JwtKey"];

if (string.IsNullOrWhiteSpace(jwtKey) && isShowcase && demoTokensEnabled)
{
    // The tokens are issued and checked by this process only: a random key per run is enough,
    // and nobody can forge tokens from a key committed to the repository.
    jwtKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
}

if (string.IsNullOrWhiteSpace(jwtKey))
{
    throw new InvalidOperationException(
        "ReactiveOrb:JwtKey is missing. Set a key of at least 32 bytes, for example with " +
        "'dotnet user-secrets set ReactiveOrb:JwtKey <key>' or the ReactiveOrb__JwtKey environment variable.");
}

builder.Services.AddOpenApi(options => options.AddWartExtension());
builder.Services.AddProblemDetails();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ResourceStore>();
builder.Services.AddSingleton(sp => new DemoTokenService(jwtKey, sp.GetRequiredService<TimeProvider>()));

// WART: forwards every API call to a JWT-protected SignalR hub the orb listens to.
builder.Services.AddWartMiddleware(HubType.JwtAuthentication, jwtKey);

// SignalR sends credentials, so the origins must be listed explicitly (no AllowAnyOrigin).
builder.Services.AddCors(options => options.AddPolicy(CorsPolicy, policy => policy
    .WithOrigins(allowedOrigins)
    .AllowAnyMethod()
    .AllowAnyHeader()
    .AllowCredentials()));

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

if (isShowcase)
{
    app.MapOpenApi();
    app.MapScalarApiReference(options => options.WithTitle("ReactiveOrb API"));
}

app.UseCors(CorsPolicy);

// The built front end, when it ships with the API (the container image does): same origin,
// so neither CORS nor a separate web server is needed.
if (app.Environment.WebRootFileProvider.GetFileInfo("index.html").Exists)
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
}

app.MapGet("/health", () => TypedResults.Ok(new { status = "healthy", hub = $"/{hubName}" }))
    .WithTags("System")
    .ExcludeFromWart();

// Demo tokens are only served by a showcase (Development or the Demo image), whatever the configuration says.
if (demoTokensEnabled && isShowcase)
{
    // Stands in for a real identity provider: hands out short-lived viewer tokens for the hub.
    app.MapPost("/auth/token", (DemoTokenService tokens) => TypedResults.Ok(tokens.Issue("orb-viewer")))
        .WithTags("System")
        .WithSummary("Issues a short-lived demo token for the SignalR hub.")
        .ExcludeFromWart();
}

app.MapResourceEndpoints();

// Maps the JWT-protected WART hub the frontend connects to.
app.UseWartMiddleware(hubName, HubType.JwtAuthentication);

app.Run();

/// <summary>Entry point, exposed for the integration tests.</summary>
public partial class Program;
