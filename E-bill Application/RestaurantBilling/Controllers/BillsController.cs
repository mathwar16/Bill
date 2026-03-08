using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using RestaurantBilling.Data;
using RestaurantBilling.DTOs;
using RestaurantBilling.Models;
using Microsoft.AspNetCore.Authorization;

namespace RestaurantBilling.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class BillsController : BaseController
    {
        private readonly ApplicationDbContext _context;

        public BillsController(ApplicationDbContext context)
        {
            _context = context;
        }

        [HttpPost]
        public async Task<ActionResult<BillDto>> CreateBill(CreateBillDto dto)
        {
            // Ensure we use the bill's effective date (UTC) for daily counters
            var billDate = dto.Date == default ? DateTime.UtcNow : dto.Date;
            billDate = DateTime.SpecifyKind(billDate, DateTimeKind.Utc);

            var tokenNumber = GenerateTokenNumber(billDate);
            var billNumber = GenerateBillNumber(billDate, tokenNumber);

            var bill = new Bill
            {
                TokenNumber = tokenNumber,
                BillNumber = billNumber,
                UserId = CurrentUserId,
                Subtotal = dto.Subtotal,
                Gst = dto.Gst,
                ServiceCharge = dto.Service,
                Total = dto.Total,
                PaymentMethod = dto.PaymentMethod,
                Platform = dto.Platform,
                CreatedAt = billDate,
                UpdatedAt = DateTime.UtcNow,
                CustomerName = dto.CustomerName,
                CustomerPhone = dto.CustomerPhone
            };

            foreach (var itemDto in dto.Items)
            {
                var billItem = new BillItem
                {
                    Bill = bill,
                    ProductId = itemDto.Id,
                    ProductName = itemDto.Name,
                    Price = itemDto.Price,
                    Quantity = itemDto.Quantity,
                    Total = itemDto.Total,
                    CreatedAt = DateTime.UtcNow
                };

                bill.BillItems.Add(billItem);
            }

            _context.Bills.Add(bill);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetBill), new { id = bill.Id }, MapToDto(bill));
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<BillDto>> GetBill(int id)
        {
            var bill = await _context.Bills
                .Include(b => b.BillItems)
                .AsNoTracking()
                .FirstOrDefaultAsync(b => b.Id == id && b.UserId == CurrentUserId);

            if (bill == null)
                return NotFound(new { error = "Bill not found" });

            return Ok(MapToDto(bill));
        }

        [HttpGet]
        public async Task<ActionResult<object>> GetAllBills(
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 20,
            [FromQuery] DateTime? startDate = null,
            [FromQuery] DateTime? endDate = null)
        {
            var query = _context.Bills
                .AsNoTracking()
                .Where(b => b.UserId == CurrentUserId)
                .AsQueryable();

            if (startDate.HasValue)
            {
                var start = DateTime.SpecifyKind(startDate.Value.Date, DateTimeKind.Utc);
                query = query.Where(b => b.CreatedAt >= start);
            }

            if (endDate.HasValue)
            {
                var end = DateTime.SpecifyKind(endDate.Value.Date.AddDays(1), DateTimeKind.Utc);
                query = query.Where(b => b.CreatedAt < end);
            }

            var totalCount = await query.CountAsync();
            var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);

            var bills = await query
                .OrderByDescending(b => b.CreatedAt)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .Select(b => new BillDto
                {
                    Id = b.Id,
                    TokenNumber = b.TokenNumber,
                    BillNumber = b.BillNumber,
                    Subtotal = b.Subtotal,
                    Gst = b.Gst,
                    ServiceCharge = b.ServiceCharge,
                    Total = b.Total,
                    PaymentMethod = b.PaymentMethod,
                    Platform = b.Platform,
                    CustomerName = b.CustomerName,
                    CustomerPhone = b.CustomerPhone,
                    CreatedAt = b.CreatedAt,
                    Items = b.BillItems.Select(i => new BillItemResponseDto
                    {
                        Id = i.Id,
                        ProductId = i.ProductId,
                        ProductName = i.ProductName,
                        Price = i.Price,
                        Quantity = i.Quantity,
                        Total = i.Total
                    }).ToList()
                })
                .ToListAsync();

            return Ok(new
            {
                items = bills,
                totalCount = totalCount,
                page = page,
                pageSize = pageSize,
                totalPages = totalPages
            });
        }

        /// <summary>
        /// Generate a daily token number that resets every day per user.
        /// </summary>
        private int GenerateTokenNumber(DateTime billDateUtc)
        {
            var startOfDay = billDateUtc.Date;
            var endOfDay = startOfDay.AddDays(1);

            var countToday = _context.Bills
                .Count(b =>
                    b.UserId == CurrentUserId &&
                    b.CreatedAt >= startOfDay &&
                    b.CreatedAt < endOfDay);

            // Next token is count + 1; this naturally resets when the date changes
            return countToday + 1;
        }

        /// <summary>
        /// Generate a bill number string based on the bill date and token number.
        /// </summary>
        private string GenerateBillNumber(DateTime billDateUtc, int tokenNumber)
        {
            var datePart = billDateUtc.ToString("yyyyMMdd");
            return $"BILL-{datePart}-{tokenNumber:D3}";
        }

        private static BillDto MapToDto(Bill bill)
        {
            return new BillDto
            {
                Id = bill.Id,
                TokenNumber = bill.TokenNumber,
                BillNumber = bill.BillNumber,
                Subtotal = bill.Subtotal,
                Gst = bill.Gst,
                ServiceCharge = bill.ServiceCharge,
                Total = bill.Total,
                PaymentMethod = bill.PaymentMethod,
                Platform = bill.Platform,
                CreatedAt = bill.CreatedAt,
                CustomerName = bill.CustomerName,
                CustomerPhone = bill.CustomerPhone,
                Items = bill.BillItems.Select(i => new BillItemResponseDto
                {
                    Id = i.Id,
                    ProductId = i.ProductId,
                    ProductName = i.ProductName,
                    Price = i.Price,
                    Quantity = i.Quantity,
                    Total = i.Total
                }).ToList()
            };
        }
    }
}
