let allTemplates = [];
let customerData = {
    items: [],
    totalCount: 0,
    page: 1,
    pageSize: 10,
    totalPages: 0
};
let selectedCustomers = new Set(); // Stores phone numbers of selected customers
let searchTerm = "";

window.onload = async () => {
    if (!checkAuth()) {
        window.location.href = 'login.html';
        return;
    }

    initProfile();
    await loadTemplates();
    await loadCustomers();

    // Event listeners
    document.getElementById("templateForm").addEventListener("submit", handleTemplateSubmit);
    
    let searchTimeout;
    document.getElementById("searchCustomers").addEventListener("input", (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            searchTerm = e.target.value;
            customerData.page = 1;
            loadCustomers();
        }, 500);
    });

    initWhatsAppSocket();
};

async function loadTemplates() {
    try {
        allTemplates = await getMessageTemplates();
        renderTemplates();
        populateTemplateSelector();
        updateCounts();
    } catch (error) {
        console.error("Error loading templates:", error);
        showToast("Failed to load templates", "error");
    }
}

async function loadCustomers() {
    try {
        const data = await getUniqueCustomers(customerData.page, customerData.pageSize, searchTerm);
        customerData = data;
        renderCustomers();
        updatePaginationUI();
        updateCounts();
    } catch (error) {
        console.error("Error loading customers:", error);
        showToast("Failed to load customers", "error");
    }
}

function updateCounts() {
    document.getElementById("totalCustomersCount").innerText = customerData.totalCount;
    document.getElementById("totalTemplatesCount").innerText = allTemplates.length;
}

function renderTemplates() {
    const list = document.getElementById("templatesList");
    if (!list) return;

    if (allTemplates.length === 0) {
        list.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-muted);">No templates found. Add one to get started!</div>`;
        return;
    }

    list.innerHTML = allTemplates.map(t => `
        <div class="card" style="padding: 1.25rem;">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.75rem;">
                <h4 style="margin: 0;">${t.name}</h4>
                <div style="display: flex; gap: 0.5rem;">
                    <button class="edit-btn-small" onclick="editTemplate(${t.id})">Edit</button>
                    <button class="remove-btn-small" onclick="handleDeleteTemplate(${t.id})">×</button>
                </div>
            </div>
            <p style="font-size: 0.9rem; color: var(--text-secondary); white-space: pre-wrap; margin-bottom: 0.5rem;">${t.content}</p>
            ${t.imageUrl ? `<div style="font-size: 0.8rem; color: var(--primary-light); overflow: hidden; text-overflow: ellipsis;">🖼️ ${t.imageUrl}</div>` : ''}
        </div>
    `).join('');
}

function renderCustomers() {
    const tbody = document.getElementById("customersTableBody");
    if (!tbody) return;

    if (customerData.items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 2rem; color: var(--text-muted);">No customers found.</td></tr>`;
        return;
    }

    tbody.innerHTML = customerData.items.map(c => `
        <tr style="border-bottom: 1px solid var(--border);">
            <td style="padding: 1rem;">
                <input type="checkbox" value="${c.phone}" 
                    ${selectedCustomers.has(c.phone) ? 'checked' : ''} 
                    onclick="toggleCustomerSelection('${c.phone}')">
            </td>
            <td style="padding: 1rem; font-weight: 600;">${c.name}</td>
            <td style="padding: 1rem;">${c.phone}</td>
            <td style="padding: 1rem; text-align: center;">${c.totalOrders}</td>
            <td style="padding: 1rem;">${c.lastOrderDate ? new Date(c.lastOrderDate).toLocaleDateString() : 'N/A'}</td>
        </tr>
    `).join('');

    // Update select all checkbox state
    updateSelectAllCheckbox();
}

