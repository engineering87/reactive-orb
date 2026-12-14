// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE.txt for details)
using System.Collections.Concurrent;
using ReactiveOrb.API.Models;

namespace ReactiveOrb.API.Services;

/// <summary>
/// Thread-safe in-memory store for <see cref="OrbResource"/> items.
/// </summary>
public sealed class ResourceStore
{
    private static readonly string[] Moods = ["calm", "curious", "excited", "playful", "dreamy"];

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

    public OrbResource Create(OrbResourceInput input)
    {
        var id = Interlocked.Increment(ref _nextId);
        var resource = new OrbResource(id, input.Name.Trim(), NormalizeMood(input.Mood, id), ClampEnergy(input.Energy), _time.GetUtcNow());
        _items[id] = resource;
        return resource;
    }

    public OrbResource? Replace(int id, OrbResourceInput input)
    {
        if (!_items.ContainsKey(id))
        {
            return null;
        }

        var resource = new OrbResource(id, input.Name.Trim(), NormalizeMood(input.Mood, id), ClampEnergy(input.Energy), _time.GetUtcNow());
        _items[id] = resource;
        return resource;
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

    private void Seed(string name, string mood, int energy) => Create(new OrbResourceInput(name, mood, energy));

    private static string NormalizeMood(string? mood, int seed) =>
        string.IsNullOrWhiteSpace(mood) ? Moods[seed % Moods.Length] : mood.Trim().ToLowerInvariant();

    private static int ClampEnergy(int? energy) => Math.Clamp(energy ?? Random.Shared.Next(10, 100), 0, 100);
}
