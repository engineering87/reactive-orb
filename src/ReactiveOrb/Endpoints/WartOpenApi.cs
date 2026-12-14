// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE for details)
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;
using WART_Core.Filters;
using WART_Core.Middleware;

namespace ReactiveOrb.API.Endpoints;

/// <summary>
/// Publishes in the OpenAPI document which operations WART broadcasts, so the front end
/// can draw exactly those endpoints around the service.
/// </summary>
public static class WartOpenApi
{
    /// <summary>The OpenAPI extension set to <c>true</c> on broadcast operations.</summary>
    public const string Extension = "x-wart";

    /// <summary>Endpoint metadata that marks an endpoint as broadcast by WART.</summary>
    public sealed class BroadcastMetadata
    {
        internal static readonly BroadcastMetadata Instance = new();
    }

    /// <summary>
    /// Wires every endpoint of the group to WART with <c>UseWart()</c>, and marks them so the
    /// OpenAPI document says so.
    /// </summary>
    public static RouteGroupBuilder BroadcastWithWart(this RouteGroupBuilder group) =>
        group.UseWart().WithMetadata(BroadcastMetadata.Instance);

    /// <summary>Adds the <c>x-wart</c> extension to the operations of broadcast endpoints.</summary>
    public static OpenApiOptions AddWartExtension(this OpenApiOptions options) =>
        options.AddOperationTransformer((operation, context, _) =>
        {
            var metadata = context.Description.ActionDescriptor.EndpointMetadata;
            if (metadata.OfType<BroadcastMetadata>().Any() && !metadata.OfType<ExcludeWartAttribute>().Any())
            {
                operation.Extensions ??= new Dictionary<string, IOpenApiExtension>();
                operation.Extensions[Extension] = new JsonNodeExtension(JsonValue.Create(true));
            }

            return Task.CompletedTask;
        });
}
