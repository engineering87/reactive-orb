// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE.txt for details)
namespace ReactiveOrb.API.Models;

/// <summary>
/// A tiny demo resource. Every call that touches it is broadcast by WART
/// to the orb, which reacts to the HTTP method and the status code.
/// </summary>
public sealed record OrbResource(int Id, string Name, string Mood, int Energy, DateTimeOffset UpdatedAt);

/// <summary>
/// Payload used to create or replace a resource.
/// </summary>
public sealed record OrbResourceInput(string Name, string? Mood, int? Energy);

/// <summary>
/// Payload used to partially update a resource.
/// </summary>
public sealed record OrbResourcePatch(string? Name, string? Mood, int? Energy);