function updatePaginationUI() {
    document.getElementById("currentPageDisplay").innerText = customerData.page;
    document.getElementById("prevPageBtn").disabled = customerData.page <= 1;
    document.getElementById("nextPageBtn").disabled = customerData.page >= customerData.totalPages;
    
    const start = (customerData.page - 1) * customerData.pageSize + 1;
    const end = Math.min(customerData.page * customerData.pageSize, customerData.totalCount);
    document.getElementById("pageInfo").innerText = customerData.totalCount > 0 
        ? `Showing ${start} to ${end} of ${customerData.totalCount} customers`
        : `Showing 0 to 0 of 0 customers`;
}

function changePage(delta) {
    const newPage = customerData.page + delta;
    if (newPage >= 1 && newPage <= customerData.totalPages) {
        customerData.page = newPage;
        loadCustomers();
    }
}

function changePageSize(size) {
    customerData.pageSize = parseInt(size);
    customerData.page = 1;
    loadCustomers();
}

function toggleCustomerSelection(phone) {
    if (selectedCustomers.has(phone)) {
        selectedCustomers.delete(phone);
    } else {
        selectedCustomers.add(phone);
    }
    updateSelectAllCheckbox();
}

function toggleSelectAll(checked) {
    customerData.items.forEach(c => {
        if (checked) {
            selectedCustomers.add(c.phone);
        } else {
            selectedCustomers.delete(c.phone);
        }
    });
    renderCustomers();
}

function updateSelectAllCheckbox() {
    const selectAll = document.getElementById("selectAllCheckbox");
    if (!selectAll || customerData.items.length === 0) return;
    
    const allOnPageSelected = customerData.items.every(c => selectedCustomers.has(c.phone));
    selectAll.checked = allOnPageSelected;
}

function populateTemplateSelector() {
    const selector = document.getElementById("templateSelector");
    selector.innerHTML = '<option value="">-- Choose a template --</option>' + 
        allTemplates.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
}

function loadTemplateToEditor() {
    const templateId = document.getElementById("templateSelector").value;
    if (!templateId) return;

    const template = allTemplates.find(t => t.id == templateId);
    if (template) {
        document.getElementById("messageEditor").value = template.content;
        document.getElementById("messageImageUrl").value = template.imageUrl || "";
    }
}

function openTemplateModal(templateId = null) {
    const modal = document.getElementById("templateModal");
    const title = document.getElementById("templateModalTitle");
    const form = document.getElementById("templateForm");
    
    form.reset();
    document.getElementById("templateId").value = "";

    if (templateId) {
        const t = allTemplates.find(temp => temp.id == templateId);
        if (t) {
            title.innerText = "📝 Edit Template";
            document.getElementById("templateId").value = t.id;
            document.getElementById("templateName").value = t.name;
            document.getElementById("templateContent").value = t.content;
            document.getElementById("templateImageUrl").value = t.imageUrl || "";
        }
    } else {
        title.innerText = "📝 Add Template";
    }

    modal.classList.add("show");
}

function closeTemplateModal() {
    const modal = document.getElementById("templateModal");
    modal.classList.remove("show");
}

async function handleTemplateSubmit(e) {
    e.preventDefault();
    const id = document.getElementById("templateId").value;
    const data = {
        name: document.getElementById("templateName").value,
        content: document.getElementById("templateContent").value,
        imageUrl: document.getElementById("templateImageUrl").value
    };

    try {
        if (id) {
            await updateMessageTemplate(id, data);
            showToast("Template updated!");
        } else {
            await createMessageTemplate(data);
            showToast("Template created!");
        }
        closeTemplateModal();
        await loadData();
    } catch (error) {
        console.error("Error saving template:", error);
        showToast("Failed to save template", "error");
    }
}

async function handleDeleteTemplate(id) {
    if (!confirm("Are you sure you want to delete this template?")) return;

    try {
        await deleteMessageTemplate(id);
        showToast("Template deleted");
        await loadData();
    } catch (error) {
        console.error("Error deleting template:", error);
        showToast("Failed to delete template", "error");
    }
}

function editTemplate(id) {
    openTemplateModal(id);
}

let broadcastQueue = [];
let currentQueueIndex = -1;
let socket = null;
let whatsappConnected = false;

