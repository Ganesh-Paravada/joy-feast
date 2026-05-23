const isLocalFrontend = ["", "3000", "5500", "5501"].includes(window.location.port);
const isBackendHost = window.location.port === "5000" || !["localhost", "127.0.0.1", ""].includes(window.location.hostname);
const API_BASE_URL = isBackendHost ? "" : "http://localhost:5000";

const api = {
    login:`${API_BASE_URL}/api/auth/login`,
    register:`${API_BASE_URL}/api/auth/register`,
    me:`${API_BASE_URL}/api/auth/me`,
    donations:`${API_BASE_URL}/api/donations`,
    notifications:`${API_BASE_URL}/api/notifications`,
    stats:`${API_BASE_URL}/api/donations/dashboard/stats`
};

let currentUser = JSON.parse(localStorage.getItem("joyFeastCurrentUser")) || null;
let authToken = localStorage.getItem("joyFeastToken") || "";
let donations = [];
let notifications = [];
let socket = null;

const placeholderImage = "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?ixlib=rb-4.0.3&auto=format&fit=crop&w=900&q=70";

const $ = (id) => document.getElementById(id);

const elements = {
    loginBtn:$("loginBtn"),
    signupBtn:$("signupBtn"),
    logoutBtn:$("logoutBtn"),
    heroSignupBtn:$("heroSignupBtn"),
    loginModal:$("loginModal"),
    signupModal:$("signupModal"),
    loginForm:$("loginForm"),
    signupForm:$("signupForm"),
    foodDonationForm:$("foodDonationForm"),
    dashboard:$("dashboard"),
    donorDashboard:$("donorDashboard"),
    receiverDashboard:$("receiverDashboard"),
    donorFoodList:$("donorFoodList"),
    receiverFoodList:$("receiverFoodList"),
    donationHistoryList:$("donationHistoryList"),
    receiverHistoryList:$("receiverHistoryList"),
    topDonorsGrid:$("topDonorsGrid"),
    notification:$("notification"),
    notificationBell:$("notificationBell"),
    notificationButton:$("notificationButton"),
    notificationPanel:$("notificationPanel"),
    notificationCount:$("notificationCount"),
    notificationList:$("notificationList"),
    markAllRead:$("markAllRead"),
    searchFood:$("searchFood"),
    filterFood:$("filterFood"),
    map:$("map")
};

const request = async (url, options = {}) => {
    const response = await fetch(url, {
        headers:{
            "Content-Type":"application/json",
            ...(authToken ? {Authorization:`Bearer ${authToken}`} : {}),
            ...(options.headers || {})
        },
        ...options
    });
    const data = await response.json();

    if(!response.ok){
        throw new Error(data.message || "Request failed");
    }

    return data;
};

const escapeHtml = (value) => String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const showModal = (modal) => modal.classList.add("show");
const hideModal = (modal) => modal.classList.remove("show");

const showNotification = (message, type = "success") => {
    elements.notification.textContent = message;
    elements.notification.className = `notification ${type} show`;

    setTimeout(() => {
        elements.notification.classList.remove("show");
    }, 3200);
};

const formatDate = (dateString) => {
    if(!dateString) return "-";
    return new Date(dateString).toLocaleDateString(undefined, {
        year:"numeric",
        month:"short",
        day:"numeric"
    });
};

const statusLabel = (status) => ({
    available:"Available",
    requested:"Requested",
    completed:"Completed",
    cancelled:"Cancelled",
    outdated:"Outdated"
}[status] || status);

const setSession = (user, token) => {
    currentUser = user;
    authToken = token;
    localStorage.setItem("joyFeastCurrentUser", JSON.stringify(user));
    localStorage.setItem("joyFeastToken", token);
    connectSocket();
};

const clearCurrentUser = () => {
    currentUser = null;
    authToken = "";
    localStorage.removeItem("joyFeastCurrentUser");
    localStorage.removeItem("joyFeastToken");
    if(socket){
        socket.disconnect();
        socket = null;
    }
};

