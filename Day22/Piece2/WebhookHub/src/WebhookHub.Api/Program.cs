using WebhookHub.Delivery;
using WebhookHub.Identity;
using WebhookHub.Subscriptions;

// The host only connects the modules. Business code belongs in a module, so that
// this file does not grow into a place where the boundaries get mixed.
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddHealthChecks();

builder.Services
    .AddIdentityModule(builder.Configuration)
    .AddSubscriptionsModule(builder.Configuration)
    .AddDeliveryModule(builder.Configuration);

var app = builder.Build();

// Shows that the process is running, without signing in. It checks no dependencies:
// a database outage should not make a hosting platform restart a working process.
app.MapHealthChecks("/health");

app.MapIdentityEndpoints();
app.MapSubscriptionsEndpoints();
app.MapDeliveryEndpoints();

app.Run();
