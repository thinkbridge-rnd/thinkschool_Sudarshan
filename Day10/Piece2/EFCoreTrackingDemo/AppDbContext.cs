using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;

public class AppDbContext : DbContext
{
    public DbSet<SampleData> SampleData { get; set; }

    protected override void OnConfiguring(
        DbContextOptionsBuilder optionsBuilder)
    {
        optionsBuilder.UseSqlServer(
            Environment.GetEnvironmentVariable(
                "SQL_CONNECTION_STRING")
        )
        // Log executed SQL commands and enable sensitive data logging
        .LogTo(
            Console.WriteLine,
            new[] { RelationalEventId.CommandExecuted },
            LogLevel.Information
        )
        .EnableSensitiveDataLogging();
    }

    protected override void OnModelCreating(
        ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<SampleData>()
            .ToTable("SampleData", "dbo")
            .HasKey(s => s.UserId);

        modelBuilder.Entity<SampleData>()
            .Property(s => s.Balance)
            .HasPrecision(10, 2);
    }
}