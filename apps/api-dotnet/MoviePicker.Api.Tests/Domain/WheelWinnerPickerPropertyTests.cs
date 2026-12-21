using CsCheck;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class WheelWinnerPickerPropertyTests
{
    private sealed record Candidate(bool ExcludedFromWheel, bool AlreadyDrawn, int NetVotes);

    private sealed class RollingRandom(int roll) : Random
    {
        public int? LastMaxValue { get; private set; }

        public override int Next(int maxValue)
        {
            LastMaxValue = maxValue;
            return roll;
        }
    }

    private static readonly Gen<Candidate> GenCandidate =
        Gen.Select(Gen.Int[0, 4], Gen.Int[0, 4], Gen.Int[-15, 25], (excluded, drawn, votes) =>
            new Candidate(excluded == 0, drawn == 0, votes));

    private static readonly Gen<Candidate> GenCandidateOutOfTheDraw =
        Gen.Select(Gen.Int[0, 2], Gen.Int[-15, 25], (reason, votes) =>
            new Candidate(ExcludedFromWheel: reason != 1, AlreadyDrawn: reason != 0, votes));

    private static readonly Gen<Candidate[]> GenWheelWithAtLeastOneCandidateLeft =
        GenCandidate.Array[1, 12].Where(candidates => candidates.Any(c => !c.ExcludedFromWheel && !c.AlreadyDrawn));

    private static Movie[] MoviesOf(Candidate[] candidates) =>
        candidates.Select((candidate, index) => new Movie
        {
            Id = $"m{index}",
            EventId = "e1",
            ParticipantId = "p1",
            TmdbId = index + 1,
            Title = $"Movie {index}",
            Year = "2020",
            ExcludedFromWheel = candidate.ExcludedFromWheel,
            CreatedAt = DateTimeOffset.UnixEpoch,
            UpdatedAt = DateTimeOffset.UnixEpoch
        }).ToArray();

    private static string[] AlreadyDrawnIds(Candidate[] candidates) =>
        candidates.Select((candidate, index) => (candidate, index))
            .Where(entry => entry.candidate.AlreadyDrawn)
            .Select(entry => $"m{entry.index}")
            .ToArray();

    private static int[] RemainingIndexes(Candidate[] candidates) =>
        Enumerable.Range(0, candidates.Length)
            .Where(index => !candidates[index].ExcludedFromWheel && !candidates[index].AlreadyDrawn)
            .ToArray();

    private static Func<string, int> NetVotesOf(Candidate[] candidates) =>
        id => candidates[int.Parse(id.AsSpan(1), System.Globalization.CultureInfo.InvariantCulture)].NetVotes;

    [Fact]
    public void Pick_WhateverTheWheelAndTheRoll_ReturnsAMovieThatIsStillInTheDraw() =>
        Gen.Select(GenWheelWithAtLeastOneCandidateLeft, Gen.Enum<WheelMode>(), Gen.Int).Sample((candidates, mode, seed) =>
        {
            var movies = MoviesOf(candidates);

            var winner = WheelWinnerPicker.Pick(movies, NetVotesOf(candidates), mode, new Random(seed), AlreadyDrawnIds(candidates));

            Assert.Contains(Array.IndexOf(movies, winner), RemainingIndexes(candidates));
        });

    [Fact]
    public void Pick_WeightedByVotes_GivesEachRemainingMovieOneSlicePerNetVotePlusOne_AndAtLeastOne() =>
        GenWheelWithAtLeastOneCandidateLeft.Sample(candidates =>
        {
            var movies = MoviesOf(candidates);
            var remaining = RemainingIndexes(candidates);
            var expectedSlices = remaining.Select(index => Math.Max(1, 1 + candidates[index].NetVotes)).ToArray();
            var wheelSize = remaining.Length == 1 ? 1 : expectedSlices.Sum();
            var slices = new int[movies.Length];

            for (var roll = 0; roll < wheelSize; roll++)
            {
                var winner = WheelWinnerPicker.Pick(
                    movies, NetVotesOf(candidates), WheelMode.WeightedByVotes, new RollingRandom(roll), AlreadyDrawnIds(candidates));
                slices[Array.IndexOf(movies, winner)]++;
            }

            Assert.Equal(remaining.Length == 1 ? [1] : expectedSlices, remaining.Select(index => slices[index]).ToArray());
        });

    [Fact]
    public void Pick_StrictRandom_GivesEveryRemainingMovieExactlyOneSlice_WhateverTheVotes() =>
        GenWheelWithAtLeastOneCandidateLeft.Where(candidates => RemainingIndexes(candidates).Length > 1).Sample(candidates =>
        {
            var movies = MoviesOf(candidates);
            var remaining = RemainingIndexes(candidates);
            var winners = new List<int>();

            for (var roll = 0; roll < remaining.Length; roll++)
            {
                var random = new RollingRandom(roll);
                var winner = WheelWinnerPicker.Pick(
                    movies, NetVotesOf(candidates), WheelMode.StrictRandom, random, AlreadyDrawnIds(candidates));
                Assert.Equal(remaining.Length, random.LastMaxValue);
                winners.Add(Array.IndexOf(movies, winner));
            }

            Assert.Equal(remaining, winners.Order().ToArray());
        });

    [Fact]
    public void Pick_WheelWithNothingLeftToDraw_RefusesToPick() =>
        Gen.Select(GenCandidateOutOfTheDraw.Array[1, 12], Gen.Enum<WheelMode>())
            .Sample((candidates, mode) =>
                Assert.Throws<InvalidOperationException>(() =>
                    WheelWinnerPicker.Pick(MoviesOf(candidates), NetVotesOf(candidates), mode, new Random(0), AlreadyDrawnIds(candidates))));
}
