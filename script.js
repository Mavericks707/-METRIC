// ============ БЕЗОПАСНОСТЬ: Экранирование HTML ============
function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// ============ ПОЛУЧЕНИЕ ГАЛОЧКИ ============
function getVerificationBadge(company) {
    if (company.verified === true) {
        return `<span class="verified-badge gold">
                    <span class="verified-circle">
                        <span class="verified-check"></span>
                    </span>
                </span>`;
    }
    return '';
}

// ============ ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ============
let companies = [];
let nextId = 1;
let stories = [];
let partners = [
    { id: 1, name: 'KHALIM' },
    { id: 2, name: "O'NOOR" },
    { id: 3, name: 'TATAEV' },
    { id: 4, name: 'AS COLLECTION' }
];
let nextPartnerId = 5;
let currentFilter = 'all';
let searchQuery = '';
let isLoggedIn = false;
let adminClickCount = 0;
let adminClickTimer = null;
let mapInitialized = false;
let markersLayer = null;
let businessMap = null;
let reviewCompanyId = null;
let visitData = [];
let currentVacancyCompanyId = null;
let currentReviewCompanyId = null;
let selectedRating = 0;
let cabinetInterval = null;
let adminClockInterval = null;
let activeVacancyModalOverlay = null;
let storiesTimerInterval = null;
let growthChart = null;
let currentPeriod = 'month';

const ADMIN_CLICK_TIMEOUT = 2000;
const STORY_DURATION_HOURS = 5;
const MAX_STORIES = 2;
const MAX_VACANCIES = 2;
const REVIEWS_PER_DEVICE_KEY = 'metric_reviewed_companies';
const PARTNERS_STORAGE_KEY = 'metric_partners';

const cityCoords = { 
    grozny: [43.318, 45.698], 
    gudermes: [43.351, 46.103], 
    argun: [43.297, 45.874], 
    shali: [43.148, 45.902], 
    urus: [43.131, 45.538] 
};

// ============ VALIDATION FUNCTIONS ============
function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@([^\s@.,]+\.)+[^\s@.,]{2,}$/;
    return emailRegex.test(email);
}

function sanitizeString(str, maxLength = 200) {
    if (!str) return '';
    const clean = str.replace(/[<>]/g, '').trim();
    return clean.length > maxLength ? clean.substring(0, maxLength) : clean;
}

// ============ ПАРТНЁРЫ ============
function loadPartners() {
    const saved = localStorage.getItem(PARTNERS_STORAGE_KEY);
    if (saved) {
        try {
            const data = JSON.parse(saved);
            if (data.partners && data.partners.length > 0) {
                partners = data.partners;
                nextPartnerId = data.nextPartnerId || Math.max(...partners.map(p => p.id), 0) + 1;
            }
        } catch(e) {}
    }
    renderPartners();
}

function savePartners() {
    localStorage.setItem(PARTNERS_STORAGE_KEY, JSON.stringify({
        partners: partners,
        nextPartnerId: nextPartnerId
    }));
    renderPartners();
}

function renderPartners() {
    const grid = document.getElementById('partnersGrid');
    if (!grid) return;
    
    const containerWidth = grid.parentElement.offsetWidth;
    const partnerCount = partners.length;
    let gap = 20;
    let minWidth = 140;
    let cols = Math.min(partnerCount, Math.floor((containerWidth + gap) / (minWidth + gap)));
    cols = Math.max(1, Math.min(6, cols));
    let cardWidth = (containerWidth - (cols - 1) * gap) / cols;
    
    grid.style.gap = gap + 'px';
    
    grid.innerHTML = partners.map(p => `
        <div class="partner-card" onclick="showToast('${escapeHtml(p.name)} — официальный партнёр METRIC')" style="flex: 0 0 ${cardWidth}px;">
            <div class="partner-name">${escapeHtml(p.name)}</div>
            <div class="partner-overlay"></div>
        </div>
    `).join('');
    
    const adminBtn = document.getElementById('adminAddPartnerBtn');
    if (adminBtn) {
        adminBtn.style.display = isLoggedIn && localStorage.getItem('lastLoginKey') === 'METRIC-2025' ? 'block' : 'none';
    }
}

function addPartner() {
    const nameInput = document.getElementById('newPartnerName');
    const name = nameInput.value.trim();
    if (!name) {
        showToast('Введите название партнёра');
        return;
    }
    
    partners.push({
        id: nextPartnerId++,
        name: sanitizeString(name, 30)
    });
    
    savePartners();
    nameInput.value = '';
    renderPartners();
    renderAdminPartnersList();
    showToast(`✓ Партнёр "${escapeHtml(name)}" добавлен`);
}

function deletePartner(partnerId) {
    partners = partners.filter(p => p.id !== partnerId);
    savePartners();
    renderPartners();
    renderAdminPartnersList();
    showToast('Партнёр удалён');
}

