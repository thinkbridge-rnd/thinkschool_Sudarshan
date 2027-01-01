using NetArchTest.Rules;
using WebhookHub.Delivery;
using WebhookHub.Identity;
using WebhookHub.Subscriptions;

namespace WebhookHub.UnitTests;

/// <summary>
/// Guards the boundaries that project references cannot express. The layer
/// folders are still empty, so these rules start to matter with the first type.
/// </summary>
public class ArchitectureTests
{
    // Each rule runs once per module, so a failure names the module that broke it.
    public static TheoryData<Type> Modules =>
        [typeof(IdentityModule), typeof(SubscriptionsModule), typeof(DeliveryModule)];

    /// <summary>
    /// A public type can be used by other modules, which would make it hard to
    /// change later. Only the types in Contracts are meant for that.
    /// </summary>
    [Theory, MemberData(nameof(Modules))]
    public void Only_contracts_and_the_module_class_are_public(Type module)
    {
        var leaked = module.Assembly.GetExportedTypes()
            .Where(type => type != module && !IsInLayer(type, module, "Contracts"))
            .Select(type => type.FullName);

        Assert.Empty(leaked);
    }

    /// <summary>Keeps business rules testable without a database or a web server.</summary>
    [Theory, MemberData(nameof(Modules))]
    public void Domain_depends_on_no_other_layer_or_framework(Type module) =>
        AssertLayerAvoids(module, "Domain",
            $"{module.Namespace}.Application",
            $"{module.Namespace}.Infrastructure",
            $"{module.Namespace}.Endpoints",
            "Microsoft.EntityFrameworkCore",
            "Microsoft.AspNetCore");

    /// <summary>
    /// Use cases define the interfaces they need and Infrastructure implements
    /// them. A direct dependency would turn that direction around.
    /// </summary>
    [Theory, MemberData(nameof(Modules))]
    public void Application_does_not_depend_on_outer_layers(Type module) =>
        AssertLayerAvoids(module, "Application",
            $"{module.Namespace}.Infrastructure",
            $"{module.Namespace}.Endpoints",
            "Microsoft.EntityFrameworkCore",
            "Microsoft.AspNetCore");

    private static void AssertLayerAvoids(Type module, string layer, params string[] forbidden)
    {
        var result = Types.InAssembly(module.Assembly)
            .That().ResideInNamespaceStartingWith($"{module.Namespace}.{layer}")
            .ShouldNot().HaveDependencyOnAny(forbidden)
            .GetResult();

        // FailingTypeNames is null when nothing fails. Checking the names instead of
        // IsSuccessful makes the test output show which types broke the rule.
        Assert.Empty(result.FailingTypeNames ?? []);
    }

    // The dot matters: without it, "ContractsOld" would also count as "Contracts".
    private static bool IsInLayer(Type type, Type module, string layer) =>
        type.Namespace is { } name &&
        (name == $"{module.Namespace}.{layer}" ||
         name.StartsWith($"{module.Namespace}.{layer}.", StringComparison.Ordinal));
}