// Initialize Socket.io connection to the WhatsApp Service
function initWhatsAppSocket() {
    socket = io('http://localhost:3001');

    socket.on('connect', () => {
        console.log('Connected to WhatsApp Service');
        fetchWhatsAppStatus();
    });

    socket.on('status', (status) => {
        updateWhatsAppStatusUI(status);
    });

    socket.on('qr', (qr) => {
        updateQRUI(qr);
    });

    socket.on('broadcast-progress', (data) => {
        updateAutomatedProgressUI(data);
    });

    socket.on('broadcast-done', (data) => {
        showToast(`Broadcast completed! Sent to ${data.total} recipients.`, 'success');
        setTimeout(closeBroadcastModal, 2000);
    });

    socket.on('disconnect', () => {
        updateWhatsAppStatusUI('DISCONNECTED');
    });
}

async function fetchWhatsAppStatus() {
    try {
        const response = await fetch('http://localhost:3001/status');
        const data = await response.json();
        updateWhatsAppStatusUI(data.status);
        if (data.status === 'QR_RECEIVED' && data.qr) {
            updateQRUI(data.qr);
        }
    } catch (error) {
        console.error('Failed to fetch WhatsApp status:', error);
    }
}

function updateWhatsAppStatusUI(status) {
    const statusEl = document.getElementById('whatsappStatus');
    const connectBtn = document.querySelector('#whatsappStatusCard button');
    
    whatsappConnected = (status === 'CONNECTED');
    statusEl.innerText = status;
    
    if (whatsappConnected) {
        statusEl.style.color = '#10b981'; // Green
        connectBtn.innerText = 'Connected';
        connectBtn.disabled = true;
        closeQRModal();
    } else {
        statusEl.style.color = '#ef4444'; // Red
        connectBtn.innerText = 'Connect';
        connectBtn.disabled = false;
    }
}

function updateQRUI(qr) {
    const qrPlaceholder = document.getElementById('qrPlaceholder');
    const qrImage = document.getElementById('qrImage');
    const qrStatus = document.getElementById('qrStatus');

    if (qr) {
        qrPlaceholder.style.display = 'none';
        qrImage.src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qr)}`;
        qrImage.style.display = 'block';
        qrStatus.innerText = 'Scan the QR code with your phone';
    }
}

function openQRModal() {
    document.getElementById('qrModal').classList.add('show');
    fetchWhatsAppStatus();
}

function closeQRModal() {
    document.getElementById('qrModal').classList.remove('show');
}

function getFormattedMessage(customerName) {
    let content = document.getElementById("messageEditor").value;
    // Replace placeholders
    content = content.replace(/{name}/g, customerName);
    return encodeURIComponent(content);
}

function sendToCustomer(phone, name, target = '_blank') {
    const message = getFormattedMessage(name);
    const cleanPhone = phone.replace(/\D/g, '');
    const url = `https://wa.me/${cleanPhone}?text=${message}`;
    
    // If we're broadcasting, we use the same named window
    if (target === 'whatsapp_broadcast') {
        if (!broadcastWindow || broadcastWindow.closed) {
            broadcastWindow = window.open(url, target);
        } else {
            broadcastWindow.location.href = url;
            broadcastWindow.focus();
        }
    } else {
        window.open(url, '_blank');
    }
}

function sendToSelected() {
    if (selectedCustomers.size === 0) {
        alert("Please select at least one customer first.");
        return;
    }

    const message = document.getElementById("messageEditor").value;
    if (!message.trim()) {
        alert("Please select a template or write a message first.");
        return;
    }

    if (!whatsappConnected) {
        alert("Please connect WhatsApp first using the 'Connect' button in the status card.");
        openQRModal();
        return;
    }

    // Convert Set of phones back to recipient objects
    // Note: Since we only have phones in selectedCustomers, we might want to get names too.
    // For simplicity, we'll try to find them in current page, or just send phone.
    // Ideally, we'd store {phone, name} in the set or a map.
    
    const recipients = Array.from(selectedCustomers).map(phone => {
        // Try to find the name in the current page's items
        const customer = customerData.items.find(c => c.phone === phone);
        return { 
            name: customer ? customer.name : "Customer", 
            phone 
        };
    });

    startAutomatedBroadcast(recipients, message);
}

