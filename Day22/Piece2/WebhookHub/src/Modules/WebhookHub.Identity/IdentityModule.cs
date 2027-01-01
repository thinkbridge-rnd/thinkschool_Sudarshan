using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace WebhookHub.Identity;

/// <summary>
/// Users, sign-in, registered applications and API keys.
/// Separate from the other modules because they all rely on it to know who is
/// calling and which applications that caller owns.
///
/// This class is public so that the host can connect the module without seeing
/// its internal types. Scaffold only: nothing is registered or mapped yet.
/// </summary>
public static class IdentityModule
{
    /// <summary>
    /// Registers the module's services. The module does this itself, because its
    /// types are internal and the host cannot name them.
    /// </summary>
    public static IServiceCollection AddIdentityModule(
        this IServiceCollection services, IConfiguration configuration) => services;

    /// <summary>Maps the module's endpoints, so its routes stay next to its use cases.</summary>
    public static IEndpointRouteBuilder MapIdentityEndpoints(
        this IEndpointRouteBuilder endpoints) => endpoints;
}
