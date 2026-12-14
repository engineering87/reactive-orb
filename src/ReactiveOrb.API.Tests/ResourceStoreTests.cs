using ReactiveOrb.API.Models;
using ReactiveOrb.API.Services;

namespace ReactiveOrb.API.Tests;

public sealed class ResourceStoreTests
{
    private readonly ResourceStore _store = new(TimeProvider.System);

    [Fact]
    public void Starts_with_seed_data() => Assert.Equal(3, _store.GetAll().Count);

    [Fact]
    public void Create_assigns_increasing_ids_and_clamps_energy()
    {
        var a = _store.Create(new OrbResourceInput("  Vega ", "CALM", 250))!;
        var b = _store.Create(new OrbResourceInput("Rigel", null, -5))!;

        Assert.True(b.Id > a.Id);
        Assert.Equal("Vega", a.Name);
        Assert.Equal("calm", a.Mood);
        Assert.Equal(100, a.Energy);
        Assert.Equal(0, b.Energy);
        Assert.False(string.IsNullOrEmpty(b.Mood));
    }

    [Fact]
    public void Patch_only_changes_the_given_fields()
    {
        var original = _store.Get(1)!;

        var patched = _store.Patch(1, new OrbResourcePatch(null, null, 5))!;

        Assert.Equal(original.Name, patched.Name);
        Assert.Equal(original.Mood, patched.Mood);
        Assert.Equal(5, patched.Energy);
    }

    [Fact]
    public void Missing_ids_return_null_or_false()
    {
        Assert.Null(_store.Get(404));
        Assert.Null(_store.Replace(404, new OrbResourceInput("x", null, null)));
        Assert.Null(_store.Patch(404, new OrbResourcePatch("x", null, null)));
        Assert.False(_store.Delete(404));
    }

    [Fact]
    public void Delete_removes_the_resource()
    {
        Assert.True(_store.Delete(2));
        Assert.Null(_store.Get(2));
    }

    [Fact]
    public void Create_refuses_new_items_once_the_store_is_full()
    {
        while (_store.GetAll().Count < ResourceStore.Capacity)
        {
            Assert.NotNull(_store.Create(new OrbResourceInput("Filler", null, null)));
        }

        Assert.Null(_store.Create(new OrbResourceInput("One too many", null, null)));
    }

    [Fact]
    public void Replace_never_brings_back_a_deleted_resource()
    {
        Parallel.For(0, 200, _ =>
        {
            var id = _store.Create(new OrbResourceInput("Racer", null, null))!.Id;
            Parallel.Invoke(
                () => _store.Delete(id),
                () => _store.Replace(id, new OrbResourceInput("Back", null, null)));
            Assert.Null(_store.Get(id));
        });
    }

    [Theory]
    [InlineData("calm", true)]
    [InlineData(" Dreamy ", true)]
    [InlineData("grumpy", false)]
    public void Known_moods_are_recognised(string mood, bool known) => Assert.Equal(known, ResourceStore.IsKnownMood(mood));
}
