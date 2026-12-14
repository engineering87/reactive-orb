using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace ReactiveOrb.API.Tests;

/// <summary>
/// The demo token endpoint must stay off outside Development, even when the flag is set.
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
}
