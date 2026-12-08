using QuotesApi.Models;
using FluentAssertions;
using Xunit;

namespace Tests.Domain;

public class CollectionTests
{
    /// <summary>
    ///  I am adding three tests for Name as I have mentioned 3 conditions in code. 
    ///  The tests cover empty name, name less than 3 characters, and name greater than 80 characters.
    /// </summary>
    [Fact]
    public void EmptyName_ShouldThrow()
    {
        Action act = () => new Collection("", "user1");

        act.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void NameGreaterThan80Chars_ShouldThrow()
    {
        string name = new string('a', 81);
        Action act = () => new Collection(name, "user1");

        act.Should().Throw<ArgumentException>();
    }
    
    [Fact]
    public void NameLessThan3Chars_ShouldThrow()
    {
        Action act = () => new Collection("ab", "user1");

        act.Should().Throw<ArgumentException>();
    }
    [Fact]
    public void Adding51stItem_ShouldThrow()
    {
        var collection = new Collection("My Quotes", "user1");
        var clock = new FakeClock();

        for (int i = 1; i <= 50; i++)
            collection.AddItem(i, clock);

        Action act = () => collection.AddItem(51, clock);
        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void DuplicateQuoteId_ShouldThrow()
    {
        var collection = new Collection("My Quotes", "user1");
        var clock = new FakeClock();

        collection.AddItem(1, clock);

        Action act = () => collection.AddItem(1, clock);
        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void RemovingNonExistentItem_ShouldThrow()
    {
        var collection = new Collection("My Quotes", "user1");

        Action act = () => collection.RemoveItem(1);

        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void AddingThenRemoving_ShouldLeaveZeroItems()
    {
        var collection = new Collection("My Quotes", "user1");

        collection.AddItem(1, new FakeClock());
        collection.RemoveItem(1);

        collection.Items.Should().BeEmpty();
    }
}