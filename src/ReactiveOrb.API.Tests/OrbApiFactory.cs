using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;

namespace ReactiveOrb.API.Tests;

/// <summary>
/// Hosts the API in memory, with the Development settings (demo tokens on).
/// </summary>
public sealed class OrbApiFactory : WebApplicationFactory<Program>
{
    public const string HubPath = "/ReactiveOrbHub";

    protected override void ConfigureWebHost(IWebHostBuilder builder) => builder.UseEnvironment("Development");

    public async Task<string> GetTokenAsync(CancellationToken cancellationToken)
    {
        using var client = CreateClient();
        var response = await client.PostAsync("/auth/token", null, cancellationToken);
        response.EnsureSuccessStatusCode();
        var token = await response.Content.ReadFromJsonAsync<TokenResponse>(cancellationToken);
        return token!.AccessToken;
    }

    public HubConnection CreateHubConnection(string? token) =>
        new HubConnectionBuilder()
            .WithUrl(new Uri(Server.BaseAddress, HubPath), options =>
            {
                // The in-memory test server does not support WebSockets through a handler.
                options.Transports = HttpTransportType.LongPolling;
                options.HttpMessageHandlerFactory = _ => Server.CreateHandler();
                if (token is not null)
                {
                    options.AccessTokenProvider = () => Task.FromResult<string?>(token);
                }
            })
            .Build();

    private sealed record TokenResponse(string AccessToken, DateTimeOffset ExpiresAt);
}
