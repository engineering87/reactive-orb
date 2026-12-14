// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE for details)
using Microsoft.AspNetCore.Http.HttpResults;
using ReactiveOrb.API.Models;
using ReactiveOrb.API.Services;
using WART_Core.Middleware;

namespace ReactiveOrb.API.Endpoints;

/// <summary>
/// Minimal API endpoints of the demo. The whole group is wired to WART with
/// <c>UseWart()</c>, so every call becomes a SignalR event for the orb.
/// </summary>
public static class ResourceEndpoints
{
    private static readonly int[] ChaosStatusCodes =
    [
        StatusCodes.Status200OK,
        StatusCodes.Status202Accepted,
        StatusCodes.Status400BadRequest,
        StatusCodes.Status404NotFound,
        StatusCodes.Status409Conflict,
        StatusCodes.Status429TooManyRequests,
        StatusCodes.Status500InternalServerError,
        StatusCodes.Status503ServiceUnavailable,
    ];

    public static IEndpointRouteBuilder MapResourceEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/resources")
            .WithTags("Resources")
            .UseWart()
            .AddEndpointFilter<StatusCodePropagationFilter>();

        group.MapGet("/", GetAll)
            .WithName("ListResources")
            .WithSummary("Lists every resource.");

        group.MapGet("/{id:int}", GetById)
            .WithName("GetResource")
            .WithSummary("Gets a resource by id (404 when missing).");

        group.MapPost("/", Create)
            .WithName("CreateResource")
            .WithSummary("Creates a resource.");

        group.MapPut("/{id:int}", Replace)
            .WithName("ReplaceResource")
            .WithSummary("Replaces a resource.");

        group.MapPatch("/{id:int}", Patch)
            .WithName("PatchResource")
            .WithSummary("Partially updates a resource.");

        group.MapDelete("/{id:int}", Delete)
            .WithName("DeleteResource")
            .WithSummary("Deletes a resource.");

        group.MapPost("/chaos", Chaos)
            .WithName("Chaos")
            .WithSummary("Answers with a random status code, to see how the orb reacts to errors.");

        return app;
    }

    internal static Ok<IReadOnlyList<OrbResource>> GetAll(ResourceStore store) => TypedResults.Ok(store.GetAll());

    internal static Results<Ok<OrbResource>, NotFound> GetById(int id, ResourceStore store) =>
        store.Get(id) is { } resource ? TypedResults.Ok(resource) : TypedResults.NotFound();

    internal static Results<Created<OrbResource>, ValidationProblem, ProblemHttpResult> Create(OrbResourceInput input, ResourceStore store)
    {
        if (Validate(input.Name, input.Mood, nameRequired: true) is { } problem)
        {
            return problem;
        }

        return store.Create(input) is { } resource
            ? TypedResults.Created($"/api/resources/{resource.Id}", resource)
            : TypedResults.Problem(
                statusCode: StatusCodes.Status409Conflict,
                title: "The store is full",
                detail: $"The demo keeps at most {ResourceStore.Capacity} resources. Delete some first.");
    }

    internal static Results<Ok<OrbResource>, NotFound, ValidationProblem> Replace(int id, OrbResourceInput input, ResourceStore store)
    {
        if (Validate(input.Name, input.Mood, nameRequired: true) is { } problem)
        {
            return problem;
        }

        return store.Replace(id, input) is { } resource ? TypedResults.Ok(resource) : TypedResults.NotFound();
    }

    internal static Results<Ok<OrbResource>, NotFound, ValidationProblem> Patch(int id, OrbResourcePatch patch, ResourceStore store)
    {
        if (Validate(patch.Name, patch.Mood, nameRequired: false) is { } problem)
        {
            return problem;
        }

        return store.Patch(id, patch) is { } resource ? TypedResults.Ok(resource) : TypedResults.NotFound();
    }

    internal static Results<NoContent, NotFound> Delete(int id, ResourceStore store) =>
        store.Delete(id) ? TypedResults.NoContent() : TypedResults.NotFound();

    internal static IResult Chaos()
    {
        var status = ChaosStatusCodes[Random.Shared.Next(ChaosStatusCodes.Length)];
        return status < 400
            ? TypedResults.Json(new { status, message = "The orb survived." }, statusCode: status)
            : TypedResults.Problem(statusCode: status, title: "Chaos happened", detail: "A random failure generated on purpose.");
    }

    /// <summary>
    /// Checks a name and a mood. <paramref name="nameRequired"/> is true for POST and PUT, false for PATCH,
    /// where both fields may be omitted but not sent blank.
    /// </summary>
    private static ValidationProblem? Validate(string? name, string? mood, bool nameRequired)
    {
        var errors = new Dictionary<string, string[]>();

        if (name is null ? nameRequired : string.IsNullOrWhiteSpace(name))
        {
            errors["name"] = ["The name is required."];
        }
        else if (name?.Trim().Length > ResourceStore.NameMaxLength)
        {
            errors["name"] = [$"The name can be at most {ResourceStore.NameMaxLength} characters long."];
        }

        // Creating or replacing: a blank mood means "pick one". Patching: a blank mood is a mistake.
        var moodGiven = nameRequired ? !string.IsNullOrWhiteSpace(mood) : mood is not null;
        if (moodGiven && !ResourceStore.IsKnownMood(mood!))
        {
            errors["mood"] = [$"The mood must be one of: {string.Join(", ", ResourceStore.Moods)}."];
        }

        return errors.Count > 0 ? TypedResults.ValidationProblem(errors) : null;
    }
}