const connectSocket = () => {
    if(!currentUser || socket || typeof io === "undefined") return;

    socket = io(API_BASE_URL || window.location.origin);
    socket.emit("join", currentUser._id);

    socket.on("donation:created", async () => {
        if(currentUser.role === "receiver"){
            showNotification("New food donation available", "info");
        }
        await loadDashboard();
    });

    socket.on("donation:updated", async () => {
        await loadDashboard();
    });

    socket.on("notification:new", async (event) => {
        showNotification(event.message || "You have a new notification", "info");
        await loadNotifications();
        await loadDashboard();
    });
};

const scrollToDashboard = () => {
    elements.dashboard.scrollIntoView({
        behavior:"smooth",
        block:"start"
    });
};

const setRoleTabs = () => {
    if(currentUser?.role === "donor"){
        document.querySelectorAll("#donorDashboard .tab").forEach((tab) => {
            tab.classList.toggle("active", tab.dataset.tab === "donate");
        });
        $("donateTab").classList.remove("hidden");
        $("historyTab").classList.add("hidden");
    }

    if(currentUser?.role === "receiver"){
        document.querySelectorAll("#receiverDashboard .tab").forEach((tab) => {
            tab.classList.toggle("active", tab.dataset.tab === "receiverAvailable");
        });
        $("receiverAvailableTab").classList.remove("hidden");
        $("receiverHistoryTab").classList.add("hidden");
    }
};

const updateUI = async () => {
    const isLoggedIn = Boolean(currentUser);

    elements.loginBtn.classList.toggle("hidden", isLoggedIn);
    elements.signupBtn.classList.toggle("hidden", isLoggedIn);
    elements.logoutBtn.classList.toggle("hidden", !isLoggedIn);
    elements.notificationBell.classList.toggle("hidden", !isLoggedIn);
    elements.dashboard.classList.toggle("hidden", !isLoggedIn);
    elements.donorDashboard.classList.add("hidden");
    elements.receiverDashboard.classList.add("hidden");

    if(!isLoggedIn){
        await loadStats();
        renderMap([]);
        return;
    }

    if(!authToken){
        clearCurrentUser();
        showNotification("Please login again.", "info");
        await updateUI();
        return;
    }

    connectSocket();
    setRoleTabs();

    if(currentUser.role === "donor"){
        elements.donorDashboard.classList.remove("hidden");
        $("donorName").textContent = currentUser.username;
    }else{
        elements.receiverDashboard.classList.remove("hidden");
        $("receiverName").textContent = currentUser.username;
    }

    await loadDashboard();
    await loadNotifications();
};

const loadStats = async () => {
    try{
        const stats = await request(api.stats);
        $("totalMealsSaved").textContent = stats.totalMealsSaved.toLocaleString();
        $("totalDonors").textContent = stats.totalDonors.toLocaleString();
        $("totalReceivers").textContent = stats.totalReceivers.toLocaleString();
        $("co2Reduced").textContent = stats.co2Reduced.toLocaleString();
        renderTopDonors(stats.topDonors || []);
    }catch(error){
        renderTopDonors([]);
    }
};

const renderTopDonors = (topDonors) => {
    if(topDonors.length === 0){
        elements.topDonorsGrid.innerHTML = `<p class="empty-state">No donors available yet.</p>`;
        return;
    }

    elements.topDonorsGrid.innerHTML = topDonors.map((donor, index) => {
        const medal = ["gold", "silver", "bronze"][index] || "";
        return `
            <div class="donor-card ${medal}">
                <div class="donor-avatar"><i class="fas fa-user"></i></div>
                <div class="donor-rank rank-${index + 1}">Top ${index + 1}</div>
                <h3>${escapeHtml(donor.username)}</h3>
                <div class="donor-stats">
                    <div class="donor-stat">
                        <h4>${donor.donationsCount || 0}</h4>
                        <p>Donations</p>
                    </div>
                    <div class="donor-stat">
                        <h4>${donor.totalQuantity || 0}</h4>
                        <p>Meals</p>
                    </div>
                </div>
            </div>
        `;
    }).join("");
};

const loadDashboard = async () => {
    await loadStats();
    const query = currentUser.role === "donor" ? `?donorId=${currentUser._id}` : "";
    const data = await request(`${api.donations}${query}`);
    donations = data.donations || [];

    if(currentUser.role === "donor"){
        renderDonorDonations();
        renderDonorHistory();
    }else{
        renderReceiverDonations();
        renderReceiverHistory();
    }
};

