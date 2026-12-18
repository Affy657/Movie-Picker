using System.Reflection;
using ModelContextProtocol.Server;
using MoviePicker.Api.Infrastructure.Assistants.Mcp;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Assistants;

public sealed class AssistantToolAnnotationsTests
{
    public static TheoryData<string> ReadToolNames => ToolNamesOf(typeof(AssistantReadTools));

    public static TheoryData<string> ActionToolNames => ToolNamesOf(typeof(AssistantActionTools));

    [Theory]
    [MemberData(nameof(ReadToolNames))]
    public void ReadTool_IsDeclaredReadOnlyWithATitle(string name)
    {
        var tool = ToolOf(typeof(AssistantReadTools), name);

        Assert.False(string.IsNullOrWhiteSpace(tool.Title));
        Assert.True(tool.ReadOnly);
        Assert.False(tool.Destructive);
    }

    [Theory]
    [MemberData(nameof(ActionToolNames))]
    public void ActionTool_IsDeclaredAsChangingDataSoThatClaudeAsksForConfirmation(string name)
    {
        var tool = ToolOf(typeof(AssistantActionTools), name);

        Assert.False(string.IsNullOrWhiteSpace(tool.Title));
        Assert.False(tool.ReadOnly);
        Assert.True(tool.Destructive);
    }

    [Fact]
    public void EveryToolName_FitsTheDirectoryLimit()
    {
        var names = AllTools().Select(tool => tool.Name ?? string.Empty).ToList();

        Assert.NotEmpty(names);
        Assert.All(names, name => Assert.InRange(name.Length, 1, 64));
    }

    private static IEnumerable<McpServerToolAttribute> AllTools() =>
        ToolsOf(typeof(AssistantReadTools)).Concat(ToolsOf(typeof(AssistantActionTools)));

    private static IEnumerable<McpServerToolAttribute> ToolsOf(Type type) =>
        type.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static)
            .Select(method => method.GetCustomAttribute<McpServerToolAttribute>())
            .OfType<McpServerToolAttribute>();

    private static McpServerToolAttribute ToolOf(Type type, string name) =>
        ToolsOf(type).Single(tool => tool.Name == name);

    private static TheoryData<string> ToolNamesOf(Type type)
    {
        var data = new TheoryData<string>();
        foreach (var tool in ToolsOf(type))
        {
            data.Add(tool.Name!);
        }
        return data;
    }
}
