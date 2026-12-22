using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain;

namespace MoviePicker.Api.Application.DTOs;

[AttributeUsage(AttributeTargets.Property)]
public sealed class SelectableAvatarAttribute : ValidationAttribute
{
    public SelectableAvatarAttribute()
        : base("avatarId is invalid")
    {
    }

    public override bool IsValid(object? value) =>
        value is null || (value is string avatarId && AvatarCatalog.IsSelectable(avatarId));
}