const renderDonorDonations = () => {
    const active = donations.filter((donation) => donation.status !== "completed" && donation.status !== "cancelled");

    if(active.length === 0){
        elements.donorFoodList.innerHTML = `<p class="empty-state">You haven't shared any food yet.</p>`;
        return;
    }

    elements.donorFoodList.innerHTML = active.map((donation) => createFoodCard(donation, true)).join("");
    bindDonationButtons();
};

const renderReceiverDonations = () => {
    const searchTerm = elements.searchFood.value.toLowerCase();
    const filterValue = elements.filterFood.value;
    let available = donations.filter((donation) => donation.status === "available");

    if(searchTerm){
        available = available.filter((donation) => {
            const source = `${donation.foodType} ${donation.address}`.toLowerCase();
            return source.includes(searchTerm);
        });
    }

    if(filterValue){
        available = available.filter((donation) => donation.foodType === filterValue);
    }

    if(available.length === 0){
        elements.receiverFoodList.innerHTML = `<p class="empty-state">No matching food donations found.</p>`;
    }else{
        elements.receiverFoodList.innerHTML = available.map((donation) => createFoodCard(donation, false)).join("");
    }

    renderMap(available);
    bindDonationButtons();
};

const createFoodCard = (donation, isDonorView) => {
    const donor = donation.donor || {};
    const receiver = donation.requestedBy || {};
    const firstAddress = escapeHtml(donation.address).split(",")[0];
    const image = escapeHtml(donation.image || placeholderImage);
    const requestedInfo = isDonorView && donation.status === "requested"
        ? `<p class="request-note"><i class="fas fa-info-circle"></i> Requested by ${escapeHtml(receiver.username)}</p>`
        : "";
    const phoneDisplay = !isDonorView && donor.phone
        ? `<div class="phone-display"><i class="fas fa-phone"></i> ${escapeHtml(donor.phone)}</div>`
        : isDonorView && receiver.phone
            ? `<div class="phone-display"><i class="fas fa-phone"></i> ${escapeHtml(receiver.phone)}</div>`
            : "";
    const receiverAction = !isDonorView && donation.status === "available"
        ? `<button class="btn btn-request request-donation" data-id="${donation._id}">Request Food</button>`
        : "";
    const donorActions = isDonorView && donation.status === "requested"
        ? `
            <div class="donation-actions">
                <button class="btn btn-primary btn-small complete-donation" data-id="${donation._id}">Mark as Received</button>
                <button class="btn btn-outline btn-small cancel-donation" data-id="${donation._id}">Cancel Request</button>
            </div>
        `
        : "";

    return `
        <div class="food-card ${donation.status === "outdated" ? "expired" : ""} ${donation.status === "requested" ? "requested" : ""}">
            <div class="food-image" style="background-image:url('${image}')"></div>
            <div class="food-details">
                <h3>${escapeHtml(donation.foodType)}</h3>
                <div class="food-meta">
                    <span><i class="fas fa-user"></i> ${isDonorView ? "You" : escapeHtml(donor.username)}</span>
                    <span><i class="fas fa-map-marker-alt"></i> ${firstAddress}</span>
                </div>
                <p><i class="fas fa-weight-hanging"></i> Quantity: ${escapeHtml(donation.quantity)}</p>
                <p><i class="fas fa-calendar-alt"></i> Expires: ${formatDate(donation.expiryDate)}</p>
                ${phoneDisplay}
                <div class="food-status status-${donation.status}">${statusLabel(donation.status)}</div>
                ${requestedInfo}
                ${receiverAction}
                ${donorActions}
            </div>
        </div>
    `;
};

const renderDonorHistory = () => {
    const history = donations;

    if(history.length === 0){
        elements.donationHistoryList.innerHTML = `<p class="empty-state">No donations yet. Share food to start building your history.</p>`;
        return;
    }

    elements.donationHistoryList.innerHTML = history.map((donation) => {
        const receiver = donation.requestedBy || {};
        return `
            <div class="history-item">
                <div class="history-info">
                    <h4>${escapeHtml(donation.foodType)} - ${escapeHtml(donation.quantity)}</h4>
                    <p>Requested by: ${escapeHtml(receiver.username || "-")}</p>
                    <p>Receiver Phone: ${escapeHtml(receiver.phone || "-")}</p>
                    <p>Requested: ${formatDate(donation.requestedDate)}</p>
                    ${donation.completedDate ? `<p>Completed: ${formatDate(donation.completedDate)}</p>` : ""}
                </div>
                <div class="history-status status-${donation.status}">${statusLabel(donation.status)}</div>
            </div>
        `;
    }).join("");
};

