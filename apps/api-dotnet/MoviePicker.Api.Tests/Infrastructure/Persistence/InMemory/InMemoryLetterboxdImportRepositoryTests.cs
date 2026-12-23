using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.InMemory;

public sealed class InMemoryLetterboxdImportRepositoryTests : LetterboxdImportRepositoryContract
{
    protected override ILetterboxdImportRepository Imports { get; } = new InMemoryLetterboxdImportRepository();
}
