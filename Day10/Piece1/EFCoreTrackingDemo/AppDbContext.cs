using Microsoft.EntityFrameworkCore;

public class AppDbContext : DbContext
{
    public DbSet<SampleData> SampleData { get; set; }

    protected override void OnConfiguring(
        DbContextOptionsBuilder optionsBuilder)
    {
        optionsBuilder.UseSqlServer(
            Environment.GetEnvironmentVariable(
                "SQL_CONNECTION_STRING")
        );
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