const renderReceiverHistory = () => {
    const history = donations.filter((donation) => {
        const requesterId = donation.requestedBy?._id || donation.requestedBy;
        return String(requesterId || "") === String(currentUser._id);
    });

    if(history.length === 0){
        elements.receiverHistoryList.innerHTML = `<p class="empty-state">No food requests yet. Request available food to track it here.</p>`;
        return;
    }

    elements.receiverHistoryList.innerHTML = history.map((donation) => {
        const donor = donation.donor || {};
        return `
            <div class="history-item">
                <div class="history-info">
                    <h4>${escapeHtml(donation.foodType)} - ${escapeHtml(donation.quantity)}</h4>
                    <p>Donated by: ${escapeHtml(donor.username || "-")}</p>
                    <p>Donor Phone: ${escapeHtml(donor.phone || "-")}</p>
                    <p>Requested: ${formatDate(donation.requestedDate)}</p>
                    ${donation.completedDate ? `<p>Completed: ${formatDate(donation.completedDate)}</p>` : ""}
                </div>
                <div class="history-status status-${donation.status}">${statusLabel(donation.status)}</div>
            </div>
        `;
    }).join("");
};

const renderMap = (availableDonations) => {
    if(availableDonations.length === 0){
        elements.map.innerHTML = `
            <div class="map-placeholder">
                <div>
                    <i class="fas fa-map-marker-alt"></i>
                    <h3>Food Donations Map</h3>
                    <p>Available donations will appear here.</p>
                </div>
            </div>
        `;
        return;
    }

    elements.map.innerHTML = `
        <div class="map-placeholder">
            <div>
                <i class="fas fa-map-marker-alt"></i>
                <h3>${availableDonations.length} Food Donations Nearby</h3>
                ${availableDonations.map((donation) => `
                    <div class="map-card">
                        <strong>${escapeHtml(donation.foodType)}</strong> - ${escapeHtml(donation.quantity)} at ${escapeHtml(donation.address).split(",")[0]}
                    </div>
                `).join("")}
            </div>
        </div>
    `;
};

const loadNotifications = async () => {
    if(!currentUser || !authToken) return;

    try{
        const data = await request(api.notifications);
        notifications = data.notifications || [];
        renderNotifications();
    }catch(error){
        notifications = [];
        renderNotifications();
    }
};

const renderNotifications = () => {
    const unreadCount = notifications.filter((item) => !item.read).length;
    elements.notificationCount.textContent = unreadCount;
    elements.notificationCount.classList.toggle("hidden", unreadCount === 0);

    if(notifications.length === 0){
        elements.notificationList.innerHTML = `<p class="empty-state">No notifications yet.</p>`;
        return;
    }

    elements.notificationList.innerHTML = notifications.map((item) => `
        <div class="notification-item ${item.read ? "" : "unread"}">
            <p><strong>${escapeHtml(item.title)}</strong></p>
            <p>${escapeHtml(item.message)}</p>
            <small>${formatDate(item.createdAt)}</small>
        </div>
    `).join("");
};

const bindDonationButtons = () => {
    document.querySelectorAll(".request-donation").forEach((button) => {
        button.addEventListener("click", async () => {
            try{
                const data = await request(`${api.donations}/${button.dataset.id}/request`, {
                    method:"PATCH",
                    body:JSON.stringify({})
                });
                showNotification(data.message);
                await loadDashboard();
            }catch(error){
                showNotification(error.message, "error");
            }
        });
    });

    document.querySelectorAll(".complete-donation").forEach((button) => {
        button.addEventListener("click", async () => {
            try{
                const data = await request(`${api.donations}/${button.dataset.id}/complete`, {method:"PATCH"});
                showNotification(data.message);
                await loadDashboard();
            }catch(error){
                showNotification(error.message, "error");
            }
        });
    });

    document.querySelectorAll(".cancel-donation").forEach((button) => {
        button.addEventListener("click", async () => {
            try{
                const data = await request(`${api.donations}/${button.dataset.id}/cancel`, {method:"PATCH"});
                showNotification(data.message, "info");
                await loadDashboard();
            }catch(error){
                showNotification(error.message, "error");
            }
        });
    });
};

