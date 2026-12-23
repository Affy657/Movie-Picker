using System.Linq.Expressions;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.SearchUsers;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoUserRepository : IUserRepository
{
    private readonly TransactionalCollection<UserDocument> _collection;
    private readonly UserEmailSealing _emails;

    public MongoUserRepository(MongoCollectionFactory collections, UserEmailSealing emails)
    {
        _collection = collections.GetCollection<UserDocument>("users");
        _emails = emails;
    }

    private async Task<User?> ReadAsync(UserDocument? doc, CancellationToken ct)
    {
        if (doc is null)
            return null;
        await _emails.OpenAsync([doc], ct);
        return UserDocumentMapper.ToDomain(doc);
    }

    private async Task<IReadOnlyList<User>> ReadAsync(List<UserDocument> docs, CancellationToken ct)
    {
        await _emails.OpenAsync(docs, ct);
        return docs.ConvertAll(UserDocumentMapper.ToDomain);
    }

    public async Task<User?> GetByIdAsync(string id, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(id))
            return null;
        var doc = await _collection.Find(x => x.Id == id).FirstOrDefaultAsync(ct);
        return await ReadAsync(doc, ct);
    }

    public async Task<IReadOnlyList<User>> ListByIdsAsync(IReadOnlyCollection<string> ids, CancellationToken ct = default)
    {
        if (ids.Count == 0)
            return [];
        var filter = Builders<UserDocument>.Filter.In(x => x.Id, ids);
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return await ReadAsync(docs, ct);
    }

    public async Task<IReadOnlyList<UserCard>> ListCardsByIdsAsync(IReadOnlyCollection<string> ids, CancellationToken ct = default)
    {
        if (ids.Count == 0)
            return [];
        return await FindCardsAsync(Builders<UserDocument>.Filter.In(x => x.Id, ids), ct);
    }

    public async Task<IReadOnlyList<UserCard>> ListCardsByHandlesAsync(IReadOnlyCollection<string> handles, CancellationToken ct = default)
    {
        var normalized = handles.Select(NormalizeHandle).OfType<string>().Distinct(StringComparer.Ordinal).ToList();
        if (normalized.Count == 0)
            return [];
        return await FindCardsAsync(Builders<UserDocument>.Filter.In(x => x.Handle, normalized), ct);
    }

    private async Task<IReadOnlyList<UserCard>> FindCardsAsync(FilterDefinition<UserDocument> filter, CancellationToken ct)
    {
        var card = Builders<UserDocument>.Projection
            .Include(x => x.AvatarId)
            .Include(x => x.AvatarPhoto)
            .Include(x => x.Handle)
            .Include(x => x.IsProfilePublic)
            .Include(x => x.DisplayName)
            .Include(x => x.AccentColor)
            .Include(x => x.AvatarFrame)
            .Include(x => x.Suspension);
        var docs = await _collection.Find(filter).Project<UserDocument>(card).ToListAsync(ct);
        return docs.ConvertAll(d => new UserCard(
            d.Id,
            AvatarPhoto.DisplayedAvatarIdOf(d.AvatarId ?? string.Empty, UserDocumentMapper.ToAvatarPhotoDomain(d.AvatarPhoto)),
            d.Handle,
            d.IsProfilePublic ?? true,
            d.DisplayName,
            UserDocumentMapper.ParseAccent(d.AccentColor),
            UserDocumentMapper.ParseAvatarFrame(d.AvatarFrame),
            d.Suspension is not null));
    }

    public async Task<User?> GetByEmailAsync(string email, CancellationToken ct = default)
    {
        var normalized = NormalizeEmail(email);
        if (normalized is null)
            return null;
        var doc = await _collection.Find(await _emails.AddressFilterAsync(normalized, ct)).FirstOrDefaultAsync(ct);
        return await ReadAsync(doc, ct);
    }

    public async Task<User?> GetByHandleAsync(string handle, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(handle))
            return null;
        var normalized = handle.Trim().ToLowerInvariant();
        var doc = await _collection.Find(x => x.Handle == normalized).FirstOrDefaultAsync(ct);
        return await ReadAsync(doc, ct);
    }

    public async Task<User?> GetByPasskeyCredentialIdAsync(string credentialId, CancellationToken ct = default)
    {
        if (string.IsNullOrEmpty(credentialId))
            return null;
        var filter = Builders<UserDocument>.Filter.ElemMatch(
            x => x.Passkeys,
            Builders<PasskeyDocument>.Filter.Eq(p => p.CredentialId, credentialId));
        var doc = await _collection.Find(filter).FirstOrDefaultAsync(ct);
        return await ReadAsync(doc, ct);
    }

    public async Task<User?> GetByIdentityAsync(string provider, string subject, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(provider) || string.IsNullOrWhiteSpace(subject))
            return null;
        var filter = Builders<UserDocument>.Filter.ElemMatch(
            x => x.Identities,
            Builders<UserIdentityDocument>.Filter.And(
                Builders<UserIdentityDocument>.Filter.Eq(i => i.Provider, provider),
                Builders<UserIdentityDocument>.Filter.Eq(i => i.Subject, subject)));
        var doc = await _collection.Find(filter).FirstOrDefaultAsync(ct);
        return await ReadAsync(doc, ct);
    }

    public async Task<IReadOnlyList<User>> ListMissingHandleAsync(CancellationToken ct = default)
    {
        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.GuestExpiresAt, null),
            Builders<UserDocument>.Filter.Or(
                Builders<UserDocument>.Filter.Exists(x => x.Handle, false),
                Builders<UserDocument>.Filter.Eq(x => x.Handle, null),
                Builders<UserDocument>.Filter.Eq(x => x.Handle, string.Empty)));
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return await ReadAsync(docs, ct);
    }

    public async Task<IReadOnlyList<User>> ListUnconfirmedPasswordlessAsync(CancellationToken ct = default)
    {
        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.GuestExpiresAt, null),
            Builders<UserDocument>.Filter.Eq(x => x.EmailVerifiedAt, null),
            Builders<UserDocument>.Filter.Or(
                Builders<UserDocument>.Filter.Eq(x => x.PasswordHash, null),
                Builders<UserDocument>.Filter.Eq(x => x.PasswordHash, string.Empty)));
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return await ReadAsync(docs, ct);
    }

    public async Task<IReadOnlyList<User>> ListUnconfirmedAsync(CancellationToken ct = default)
    {
        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.GuestExpiresAt, null),
            Builders<UserDocument>.Filter.Eq(x => x.EmailVerifiedAt, null));
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return await ReadAsync(docs, ct);
    }

    public async Task<IReadOnlyList<User>> ListUnconfirmedWithIdentityAsync(CancellationToken ct = default)
    {
        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.GuestExpiresAt, null),
            Builders<UserDocument>.Filter.Eq(x => x.EmailVerifiedAt, null),
            Builders<UserDocument>.Filter.SizeGt(x => x.Identities, 0));
        var docs = await _collection.Find(filter).ToListAsync(ct);
        return await ReadAsync(docs, ct);
    }

    public async Task<IReadOnlyList<User>> SearchPublicAsync(string query, int limit, CancellationToken ct = default)
    {
        var normalized = UserSearchPolicy.Normalize(query);
        if (normalized.Length < UserSearchPolicy.MinQueryLength)
            return [];

        var body = UserSearchPolicy.ToRegexPattern(normalized);
        var fromStart = await FindPublicMatchesAsync(new BsonRegularExpression("^" + body, "i"), limit, null, ct);
        if (fromStart.Count >= limit)
            return await ReadAsync(fromStart, ct);

        var anywhere = await FindPublicMatchesAsync(
            new BsonRegularExpression(body, "i"),
            limit - fromStart.Count,
            fromStart.ConvertAll(doc => doc.Id),
            ct);

        return await ReadAsync([.. fromStart, .. anywhere], ct);
    }

    private Task<List<UserDocument>> FindPublicMatchesAsync(
        BsonRegularExpression pattern,
        int limit,
        IReadOnlyList<string>? excludedIds,
        CancellationToken ct)
    {
        var clauses = new List<FilterDefinition<UserDocument>>
        {
            Builders<UserDocument>.Filter.Ne(x => x.IsProfilePublic, false),
            Builders<UserDocument>.Filter.Eq(x => x.Suspension, null),
            Builders<UserDocument>.Filter.Ne(x => x.Handle, null),
            Builders<UserDocument>.Filter.Ne(x => x.Handle, string.Empty),
            Builders<UserDocument>.Filter.Or(
                Builders<UserDocument>.Filter.Regex(x => x.DisplayName, pattern),
                Builders<UserDocument>.Filter.Regex(x => x.Handle, pattern))
        };

        if (excludedIds is { Count: > 0 })
            clauses.Add(Builders<UserDocument>.Filter.Nin(x => x.Id, excludedIds));

        return _collection
            .Find(Builders<UserDocument>.Filter.And(clauses))
            .Sort(Builders<UserDocument>.Sort.Ascending(x => x.Handle))
            .Limit(limit)
            .ToListAsync(ct);
    }

    public async Task SetLetterboxdSyncStatusAsync(
        string userId,
        DateTimeOffset syncedAt,
        string? error,
        IReadOnlyDictionary<LetterboxdImportTarget, LetterboxdListSync> lists,
        CancellationToken ct = default)
    {
        var update = Builders<UserDocument>.Update
            .Set(x => x.LetterboxdLastSyncAt, syncedAt.UtcDateTime)
            .Set(x => x.LetterboxdLastSyncError, error)
            .Inc(x => x.Version, 1);
        foreach (var (list, sync) in lists)
        {
            update = update.Set(
                new StringFieldDefinition<UserDocument, LetterboxdListSyncDocument>(
                    $"{UserDocument.LetterboxdListSyncsElement}.{UserDocumentMapper.ListSyncKey(list)}"),
                UserDocumentMapper.ToListSyncDocument(sync));
        }

        await _collection.UpdateOneAsync(x => x.Id == userId, update, cancellationToken: ct);
    }

    public async Task SetLetterboxdPendingReconciliationCountAsync(
        string userId,
        int pendingCount,
        CancellationToken ct = default)
    {
        var update = Builders<UserDocument>.Update
            .Set(x => x.LetterboxdPendingReconciliationCount, pendingCount)
            .Inc(x => x.Version, 1);
        await _collection.UpdateOneAsync(x => x.Id == userId, update, cancellationToken: ct);
    }

    public async Task RecordLetterboxdPendingChoicesAsync(
        string userId,
        int pendingCount,
        IReadOnlyList<string> pendingChoiceKeys,
        CancellationToken ct = default)
    {
        var update = Builders<UserDocument>.Update
            .Set(x => x.LetterboxdPendingReconciliationCount, pendingCount)
            .Set(x => x.LetterboxdPendingChoiceKeys, pendingChoiceKeys.ToList())
            .Inc(x => x.Version, 1);
        await _collection.UpdateOneAsync(x => x.Id == userId, update, cancellationToken: ct);
    }

    public async Task SetLetterboxdLinkedCountsAsync(
        string userId,
        int watchlistCount,
        int watchedCount,
        CancellationToken ct = default)
    {
        var update = Builders<UserDocument>.Update
            .Set(x => x.LetterboxdWatchlistCount, watchlistCount)
            .Set(x => x.LetterboxdWatchedCount, watchedCount)
            .Inc(x => x.Version, 1);
        await _collection.UpdateOneAsync(x => x.Id == userId, update, cancellationToken: ct);
    }

    public async Task RecordPopcornScoreAsync(string userId, int score, string? week, CancellationToken ct = default)
    {
        var filters = Builders<UserDocument>.Filter;
        var recordBest = Builders<UserDocument>.Update
            .Max(x => x.PopcornBest, score)
            .Inc(x => x.Version, 1);
        if (week is null)
        {
            await _collection.UpdateOneAsync(x => x.Id == userId, recordBest, cancellationToken: ct);
            return;
        }

        var sameWeek = filters.And(filters.Eq(x => x.Id, userId), filters.Eq(x => x.PopcornWeek, week));
        var keepWeekBest = recordBest.Max(x => x.PopcornWeekBest, score);
        var kept = await _collection.UpdateOneAsync(sameWeek, keepWeekBest, cancellationToken: ct);
        if (kept.MatchedCount > 0)
            return;

        var olderWeek = filters.And(
            filters.Eq(x => x.Id, userId),
            filters.Or(filters.Eq(x => x.PopcornWeek, null), filters.Lt(x => x.PopcornWeek, week)));
        var started = await _collection.UpdateOneAsync(
            olderWeek,
            recordBest.Set(x => x.PopcornWeek, week).Set(x => x.PopcornWeekBest, score),
            cancellationToken: ct);
        if (started.MatchedCount > 0)
            return;

        var keptLate = await _collection.UpdateOneAsync(sameWeek, keepWeekBest, cancellationToken: ct);
        if (keptLate.MatchedCount > 0)
            return;

        await _collection.UpdateOneAsync(x => x.Id == userId, recordBest, cancellationToken: ct);
    }

    public async Task<bool> MarkSupporterAsync(string userId, DateTimeOffset since, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return false;

        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, userId),
            Builders<UserDocument>.Filter.Eq(x => x.SupporterSince, null));
        var update = Builders<UserDocument>.Update
            .Set(x => x.SupporterSince, since.UtcDateTime)
            .Set(x => x.UpdatedAt, since.UtcDateTime)
            .Inc(x => x.Version, 1);

        var result = await _collection.UpdateOneAsync(filter, update, cancellationToken: ct);
        return result.ModifiedCount > 0;
    }

    public async Task<bool> MarkEmailVerifiedAsync(string userId, DateTimeOffset verifiedAt, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(userId, out _))
            return false;

        var stillUnconfirmed = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, userId),
            Builders<UserDocument>.Filter.Eq(x => x.EmailVerifiedAt, null));
        var confirm = Builders<UserDocument>.Update
            .Set(x => x.EmailVerifiedAt, verifiedAt.UtcDateTime)
            .Inc(x => x.Version, 1);

        var result = await _collection.UpdateOneAsync(stillUnconfirmed, confirm, cancellationToken: ct);
        return result.ModifiedCount > 0;
    }

    public async Task<bool> AddEventTemplateAsync(
        string userId,
        EventTemplate template,
        int maxPerUser,
        DateTimeOffset now,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || maxPerUser < 1)
            return false;

        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, userId),
            Builders<UserDocument>.Filter.Exists($"eventTemplates.{maxPerUser - 1}", false));
        var update = Builders<UserDocument>.Update
            .Push(x => x.EventTemplates, UserDocumentMapper.ToTemplateDocument(template))
            .Set(x => x.UpdatedAt, now.UtcDateTime)
            .Inc(x => x.Version, 1);

        var result = await _collection.UpdateOneAsync(filter, update, cancellationToken: ct);
        return result.MatchedCount > 0;
    }

    public async Task<bool> ReplaceEventTemplateAsync(
        string userId,
        EventTemplate template,
        DateTimeOffset now,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(template.Id))
            return false;

        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, userId),
            Builders<UserDocument>.Filter.ElemMatch(x => x.EventTemplates, t => t.Id == template.Id));
        var update = Builders<UserDocument>.Update
            .Set("eventTemplates.$", UserDocumentMapper.ToTemplateDocument(template))
            .Set(x => x.UpdatedAt, now.UtcDateTime)
            .Inc(x => x.Version, 1);

        var result = await _collection.UpdateOneAsync(filter, update, cancellationToken: ct);
        return result.MatchedCount > 0;
    }

    public async Task<bool> RemoveEventTemplateAsync(
        string userId,
        string templateId,
        DateTimeOffset now,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(templateId))
            return false;

        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, userId),
            Builders<UserDocument>.Filter.ElemMatch(x => x.EventTemplates, t => t.Id == templateId));
        var update = Builders<UserDocument>.Update
            .PullFilter(x => x.EventTemplates, t => t.Id == templateId)
            .Set(x => x.UpdatedAt, now.UtcDateTime)
            .Inc(x => x.Version, 1);

        var result = await _collection.UpdateOneAsync(filter, update, cancellationToken: ct);
        return result.MatchedCount > 0;
    }

    public async Task<bool> AddFavoriteAsync(
        string userId,
        FavoriteTitle favorite,
        int maxPerUser,
        DateTimeOffset now,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId) || maxPerUser < 1)
            return false;

        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, userId),
            Builders<UserDocument>.Filter.Exists($"favorites.{maxPerUser - 1}", false),
            Builders<UserDocument>.Filter.Not(
                Builders<UserDocument>.Filter.ElemMatch(x => x.Favorites, SameFavorite(favorite.TmdbId, favorite.MediaType))));
        var update = Builders<UserDocument>.Update
            .Push(x => x.Favorites, UserDocumentMapper.ToFavoriteDocument(favorite))
            .Set(x => x.UpdatedAt, now.UtcDateTime)
            .Inc(x => x.Version, 1);

        var result = await _collection.UpdateOneAsync(filter, update, cancellationToken: ct);
        return result.MatchedCount > 0;
    }

    public async Task<bool> RemoveFavoriteAsync(
        string userId,
        int tmdbId,
        MovieMediaType mediaType,
        DateTimeOffset now,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return false;

        var sameFavorite = SameFavorite(tmdbId, mediaType);
        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, userId),
            Builders<UserDocument>.Filter.ElemMatch(x => x.Favorites, sameFavorite));
        var update = Builders<UserDocument>.Update
            .PullFilter(x => x.Favorites, sameFavorite)
            .Set(x => x.UpdatedAt, now.UtcDateTime)
            .Inc(x => x.Version, 1);

        var result = await _collection.UpdateOneAsync(filter, update, cancellationToken: ct);
        return result.MatchedCount > 0;
    }

    private static Expression<Func<FavoriteTitleDocument, bool>> SameFavorite(int tmdbId, MovieMediaType mediaType)
    {
        var mediaTypeValue = MovieMapper.MediaTypeToString(mediaType);
        return f => f.TmdbId == tmdbId && f.MediaType == mediaTypeValue;
    }

    public async Task<IReadOnlyList<PublicProfileRef>> ListPublicProfilesAsync(int limit, CancellationToken ct = default)
    {
        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Ne(x => x.IsProfilePublic, false),
            Builders<UserDocument>.Filter.Eq(x => x.Suspension, null),
            Builders<UserDocument>.Filter.Ne(x => x.Handle, null),
            Builders<UserDocument>.Filter.Ne(x => x.Handle, string.Empty));
        IFindFluent<UserDocument, UserDocument> find =
            _collection.Find(filter).SortByDescending(x => x.UpdatedAt);
        if (limit > 0)
            find = find.Limit(limit);
        var docs = await find.ToListAsync(ct);
        return docs
            .Where(d => !string.IsNullOrWhiteSpace(d.Handle))
            .Select(d => PublicProfileRef.Of(UserDocumentMapper.ToDomain(d)))
            .ToList();
    }

    public async Task<User> AddAsync(User user, CancellationToken ct = default)
    {
        var doc = UserDocumentMapper.ToDocument(user);
        if (string.IsNullOrEmpty(doc.Id))
            doc.Id = ObjectId.GenerateNewId().ToString();
        doc.Email = NormalizeEmail(doc.Email) ?? doc.Email;
        doc.Handle = NormalizeHandle(doc.Handle);
        var now = DateTime.UtcNow;
        doc.CreatedAt = now;
        doc.UpdatedAt = now;
        await _emails.SealAsync(doc, ct);
        try
        {
            await _collection.InsertOneAsync(doc, cancellationToken: ct);
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            await _emails.DropKeyOfUnsavedAccountAsync(doc.Id, CancellationToken.None);
            ThrowTypedDuplicateKey(ex);
        }
        return UserDocumentMapper.ToDomain(doc);
    }

    public async Task<User> UpdateAsync(User user, CancellationToken ct = default)
    {
        var doc = UserDocumentMapper.ToDocument(user);
        doc.Email = NormalizeEmail(doc.Email) ?? doc.Email;
        doc.Handle = NormalizeHandle(doc.Handle);
        doc.UpdatedAt = DateTime.UtcNow;
        doc.Version = user.Version + 1;
        var filter = Builders<UserDocument>.Filter.And(
            Builders<UserDocument>.Filter.Eq(x => x.Id, user.Id),
            OptimisticConcurrency.ExpectedVersion<UserDocument>(x => x.Version, user.Version));
        await _emails.SealAsync(doc, ct);
        UpdateResult result;
        try
        {
            result = await _collection.UpdateOneAsync(filter, KnownFieldsUpdate.From(doc), cancellationToken: ct);
        }
        catch (MongoWriteException ex) when (ex.WriteError?.Category == ServerErrorCategory.DuplicateKey)
        {
            ThrowTypedDuplicateKey(ex);
            throw;
        }
        if (result.MatchedCount == 0)
        {
            if (!await _collection.Find(x => x.Id == user.Id).AnyAsync(ct))
                await _emails.ForgetKeyAsync(user.Id, ct);
            await OptimisticConcurrency.ThrowForUnmatchedWriteAsync(_collection, x => x.Id == user.Id, Errors.UserNotFound, ct);
        }
        return UserDocumentMapper.ToDomain(doc);
    }

    public async Task<bool> DeleteAsync(string id, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(id))
            return false;
        var result = await _collection.DeleteOneAsync(x => x.Id == id, ct);
        await _emails.ForgetKeyAsync(id, ct);
        return result.IsAcknowledged && result.DeletedCount > 0;
    }

    public async Task<User?> GetGuestByReturnTokenHashAsync(string tokenHash, CancellationToken ct = default)
    {
        if (string.IsNullOrEmpty(tokenHash))
            return null;
        var doc = await _collection
            .Find(x => x.GuestReturnTokenHash == tokenHash && x.GuestExpiresAt != null)
            .FirstOrDefaultAsync(ct);
        return await ReadAsync(doc, ct);
    }

    public Task ExtendGuestAsync(string userId, DateTimeOffset expiresAt, CancellationToken ct = default) =>
        _collection.UpdateOneAsync(
            x => x.Id == userId && x.GuestExpiresAt != null,
            Builders<UserDocument>.Update.Set(x => x.GuestExpiresAt, expiresAt.UtcDateTime),
            cancellationToken: ct);

    public const string PasskeyCredentialIndexName = "users_passkeys_credentialId_unique";

    private static void ThrowTypedDuplicateKey(MongoWriteException ex)
    {
        var msg = ex.WriteError?.Message ?? string.Empty;
        if (msg.Contains("users_handle_unique", StringComparison.OrdinalIgnoreCase))
            throw Errors.HandleTaken();
        if (msg.Contains("users_identities_provider_subject_unique", StringComparison.OrdinalIgnoreCase))
            throw Errors.IdentityConflict();
        if (msg.Contains(PasskeyCredentialIndexName, StringComparison.OrdinalIgnoreCase))
            throw Errors.PasskeyAlreadyRegistered();
        throw Errors.EmailTaken();
    }

    private static string? NormalizeHandle(string? handle)
    {
        if (string.IsNullOrWhiteSpace(handle))
            return null;
        return handle.Trim().ToLowerInvariant();
    }

    private static string? NormalizeEmail(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
            return null;
        return email.Trim().ToLowerInvariant();
    }
}
