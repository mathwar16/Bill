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
    public class MessageTemplatesController : BaseController
    {
        private readonly ApplicationDbContext _context;

        public MessageTemplatesController(ApplicationDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<MessageTemplateDto>>> GetTemplates()
        {
            var templates = await _context.MessageTemplates
                .AsNoTracking()
                .Where(t => t.UserId == CurrentUserId)
                .OrderByDescending(t => t.CreatedAt)
                .Select(t => new MessageTemplateDto
                {
                    Id = t.Id,
                    Name = t.Name,
                    Content = t.Content,
                    ImageUrl = t.ImageUrl,
                    CreatedAt = t.CreatedAt
                })
                .ToListAsync();

            return Ok(templates);
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<MessageTemplateDto>> GetTemplate(int id)
        {
            var template = await _context.MessageTemplates
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == id && t.UserId == CurrentUserId);

            if (template == null)
                return NotFound(new { error = "Template not found" });

            return Ok(new MessageTemplateDto
            {
                Id = template.Id,
                Name = template.Name,
                Content = template.Content,
                ImageUrl = template.ImageUrl,
                CreatedAt = template.CreatedAt
            });
        }

        [HttpPost]
        public async Task<ActionResult<MessageTemplateDto>> CreateTemplate(CreateMessageTemplateDto dto)
        {
            var template = new MessageTemplate
            {
                Name = dto.Name,
                Content = dto.Content,
                ImageUrl = dto.ImageUrl,
                UserId = CurrentUserId,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            _context.MessageTemplates.Add(template);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetTemplate), new { id = template.Id },
                new MessageTemplateDto
                {
                    Id = template.Id,
                    Name = template.Name,
                    Content = template.Content,
                    ImageUrl = template.ImageUrl,
                    CreatedAt = template.CreatedAt
                });
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<MessageTemplateDto>> UpdateTemplate(int id, UpdateMessageTemplateDto dto)
        {
            var template = await _context.MessageTemplates
                .FirstOrDefaultAsync(t => t.Id == id && t.UserId == CurrentUserId);

            if (template == null)
                return NotFound(new { error = "Template not found" });

            template.Name = dto.Name;
            template.Content = dto.Content;
            template.ImageUrl = dto.ImageUrl;
            template.UpdatedAt = DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return Ok(new MessageTemplateDto
            {
                Id = template.Id,
                Name = template.Name,
                Content = template.Content,
                ImageUrl = template.ImageUrl,
                CreatedAt = template.CreatedAt
            });
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteTemplate(int id)
        {
            var template = await _context.MessageTemplates
                .FirstOrDefaultAsync(t => t.Id == id && t.UserId == CurrentUserId);

            if (template == null)
                return NotFound(new { error = "Template not found" });

            _context.MessageTemplates.Remove(template);
            await _context.SaveChangesAsync();

            return NoContent();
        }

        [HttpGet("customers")]
        public async Task<ActionResult<object>> GetUniqueCustomers(
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 10,
            [FromQuery] string? search = null)
        {
            var query = _context.Bills
                .AsNoTracking()
                .Where(b => b.UserId == CurrentUserId && !string.IsNullOrEmpty(b.CustomerPhone))
                .GroupBy(b => b.CustomerPhone)
                .Select(g => new CustomerDto
                {
                    Phone = g.Key!,
                    Name = g.Max(b => b.CustomerName) ?? "Unknown",
                    TotalOrders = g.Count(),
                    LastOrderDate = g.Max(b => b.CreatedAt)
                });

            if (!string.IsNullOrEmpty(search))
            {
                var lowerSearch = search.ToLower();
                query = query.Where(c => 
                    c.Name.ToLower().Contains(lowerSearch) || 
                    c.Phone.Contains(lowerSearch));
            }

            var totalCount = await query.CountAsync();
            var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);

            var customers = await query
                .OrderByDescending(c => c.LastOrderDate)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            return Ok(new
            {
                items = customers,
                totalCount = totalCount,
                page = page,
                pageSize = pageSize,
                totalPages = totalPages
            });
        }
    }
}