elements.loginBtn.addEventListener("click", () => showModal(elements.loginModal));
elements.signupBtn.addEventListener("click", () => showModal(elements.signupModal));
elements.heroSignupBtn.addEventListener("click", () => showModal(elements.signupModal));

document.querySelectorAll(".close-modal").forEach((button) => {
    button.addEventListener("click", () => {
        hideModal(elements.loginModal);
        hideModal(elements.signupModal);
    });
});

window.addEventListener("click", (event) => {
    if(event.target === elements.loginModal) hideModal(elements.loginModal);
    if(event.target === elements.signupModal) hideModal(elements.signupModal);
});

$("showSignup").addEventListener("click", (event) => {
    event.preventDefault();
    hideModal(elements.loginModal);
    showModal(elements.signupModal);
});

$("showLogin").addEventListener("click", (event) => {
    event.preventDefault();
    hideModal(elements.signupModal);
    showModal(elements.loginModal);
});

elements.logoutBtn.addEventListener("click", async () => {
    clearCurrentUser();
    showNotification("Logged out successfully");
    await updateUI();
});

elements.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    try{
        const data = await request(api.login, {
            method:"POST",
            body:JSON.stringify({
                email:$("loginEmail").value,
                password:$("loginPassword").value
            })
        });
        setSession(data.user, data.token);
        elements.loginForm.reset();
        hideModal(elements.loginModal);
        showNotification(data.message);
        await updateUI();
        scrollToDashboard();
    }catch(error){
        showNotification(error.message, "error");
    }
});

elements.signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    try{
        const data = await request(api.register, {
            method:"POST",
            body:JSON.stringify({
                username:$("signupUsername").value,
                email:$("signupEmail").value,
                phone:$("signupPhone").value,
                password:$("signupPassword").value,
                role:$("signupRole").value
            })
        });
        setSession(data.user, data.token);
        elements.signupForm.reset();
        hideModal(elements.signupModal);
        showNotification(data.message);
        await updateUI();
        scrollToDashboard();
    }catch(error){
        showNotification(error.message, "error");
    }
});

elements.foodDonationForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const expiryDate = $("expiryDate").value;
    const today = new Date().toISOString().split("T")[0];

    if(expiryDate < today){
        showNotification("Expiry date must be in the future.", "error");
        return;
    }

    try{
        const data = await request(api.donations, {
            method:"POST",
            body:JSON.stringify({
                foodType:$("foodType").value,
                quantity:$("foodQuantity").value,
                address:$("foodAddress").value,
                expiryDate,
                image:$("foodImageUrl").value || placeholderImage
            })
        });
        elements.foodDonationForm.reset();
        showNotification(data.message);
        await loadDashboard();
    }catch(error){
        showNotification(error.message, "error");
    }
});

elements.searchFood.addEventListener("input", renderReceiverDonations);
elements.filterFood.addEventListener("change", renderReceiverDonations);

elements.notificationButton.addEventListener("click", () => {
    elements.notificationPanel.classList.toggle("show");
});

elements.markAllRead.addEventListener("click", async () => {
    try{
        await request(`${api.notifications}/read`, {method:"PATCH"});
        await loadNotifications();
    }catch(error){
        showNotification(error.message, "error");
    }
});

document.addEventListener("click", (event) => {
    if(!elements.notificationBell.contains(event.target)){
        elements.notificationPanel.classList.remove("show");
    }
});

document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach((item) => item.classList.remove("active"));
        document.querySelectorAll(".tab-content").forEach((item) => item.classList.add("hidden"));
        tab.classList.add("active");
        $(`${tab.dataset.tab}Tab`).classList.remove("hidden");
    });
});

const initApp = async () => {
    if(currentUser && authToken){
        try{
            const data = await request(api.me);
            currentUser = data.user;
            localStorage.setItem("joyFeastCurrentUser", JSON.stringify(currentUser));
        }catch(error){
            clearCurrentUser();
        }
    }

    await updateUI();
};

initApp();