async function sendToAll() {
    if (!confirm("This will send the message to ALL customers in the system. Are you sure?")) return;

    const message = document.getElementById("messageEditor").value;
    if (!message.trim()) {
        alert("Please write a message first.");
        return;
    }

    if (!whatsappConnected) {
        alert("Please connect WhatsApp first.");
        openQRModal();
        return;
    }

    try {
        // Fetch all customers first (or we could have a "send-to-all" endpoint on backend)
        const allData = await getUniqueCustomers(1, 10000); // Fetch a large batch
        const recipients = allData.items.map(c => ({ name: c.name, phone: c.phone }));
        
        startAutomatedBroadcast(recipients, message);
    } catch (error) {
        console.error("Error fetching all customers:", error);
        alert("Failed to fetch customer list.");
    }
}

async function startAutomatedBroadcast(recipients, message) {
    try {
        const response = await fetch('http://localhost:3001/send-bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ recipients, message })
        });

        if (response.ok) {
            showBroadcastModal();
            // Reset progress UI for automation
            const sendBtn = document.getElementById("sendNextBtn");
            sendBtn.style.display = 'none'; // Automation doesn't need "Next"
            document.getElementById("broadcastTitle").innerText = "Automated Sending...";
        } else {
            const err = await response.json();
            alert(`Failed to start broadcast: ${err.error}`);
        }
    } catch (error) {
        console.error('Error starting broadcast:', error);
        alert("Action failed. Make sure the WhatsApp service is running.");
    }
}

function updateAutomatedProgressUI(data) {
    document.getElementById("broadcastProgress").innerText = `Recipient ${data.index + 1} of ${data.total}`;
    document.getElementById("currentRecipientName").innerText = data.currentName;
    document.getElementById("currentRecipientPhone").innerText = data.status === 'SENT' ? 'Success ✓' : 'Failed ✗';
}

function showBroadcastModal() {
    document.getElementById("broadcastModal").classList.add("show");
}

function closeBroadcastModal() {
    document.getElementById("broadcastModal").classList.remove("show");
}

function updateBroadcastUI() {
    const current = broadcastQueue[currentQueueIndex];
    document.getElementById("broadcastProgress").innerText = `Recipient ${currentQueueIndex + 1} of ${broadcastQueue.length}`;
    document.getElementById("currentRecipientName").innerText = current.name;
    document.getElementById("currentRecipientPhone").innerText = current.phone;
    
    const sendBtn = document.getElementById("sendNextBtn");
    if (currentQueueIndex === broadcastQueue.length - 1) {
        sendBtn.innerHTML = `Finish <span class="material-icons" style="font-size: 1.2rem; vertical-align: middle; margin-left: 0.5rem;">check_circle</span>`;
    } else {
        sendBtn.innerHTML = `Send & Next <span class="material-icons" style="font-size: 1.2rem; vertical-align: middle; margin-left: 0.5rem;">arrow_forward</span>`;
    }
}

function processNextInQueue() {
    if (currentQueueIndex >= broadcastQueue.length - 1) {
        stopBroadcast();
        showToast("Broadcast completed successfully!");
        return;
    }

    currentQueueIndex++;
    updateBroadcastUI();
    
    const next = broadcastQueue[currentQueueIndex];
    sendToCustomer(next.phone, next.name, 'whatsapp_broadcast');
}

function skipCurrent() {
    if (currentQueueIndex >= broadcastQueue.length - 1) {
        stopBroadcast();
        return;
    }
    currentQueueIndex++;
    updateBroadcastUI();
}

function stopBroadcast() {
    broadcastQueue = [];
    currentQueueIndex = -1;
    closeBroadcastModal();
}
