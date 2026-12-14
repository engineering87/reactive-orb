// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE for details)
using System.Collections.Concurrent;
using ReactiveOrb.API.Models;

namespace ReactiveOrb.API.Services;

/// <summary>
/// Thread-safe in-memory store for <see cref="OrbResource"/> items.
/// </summary>
public sealed class ResourceStore
{
    /// <summary>Longest name accepted for a resource.</summary>
    public const int NameMaxLength = 64;

    /// <summary>How many resources the store keeps at most, so a client in a loop cannot exhaust memory.</summary>
    public const int Capacity = 500;

    /// <summary>The moods a resource can have.</summary>
    public static readonly IReadOnlyList<string> Moods = ["calm", "curious", "excited", "playful", "dreamy"];

    private readonly ConcurrentDictionary<int, OrbResource> _items = new();
    private readonly TimeProvider _time;
    private int _nextId;

    public ResourceStore(TimeProvider time)
    {
        _time = time;
        Seed("Aurora", "dreamy", 42);
        Seed("Nebula", "curious", 67);
        Seed("Quasar", "excited", 88);
    }

    public IReadOnlyList<OrbResource> GetAll() => [.. _items.Values.OrderBy(r => r.Id)];

    public OrbResource? Get(int id) => _items.GetValueOrDefault(id);

    /// <summary>Whether <paramref name="mood"/> is one of <see cref="Moods"/>, ignoring case and spaces.</summary>
    public static bool IsKnownMood(string mood) => Moods.Contains(mood.Trim().ToLowerInvariant());

    /// <summary>Creates a resource, or returns <c>null</c> when the store is full.</summary>
    public OrbResource? Create(OrbResourceInput input)
    {
        if (_items.Count >= Capacity)
        {
            return null;
        }

        var id = Interlocked.Increment(ref _nextId);
        var resource = new OrbResource(id, input.Name.Trim(), NormalizeMood(input.Mood, id), ClampEnergy(input.Energy), _time.GetUtcNow());
        _items[id] = resource;
        return resource;
    }

    public OrbResource? Replace(int id, OrbResourceInput input)
    {
        var resource = new OrbResource(id, input.Name.Trim(), NormalizeMood(input.Mood, id), ClampEnergy(input.Energy), _time.GetUtcNow());

        // Swap only the version we read: a resource deleted in the meantime must stay deleted.
        while (_items.TryGetValue(id, out var current))
        {
            if (_items.TryUpdate(id, resource, current))
            {
                return resource;
            }
        }

        return null;
    }

    public OrbResource? Patch(int id, OrbResourcePatch patch)
    {
        while (_items.TryGetValue(id, out var current))
        {
            var updated = current with
            {
                Name = string.IsNullOrWhiteSpace(patch.Name) ? current.Name : patch.Name.Trim(),
                Mood = patch.Mood is null ? current.Mood : NormalizeMood(patch.Mood, id),
                Energy = patch.Energy is null ? current.Energy : ClampEnergy(patch.Energy),
                UpdatedAt = _time.GetUtcNow(),
            };

            if (_items.TryUpdate(id, updated, current))
            {
                return updated;
            }
        }

        return null;
    }

    public bool Delete(int id) => _items.TryRemove(id, out _);

    private void Seed(string name, string mood, int energy) => _ = Create(new OrbResourceInput(name, mood, energy));

    private static string NormalizeMood(string? mood, int seed) =>
        string.IsNullOrWhiteSpace(mood) ? Moods[seed % Moods.Count] : mood.Trim().ToLowerInvariant();

    private static int ClampEnergy(int? energy) => Math.Clamp(energy ?? Random.Shared.Next(10, 100), 0, 100);
}
