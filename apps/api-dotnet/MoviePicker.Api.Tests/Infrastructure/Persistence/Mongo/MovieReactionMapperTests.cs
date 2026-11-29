using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.Mongo;

public sealed class MovieReactionMapperTests
{
    [Theory]
    [InlineData(MovieReactionKind.Love, "love")]
    [InlineData(MovieReactionKind.Scared, "scared")]
    [InlineData(MovieReactionKind.Unsure, "unsure")]
    public void StoredName_IsTheCamelCaseNameReadBackAsTheSameReaction(MovieReactionKind reaction, string stored)
    {
        Assert.Equal(stored, MovieReactionMapper.ToStored(reaction));

        var read = MovieReactionMapper.ToDomain([new MovieReactionDocument { Reaction = stored }]);

        Assert.Equal(reaction, Assert.Single(read).Reaction);
    }

    [Theory]
    [InlineData("clown")]
    [InlineData("3")]
    [InlineData("")]
    public void AnUnknownStoredName_IsLeftOut(string stored)
    {
        Assert.Empty(MovieReactionMapper.ToDomain([new MovieReactionDocument { Reaction = stored }]));
    }
}
