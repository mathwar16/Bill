window.onload = async () => {
    if (!checkAuth()) {
        window.location.href = 'login.html';
        return;
    }
    initTransactions();
};

function initTransactions() {
    initProfile();
    
    // Set default date range to current month
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    // Format to yyyy-mm-dd for input fields
    const formatDate = (date) => date.toISOString().split('T')[0];
    
    document.getElementById('historyStartDate').value = formatDate(firstDay);
    document.getElementById('historyEndDate').value = formatDate(lastDay);
    
    loadTransactions();
}

async function loadTransactions(page = 1) {
    const start = document.getElementById('historyStartDate').value;
    const end = document.getElementById('historyEndDate').value;

    try {
        const response = await getBills(page, 15, start, end);
        renderTransactions(response);
    } catch (error) {
        showToast("Error loading transactions", "error");
    }
}

function renderTransactions(data) {
    const tbody = document.getElementById("transactionsTable");
    if (!tbody) return;

    if (!data.items || data.items.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 2rem; color: var(--text-muted);">No transactions found.</td></tr>';
        return;
    }

    tbody.innerHTML = data.items.map(b => `
        <tr style="border-bottom: 1px solid var(--border); transition: background 0.3s;" onmouseover="this.style.background='rgba(99, 102, 241, 0.05)'" onmouseout="this.style.background='transparent'">
            <td style="padding: 1.25rem 1rem;">
                <div style="font-weight: 700; color: var(--text-primary);">#${b.billNumber}</div>
                <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 0.25rem;">Token: ${b.tokenNumber}</div>
            </td>
            <td style="padding: 1.25rem 1rem;">
                <div style="color: var(--text-secondary);">${formatLocalTime(b.createdAt).split(',')[0]}</div>
                <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 0.25rem;">${formatLocalTime(b.createdAt).split(',')[1] || ''}</div>
            </td>
            <td style="padding: 1.25rem 1rem;">
                <span class="badge" style="background: rgba(99, 102, 241, 0.1); color: var(--primary-light); padding: 0.35rem 0.65rem; border-radius: 6px; font-weight: 600; font-size: 0.75rem; border: 1px solid rgba(99, 102, 241, 0.2);">
                    ${b.platform}
                </span>
            </td>
            <td style="padding: 1.25rem 1rem;">
                <div style="font-weight: 500;">${b.paymentMethod}</div>
            </td>
            <td style="padding: 1.25rem 1rem; max-width: 250px;">
                <div style="font-size: 0.85rem; color: var(--text-secondary); line-height: 1.4;">
                    ${b.items && b.items.length > 0 ? b.items.map(i => `<span style="white-space: nowrap;">${i.productName} (x${i.quantity})</span>`).join(', ') : '<span style="color: var(--text-muted);">No items</span>'}
                </div>
            </td>
            <td style="padding: 1.25rem 1rem; text-align: right;">
                <div style="font-weight: 800; font-size: 1.1rem; color: var(--accent-light);">₹${b.total.toFixed(2)}</div>
            </td>
        </tr>
    `).join('');

    renderHistoryPagination(data);
}

function renderHistoryPagination(data) {
    const container = document.getElementById("historyPagination");
    if (!container) return;

    if (data.totalPages <= 1) {
        container.innerHTML = "";
        return;
    }

    let html = `<button class="page-btn" ${data.page === 1 ? 'disabled' : ''} onclick="loadTransactions(${data.page - 1})">Prev</button>`;
    for (let i = 1; i <= data.totalPages; i++) {
        html += `<button class="page-btn ${data.page === i ? 'active' : ''}" onclick="loadTransactions(${i})">${i}</button>`;
    }
    html += `<button class="page-btn" ${data.page === data.totalPages ? 'disabled' : ''} onclick="loadTransactions(${data.page + 1})">Next</button>`;
    container.innerHTML = html;
}

// Profile and toast functions are now in common.js

async function exportTransactions() {
    const start = document.getElementById('historyStartDate').value;
    const end = document.getElementById('historyEndDate').value;

    try {
        // Fetch a larger page size to export more records at once
        const response = await getBills(1, 1000, start, end);
        const items = response.items || [];
        if (items.length === 0) {
            showToast("No transactions to export for the selected range", "error");
            return;
        }

        const header = [
            "TokenNumber",
            "BillNumber",
            "DateTime",
            "Platform",
            "PaymentMethod",
            "Items",
            "Subtotal",
            "GST",
            "ServiceCharge",
            "Total"
        ];

        const rows = items.map(b => [
            b.tokenNumber ?? "",
            b.billNumber,
            formatLocalTime(b.createdAt), 
            b.platform,
            b.paymentMethod,
            b.items && b.items.length > 0 ? b.items.map(i => `${i.productName} (x${i.quantity})`).join('; ') : 'No items',
            b.subtotal.toFixed(2),
            b.gst.toFixed(2),
            b.serviceCharge.toFixed(2),
            b.total.toFixed(2)
        ]);

        // Calculate Grand Totals
        const grandSubtotal = items.reduce((sum, b) => sum + (b.subtotal || 0), 0);
        const grandGst = items.reduce((sum, b) => sum + (b.gst || 0), 0);
        const grandService = items.reduce((sum, b) => sum + (b.serviceCharge || 0), 0);
        const grandTotal = items.reduce((sum, b) => sum + (b.total || 0), 0);

        const totalRow = [
            "GRAND TOTAL",
            "",
            "",
            "",
            "",
            `Total Orders: ${items.length}`,
            grandSubtotal.toFixed(2),
            grandGst.toFixed(2),
            grandService.toFixed(2),
            grandTotal.toFixed(2)
        ];

        const csvContent = [header, ...rows, [], totalRow]
            .map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))
            .join("\r\n");

        const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        const fileNameDate = start || end || new Date().toISOString().split("T")[0];
        link.download = `transactions_${fileNameDate}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        showToast("Transactions exported successfully");
    } catch (error) {
        console.error("Error exporting transactions:", error);
        showToast("Failed to export transactions", "error");
    }
}
