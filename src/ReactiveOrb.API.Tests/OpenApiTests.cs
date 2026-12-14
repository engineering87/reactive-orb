using System.Text.Json;

namespace ReactiveOrb.API.Tests;

/// <summary>
/// The OpenAPI document tells the front end which operations WART broadcasts.
/// </summary>
public sealed class OpenApiTests(OrbApiFactory factory) : IClassFixture<OrbApiFactory>
{
    [Fact]
    public async Task Broadcast_operations_are_marked_with_x_wart()
    {
        using var client = factory.CreateClient();
        using var document = JsonDocument.Parse(
            await client.GetStringAsync("/openapi/v1.json", TestContext.Current.CancellationToken));
        var paths = document.RootElement.GetProperty("paths");

        bool IsMarked(string path, string method) =>
            paths.GetProperty(path).GetProperty(method).TryGetProperty("x-wart", out var flag) && flag.GetBoolean();

        Assert.True(IsMarked("/api/resources", "get"));
        Assert.True(IsMarked("/api/resources", "post"));
        Assert.True(IsMarked("/api/resources/{id}", "delete"));
        Assert.True(IsMarked("/api/resources/chaos", "post"));
        Assert.False(IsMarked("/health", "get"));
        Assert.False(IsMarked("/auth/token", "post"));
    }
}
