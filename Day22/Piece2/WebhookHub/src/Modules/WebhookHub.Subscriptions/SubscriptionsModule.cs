using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace WebhookHub.Subscriptions;

/// <summary>
/// Webhook destinations, their event types and signing secrets.
/// Separate from Delivery because users change destinations at any time, while
/// a delivery only needs the current URL and secret when it sends.
///
/// This class is public so that the host can connect the module without seeing
/// its internal types. Scaffold only: nothing is registered or mapped yet.
/// </summary>
public static class SubscriptionsModule
{
    /// <summary>
    /// Registers the module's services. The module does this itself, because its
    /// types are internal and the host cannot name them.
    /// </summary>
    public static IServiceCollection AddSubscriptionsModule(
        this IServiceCollection services, IConfiguration configuration) => services;

    /// <summary>Maps the module's endpoints, so its routes stay next to its use cases.</summary>
    public static IEndpointRouteBuilder MapSubscriptionsEndpoints(
        this IEndpointRouteBuilder endpoints) => endpoints;
}
