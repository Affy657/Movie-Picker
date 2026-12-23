namespace MoviePicker.Api.Infrastructure.Security;

public sealed class PersonalDataKeyring
{
    private readonly PersonalDataKeySettings _settings;
    private readonly IMasterKeyDecrypter _decrypter;
    private volatile PersonalDataKeys? _opened;

    public PersonalDataKeyring(PersonalDataKeySettings settings, IMasterKeyDecrypter decrypter)
    {
        _settings = settings;
        _decrypter = decrypter;
    }

    public async ValueTask<PersonalDataKeys?> OpenAsync(CancellationToken ct = default)
    {
        if (_opened is { } opened)
            return opened;
        if (_settings.MasterKey is not { } masterKey)
            return null;

        var clear = _settings.KmsKeyName is { } kmsKeyName
            ? await _decrypter.DecryptAsync(kmsKeyName, masterKey, ct)
            : masterKey;
        _opened = PersonalDataKeys.FromMaster(clear);
        return _opened;
    }
}