function renderAdminPartnersList() {
    const container = document.getElementById('partnersListAdmin');
    if (!container) return;
    
    container.innerHTML = partners.map(p => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:10px; background:rgba(255,255,255,0.03); border-radius:8px;">
            <span style="font-family:Syncopate; font-size:11px;">${escapeHtml(p.name)}</span>
            <button class="delete-btn" onclick="deletePartner(${p.id})">УДАЛИТЬ</button>
        </div>
    `).join('');
}

// ============ ПРОВЕРКА ОТЗЫВОВ НА УСТРОЙСТВЕ ============
function canUserReviewCompany(companyId) {
    const reviewedCompanies = JSON.parse(localStorage.getItem(REVIEWS_PER_DEVICE_KEY) || '[]');
    return !reviewedCompanies.includes(companyId);
}

function markCompanyAsReviewed(companyId) {
    const reviewedCompanies = JSON.parse(localStorage.getItem(REVIEWS_PER_DEVICE_KEY) || '[]');
    if (!reviewedCompanies.includes(companyId)) {
        reviewedCompanies.push(companyId);
        localStorage.setItem(REVIEWS_PER_DEVICE_KEY, JSON.stringify(reviewedCompanies));
    }
}

// ============ LOCALSTORAGE ============
function saveToLocalStorage() {
    try {
        const dataToSave = { 
            companies: companies, 
            stories: stories, 
            nextId: nextId, 
            lastUpdated: Date.now() 
        };
        localStorage.setItem('metric_data', JSON.stringify(dataToSave));
    } catch(e) {
        console.error('Save error:', e);
        showToast('Ошибка сохранения данных');
    }
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem('metric_data');
    if (saved) {
        try {
            const data = JSON.parse(saved);
            if (data.companies && data.companies.length > 0) {
                companies = data.companies;
                nextId = data.nextId || Math.max(...companies.map(c => c.id), 0) + 1;
                stories = data.stories || [];
                return true;
            } else { 
                initDefaultData(); 
                return false;
            }
        } catch(e) { 
            initDefaultData(); 
            return false;
        }
    } else { 
        initDefaultData(); 
        return false;
    }
}

function initDefaultData() {
    companies = [
        {id:1, name:'IT-Парк Грозный', cat:'IT / ТЕХНОЛОГИИ', year:2018, addr:'Грозный, пр. Путина 2', emp:150, trust:0, reviews:[], status:'TOP', city:'grozny', likes:128, liked:false, growth:28, views:12450, revenue:1240, key:'METRIC-7F3K9L2M', vacancies:[], verified: true},
        {id:2, name:'Аргун-Нефть', cat:'НЕФТЕГАЗ', year:2009, addr:'Аргун, ул. Промышленная 1', emp:320, trust:0, reviews:[], status:'GROWING', city:'argun', likes:87, liked:false, growth:15, views:9870, revenue:3450, key:'METRIC-4A1B8C6D', vacancies:[], verified: false},
        {id:3, name:'Вайнах Агро', cat:'АГРОСЕКТОР', year:2015, addr:'Урус-Мартан, ул. Садовая 7', emp:85, trust:0, reviews:[], status:'GROWING', city:'urus', likes:54, liked:false, growth:32, views:5430, revenue:890, key:'METRIC-9E2R5T7Y', vacancies:[], verified: false},
        {id:4, name:'ГрозТех', cat:'ПРОМЫШЛЕННОСТЬ', year:2011, addr:'Грозный, ул. Мира 29', emp:200, trust:0, reviews:[], status:'STABLE', city:'grozny', likes:42, liked:false, growth:19, views:7650, revenue:2150, key:'METRIC-3Q4W1X8Z', vacancies:[], verified: false},
        {id:5, name:'Чечен-Энерго', cat:'ЭНЕРГЕТИКА', year:2003, addr:'Гудермес, ул. Ленина 15', emp:450, trust:0, reviews:[], status:'STABLE', city:'gudermes', likes:31, liked:false, growth:11, views:12340, revenue:5670, key:'METRIC-6U7I8O9P', vacancies:[], verified: false},
        {id:6, name:'СтройКавказ', cat:'СТРОИТЕЛЬСТВО', year:2016, addr:'Грозный, ул. Строительная 12', emp:180, trust:0, reviews:[], status:'GROWING', city:'grozny', likes:67, liked:false, growth:22, views:6540, revenue:3200, key:'METRIC-2H3J4K5L', vacancies:[], verified: false},
        {id:7, name:'Ахмат-Логистик', cat:'ЛОГИСТИКА', year:2019, addr:'Грозный, ул. Транспортная 5', emp:95, trust:0, reviews:[], status:'GROWING', city:'grozny', likes:23, liked:false, growth:41, views:4320, revenue:1780, key:'METRIC-8Z9X0C1V', vacancies:[], verified: false},
        {id:8, name:'Грозный Молл', cat:'ТОРГОВЛЯ', year:2017, addr:'Грозный, ул. Торговая 1', emp:210, trust:0, reviews:[], status:'STABLE', city:'grozny', likes:56, liked:false, growth:17, views:8900, revenue:1890, key:'METRIC-5B6N7M8Q', vacancies:[], verified: false},
        {id:9, name:'Цифровой Грозный', cat:'IT / ТЕХНОЛОГИИ', year:2020, addr:'Грозный, ул. Цифровая 10', emp:45, trust:0, reviews:[], status:'GROWING', city:'grozny', likes:34, liked:false, growth:67, views:3450, revenue:520, key:'METRIC-1A2B3C4D', vacancies:[], verified: false},
        {id:10, name:'ЧеченТуризм', cat:'ТУРИЗМ', year:2014, addr:'Грозный, ул. Туристическая 3', emp:65, trust:0, reviews:[], status:'TOP', city:'grozny', likes:78, liked:false, growth:45, views:15670, revenue:560, key:'METRIC-9H8G7F6D', vacancies:[], verified: true},
    ];
    nextId = 11;
    stories = [];
}

// ============ ГЕНЕРАЦИЯ ДАННЫХ ДЛЯ ГРАФИКА ============
function generateVisitData() {
    let data = [];
    const startDate = new Date(2025, 0, 1);
    for(let i=0; i<180; i++) {
        let date = new Date(startDate);
        date.setDate(startDate.getDate() + i);
        let value = 800 + Math.floor(Math.random() * 400) + i * 8;
        data.push({
            date: date.toISOString().split('T')[0],
            value: value
        });
    }
    return data;
}
visitData = generateVisitData();

function getFilteredDataByPeriod(period) {
    const now = new Date();
    let cutoffDate = new Date();
    
    switch(period) {
        case 'week':
            cutoffDate.setDate(now.getDate() - 7);
            break;
        case 'month':
            cutoffDate.setMonth(now.getMonth() - 1);
            break;
        case 'year':
            cutoffDate.setFullYear(now.getFullYear() - 1);
            break;
        case '2years':
            cutoffDate.setFullYear(now.getFullYear() - 2);
            break;
        case 'all':
        default:
            return visitData;
    }
    
    return visitData.filter(d => new Date(d.date) >= cutoffDate);
}

function initGrowthChart() {
    const canvas = document.getElementById('visitChartCanvas');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const filteredData = getFilteredDataByPeriod(currentPeriod);
    const labels = filteredData.map(d => {
        const date = new Date(d.date);
        return `${date.getDate()}/${date.getMonth()+1}`;
    });
    const values = filteredData.map(d => d.value);
    
    if (growthChart) {
        growthChart.destroy();
    }
    
    growthChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Посещения',
                data: values,
                borderColor: '#C9A03D',
                backgroundColor: 'rgba(201, 160, 61, 0.1)',
                borderWidth: 2,
                fill: true,
                tension: 0.4,
                pointRadius: 0,
                pointHoverRadius: 5,
                pointBackgroundColor: '#C9A03D',
                pointBorderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: 'rgba(0,0,0,0.8)',
                    titleColor: '#C9A03D',
                    bodyColor: '#fff',
                    borderColor: '#C9A03D',
                    borderWidth: 1
                }
            },
            scales: {
                x: {
                    grid: {
                        color: 'rgba(255,255,255,0.05)'
                    },
                    ticks: {
                        color: 'rgba(255,255,255,0.4)',
                        maxRotation: 45,
                        autoSkip: true,
                        maxTicksLimit: 8
                    }
                },
                y: {
                    grid: {
                        color: 'rgba(255,255,255,0.05)'
                    },
                    ticks: {
                        color: 'rgba(255,255,255,0.4)',
                        callback: function(value) {
                            return value.toLocaleString();
                        }
                    }
                }
            }
        }
    });
    
    const lastUpdate = document.getElementById('analyticsLastUpdate');
    if (lastUpdate) {
        const now = new Date();
        lastUpdate.textContent = `${now.toLocaleDateString('ru-RU')} ${now.toLocaleTimeString('ru-RU')}`;
    }
}

// ============ ОЧИСТКА ПРОСРОЧЕННЫХ ИСТОРИЙ ============
function cleanExpiredStories() {
    const now = Date.now();
    const beforeCount = stories.length;
    stories = stories.filter(s => s.expiresAt > now);
    if (beforeCount !== stories.length) {
        saveToLocalStorage();
        renderStories();
    }
}

function getTimeUntilNextSlot() {
    const now = Date.now();
    const activeStories = stories.filter(s => s.expiresAt > now);
    if (activeStories.length < MAX_STORIES) return null;
    
    const oldestStory = activeStories.reduce((oldest, s) => 
        s.expiresAt < oldest.expiresAt ? s : oldest, activeStories[0]);
    return oldestStory.expiresAt - now;
}

// ============ УПРАВЛЕНИЕ ГАЛОЧКАМИ ============
function toggleVerified(companyId) {
    let company = companies.find(c => c.id === companyId);
    if (company) {
        company.verified = !company.verified;
        saveToLocalStorage();
        renderAll();
        renderAdminTable();
        showToast(company.verified ? `⭐ ${company.name} получил золотую галочку!` : `⚪ У ${company.name} убрана золотая галочка`);
    }
}

// ============ RENDER FUNCTIONS ============
function renderHero() {
    document.getElementById('statCompanies').innerText = companies.length;
    document.getElementById('statIndex').innerText = avgTrust().toFixed(1);
    document.getElementById('statReviews').innerText = totalReviews();
    document.getElementById('statLikes').innerText = totalLikes();
    
    let homeRank = document.getElementById('homeRank');
    homeRank.innerHTML = getSortedByTrust().slice(0,5).map((c,i) => `
        <div class="rank-item" onclick="openCompanyDetail(${c.id})">
            <div class="rank-left"><div class="rank-num">0${i+1}</div><div><div class="rank-name">${escapeHtml(c.name)}</div><div class="rank-cat">${escapeHtml(c.cat)}</div></div></div>
            <div class="rank-score ${c.trust >= 90 ? 'gold' : ''}">${c.trust.toFixed(1)}</div>
        </div>
    `).join('');
}

function openCompanyDetail(id) {
    let c = companies.find(x=>x.id===id);
    if(c) { 
        c.views = (c.views || 1000) + 1; 
        saveToLocalStorage(); 
        showToast(`🏢 ${escapeHtml(c.name)}\n📊 Индекс: ${c.trust.toFixed(1)}\n📈 Рост: +${c.growth}%\n📍 ${escapeHtml(c.addr)}\n❤️ Лайков: ${c.likes}\n📝 Отзывов: ${c.reviews.length}\n💰 Выручка: ${c.revenue} млн ₽`); 
        renderTop20(); 
    }
}

function toggleLike(id, btn) {
    let c = companies.find(x=>x.id===id);
    if(c) { 
        c.liked = !c.liked; 
        c.likes += c.liked ? 1 : -1; 
        btn.innerHTML = `${c.liked ? '♥' : '♡'} ${c.likes}`; 
        btn.classList.toggle('liked', c.liked); 
        showToast(c.liked ? `♥ ${escapeHtml(c.name)}` : 'Лайк убран'); 
        renderAnalytics(); 
        renderTop20(); 
        renderLeaders(); 
        saveToLocalStorage(); 
    }
}

// ============ MAP FUNCTIONS ============
let mapInitPromise = null;

function initMap() {
    if (mapInitPromise) return mapInitPromise;
    
    mapInitPromise = new Promise((resolve) => {
        const checkLeaflet = () => {
            if (window.L && document.getElementById('businessMap')) {
                if (mapInitialized) {
                    resolve();
                    return;
                }
                
                businessMap = L.map('businessMap').setView([43.25, 45.8], 9.5);
                L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
                    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CARTO',
                    subdomains: 'abcd',
                    minZoom: 0,
                    maxZoom: 20
                }).addTo(businessMap);
                
                markersLayer = L.markerClusterGroup({
                    iconCreateFunction: function(cluster) {
                        var childCount = cluster.getChildCount();
                        return L.divIcon({
                            html: '<div style="background:rgba(201,160,61,0.2);border:1.5px solid #C9A03D;border-radius:50%;width:40px;height:40px;display:flex;align-items:center;justify-content:center;"><span style="color:#C9A03D;font-family:Syncopate;font-size:12px;">' + childCount + '</span></div>',
                            className: 'custom-cluster',
                            iconSize: L.point(40, 40)
                        });
                    }
                });
                
                refreshMapMarkers();
                businessMap.addLayer(markersLayer);
                mapInitialized = true;
                resolve();
            } else {
                setTimeout(checkLeaflet, 100);
            }
        };
        checkLeaflet();
    });
    
    return mapInitPromise;
}

function refreshMapMarkers() {
    if (!markersLayer) return;
    
    markersLayer.clearLayers();
    companies.forEach(company => {
        let coords = cityCoords[company.city];
        if (coords) {
            let customIcon = L.divIcon({
                html: '<div style="background:#C9A03D;width:10px;height:10px;border-radius:50%;border:2px solid rgba(255,255,255,0.3);box-shadow:0 0 8px rgba(201,160,61,0.6);"></div>',
                className: 'custom-marker',
                iconSize: L.point(14, 14),
                popupAnchor: [0, -7]
            });
            let marker = L.marker(coords, { icon: customIcon });
            marker.bindPopup(`
                <b style="font-family:Syncopate;color:#C9A03D">${escapeHtml(company.name)}</b><br>
                <span style="font-size:10px">${escapeHtml(company.cat)}</span><br>
                <span style="font-size:11px">⭐ Индекс: ${company.trust.toFixed(1)}</span><br>
                <span style="font-size:11px">❤️ Лайков: ${company.likes}</span><br>
                <span style="font-size:11px">📝 Отзывов: ${company.reviews.length}</span><br>
                <button onclick="openCompanyDetail(${company.id})" style="background:#C9A03D;color:#000;border:none;padding:4px 10px;margin-top:5px;font-size:9px;cursor:pointer;">ПОДРОБНЕЕ</button>
            `);
            markersLayer.addLayer(marker);
        }
    });
}

function refreshMap() {
    if (businessMap && markersLayer) {
        refreshMapMarkers();
    }
}

// ============ UI HELPER FUNCTIONS ============
function showToast(msg) {
    const safeMsg = escapeHtml(msg);
    let toast = document.getElementById('toast');
    toast.textContent = safeMsg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2500);
}

function scrollToSection(id) {
    const element = document.getElementById(id);
    if (element) {
        element.scrollIntoView({behavior:'smooth', block:'start'});
    }
    const navLinks = document.getElementById('navLinks');
    if (navLinks && navLinks.classList.contains('open')) {
        navLinks.classList.remove('open');
    }
}

function getSortedByTrust() { 
    return [...companies].sort((a,b) => b.trust - a.trust); 
}

function getFilteredCompanies() {
    let filtered = getSortedByTrust();
    if(currentFilter !== 'all') filtered = filtered.filter(c => c.cat === currentFilter);
    if(searchQuery) filtered = filtered.filter(c => c.name.toLowerCase().includes(searchQuery.toLowerCase()));
    return filtered;
}

function totalLikes() { 
    return companies.reduce((s,c) => s + (c.likes || 0), 0); 
}

function totalReviews() { 
    return companies.reduce((s,c) => s + (c.reviews || []).length, 0); 
}

function avgTrust() { 
    return companies.length ? companies.reduce((s,c) => s + c.trust, 0) / companies.length : 0; 
}

function getStarRating(trust) {
    let stars = Math.round(trust / 20);
    let html = '';
    for(let i=0; i<5; i++) html += `<span class="leader-star ${i < stars ? '' : 'empty'}">★</span>`;
    return html;
}

function getLeaderCompanies() { 
    return [...companies]
        .filter(c => c.trust >= 90)
        .sort((a,b) => b.trust - a.trust)
        .slice(0,9); 
}

function getTop20Companies() {
    return [...companies]
        .filter(c => c.trust >= 80)
        .sort((a,b) => b.growth - a.growth)
        .slice(0,20);
}

function generateUniqueKey() { 
    return 'METRIC-' + Math.random().toString(36).substring(2,10).toUpperCase(); 
}

// ============ RENDER REGISTRY ============
function renderRegistry() {
    let filtered = getFilteredCompanies();
    document.getElementById('registryCount').innerText = filtered.length + ' компаний';
    document.getElementById('searchCount').innerText = filtered.length + ' компаний';
    let leadersIds = getLeaderCompanies().map(l => l.id);
    let grid = document.getElementById('registryGrid');
    
    grid.innerHTML = filtered.map((c,i) => {
        let intPart = Math.floor(c.trust), decPart = c.trust.toFixed(1).split('.')[1];
        let isPremium = leadersIds.includes(c.id);
        let hasVacancy = c.vacancies && c.vacancies.length > 0;
        let starHtml = '';
        let stars = c.reviews.length ? Math.round((c.reviews.reduce((sum,r)=>sum+r.stars,0)/c.reviews.length)*2) : 0;
        for(let s=0; s<5; s++) starHtml += `<span class="card-star ${s < stars ? 'filled' : 'empty'}">★</span>`;
        let verifiedBadge = getVerificationBadge(c);
        let canReview = canUserReviewCompany(c.id);
        let reviewButtonText = canReview ? "✎ ОСТАВИТЬ ОТЗЫВ" : "✓ ОТЗЫВ УЖЕ ЕСТЬ";
        
        return `
            <div class="company-card"><div class="card-accent"></div>
            <div class="card-header">
                <div><span class="card-idx">☆ ${String(i+1).padStart(3,'0')}</span>${isPremium ? '<span class="card-premium">PREMIUM</span>' : ''}${hasVacancy ? `<span class="card-vacancy-badge" onclick="event.stopPropagation();showVacancy(${c.id})">✨ ВАКАНСИЯ!</span>` : ''}</div>
                <button class="card-like ${c.liked ? 'liked' : ''}" onclick="toggleLike(${c.id}, this)">${c.liked ? '♥' : '♡'} ${c.likes}</button>
            </div>
            <div class="card-name-wrapper">
                <div class="card-name">${escapeHtml(c.name)}</div>
                ${verifiedBadge}
            </div>
            <div class="card-cat">${escapeHtml(c.cat)}</div>
            <div class="card-stars">${starHtml}<span class="card-reviews-count">${c.reviews.length} отзывов</span></div>
            <div class="card-trust"><div class="card-trust-label">ИНДЕКС<br>ДОВЕРИЯ</div><div class="card-trust-int">${intPart}</div><div class="card-trust-dec">.${decPart}</div></div>
            <div class="card-badges">
                <span class="badge green">${escapeHtml(c.status)}</span>
                ${c.verified ? '<span class="badge gold">VERIFIED</span>' : ''}
                ${c.trust >= 90 ? '<span class="badge blue">TOP RATED</span>' : ''}
            </div>
            <div class="card-location"><div class="card-location-dot"></div>${escapeHtml(c.addr)}</div>
            <div class="card-grid"><div class="card-cell"><div class="card-cell-label">СОТРУДНИКИ</div><div class="card-cell-value">~${c.emp}</div></div><div class="card-cell"><div class="card-cell-label">ОСНОВАНА</div><div class="card-cell-value">${c.year}</div></div><div class="card-cell"><div class="card-cell-label">ОТЗЫВОВ</div><div class="card-cell-value">${c.reviews.length}</div></div><div class="card-cell"><div class="card-cell-label">SCORE</div><div class="card-cell-value">${Math.round(c.trust)}</div></div></div>
            <div class="card-bar"><div class="card-bar-track"><div class="card-bar-fill" style="width:${c.trust}%"></div></div><div class="card-bar-labels"><span>РЕЙТИНГ</span><span>${c.trust.toFixed(1)}/100</span></div></div>
            <div class="card-actions"><button class="card-action" onclick="openReviewsOnly(${c.id})">ОТЗЫВЫ (${c.reviews.length})</button><button class="card-action" onclick="${canReview ? `openAddReview(${c.id})` : `showToast('❌ Вы уже оставляли отзыв на этом устройстве! Каждое устройство может оставить только 1 отзыв.')`}" style="${!canReview ? 'opacity:0.5;cursor:not-allowed;' : ''}">${reviewButtonText}</button></div>
            <div class="card-footer"><span class="card-year">${c.year} Г. ОСНОВАНИЯ</span><span class="card-more" onclick="openCompanyDetail(${c.id})">ПОДРОБНЕЕ →</span></div></div>
        `;
    }).join('');
}

// ============ REVIEW FUNCTIONS ============
function openAddReview(companyId) {
    if (!canUserReviewCompany(companyId)) {
        showToast('❌ Вы уже оставляли отзыв на этом устройстве! Каждое устройство может оставить только 1 отзыв.');
        return;
    }
    
    currentReviewCompanyId = companyId;
    let company = companies.find(c => c.id === companyId);
    if (company) {
        document.getElementById('addReviewCompanyName').textContent = company.name;
        document.getElementById('reviewAuthor').value = '';
        document.getElementById('reviewText').value = '';
        selectedRating = 0;
        document.querySelectorAll('#addReviewOverlay .review-star').forEach(star => {
            star.classList.remove('active');
            star.textContent = '☆';
        });
        document.getElementById('addReviewOverlay').classList.add('open');
    }
}

function closeAddReview() {
    document.getElementById('addReviewOverlay').classList.remove('open');
}

function initReviewStars() {
    document.querySelectorAll('#addReviewOverlay .review-star').forEach(star => {
        star.addEventListener('click', function() {
            let rating = parseInt(this.dataset.star);
            selectedRating = rating;
            document.querySelectorAll('#addReviewOverlay .review-star').forEach((s, idx) => {
                if (idx < rating) {
                    s.classList.add('active');
                    s.textContent = '★';
                } else {
                    s.classList.remove('active');
                    s.textContent = '☆';
                }
            });
        });
    });
}

function submitReview() {
    let author = document.getElementById('reviewAuthor').value.trim();
    let text = document.getElementById('reviewText').value.trim();
    let errorDiv = document.getElementById('reviewError');
    
    errorDiv.style.display = 'none';
    errorDiv.innerHTML = '';
    
    if (!author) { 
        errorDiv.innerHTML = '❌ Введите ваше имя';
        errorDiv.style.display = 'block';
        return; 
    }
    if (!text) { 
        errorDiv.innerHTML = '❌ Введите текст отзыва';
        errorDiv.style.display = 'block';
        return; 
    }
    if (selectedRating === 0) { 
        errorDiv.innerHTML = '❌ Выберите оценку (нажмите на звезду)';
        errorDiv.style.display = 'block';
        return; 
    }
    
    let company = companies.find(c => c.id === currentReviewCompanyId);
    if (company) {
        let newReview = {
            author: sanitizeString(author, 50),
            stars: selectedRating,
            text: sanitizeString(text, 500),
            date: new Date().toLocaleDateString('ru-RU')
        };
        company.reviews.push(newReview);
        
        let oldTrust = company.trust;
        let newTrust = Math.min(100, oldTrust + 0.2);
        company.trust = newTrust;
        
        markCompanyAsReviewed(currentReviewCompanyId);
        
        saveToLocalStorage();
        showToast(`✓ Спасибо за отзыв! Индекс доверия ${escapeHtml(company.name)} +0.2 (${oldTrust.toFixed(1)} → ${newTrust.toFixed(1)})`);
        closeAddReview();
        
        renderRegistry();
        renderHero();
        renderAnalytics();
        renderLeaders();
        renderTop20();
    }
}

// ============ RENDER LEADERS ============
function renderLeaders() {
    const leaders = getLeaderCompanies();
    const grid = document.getElementById('leadersGrid');
    const leadersCount = document.getElementById('leadersCount');
    if(leadersCount) leadersCount.innerText = leaders.length + ' компаний';
    if(!grid) return;
    
    if(leaders.length === 0) {
        grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:60px;color:rgba(255,255,255,0.3)">// НЕТ КОМПАНИЙ С ИНДЕКСОМ 90+</div>';
        return;
    }
    
    grid.innerHTML = leaders.map((c,i) => {
        let verifiedBadge = getVerificationBadge(c);
        return `
            <div class="leader-card">
                <div class="leader-bg">${Math.floor(c.trust)}</div>
                <div class="leader-overlay"></div>
                <div class="leader-rank">#0${i+1}</div>
                <div class="leader-premium">⭐ PREMIUM</div>
                <div class="leader-content">
                    <div class="leader-stars">${getStarRating(c.trust)}</div>
                    <div class="leader-score">${c.trust.toFixed(1)}</div>
                    <div class="leader-name-wrapper">
                        <div class="leader-name">${escapeHtml(c.name.toUpperCase())}</div>
                        ${verifiedBadge}
                    </div>
                    <div class="leader-cat">${escapeHtml(c.cat)} · ${escapeHtml(c.addr.split(',')[0])}</div>
                    <div class="leader-actions">
                        <button class="leader-btn" onclick="event.stopPropagation();openReviewsOnly(${c.id})">ОТЗЫВЫ</button>
                        <button class="leader-btn" onclick="event.stopPropagation();showCompanyMetrics(${c.id})">ПОКАЗАТЕЛИ</button>
                        <button class="leader-btn" onclick="event.stopPropagation();showCompanyTrust(${c.id})">ИНДЕКС</button>
                    </div>
                </div>
                <div class="leader-line"></div>
            </div>
        `;
    }).join('');
}

function showCompanyMetrics(companyId) {
    let company = companies.find(c => c.id === companyId);
    if (company) {
        showToast(`📊 ${escapeHtml(company.name)}\n📈 Рост: +${company.growth}%\n❤️ Лайков: ${company.likes}\n💰 Выручка: ${company.revenue} млн ₽\n👥 Сотрудники: ${company.emp}`);
    }
}

function showCompanyTrust(companyId) {
    let company = companies.find(c => c.id === companyId);
    if (company) {
        showToast(`⭐ Индекс доверия ${escapeHtml(company.name)}: ${company.trust.toFixed(1)}/100\n📝 Основан на ${company.reviews.length} отзывах`);
    }
}

// ============ RENDER TOP20 ============
function renderTop20() {
    const top20 = getTop20Companies();
    const tableBody = document.getElementById('top20TableBody');
    
    const totalGrowth = top20.reduce((sum, c) => sum + c.growth, 0);
    const avgGrowth = top20.length ? totalGrowth / top20.length : 0;
    
    document.getElementById('totalGrowthPercent').innerHTML = `+${Math.round(totalGrowth)}%`;
    document.getElementById('avgGrowthPercent').innerHTML = `+${avgGrowth.toFixed(1)}%`;
    
    if (!tableBody) return;
    
    if (top20.length === 0) {
        tableBody.innerHTML = '<tr class="empty-row"><td colspan="6">НЕТ КОМПАНИЙ В ТОП-20 (ИНДЕКС ≥ 80)</td></tr>';
        return;
    }
    
    tableBody.innerHTML = top20.map((c, i) => {
        let verifiedBadge = getVerificationBadge(c);
        let trendIcon = c.growth > 0 ? '📈' : (c.growth < 0 ? '📉' : '➡️');
        let trendClass = c.growth > 0 ? 'top20-growth-positive' : (c.growth < 0 ? 'top20-growth-negative' : '');
        
        return `
            <tr onclick="openCompanyDetail(${c.id})" style="cursor:pointer">
                <td>${String(i+1).padStart(2, '0')}</td>
                <td>
                    <div class="top20-company-cell">
                        ${escapeHtml(c.name)}
                        ${verifiedBadge}
                    </div>
                </td>
                <td>${escapeHtml(c.cat)}</td>
                <td class="${trendClass}">+${c.growth}%</td>
                <td>${c.revenue} млн ₽</td>
                <td>
                    <div class="top20-trend" onclick="event.stopPropagation();showCompanyGrowthChart(${c.id})">
                        ${trendIcon}
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function showCompanyGrowthChart(companyId) {
    let company = companies.find(c => c.id === companyId);
    if (company) {
        showToast(`📈 ${escapeHtml(company.name)}: рост ${company.growth}% за год\n💰 Выручка: ${company.revenue} млн ₽\n⭐ Индекс: ${company.trust.toFixed(1)}`);
    }
}

// ============ RENDER ANALYTICS ============
function renderAnalytics() {
    let kpi = document.getElementById('analyticsKPI');
    kpi.innerHTML = `
        <div class="kpi-card"><div class="kpi-label">КОМПАНИЙ В РЕЕСТРЕ</div><div class="kpi-value gold">${companies.length}</div><div class="kpi-delta">↑ обновление онлайн</div></div>
        <div class="kpi-card"><div class="kpi-label">СРЕДНИЙ ИНДЕКС</div><div class="kpi-value gold">${avgTrust().toFixed(1)}</div><div class="kpi-delta">↑ растёт с отзывами</div></div>
        <div class="kpi-card"><div class="kpi-label">ВСЕГО ОТЗЫВОВ</div><div class="kpi-value">${totalReviews()}</div><div class="kpi-delta">↑ +0.2 к доверию</div></div>
        <div class="kpi-card"><div class="kpi-label">ВСЕГО ЛАЙКОВ</div><div class="kpi-value">${totalLikes()}</div><div class="kpi-delta">↑ пользователи активны</div></div>
    `;
    
    let topTrust = document.getElementById('topTrustList');
    topTrust.innerHTML = getSortedByTrust().slice(0,5).map((c,i) => {
        let verifiedBadge = getVerificationBadge(c);
        return `<div class="top-item">
                    <div class="top-name">${i+1}. ${escapeHtml(c.name)} ${verifiedBadge ? `<span style="margin-left:4px">${verifiedBadge}</span>` : ''}</div>
                    <div class="top-value">${c.trust.toFixed(1)}</div>
                </div>`;
    }).join('');
    
    let topLikes = document.getElementById('topLikesList');
    topLikes.innerHTML = [...companies].sort((a,b)=>b.likes-a.likes).slice(0,5).map((c,i) => {
        let verifiedBadge = getVerificationBadge(c);
        return `<div class="top-item">
                    <div class="top-name">${i+1}. ${escapeHtml(c.name)} ${verifiedBadge ? `<span style="margin-left:4px">${verifiedBadge}</span>` : ''}</div>
                    <div class="top-value">♥ ${c.likes}</div>
                </div>`;
    }).join('');
    
    let reviewsGrowth = document.getElementById('reviewsGrowthList');
    reviewsGrowth.innerHTML = getSortedByTrust().slice(0,5).map((c,i) => {
        let verifiedBadge = getVerificationBadge(c);
        return `<div class="top-item">
                    <div class="top-name">${i+1}. ${escapeHtml(c.name)} ${verifiedBadge ? `<span style="margin-left:4px">${verifiedBadge}</span>` : ''}</div>
                    <div class="top-value">📝 ${c.reviews.length}</div>
                </div>`;
    }).join('');
}

// ============ REVIEWS MODAL ============
function openReviewsOnly(id) {
    reviewCompanyId = id;
    let c = companies.find(x=>x.id===id);
    if (!c) return;
    
    const companyNameEl = document.querySelector('#reviewOverlay .review-company-name');
    if (companyNameEl) companyNameEl.textContent = c.name.toUpperCase();
    
    let list = document.getElementById('reviewList');
    if (!list) return;
    
    list.innerHTML = c.reviews.length ? c.reviews.map(r => `
        <div class="review-item">
            <div class="review-header"><span class="review-author">${escapeHtml(r.author)}</span><span class="review-date">${escapeHtml(r.date)}</span></div>
            <div>${'★'.repeat(r.stars)}${'☆'.repeat(5-r.stars)}</div>
            <div class="review-text">${escapeHtml(r.text)}</div>
            <div class="review-delta">↑ +0.2 К ИНДЕКСУ ДОВЕРИЯ</div>
        </div>
    `).join('') : '<div class="no-reviews">// ЕЩЁ НЕТ ОТЗЫВОВ</div>';
    
    document.getElementById('reviewOverlay').classList.add('open');
}

function closeReview() { 
    document.getElementById('reviewOverlay').classList.remove('open'); 
}

// ============ STORIES FUNCTIONS ============
function renderStories() {
    cleanExpiredStories();
    const now = Date.now();
    const activeStories = stories.filter(s => s.expiresAt > now);
    let grid = document.getElementById('storiesGrid');
    let count = document.getElementById('storiesCount');
    if(count) count.innerText = activeStories.length + ' / ' + MAX_STORIES + ' историй';
    
    if(activeStories.length === 0) {
        grid.innerHTML = '<div class="empty-stories">✨ Здесь появятся истории от предпринимателей Чеченской Республики.<br>Поделитесь своим опытом — войдите в личный кабинет и опубликуйте историю!</div>';
        return;
    }
    
    grid.innerHTML = activeStories.map(s => {
        let company = companies.find(c => c.id === s.companyId);
        let verifiedBadge = company ? getVerificationBadge(company) : '';
        let timeLeft = s.expiresAt - now;
        let hoursLeft = Math.floor(timeLeft / 3600000);
        let minutesLeft = Math.floor((timeLeft % 3600000) / 60000);
        
        return `
            <div class="story-card">
                <div class="story-header">
                    <div class="story-company-wrapper">
                        <div class="story-company">${escapeHtml(s.companyName)}</div>
                        ${verifiedBadge}
                    </div>
                    <div class="story-time">${new Date(s.createdAt).toLocaleDateString('ru-RU')}</div>
                </div>
                <div class="story-text">${escapeHtml(s.text)}</div>
                <div class="story-footer">
                    <div class="story-likes ${s.liked ? 'liked' : ''}" onclick="likeStory(${s.id}, this)">
                        <span>${s.liked ? '❤️' : '🤍'}</span>
                        <span>${s.likes}</span>
                    </div>
                </div>
                <div class="story-expiry">⏱ История исчезнет через ${hoursLeft} ч ${minutesLeft} мин</div>
            </div>
        `;
    }).join('');
}

function likeStory(storyId, element) {
    let story = stories.find(s => s.id === storyId);
    if(story) {
        if(story.liked) { story.likes--; story.liked = false; }
        else { story.likes++; story.liked = true; }
        renderStories();
        saveToLocalStorage();
        showToast(story.liked ? '❤️ Вы поддержали историю' : '🤍 Лайк убран');
    }
}

function addStoryFromCabinet(companyId, text) {
    let company = companies.find(c => c.id === companyId);
    const cleanText = sanitizeString(text, 500);
    if(!company || !cleanText) return false;
    
    const now = Date.now();
    const activeStories = stories.filter(s => s.expiresAt > now);
    
    if (activeStories.length >= MAX_STORIES) {
        const timeLeft = getTimeUntilNextSlot();
        if (timeLeft) {
            const hours = Math.floor(timeLeft / 3600000);
            const minutes = Math.floor((timeLeft % 3600000) / 60000);
            const seconds = Math.floor((timeLeft % 60000) / 1000);
            showToast(`⚠️ Все ${MAX_STORIES} слотов для историй заняты! Освободится через ${hours}:${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`);
        } else {
            showToast(`⚠️ Все ${MAX_STORIES} слотов для историй заняты! Попробуйте позже.`);
        }
        return false;
    }
    
    stories.push({
        id: Date.now(),
        companyId: companyId,
        companyName: company.name,
        text: cleanText,
        likes: 0,
        liked: false,
        createdAt: now,
        expiresAt: now + STORY_DURATION_HOURS * 60 * 60 * 1000
    });
    saveToLocalStorage();
    startStoriesTimer();
    return true;
}

function startStoriesTimer() {
    if (storiesTimerInterval) clearInterval(storiesTimerInterval);
    storiesTimerInterval = setInterval(() => {
        renderStories();
        const activeStories = stories.filter(s => s.expiresAt > Date.now());
        if (activeStories.length < MAX_STORIES) {
            const timeLeft = getTimeUntilNextSlot();
            if (!timeLeft) {
                renderStories();
            }
        }
    }, 1000);
}

// ============ FOOTER MESSAGE ============
function sendFooterMessage() {
    let name = document.getElementById('footerName').value.trim();
    let email = document.getElementById('footerEmail').value.trim();
    let subject = document.getElementById('footerSubject').value;
    let message = document.getElementById('footerMessage').value.trim();
    
    if(!name || !email || !subject || !message) { 
        showToast('Заполните все поля'); 
        return; 
    }
    
    if (!isValidEmail(email)) {
        showToast('Введите корректный email');
        return;
    }
    
    showToast(`✓ Сообщение отправлено! Ответим на ${escapeHtml(email)} в течение 24 часов`);
    document.getElementById('footerName').value = '';
    document.getElementById('footerEmail').value = '';
    document.getElementById('footerSubject').value = '';
    document.getElementById('footerMessage').value = '';
}

// ============ CLOCK ============
function updateClock() { 
    const clock = document.getElementById('footerClock');
    if (clock) clock.textContent = new Date().toLocaleTimeString('ru-RU'); 
}
setInterval(updateClock, 1000); 
updateClock();

// ЗАЩИТА ОТ ЛЕВЫХ НАДПИСЕЙ В ПОДВАЛЕ
setInterval(() => {
    const footerBottom = document.querySelector('.footer-bottom');
    const footerClock = document.getElementById('footerClock');
    const footerCopyright = document.querySelector('.footer-copyright');
    
    if (footerBottom) {
        const children = footerBottom.children;
        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (!child.classList?.contains('footer-copyright') && 
                !child.classList?.contains('footer-clock')) {
                child.remove();
                i--;
            }
        }
    }
    
    if (footerClock && footerClock.innerHTML.includes('♥')) {
        footerClock.innerHTML = new Date().toLocaleTimeString('ru-RU');
    }
    if (footerCopyright && footerCopyright.innerHTML.includes('♥')) {
        footerCopyright.innerHTML = '© 2025 METRIC · ЧЕЧЕНСКАЯ РЕСПУБЛИКА';
    }
}, 100);

// ============ VACANCY FUNCTIONS ============
window.showVacancy = function(companyId) {
    let company = companies.find(c => c.id === companyId);
    if(!company || !company.vacancies || company.vacancies.length === 0) {
        showToast('У этой компании пока нет открытых вакансий');
        return;
    }
    let vacancy = company.vacancies[0];
    let contactsHtml = '';
    if(vacancy.phone) contactsHtml += `<div class="vacancy-contact-item"><span class="vacancy-contact-icon">📞</span> <span>${escapeHtml(vacancy.phone)}</span></div>`;
    if(vacancy.telegram) contactsHtml += `<div class="vacancy-contact-item"><span class="vacancy-contact-icon">✈</span> <span>${escapeHtml(vacancy.telegram)}</span></div>`;
    if(vacancy.instagram) contactsHtml += `<div class="vacancy-contact-item"><span class="vacancy-contact-icon">◎</span> <span>${escapeHtml(vacancy.instagram)}</span></div>`;
    
    document.getElementById('vacancyModalTitle').innerHTML = escapeHtml(vacancy.title);
    document.getElementById('vacancyCompany').innerHTML = escapeHtml(company.name);
    document.getElementById('vacancyModalBody').innerHTML = `
        <div class="vacancy-section">
            <div class="vacancy-section-label">ОПИСАНИЕ</div>
            <div class="vacancy-section-text">${escapeHtml(vacancy.description)}</div>
        </div>
        <div class="vacancy-section">
            <div class="vacancy-section-label">ТРЕБОВАНИЯ</div>
            <div class="vacancy-section-text">${escapeHtml(vacancy.requirements)}</div>
        </div>
        ${vacancy.salary ? `<div class="vacancy-salary">${escapeHtml(vacancy.salary)}</div>` : ''}
        <div class="vacancy-contacts">
            <div class="vacancy-contacts-title">КОНТАКТЫ ДЛЯ СВЯЗИ</div>
            ${contactsHtml || '<div class="vacancy-contact-item">📧 info@company.com</div>'}
        </div>
    `;
    document.getElementById('vacancyModal').classList.add('open');
}

function closeVacancyModal() { 
    document.getElementById('vacancyModal').classList.remove('open'); 
}

function openAddVacancyModal(companyId) {
    let company = companies.find(c => c.id === companyId);
    if (company && company.vacancies && company.vacancies.length >= MAX_VACANCIES) {
        showToast(`⚠️ У вас уже есть ${MAX_VACANCIES} вакансии! Больше нельзя.`);
        return;
    }
    
    currentVacancyCompanyId = companyId;
    
    const modalHtml = `
        <div class="modal-overlay open" id="vacancyFormOverlay" style="display:flex">
            <div class="modal" style="max-width:500px">
                <div class="modal-header">
                    <div><div class="modal-title">ДОБАВИТЬ ВАКАНСИЮ</div><div style="font-size:8px;color:rgba(255,255,255,0.3);margin-top:3px">Максимум ${MAX_VACANCIES} вакансии</div></div>
                    <button class="modal-close" onclick="closeVacancyFormModal()">✕</button>
                </div>
                <div class="modal-body">
                    <input type="text" id="vacTitle" class="admin-input" placeholder="Название вакансии *">
                    <textarea id="vacDesc" class="admin-input" rows="3" placeholder="Описание вакансии *"></textarea>
                    <textarea id="vacReq" class="admin-input" rows="2" placeholder="Требования к кандидату *"></textarea>
                    <input type="text" id="vacSalary" class="admin-input" placeholder="Зарплата (опционально)">
                    <input type="text" id="vacCity" class="admin-input" placeholder="Город">
                    <div style="font-size:10px;color:#C9A03D;margin:12px 0 8px">КОНТАКТЫ ДЛЯ СВЯЗИ (минимум один):</div>
                    <input type="text" id="vacPhone" class="admin-input" placeholder="Телефон">
                    <input type="text" id="vacTg" class="admin-input" placeholder="Telegram">
                    <input type="text" id="vacIg" class="admin-input" placeholder="Instagram">
                    <button class="admin-submit" onclick="saveVacancy()" style="margin-top:16px;border-radius:8px">ОПУБЛИКОВАТЬ ВАКАНСИЮ</button>
                </div>
            </div>
        </div>
    `;
    
    if (activeVacancyModalOverlay) {
        activeVacancyModalOverlay.remove();
    }
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    activeVacancyModalOverlay = document.getElementById('vacancyFormOverlay');
}

function closeVacancyFormModal() {
    if(activeVacancyModalOverlay) { 
        activeVacancyModalOverlay.remove(); 
        activeVacancyModalOverlay = null; 
    }
}

function saveVacancy() {
    let title = document.getElementById('vacTitle')?.value.trim();
    let desc = document.getElementById('vacDesc')?.value.trim();
    let req = document.getElementById('vacReq')?.value.trim();
    let salary = document.getElementById('vacSalary')?.value.trim();
    let city = document.getElementById('vacCity')?.value.trim();
    let phone = document.getElementById('vacPhone')?.value.trim();
    let tg = document.getElementById('vacTg')?.value.trim();
    let ig = document.getElementById('vacIg')?.value.trim();
    
    if(!title || !desc || !req) { showToast('Заполните обязательные поля'); return; }
    if(!phone && !tg && !ig) { showToast('Укажите хотя бы один контакт'); return; }
    
    let company = companies.find(c => c.id === currentVacancyCompanyId);
    if(company) {
        if (company.vacancies && company.vacancies.length >= MAX_VACANCIES) {
            showToast(`⚠️ Нельзя добавить больше ${MAX_VACANCIES} вакансий!`);
            closeVacancyFormModal();
            return;
        }
        
        let newVacancy = { 
            id: Date.now().toString(), 
            title: sanitizeString(title, 100),
            description: sanitizeString(desc, 500), 
            requirements: sanitizeString(req, 500), 
            salary: sanitizeString(salary, 100), 
            city: sanitizeString(city, 50), 
            phone: sanitizeString(phone, 50), 
            telegram: sanitizeString(tg, 50), 
            instagram: sanitizeString(ig, 50) 
        };
        if(!company.vacancies) company.vacancies = [];
        company.vacancies.push(newVacancy);
        closeVacancyFormModal();
        saveToLocalStorage();
        showToast(`✓ Вакансия "${escapeHtml(title)}" добавлена!`);
        renderRegistry();
        if (currentVacancyCompanyId) openCompanyCabinet(currentVacancyCompanyId);
    }
}

function deleteVacancy(companyId, vacancyId) {
    let company = companies.find(c => c.id === companyId);
    if(company && company.vacancies) {
        company.vacancies = company.vacancies.filter(v => v.id !== vacancyId);
        saveToLocalStorage();
        showToast('Вакансия удалена');
        renderRegistry();
        openCompanyCabinet(companyId);
    }
}

// ============ ADMIN FUNCTIONS ============
function renderAdminKeysList() {
    let container = document.getElementById('companyKeysList');
    if(container && companies.length > 0) {
        container.innerHTML = companies.map(c => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:12px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);border-radius:8px;margin-bottom:8px">
                <div><div style="font-family:Syncopate;font-size:11px;color:#fff">${escapeHtml(c.name)}</div><div style="font-size:9px;color:rgba(255,255,255,0.4)">${escapeHtml(c.cat)}</div></div>
                <div style="font-family:monospace;font-size:12px;color:#C9A03D">${escapeHtml(c.key)}</div>
                <button class="key-copy" onclick="copySpecificKey('${escapeHtml(c.key)}')" style="padding:4px 12px;background:rgba(201,160,61,0.1);border:1px solid rgba(201,160,61,0.3);border-radius:6px;cursor:pointer">Копировать</button>
            </div>
        `).join('');
    } else if(container) {
        container.innerHTML = '<div style="padding:20px;text-align:center;color:rgba(255,255,255,0.3)">// НЕТ КОМПАНИЙ В РЕЕСТРЕ</div>';
    }
}

function renderAdminTable() {
    let tbody = document.getElementById('adminTableBody');
    if(tbody) {
        tbody.innerHTML = getSortedByTrust().map(c => `
            <tr>
                <td style="font-family:Syncopate;font-size:10px">${escapeHtml(c.name)}</td>
                <td style="font-size:9px">${escapeHtml(c.cat)}</td>
                <td style="color:#C9A03D">${c.trust.toFixed(1)}</td>
                <td><button class="gold-badge-btn ${c.verified ? 'remove' : ''}" onclick="toggleVerified(${c.id})">${c.verified ? '⭐ УБРАТЬ ГАЛОЧКУ' : '⭐ ДАТЬ ГАЛОЧКУ'}</button></td>
                <td><button class="delete-btn" onclick="deleteCompany(${c.id})">УДАЛИТЬ</button></td>
            </tr>
        `).join('');
    }
}

function addCompany() {
    let name = document.getElementById('compName').value.trim();
    if(!name) { showToast('Введите название'); return; }
    
    let trust = 0;
    let growth = parseInt(document.getElementById('compGrowth').value) || Math.floor(Math.random() * 50) + 10;
    let revenue = Math.floor(Math.random() * 5000) + 500;
    
    let newCompany = {
        id: nextId++, 
        name: sanitizeString(name, 100),
        cat: document.getElementById('compCat').value,
        year: parseInt(document.getElementById('compYear').value) || 2020,
        addr: sanitizeString(document.getElementById('compAddr').value.trim() || 'Грозный', 200),
        emp: parseInt(document.getElementById('compEmp').value) || 50,
        trust: trust, 
        reviews: [], 
        status: document.getElementById('compStatus').value,
        city: document.getElementById('compCity').value, 
        likes: 0, 
        liked: false,
        growth: growth, 
        views: Math.floor(Math.random() * 10000), 
        revenue: revenue,
        key: generateUniqueKey(), 
        vacancies: [],
        verified: false
    };
    
    companies.push(newCompany);
    closeAdmin();
    saveToLocalStorage();
    renderAll();
    renderAdminKeysList();
    refreshMap();
    showToast(`✓ ${escapeHtml(name)} добавлена в реестр. Индекс доверия: 0. Ключ: ${newCompany.key}`);
    document.getElementById('compName').value = '';
}

function deleteCompany(id) {
    if(confirm('Удалить компанию?')) {
        companies = companies.filter(c => c.id !== id);
        saveToLocalStorage();
        renderAll();
        renderAdminKeysList();
        refreshMap();
        showToast('Компания удалена');
    }
}

function openAdmin() { 
    document.getElementById('adminOverlay').classList.add('open'); 
    renderAdminTable(); 
    renderAdminKeysList();
    renderAdminPartnersList();
}

function closeAdmin() { 
    document.getElementById('adminOverlay').classList.remove('open'); 
}

// ============ COPY FUNCTIONS ============
function copyKey() { 
    navigator.clipboard.writeText('METRIC-2025')
        .then(() => showToast('Ключ скопирован'))
        .catch(() => showToast('Ошибка копирования'));
}

function copySpecificKey(key) { 
    navigator.clipboard.writeText(key)
        .then(() => showToast('Ключ скопирован'))
        .catch(() => showToast('Ошибка копирования'));
}

// ============ ADMIN TABS ============
document.querySelectorAll('[data-tab]').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('[data-tab]').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.admin-pane').forEach(p => p.classList.remove('active'));
        tab.classList.add('active'); 
        document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
        if(tab.dataset.tab === 'list') renderAdminTable();
        if(tab.dataset.tab === 'keys') renderAdminKeysList();
        if(tab.dataset.tab === 'partners') renderAdminPartnersList();
    });
});

// ============ LOGIN / LOGOUT (ИСПРАВЛЕНАЯ ВЕРСИЯ!) ============
document.getElementById('navLogo').addEventListener('click', () => { 
    adminClickCount++; 
    if(adminClickTimer) clearTimeout(adminClickTimer);
    
    if(adminClickCount >= 5) { 
        openAdmin(); 
        adminClickCount = 0; 
    } 
    
    adminClickTimer = setTimeout(() => { adminClickCount = 0; }, ADMIN_CLICK_TIMEOUT);
});

document.getElementById('loginBtn').addEventListener('click', () => document.getElementById('loginOverlay').classList.add('open'));

function closeLogin() { 
    document.getElementById('loginOverlay').classList.remove('open'); 
}

// ГЛАВНАЯ ФУНКЦИЯ ВХОДА - ИСПРАВЛЕНА!
function doLogin() {
    // Получаем ключ и ОЧИЩАЕМ от всех лишних символов
    let enteredKey = document.getElementById('loginKey').value;
    
    // Супер-очистка: убираем пробелы, переносы строк, табуляции, невидимые символы
    enteredKey = enteredKey.trim().replace(/[\n\r\t]/g, '').replace(/\u00A0/g, '');
    
    console.log("Проверяем ключ: '" + enteredKey + "'");
    console.log("Длина ключа: " + enteredKey.length);
    
    // Ищем компанию с таким ключом
    let foundCompany = companies.find(c => c.key === enteredKey);
    
    // Если нашли компанию
    if(foundCompany) {
        isLoggedIn = true;
        localStorage.setItem('lastLoginKey', enteredKey);
        document.getElementById('loginBtn').style.display = 'none';
        document.getElementById('dashBtn').style.display = 'block';
        closeLogin();
        showToast(`Добро пожаловать, ${escapeHtml(foundCompany.name)}!`);
        openCompanyCabinet(foundCompany.id);
        return;
    }
    
    // Если это мастер-ключ админа
    if(enteredKey === 'METRIC-2025') {
        isLoggedIn = true;
        localStorage.setItem('lastLoginKey', enteredKey);
        document.getElementById('loginBtn').style.display = 'none';
        document.getElementById('dashBtn').style.display = 'block';
        closeLogin();
        showToast('Добро пожаловать в админ-панель');
        openAdminDashboard();
        return;
    }
    
    // Если ничего не подошло - показываем ошибку
    document.getElementById('loginError').style.display = 'block';
    console.log("Ключ не найден. Доступные ключи:", companies.map(c => c.key));
    setTimeout(() => document.getElementById('loginError').style.display = 'none', 3000);
}

function logout() {
    isLoggedIn = false;
    localStorage.removeItem('lastLoginKey');
    document.getElementById('loginBtn').style.display = 'block';
    document.getElementById('dashBtn').style.display = 'none';
    closeDash();
    showToast('Вы вышли');
}

// ============ COMPANY CABINET ============
function openCompanyCabinet(companyId) {
    let c = companies.find(x=>x.id===companyId);
    if(!c) return;
    
    if(cabinetInterval) clearInterval(cabinetInterval);
    
    let avgRating = c.reviews.length ? (c.reviews.reduce((a,b)=>a+b.stars,0)/c.reviews.length).toFixed(1) : 0;
    let starsHtml = '';
    for(let i=1;i<=5;i++) starsHtml += `<span class="star-rating" style="color:${i <= Math.round(avgRating) ? '#C9A03D' : 'rgba(255,255,255,0.2)'}">★</span>`;
    
    let growthData = [12,15,18,22,28,35,42,48,55,62,68,75];
    let revenueData = [120,145,178,210,256,310,378,445,520,610,720,c.revenue];
    let maxGrowth = Math.max(...growthData);
    let maxRevenue = Math.max(...revenueData);
    
    let vacanciesHtml = c.vacancies && c.vacancies.length ? c.vacancies.map(v => `
        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px;margin-bottom:12px;border-radius:12px">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <div style="font-weight:600;color:#C9A03D">${escapeHtml(v.title)}</div>
                <button class="delete-btn" onclick="deleteVacancy(${c.id}, '${v.id}')" style="padding:3px 8px;border-radius:6px">Удалить</button>
            </div>
            <div style="font-size:12px;color:rgba(255,255,255,0.6);margin-bottom:8px">${escapeHtml(v.description)}</div>
            <div style="font-size:11px;color:rgba(255,255,255,0.4)">📍 ${escapeHtml(v.city || c.addr.split(',')[0])}</div>
        </div>
    `).join('') : '<div style="padding:20px;text-align:center;color:rgba(255,255,255,0.3)">// НЕТ АКТИВНЫХ ВАКАНСИЙ</div>';
    
    let reviewsHtml = c.reviews.length ? c.reviews.map(r => `
        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px;margin-bottom:12px;border-radius:12px">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px"><span style="font-weight:600">${escapeHtml(r.author)}</span><span style="font-size:11px;color:rgba(255,255,255,0.4)">${escapeHtml(r.date)}</span></div>
            <div style="margin-bottom:8px">${Array.from({length:5},(_,i)=>`<span style="color:${i<r.stars?'#C9A03D':'rgba(255,255,255,0.2)'}">★</span>`).join('')}</div>
            <div style="font-size:12px;color:rgba(255,255,255,0.6)">${escapeHtml(r.text)}</div>
        </div>
    `).join('') : '<div style="padding:20px;text-align:center;color:rgba(255,255,255,0.3)">// ОТЗЫВОВ ПОКА НЕТ</div>';
    
    let verifiedBadgeCabinet = c.verified ? `<span class="cabinet-verified"><span class="verified-circle"><span class="verified-check"></span></span></span>` : '';
    let vacancyLimitMsg = c.vacancies && c.vacancies.length >= MAX_VACANCIES ? '<div style="margin-top:10px; font-size:9px; color:#C9A03D;">⚠️ Достигнут лимит вакансий (макс. ' + MAX_VACANCIES + ')</div>' : '';
    
    let cabinetHtml = `
        <div style="position:sticky;top:0;background:rgba(5,5,5,0.98);backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,0.08);padding:16px 20px;display:flex;justify-content:space-between;align-items:center;z-index:20;flex-wrap:wrap;gap:10px;">
            <div style="font-family:'Syncopate',sans-serif;font-size:10px;letter-spacing:3px;color:#C9A03D">⟟ METRIC // ${escapeHtml(c.name.toUpperCase())}</div>
            <div><button class="dash-close" onclick="closeDash()" style="background:none;border:1px solid rgba(255,255,255,0.15);color:rgba(255,255,255,0.6);padding:6px 14px;font-size:8px;letter-spacing:1.5px;cursor:pointer;">← НА ПЛАТФОРМУ</button><button class="dash-close" onclick="logout()" style="background:none;border:1px solid rgba(255,100,100,0.3);color:rgba(255,100,100,0.6);padding:6px 14px;font-size:8px;letter-spacing:1.5px;cursor:pointer;margin-left:8px;">ВЫЙТИ</button></div>
        </div>
        <div style="display:flex;flex-direction:column;min-height:calc(100vh - 57px)">
            <div style="background:rgba(8,8,12,0.95);padding:24px 20px;border-bottom:1px solid rgba(255,255,255,0.06);text-align:center;">
                <div style="width:60px;height:60px;background:linear-gradient(135deg,#C9A03D,#8b691c);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;font-size:24px;font-weight:700;font-family:'Syncopate',sans-serif">${escapeHtml(c.name.charAt(0))}</div>
                <div style="font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;">
                    ${escapeHtml(c.name)}
                    ${verifiedBadgeCabinet}
                </div>
                <div style="font-size:8px;color:#4ade80;margin-top:5px">● АКТИВНА</div>
            </div>
            <div style="display:flex;flex-wrap:wrap;border-bottom:1px solid rgba(255,255,255,0.06);">
                <button class="cabinet-nav-btn active" data-cab="main" style="flex:1;padding:12px;background:none;border:none;color:#C9A03D;font-size:9px;letter-spacing:2px;cursor:pointer;border-bottom:2px solid #C9A03D;">ГЛАВНАЯ</button>
                <button class="cabinet-nav-btn" data-cab="vacancies" style="flex:1;padding:12px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:9px;letter-spacing:2px;cursor:pointer;">ВАКАНСИИ</button>
                <button class="cabinet-nav-btn" data-cab="reviews" style="flex:1;padding:12px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:9px;letter-spacing:2px;cursor:pointer;">ОТЗЫВЫ</button>
                <button class="cabinet-nav-btn" data-cab="story" style="flex:1;padding:12px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:9px;letter-spacing:2px;cursor:pointer;">ИСТОРИЯ</button>
                <button class="cabinet-nav-btn" data-cab="security" style="flex:1;padding:12px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:9px;letter-spacing:2px;cursor:pointer;">БЕЗОПАСНОСТЬ</button>
            </div>
            <div style="padding:24px 20px;">
                <div class="cabinet-section active" id="cabMain">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:24px;flex-wrap:wrap;gap:10px;"><h1 style="font-family:'Syncopate',sans-serif;font-size:16px;">ДОБРЫЙ ВЕЧЕР, ${escapeHtml(c.name.toUpperCase())}</h1><div id="cabClock" style="font-family:'Syncopate',sans-serif;font-size:10px;color:rgba(255,255,255,0.4)"></div></div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(150px, 1fr));gap:12px;margin-bottom:24px">
                        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px"><div style="font-size:8px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:6px">ИНДЕКС ДОВЕРИЯ</div><div style="font-family:'Syncopate',sans-serif;font-size:32px;color:#C9A03D">${c.trust.toFixed(0)}</div><div style="font-size:8px;color:#4caf50;margin-top:4px">▲ +${c.growth}% ЗА ГОД</div></div>
                        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px"><div style="font-size:8px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:6px">METRIC SCORE</div><div style="font-family:'Syncopate',sans-serif;font-size:32px;color:#C9A03D">${Math.floor(c.trust/10)}</div><div style="font-size:8px;color:rgba(255,255,255,0.4);margin-top:4px">АВТОМАТИЧЕСКИЙ</div></div>
                        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px"><div style="font-size:8px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:6px">ГОДОВОЙ РОСТ</div><div style="font-family:'Syncopate',sans-serif;font-size:32px;color:#4caf50">+${c.growth}%</div><div style="font-size:8px;color:rgba(255,255,255,0.4);margin-top:4px">ВЫШЕ РЫНКА</div></div>
                        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px"><div style="font-size:8px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:6px">ВЫРУЧКА</div><div style="font-family:'Syncopate',sans-serif;font-size:32px">${c.revenue}K</div><div style="font-size:8px;color:rgba(255,255,255,0.4);margin-top:4px">2024 ГОД</div></div>
                    </div>
                    <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:12px">
                        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px;border-radius:12px"><div style="font-size:10px;letter-spacing:2px;color:rgba(255,255,255,0.4);margin-bottom:12px">ДИНАМИКА РОСТА (%)</div><div style="display:flex;align-items:flex-end;gap:4px;height:100px">${growthData.slice(-8).map(v => `<div style="flex:1;background:linear-gradient(180deg,#C9A03D,rgba(201,160,61,0.4));border-radius:2px;height:${(v/maxGrowth)*80}px"></div>`).join('')}</div></div>
                        <div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:16px;border-radius:12px"><div style="font-size:10px;letter-spacing:2px;color:rgba(255,255,255,0.4);margin-bottom:12px">ДИНАМИКА ВЫРУЧКИ</div><div style="display:flex;align-items:flex-end;gap:4px;height:100px">${revenueData.slice(-8).map(v => `<div style="flex:1;background:linear-gradient(180deg,#C9A03D,rgba(201,160,61,0.4));border-radius:2px;height:${(v/maxRevenue)*80}px"></div>`).join('')}</div></div>
                    </div>
                </div>
                <div class="cabinet-section" id="cabVacancies" style="display:none">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;flex-wrap:wrap;gap:10px;"><h2 style="font-family:'Syncopate',sans-serif;font-size:16px">МОИ ВАКАНСИИ (${c.vacancies?.length || 0}/${MAX_VACANCIES})</h2>${(c.vacancies?.length || 0) < MAX_VACANCIES ? `<button class="admin-submit" style="width:auto;padding:8px 16px;font-size:8px;" onclick="openAddVacancyModal(${c.id})">+ ДОБАВИТЬ</button>` : `<span style="font-size:9px;color:#C9A03D;">⚠️ Лимит ${MAX_VACANCIES} вакансий</span>`}</div>
                    <div id="vacanciesList">${vacanciesHtml}</div>
                    ${vacancyLimitMsg}
                </div>
                <div class="cabinet-section" id="cabReviews" style="display:none"><h2 style="font-family:'Syncopate',sans-serif;font-size:16px;margin-bottom:6px">ОТЗЫВЫ КЛИЕНТОВ</h2><p style="font-size:10px;color:rgba(255,255,255,0.4);margin-bottom:20px">Все отзывы о компании</p>${reviewsHtml}</div>
                <div class="cabinet-section" id="cabStory" style="display:none"><h2 style="font-family:'Syncopate',sans-serif;font-size:16px;margin-bottom:6px">ИСТОРИЯ КОМПАНИИ</h2><p style="font-size:10px;color:rgba(255,255,255,0.4);margin-bottom:20px">Поделитесь историей успеха (до 500 символов)</p><textarea id="storyText" rows="4" style="width:100%;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);color:#fff;padding:14px;font-size:12px;margin-bottom:14px;border-radius:12px;font-family:'Inter',sans-serif;resize:vertical" maxlength="500" placeholder="Напишите историю вашей компании..."></textarea><div style="display:flex;justify-content:flex-end"><button class="admin-submit" style="width:auto;padding:8px 20px;font-size:8px;" onclick="publishStory(${c.id})">ОПУБЛИКОВАТЬ ИСТОРИЮ</button></div><div style="margin-top:24px;padding:16px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.06);border-radius:12px"><div style="font-size:8px;letter-spacing:2px;color:#C9A03D;margin-bottom:10px">// ИНФОРМАЦИЯ</div><div style="font-size:11px;color:rgba(255,255,255,0.5)">📖 История будет опубликована на странице «Истории предпринимателей».<br>⏱ История висит ${STORY_DURATION_HOURS} часов.<br>❤️ Чем больше лайков, тем выше шанс попасть в топ дня!<br>📌 Максимум ${MAX_STORIES} активных историй одновременно.</div></div></div>
                <div class="cabinet-section" id="cabSecurity" style="display:none"><h2 style="font-family:'Syncopate',sans-serif;font-size:16px;margin-bottom:6px">БЕЗОПАСНОСТЬ И ДОСТУП</h2><p style="font-size:10px;color:rgba(255,255,255,0.4);margin-bottom:20px">Ключ доступа к личному кабинету</p><div class="key-box" style="display:flex;justify-content:space-between;align-items:center;background:rgba(201,160,61,0.05);border:1px solid rgba(201,160,61,0.25);padding:12px 16px;margin-bottom:12px;border-radius:12px;flex-wrap:wrap;gap:10px;"><div class="key-value" style="font-family:'Syncopate',sans-serif;font-size:13px;color:#C9A03D;letter-spacing:3px">${c.key}</div><button class="key-copy" onclick="copySpecificKey('${c.key}')" style="background:none;border:1px solid rgba(201,160,61,0.35);color:#C9A03D;padding:4px 12px;font-size:7px;cursor:pointer;border-radius:6px">КОПИРОВАТЬ</button></div><div style="margin-top:16px;font-size:10px;color:rgba(255,255,255,0.4)">Храните ключ в безопасности. Не передавайте третьим лицам.</div></div>
            </div>
        </div>
    `;
    
    document.getElementById('dashboard').innerHTML = cabinetHtml;
    document.getElementById('dashboard').classList.add('open');
    
    document.querySelectorAll('.cabinet-nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.cabinet-nav-btn').forEach(b => {
                b.style.color = 'rgba(255,255,255,0.5)';
                b.style.borderBottom = 'none';
            });
            document.querySelectorAll('.cabinet-section').forEach(s => s.style.display = 'none');
            btn.style.color = '#C9A03D';
            btn.style.borderBottom = '2px solid #C9A03D';
            document.getElementById(`cab${btn.dataset.cab.charAt(0).toUpperCase() + btn.dataset.cab.slice(1)}`).style.display = 'block';
        });
    });
    
    cabinetInterval = setInterval(() => { 
        let clock = document.getElementById('cabClock'); 
        if(clock) clock.textContent = new Date().toLocaleTimeString('ru-RU'); 
    }, 1000);
}

function publishStory(companyId) {
    let text = document.getElementById('storyText')?.value.trim();
    if(!text) { showToast('Напишите историю'); return; }
    if(text.length > 500) { showToast('Максимум 500 символов'); return; }
    if(addStoryFromCabinet(companyId, text)) {
        document.getElementById('storyText').value = '';
        showToast('✓ История опубликована!');
        renderStories();
    }
}

// ============ ADMIN DASHBOARD ============
function openAdminDashboard() {
    if(adminClockInterval) clearInterval(adminClockInterval);
    
    let statsHtml = `
        <div style="position:sticky;top:0;background:rgba(5,5,5,0.98);backdrop-filter:blur(10px);border-bottom:1px solid rgba(255,255,255,0.08);padding:12px 16px;display:flex;justify-content:space-between;align-items:center;z-index:20;flex-wrap:wrap;gap:10px;">
            <div style="font-family:'Syncopate',sans-serif;font-size:10px;letter-spacing:3px;color:#C9A03D">METRIC // ADMIN</div>
            <div><button class="dash-close" onclick="closeDash()" style="background:none;border:1px solid rgba(255,255,255,0.15);color:rgba(255,255,255,0.6);padding:5px 12px;font-size:8px;letter-spacing:1.5px;cursor:pointer;">← НА ПЛАТФОРМУ</button><button class="dash-close" onclick="logout()" style="background:none;border:1px solid rgba(255,100,100,0.3);color:rgba(255,100,100,0.6);padding:5px 12px;font-size:8px;letter-spacing:1.5px;cursor:pointer;margin-left:8px;">ВЫЙТИ</button></div>
        </div>
        <div style="display:flex;flex-direction:column;">
            <div style="background:rgba(8,8,12,0.95);padding:20px;text-align:center;border-bottom:1px solid rgba(255,255,255,0.06);">
                <div style="width:50px;height:50px;background:linear-gradient(135deg,#C9A03D,#8b691c);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 10px;font-size:20px;font-weight:700;">A</div>
                <div style="font-size:14px;font-weight:600">Администратор</div>
                <div style="font-size:8px;color:#4ade80;margin-top:4px">● АКТИВЕН</div>
            </div>
            <div style="display:flex;flex-wrap:wrap;border-bottom:1px solid rgba(255,255,255,0.06);">
                <button class="dash-nav-btn active" data-dash="overview" style="flex:1;padding:10px;background:none;border:none;color:#C9A03D;font-size:8px;letter-spacing:1.5px;cursor:pointer;border-bottom:2px solid #C9A03D;">📊 ОБЗОР</button>
                <button class="dash-nav-btn" data-dash="companies" style="flex:1;padding:10px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:8px;letter-spacing:1.5px;cursor:pointer;">🏢 КОМПАНИИ</button>
                <button class="dash-nav-btn" data-dash="reviews" style="flex:1;padding:10px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:8px;letter-spacing:1.5px;cursor:pointer;">💬 ОТЗЫВЫ</button>
                <button class="dash-nav-btn" data-dash="keys" style="flex:1;padding:10px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:8px;letter-spacing:1.5px;cursor:pointer;">🔑 КЛЮЧИ</button>
                <button class="dash-nav-btn" data-dash="stories" style="flex:1;padding:10px;background:none;border:none;color:rgba(255,255,255,0.5);font-size:8px;letter-spacing:1.5px;cursor:pointer;">📖 ИСТОРИИ</button>
            </div>
            <div style="padding:20px;">
                <div class="dash-section active" id="dashOverview"><div style="margin-bottom:20px"><h1 style="font-family:'Syncopate',sans-serif;font-size:16px">ОБЗОР ПЛАТФОРМЫ</h1><div id="adminClock" style="font-family:'Syncopate',sans-serif;font-size:10px;color:rgba(255,255,255,0.4);margin-top:5px"></div></div><div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(130px, 1fr));gap:10px"><div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:14px"><div style="font-size:7px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:5px">КОМПАНИЙ</div><div style="font-family:'Syncopate',sans-serif;font-size:28px;color:#C9A03D">${companies.length}</div></div><div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:14px"><div style="font-size:7px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:5px">ИНДЕКС</div><div style="font-family:'Syncopate',sans-serif;font-size:28px;color:#C9A03D">${avgTrust().toFixed(1)}</div></div><div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:14px"><div style="font-size:7px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:5px">ОТЗЫВОВ</div><div style="font-family:'Syncopate',sans-serif;font-size:28px">${totalReviews()}</div></div><div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:14px"><div style="font-size:7px;letter-spacing:2px;color:rgba(255,255,255,0.35);margin-bottom:5px">ЛАЙКОВ</div><div style="font-family:'Syncopate',sans-serif;font-size:28px">${totalLikes()}</div></div></div></div>
                <div class="dash-section" id="dashCompanies" style="display:none"><h2 style="font-family:'Syncopate',sans-serif;font-size:14px;margin-bottom:6px">Управление компаниями</h2><p style="font-size:9px;color:rgba(255,255,255,0.4);margin-bottom:20px">Добавление и удаление компаний из реестра</p><button class="admin-submit" style="width:auto;padding:8px 20px;margin-bottom:16px;font-size:8px;" onclick="openAdmin()">+ ДОБАВИТЬ КОМПАНИЮ</button><div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Компания</th><th>Категория</th><th>Индекс</th><th>Галочка</th><th></th></table></thead><tbody id="dashCompaniesBody"></tbody><table></div></div>
                <div class="dash-section" id="dashReviews" style="display:none"><h2 style="font-family:'Syncopate',sans-serif;font-size:14px;margin-bottom:6px">Все отзывы</h2><p style="font-size:9px;color:rgba(255,255,255,0.4);margin-bottom:20px">Просмотр и модерация отзывов</p><div id="dashAllReviews"></div></div>
                <div class="dash-section" id="dashKeys" style="display:none"><h2 style="font-family:'Syncopate',sans-serif;font-size:14px;margin-bottom:6px">Ключи доступа компаний</h2><p style="font-size:9px;color:rgba(255,255,255,0.4);margin-bottom:20px">Уникальные ключи для входа в личные кабинеты</p><div style="overflow-x:auto"><table class="admin-table"><thead><tr><th>Компания</th><th>Ключ</th><th></th></tr></thead><tbody id="adminKeysTableBody"></tbody></table></div></div>
                <div class="dash-section" id="dashStories" style="display:none"><h2 style="font-family:'Syncopate',sans-serif;font-size:14px;margin-bottom:6px">Истории предпринимателей</h2><p style="font-size:9px;color:rgba(255,255,255,0.4);margin-bottom:20px">Модерация историй компаний</p><div id="dashStoriesList" style="display:flex;flex-direction:column;gap:10px"></div></div>
            </div>
        </div>
    `;
    
    document.getElementById('dashboard').innerHTML = statsHtml;
    document.getElementById('dashboard').classList.add('open');
    
    document.querySelectorAll('.dash-nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.dash-nav-btn').forEach(b => {
                b.style.color = 'rgba(255,255,255,0.5)';
                b.style.borderBottom = 'none';
            });
            document.querySelectorAll('.dash-section').forEach(s => s.style.display = 'none');
            btn.style.color = '#C9A03D';
            btn.style.borderBottom = '2px solid #C9A03D';
            document.getElementById(`dash${btn.dataset.dash.charAt(0).toUpperCase() + btn.dataset.dash.slice(1)}`).style.display = 'block';
        });
    });
    
    let companiesBody = document.getElementById('dashCompaniesBody');
    if(companiesBody) companiesBody.innerHTML = getSortedByTrust().map(c => `
        <tr>
            <td style="font-size:9px">${escapeHtml(c.name)}</td>
            <td style="font-size:8px">${escapeHtml(c.cat)}</td>
            <td style="color:#C9A03D;font-size:9px">${c.trust.toFixed(1)}</td>
            <td><button class="gold-badge-btn ${c.verified ? 'remove' : ''}" onclick="toggleVerified(${c.id})" style="font-size:7px;padding:2px 6px;">${c.verified ? '⭐ УБРАТЬ' : '⭐ ДАТЬ'}</button></td>
            <td><button class="delete-btn" onclick="deleteCompany(${c.id})" style="font-size:7px;">УДАЛИТЬ</button></td>
        </tr>
    `).join('');
    
    let allReviews = document.getElementById('dashAllReviews');
    if(allReviews) {
        let all = []; 
        companies.forEach(c => c.reviews.forEach(r => all.push({...r, company: c.name})));
        allReviews.innerHTML = all.length ? all.map(r => `<div style="background:#0a0a0a;border:1px solid rgba(255,255,255,0.06);padding:12px;margin-bottom:8px;border-radius:8px"><div style="display:flex;justify-content:space-between;margin-bottom:5px;flex-wrap:wrap;"><span style="color:#C9A03D;font-size:10px;">${escapeHtml(r.company)}</span><span style="font-size:8px;color:rgba(255,255,255,0.3)">${escapeHtml(r.date)}</span></div><div style="font-size:9px;">${'★'.repeat(r.stars)}${'☆'.repeat(5-r.stars)}</div><div style="font-size:10px;margin-top:5px;color:rgba(255,255,255,0.5)">${escapeHtml(r.text)}</div></div>`).join('') : '<div style="padding:20px;text-align:center;font-size:10px;">// ОТЗЫВОВ ПОКА НЕТ</div>';
    }
    
    let adminKeysBody = document.getElementById('adminKeysTableBody');
    if(adminKeysBody) adminKeysBody.innerHTML = companies.map(c => `
        <tr>
            <td style="font-size:9px">${escapeHtml(c.name)}</td>
            <td style="font-family:monospace;font-size:9px;color:#C9A03D">${c.key}</td>
            <td><button class="key-copy" onclick="copySpecificKey('${c.key}')" style="font-size:7px;padding:2px 8px;">Копировать</button></td>
        </tr>
    `).join('');
    
    let storiesList = document.getElementById('dashStoriesList');
    if(storiesList) storiesList.innerHTML = stories.map(s => `<div style="background:rgba(10,10,10,0.7);border:1px solid rgba(255,255,255,0.06);padding:12px;display:flex;justify-content:space-between;align-items:center;border-radius:12px;flex-wrap:wrap;gap:10px;"><div><div style="font-family:Syncopate;font-size:10px;color:#C9A03D">${escapeHtml(s.companyName)}</div><div style="font-size:9px;color:rgba(255,255,255,0.6);margin-top:3px">${escapeHtml(s.text.substring(0,80))}${s.text.length > 80 ? '...' : ''}</div><div style="font-size:7px;color:rgba(255,255,255,0.3);margin-top:4px">❤️ ${s.likes} лайков</div></div><button class="delete-btn" onclick="deleteStory(${s.id})" style="padding:3px 8px;">Удалить</button></div>`).join('');
    
    adminClockInterval = setInterval(() => { 
        let clock = document.getElementById('adminClock'); 
        if(clock) clock.textContent = new Date().toLocaleTimeString('ru-RU'); 
    }, 1000);
}

function deleteStory(storyId) {
    stories = stories.filter(s => s.id !== storyId);
    saveToLocalStorage();
    renderStories();
    showToast('История удалена');
}

function closeDash() { 
    if(cabinetInterval) { 
        clearInterval(cabinetInterval); 
        cabinetInterval = null; 
    }
    if(adminClockInterval) {
        clearInterval(adminClockInterval);
        adminClockInterval = null;
    }
    if(storiesTimerInterval) {
        clearInterval(storiesTimerInterval);
        storiesTimerInterval = null;
    }
    document.getElementById('dashboard').classList.remove('open'); 
}

// ============ CANVAS ANIMATION ============
const canvasElem = document.getElementById('bgCanvas');
const ctxCanvas = canvasElem.getContext('2d');
let widthCanvas = window.innerWidth;
let heightCanvas = window.innerHeight;
let particles = [];

function resizeCanvas() {
    widthCanvas = canvasElem.width = window.innerWidth;
    heightCanvas = canvasElem.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Particle {
    constructor() { this.reset(); }
    reset() {
        this.x = Math.random() * widthCanvas;
        this.y = Math.random() * heightCanvas;
        this.vx = (Math.random() - 0.5) * 0.1;
        this.vy = (Math.random() - 0.5) * 0.1;
        this.alpha = Math.random() * 0.3 + 0.05;
        this.radius = Math.random() * 1 + 0.3;
        this.isGold = Math.random() < 0.12;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        if (this.x < 0 || this.x > widthCanvas || this.y < 0 || this.y > heightCanvas) this.reset();
    }
    draw() {
        ctxCanvas.beginPath();
        ctxCanvas.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctxCanvas.fillStyle = this.isGold ? `rgba(201, 160, 61, ${this.alpha})` : `rgba(255, 255, 255, ${this.alpha * 0.4})`;
        ctxCanvas.fill();
    }
}

for (let i = 0; i < 60; i++) particles.push(new Particle());

function drawConnections() {
    for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
            const dx = particles[i].x - particles[j].x;
            const dy = particles[i].y - particles[j].y;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < 80) {
                ctxCanvas.beginPath();
                ctxCanvas.moveTo(particles[i].x, particles[i].y);
                ctxCanvas.lineTo(particles[j].x, particles[j].y);
                ctxCanvas.strokeStyle = `rgba(201, 160, 61, ${(1 - d / 80) * 0.03})`;
                ctxCanvas.lineWidth = 0.5;
                ctxCanvas.stroke();
            }
        }
    }
}

function animateCanvas() {
    ctxCanvas.clearRect(0, 0, widthCanvas, heightCanvas);
    drawConnections();
    for (let p of particles) { p.update(); p.draw(); }
    requestAnimationFrame(animateCanvas);
}
animateCanvas();

// ============ MOBILE MENU ============
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const navLinksMenu = document.getElementById('navLinks');
if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
        navLinksMenu.classList.toggle('open');
    });
}

// ============ PERIOD BUTTONS ============
document.querySelectorAll('.period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentPeriod = btn.dataset.period;
        initGrowthChart();
    });
});

// ============ EVENT LISTENERS ============
document.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('[data-filter]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        renderRegistry();
    });
});

let searchDebounceTimer;
const searchInputElem = document.getElementById('searchInput');
if (searchInputElem) {
    searchInputElem.addEventListener('input', e => { 
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            searchQuery = e.target.value; 
            renderRegistry();
        }, 300);
    });
}

document.querySelectorAll('.nav-link').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.nav-link').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        scrollToSection(btn.dataset.nav);
    });
});

const dashBtnElem = document.getElementById('dashBtn');
if (dashBtnElem) {
    dashBtnElem.addEventListener('click', () => {
        if(isLoggedIn) {
            let lastCompany = companies.find(c => c.key === localStorage.getItem('lastLoginKey'));
            if(lastCompany) {
                openCompanyCabinet(lastCompany.id);
            } else {
                showToast('Ошибка: компания не найдена');
            }
        } else {
            document.getElementById('loginOverlay').classList.add('open');
        }
    });
}

function restoreSession() {
    let lastKey = localStorage.getItem('lastLoginKey');
    if(lastKey) {
        let company = companies.find(c => c.key === lastKey);
        if(company) {
            isLoggedIn = true;
            const loginBtn = document.getElementById('loginBtn');
            const dashBtnEl = document.getElementById('dashBtn');
            if (loginBtn) loginBtn.style.display = 'none';
            if (dashBtnEl) dashBtnEl.style.display = 'block';
        }
    }
}

function renderAll() { 
    renderHero(); 
    renderLeaders(); 
    renderTop20(); 
    renderRegistry(); 
    renderAnalytics(); 
    renderStories(); 
    initMap(); 
    renderPartners();
    initGrowthChart();
}

window.addEventListener('load', () => { 
    loadFromLocalStorage();
    loadPartners();
    restoreSession();
    renderAll();
    initReviewStars();
    startStoriesTimer();
    
    window.addEventListener('resize', () => {
        renderPartners();
        if (growthChart) {
            growthChart.resize();
        }
    });
});