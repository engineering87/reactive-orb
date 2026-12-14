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
    [InlineData("DELETE", "/api/resources/3", HttpStatusCode.NoContent)]
    public async Task Api_calls_are_broadcast_to_the_orb(string method, string path, HttpStatusCode expectedStatus)
    {
        var body = method is "POST" or "PUT" or "PATCH" ? new { name = "Pulsar", energy = 77 } : null;

        var (status, orbEvent) = await CallAndCaptureAsync(method, path, body);

        Assert.Equal(expectedStatus, status);
        Assert.Equal(path, orbEvent.GetProperty("HttpPath").GetString(), ignoreCase: true);
        Assert.Equal((int)expectedStatus, orbEvent.GetProperty("HttpStatusCode").GetInt32());
    }

    [Theory]
    [InlineData("POST", "/api/resources", """{"name":"  "}""")]
    [InlineData("POST", "/api/resources", """{"name":"Vega","mood":"grumpy"}""")]
    [InlineData("PUT", "/api/resources/1", """{"mood":"calm"}""")]
    [InlineData("PATCH", "/api/resources/1", """{"name":""}""")]
    [InlineData("PATCH", "/api/resources/1", """{"mood":""}""")]
    public async Task Invalid_payloads_are_rejected_and_reported_as_400(string method, string path, string json)
    {
        var (status, orbEvent) = await CallAndCaptureAsync(method, path, json);

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Equal(400, orbEvent.GetProperty("HttpStatusCode").GetInt32());
    }

    [Fact]
    public async Task Names_longer_than_the_limit_are_rejected()
    {
        var (status, _) = await CallAndCaptureAsync("POST", "/api/resources", new { name = new string('x', 65) });

        Assert.Equal(HttpStatusCode.BadRequest, status);
    }

    [Fact]
    public async Task Chaos_events_carry_the_status_actually_returned()
    {
        // The chaos endpoint returns a plain IResult: the one that most needs the status code filter.
        for (var i = 0; i < 5; i++)
        {
            var (status, orbEvent) = await CallAndCaptureAsync("POST", "/api/resources/chaos", null);

            Assert.Equal((int)status, orbEvent.GetProperty("HttpStatusCode").GetInt32());
        }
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

    /// <summary>Sends one request while listening on the hub, and returns its status and its event.</summary>
    private async Task<(HttpStatusCode Status, JsonElement Event)> CallAndCaptureAsync(string method, string path, object? body)
    {
        var events = Channel.CreateUnbounded<JsonElement>();
        await using var connection = factory.CreateHubConnection(await factory.GetTokenAsync(Ct));
        connection.On<JsonElement>("Send", e => events.Writer.TryWrite(Normalize(e)));
        await connection.StartAsync(Ct);

        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        request.Content = body switch
        {
            null => null,
            string json => new StringContent(json, System.Text.Encoding.UTF8, "application/json"),
            _ => JsonContent.Create(body),
        };

        using var response = await client.SendAsync(request, Ct);
        var orbEvent = await WaitForEventAsync(
            events.Reader,
            e => e.GetProperty("HttpMethod").GetString() == method &&
                 string.Equals(e.GetProperty("HttpPath").GetString(), path, StringComparison.OrdinalIgnoreCase));

        return (response.StatusCode, orbEvent);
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
