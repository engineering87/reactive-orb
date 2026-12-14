using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Threading.Channels;
using Microsoft.AspNetCore.SignalR.Client;

namespace ReactiveOrb.API.Tests;

/// <summary>
/// End-to-end checks: API calls must reach the orb as WART events over SignalR.
/// </summary>
public sealed class OrbEventsTests(OrbApiFactory factory) : IClassFixture<OrbApiFactory>
{
    private static readonly TimeSpan EventTimeout = TimeSpan.FromSeconds(10);

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    [Fact]
    public async Task Hub_rejects_connections_without_a_token()
    {
        await using var connection = factory.CreateHubConnection(token: null);

        await Assert.ThrowsAnyAsync<HttpRequestException>(() => connection.StartAsync(Ct));
    }

    [Theory]
    [InlineData("POST", "/api/resources", HttpStatusCode.Created)]
    [InlineData("GET", "/api/resources/1", HttpStatusCode.OK)]
    [InlineData("GET", "/api/resources/999", HttpStatusCode.NotFound)]
    [InlineData("PATCH", "/api/resources/2", HttpStatusCode.OK)]
    [InlineData("PUT", "/api/resources/999", HttpStatusCode.NotFound)]
    public async Task Api_calls_are_broadcast_to_the_orb(string method, string path, HttpStatusCode expectedStatus)
    {
        var events = Channel.CreateUnbounded<JsonElement>();
        await using var connection = factory.CreateHubConnection(await factory.GetTokenAsync(Ct));
        connection.On<JsonElement>("Send", e => events.Writer.TryWrite(Normalize(e)));
        await connection.StartAsync(Ct);

        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        if (method is "POST" or "PUT" or "PATCH")
        {
            request.Content = JsonContent.Create(new { name = "Pulsar", energy = 77 });
        }

        var response = await client.SendAsync(request, Ct);
        Assert.Equal(expectedStatus, response.StatusCode);

        var orbEvent = await WaitForEventAsync(events.Reader, e => e.GetProperty("HttpMethod").GetString() == method);

        Assert.Equal(path, orbEvent.GetProperty("HttpPath").GetString(), ignoreCase: true);
        Assert.Equal((int)expectedStatus, orbEvent.GetProperty("HttpStatusCode").GetInt32());
    }

    [Fact]
    public async Task System_endpoints_are_not_broadcast()
    {
        var events = Channel.CreateUnbounded<JsonElement>();
        await using var connection = factory.CreateHubConnection(await factory.GetTokenAsync(Ct));
        connection.On<JsonElement>("Send", e => events.Writer.TryWrite(Normalize(e)));
        await connection.StartAsync(Ct);

        using var client = factory.CreateClient();
        (await client.GetAsync("/health", Ct)).EnsureSuccessStatusCode();
        // A broadcast call afterwards proves the pipeline is flowing: it must be the first event we see.
        (await client.GetAsync("/api/resources", Ct)).EnsureSuccessStatusCode();

        var first = await WaitForEventAsync(events.Reader, _ => true);
        Assert.Equal("/api/resources", first.GetProperty("HttpPath").GetString());
    }

    private static async Task<JsonElement> WaitForEventAsync(ChannelReader<JsonElement> reader, Func<JsonElement, bool> match)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(Ct);
        timeout.CancelAfter(EventTimeout);

        await foreach (var item in reader.ReadAllAsync(timeout.Token))
        {
            if (match(item))
            {
                return item;
            }
        }

        throw new TimeoutException("No matching WART event was received.");
    }

    /// <summary>WART sends the event as a JSON string: unwrap it into an object.</summary>
    private static JsonElement Normalize(JsonElement element) =>
        element.ValueKind == JsonValueKind.String
            ? JsonDocument.Parse(element.GetString()!).RootElement.Clone()
            : element.Clone();
}
