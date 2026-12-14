using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ReactiveOrb.API.Tests;

/// <summary>
/// The demo token endpoint must stay off in a real deployment, even when the flag is set,
/// and must work out of the box in the Demo image.
/// </summary>
public sealed class DemoTokenTests
{
    [Fact]
    public async Task Demo_tokens_are_not_served_in_production()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseEnvironment("Production")
            .UseSetting("ReactiveOrb:JwtKey", "test-only-key-that-is-long-enough-for-hmac-sha256")
            .UseSetting("ReactiveOrb:DemoTokens:Enabled", "true"));
        using var client = factory.CreateClient();

        var response = await client.PostAsync("/auth/token", null, TestContext.Current.CancellationToken);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task The_demo_image_works_without_a_configured_key()
    {
        var ct = TestContext.Current.CancellationToken;
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder.UseEnvironment("Demo"));
        using var client = factory.CreateClient();

        var token = await client.PostAsync("/auth/token", null, ct);
        token.EnsureSuccessStatusCode();
        var accessToken = (await token.Content.ReadFromJsonAsync<TokenResponse>(ct))!.AccessToken;

        // The random key signs the token and validates it at the hub.
        using var negotiate = new HttpRequestMessage(HttpMethod.Post, "/ReactiveOrbHub/negotiate?negotiateVersion=1");
        negotiate.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(negotiate, ct)).StatusCode);

        // The front end reads the endpoints from the OpenAPI document.
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/openapi/v1.json", ct)).StatusCode);
    }

    [Fact]
    public async Task A_real_deployment_without_a_key_refuses_to_start()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder => builder
            .UseEnvironment("Production")
            .UseSetting("ReactiveOrb:DemoTokens:Enabled", "true"));

        var error = Assert.ThrowsAny<Exception>(() => factory.CreateClient());
        Assert.Contains("JwtKey", error.ToString());
    }

    private sealed record TokenResponse(string AccessToken, DateTimeOffset ExpiresAt);
}
