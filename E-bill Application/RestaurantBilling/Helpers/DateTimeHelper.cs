using System;

namespace RestaurantBilling.Helpers
{
    public static class DateTimeHelper
    {
        private static readonly TimeZoneInfo LocalZone = TimeZoneInfo.Local;

        /// <summary>
        /// Gets current time in UTC. Used for all database storage.
        /// </summary>
        public static DateTime GetUtcNow()
        {
            return DateTime.UtcNow;
        }

        /// <summary>
        /// Converts UTC time to Local System Time for display.
        /// </summary>
        public static DateTime ToLocalTime(DateTime utcDateTime)
        {
            return TimeZoneInfo.ConvertTimeFromUtc(EnsureUtc(utcDateTime), LocalZone);
        }

        /// <summary>
        /// Ensures a DateTime has DateTimeKind.Utc.
        /// </summary>
        public static DateTime EnsureUtc(DateTime dateTime)
        {
            if (dateTime.Kind == DateTimeKind.Utc) return dateTime;
            return DateTime.SpecifyKind(dateTime, DateTimeKind.Utc);
        }

        /// <summary>
        /// Gets the UTC range (start and end) for a specific Local date.
        /// Useful for daily token resets and summary filtering.
        /// </summary>
        public static (DateTime StartUtc, DateTime EndUtc) GetUtcRangeForLocalDate(DateTime localDate)
        {
            // Ensure we are working with the Date part in Local Time
            var startOfLocalDay = localDate.Date;
            var endOfLocalDay = startOfLocalDay.AddDays(1);

            // ConvertTimeToUtc handles Unspecified as local time if the source is Unspecified,
            // but for safety we specify it as Unspecified before conversion, or just let TimeZoneInfo handle it.
            var startUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(startOfLocalDay, DateTimeKind.Unspecified), LocalZone);
            var endUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(endOfLocalDay, DateTimeKind.Unspecified), LocalZone);

            return (EnsureUtc(startUtc), EnsureUtc(endUtc));
        }

        /// <summary>
        /// Gets the UTC range for the current Local day.
        /// </summary>
        public static (DateTime StartUtc, DateTime EndUtc) GetUtcRangeForCurrentLocalDay()
        {
            var localNow = ToLocalTime(DateTime.UtcNow);
            return GetUtcRangeForLocalDate(localNow);
        }

        /// <summary>
        /// Gets the UTC range for the current Local week (starting Sunday).
        /// </summary>
        public static (DateTime StartUtc, DateTime EndUtc) GetUtcRangeForCurrentLocalWeek()
        {
            var localNow = ToLocalTime(DateTime.UtcNow);
            var startOfLocalWeek = localNow.Date.AddDays(-(int)localNow.DayOfWeek);
            var endOfLocalWeek = localNow.Date.AddDays(1); // Usually we report "so far this week"

            var startUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(startOfLocalWeek, DateTimeKind.Unspecified), LocalZone);
            var endUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(endOfLocalWeek, DateTimeKind.Unspecified), LocalZone);

            return (EnsureUtc(startUtc), EnsureUtc(endUtc));
        }

        /// <summary>
        /// Gets the UTC range for the current Local month.
        /// </summary>
        public static (DateTime StartUtc, DateTime EndUtc) GetUtcRangeForCurrentLocalMonth()
        {
            var localNow = ToLocalTime(DateTime.UtcNow);
            var startOfLocalMonth = new DateTime(localNow.Year, localNow.Month, 1);
            var endOfLocalMonth = startOfLocalMonth.AddMonths(1); 

            var startUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(startOfLocalMonth, DateTimeKind.Unspecified), LocalZone);
            var endUtc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(endOfLocalMonth, DateTimeKind.Unspecified), LocalZone);

            return (EnsureUtc(startUtc), EnsureUtc(endUtc));
        }
    }
}
